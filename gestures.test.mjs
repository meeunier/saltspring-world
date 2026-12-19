import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { interruptsTravel, dragMode, gestures, midpoint, pinchRotation, waterOffset, overviewTilt, ZoomSteps } from './gestures.ts';

function mockSurface() {
  const listeners = new Map();
  return {
    captured: [],
    addEventListener(type, fn, capture = false) {
      const key = type + ':' + Boolean(capture);
      if (!listeners.has(key)) listeners.set(key, []);
      listeners.get(key).push(fn);
    },
    setPointerCapture(id) {
      this.captured.push(id);
    },
    dispatch(type, event = {}, capture = false) {
      const payload = {
        type,
        target: this,
        defaultPrevented: false,
        stopped: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
        stopPropagation() {
          this.stopped = true;
        },
        ...event,
      };
      for (const fn of listeners.get(type + ':' + Boolean(capture)) ?? []) fn(payload);
      return payload;
    },
  };
}

function withRaf(run) {
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  let nextId = 1;
  const queue = new Map();
  globalThis.requestAnimationFrame = (cb) => {
    const id = nextId++;
    queue.set(id, cb);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => {
    queue.delete(id);
  };
  const step = () => {
    for (const [id, cb] of [...queue.entries()]) {
      queue.delete(id);
      cb(0);
    }
  };
  try {
    run(step);
  } finally {
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCancel;
  }
}

test('a moving, rotating pinch follows the midpoint and preserves the water point under it', () => {
  const a = midpoint({ clientX: 168, clientY: 336 }, { clientX: 396, clientY: 410 });
  const b = midpoint({ clientX: 100, clientY: 279 }, { clientX: 512, clientY: 470 });
  const view = { angle: 1.19, tilt: 0.61, r: 309 };
  const point = waterOffset(a, 1024, 768, view, 44);
  view.angle += pinchRotation(a, b);
  view.r *= a.span / b.span;
  const shift = waterOffset(b, 1024, 768, view, 44);
  const target = new T.Vector3(point.x - shift.x, 0, point.z - shift.z);
  const camera = new T.PerspectiveCamera(44, 1024 / 768);
  camera.position.setFromSphericalCoords(view.r, Math.PI / 2 - view.tilt, view.angle).add(target);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const projected = new T.Vector3(point.x, 0, point.z).project(camera);
  assert.ok(Math.abs((1 + projected.x) * 512 - b.x) < 0.001);
  assert.ok(Math.abs((1 - projected.y) * 384 - b.y) < 0.001);
});

test('two fingers meeting or moving in parallel cannot cause an infinite zoom', () => {
  const p = { clientX: 30, clientY: 320 },
    q = { clientX: 50, clientY: 324 };
  assert.equal(midpoint(p, p).span, 18);
  assert.equal(midpoint(p, q).span, midpoint(q, p).span);
});

test('primary drag and one-finger pan preserve the ground point in harbour, downtown and shore overviews', () => {
  const cases = [
    { name: 'harbour', x: 87, y: 0, z: 388, angle: 0.26, tilt: 0.69, r: 990 },
    { name: 'downtown', x: 33, y: 5, z: 473, angle: 0.48, tilt: 0.94, r: 261 },
    { name: 'shore', x: -99, y: 4, z: -166, angle: 0.195, tilt: 0.83, r: 105 },
  ];
  const before = { x: 420, y: 310 };
  const after = { x: 565, y: 415 };
  for (const view of cases) {
    const pivot = waterOffset(before, 1024, 768, view, 44);
    const next = waterOffset(after, 1024, 768, view, 44);
    const worldPoint = new T.Vector3(view.x + pivot.x, view.y, view.z + pivot.z);
    const target = new T.Vector3(view.x + pivot.x - next.x, view.y, view.z + pivot.z - next.z);
    const camera = new T.PerspectiveCamera(44, 1024 / 768);
    camera.position.setFromSphericalCoords(view.r, Math.PI / 2 - view.tilt, view.angle).add(target);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const projected = worldPoint.clone().project(camera);
    assert.ok(Math.abs((1 + projected.x) * 512 - after.x) < 0.001, view.name);
    assert.ok(Math.abs((1 - projected.y) * 384 - after.y) < 0.001, view.name);
  }
});

test('pointer-centered wheel zoom preserves the point under the cursor in free overviews', () => {
  const view = { x: 33, y: 5, z: 473, angle: 0.48, tilt: 0.94, r: 261 };
  const cursor = { x: 720, y: 290 };
  const pivot = waterOffset(cursor, 1024, 768, view, 44);
  const worldPoint = new T.Vector3(view.x + pivot.x, view.y, view.z + pivot.z);
  const zoomed = { ...view, r: view.r * 0.8 };
  const next = waterOffset(cursor, 1024, 768, zoomed, 44);
  const target = new T.Vector3(view.x + pivot.x - next.x, view.y, view.z + pivot.z - next.z);
  const camera = new T.PerspectiveCamera(44, 1024 / 768);
  camera.position.setFromSphericalCoords(zoomed.r, Math.PI / 2 - zoomed.tilt, zoomed.angle).add(target);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const projected = worldPoint.clone().project(camera);
  assert.ok(Math.abs((1 + projected.x) * 512 - cursor.x) < 0.001);
  assert.ok(Math.abs((1 - projected.y) * 384 - cursor.y) < 0.001);
});

test('primary mouse drag and one-finger touch drag emit pan gestures past their deadzones and suppress click', () => {
  withRaf((step) => {
    const surface = mockSurface();
    const drags = [];
    const taps = [];
    gestures(
      [surface],
      (g) => drags.push(g),
      () => {},
      (e) => taps.push(e),
    );

    surface.dispatch('pointerdown', {
      pointerId: 1,
      button: 0,
      buttons: 1,
      clientX: 100,
      clientY: 200,
      pointerType: 'mouse',
      shiftKey: false,
    });
    surface.dispatch('pointermove', {
      pointerId: 1,
      button: 0,
      buttons: 1,
      clientX: 102,
      clientY: 201,
      pointerType: 'mouse',
      shiftKey: false,
    });
    step();
    assert.equal(drags.length, 0);

    surface.dispatch('pointermove', {
      pointerId: 1,
      button: 0,
      buttons: 1,
      clientX: 120,
      clientY: 215,
      pointerType: 'mouse',
      shiftKey: false,
    });
    step();
    assert.equal(drags.length, 1);
    assert.deepEqual(drags[0], {
      dx: 20,
      dy: 15,
      before: { x: 100, y: 200 },
      after: { x: 120, y: 215 },
      orbit: false,
    });

    surface.dispatch('pointerup', {
      pointerId: 1,
      button: 0,
      buttons: 0,
      clientX: 120,
      clientY: 215,
      pointerType: 'mouse',
      shiftKey: false,
    });
    const click = surface.dispatch('click', { detail: 1 }, true);
    assert.equal(click.defaultPrevented, true);
    assert.equal(taps.length, 0);

    surface.dispatch('pointerdown', {
      pointerId: 2,
      button: 0,
      buttons: 1,
      clientX: 300,
      clientY: 300,
      pointerType: 'touch',
      shiftKey: false,
    });
    surface.dispatch('pointermove', {
      pointerId: 2,
      button: 0,
      buttons: 1,
      clientX: 305,
      clientY: 300,
      pointerType: 'touch',
      shiftKey: false,
    });
    step();
    assert.equal(drags.length, 1);

    surface.dispatch('pointermove', {
      pointerId: 2,
      button: 0,
      buttons: 1,
      clientX: 315,
      clientY: 310,
      pointerType: 'touch',
      shiftKey: false,
    });
    step();
    assert.equal(drags.length, 2);
    assert.equal(drags[1].orbit, false);
    assert.deepEqual(drags[1].before, { x: 300, y: 300 });
    assert.deepEqual(drags[1].after, { x: 315, y: 310 });
  });
});

test('right-drag and Shift-drag emit orbit gestures, prevent contextmenu and do not trigger taps', () => {
  withRaf((step) => {
    const surface = mockSurface();
    const drags = [];
    const taps = [];
    gestures(
      [surface],
      (g) => drags.push(g),
      () => {},
      (e) => taps.push(e),
    );

    const ctx = surface.dispatch('contextmenu');
    assert.equal(ctx.defaultPrevented, true);

    surface.dispatch('pointerdown', {
      pointerId: 1,
      button: 2,
      buttons: 2,
      clientX: 200,
      clientY: 180,
      pointerType: 'mouse',
      shiftKey: false,
    });
    surface.dispatch('pointermove', {
      pointerId: 1,
      button: 0,
      buttons: 2,
      clientX: 230,
      clientY: 195,
      pointerType: 'mouse',
      shiftKey: false,
    });
    step();
    surface.dispatch('pointerup', {
      pointerId: 1,
      button: 2,
      buttons: 0,
      clientX: 230,
      clientY: 195,
      pointerType: 'mouse',
      shiftKey: false,
    });
    assert.equal(drags.length, 1);
    assert.equal(drags[0].orbit, true);
    assert.equal(drags[0].dx, 30);
    assert.equal(drags[0].dy, 15);
    assert.equal(taps.length, 0);

    // Shift + primary drag stays in orbit mode even if Shift is released mid-drag.
    surface.dispatch('pointerdown', {
      pointerId: 2,
      button: 0,
      buttons: 1,
      clientX: 400,
      clientY: 250,
      pointerType: 'mouse',
      shiftKey: true,
    });
    surface.dispatch('pointermove', {
      pointerId: 2,
      button: 0,
      buttons: 1,
      clientX: 425,
      clientY: 260,
      pointerType: 'mouse',
      shiftKey: false,
    });
    step();
    surface.dispatch('pointerup', {
      pointerId: 2,
      button: 0,
      buttons: 0,
      clientX: 425,
      clientY: 260,
      pointerType: 'mouse',
      shiftKey: false,
    });
    assert.equal(drags.length, 2);
    assert.equal(drags[1].orbit, true);
    assert.equal(drags[1].dx, 25);
    assert.equal(taps.length, 0);
  });
});

test('two-finger pinch and parallel pan transition cleanly back to one-finger drag', () => {
  withRaf((step) => {
    const surface = mockSurface();
    const drags = [];
    const pinches = [];
    gestures(
      [surface],
      (g) => drags.push(g),
      (before, after) => pinches.push({ before, after }),
    );

    surface.dispatch('pointerdown', {
      pointerId: 1,
      button: 0,
      buttons: 1,
      clientX: 100,
      clientY: 200,
      pointerType: 'touch',
    });
    surface.dispatch('pointerdown', {
      pointerId: 2,
      button: 0,
      buttons: 1,
      clientX: 200,
      clientY: 200,
      pointerType: 'touch',
    });
    // Parallel two-finger pan.
    surface.dispatch('pointermove', {
      pointerId: 1,
      button: 0,
      buttons: 1,
      clientX: 140,
      clientY: 230,
      pointerType: 'touch',
    });
    surface.dispatch('pointermove', {
      pointerId: 2,
      button: 0,
      buttons: 1,
      clientX: 240,
      clientY: 230,
      pointerType: 'touch',
    });
    step();
    assert.equal(pinches.length, 1);
    assert.equal(pinches[0].before.span, pinches[0].after.span);
    assert.equal(pinches[0].after.x - pinches[0].before.x, 40);
    assert.equal(pinches[0].after.y - pinches[0].before.y, 30);

    // Lift second finger and continue panning with finger 1 without a jump.
    surface.dispatch('pointerup', {
      pointerId: 2,
      button: 0,
      buttons: 0,
      clientX: 240,
      clientY: 230,
      pointerType: 'touch',
    });
    surface.dispatch('pointermove', {
      pointerId: 1,
      button: 0,
      buttons: 1,
      clientX: 165,
      clientY: 255,
      pointerType: 'touch',
    });
    step();
    assert.equal(drags.length, 1);
    assert.equal(drags[0].orbit, false);
    assert.deepEqual(drags[0].before, { x: 140, y: 230 });
    assert.deepEqual(drags[0].after, { x: 165, y: 255 });
  });
});

test('primary tap within deadzone triggers tap callback without dragging', () => {
  withRaf((step) => {
    const surface = mockSurface();
    const drags = [];
    const taps = [];
    gestures(
      [surface],
      (g) => drags.push(g),
      () => {},
      (e) => taps.push(e),
    );

    surface.dispatch('pointerdown', {
      pointerId: 1,
      button: 0,
      buttons: 1,
      clientX: 180,
      clientY: 260,
      pointerType: 'mouse',
    });
    surface.dispatch('pointerup', {
      pointerId: 1,
      button: 0,
      buttons: 0,
      clientX: 181,
      clientY: 261,
      pointerType: 'mouse',
    });
    step();
    assert.equal(drags.length, 0);
    assert.equal(taps.length, 1);
    const click = surface.dispatch('click', { detail: 1 }, true);
    assert.equal(click.defaultPrevented, false);
  });
});

test('dragMode pans in free overviews unless orbit is requested, and always orbits in close-ups', () => {
  assert.equal(dragMode(true, false, false), 'pan');
  assert.equal(dragMode(true, true, false), 'orbit');
  assert.equal(dragMode(true, false, true), 'orbit');
  assert.equal(dragMode(false, false, false), 'orbit');
  assert.equal(dragMode(false, true, false), 'orbit');
  assert.equal(dragMode(false, false, true), 'orbit');
});

test('scrolling during Back preserves the destination while a drag takes control', () => {
  const cursor = { x: 480, y: 320 };
  assert.equal(interruptsTravel(0, 0, cursor), false);
  assert.equal(interruptsTravel(0, 0, cursor, { ...cursor }), false);
  assert.equal(interruptsTravel(0, 0), false);
  assert.equal(interruptsTravel(0, 0, cursor, { x: 501, y: 320 }), true);
  assert.equal(interruptsTravel(10, 0), true);
});

test('twists follow the fingers in both directions across the angle boundary', () => {
  const centre = { clientX: 200, clientY: 200 };
  const at = (x, y) => midpoint(centre, { clientX: 200 + x, clientY: 200 + y });
  assert.equal(pinchRotation(at(100, 0), at(0, 100)), Math.PI / 2);
  const a = at(-100, 1), b = at(-100, -1);
  assert.ok(Math.abs(pinchRotation(a, b) - 2 * Math.atan(0.01)) < 1e-12);
  assert.equal(pinchRotation(b, a), -pinchRotation(a, b));
});

test('straight zoom, parallel pan and meeting fingers leave rotation alone', () => {
  const line = (x, y, width) => midpoint({ clientX: x, clientY: y }, { clientX: x + width, clientY: y });
  const start = line(0, 0, 80);
  assert.equal(pinchRotation(start, line(10, 20, 160)), 0);
  assert.equal(pinchRotation(start, line(10, 20, 80)), 0);
  const together = line(40, 0, 0);
  assert.equal(pinchRotation(start, together), 0);
  assert.equal(pinchRotation(together, line(80, 0, -80)), 0);
});

test('WebKit trackpad reports cumulative angles and scale, reset between gestures', () => {
  const surface = mockSurface();
  const changes = [];
  gestures([surface], () => {}, (a, b) => changes.push([pinchRotation(a, b), a.span / b.span]));
  const send = (type, rotation, scale) =>
    surface.dispatch(type, { clientX: 150, clientY: 200, rotation, scale });
  assert.ok(send('gesturestart', 0, 1).defaultPrevented);
  send('gesturechange', 90, 2);
  send('gesturechange', 0, 1);
  send('gestureend', 0, 1);
  send('gesturestart', 0, 1);
  send('gesturechange', -90, 1);
  assert.deepEqual(changes, [[Math.PI / 2, 0.5], [-Math.PI / 2, 2], [-Math.PI / 2, 1]]);
});

test('desktop right-click within deadzone triggers hold without orbiting or tapping, while right-drag still orbits', () => {
  withRaf((step) => {
    const surface = mockSurface();
    const drags = [];
    const taps = [];
    const holds = [];
    gestures(
      [surface],
      (g) => drags.push(g),
      () => {},
      (e) => taps.push(e),
      (e) => holds.push(e),
    );

    // Short right-click with 2px micro-jitter -> triggers hold, no drag/tap
    surface.dispatch('pointerdown', {
      pointerId: 1,
      button: 2,
      buttons: 2,
      clientX: 240,
      clientY: 190,
      pointerType: 'mouse',
      shiftKey: false,
    });
    surface.dispatch('pointermove', {
      pointerId: 1,
      button: 0,
      buttons: 2,
      clientX: 242,
      clientY: 190,
      pointerType: 'mouse',
      shiftKey: false,
    });
    step();
    surface.dispatch('pointerup', {
      pointerId: 1,
      button: 2,
      buttons: 0,
      clientX: 242,
      clientY: 190,
      pointerType: 'mouse',
      shiftKey: false,
    });
    assert.equal(drags.length, 0);
    assert.equal(taps.length, 0);
    assert.equal(holds.length, 1);
    assert.equal(holds[0].clientX, 242);

    // Right-drag past 3px deadzone -> orbits without triggering hold
    surface.dispatch('pointerdown', {
      pointerId: 2,
      button: 2,
      buttons: 2,
      clientX: 200,
      clientY: 180,
      pointerType: 'mouse',
      shiftKey: false,
    });
    surface.dispatch('pointermove', {
      pointerId: 2,
      button: 0,
      buttons: 2,
      clientX: 225,
      clientY: 192,
      pointerType: 'mouse',
      shiftKey: false,
    });
    step();
    surface.dispatch('pointerup', {
      pointerId: 2,
      button: 2,
      buttons: 0,
      clientX: 225,
      clientY: 192,
      pointerType: 'mouse',
      shiftKey: false,
    });
    assert.equal(drags.length, 1);
    assert.equal(drags[0].orbit, true);
    assert.equal(holds.length, 1);
  });
});

test('touch-hold triggers hold after delay and suppresses tap but allows resumed drag, while drag or pinch cancels it', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  withRaf((step) => {
    const surface = mockSurface();
    const drags = [];
    const pinches = [];
    const taps = [];
    const holds = [];
    gestures(
      [surface],
      (g) => drags.push(g),
      (a, b) => pinches.push({ a, b }),
      (e) => taps.push(e),
      (e) => holds.push(e),
      450,
    );

    // Stationary touch held for 450ms -> triggers hold and ignores lift and click
    surface.dispatch('pointerdown', {
      pointerId: 1,
      button: 0,
      buttons: 1,
      clientX: 160,
      clientY: 220,
      pointerType: 'touch',
    });
    t.mock.timers.tick(450);
    assert.equal(holds.length, 1);
    assert.equal(holds[0].clientX, 160);
    surface.dispatch('pointermove', {
      pointerId: 1, button: 0, buttons: 1, clientX: 164, clientY: 222, pointerType: 'touch',
    });
    step();
    assert.equal(drags.length, 0);
    surface.dispatch('pointermove', {
      pointerId: 1,
      button: 0,
      buttons: 1,
      clientX: 185,
      clientY: 240,
      pointerType: 'touch',
    });
    step();
    surface.dispatch('pointerup', {
      pointerId: 1,
      button: 0,
      buttons: 0,
      clientX: 185,
      clientY: 240,
      pointerType: 'touch',
    });
    const click = surface.dispatch('click', { detail: 1 }, true);
    assert.equal(click.defaultPrevented, true);
    assert.equal(drags.length, 1);
    assert.equal(taps.length, 0);

    // Touch moving past 6px before 450ms cancels hold and pans normally
    surface.dispatch('pointerdown', {
      pointerId: 2,
      button: 0,
      buttons: 1,
      clientX: 300,
      clientY: 300,
      pointerType: 'touch',
    });
    t.mock.timers.tick(200);
    surface.dispatch('pointermove', {
      pointerId: 2,
      button: 0,
      buttons: 1,
      clientX: 320,
      clientY: 310,
      pointerType: 'touch',
    });
    step();
    t.mock.timers.tick(300);
    surface.dispatch('pointerup', {
      pointerId: 2,
      button: 0,
      buttons: 0,
      clientX: 320,
      clientY: 310,
      pointerType: 'touch',
    });
    assert.equal(holds.length, 1);
    assert.equal(drags.length, 2);

    // Second finger cancels hold and transitions cleanly into pinch
    surface.dispatch('pointerdown', {
      pointerId: 3,
      button: 0,
      buttons: 1,
      clientX: 100,
      clientY: 200,
      pointerType: 'touch',
    });
    t.mock.timers.tick(200);
    surface.dispatch('pointerdown', {
      pointerId: 4,
      button: 0,
      buttons: 1,
      clientX: 200,
      clientY: 200,
      pointerType: 'touch',
    });
    t.mock.timers.tick(350);
    assert.equal(holds.length, 1);
    surface.dispatch('pointerup', { pointerId: 3, button: 0, buttons: 0, clientX: 100, clientY: 200, pointerType: 'touch' });
    surface.dispatch('pointerup', { pointerId: 4, button: 0, buttons: 0, clientX: 200, clientY: 200, pointerType: 'touch' });

    // Quick touch tap (< 450ms) fires tap and does not fire hold
    surface.dispatch('pointerdown', {
      pointerId: 5,
      button: 0,
      buttons: 1,
      clientX: 140,
      clientY: 260,
      pointerType: 'touch',
    });
    t.mock.timers.tick(120);
    surface.dispatch('pointerup', {
      pointerId: 5,
      button: 0,
      buttons: 0,
      clientX: 141,
      clientY: 260,
      pointerType: 'touch',
    });
    t.mock.timers.tick(400);
    assert.equal(holds.length, 1);
    assert.equal(taps.length, 1);
  });
});

