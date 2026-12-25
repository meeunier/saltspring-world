import * as T from 'three';
import { raftedPairs } from './boats/grace-point.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { docked, marinaBoats, sideTieBerths } from './boats/berths.ts';
import { extents } from './boats/extents.ts';
import { field } from './boats/field.ts';
import {
  berthAt,
  deckOverhang,
  harbourFloats,
  dockPiles,
  dockPileRadius,
  harbourPilings,
} from './boats/harbour-floats.ts';
import { marinaFloats, rubRailWidth } from './boats/salt-spring.ts';
import { dockFittings, shedFloat } from './marina/sites.ts';
import { tenders, dinghyDock, yaw as dinghyYaw } from './boats/tenders.ts';
import { ketch } from './boats/ketch.ts';
import { cruiser, cruiserYaw } from './boats/cruiser.ts';
import { pilothouse } from './boats/pilothouse.ts';
import { expedition } from './boats/expedition.ts';
import { sloop, sloopYaw } from './boats/sloop.ts';
import { motorYacht } from './boats/motor-yacht.ts';
import { rescueLaunch } from './boats/rescue-launch.ts';
import { heading as wharfHeading } from './waterfront/wharf-layout.ts';
import { otterBerths, station as govStation, yaw as govYaw } from './boats/government-dock.ts';

function headingOf(boat) {
  const model = new T.Group();
  boat.place(model);
  return model.rotation.y + (boat.fullFrame === 'stern+X' ? Math.PI / 2 : 0);
}

function box(name, { x, z }, angle, [bow, stern, halfBeam]) {
  const dx = Math.sin(angle),
    dz = Math.cos(angle);
  const shift = (bow - stern) / 2;
  return {
    name,
    x: x + shift * dx,
    z: z + shift * dz,
    axes: [
      [dx, dz, (bow + stern) / 2],
      [dz, -dx, halfBeam],
    ],
  };
}

function gap(a, b) {
  const radius = (shape, x, z) =>
    shape.axes.reduce((r, [u, v, size]) => r + size * Math.abs(x * u + z * v), 0);
  return Math.max(
    ...[...a.axes, ...b.axes].map(
      ([x, z]) => Math.abs((a.x - b.x) * x + (a.z - b.z) * z) - radius(a, x, z) - radius(b, x, z),
    ),
  );
}

function segmentBox(name, [a, b, width], edgePad) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    span = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, dz);
  return {
    name,
    a,
    b,
    dx: dx / span,
    dz: dz / span,
    span,
    yaw,
    halfWidth: width / 2 + edgePad,
    box: box(name, { x: a[0], z: a[1] }, yaw, [span, 0, width / 2 + edgePad]),
  };
}

function circleBoxGap(cx, cz, radius, b) {
  const dx = cx - b.x,
    dz = cz - b.z;
  const [[u1, v1, s1], [u2, v2, s2]] = b.axes;
  const lx = Math.max(Math.abs(dx * u1 + dz * v1) - s1, 0);
  const lz = Math.max(Math.abs(dx * u2 + dz * v2) - s2, 0);
  return Math.hypot(lx, lz) - radius;
}

function parallelAngleDiff(a, b) {
  const d = Math.abs((((a - b) % Math.PI) + Math.PI) % Math.PI);
  return Math.min(d, Math.PI - d);
}

