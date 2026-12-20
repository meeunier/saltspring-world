import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { feedbackStatus, submitFeedback } from './feedback/client.ts';
import {
  FEEDBACK_STORAGE_KEY,
  createFeedbackService,
  mountWorldFeedback,
  normalizeFeedbackMessage,
  resolveFeedbackBase,
  sanitizeFeedbackContext,
} from './feedback/world.ts';

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function makeMemoryStorage() {
  const map = new Map();
  return {
    map,
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
  };
}

function makeFakeDom() {
  const docListeners = new Map();
  const doc = {
    visibilityState: 'visible',
    createElement(tag) {
      const attrs = new Map();
      return {
        tagName: tag.toUpperCase(),
        type: '',
        className: '',
        textContent: '',
        hidden: false,
        disabled: false,
        isConnected: true,
        focused: false,
        onclick: null,
        setAttribute(name, value) {
          attrs.set(name, String(value));
        },
        getAttribute(name) {
          return attrs.get(name) ?? null;
        },
        focus() {
          this.focused = true;
        },
      };
    },
    addEventListener(type, fn) {
      const list = docListeners.get(type) ?? [];
      list.push(fn);
      docListeners.set(type, list);
    },
    removeEventListener(type, fn) {
      const list = docListeners.get(type) ?? [];
      docListeners.set(type, list.filter((item) => item !== fn));
    },
    dispatchVisibility(state) {
      this.visibilityState = state;
      for (const fn of docListeners.get('visibilitychange') ?? []) fn();
    },
  };

  const dialogListeners = new Map();
  const dialog = {
    open: false,
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
      for (const fn of dialogListeners.get('close') ?? []) fn();
    },
    getBoundingClientRect() {
      return { left: 100, right: 500, top: 100, bottom: 400 };
    },
    addEventListener(type, fn) {
      const list = dialogListeners.get(type) ?? [];
      list.push(fn);
      dialogListeners.set(type, list);
    },
    removeEventListener(type, fn) {
      const list = dialogListeners.get(type) ?? [];
      dialogListeners.set(type, list.filter((item) => item !== fn));
    },
  };

  const makeButton = (hidden = false) => {
    const attrs = new Map();
    return {
      hidden,
      disabled: false,
      title: '',
      isConnected: true,
      focused: false,
      onclick: null,
      setAttribute(name, value) {
        attrs.set(name, String(value));
      },
      getAttribute(name) {
        return attrs.get(name) ?? null;
      },
      focus() {
        this.focused = true;
      },
    };
  };

  const elements = {
    dialog,
    form: { onsubmit: null },
    contextMeta: { textContent: '' },
    message: {
      value: '',
      disabled: false,
      focused: false,
      oninput: null,
      focus() {
        this.focused = true;
      },
    },
    count: { textContent: '0 / 2000' },
    send: makeButton(false),
    status: { textContent: '' },
    notice: { hidden: true },
    noticeDismiss: makeButton(false),
    shoreButton: makeButton(true),
    fuelButton: makeButton(true),
  };

  const placeActions = {
    children: [],
    append(...nodes) {
      this.children.push(...nodes);
    },
  };

  return { doc, elements, placeActions };
}

test('endpoint validation enforces contract rules and hides integration when absent or invalid', async () => {
  assert.equal(resolveFeedbackBase(undefined), null);
  assert.equal(resolveFeedbackBase(''), null);
  assert.equal(resolveFeedbackBase('   '), null);
  assert.equal(resolveFeedbackBase('https://feedback.example.test/'), null);
  assert.equal(resolveFeedbackBase('https://feedback.example.test/v1'), null);
  assert.equal(resolveFeedbackBase('https://feedback.example.test?a=1'), null);
  assert.equal(resolveFeedbackBase('https://feedback.example.test#frag'), null);
  assert.equal(resolveFeedbackBase('https://user:pass@feedback.example.test'), null);
  assert.equal(resolveFeedbackBase('http://feedback.example.test'), null);

  assert.equal(resolveFeedbackBase('https://feedback.example.test'), 'https://feedback.example.test');
  assert.equal(resolveFeedbackBase('http://localhost:8787'), 'http://localhost:8787');
  assert.equal(resolveFeedbackBase('http://127.0.0.1:4123'), 'http://127.0.0.1:4123');

  const { doc, elements, placeActions } = makeFakeDom();
  let networkCalls = 0;
  let storageReads = 0;
  const controller = mountWorldFeedback({
    base: null,
    doc,
    elements,
    storage: {
      getItem() {
        storageReads += 1;
        return null;
      },
      setItem() {
        storageReads += 1;
      },
    },
    transport: {
      async submit() {
        networkCalls += 1;
        return { id: 'rcpt_unused', token: 'tok_unused' };
      },
      async status() {
        networkCalls += 1;
        return 'pending';
      },
    },
  });

  assert.equal(controller.enabled, false);
  assert.equal(controller.attachPlaceAction(placeActions, { label: 'Ganges', screen: 'place-detail', object: 'ganges' }), null);
  assert.equal(placeActions.children.length, 0);
  controller.setShoreTarget({ label: 'Moby’s Pub', screen: 'shore-stop', object: 'mobys-pub' });
  controller.setFuelTarget({ label: 'Fuel Dock', screen: 'fuel-dock', object: 'fuel-dock' });
  assert.equal(elements.shoreButton.hidden, true);
  assert.equal(elements.fuelButton.hidden, true);
  assert.equal(elements.notice.hidden, true);
  assert.equal(await controller.checkOnReturn(), false);
  assert.equal(networkCalls, 0);
  assert.equal(storageReads, 0);
});

