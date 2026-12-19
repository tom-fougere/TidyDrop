import { toFileUrl } from './paths.js';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_TEXT = 8000;
const IMAGES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
const TEXTS = ['.txt', '.md', '.csv', '.tsv', '.json', '.xml', '.html', '.htm', '.log', '.srt', '.ics', '.eml'];

export function contentKind(extension) {
  const ext = extension.toLowerCase();
  if (ext === '.pdf') return 'pdf';
  if (IMAGES[ext]) return 'image';
  if (TEXTS.includes(ext)) return 'text';
  return null;
}

export const isReadableSize = (bytes) => bytes <= MAX_BYTES;

/** Lit un fichier déjà enregistré. Renvoie null si c'est impossible : on classe alors sans le contenu. */
export async function readContent(path, extension) {
  try {
    const kind = contentKind(extension);
    const blob = await (await fetch(toFileUrl(path))).blob();
    if (!kind || !blob.size || !isReadableSize(blob.size)) return null;
    if (kind === 'text') return { kind, text: (await blob.slice(0, MAX_TEXT * 4).text()).slice(0, MAX_TEXT) };

    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return {
      kind,
      mime: kind === 'pdf' ? 'application/pdf' : IMAGES[extension.toLowerCase()],
      base64: btoa(binary),
    };
  } catch {
    return null;
  }
}
