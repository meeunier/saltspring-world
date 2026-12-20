import {
  feedbackStatus,
  submitFeedback,
  type FeedbackReport,
  type Receipt,
} from './client.ts';

export const FEEDBACK_STORAGE_KEY = 'saltspring.feedback.v1';
export const MAX_FEEDBACK_MESSAGE_LENGTH = 2000;
export const MAX_CONTEXT_VALUE_LENGTH = 128;
export const ALLOWED_CONTEXT_KEYS = [
  'screen',
  'version',
  'model',
  'object',
  'step',
  'reference',
] as const;

export type FeedbackContextKey = (typeof ALLOWED_CONTEXT_KEYS)[number];

export type PublicFeedbackTarget = {
  label: string;
  screen: string;
  object: string;
  step?: string;
  version?: string;
  model?: string;
  reference?: string;
};

export type StoredFeedbackState = {
  pending: Receipt[];
  released: string[];
  dismissed: string[];
};

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export type FeedbackTransport = {
  submit: (base: string, report: FeedbackReport) => Promise<Receipt>;
  status: (base: string, receipt: Receipt) => Promise<'pending' | 'released'>;
};

const ENDPOINT_RE = /^https:\/\/[^/?#@]+$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const UNSAFE_CONTEXT_RE = /:\/\/|^\/\/|\b(?:https?|mailto|data|javascript):|[?#@]|-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}|\b(?:lat|lon|lng|gps)\s*[:=]/i;
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]+/g;
const MAX_PENDING = 20;
const MAX_RELEASED = 20;
const MAX_DISMISSED = 50;

function readEnvBase(): unknown {
  return (import.meta as { env?: Record<string, unknown> }).env?.VITE_FEEDBACK_BASE_URL;
}

export function resolveFeedbackBase(raw: unknown = readEnvBase()): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return ENDPOINT_RE.test(trimmed) ? trimmed : null;
}

export function normalizeFeedbackMessage(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length < 1 || trimmed.length > MAX_FEEDBACK_MESSAGE_LENGTH) return null;
  return trimmed;
}

export function sanitizeFeedbackContext(input: Record<string, unknown>): Record<string, string> {
  const context: Record<string, string> = {};
  for (const key of ALLOWED_CONTEXT_KEYS) {
    const raw = input[key];
    if (typeof raw !== 'string') continue;
    const cleaned = raw.replace(CONTROL_CHARS_RE, ' ').replace(/\s+/g, ' ').trim();
    if (!cleaned || UNSAFE_CONTEXT_RE.test(cleaned)) continue;
    const bounded = cleaned.slice(0, MAX_CONTEXT_VALUE_LENGTH).trim();
    if (bounded) context[key] = bounded;
  }
  return context;
}

export function generateRequestId(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }
  if (cryptoApi && typeof cryptoApi.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    cryptoApi.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  throw new Error('Secure random UUID generator unavailable');
}

function emptyState(): StoredFeedbackState {
  return { pending: [], released: [], dismissed: [] };
}

function dedupeStrings(values: unknown, limit: number, exclude?: Set<string>): string[] {
  if (!Array.isArray(values)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of values) {
    if (typeof item !== 'string' || !item || seen.has(item) || exclude?.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out.slice(-limit);
}

function parseState(raw: string | null): StoredFeedbackState {
  if (!raw) return emptyState();
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return emptyState();
    const dismissed = dedupeStrings(parsed.dismissed, MAX_DISMISSED);
    const dismissedSet = new Set(dismissed);
    const released = dedupeStrings(parsed.released, MAX_RELEASED, dismissedSet);
    const resolvedSet = new Set([...dismissed, ...released]);
    const pending: Receipt[] = [];
    const seenPending = new Set<string>();
    if (Array.isArray(parsed.pending)) {
      for (const entry of parsed.pending) {
        if (!entry || typeof entry !== 'object') continue;
        const { id, token } = entry as Record<string, unknown>;
        if (
          typeof id !== 'string' ||
          !id ||
          typeof token !== 'string' ||
          !token ||
          seenPending.has(id) ||
          resolvedSet.has(id)
        ) {
          continue;
        }
        seenPending.add(id);
        pending.push({ id, token });
      }
    }
    return {
      pending: pending.slice(-MAX_PENDING),
      released,
      dismissed,
    };
  } catch {
    return emptyState();
  }
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null;
  } catch {
    return null;
  }
}

