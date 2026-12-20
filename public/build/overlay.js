// Pure URL fragment codec and basic guardrails for /build/.

export const SCENE_HASH = '#hastings-george';
export const MAX_SVG_BYTES = 16384;
export const MAX_FRAGMENT_LENGTH = 12000;

const SVG_NS = 'http://www.w3.org/2000/svg';
const FRAG_RE = /^#p1\.(z|u)\.([A-Za-z0-9_-]+)$/;
const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });

export function checkSvgSource(raw) {
  if (typeof raw !== 'string') return { ok: false, error: 'SVG input must be text.' };
  const svg = raw.replace(/^\uFEFF/, '').trim();
  if (!svg) return { ok: false, error: 'Write SVG markup starting with <svg ...>.' };
  const bytes = enc.encode(svg).length;
  if (bytes > MAX_SVG_BYTES) return { ok: false, error: `SVG is ${bytes.toLocaleString()} bytes (limit ${MAX_SVG_BYTES.toLocaleString()}).` };
  if (/<!(?:DOCTYPE|ENTITY)\b/i.test(svg)) return { ok: false, error: 'DOCTYPE and DTD declarations are not allowed.' };
  if (/<\?(?!xml(?:\s|\?>))/i.test(svg)) return { ok: false, error: 'Only <?xml ...?> processing instructions are allowed.' };
  const lead = svg.replace(/^(?:<\?xml[\s\S]*?\?>|\s|<!--[\s\S]*?-->)*/i, '');
  if (!/^<svg(?:\s|\/|>)/.test(lead)) return { ok: false, error: 'Root element must be lowercase <svg>.' };
  return { ok: true, svg, bytes };
}

export const ensureSvgXmlns = (svg) =>
  svg.replace(/<svg(?=[\s/>])([^>]*)/, (m, attrs) => (/\bxmlns\s*=/.test(attrs) ? m : `<svg xmlns="${SVG_NS}"${attrs}`));

function toBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const toB64Url = (b) => toBase64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function fromB64Url(str) {
  if (!str || !/^[A-Za-z0-9_-]+$/.test(str) || str.length % 4 === 1) return null;
  try {
    const pad = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
    return Uint8Array.from(atob(pad), (c) => c.charCodeAt(0));
  } catch { return null; }
}

async function runStream(stream, bytes, maxBytes) {
  const writer = stream.writable.getWriter(), reader = stream.readable.getReader();
  const chunks = [];
  let total = 0;
  const writing = writer.write(bytes).then(() => writer.close()).catch(() => {});
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (maxBytes && total > maxBytes) {
        await reader.cancel().catch(() => {});
        await writer.abort().catch(() => {});
        throw Object.assign(new Error('Too large'), { code: 'TOO_LARGE' });
      }
      chunks.push(value);
    }
  } finally { await writing; }
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) { out.set(c, pos); pos += c.byteLength; }
  return out;
}

export async function encodeOverlayFragment(raw) {
  const check = checkSvgSource(raw);
  if (!check.ok) return check;
  const utf8 = enc.encode(check.svg);
  let fragment = `#p1.u.${toB64Url(utf8)}`, encoding = 'u';
  if (typeof CompressionStream === 'function') {
    try {
      // The zlib wrapper checks for copying errors when a chat returns a long link.
      fragment = `#p1.z.${toB64Url(await runStream(new CompressionStream('deflate'), utf8, 0))}`;
      encoding = 'z';
    } catch {}
  }
  if (fragment.length > MAX_FRAGMENT_LENGTH) {
    return { ok: false, error: `Preview link is ${fragment.length.toLocaleString()} chars (limit ${MAX_FRAGMENT_LENGTH.toLocaleString()}).` };
  }
  return { ok: true, fragment, encoding, svg: check.svg, bytes: check.bytes };
}

export async function decodeOverlayFragment(rawHash) {
  const hash = typeof rawHash === 'string' ? rawHash.trim() : '';
  if (!hash || hash === '#' || hash === '#editor' || hash === '#stage') return { ok: false, empty: true };
  const norm = hash.startsWith('#') ? hash : `#${hash}`;
  if (norm.length > MAX_FRAGMENT_LENGTH) return { ok: false, empty: false, error: 'Preview link exceeds length limit.' };
  const match = FRAG_RE.exec(norm);
  if (!match) return { ok: false, empty: false, error: 'Preview link is malformed or truncated.' };
  const [, encoding, payload] = match;
  const bytes = fromB64Url(payload);
  if (!bytes) return { ok: false, empty: false, error: 'Preview link has invalid encoded data.' };

  let svgBytes;
  if (encoding === 'u') {
    if (bytes.byteLength > MAX_SVG_BYTES) return { ok: false, empty: false, error: 'Preview link SVG exceeds size limit.' };
    svgBytes = bytes;
  } else {
    if (typeof DecompressionStream !== 'function') return { ok: false, empty: false, error: 'Browser lacks DecompressionStream.' };
    try { svgBytes = await runStream(new DecompressionStream('deflate'), bytes, MAX_SVG_BYTES); }
    catch (err) { return { ok: false, empty: false, error: err?.code === 'TOO_LARGE' ? 'Decompressed SVG exceeds size limit.' : 'Compressed preview link is damaged.' }; }
  }

  let text;
  try { text = dec.decode(svgBytes); } catch { return { ok: false, empty: false, error: 'Preview link is not valid UTF-8.' }; }
  const check = checkSvgSource(text);
  return check.ok ? { ok: true, fragment: norm, encoding, svg: check.svg, bytes: check.bytes } : { ok: false, empty: false, error: check.error };
}

export function buildPreviewUrl(baseHref, fragment) {
  if (typeof fragment !== 'string' || !FRAG_RE.test(fragment)) throw new Error('Invalid preview fragment.');
  const url = new URL('/build/', baseHref);
  url.hash = fragment;
  return url.href;
}

export const svgToImageDataUri = (svg) => `data:image/svg+xml;base64,${toBase64(enc.encode(ensureSvgXmlns(svg)))}`;
