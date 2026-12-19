import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layoutPins } from './pin-layout.ts';

function pin(x, y, width) {
  return { x, y, width, height: 44 };
}

function checkLayout(placed, controls, width, height) {
  const obstacles = [...controls];
  for (const [point, { label, stem }] of placed) {
    assert.ok(stem.left <= point.x && point.x <= stem.right && stem.top <= point.y && point.y <= stem.bottom);
    for (const rect of [label, stem]) {
      assert.ok(rect.left >= 0 && rect.top >= 0 && rect.right <= width && rect.bottom <= height);
      for (const other of obstacles) {
        assert.ok(
          rect.left > other.right ||
            rect.right < other.left ||
            rect.top > other.bottom ||
            rect.bottom < other.top,
        );
      }
    }
    obstacles.push(label, stem);
  }
}

test('Manor House and Manor Dining keep separate lines when seen from inland', () => {
  const pins = [pin(210, 320, 83), pin(242, 312, 126), pin(284, 515, 137)];
  const placed = layoutPins(pins, [], 448, 870, 3);
  assert.equal(placed.size, 3);
  assert.ok(placed.get(pins[0]).label.right < pins[0].x);
  assert.ok(placed.get(pins[1]).label.left > pins[1].x);
  checkLayout(placed, [], 448, 870);
});

test('a small screen keeps the three destinations clear of the notice and zoom controls', () => {
  const controls = [
    { left: 9, top: 412, right: 164, bottom: 456 },
    { left: 259, top: 312, right: 311, bottom: 456 },
  ];
  const placed = layoutPins(
    [pin(125, 379, 83), pin(93, 389, 126), pin(159, 203, 137)],
    controls,
    320,
    568,
    3,
  );
  assert.equal(placed.size, 3);
  checkLayout(placed, controls, 320, 568);
});

test('skip a blocked dot or coincident point and use the available space for the next destination', () => {
  const controls = [{ left: 16, top: 728, right: 177, bottom: 772 }];
  const pins = [
    pin(120, 748, 141),
    pin(200, 330, 94),
    pin(200, 330, 106),
    pin(134, 449, 110),
    pin(93, 180, 88),
  ];
  const placed = layoutPins(pins, controls, 390, 844, 2);
  assert.deepEqual([...placed.keys()], [pins[1], pins[3]]);
  checkLayout(placed, controls, 390, 844);
});

test('recheck previous placements while orbiting, zooming and resizing', () => {
  const pins = Array.from({ length: 14 }, (_, i) => pin(0, 0, 81 + ((i * 19) % 90)));
  for (const [w, h] of [
    [320, 568],
    [448, 870],
    [844, 390],
    [1152, 750],
  ]) {
    const controls = [
      { left: w - 154, top: 8, right: w - 10, bottom: 170 },
      { left: w / 2 - 137, top: h - 90, right: w / 2 + 137, bottom: h - 35 },
    ];
    for (let degree = 0; degree < 360; degree++) {
      const a = (degree * Math.PI) / 180;
      pins.forEach((p, i) => {
        const r = (i + 2) * (12 + 10 * Math.sin(a * 3));
        p.x = Math.round(w / 2 + r * Math.sin(a + i));
        p.y = Math.round(h / 2 + r * Math.cos(a + i));
      });
      const placed = layoutPins(pins, controls, w, h, 6);
      assert.ok(placed.size <= 6);
      checkLayout(placed, controls, w, h);
      for (const p of pins) p.previous = placed.get(p)?.choice;
    }
  }
});