export function createFeedbackStore(storageOverride?: StorageLike | null) {
  let memory = emptyState();

  function getStorage(): StorageLike | null {
    if (storageOverride !== undefined) return storageOverride;
    return defaultStorage();
  }

  function read(): StoredFeedbackState {
    const store = getStorage();
    if (store) {
      try {
        const raw = store.getItem(FEEDBACK_STORAGE_KEY);
        if (raw !== null) {
          memory = parseState(raw);
        }
      } catch {
        // Storage may be unavailable in embedded or private browsing contexts.
      }
    }
    return {
      pending: memory.pending.map((item) => ({ id: item.id, token: item.token })),
      released: [...memory.released],
      dismissed: [...memory.dismissed],
    };
  }

  function write(next: StoredFeedbackState): StoredFeedbackState {
    const sanitized = parseState(
      JSON.stringify({
        pending: next.pending.map((item) => ({ id: item.id, token: item.token })),
        released: next.released,
        dismissed: next.dismissed,
      }),
    );
    memory = sanitized;
    const store = getStorage();
    if (store) {
      try {
        store.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(sanitized));
      } catch {
        // Retain in-memory state for this visit when storage writes fail.
      }
    }
    return read();
  }

  function recordPending(receipt: Receipt): StoredFeedbackState {
    const current = read();
    if (
      current.dismissed.includes(receipt.id) ||
      current.released.includes(receipt.id) ||
      current.pending.some((item) => item.id === receipt.id)
    ) {
      return current;
    }
    return write({
      pending: [...current.pending, { id: receipt.id, token: receipt.token }],
      released: current.released,
      dismissed: current.dismissed,
    });
  }

  function markReleased(ids: Iterable<string>): StoredFeedbackState {
    const releasedIds = new Set(ids);
    if (!releasedIds.size) return read();
    const current = read();
    const dismissedSet = new Set(current.dismissed);
    const nextPending = current.pending.filter((item) => !releasedIds.has(item.id));
    const nextReleased = [...current.released];
    for (const id of releasedIds) {
      if (id && !dismissedSet.has(id) && !nextReleased.includes(id)) {
        nextReleased.push(id);
      }
    }
    return write({
      pending: nextPending,
      released: nextReleased,
      dismissed: current.dismissed,
    });
  }

  function dismissReleased(): StoredFeedbackState {
    const current = read();
    if (!current.released.length) return current;
    return write({
      pending: current.pending,
      released: [],
      dismissed: [...current.dismissed, ...current.released],
    });
  }

  return {
    read,
    recordPending,
    markReleased,
    dismissReleased,
  };
}

export type FeedbackServiceOptions = {
  base?: unknown;
  storage?: StorageLike | null;
  transport?: FeedbackTransport;
  createRequestId?: () => string;
};

export function createFeedbackService(options: FeedbackServiceOptions = {}) {
  const base = resolveFeedbackBase(options.base === undefined ? readEnvBase() : options.base);
  const store = createFeedbackStore(options.storage);
  const transport: FeedbackTransport = options.transport ?? {
    submit: submitFeedback,
    status: feedbackStatus,
  };
  const nextRequestId = options.createRequestId ?? generateRequestId;
  let pendingDraft: { fingerprint: string; requestId: string } | null = null;
  let inFlightCheck: Promise<{ showNotice: boolean }> | null = null;

  function resetDraft() {
    pendingDraft = null;
  }

  async function submit(rawMessage: string, target: PublicFeedbackTarget): Promise<Receipt> {
    if (!base) throw new Error('Feedback unavailable');
    const message = normalizeFeedbackMessage(rawMessage);
    if (!message) throw new Error('Message must be between 1 and 2000 characters');
    const context = sanitizeFeedbackContext(target);
    const fingerprint = JSON.stringify([message, context]);
    const requestId =
      pendingDraft && pendingDraft.fingerprint === fingerprint
        ? pendingDraft.requestId
        : nextRequestId();
    pendingDraft = { fingerprint, requestId };

    const report: FeedbackReport = {
      product: 'world',
      message,
      requestId,
      context,
    };
    const receipt = await transport.submit(base, report);
    if (pendingDraft?.requestId === requestId) pendingDraft = null;
    store.recordPending(receipt);
    return receipt;
  }

  async function checkReleasedOnReturn(): Promise<{ showNotice: boolean }> {
    if (!base) return { showNotice: false };
    if (inFlightCheck) return inFlightCheck;
    inFlightCheck = (async () => {
      const snapshot = store.read();
      const newlyReleased: string[] = [];
      for (const receipt of snapshot.pending) {
        try {
          const status = await transport.status(base, receipt);
          if (status === 'released') newlyReleased.push(receipt.id);
        } catch {
          // Keep pending on network or service errors.
        }
      }
      const updated = newlyReleased.length ? store.markReleased(newlyReleased) : store.read();
      return { showNotice: updated.released.length > 0 };
    })().finally(() => {
      inFlightCheck = null;
    });
    return inFlightCheck;
  }

  function hasPendingNotice(): boolean {
    if (!base) return false;
    return store.read().released.length > 0;
  }

  function dismissNotice(): void {
    if (!base) return;
    store.dismissReleased();
  }

  return {
    get enabled() {
      return base !== null;
    },
    base,
    submit,
    resetDraft,
    checkReleasedOnReturn,
    hasPendingNotice,
    dismissNotice,
    readState: () => store.read(),
  };
}