function orthogonalAngleDiff(a, b) {
  const d = Math.abs((((a - b) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2));
  return Math.min(d, Math.PI / 2 - d);
}

const allFloats = [
  ...marinaFloats.map((f, i) => segmentBox('ssm#' + i, f, rubRailWidth / 2)),
  segmentBox('dock shed', shedFloat, 0.05),
  ...harbourFloats.map((f, i) => segmentBox('harbour#' + i, f, deckOverhang)),
];

// Dinghy dock T-head and Fuel dock main float.
const extraFloats = [
  box('dinghy-dock', dinghyDock, dinghyYaw, [1.132, 1.132, 7.5]),
  (() => {
    const yaw = Math.PI / 2 + 0.125;
    const p = (u, v) => [-6.05 + Math.cos(yaw) * u + Math.sin(yaw) * v, 259 - Math.sin(yaw) * u + Math.cos(yaw) * v];
    const [x, z] = p(-14.27, 0.1);
    return box('fuel-dock', { x, z }, yaw, [2.05, 2.05, 28.73]);
  })(),
];

const otterObstacles = otterBerths.map((b) => {
  // Aircraft finger float plus full Otter wingspan envelope.
  const c = govStation(b.station, -b.reach / 2);
  return box('otter-' + b.registration, { x: c.x, z: c.z }, govYaw, [8.72, 8.72, b.reach / 2]);
});

const allPilings = [
  ...dockFittings(marinaFloats).piles.map(({ x, z }) => [x, z, 0.292]),
  ...harbourPilings(),
];

test('dock piles stand in the water beside the floats they hold', () => {
  for (const { x, z } of dockPiles) {
    const gaps = [...allFloats.map((f) => f.box), ...extraFloats].map((f) => circleBoxGap(x, z, dockPileRadius, f));
    const nearest = Math.min(...gaps);
    assert.ok(nearest > 0.01 && nearest < 0.1, `pile at ${x.toFixed(1)}, ${z.toFixed(1)}: ${nearest.toFixed(3)} m`);
  }
});

test('every dock-bound boat sits cleanly beside a floating dock without overlaps or fairway drift', () => {
  const featured = [
    box('Ketch', ketch.berth, headingOf(ketch), [16.8, 15.56, 3.285]),
    box('Pilothouse', pilothouse.berth, headingOf(pilothouse), [8.75, 8.75, 2.75]),
    box(sloop.name, sloop.berth, sloopYaw, [8.3, 8.3, 2.25]),
    box('Motor yacht', motorYacht.berth, headingOf(motorYacht), [23.14, 23.14, 4.821]),
    box(expedition.name, expedition.berth, headingOf(expedition), [14.056, 15.61, 2.497]),
    box(cruiser.name, cruiser.berth, cruiserYaw, [7.626, 8.115, 2.316]),
    box(rescueLaunch.name, rescueLaunch.berth, headingOf(rescueLaunch), [rescueLaunch.length / 2, rescueLaunch.length / 2, 2.15]),
  ];

  const yacht = govStation(55, 8.061);
  assert.ok(Math.hypot(motorYacht.berth.x - yacht.x, motorYacht.berth.z - yacht.z) < 1e-6);
  assert.equal(headingOf(motorYacht), govYaw);
  assert.equal(headingOf(rescueLaunch), Math.PI - wharfHeading);
  for (const [i, hull] of featured.entries()) {
    for (const [x, z, radius] of allPilings)
      assert.ok(circleBoxGap(x, z, radius, hull) > 0, hull.name + ' hits piling');
    const distance = Math.min(...allFloats.map(f => gap(hull, f.box)));
    assert.ok(distance > 0 && distance < 4, hull.name + ' dock gap ' + distance);
    for (const other of [...featured.slice(0, i), ...otterObstacles, ...extraFloats])
      assert.ok(gap(hull, other) > 0, hull.name + ' overlaps ' + other.name);
  }
  const seenHulls = [...featured];
  for (const [index, boat] of docked.entries()) {
    const label = `#${index} ${boat.key} (${boat.x.toFixed(1)}, ${boat.z.toFixed(1)})`;
    const hull = box(label, boat, boat.yaw, extents[boat.key]);

    let minFloatGap = Infinity;
    let nearest = null;
    for (const f of allFloats) {
      const g = gap(hull, f.box);
      assert.ok(g > 0, `${label} overlaps float ${f.name} (${g.toFixed(3)} m)`);
      if (g < minFloatGap) {
        minFloatGap = g;
        nearest = f;
      }
    }
    for (const extra of extraFloats) {
      const g = gap(hull, extra);
      assert.ok(g > 0, `${label} overlaps ${extra.name} (${g.toFixed(3)} m)`);
    }
    for (const otter of otterObstacles) {
      const g = gap(hull, otter);
      assert.ok(g > 0, `${label} encroaches on ${otter.name} (${g.toFixed(3)} m)`);
    }
    for (const [px, pz, r] of allPilings) {
      const g = circleBoxGap(px, pz, r, hull);
      assert.ok(g > 0, `${label} hits piling at (${px.toFixed(1)}, ${pz.toFixed(1)}) (${g.toFixed(3)} m)`);
    }
    for (const other of seenHulls) {
      if (Math.hypot(hull.x - other.x, hull.z - other.z) > 120) continue;
      const g = gap(hull, other);
      assert.ok(g > 0, `${label} overlaps ${other.name} (${g.toFixed(3)} m)`);
    }
    seenHulls.push(hull);

    // Only the two outer boats in the aerial reference lie against a
    // neighbouring hull. Their inboard partners must still clear the dock.
    const pair = raftedPairs.find(({ outer: [x, z] }) => x === boat.x && z === boat.z);
    if (pair) {
      const inner = docked.find(b => b.x === pair.inner[0] && b.z === pair.inner[1]);
      assert.ok(inner);
      const spacing = gap(hull, box(inner.key, inner, inner.yaw, extents[inner.key]));
      assert.ok(spacing >= .1 && spacing <= 1.05, label + ' outside rafting distance');
      assert.ok(parallelAngleDiff(boat.yaw, inner.yaw) < 1e-6);
    } else {
      assert.ok(
        minFloatGap >= 0.1 && minFloatGap <= 1.05,
        `${label} gap to nearest float ${nearest.name} is ${minFloatGap.toFixed(3)} m (expected 0.10–1.05 m)`,
      );
    }

    // Every boat outside Salt Spring Marina must align with its assigned float or row fingers
    // (including slanted end-of-row slips whose nearest finger is one double-slip width away).
    if (index >= marinaBoats.length) {
      const nearby = allFloats.filter((f) => gap(hull, f.box) <= 9);
      const bestAlign = Math.min(...nearby.map((f) => orthogonalAngleDiff(boat.yaw, f.yaw)));
      assert.ok(
        bestAlign < Math.PI / 180,
        `${label} is skewed ${((bestAlign * 180) / Math.PI).toFixed(1)}° from nearby floats`,
      );
    }
  }

  // Open-water moorings and dinghy tenders must also stay clear of all harbour floats.
  for (const boat of [...field, ...tenders.map((t) => t.site)]) {
    const label = `${boat.key} (${boat.x.toFixed(1)}, ${boat.z.toFixed(1)})`;
    const hull = box(label, boat, boat.yaw, extents[boat.key]);
    for (const f of allFloats) {
      assert.ok(gap(hull, f.box) > 0, `${label} overlaps float ${f.name}`);
    }
  }
});

test('all dock-relative side-tie berths lie parallel, supported, and at fender clearance on their assigned float', () => {
  for (const spec of sideTieBerths) {
    const [floatSeg, station, side, facing, key] = spec;
    const [x, z, yaw] = berthAt(floatSeg, station, side, facing, key);
    const label = `${key} at station ${station} (${x.toFixed(2)}, ${z.toFixed(2)})`;
    const [bow, stern, halfBeam] = extents[key];
    const hull = box(label, { x, z }, yaw, [bow, stern, halfBeam]);
    const assigned = segmentBox('assigned', floatSeg, deckOverhang);

    assert.ok(parallelAngleDiff(yaw, assigned.yaw) < 1e-6, `${label} not parallel to assigned float`);
    const edgeGap = gap(hull, assigned.box);
    assert.ok(
      Math.abs(edgeGap - 0.55) < 1e-6,
      `${label} gap to assigned float is ${edgeGap.toFixed(4)} m (expected 0.55 m)`,
    );

    const ahead = facing > 0 ? bow : stern;
    const behind = facing > 0 ? stern : bow;
    assert.ok(
      station > 0 && station < assigned.span,
      `${label} station ${station} outside [0, ${assigned.span.toFixed(1)}]`,
    );
    assert.ok(
      station - behind >= -0.5 && station + ahead <= assigned.span + 0.5,
      `${label} hull [${(station - behind).toFixed(1)}, ${(station + ahead).toFixed(1)}] overhangs float [0, ${assigned.span.toFixed(1)}]`,
    );
  }
});

test('berthAt derives exact edge clearance for both side-tie and end-tie berths', () => {
  const seg = [[0, 0], [40, 0], 2.7];
  const [sx, sz, syaw] = berthAt(seg, 20, 1, 1, 'moody');
  const [bow, stern, halfBeam] = extents.moody;
  const sideHull = box('side', { x: sx, z: sz }, syaw, [bow, stern, halfBeam]);
  const floatBox = segmentBox('seg', seg, deckOverhang).box;
  assert.ok(Math.abs(gap(sideHull, floatBox) - 0.55) < 1e-6);
  assert.ok(Math.abs(syaw - Math.PI / 2) < 1e-6);

  const [ex, ez, eyaw] = berthAt(seg, 20, 1, -1, 'c22', { sideTie: false });
  const endHull = box('end', { x: ex, z: ez }, eyaw, extents.c22);
  assert.ok(Math.abs(gap(endHull, floatBox) - 0.55) < 1e-6);
  assert.ok(Math.abs(Math.sin(eyaw)) < 1e-6 && Math.cos(eyaw) < -0.9999);
});