test('vendored feedback client uses credentials omit, redirect error, and validates contract payloads', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    if (String(url).endsWith('/v1/reports')) {
      return new Response(JSON.stringify({ id: 'rcpt_synth_1', token: 'tok_synth_1' }), { status: 200 });
    }
    return new Response(JSON.stringify({ status: 'released' }), { status: 200 });
  };

  await assert.rejects(() =>
    submitFeedback('https://feedback.example.test/', {
      product: 'world',
      message: 'Synthetic note',
      requestId: '11111111-1111-4111-8111-111111111111',
      context: { screen: 'place-detail', object: 'ganges' },
    }),
  );

  const receipt = await submitFeedback('https://feedback.example.test', {
    product: 'world',
    message: 'Synthetic signage note',
    requestId: '11111111-1111-4111-8111-111111111111',
    context: { screen: 'place-detail', object: 'ganges' },
  });
  assert.deepEqual(receipt, { id: 'rcpt_synth_1', token: 'tok_synth_1' });
  assert.equal(calls[0].url, 'https://feedback.example.test/v1/reports');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(calls[0].init.redirect, 'error');

  const status = await feedbackStatus('https://feedback.example.test', receipt);
  assert.equal(status, 'released');
  assert.equal(calls[1].url, 'https://feedback.example.test/v1/status');
  assert.equal(calls[1].init.credentials, 'omit');
  assert.equal(calls[1].init.redirect, 'error');
});

test('context allowlist and message normalization strip private, URL, GPS and non-allowlisted fields', () => {
  assert.equal(normalizeFeedbackMessage('   \n\t  '), null);
  assert.equal(normalizeFeedbackMessage('a'.repeat(2001)), null);
  assert.equal(normalizeFeedbackMessage('  Synthetic update note  '), 'Synthetic update note');
  assert.equal(normalizeFeedbackMessage('a'.repeat(2000))?.length, 2000);

  const sanitized = sanitizeFeedbackContext({
    screen: 'place-detail',
    object: 'place/salt-spring-books',
    step: 'front-entry',
    version: '1',
    model: 'public-storefront',
    reference: 'ref_synth_001',
    url: 'https://saltspring.world/#place/salt-spring-books',
    gps: '48.8541, -123.5012',
    vessel: 'Synthetic Vessel',
    berth: 'B-12',
    email: 'person@example.test',
  });
  assert.deepEqual(sanitized, {
    screen: 'place-detail',
    version: '1',
    model: 'public-storefront',
    object: 'place/salt-spring-books',
    step: 'front-entry',
    reference: 'ref_synth_001',
  });

  const rejectedValues = sanitizeFeedbackContext({
    screen: 'https://saltspring.world/map',
    object: '48.8541, -123.5012',
    step: 'lat=48.8541',
    version: 'user@example.test',
    model: 'shop?token=secret',
    reference: 'abc#fragment',
  });
  assert.deepEqual(rejectedValues, {});

  const bounded = sanitizeFeedbackContext({
    object: 'x'.repeat(200),
  });
  assert.equal(bounded.object.length, 128);
});

