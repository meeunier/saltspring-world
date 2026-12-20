import {
  buildPreviewUrl, checkSvgSource, decodeOverlayFragment,
  encodeOverlayFragment, ensureSvgXmlns, svgToImageDataUri,
} from './overlay.js';

const $ = (id) => document.getElementById(id);
const img = $('overlay-image'), previewBar = $('preview-bar'), previewStatus = $('preview-status');
const toggleEdit = $('toggle-edit-btn'), previewCopy = $('preview-copy-btn'), editor = $('editor');
const input = $('svg-input'), buildBtn = $('build-btn'), status = $('build-status');
const result = $('result-panel'), openLink = $('open-preview-link'), copyBtn = $('copy-url-btn'), urlField = $('preview-url');

const BLOCKED = new Set(['script', 'foreignobject', 'a', 'iframe', 'object', 'embed', 'image', 'feimage', 'handler']);
const ANIM = new Set(['animate', 'animatetransform', 'animatemotion', 'set']);
const LOCAL_ID = /^#[A-Za-z_][A-Za-z0-9._:-]*$/;
let jobId = 0;
let builtUrl = '';

function setStatus(el, text, tone = '') {
  el.textContent = text;
  if (tone) el.dataset.tone = tone; else el.removeAttribute('data-tone');
  el.hidden = !text;
}

function setMode(mode) {
  const editorOpen = mode === 'editor';
  document.body.dataset.mode = mode;
  document.body.dataset.editor = editorOpen ? 'open' : 'closed';
  previewBar.hidden = mode !== 'preview';
  editor.hidden = !editorOpen;
  setStatus(previewStatus, '');
}

function setResult(url) {
  builtUrl = url;
  result.hidden = !url;
  openLink.setAttribute('href', url || '/build/');
  urlField.value = urlField.textContent = url;
}

function fail(msg, openEditor = false) {
  setResult('');
  img.hidden = true;
  img.removeAttribute('src');
  if (openEditor) setMode('editor');
  setStatus(status, msg, 'err');
}