test('zooming out to the island and back preserves the orbit and cursor position', () => {
  const angle = 0.26, tilt = 0.69;
  const offset = r => waterOffset({ x: 172, y: 370 }, 412, 915,
    { angle, tilt: overviewTilt(tilt, r), r }, 44);
  let x = 87, z = 388, previous = offset(1772);
  for (const r of [2300, 3100, 4200, 10500, 4800, 3200, 1772]) {
    const next = offset(r);
    x += previous.x - next.x;
    z += previous.z - next.z;
    previous = next;
  }
  assert.ok(Math.abs(x - 87) < 1e-8 && Math.abs(z - 388) < 1e-8);
  assert.equal(overviewTilt(tilt, 1772), tilt);
  assert.equal(overviewTilt(tilt, 5100), 1.47);
  assert.equal(overviewTilt(1.49, 6000), 1.49);
  for (let r = 2100; r < 5100; r += 10) {
    const step = overviewTilt(tilt, r + 10) - overviewTilt(tilt, r);
    assert.ok(step >= 0 && step < 0.004);
  }
});

test('wheel steps ease across frames and preserve the total even on a slow frame', () => {
  const steps = new ZoomSteps();
  const point = { x: 165, y: 330 };
  let radius = 100;
  function apply(scale, pivot) {
    assert.deepEqual(pivot, point);
    radius *= scale;
  }
  steps.add(0.8, 0, point);
  steps.advance(16, apply);
  assert.ok(radius > 80 && radius < 100);
  const first = radius;
  steps.advance(32, apply);
  assert.ok(radius > 80 && radius < first);
  steps.add(1.25, 34, point);
  steps.advance(64, apply);
  steps.advance(150, apply);
  assert.ok(Math.abs(radius - 100) < 1e-10);
  steps.advance(200, assert.fail);
  steps.add(0.8, 240);
  steps.cancel();
  steps.advance(270, assert.fail);
});

