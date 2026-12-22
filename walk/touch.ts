export type StickVector = {
  forward: number;
  right: number;
  offsetX: number;
  offsetY: number;
};

// Map a thumb drag offset (screen +X right, +Y down) into normalized walk input.
export function joystickVector(dx: number, dy: number, maxRadius = 38, deadzone = 0.12): StickVector {
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6 || maxRadius <= 0) return { forward: 0, right: 0, offsetX: 0, offsetY: 0 };
  const clamped = Math.min(dist, maxRadius);
  const ux = dx / dist;
  const uy = dy / dist;
  const offsetX = ux * clamped;
  const offsetY = uy * clamped;
  const raw = clamped / maxRadius;
  if (raw <= deadzone) return { forward: 0, right: 0, offsetX, offsetY };
  const mag = (raw - deadzone) / (1 - deadzone);
  return {
    forward: -uy * mag,
    right: ux * mag,
    offsetX,
    offsetY,
  };
}

export function bindWalkPad(pad: HTMLElement, puck: HTMLElement) {
  // The ring moves to wherever the thumb lands.
  const ring = puck.parentElement!;
  let pointerId: number | null = null;
  let originX = 0;
  let originY = 0;
  const vector = { forward: 0, right: 0 };

  function maxRadius() {
    return ring.offsetWidth * 0.34;
  }

  function apply(dx: number, dy: number) {
    const stick = joystickVector(dx, dy, maxRadius());
    vector.forward = stick.forward;
    vector.right = stick.right;
    puck.style.transform = `translate3d(${stick.offsetX.toFixed(1)}px, ${stick.offsetY.toFixed(1)}px, 0)`;
  }

  function reset() {
    pointerId = null;
    vector.forward = 0;
    vector.right = 0;
    puck.style.transform = 'translate3d(0, 0, 0)';
    pad.classList.remove('active');
    ring.style.left = ring.style.top = '';
  }

  pad.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || pointerId !== null) return;
    e.preventDefault();
    e.stopPropagation();
    pointerId = e.pointerId;
    const rect = pad.getBoundingClientRect();
    originX = e.clientX;
    originY = e.clientY;
    ring.style.left = `${originX - rect.left}px`;
    ring.style.top = `${originY - rect.top}px`;
    pad.setPointerCapture?.(e.pointerId);
    pad.classList.add('active');
    apply(0, 0);
  });

  pad.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    apply(e.clientX - originX, e.clientY - originY);
  });

  for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    pad.addEventListener(eventName, (e) => {
      if (e.pointerId !== pointerId) return;
      e.stopPropagation();
      reset();
    });
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('blur', reset);
  }

  return {
    get forward() {
      return vector.forward;
    },
    get right() {
      return vector.right;
    },
    reset,
  };
}