test('UUID v4 requestId stays stable on unchanged retry, rotates on edits or new reports, and never stores messages', async () => {
  const storage = makeMemoryStorage();
  const seenReports = [];
  let shouldFail = true;

  const service = createFeedbackService({
    base: 'https://feedback.example.test',
    storage,
    transport: {
      async submit(_base, report) {
        seenReports.push(report);
        if (shouldFail) throw new Error('Feedback unavailable');
        return { id: `rcpt_synth_${seenReports.length}`, token: `tok_synth_${seenReports.length}` };
      },
      async status() {
        return 'pending';
      },
    },
  });

  const target = { label: 'Ganges', screen: 'place-detail', object: 'ganges' };

  // First attempt fails.
  await assert.rejects(() => service.submit('  Synthetic walkway detail  ', target));
  assert.equal(seenReports.length, 1);
  assert.equal(seenReports[0].product, 'world');
  assert.equal(seenReports[0].message, 'Synthetic walkway detail');
  assert.deepEqual(seenReports[0].context, { screen: 'place-detail', object: 'ganges' });
  assert.match(seenReports[0].requestId, UUID_V4_RE);

  // Unchanged retry reuses exact same requestId.
  await assert.rejects(() => service.submit('Synthetic walkway detail', target));
  assert.equal(seenReports.length, 2);
  assert.equal(seenReports[1].requestId, seenReports[0].requestId);

  // Edited message generates a fresh UUID v4 requestId.
  shouldFail = false;
  const firstReceipt = await service.submit('Synthetic walkway detail updated', target);
  assert.equal(seenReports.length, 3);
  assert.match(seenReports[2].requestId, UUID_V4_RE);
  assert.notEqual(seenReports[2].requestId, seenReports[0].requestId);

  // A subsequent submission after success gets a brand-new UUID v4 even with identical text.
  await service.submit('Synthetic walkway detail updated', target);
  assert.equal(seenReports.length, 4);
  assert.match(seenReports[3].requestId, UUID_V4_RE);
  assert.notEqual(seenReports[3].requestId, seenReports[2].requestId);

  // Storage keeps receipts privately with NO message or context text.
  const storedRaw = storage.getItem(FEEDBACK_STORAGE_KEY);
  assert.ok(storedRaw);
  assert.equal(storedRaw.includes('Synthetic walkway detail'), false);
  assert.equal(storedRaw.includes('place-detail'), false);
  const parsed = JSON.parse(storedRaw);
  assert.deepEqual(parsed.pending[0], firstReceipt);
});

test('contextual shore and fuel actions submit public object context, preserve retry requestId, and restore focus on close', async () => {
  const storage = makeMemoryStorage();
  const seen = [];
  let failNext = true;
  const { doc, elements } = makeFakeDom();

  const controller = mountWorldFeedback({
    base: 'https://feedback.example.test',
    storage,
    doc,
    elements,
    transport: {
      async submit(_base, report) {
        seen.push(report);
        if (failNext) throw new Error('temporary error');
        return { id: `rcpt_nav_${seen.length}`, token: `tok_nav_${seen.length}` };
      },
      async status() {
        return 'pending';
      },
    },
  });

  controller.setShoreTarget({ label: 'Tree House Café', screen: 'shore-stop', object: 'tree-house-cafe' });
  assert.equal(elements.shoreButton.hidden, false);
  assert.equal(elements.shoreButton.getAttribute('aria-label'), 'Send feedback about Tree House Café');
  elements.shoreButton.onclick();
  assert.equal(elements.dialog.open, true);
  assert.equal(elements.message.focused, true);

  elements.message.value = 'Synthetic patio detail';
  elements.message.oninput();
  assert.equal(elements.count.textContent, '22 / 2000');
  await elements.form.onsubmit({ preventDefault() {} });
  assert.match(elements.status.textContent, /Couldn’t send/);

  // Retry unchanged in the open dialog -> exact same requestId.
  failNext = false;
  await elements.form.onsubmit({ preventDefault() {} });
  assert.equal(seen.length, 2);
  assert.equal(seen[1].requestId, seen[0].requestId);
  assert.deepEqual(seen[1].context, { screen: 'shore-stop', object: 'tree-house-cafe' });
  assert.equal(elements.message.value, '');
  assert.equal(elements.send.disabled, true);

  elements.dialog.close();
  assert.equal(elements.shoreButton.focused, true);

  // Fuel dock sub-view sends public object + step only.
  controller.setFuelTarget({
    label: 'Fuel Dock · Fuel pumps',
    screen: 'fuel-dock',
    object: 'fuel-dock',
    step: 'fuel-pumps',
  });
  assert.equal(elements.fuelButton.hidden, false);
  elements.fuelButton.onclick();
  elements.message.value = 'Synthetic pump hose alignment note';
  elements.message.oninput();
  await elements.form.onsubmit({ preventDefault() {} });
  assert.deepEqual(seen[2].context, { screen: 'fuel-dock', object: 'fuel-dock', step: 'fuel-pumps' });
  controller.destroy();
});

