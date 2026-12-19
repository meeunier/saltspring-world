type ClientPoint = Pick<PointerEvent, 'clientX' | 'clientY'>;
export type Point = { x: number; y: number };
export type Pinch = Point & { span: number; angle?: number };
export type Drag = {
  dx: number;
  dy: number;
  before: Point;
  after: Point;
  orbit: boolean;
};

export function midpoint(a: ClientPoint, b: ClientPoint): Pinch {
  const dx = b.clientX - a.clientX,
    dy = b.clientY - a.clientY;
  const span = Math.hypot(dx, dy);
  return {
    x: (a.clientX + b.clientX) / 2,
    y: (a.clientY + b.clientY) / 2,
    span: Math.max(18, span),
    // Ignore direction as fingertips meet so crossing them cannot flip the view.
    angle: span > 18 ? Math.atan2(dy, dx) : undefined,
  };
}

export function pinchRotation(before: Pinch, after: Pinch) {
  if (before.angle === undefined || after.angle === undefined) return 0;
  const delta = after.angle - before.angle;
  return Math.atan2(Math.sin(delta), Math.cos(delta));
}

export function dragMode(free: boolean, orbitToggle: boolean, dragOrbit: boolean): 'pan' | 'orbit' {
  return free && !orbitToggle && !dragOrbit ? 'pan' : 'orbit';
}

// Wheel momentum and zoom buttons adjust the destination without
// stranding the camera at the last stop during a return to an overview.
export function interruptsTravel(dx: number, dy: number, before?: Point, after = before) {
  return dx !== 0 || dy !== 0 || before?.x !== after?.x || before?.y !== after?.y;
}

// Intersect the screen ray with the plane through the orbit centre. Limit
// foreshortening near the horizon, where a small drag could cross the bay.
export function waterOffset(
  point: Point,
  width: number,
  height: number,
  { angle, tilt, r }: { angle: number; tilt: number; r: number },
  fov: number,
) {
  const unit = (2 * Math.tan((fov * Math.PI) / 360)) / height;
  const u = (point.x - width / 2) * unit,
    v = (height / 2 - point.y) * unit;
  const pitch = Math.max(0.36, tilt);
  const factor = r / Math.max(0.24, Math.sin(pitch) - v * Math.cos(pitch));
  const right = u * factor * Math.sin(pitch),
    back = -v * factor;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return { x: right * c + back * s, z: back * c - right * s };
}