function inputRig(apple = false, consumed = false) {
  const surface = mockSurface();
  const zoom = [],
    tilt = [],
    drag = [],
    pairs = [];
  gestures(
    [surface],
    (g) => drag.push(g),
    (a, b) => pairs.push([pinchRotation(a, b), a.span / b.span]),
    () => consumed,
    undefined,
    450,
    {
      apple,
      zoom: (point, factor) => zoom.push({ point, factor }),
      tilt: (dy) => tilt.push(dy),
    },
  );
  let clock = 0;
  function send(type, pointerId, clientX, clientY, props = {}) {
    return surface.dispatch('pointer' + type, {
      pointerType: 'touch',
      button: 0,
      pointerId,
      clientX,
      clientY,
      timeStamp: (clock += 20),
      ...props,
    });
  }
  return { zoom, tilt, drag, pairs, send };
}

test('two-finger slide tilts, horizontal slide pans, pinch rejects small twists and deliberate rotation works', () => {
  withRaf((step) => {
    for (const [dx, dy] of [
      [0, 20],
      [30, 0],
    ]) {
      const { send, tilt, pairs, zoom } = inputRig();
      send('down', 1, 0, 0);
      send('down', 2, 100, 0);
      send('move', 1, dx, dy);
      send('move', 2, 100 + dx, dy);
      step();
      send('up', 1, dx, dy);
      send('up', 2, 100 + dx, dy);
      assert.deepEqual(tilt, dy ? [20] : []);
      assert.deepEqual(pairs, dx ? [[0, 1]] : []);
      assert.equal(zoom.length, 0);
    }
    const { send, pairs } = inputRig();
    send('down', 1, 0, 0);
    send('down', 2, 100, 0);
    send('move', 2, 130, 1);
    step();
    assert.equal(pairs[0][0], 0);
    assert.ok(pairs[0][1] < 1);
    send('move', 2, 130, 30);
    step();
    assert.ok(pairs[1][0] > 0);
  });
});