test('on return keeps pending on errors, shows released acknowledgment once, erases token and persists dismissal', async () => {
  const storage = makeMemoryStorage();
  const statusCalls = [];
  let mode = 'error';

  const transport = {
    async submit() {
      return { id: 'rcpt_synth_once', token: 'tok_synth_secret' };
    },
    async status(_base, receipt) {
      statusCalls.push(receipt);
      if (mode === 'error') throw new Error('offline');
      return mode;
    },
  };

  // Visit 1: submit synthetic feedback from contextual place detail button.
  const visit1 = makeFakeDom();
  const c1 = mountWorldFeedback({
    base: 'https://feedback.example.test',
    storage,
    transport,
    doc: visit1.doc,
    elements: visit1.elements,
  });
  const btn = c1.attachPlaceAction(visit1.placeActions, {
    label: 'Harbour House Hotel',
    screen: 'place-detail',
    object: 'place/harbour-house-hotel',
  });
  assert.ok(btn);
  assert.equal(btn.getAttribute('aria-label'), 'Send feedback about Harbour House Hotel');
  btn.onclick();
  assert.equal(visit1.elements.dialog.open, true);
  assert.equal(visit1.elements.contextMeta.textContent, 'Harbour House Hotel');
  visit1.elements.message.value = 'Synthetic note on facade trim';
  visit1.elements.message.oninput();
  assert.equal(visit1.elements.send.disabled, false);
  await visit1.elements.form.onsubmit({ preventDefault() {} });
  assert.equal(visit1.elements.notice.hidden, true);
  assert.equal(statusCalls.length, 0);
  c1.destroy();

  // Visit 2 (return while offline/error): receipt stays pending, notice stays hidden.
  const visit2 = makeFakeDom();
  const c2 = mountWorldFeedback({
    base: 'https://feedback.example.test',
    storage,
    transport,
    doc: visit2.doc,
    elements: visit2.elements,
  });
  assert.equal(await c2.checkOnReturn(), false);
  assert.equal(visit2.elements.notice.hidden, true);
  assert.equal(JSON.parse(storage.getItem(FEEDBACK_STORAGE_KEY)).pending.length, 1);
  c2.destroy();

  // Visit 3 (return while still pending): stays pending, notice stays hidden.
  mode = 'pending';
  const visit3 = makeFakeDom();
  const c3 = mountWorldFeedback({
    base: 'https://feedback.example.test',
    storage,
    transport,
    doc: visit3.doc,
    elements: visit3.elements,
  });
  assert.equal(await c3.checkOnReturn(), false);
  assert.equal(visit3.elements.notice.hidden, true);
  assert.equal(JSON.parse(storage.getItem(FEEDBACK_STORAGE_KEY)).pending.length, 1);

  // User leaves tab and returns after update is released.
  mode = 'released';
  visit3.doc.dispatchVisibility('hidden');
  visit3.doc.dispatchVisibility('visible');
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(visit3.elements.notice.hidden, false);

  // Token is removed from storage as soon as released is confirmed.
  const afterRelease = JSON.parse(storage.getItem(FEEDBACK_STORAGE_KEY));
  assert.equal(afterRelease.pending.length, 0);
  assert.deepEqual(afterRelease.released, ['rcpt_synth_once']);
  assert.equal(storage.getItem(FEEDBACK_STORAGE_KEY).includes('tok_synth_secret'), false);

  // Dismiss persists across future visits.
  let dismissedCallback = 0;
  visit3.elements.noticeDismiss.onclick();
  assert.equal(visit3.elements.notice.hidden, true);
  const afterDismiss = JSON.parse(storage.getItem(FEEDBACK_STORAGE_KEY));
  assert.deepEqual(afterDismiss.released, []);
  assert.deepEqual(afterDismiss.dismissed, ['rcpt_synth_once']);
  c3.destroy();

  // Visit 4 (next return): no status call and notice stays hidden forever for this receipt.
  const callsBeforeVisit4 = statusCalls.length;
  const visit4 = makeFakeDom();
  const c4 = mountWorldFeedback({
    base: 'https://feedback.example.test',
    storage,
    transport,
    doc: visit4.doc,
    elements: visit4.elements,
    onDismissNotice: () => {
      dismissedCallback += 1;
    },
  });
  assert.equal(await c4.checkOnReturn(), false);
  assert.equal(visit4.elements.notice.hidden, true);
  assert.equal(statusCalls.length, callsBeforeVisit4);
  assert.equal(dismissedCallback, 0);
  c4.destroy();
});