// Process both fingers together. Pointer events arrive one finger at a
// time, which otherwise turns parallel movement into two opposing zooms.
export function gestures(
  elements: Pick<HTMLElement, 'addEventListener'>[],
  drag: (gesture: Drag) => void,
  pinch: (before: Pinch, after: Pinch) => void,
  tap?: (event: PointerEvent) => boolean | void,
  hold?: (event: PointerEvent) => void,
  holdMs = 450,
  shortcuts?: {
    zoom: (point: Point, factor: number) => void;
    tilt: (dy: number) => void;
    apple: boolean;
  },
) {
  const pointers = new Map<number, PointerEvent>();
  const modes = new Map<number, { orbit: boolean }>();
  let start: PointerEvent | undefined,
    rightStart: PointerEvent | undefined,
    previous: PointerEvent[] = [];
  let frame = 0,
    ignoreClick = false,
    held = false;
  let holdTimer: ReturnType<typeof setTimeout> | undefined, holdPointerId: number | undefined;
  function cancelHold() {
    if (holdTimer !== undefined) {
      clearTimeout(holdTimer);
      holdTimer = undefined;
    }
    holdPointerId = undefined;
  }
  let lastTap: PointerEvent | undefined, second: PointerEvent | undefined;
  let pair: PointerEvent[] | undefined;
  let twoTap = false,
    rotating = false;
  let intent: 'tilt' | 'map' | undefined;
  let heldAt: PointerEvent | undefined;
  const distance = (a: PointerEvent, b: PointerEvent) =>
    Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  const point = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY });
  const twistThreshold = (4 * Math.PI) / 180;

  function updatePair(current: PointerEvent[]) {
    const after = midpoint(current[0], current[1]);
    let before = midpoint(previous[0], previous[1]);
    if (!pair || !shortcuts) return pinch(before, after);
    const origin = midpoint(pair[0], pair[1]);
    const dx = after.x - origin.x,
      dy = after.y - origin.y;
    const twist = Math.abs(pinchRotation(origin, after));
    const spread = Math.abs(after.span - origin.span);
    if (!intent) {
      const parallel = current.every((p, i) => (p.clientY - pair![i].clientY) * Math.sign(dy) > 4);
      if (
        parallel &&
        Math.abs(dy) > 8 &&
        Math.abs(dy) > 1.7 * Math.abs(dx) &&
        spread < 8 &&
        twist < twistThreshold
      )
        intent = 'tilt';
      else if (spread > 6 || twist >= twistThreshold || Math.abs(dx) > 6 || Math.abs(dy) > 14) intent = 'map';
      else return;
      // Apply the full movement once the initial direction is clear.
      before = origin;
      twoTap = false;
    }
    if (intent === 'tilt') return shortcuts.tilt(after.y - before.y);
    if (twist >= twistThreshold) rotating = true;
    pinch(before, rotating ? after : { ...after, angle: before.angle });
  }

  function flush() {
    if (!frame) return;
    cancelAnimationFrame(frame);
    frame = 0;
    const current = [...pointers.values()];
    if (current.length === 2 && previous.length === 2) updatePair(current);
    if (current.length === 1 && previous.length === 1 && !twoTap && !start && !rightStart && !held) {
      const before = { x: previous[0].clientX, y: previous[0].clientY };
      const after = { x: current[0].clientX, y: current[0].clientY };
      const orbit = Boolean(
        modes.get(current[0].pointerId)?.orbit || current[0].shiftKey || (current[0].buttons & 2) !== 0,
      );
      if (second?.pointerType === 'touch' && shortcuts) {
        const direction = shortcuts.apple ? 1 : -1;
        shortcuts.zoom(point(second), Math.exp(direction * (after.y - before.y) * 0.009));
      } else {
        second = undefined;
        drag({
          dx: after.x - before.x,
          dy: after.y - before.y,
          before,
          after,
          orbit,
        });
      }
    }
    if (!start && !rightStart) previous = current;
  }
  function move(e: PointerEvent) {
    const prev = pointers.get(e.pointerId);
    if (!prev || (prev.clientX === e.clientX && prev.clientY === e.clientY)) return;
    pointers.set(e.pointerId, e);
    if (pair && twoTap && pair.some((p) => p.pointerId === e.pointerId && distance(p, e) > 6)) twoTap = false;
    if (held && heldAt && distance(e, heldAt) > 6) held = false;
    if (held) {
      previous = [...pointers.values()];
      return;
    }
    if (
      start &&
      Math.hypot(start.clientX - e.clientX, start.clientY - e.clientY) > (e.pointerType === 'mouse' ? 3 : 6)
    ) {
      start = undefined;
      cancelHold();
    }
    if (rightStart && Math.hypot(rightStart.clientX - e.clientX, rightStart.clientY - e.clientY) > 3)
      rightStart = undefined;
    if (!start && !rightStart) ignoreClick = true;
    if (!frame) frame = requestAnimationFrame(flush);
  }
  function end(e: PointerEvent) {
    if (!pointers.has(e.pointerId)) return;
    if (e.type === 'pointerup') move(e);
    flush();
    if (holdPointerId === e.pointerId) cancelHold();
    pointers.delete(e.pointerId);
    modes.delete(e.pointerId);
    previous = [...pointers.values()];
    const hit = start;
    const rightHit = rightStart;
    const wasHeld = held;
    start = undefined;
    rightStart = undefined;
    if (pointers.size === 0) held = false;
    if (e.type !== 'pointerup') {
      ignoreClick = true;
      twoTap = false;
      lastTap = undefined;
    }
    if (!pointers.size && pair && twoTap && e.timeStamp - pair[0].timeStamp < 320)
      shortcuts?.zoom(midpoint(pair[0], pair[1]), 2);
    if (!pointers.size) pair = undefined;
    if (!wasHeld && hit && e.type === 'pointerup' && hit.target === elements[0]) {
      if (second && shortcuts) shortcuts.zoom(point(second), second.shiftKey ? 2 : 0.5);
      else if (tap?.(e) !== true && shortcuts && e.timeStamp - hit.timeStamp < 320) lastTap = e;
    }
    second = undefined;
    if (!wasHeld && rightHit && e.type === 'pointerup' && rightHit.target === elements[0]) hold?.(e);
  }

  // Safari reports trackpad gestures as cumulative scale and rotation.
  // On touchscreens the pointer pair already supplies both measurements.
  let trackpad: Pinch | undefined;
  let trackpadRotating = false;
  function trackpadGesture(event: Event) {
    const e = event as MouseEvent & { scale: number; rotation: number };
    if (event.type === 'gestureend' || pointers.size) {
      trackpad = undefined;
      return;
    }
    if (!(e.scale > 0) || !Number.isFinite(e.rotation)) return;
    e.preventDefault();
    const next = { x: e.clientX, y: e.clientY, span: e.scale, angle: (e.rotation * Math.PI) / 180 };
    if (event.type === 'gesturestart') trackpadRotating = false;
    if (Math.abs(e.rotation) >= 4) trackpadRotating = true;
    if (event.type === 'gesturechange' && trackpad)
      pinch(trackpad, trackpadRotating ? next : { ...next, angle: trackpad.angle });
    trackpad = next;
  }

  for (const el of elements) {
    for (const type of ['gesturestart', 'gesturechange', 'gestureend'])
      el.addEventListener(type, trackpadGesture);
    el.addEventListener('pointerdown', (e) => {
      if (![0, 1, 2].includes(e.button)) return;
      const middle = e.button === 1;
      if (middle) e.preventDefault();
      flush();
      cancelHold();
      held = false;
      const secondary = e.button === 2 || (e.button === 0 && e.ctrlKey && e.pointerType === 'mouse');
      const firstTouch = start;
      start = pointers.size === 0 && !secondary && !middle ? e : undefined;
      second =
        shortcuts &&
        start &&
        e.target === elements[0] &&
        lastTap &&
        e.pointerType === lastTap.pointerType &&
        e.timeStamp - lastTap.timeStamp < 320 &&
        distance(lastTap, e) < (e.pointerType === 'touch' ? 28 : 6)
          ? e
          : undefined;
      lastTap = undefined;
      rightStart = pointers.size === 0 && secondary && e.target === elements[0] ? e : undefined;
      ignoreClick = !start && !secondary;
      modes.set(e.pointerId, { orbit: middle || secondary || e.shiftKey });
      const target = (e.target as Element | null)?.closest?.('button') ?? (el as Partial<HTMLElement>);
      target.setPointerCapture?.(e.pointerId);
      pointers.set(e.pointerId, e);
      previous = [...pointers.values()];
      pair = previous.length === 2 && previous.every((p) => p.pointerType === 'touch') ? previous : undefined;
      intent = undefined;
      rotating = false;
      twoTap =
        !!pair &&
        !!firstTouch &&
        pair.every((p) => p.target === elements[0]) &&
        e.timeStamp - firstTouch.timeStamp < 180;
      if (hold && start && !second && e.pointerType === 'touch' && e.target === elements[0]) {
        holdPointerId = e.pointerId;
        holdTimer = setTimeout(() => {
          holdTimer = undefined;
          if (holdPointerId !== e.pointerId || pointers.size !== 1 || !start) return;
          const current = pointers.get(e.pointerId) ?? e;
          holdPointerId = undefined;
          start = undefined;
          heldAt = current;
          held = true;
          ignoreClick = true;
          hold(current);
        }, holdMs);
      }
    });
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });
    el.addEventListener(
      'click',
      (e) => {
        if (ignoreClick && e.detail > 0) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true,
    );
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('blur', () => {
      cancelHold();
      cancelAnimationFrame(frame);
      frame = 0;
      trackpad = undefined;
      pair = lastTap = second = heldAt = undefined;
      pointers.clear();
      modes.clear();
      previous = [];
      start = undefined;
      rightStart = undefined;
      held = false;
    });
  }
  return flush;
}

