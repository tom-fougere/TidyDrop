import { SCHEMA } from './prompt.js';

// Appels HTTP directs : l'extension n'a ni étape de build ni dépendance.

export class LlmError extends Error {}

async function request(url, { headers, body, signal }) {
  let response;
  try {
    response = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', ...headers },
      body: body && JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw new LlmError('Le LLM met trop de temps à répondre.');
    throw new LlmError('Connexion au LLM impossible.', { cause: error });
  }
  const data = await response.json().catch(() => ({}));
  if (response.ok) return data;

  const detail = data.error?.message ?? '';
  const known = {
    401: 'Clé API refusée. Vérifiez-la dans les options.',
    403: 'Cette clé API n’a pas accès à ce modèle.',
    404: 'Modèle introuvable. Choisissez-en un autre dans les options.',
    429: 'Limite d’utilisation ou crédit épuisé chez le fournisseur.',
  };
  const error = new LlmError(known[response.status] ?? `Erreur ${response.status} du LLM. ${detail}`.slice(0, 220));
  error.status = response.status;
  error.detail = detail;
  throw error;
}

/** Les modèles anciens refusent le réglage d'effort : on réessaie alors sans lui. */
async function withEffortFallback(send) {
  try {
    return await send(true);
  } catch (error) {
    if (error.status === 400 && /effort|reasoning/i.test(error.detail)) return send(false);
    throw error;
  }
}

const claudeHeaders = (key) => ({
  'x-api-key': key,
  'anthropic-version': '2026-10-21',
  'anthropic-dangerous-direct-browser-access': 'true',
});

function claudeAttachment(a) {
  if (a.kind === 'text') return { type: 'text', text: `Extrait du contenu :\n${a.text}` };
  return {
    type: a.kind === 'pdf' ? 'document' : 'image',
    source: { type: 'base64', media_type: a.mime, data: a.base64 },
  };
}

async function askClaude({ key, model, system, text, attachment, signal }) {
  const data = await withEffortFallback((effort) =>
    request('https://api.anthropic.com/v1/messages', {
      headers: claudeHeaders(key),
      signal,
      body: {
        model,
        max_tokens: 4000,
        system,
        messages: [{
          role: 'user',
          content: [...(attachment ? [claudeAttachment(attachment)] : []), { type: 'text', text }],
        }],
        output_config: {
          ...(effort && { effort: 'low' }),
          format: { type: 'json_schema', schema: SCHEMA },
        },
      },
    }));
  if (data.stop_reason === 'refusal') throw new LlmError('Le LLM a refusé d’analyser ce fichier.');
  return data.content?.find((b) => b.type === 'text')?.text;
}

function openaiAttachment(a) {
  if (a.kind === 'text') return { type: 'input_text', text: `Extrait du contenu :\n${a.text}` };
  const url = `data:${a.mime};base64,${a.base64}`;
  return a.kind === 'pdf'
    ? { type: 'input_file', filename: 'document.pdf', file_data: url }
    : { type: 'input_image', image_url: url };
}

async function askOpenai({ key, model, system, text, attachment, signal }) {
  const data = await withEffortFallback((effort) =>
    request('https://api.openai.com/v1/responses', {
      headers: { authorization: `Bearer ${key}` },
      signal,
      body: {
        model,
        store: false,
        max_output_tokens: 4000,
        ...(effort && { reasoning: { effort: 'low' } }),
        instructions: system,
        input: [{
          role: 'user',
          content: [...(attachment ? [openaiAttachment(attachment)] : []), { type: 'input_text', text }],
        }],
        text: { format: { type: 'json_schema', name: 'rangement', strict: true, schema: SCHEMA } },
      },
    }));
  const parts = (data.output ?? []).flatMap((o) => (o.type === 'message' ? o.content : []));
  if (parts.some((p) => p.type === 'refusal')) throw new LlmError('Le LLM a refusé d’analyser ce fichier.');
  return parts.find((p) => p.type === 'output_text')?.text;
}

export const PROVIDERS = {
  claude: { label: 'Claude', ask: askClaude },
  openai: { label: 'OpenAI', ask: askOpenai },
};

/** @returns {Promise<{folder: string, name: string, reason: string}>} */
export async function classify(provider, params) {
  const raw = await PROVIDERS[provider].ask(params);
  let result;
  try {
    result = JSON.parse(raw);
  } catch {
    throw new LlmError('Réponse du LLM incomplète ou illisible.');
  }
  if (typeof result?.folder !== 'string' || typeof result?.name !== 'string') {
    throw new LlmError('Réponse du LLM inattendue.');
  }
  return { folder: result.folder, name: result.name, reason: String(result.reason ?? '') };
}

/** Modèles accessibles avec cette clé ; sert aussi à tester la clé. */
export async function listModels(provider, key) {
  const signal = AbortSignal.timeout(15000);
  if (provider === 'claude') {
    const data = await request('https://api.anthropic.com/v1/models?limit=100', { headers: claudeHeaders(key), signal });
    return data.data.map((m) => m.id);
  }
  const data = await request('https://api.openai.com/v1/models', { headers: { authorization: `Bearer ${key}` }, signal });
  return data.data
    .map((m) => m.id)
    .filter((id) => /^(gpt-|o\d)/.test(id) && !/audio|realtime|image|tts|transcribe|search|instruct|embedding/.test(id))
    .sort()
    .reverse();
}
