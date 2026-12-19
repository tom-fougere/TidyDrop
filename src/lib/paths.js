// Tout ce qui vient du LLM ou de l'utilisateur passe par ici avant d'atteindre le disque.

const FORBIDDEN = /[<>:"|?*\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;
const COMPOUND = /\.(tar\.(gz|bz2|xz|zst)|user\.js)$/i;
const MAX_SEGMENT = 100;
const MAX_DEPTH = 4;

function cleanSegment(text) {
  let s = String(text ?? '')
    .normalize('NFC')
    .replace(FORBIDDEN, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.~]+/, '')
    .trim();
  s = [...s].slice(0, MAX_SEGMENT).join('').replace(/[\s.]+$/, '');
  return RESERVED.test(s) ? `_${s}` : s;
}

/** Chemin relatif à Téléchargements, sans remontée possible. '' = Téléchargements. */
export function cleanFolder(folder) {
  return String(folder ?? '')
    .split(/[\\/]+/)
    .map(cleanSegment)
    .filter(Boolean)
    .slice(0, MAX_DEPTH)
    .join('/');
}

export function basename(path) {
  return String(path ?? '').split(/[\\/]/).pop();
}

/** « a.tar.gz » → ['a', '.tar.gz'] */
export function splitExtension(filename) {
  const name = basename(filename);
  const match = name.match(COMPOUND) ?? name.match(/\.[a-z0-9]{1,10}$/i);
  if (!match || match.index === 0) return [name, ''];
  return [name.slice(0, match.index), match[0]];
}

/** Nettoie un nom sans extension, en retirant l'extension d'origine si elle est répétée. */
export function cleanStem(stem, extension, fallback) {
  let s = String(stem ?? '').replace(/[\\/]+/g, '-');
  if (extension && s.toLowerCase().endsWith(extension.toLowerCase())) {
    s = s.slice(0, -extension.length);
  }
  return cleanSegment(s) || cleanSegment(fallback) || 'fichier';
}

export function joinPath(folder, filename) {
  return folder ? `${folder}/${filename}` : filename;
}

/** Chemin absolu du disque → URL file:// */
export function toFileUrl(path) {
  const parts = path.replace(/\\/g, '/').split('/');
  const encoded = parts.map((p, i) => (i === 0 && /^[a-z]:$/i.test(p) ? p : encodeURIComponent(p)));
  const joined = encoded.join('/');
  if (joined.startsWith('//')) return `file:${joined}`;
  return joined.startsWith('/') ? `file://${joined}` : `file:///${joined}`;
}

export function hostOf(url) {
  try {
    return new URL(url.replace(/^blob:/, '')).hostname;
  } catch {
    return '';
  }
}

/** URL sans identifiants, paramètres ni ancre : ils contiennent souvent des jetons. */
export function publicUrl(url) {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) ? `${u.host}${u.pathname}`.slice(0, 300) : '';
  } catch {
    return '';
  }
}

export function isExcluded({ hosts, extension }, { excludedSites, excludedExtensions }) {
  const ext = extension.replace(/^\./, '').toLowerCase();
  return (
    (ext && excludedExtensions.includes(ext)) ||
    excludedSites.some((site) => hosts.some((h) => h === site || h.endsWith(`.${site}`)))
  );
}
