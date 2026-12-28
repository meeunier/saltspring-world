import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { usage } from './usage.ts';

const templatePath = new URL('./analytics/posthog-footer.html', import.meta.url);
const templateHtml = readFileSync(templatePath, 'utf8');
const footerCode = templateHtml.match(/^<script>\s*([\s\S]*?)\s*<\/script>\s*$/)?.[1] ?? '';

class FakeElement {
  constructor(tag, { id = '', attrs = {}, text = '', hidden = false, value = '', parent = null } = {}) {
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.attrs = new Map(Object.entries(attrs));
    if (id) this.attrs.set('id', id);
    this.textContent = text;
    this.hidden = hidden;
    this.value = value;
    this.children = [];
    this.listeners = new Map();
    this.classList = {
      set: new Set(),
      add: (c) => this.classList.set.add(c),
      contains: (c) => this.classList.set.has(c),
    };
    this.popoverOpen = false;
    this.parentElement = parent;
    if (parent) parent.append(this);
  }
  append(...nodes) {
    for (const node of nodes) {
      node.parentElement = this;
      this.children.push(node);
    }
  }
  getAttribute(name) {
    return this.attrs.has(name) ? this.attrs.get(name) : null;
  }
  setAttribute(name, val) {
    this.attrs.set(name, String(val));
  }
  removeAttribute(name) {
    this.attrs.delete(name);
  }
  hasAttribute(name) {
    return this.attrs.has(name);
  }
  get href() {
    const raw = this.getAttribute('href') || '';
    if (!raw || raw.startsWith('mailto:') || /^https?:/i.test(raw)) return raw;
    return new URL(raw, 'https://saltspring.world').href;
  }
  matches(selector) {
    if (selector === ':popover-open') return this.popoverOpen;
    for (const part of selector.split(',').map((s) => s.trim())) {
      if (part === 'a[href]' && this.tagName === 'A' && this.hasAttribute('href')) return true;
      if (part === 'button' && this.tagName === 'BUTTON') return true;
      if (part === '[hidden]' && this.hidden) return true;
      if (part === 'canvas[data-webgpu]' && this.tagName === 'CANVAS' && this.hasAttribute('data-webgpu')) return true;
      if (part === 'canvas[data-webgpu]:not([hidden])' && this.tagName === 'CANVAS' && this.hasAttribute('data-webgpu') && !this.hidden) return true;
      if (part === 'canvas' && this.tagName === 'CANVAS') return true;
      if (part === '.antoine-welcome' && this.classList.contains('antoine-welcome')) return true;
      if (part === '.card-actions' && this.classList.contains('card-actions')) return true;
      if (part.startsWith('#') && !part.includes(' ') && this.id === part.slice(1)) return true;
      if (part.includes(' ')) {
        const [anc, desc] = part.split(/\s+/, 2);
        if (this.matches(desc) && this.parentElement?.closest(anc)) return true;
      }
      if (part === '.find' && this.classList.contains('find')) return true;
      if (part === 'ui-segmented-control' && this.tagName === 'UI-SEGMENTED-CONTROL') return true;
      if (part === 'input' && this.tagName === 'INPUT') return true;
    }
    return false;
  }
  closest(selector) {
    let cur = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelector(selector) {
    for (const child of this.children) {
      if (child.matches(selector)) return child;
      const found = child.querySelector(selector);
      if (found) return found;
    }
    return null;
  }
  querySelectorAll(selector) {
    const out = [];
    for (const child of this.children) {
      if (child.matches(selector)) out.push(child);
      out.push(...child.querySelectorAll(selector));
    }
    return out;
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  removeEventListener(type, fn) {
    const list = this.listeners.get(type);
    if (!list) return;
    const i = list.indexOf(fn);
    if (i >= 0) list.splice(i, 1);
  }
  dispatch(type, event = {}) {
    const ev = { target: this, isTrusted: true, ...event };
    for (const fn of [...(this.listeners.get(type) ?? [])]) fn(ev);
  }
}

function createHarness({
  url = 'https://saltspring.world/',
  isMap = true,
  gpc = false,
  dnt = null,
  hasGpu = true,
  coarse = false,
  reduced = false,
  width = 1280,
  online = true,
  connection = undefined,
  resources = [],
  marks = [],
  preExistingQueue = undefined,
  existingPosthog = undefined,
  captureThrows = false,
} = {}) {
  const parsed = new URL(url);
  const body = new FakeElement('body');
  const head = new FakeElement('head');
  const documentElement = new FakeElement('html');
  const docListeners = new Map();
  const winListeners = new Map();
  const timers = [];
  let nowMs = 500;
  let perfObserverCb;
  const mutationCbs = [];
  const initCalls = [];
  const rawCaptures = [];
  let loadedScript;

  const elements = {};
  if (isMap) {
    elements.experience = new FakeElement('div', { id: 'experience', parent: body });
    elements.canvas = new FakeElement('canvas', { parent: elements.experience });
    elements.pins = new FakeElement('div', { id: 'pins', parent: elements.experience });
    elements.tenants = new FakeElement('dialog', { id: 'tenants', parent: elements.experience });
    elements.buildingName = new FakeElement('h2', { id: 'building-name', text: 'Places', parent: elements.tenants });
    elements.searchWrap = new FakeElement('label', { id: 'directory-search', parent: elements.tenants });
    elements.searchInput = new FakeElement('input', { parent: elements.searchWrap });
    elements.tenantList = new FakeElement('div', { id: 'tenant-list', parent: elements.tenants });
    elements.cardActions = new FakeElement('div', { parent: elements.experience });
    elements.cardActions.classList.add('card-actions');
    elements.more = new FakeElement('section', { id: 'more', parent: elements.experience });
    elements.lighting = new FakeElement('ui-segmented-control', { parent: elements.more });
    elements.tide = new FakeElement('input', { id: 'tide', value: '55', parent: elements.more });
    elements.moreFind = new FakeElement('button', { parent: elements.more });
    elements.moreFind.classList.add('find');
    elements.help = new FakeElement('section', { id: 'help-panel', parent: elements.experience });
    elements.cameraSteps = new FakeElement('div', { id: 'camera-steps', parent: elements.help });
    elements.zoomIn = new FakeElement('button', { id: 'in', parent: elements.cameraSteps });
    elements.zoomOut = new FakeElement('button', { id: 'out', parent: elements.cameraSteps });
    elements.north = new FakeElement('button', { id: 'north', parent: elements.cameraSteps });
    elements.orbit = new FakeElement('button', { id: 'orbit', attrs: { 'aria-pressed': 'false' }, parent: elements.cameraSteps });
    elements.scrollAction = new FakeElement('select', { id: 'scroll-action', value: 'auto', parent: elements.cameraSteps });
    elements.about = new FakeElement('section', { id: 'about', parent: elements.experience });
    elements.townData = new FakeElement('a', { id: 'town-data', attrs: { href: '/ganges-osm.json', download: 'ganges-osm.json' }, parent: elements.about });
    elements.openDir = new FakeElement('button', { id: 'open-directory', parent: elements.experience });
    elements.rideBtn = new FakeElement('button', { id: 'ride', parent: elements.experience });
    elements.resetBtn = new FakeElement('button', { id: 'reset', parent: elements.experience });
    elements.backBtn = new FakeElement('button', { id: 'back', parent: elements.experience });
    elements.spotCard = new FakeElement('section', { id: 'spot-card', hidden: true, parent: elements.experience });
    elements.spotDismiss = new FakeElement('button', { id: 'spot-dismiss', parent: elements.spotCard });
    elements.buildCard = new FakeElement('section', { id: 'build-card', hidden: true, parent: elements.experience });
    elements.buildDismiss = new FakeElement('button', { id: 'build-dismiss', parent: elements.buildCard });
    elements.buildError = new FakeElement('section', { id: 'build-error', hidden: true, parent: elements.experience });
    elements.buildErrorText = new FakeElement('p', { id: 'build-error-text', parent: elements.buildError });
    elements.walkPending = new FakeElement('div', { id: 'walk-pending', hidden: true, parent: elements.experience });
    elements.reviewDialog = new FakeElement('dialog', { id: 'build-submit-dialog', parent: elements.experience });
    elements.reviewLabel = new FakeElement('label', { id: 'review-label', text: 'What should change here?', parent: elements.reviewDialog });
    elements.reviewNote = new FakeElement('textarea', { id: 'review-note', value: '', parent: elements.reviewDialog });
    elements.reviewStatus = new FakeElement('output', { id: 'build-submit-status', text: '', parent: elements.reviewDialog });
    elements.loading = new FakeElement('div', { id: 'loading', parent: body });
  }

  const document = {
    body,
    head: {
      append(node) {
        loadedScript = node;
        head.append(node);
      },
    },
    documentElement,
    createElement: (tag) => new FakeElement(tag),
    querySelector: (sel) => body.querySelector(sel),
    querySelectorAll: (sel) => body.querySelectorAll(sel),
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
  };

  const windowObj = {
    innerWidth: width,
    location: {
      origin: parsed.origin,
      pathname: parsed.pathname,
      search: parsed.search,
      hash: parsed.hash,
      href: parsed.href,
    },
    navigator: {
      globalPrivacyControl: gpc,
      doNotTrack: dnt,
      gpu: hasGpu ? {} : undefined,
      onLine: online,
      connection,
    },
    document,
    URL,
    URLSearchParams,
    WeakSet,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Math,
    RegExp,
    queueMicrotask,
    matchMedia: (q) => ({
      matches: q.includes('coarse') ? coarse : q.includes('reduce') ? reduced : false,
    }),
    performance: {
      now: () => nowMs,
      getEntriesByType: (type) => (type === 'resource' ? resources : type === 'mark' ? marks : []),
    },
    PerformanceObserver: class {
      constructor(cb) { perfObserverCb = cb; }
      observe() {}
    },
    MutationObserver: class {
      constructor(cb) { mutationCbs.push(cb); }
      observe() {}
    },
    setTimeout(fn, ms) {
      const id = timers.length + 1;
      timers.push({ id, fn, ms, cleared: false });
      return id;
    },
    clearTimeout(id) {
      const entry = timers.find((t) => t.id === id);
      if (entry) entry.cleared = true;
    },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = winListeners.get(type);
      if (!list) return;
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    },
  };
  windowObj.window = windowObj;
  windowObj.globalThis = windowObj;
  if (preExistingQueue) windowObj.__ssw = preExistingQueue;
  if (existingPosthog) windowObj.posthog = existingPosthog;

  vm.runInNewContext(footerCode, windowObj);

  function loadPostHog() {
    assert.ok(loadedScript, 'Expected PostHog script element to be appended');
    windowObj.posthog = {
      init(token, config) {
        initCalls.push({ token, config });
      },
      capture(name, properties) {
        if (captureThrows) throw new Error('Simulated PostHog failure');
        rawCaptures.push({ event: name, properties: JSON.parse(JSON.stringify(properties ?? {})) });
      },
    };
    loadedScript.onload();
  }

  function emitMark(name, startTime) {
    nowMs = startTime;
    const entry = { name, startTime };
    marks.push(entry);
    perfObserverCb?.({ getEntries: () => [entry] });
  }

  function triggerMutation(changes = [{ target: elements.experience, addedNodes: [] }]) {
    for (const cb of mutationCbs) cb(changes);
  }

  function fireDocClick(target, { isTrusted = true } = {}) {
    for (const fn of docListeners.get('click') ?? []) fn({ target, isTrusted });
  }

  function fireWinKeydown(key, { isTrusted = true } = {}) {
    for (const fn of winListeners.get('keydown') ?? []) fn({ key, isTrusted, metaKey: false, ctrlKey: false, altKey: false });
  }

  function runTimers() {
    for (const t of [...timers]) {
      if (!t.cleared) {
        t.cleared = true;
        t.fn();
      }
    }
  }

  async function flushMicrotasks() {
    await new Promise((r) => queueMicrotask(r));
    await new Promise((r) => queueMicrotask(r));
  }

  return {
    window: windowObj,
    elements,
    initCalls,
    rawCaptures,
    get loadedScript() { return loadedScript; },
    setNow: (ms) => { nowMs = ms; },
    loadPostHog,
    emitMark,
    triggerMutation,
    fireDocClick,
    fireWinKeydown,
    runTimers,
    flushMicrotasks,
  };
}

test('Netlify footer template enforces single PROJECT_TOKEN placeholder and zero live tokens', () => {
  assert.ok(footerCode.length > 500, 'Footer template should contain inline script');
  assert.equal(templateHtml.match(/PROJECT_TOKEN/g)?.length, 1, 'PROJECT_TOKEN must appear exactly once');
  for (const file of ['analytics/posthog-footer.html', 'analytics/README.md', 'usage.ts', 'tour.ts', 'ride/index.ts']) {
    const text = readFileSync(new URL('./' + file, import.meta.url), 'utf8');
    assert.ok(!/phc_[A-Za-z0-9_-]{8,}/.test(text), 'Must never include live PostHog token in ' + file);
  }
});

test('Production origin, GPC, DNT, and existing PostHog gates prevent loading', () => {
  for (const opts of [
    { url: 'http://localhost:5173/' },
    { url: 'https://deploy-preview-9--saltspring.netlify.app/' },
    { url: 'https://saltspring.world/', gpc: true },
    { url: 'https://saltspring.world/', dnt: '1' },
    { url: 'https://saltspring.world/', existingPosthog: {} },
  ]) {
    const h = createHarness(opts);
    assert.equal(h.loadedScript, undefined);
    assert.equal(typeof h.window.__ssw, 'function');
    h.window.__ssw(['d', 'fulford', 5]);
    assert.equal(h.rawCaptures.length, 0);
  }
});

test('PostHog config and recursive before_send strip SDK automatic nested attribution, PII, queries, hashes, and rogue events', () => {
  const h = createHarness({ url: 'https://saltspring.world/#spot?x=48.12&y=3.1&z=450&correction=private+note' });
  h.loadPostHog();
  assert.equal(h.initCalls.length, 1);
  const { token, config } = h.initCalls[0];
  assert.equal(token, 'PROJECT_TOKEN');
  assert.equal(config.person_profiles, 'never');
  assert.equal(config.autocapture, false);
  assert.equal(config.disable_session_recording, true);
  assert.equal(config.disable_capture_url_hashes, true);
  assert.equal(config.save_campaign_params, false);
  assert.equal(config.respect_dnt, true);
  assert.equal(config.capture_exceptions, false);
  assert.equal(config.get_current_url('https://saltspring.world/?utm_source=x#spot?x=1'), 'https://saltspring.world/');
  assert.ok(config.property_denylist.includes('ph_keyword'));
  assert.ok(config.property_denylist.includes('$client_session_props'));

  // Rogue / autocapture / exception events are dropped.
  for (const bad of ['$autocapture', '$rageclick', '$exception', '$web_vitals', 'Random event']) {
    assert.equal(config.before_send({ event: bad, properties: {} }), null);
  }

  for (const event of ['$pageview', '$pageleave', 'Map load', 'Map destination']) {
    const { properties } = config.before_send({ event, properties: {
      $ip: '192.0.2.5', $geoip_disable: false, $geoip_city_name: 'Example', $geoip_latitude: 10,
    } });
    assert.equal(properties.$ip, '0.0.0.0');
    assert.equal(properties.$geoip_disable, true);
    assert.equal(properties.$geoip_city_name, undefined);
    assert.equal(properties.$geoip_latitude, undefined);
  }

  // Realistic PostHog SDK automatic event with nested session attribution & campaign params.
  const dirtyPageview = {
    event: '$pageview',
    $set: { $browser: 'Chrome' },
    $set_once: { $initial_current_url: 'https://saltspring.world/?secret=1#world?l=Home' },
    $groups: { team: 'private' },
    properties: {
      $current_url: 'https://saltspring.world/?utm_source=fb&gclid=abc#spot?x=1&correction=secret+name',
      $pathname: '/?bad=1#hash',
      $referrer: 'https://www.google.com/search?q=private+person+salt+spring',
      $referring_domain: 'www.google.com',
      $session_entry_url: 'https://saltspring.world/?fbclid=xyz#build?v=1&title=Secret',
      $session_entry_host: 'saltspring.world',
      $session_entry_pathname: '/',
      $session_entry_referrer: 'https://forum.example.org/private/topic/123?token=abc',
      $session_entry_referring_domain: 'forum.example.org',
      $session_entry_utm_source: 'newsletter',
      $session_entry_gclid: 'click123',
      $session_entry_ph_keyword: 'private search term',
      $client_session_props: {
        sessionId: 'sess-1',
        props: {
          r: 'https://www.google.com/search?q=private+person',
          u: 'https://saltspring.world/?utm_medium=email#spot?x=1',
        },
      },
      $initial_person_info: { r: 'https://example.net/path', u: 'https://saltspring.world/?a=b' },
      $initial_utm_source: 'secret_campaign',
      $set: { email: 'user@example.com' },
      $set_once: { $initial_referrer: 'https://example.net/secret' },
      ph_keyword: 'private search term',
      utm_source: 'x',
      gclid: '123',
      fbclid: '456',
      $raw_user_agent: 'Mozilla/5.0 Secret',
      $elements: [{ tag_name: 'button' }],
      $exception_list: [{ value: 'TypeError stack' }],
      nested_sdk_blob: {
        r: 'https://news.example.com/private/article?id=5',
        u: 'https://saltspring.world/?token=99#view?x=1',
        leaked_note: 'open #spot?x=1&correction=phone',
      },
    },
  };

  const cleaned = config.before_send(dirtyPageview);
  assert.ok(cleaned);
  assert.equal(cleaned.$set, undefined);
  assert.equal(cleaned.$set_once, undefined);
  assert.equal(cleaned.$groups, undefined);
  assert.equal(cleaned.properties.$current_url, 'https://saltspring.world/');
  assert.equal(cleaned.properties.$pathname, '/');
  assert.equal(cleaned.properties.$referrer, 'https://www.google.com');
  assert.equal(cleaned.properties.$session_entry_url, 'https://saltspring.world/');
  assert.equal(cleaned.properties.$session_entry_referrer, 'https://forum.example.org');
  assert.equal(cleaned.properties.entry_mode, 'spot_pin');
  assert.equal(cleaned.properties.entry_link_type, 'spot_correction');
  assert.equal(cleaned.properties.viewport_class, 'desktop');
  assert.equal(cleaned.properties.input_mode, 'pointer');

  const serialized = JSON.stringify(cleaned);
  for (const forbidden of [
    'private',
    'secret',
    'utm_',
    'gclid',
    'fbclid',
    'ph_keyword',
    '$client_session_props',
    '$initial_',
    '$set',
    '$elements',
    '$exception',
    '$raw_user_agent',
    'correction=',
    '#spot?',
    '#world?',
    '#build?',
    'token=',
  ]) {
    assert.ok(!serialized.includes(forbidden), `Sanitized event must not contain ${forbidden}: ${serialized}`);
  }
});

test('Early events before footer init and before PostHog onload are queued and flushed in order', async () => {
  const h = createHarness({
    url: 'https://saltspring.world/#fulford',
    preExistingQueue: [
      ['l', 1],
      ['d', 'fulford', 5],
      ['i', 1],
    ],
  });
  await h.flushMicrotasks();
  h.window.__ssw(['d', 'place/mobys-pub', 1]);
  await h.flushMicrotasks();
  assert.equal(h.rawCaptures.length, 0, 'Nothing captured before PostHog onload');

  h.loadPostHog();
  const dests = h.rawCaptures.filter((c) => c.event === 'Map destination');
  assert.equal(dests.length, 2, 'Both early destinations should flush without overwriting');
  assert.deepEqual(dests.map((d) => d.properties.destination), ['fulford', 'place/mobys-pub']);
  assert.equal(dests[0].properties.source, 'entry_link');
});

test('Map load measures 95 KB opening asset, distinguishes caches, and reports picture & detail stages', () => {
  // 1. Real 95 KB network transfer (previously missed by 128 KiB threshold).
  const hNet = createHarness({
    resources: [
      {
        name: 'https://saltspring.world/assets/harbour-CpvHPcqi.bin',
        encodedBodySize: 95145,
        decodedBodySize: 95145,
        transferSize: 95400,
        workerStart: 0,
        deliveryType: '',
        responseStatus: 200,
        responseStart: 100,
        responseEnd: 250,
      },
      {
        name: 'https://saltspring.world/assets/scene-detail.js',
        encodedBodySize: 354000,
        decodedBodySize: 739000,
        transferSize: 354400,
        workerStart: 0,
        deliveryType: '',
        responseStatus: 200,
        responseStart: 400,
        responseEnd: 520,
      },
    ],
  });
  hNet.loadPostHog();
  hNet.window.__ssw(['i', 0]);
  hNet.emitMark('harbour-interactive', 320);
  hNet.emitMark('harbour-picture', 410);
  hNet.emitMark('harbour-detail', 620);

  const load = hNet.rawCaptures.find((c) => c.event === 'Map load');
  assert.equal(load.properties.interactive_ms, 300);
  assert.equal(load.properties.download_sample, 'map_asset');
  assert.equal(load.properties.download_mbps_band, '5_to_10');
  assert.equal(load.properties.opening_mode, 'aerial');

  const stages = hNet.rawCaptures.filter((c) => c.event === 'Map load stage');
  assert.equal(stages.length, 2);
  assert.equal(stages[0].properties.stage, 'picture');
  assert.equal(stages[0].properties.elapsed_ms, 400);
  assert.equal(stages[1].properties.stage, 'detail');
  assert.equal(stages[1].properties.download_sample, 'map_asset');

  // 2. Service worker cache distinction.
  const hSw = createHarness({
    resources: [{
      name: 'https://saltspring.world/assets/harbour-CpvHPcqi.bin',
      encodedBodySize: 95145,
      decodedBodySize: 95145,
      transferSize: 0,
      workerStart: 12,
      deliveryType: '',
      responseStatus: 200,
      responseStart: 20,
      responseEnd: 35,
    }],
  });
  hSw.loadPostHog();
  hSw.emitMark('harbour-interactive', 180);
  assert.equal(hSw.rawCaptures.find((c) => c.event === 'Map load').properties.download_sample, 'service_worker');

  // 3. Browser HTTP cache distinction.
  const hCache = createHarness({
    resources: [{
      name: 'https://saltspring.world/assets/harbour-CpvHPcqi.bin',
      encodedBodySize: 95145,
      decodedBodySize: 95145,
      transferSize: 0,
      workerStart: 0,
      deliveryType: 'cache',
      responseStatus: 200,
      responseStart: 20,
      responseEnd: 25,
    }],
  });
  hCache.loadPostHog();
  hCache.emitMark('harbour-interactive', 180);
  assert.equal(hCache.rawCaptures.find((c) => c.event === 'Map load').properties.download_sample, 'cache');

  // 4. Revalidated 304 distinction.
  const hReval = createHarness({
    resources: [{
      name: 'https://saltspring.world/assets/harbour-CpvHPcqi.bin',
      encodedBodySize: 95145,
      decodedBodySize: 95145,
      transferSize: 180,
      workerStart: 0,
      deliveryType: '',
      responseStatus: 304,
      responseStart: 20,
      responseEnd: 40,
    }],
  });
  hReval.loadPostHog();
  hReval.emitMark('harbour-interactive', 180);
  assert.equal(hReval.rawCaptures.find((c) => c.event === 'Map load').properties.download_sample, 'revalidated');
});

test('Map renderer distinguishes default WebGL from explicit ?webgpu and fallbacks', () => {
  // Default (no ?webgpu) with WebGPU browser support -> immediate webgl/default, no 15s wait!
  const hDefault = createHarness({ url: 'https://saltspring.world/', hasGpu: true });
  hDefault.loadPostHog();
  hDefault.emitMark('harbour-interactive', 200);
  const rDefault = hDefault.rawCaptures.find((c) => c.event === 'Map renderer');
  assert.deepEqual(rDefault.properties, {
    renderer: 'webgl',
    renderer_reason: 'default',
    webgpu_supported: true,
    gpu_requested: false,
  });

  // Explicit ?webgpu when browser lacks navigator.gpu -> no_webgpu_api.
  const hNoApi = createHarness({ url: 'https://saltspring.world/?webgpu', hasGpu: false });
  hNoApi.loadPostHog();
  hNoApi.emitMark('harbour-interactive', 200);
  assert.equal(hNoApi.rawCaptures.find((c) => c.event === 'Map renderer').properties.renderer_reason, 'no_webgpu_api');

  // Explicit ?webgpu with fallback signal usage('g') -> gpu_unavailable.
  const hFail = createHarness({ url: 'https://saltspring.world/?webgpu', hasGpu: true });
  hFail.loadPostHog();
  hFail.emitMark('harbour-interactive', 200);
  hFail.window.__ssw(['g']);
  assert.equal(hFail.rawCaptures.find((c) => c.event === 'Map renderer').properties.renderer_reason, 'gpu_unavailable');

  // Explicit ?webgpu active then webgpu_layer_hidden.
  const hActive = createHarness({ url: 'https://saltspring.world/?water=webgpu', hasGpu: true });
  hActive.loadPostHog();
  hActive.emitMark('harbour-interactive', 200);
  const gpuCanvas = new FakeElement('canvas', { attrs: { 'data-webgpu': '' }, hidden: false, parent: hActive.elements.experience });
  hActive.triggerMutation([{ target: gpuCanvas, addedNodes: [] }]);
  gpuCanvas.hidden = true;
  hActive.triggerMutation([{ target: gpuCanvas, addedNodes: [] }]);
  hActive.elements.experience.children = hActive.elements.experience.children.filter(c => c !== gpuCanvas);
  hActive.triggerMutation();
  const renderers = hActive.rawCaptures.filter((c) => c.event === 'Map renderer').map((c) => [c.properties.renderer, c.properties.renderer_reason]);
  assert.deepEqual(renderers, [['webgpu', 'active'], ['webgl', 'webgpu_layer_hidden'], ['webgl', 'gpu_lost_or_error']]);
});

test('Destinations suppress intermediate harbour resets, reject raw hashes, and track first engagement once', async () => {
  const h = createHarness();
  h.loadPostHog();
  h.emitMark('harbour-interactive', 200);
  h.setNow(1500);

  // Clicking a pin that resets to harbour synchronously then selects place/mobys-pub.
  const pin = new FakeElement('button', { parent: h.elements.pins });
  h.fireDocClick(pin);
  h.window.__ssw(['d', 'harbour', 0]);
  h.window.__ssw(['d', 'place/mobys-pub', 1]);
  await h.flushMicrotasks();

  // Invalid destination strings must be rejected.
  h.window.__ssw(['d', '#spot?x=1&y=2', 0]);
  h.window.__ssw(['d', 'NOT A VALID SLUG', 0]);
  await h.flushMicrotasks();

  const dests = h.rawCaptures.filter((c) => c.event === 'Map destination');
  assert.equal(dests.length, 1);
  assert.deepEqual(dests[0].properties, {
    destination: 'place/mobys-pub',
    destination_group: 'place',
    source: 'pin',
  });

  // First engagement fired exactly once with timing since interactive.
  h.window.__ssw(['d', 'fulford', 5]);
  await h.flushMicrotasks();
  const engagements = h.rawCaptures.filter((c) => c.event === 'Map engagement');
  assert.equal(engagements.length, 1);
  assert.equal(engagements[0].properties.action, 'destination');
  assert.equal(engagements[0].properties.since_interactive_ms, 1300);
});

test('Directory search buckets, roam progress & deduped abilities, pins/share, review, previews, controls, and outbound stay privacy-safe', async () => {
  const h = createHarness();
  h.loadPostHog();
  h.emitMark('harbour-interactive', 200);

  // Directory open, debounced search (query text NEVER sent), selection.
  h.fireDocClick(h.elements.openDir);
  h.elements.tenants.setAttribute('open', '');
  h.triggerMutation();
  h.elements.searchInput.value = 'sensitive user query';
  const btn1 = new FakeElement('button', { parent: h.elements.tenantList });
  const btn2 = new FakeElement('button', { parent: h.elements.tenantList });
  h.elements.searchInput.dispatch('input', { isTrusted: true });
  h.runTimers();
  h.fireDocClick(btn1);
  await h.flushMicrotasks(); // Native clicks can yield between capture and the button handler.
  h.window.__ssw(['d', 'place/tree-house-cafe', 1]);
  await h.flushMicrotasks();
  assert.ok(btn2);

  // Walk & Ride lifecycle + ability dedupe + coarse exit.
  h.fireDocClick(h.elements.rideBtn);
  h.window.__ssw(['R', 4, 'bicycle', 'ganges', 0]);
  h.window.__ssw(['r', 1, 1]);
  h.window.__ssw(['r', 2, 0, 0]);
  h.window.__ssw(['r', 2, 1, 0]);
  h.window.__ssw(['R', 0]); // bell 1
  h.window.__ssw(['R', 0]); // bell 2 (deduped!)
  h.window.__ssw(['R', 4, 'bonneville', 'ganges', 6]);
  h.window.__ssw(['R', 5, 'road', 0]);
  h.setNow(25000);
  h.window.__ssw(['r', 3, 180]);

  // Pin drop (vessel surface without boat ID or coords), share, review, preview.
  h.window.__ssw(['p', 2]);
  h.window.__ssw(['s', 1, 0, 'copied']);
  h.elements.reviewNote.value = 'My private phone 555-0199';
  h.elements.reviewDialog.setAttribute('open', '');
  h.triggerMutation();
  h.elements.reviewStatus.textContent = 'Received for review. Reference deadbeef0123456789abcdef';
  h.triggerMutation();
  h.window.__ssw(['w', 0, 'swans', 2]);
  h.window.__ssw(['w', 1, 'tree-house-cafe']);

  // Controls: time_of_day ignored when #more closed, emitted when open; tide band on change.
  h.elements.lighting.dispatch('valuechange', { detail: { value: 'Sunset' } });
  h.elements.more.popoverOpen = true;
  h.elements.lighting.dispatch('valuechange', { detail: { value: 'Sunset' } });
  h.elements.tide.value = '85';
  h.elements.tide.dispatch('change', { isTrusted: true });

  // Outbound categorized link (never emits raw href).
  const bizLink = new FakeElement('a', { attrs: { href: 'https://secret-business.example.com/private?id=7' }, parent: h.elements.cardActions });
  h.fireDocClick(bizLink);

  const dirEvents = h.rawCaptures.filter((c) => c.event === 'Map directory');
  assert.deepEqual(dirEvents.map((e) => e.properties.action), ['open', 'search', 'select']);
  assert.equal(dirEvents[1].properties.result_bucket, '2_5');
  assert.equal(dirEvents[2].properties.destination, 'place/tree-house-cafe');

  const roamEvents = h.rawCaptures.filter((c) => c.event === 'Map roam');
  assert.equal(roamEvents.filter((e) => e.properties.action === 'ability').length, 1, 'Repeated bell must be deduped');
  assert.equal(roamEvents.find(e => e.properties.action === 'ability').properties.ability, 'sound');
  const roamExit = roamEvents.find((e) => e.properties.action === 'exit');
  assert.equal(roamExit.properties.distance_band, '100m');
  assert.equal(roamExit.properties.duration_band, '10_30s');
  assert.equal(roamExit.properties.vehicle, 'bonneville');
  assert.equal(roamExit.properties.area, 'road');

  const pinEvent = h.rawCaptures.find((c) => c.event === 'Map pin');
  assert.deepEqual(pinEvent.properties, { action: 'drop', pin_surface: 'vessel', source: 'user' });

  const reviewEvents = h.rawCaptures.filter((c) => c.event === 'Map review');
  assert.deepEqual(reviewEvents.map((e) => e.properties.action), ['open', 'submitted']);

  const controls = h.rawCaptures.filter((c) => c.event === 'Map control');
  assert.equal(controls.filter((c) => c.properties.control === 'time_of_day').length, 1);
  assert.equal(controls.find((c) => c.properties.control === 'tide').properties.value, 'high');

  const outbound = h.rawCaptures.find((c) => c.event === 'Map outbound');
  assert.deepEqual(outbound.properties, { category: 'business_website', surface: 'place_card' });

  const allJson = JSON.stringify(h.rawCaptures);
  for (const leak of ['sensitive user query', '555-0199', 'deadbeef0123456789abcdef', 'secret-business.example.com', 'id=7']) {
    assert.ok(!allJson.includes(leak), `No private text/URL/receipt should appear in captures: ${leak}`);
  }
});

test('Analytics failures never throw out of usage helper or footer handlers', () => {
  const prevWindow = globalThis.window;
  try {
    globalThis.window = {
      __ssw() { throw new Error('Broken sink'); },
    };
    assert.doesNotThrow(() => usage('d', 'fulford', 5));

    globalThis.window = {};
    for (let i = 0; i < 80; i++) usage('d', 'fulford', 5);
    assert.equal(globalThis.window.__ssw.length, 64, 'Early queue is bounded at 64 entries');
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }

  const h = createHarness({ captureThrows: true });
  h.loadPostHog();
  assert.doesNotThrow(() => {
    h.emitMark('harbour-interactive', 250);
    h.window.__ssw(['d', 'fulford', 5]);
    h.fireDocClick(h.elements.townData);
  });
});

test('Entry mode & shared link classification works before interaction and handles invalid destination override', async () => {
  const cases = [
    ['https://saltspring.world/', 'default', 'none'],
    ['https://saltspring.world/#fulford', 'destination', 'destination'],
    ['https://saltspring.world/#spot?x=1&y=2&z=3', 'spot_pin', 'spot_pin'],
    ['https://saltspring.world/#spot?x=1&correction=fix', 'spot_pin', 'spot_correction'],
    ['https://saltspring.world/#view?x=1&y=2', 'shared_view', 'shared_view'],
    ['https://saltspring.world/#world?v=1&k=place', 'personal_world', 'personal_world'],
    ['https://saltspring.world/#build?v=1&shop=a', 'storefront_build', 'storefront_build'],
    ['https://saltspring.world/#walk', 'walk', 'destination'],
    ['https://saltspring.world/#ride', 'ride', 'destination'],
    ['https://saltspring.world/fulford', 'legacy_route', 'legacy_route'],
    ['https://saltspring.world/#not%20valid!', 'invalid_link', 'invalid_link'],
  ];
  for (const [url, expectedMode, expectedLink] of cases) {
    const h = createHarness({ url });
    h.loadPostHog();
    const pv = h.initCalls[0].config.before_send({ event: '$pageview', properties: { $current_url: url } });
    assert.equal(pv.properties.entry_mode, expectedMode, url);
    assert.equal(pv.properties.entry_link_type, expectedLink, url);
  }

  // Unrecognized slug hash overridden to invalid_link when tour.ts does not resolve any canonical stop.
  const hInvalid = createHarness({ url: 'https://saltspring.world/#nonexistent-stop' });
  hInvalid.loadPostHog();
  hInvalid.window.__ssw(['l', 1]);
  hInvalid.window.__ssw(['i', 0]);
  hInvalid.emitMark('harbour-interactive', 300);
  const load = hInvalid.rawCaptures.find((c) => c.event === 'Map load');
  assert.equal(load.properties.entry_mode, 'invalid_link');
  assert.equal(load.properties.entry_link_type, 'invalid_link');
  assert.equal(load.properties.entry_destination, undefined);

  const preview = createHarness({ url: 'https://saltspring.world/#build?s=tree-house-cafe' });
  preview.loadPostHog();
  const send = preview.window.__ssw;
  const openBuild = () => {
    send(['l', 1]);
    send(['c']);
    send(['w', 1, 'tree-house-cafe']);
  };
  openBuild();
  send(['i', 0]);
  await preview.flushMicrotasks();
  openBuild(); // Reposition the same preview when scene detail arrives.
  await preview.flushMicrotasks();
  send(['l', 0]);
  send(['d', '']);
  await preview.flushMicrotasks(); // The error dialog appears after destination processing.
  preview.elements.buildError.hidden = false;
  preview.elements.buildErrorText.textContent = 'Ask your chat to resend the full map link.';
  preview.triggerMutation();
  assert.deepEqual(preview.rawCaptures.filter(e => e.event === 'Map preview').map(e => [e.properties.action, e.properties.source]),
    [['open', 'entry_link'], ['invalid', 'hash_change']]);
});

test('Load issues, retry clicks, directory close/easter-egg, and canvas camera engagement work cleanly', () => {
  const h = createHarness();
  h.loadPostHog();
  h.emitMark('harbour-interactive', 200);

  // First camera gesture engages once.
  h.elements.canvas.dispatch('wheel', { isTrusted: true });
  h.elements.canvas.dispatch('wheel', { isTrusted: true });
  const engagements = h.rawCaptures.filter((c) => c.event === 'Map engagement');
  assert.equal(engagements.length, 1);
  assert.equal(engagements[0].properties.action, 'camera');

  // Retry button appearance + click records failed + retry.
  const retry = new FakeElement('button', { id: 'retry-detail', text: 'Fulford unavailable. Retry', parent: h.elements.experience });
  h.triggerMutation([{ target: h.elements.experience, addedNodes: [retry] }]);
  h.fireDocClick(retry);
  const issues = h.rawCaptures.filter((c) => c.event === 'Map load issue');
  assert.deepEqual(issues.map((i) => [i.properties.stage, i.properties.action]), [['fulford', 'failed'], ['fulford', 'retry']]);

  // Directory Antoine Easter egg + close without selecting (never leaks query text).
  h.elements.tenants.setAttribute('open', '');
  h.triggerMutation();
  h.elements.searchInput.value = 'antoine';
  const welcome = new FakeElement('figure', { parent: h.elements.tenantList });
  welcome.classList.add('antoine-welcome');
  h.elements.searchInput.dispatch('input', { isTrusted: true });
  h.runTimers();
  h.elements.tenants.removeAttribute('open');
  h.elements.tenants.dispatch('close');
  const dir = h.rawCaptures.filter((c) => c.event === 'Map directory');
  assert.deepEqual(dir.map((d) => d.properties.action), ['open', 'search', 'close']);
  assert.equal(dir[1].properties.easter_egg, true);
  assert.equal(dir[1].properties.result_bucket, '0');
  assert.ok(!JSON.stringify(dir).includes('antoine'));
});

test('Following a ride link retains its source across the vehicle download without counting engagement', async () => {
  const h = createHarness({ url: 'https://saltspring.world/#ride' });
  h.loadPostHog();
  const send = h.window.__ssw;
  send(['l', 1]);
  send(['d', 'ride', -1]);
  send(['i', 1]);
  await h.flushMicrotasks();
  send(['R', 4, 'bicycle', 'ganges', 0]);
  send(['d', 'ride', -1]);
  send(['r', 1, 1]);
  await h.flushMicrotasks();
  assert.deepEqual(h.rawCaptures.map(e => [e.event, e.properties.source]), [
    ['Map destination', 'entry_link'], ['Map roam', 'entry_link'],
  ]);
  send(['r', 2, 0, 0]);
  assert.equal(h.rawCaptures.filter(e => e.event === 'Map engagement').length, 1);
});

test('Scene taps and camera gestures replace a previous search source before the map changes region', async () => {
  const h = createHarness();
  h.loadPostHog();
  const { canvas, tenantList, searchInput, zoomOut, pins } = h.elements;
  const select = async (stop) => {
    h.window.__ssw(['d', stop, 0]);
    await h.flushMicrotasks();
  };
  searchInput.value = 'village';
  h.fireDocClick(new FakeElement('button', { parent: tenantList }));
  await select('downtown-ganges');
  canvas.dispatch('pointerdown', { button: 0, pointerId: 1 });
  await select('thrifty-foods'); // pointerup resolves the shop before click
  h.fireDocClick(canvas);
  h.fireDocClick(zoomOut);
  await select('island');
  pins.dispatch('wheel');
  await select('harbour');
  h.fireDocClick(new FakeElement('button', { parent: tenantList }));
  await select('marina');
  canvas.dispatch('gesturechange');
  await select('island');
  assert.deepEqual(h.rawCaptures.filter(e => e.event === 'Map destination').map(e => e.properties.source),
    ['search', 'surface_tap', 'control', 'pan_region', 'search', 'pan_region']);

  // Double-tap zoom can switch regions without any pointer movement.
  const zoom = createHarness();
  zoom.loadPostHog();
  zoom.elements.canvas.dispatch('pointerdown', { button: 0, pointerId: 1 });
  zoom.window.__ssw(['d', 'island', 0]);
  await zoom.flushMicrotasks();
  assert.equal(zoom.rawCaptures.find(e => e.event === 'Map destination').properties.source, 'pan_region');
  assert.equal(zoom.rawCaptures.find(e => e.event === 'Map engagement').properties.action, 'camera');
});

test('Starting Ride while walking preserves the last Walk vehicle and area until exit', () => {
  const h = createHarness();
  h.loadPostHog();
  const send = h.window.__ssw;
  send(['r', 1, 0]);
  send(['R', 4, 'bicycle', 'road', 0]);
  send(['r', 3, 42]);
  send(['r', 1, 1]);
  const events = h.rawCaptures.filter(e => e.event === 'Map roam').map(e => e.properties);
  assert.deepEqual(events.map(p => [p.action, p.mode, p.vehicle, p.area]), [
    ['enter', 'walk', 'foot', 'ganges'],
    ['exit', 'walk', 'foot', 'ganges'],
    ['enter', 'ride', 'bicycle', 'road'],
  ]);
});