export type WorldFeedbackElements = {
  dialog: HTMLDialogElement;
  form: HTMLFormElement;
  contextMeta: HTMLElement;
  message: HTMLTextAreaElement;
  count: HTMLElement;
  send: HTMLButtonElement;
  status: HTMLOutputElement;
  notice: HTMLElement;
  noticeDismiss: HTMLButtonElement;
  shoreButton: HTMLButtonElement;
  fuelButton: HTMLButtonElement;
};

export type MountWorldFeedbackOptions = FeedbackServiceOptions & {
  elements: WorldFeedbackElements;
  doc?: Pick<Document, 'createElement' | 'addEventListener' | 'removeEventListener' | 'visibilityState'>;
  onOpen?: () => void;
  onDismissNotice?: () => void;
};

export type WorldFeedbackController = {
  readonly enabled: boolean;
  attachPlaceAction: (container: HTMLElement, target: PublicFeedbackTarget) => HTMLButtonElement | null;
  setShoreTarget: (target?: PublicFeedbackTarget) => void;
  setFuelTarget: (target?: PublicFeedbackTarget) => void;
  open: (target: PublicFeedbackTarget, trigger?: HTMLElement | null) => void;
  checkOnReturn: () => Promise<boolean>;
  destroy: () => void;
};

export function mountWorldFeedback(options: MountWorldFeedbackOptions): WorldFeedbackController {
  const { elements, onOpen, onDismissNotice } = options;
  const service = createFeedbackService(options);

  if (!service.enabled) {
    elements.shoreButton.hidden = true;
    elements.fuelButton.hidden = true;
    elements.notice.hidden = true;
    return {
      enabled: false,
      attachPlaceAction: () => null,
      setShoreTarget: () => {
        elements.shoreButton.hidden = true;
      },
      setFuelTarget: () => {
        elements.fuelButton.hidden = true;
      },
      open: () => {},
      checkOnReturn: async () => false,
      destroy: () => {},
    };
  }

  const doc = options.doc ?? document;
  let currentTarget: PublicFeedbackTarget | undefined;
  let shoreTarget: PublicFeedbackTarget | undefined;
  let fuelTarget: PublicFeedbackTarget | undefined;
  let lastTrigger: HTMLElement | null = null;
  let dialogSession = 0;
  let sending = false;
  let leftPage = false;

  function syncFormState() {
    const length = elements.message.value.trim().length;
    elements.count.textContent = `${length} / ${MAX_FEEDBACK_MESSAGE_LENGTH}`;
    elements.send.disabled = sending || length < 1 || length > MAX_FEEDBACK_MESSAGE_LENGTH;
  }

  function open(target: PublicFeedbackTarget, trigger?: HTMLElement | null) {
    onOpen?.();
    if (!currentTarget || currentTarget.object !== target.object || currentTarget.screen !== target.screen || currentTarget.step !== target.step) {
      dialogSession += 1;
      sending = false;
      service.resetDraft();
      elements.message.value = '';
    }
    currentTarget = target;
    lastTrigger = trigger ?? null;
    elements.contextMeta.textContent = target.label;
    elements.message.disabled = sending;
    if (!sending) elements.status.textContent = '';
    syncFormState();
    elements.dialog.showModal();
    if (!sending) elements.message.focus({ preventScroll: true });
  }

  function attachPlaceAction(container: HTMLElement, target: PublicFeedbackTarget): HTMLButtonElement {
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'feedback-action';
    button.textContent = 'Send feedback';
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-label', `Send feedback about ${target.label}`);
    button.onclick = () => open(target, button);
    container.append(button);
    return button;
  }

  function setShoreTarget(target?: PublicFeedbackTarget) {
    shoreTarget = target;
    elements.shoreButton.hidden = !target;
    if (target) {
      const label = `Send feedback about ${target.label}`;
      elements.shoreButton.setAttribute('aria-label', label);
      elements.shoreButton.title = label;
    }
  }

  function setFuelTarget(target?: PublicFeedbackTarget) {
    fuelTarget = target;
    elements.fuelButton.hidden = !target;
    if (target) {
      const label = `Send feedback about ${target.label}`;
      elements.fuelButton.setAttribute('aria-label', label);
      elements.fuelButton.title = label;
    }
  }

  async function checkOnReturn(): Promise<boolean> {
    const { showNotice } = await service.checkReleasedOnReturn();
    elements.notice.hidden = !showNotice;
    return showNotice;
  }

  elements.shoreButton.onclick = () => {
    if (shoreTarget) open(shoreTarget, elements.shoreButton);
  };
  elements.fuelButton.onclick = () => {
    if (fuelTarget) open(fuelTarget, elements.fuelButton);
  };
  elements.message.oninput = syncFormState;

  elements.form.onsubmit = async (event) => {
    event.preventDefault();
    if (sending || !currentTarget) return;
    if (!normalizeFeedbackMessage(elements.message.value)) {
      syncFormState();
      return;
    }
    const session = dialogSession;
    const target = currentTarget;
    sending = true;
    elements.message.disabled = true;
    elements.send.disabled = true;
    elements.status.textContent = 'Sending…';
    try {
      await service.submit(elements.message.value, target);
      if (session !== dialogSession) return;
      sending = false;
      elements.message.value = '';
      elements.message.disabled = false;
      elements.status.textContent = 'Feedback received. We’ll let you know here once an update is live.';
      syncFormState();
    } catch {
      if (session !== dialogSession) return;
      sending = false;
      elements.message.disabled = false;
      elements.status.textContent = 'Couldn’t send right now. Try again in a moment.';
      syncFormState();
    }
  };

  const handleBackdropClick = (event: Event) => {
    if (event.target !== elements.dialog) return;
    const mouse = event as MouseEvent;
    const bounds = elements.dialog.getBoundingClientRect();
    if (
      mouse.clientX < bounds.left ||
      mouse.clientX > bounds.right ||
      mouse.clientY < bounds.top ||
      mouse.clientY > bounds.bottom
    ) {
      elements.dialog.close();
    }
  };

  const handleClose = () => {
    const trigger = lastTrigger;
    lastTrigger = null;
    if (trigger && !trigger.hidden && trigger.isConnected !== false) {
      trigger.focus({ preventScroll: true });
    }
  };

  elements.dialog.addEventListener('click', handleBackdropClick);
  elements.dialog.addEventListener('close', handleClose);

  elements.noticeDismiss.onclick = () => {
    service.dismissNotice();
    elements.notice.hidden = true;
    onDismissNotice?.();
  };

  const handleVisibilityChange = () => {
    if (doc.visibilityState === 'hidden') {
      leftPage = true;
      return;
    }
    if (doc.visibilityState === 'visible' && leftPage) {
      leftPage = false;
      void checkOnReturn();
    }
  };
  doc.addEventListener('visibilitychange', handleVisibilityChange);

  const header = elements.notice.parentElement;
  const observer = header && new ResizeObserver(() => {
    header.ownerDocument.documentElement.style.setProperty('--feedback-bottom', (header.getBoundingClientRect().bottom + 10) + 'px');
  });
  if (header) observer?.observe(header);

  if (service.hasPendingNotice()) {
    elements.notice.hidden = false;
  }
  void checkOnReturn();

  return {
    enabled: true,
    attachPlaceAction,
    setShoreTarget,
    setFuelTarget,
    open,
    checkOnReturn,
    destroy() {
      observer?.disconnect();
      elements.dialog.removeEventListener('click', handleBackdropClick);
      elements.dialog.removeEventListener('close', handleClose);
      doc.removeEventListener('visibilitychange', handleVisibilityChange);
    },
  };
}