test('concurrent submission during an in-flight return check preserves the new receipt and blocked storage degrades safely', async () => {
  const storage = makeMemoryStorage();
  storage.setItem(
    FEEDBACK_STORAGE_KEY,
    JSON.stringify({
      pending: [{ id: 'rcpt_synth_old', token: 'tok_synth_old' }],
      released: [],
      dismissed: [],
    }),
  );

  let releaseStatus;
  const statusPromise = new Promise((resolve) => {
    releaseStatus = resolve;
  });

  const service = createFeedbackService({
    base: 'https://feedback.example.test',
    storage,
    transport: {
      async submit() {
        return { id: 'rcpt_synth_new', token: 'tok_synth_new' };
      },
      async status() {
        return statusPromise;
      },
    },
  });

  const checkPromise = service.checkReleasedOnReturn();
  await service.submit('Synthetic concurrent note', {
    label: 'Ganges',
    screen: 'place-detail',
    object: 'ganges',
  });
  releaseStatus('released');
  const result = await checkPromise;
  assert.equal(result.showNotice, true);

  const state = service.readState();
  assert.deepEqual(state.released, ['rcpt_synth_old']);
  assert.deepEqual(state.pending, [{ id: 'rcpt_synth_new', token: 'tok_synth_new' }]);

  // Blocked storage still works in-memory without throwing.
  const blocked = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
  };
  const blockedService = createFeedbackService({
    base: 'https://feedback.example.test',
    storage: blocked,
    transport: {
      async submit() {
        return { id: 'rcpt_mem', token: 'tok_mem' };
      },
      async status() {
        return 'released';
      },
    },
  });
  await blockedService.submit('Synthetic memory-only note', {
    label: 'Ganges',
    screen: 'place-detail',
    object: 'ganges',
  });
  assert.equal((await blockedService.checkReleasedOnReturn()).showNotice, true);
  blockedService.dismissNotice();
  assert.equal((await blockedService.checkReleasedOnReturn()).showNotice, false);
});

test('index.html, feedback/world.css and tour.ts wire accessible contextual feedback with no floating launcher or category step', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const css = readFileSync(new URL('./feedback/world.css', import.meta.url), 'utf8');
  const tour = readFileSync(new URL('./tour.ts', import.meta.url), 'utf8');

  for (const id of [
    'feedback-notice',
    'feedback-notice-text',
    'feedback-notice-dismiss',
    'shore-feedback',
    'fuel-feedback',
    'feedback-dialog',
    'feedback-dialog-title',
    'feedback-context',
    'feedback-form',
    'feedback-message',
    'feedback-count',
    'feedback-send',
    'feedback-status',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `index.html must include #${id}`);
  }

  // Starts hidden and has no category selector inside the feedback dialog.
  assert.match(html, /<section id="feedback-notice" role="status" aria-live="polite" hidden>/);
  assert.match(html, /<button id="shore-feedback"[^>]*hidden>/);
  assert.match(html, /<button id="fuel-feedback"[^>]*hidden>/);
  const dialogHtml = html.match(/<dialog id="feedback-dialog"[\s\S]*?<\/dialog>/)?.[0] ?? '';
  assert.ok(dialogHtml.length > 0);
  assert.doesNotMatch(dialogHtml, /<select\b|type="radio"/i);

  // Existing credits, footer, review dialog and spot controls stay intact.
  assert.match(html, /id="build-submit-dialog"/);
  assert.match(html, /id="spot-correct"/);
  assert.match(html, /Credits\s*<span id="map-credit">· © OpenStreetMap/);

  // Header-integrated notice and pin avoidance.
  const headerHtml = html.match(/<header>([\s\S]*?)<\/header>/)?.[1] ?? '';
  assert.match(headerHtml, /id="feedback-notice"/);
  assert.match(css, /#feedback-notice/);
  assert.match(tour, /mountWorldFeedback/);
  assert.match(tour, /attachPlaceAction/);
  assert.match(tour, /setShoreTarget/);
  assert.match(tour, /setFuelTarget/);
  assert.match(tour, /#feedback-notice/);
});
