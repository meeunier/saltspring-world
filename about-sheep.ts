type Look = { yaw: number; pitch: number };
const rest: Look = { yaw: -0.3, pitch: 0 };

export function glance(dx: number, dy: number, width: number): Look {
  // Spread the horizontal turn over the letter, keeping a quiet patch around the face.
  function turn(distance: number, reach: number) {
    const offset = Math.abs(distance) / width - 0.18;
    return offset <= 0 ? 0 : Math.sign(distance) * Math.tanh(offset / reach);
  }
  return { yaw: 0.78 * turn(dx, 3.6), pitch: 0.32 * turn(dy, 2.3) };
}

function ease(from: Look, to: Look, dt: number): Look {
  const amount = 1 - Math.exp(-3.8 * dt);
  const yaw = to.yaw - from.yaw, pitch = to.pitch - from.pitch;
  if (Math.max(Math.abs(yaw), Math.abs(pitch)) < 0.001) return to;
  return { yaw: from.yaw + yaw * amount, pitch: from.pitch + pitch * amount };
}

// Soften the cursor path first, then let the head catch up. Brief passes barely register.
export function createGaze() {
  let direction = rest, head = rest;
  return (target: Look, dt: number) => {
    direction = ease(direction, target, dt);
    head = ease(head, direction, dt);
    return head;
  };
}

function setup(link: HTMLAnchorElement) {
  const motion = matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)');
  let render: ((yaw: number, pitch: number) => void) | undefined;
  let pointer: { x: number; y: number } | undefined;
  let visible = false, requested = false;
  let frame = 0, last = 0;
  let target = rest;
  let follow = createGaze();

  function tick(now: number) {
    const dt = Math.max(0, Math.min((now - last) / 1000, 0.05));
    last = now;
    const head = follow(target, dt);
    // Both the illustration and canvas face left via scaleX(-1).
    render!(-head.yaw, head.pitch);
    frame = head === target ? 0 : requestAnimationFrame(tick);
  }

  function update() {
    if (!render || !visible || !motion.matches || document.hidden) return;
    const rect = link.getBoundingClientRect();
    target = pointer
      ? glance(pointer.x - rect.left - rect.width * 0.4, pointer.y - rect.top - rect.height * 0.26, rect.width)
      : rest;
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  async function sync() {
    if (!visible || !motion.matches || document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
      follow = createGaze();
      link.querySelector('canvas')?.remove();
      return;
    }
    if (!requested) {
      requested = true;
      try {
        const { createSheep } = await import('./about-meadow');
        render = await createSheep(link);
      } catch {
        return; // The illustration remains a working link without WebGL.
      }
    }
    update();
  }

  function reset() {
    pointer = undefined;
    update();
  }

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    void sync();
  }).observe(link);
  window.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    pointer = { x: event.clientX, y: event.clientY };
    update();
  });
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  window.addEventListener('blur', reset);
  document.documentElement.addEventListener('pointerleave', reset);
  document.addEventListener('visibilitychange', sync);
  motion.addEventListener('change', sync);
}

if (typeof document !== 'undefined') {
  const link = document.querySelector<HTMLAnchorElement>('.sheep');
  if (link) setup(link);
}