function hasExternalUrl(text) {
  for (const m of text.matchAll(/url\s*\(([^)]*)\)/gi)) {
    if (!LOCAL_ID.test(m[1].trim().replace(/^(['"])(.*)\1$/, '$2').trim())) return true;
  }
  return false;
}

const hasUnsafeCss = (css) => /\\|@import|javascript:|vbscript:|expression\s*\(/i.test(css) || hasExternalUrl(css);

function validateSvgDom(svg) {
  const doc = new DOMParser().parseFromString(ensureSvgXmlns(svg), 'image/svg+xml');
  if (doc.getElementsByTagName('parsererror').length) return 'Malformed SVG XML. Check closing tags, write &amp; for a literal ampersand and use href instead of an undeclared xlink:href.';
  if (doc.doctype) return 'DOCTYPE declarations are not allowed.';
  const root = doc.documentElement;
  if (!root || root.localName !== 'svg' || root.namespaceURI !== 'http://www.w3.org/2000/svg') {
    return 'Root element must be <svg> in the SVG namespace.';
  }
  if (doc.createTreeWalker(doc, NodeFilter.SHOW_PROCESSING_INSTRUCTION).nextNode()) {
    return 'Processing instructions are not allowed.';
  }
  for (const el of [root, ...root.querySelectorAll('*')]) {
    const tag = el.localName.toLowerCase();
    if (BLOCKED.has(tag)) return `<${el.localName}> is not allowed in SVG overlays.`;
    if (tag === 'style' && hasUnsafeCss(el.textContent || '')) return 'Unsafe CSS or external url(...) is not allowed.';
    for (const { name, localName, value } of el.attributes) {
      const attr = localName.toLowerCase();
      const val = value.trim();
      if (attr.startsWith('on')) return `Event handler "${name}" is not allowed.`;
      if (attr === 'href' && !LOCAL_ID.test(val)) return `"${name}" must reference a local #id only.`;
      if (attr === 'style' && hasUnsafeCss(val)) return 'Unsafe inline style is not allowed.';
      if (ANIM.has(tag) && attr === 'attributename' && /^(?:.*:)?href$|^on|^style$/i.test(val)) return `Animating "${val}" is not allowed.`;
      if (/javascript:|vbscript:/i.test(val) || hasExternalUrl(val)) return `Unsafe reference in "${name}" is not allowed.`;
    }
  }
  return null;
}

function renderAsImage(svg, id) {
  const uri = svgToImageDataUri(svg);
  return new Promise((resolve) => {
    const probe = new Image();
    probe.onload = () => {
      if (id !== jobId) return resolve({ stale: true });
      img.src = uri;
      img.hidden = false;
      resolve({ ok: true });
    };
    probe.onerror = () => resolve(id !== jobId ? { stale: true } : { ok: false, error: 'Browser could not render this SVG as an image.' });
    probe.src = uri;
  });
}

async function copyUrl(url, target) {
  if (!url) return;
  let ok = false;
  try { await navigator.clipboard.writeText(url); ok = true; } catch {
    if (editor.hidden) setMode('editor');
    try { urlField.focus(); urlField.select(); ok = document.execCommand('copy'); } catch {}
  }
  setStatus(previewBar.hidden ? status : target, ok ? 'Copied preview URL.' : 'Select and copy the complete preview URL.', ok ? 'ok' : '');
}

async function buildPreview() {
  const id = ++jobId;
  setStatus(previewStatus, '');
  const basic = checkSvgSource(input.value);
  const err = !basic.ok ? basic.error : validateSvgDom(basic.svg);
  if (err) return fail(err);

  const encoded = await encodeOverlayFragment(basic.svg);
  if (id !== jobId) return;
  if (!encoded.ok) return fail(encoded.error);

  const rendered = await renderAsImage(encoded.svg, id);
  if (rendered.stale || id !== jobId) return;
  if (!rendered.ok) return fail(rendered.error);

  setResult(buildPreviewUrl(window.location.href, encoded.fragment));
  setStatus(status, `Preview ready (${encoded.bytes.toLocaleString()} bytes SVG).`, 'ok');
}

async function syncFromHash() {
  const id = ++jobId;
  const decoded = await decodeOverlayFragment(window.location.hash);
  if (id !== jobId) return;
  if (!decoded.ok && decoded.empty) return setMode('editor');

  const err = !decoded.ok ? decoded.error : validateSvgDom(decoded.svg);
  if (err) return fail(`Could not open preview link: ${err}`, true);

  const rendered = await renderAsImage(decoded.svg, id);
  if (rendered.stale || id !== jobId) return;
  if (!rendered.ok) return fail(`Could not open preview link: ${rendered.error}`, true);

  input.value = decoded.svg;
  setResult(buildPreviewUrl(window.location.href, decoded.fragment));
  setStatus(status, 'Loaded from preview link. Edit and rebuild to update.', 'ok');
  setMode('preview');
}

input.addEventListener('input', () => {
  jobId++;
  if (builtUrl || !result.hidden) {
    setResult('');
    setStatus(status, 'Edited. Select Build preview to generate a new link.');
  }
});

buildBtn.addEventListener('click', () => void buildPreview());
copyBtn.addEventListener('click', () => void copyUrl(builtUrl, status));
previewCopy.addEventListener('click', () => void copyUrl(window.location.href, previewStatus));
toggleEdit.addEventListener('click', () => {
  setMode('editor');
  editor.scrollIntoView({ block: 'nearest' });
});
openLink.addEventListener('click', (e) => {
  if (!builtUrl) return e.preventDefault();
  if (new URL(openLink.href, window.location.href).hash === window.location.hash) {
    e.preventDefault();
    setMode('preview');
  }
});
window.addEventListener('hashchange', () => void syncFromHash());
void syncFromHash();