// Keep the user's orbit separate from the extra tilt needed to see the
// island. Zooming back in must return to the same height and perspective.
export function overviewTilt(tilt: number, radius: number) {
  const t = Math.max(0, Math.min(1, (radius - 2100) / 3000));
  return tilt + Math.max(0, 1.47 - tilt) * t * t * (3 - 2 * t);
}

// A mouse notch or zoom button changes the scale by about 20%. Spread that
// step over a few display frames. Keep the exact total even across rapid
// reversals. Pinches and small trackpad deltas stay directly coupled to input.
export class ZoomSteps {
  private steps: { start: number; amount: number; applied: number }[] = [];
  private pivot?: Point;

  add(factor: number, time: number, pivot?: Point) {
    this.steps.push({ start: time, amount: Math.log(factor), applied: 0 });
    this.pivot = pivot;
  }

  cancel() {
    this.steps.length = 0;
  }

  advance(now: number, zoom: (factor: number, pivot?: Point) => void) {
    if (!this.steps.length) return;
    let change = 0;
    for (const step of this.steps) {
      const progress = Math.min(1, Math.max(0, now - step.start) / 72);
      const applied = step.amount * (1 - (1 - progress) ** 2);
      change += applied - step.applied;
      step.applied = applied;
    }
    while (this.steps.length && now - this.steps[0].start >= 72) this.steps.shift();
    if (change) zoom(Math.exp(change), this.pivot);
  }
}