test('two-finger tap zooms out once, cancellation and movement prevent it', () => {
  withRaf(() => {
    for (const end of ['up', 'cancel', 'move']) {
      const { send, zoom, drag } = inputRig();
      send('down', 1, 0, 0);
      send('down', 2, 100, 0);
      send(end, 2, end === 'move' ? 140 : 100, 0);
      if (end === 'move') send('up', 2, 140, 0);
      send('up', 1, 1, 0);
      assert.equal(zoom.length, end === 'up' ? 1 : 0);
      if (end === 'up') {
        assert.equal(zoom[0].factor, 2);
        assert.equal(zoom[0].point.x, 50);
        assert.equal(drag.length, 0);
      }
    }
  });
});

test('double-click, Shift-double-click, double-tap and consumed object taps', () => {
  for (const pointerType of ['mouse', 'touch'])
    for (const shiftKey of [false, true]) {
      for (const consumed of [true, false]) {
        const { send, zoom } = inputRig(false, consumed);
        for (const type of ['down', 'up', 'down', 'up']) send(type, 1, 33, 64, { pointerType, shiftKey });
        assert.deepEqual(zoom, consumed ? [] : [{ point: { x: 33, y: 64 }, factor: shiftKey ? 2 : 0.5 }]);
      }
    }
});

test('quick zoom keeps the second tap fixed and respects platform direction', () => {
  withRaf((step) => {
    for (const apple of [true, false]) {
      const { send, zoom, drag } = inputRig(apple);
      send('down', 1, 0, 0);
      send('up', 1, 0, 0);
      send('down', 2, 2, 1);
      send('move', 2, 2, 31);
      step();
      send('up', 2, 2, 31);
      assert.equal(zoom.length, 1);
      assert.equal(zoom[0].factor > 1, apple);
      assert.deepEqual(zoom[0].point, { x: 2, y: 1 });
      assert.equal(drag.length, 0);
    }
  });
});

test('middle drag orbits without a tap or autoscroll', () => {
  withRaf((step) => {
    const { send, drag, zoom } = inputRig();
    const mouse = { pointerType: 'mouse', button: 1 };
    assert.ok(send('down', 1, 0, 0, mouse).defaultPrevented);
    send('move', 1, 20, 30, mouse);
    step();
    send('up', 1, 20, 30, mouse);
    assert.equal(drag[0].orbit, true);
    assert.equal(zoom.length, 0);
  });
});
