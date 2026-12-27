// A robot cyclist. It rides every mapped street, lot and path in both directions
// and lists the places where it gets stuck. Start npm run dev, then run
//   node ride/robot.mjs http://localhost:5173
import { chromium } from 'playwright-core';

const origin = process.argv[2] ?? 'http://localhost:5173';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] });
// Reduced motion also keeps the traffic off the streets.
const page = await browser.newPage({ viewport: { width: 640, height: 400 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
page.on('pageerror', (error) => console.error(error.message));
try {
  await page.goto(origin + '/#ride');
  await page.waitForFunction(() => window.ride && !document.querySelector('#walk-nav').hidden, null, { timeout: 90000 });
  const report = await page.evaluate(async (fulford) => {
    const { parked, pedal, wrap } = await import('/ride/bike.ts');
    const { ride } = window;
    await ride.prepareFulford();
    await ride.prepareRoad();
    // Build every stretch of the road first, so that all its walls and cars stand.
    const { road } = window, route = { right: [], left: [] };
    for (let s = 0; s < road.line.length; s += 400) {
      const p = road.line.pose(s), eye = road.root.position.clone().set(p.x, p.y + 2, p.z), until = performance.now() + 2000;
      while (!road.settled(eye, 260) && performance.now() < until) { road.update(eye, 0); await new Promise((done) => setTimeout(done, 4)); }
    }
    for (let s = 170; s < road.line.length - 5; s += 4) for (const [side, right] of [['right', 2.1], ['left', -2.1]]) {
      const p = road.line.pose(s, right);
      route[side].push([p.x, p.z]);
    }
    const town = await (await fetch('/ganges-osm.json')).json();
    // Follow a line as a person would: look ahead, slow for corners, and back
    // up and swing around whatever is in the way.
    function follow(ground, path) {
      const points = [];
      for (let i = 1; i < path.length; i++) {
        const [x, z] = path[i - 1], [u, v] = path[i], n = Math.ceil(Math.hypot(u - x, v - z) / 2);
        for (let j = 0; j < n; j++) points.push([x + ((u - x) * j) / n, z + ((v - z) * j) / n]);
      }
      points.push(path.at(-1));
      const [x, z] = points[0], aim = points[Math.min(2, points.length - 1)];
      const bike = parked(x, z, Math.atan2(aim[0] - x, aim[1] - z), ground);
      let at = 0, stalled = 0, reverse = 0, tries = 0, steepest = 0, metres = 0;
      for (let t = 0; t < 40 + points.length * 1.5; t += 1 / 30) {
        while (at < points.length - 1 && Math.hypot(points[at][0] - bike.x, points[at][1] - bike.z) < 3.5) { at++; stalled = 0; tries = 0; }
        if (at === points.length - 1 && Math.hypot(points[at][0] - bike.x, points[at][1] - bike.z) < 4) return { metres, steepest };
        const turn = wrap(Math.atan2(points[at][0] - bike.x, points[at][1] - bike.z) - bike.heading);
        const before = [bike.x, bike.z];
        if (reverse > 0) {
          reverse -= 1 / 30;
          pedal(bike, { forward: -1, right: tries % 2 ? 1 : -1 }, ground, 1 / 30);
        } else pedal(bike, { forward: Math.abs(turn) > 0.8 ? 0.25 : 0.7, right: Math.max(-1, Math.min(1, -turn * 2.5)) }, ground, 1 / 30);
        metres += Math.hypot(bike.x - before[0], bike.z - before[1]);
        steepest = Math.max(steepest, Math.abs(bike.pitch));
        stalled += 1 / 30;
        if (stalled > 3 && reverse <= 0 && Math.abs(bike.speed) < 0.5) { reverse = 1.3; tries++; stalled = 0; }
        if (tries > 5 || stalled > 25) break;
      }
      return { metres, steepest, stuck: [bike.x, bike.z], next: points[at], left: (points.length - at) * 2 };
    }
    // A parked car only needs steering around. Report a barrier when no gap
    // within 25 m leads from the bike to the next point on the line.
    function detour(ground, [x, z], [u, v]) {
      const cell = 0.4, seen = new Set(['0,0']), queue = [[0, 0]];
      while (queue.length) {
        const [i, j] = queue.shift(), a = x + i * cell, b = z + j * cell;
        if (Math.hypot(a - u, b - v) < 1.6) return true;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const key = i + di + ',' + (j + dj);
          if (seen.has(key) || Math.hypot(i + di, j + dj) * cell > 25) continue;
          const to = [x + (i + di) * cell, z + (j + dj) * cell], next = ground.move(a, b, ...to);
          if (Math.hypot(next.x - to[0], next.z - to[1]) > 0.05) continue;
          seen.add(key);
          queue.push([i + di, j + dj]);
        }
      }
      return false;
    }
    const runs = [
      ...town.roads.map(({ kind, path }) => ({ kind, path, ground: ride.grounds.ganges })),
      ...town.parking.map((ring) => {
        const centre = [0, 1].map((k) => ring.reduce((sum, p) => sum + p[k], 0) / ring.length);
        return { kind: 'parking', path: ring.map((p) => p.map((v, k) => v + (centre[k] - v) * 0.35)), ground: ride.grounds.ganges };
      }),
      ...fulford.map(({ kind, path }) => ({ kind, path: path.map(([x, z]) => [x + 3550, z + 9750]), ground: ride.grounds.fulford })),
      ...Object.values(route).map((path) => ({ kind: 'between', path, ground: ride.grounds.road })),
    ];
    const totals = {}, stuck = [];
    let slice = performance.now();
    for (const { kind, path, ground } of runs) for (const line of [path, [...path].reverse()]) {
      const result = follow(ground, line);
      const total = totals[kind] ??= { rides: 0, stuck: 0, km: 0, steepest: 0 };
      total.rides++;
      total.km += result.metres / 1000;
      total.steepest = Math.max(total.steepest, result.steepest);
      if (result.stuck && detour(ground, result.stuck, result.next)) total.around = (total.around ?? 0) + 1;
      else if (result.stuck) { total.stuck++; stuck.push({ kind, at: result.stuck, next: result.next, left: result.left }); }
      if (performance.now() - slice > 200) { await new Promise((done) => setTimeout(done)); slice = performance.now(); }
    }
    return { totals, stuck };
  }, [
    // Centrelines from fulford/coast.py, plus the ferry apron and the wharf.
    { kind: 'fulford', path: [[-165, -114], [-48, -105], [-3, -118], [22, -130], [49, -141], [81, -132], [113, -70], [119, -55], [125, -41], [128, -20], [126, 4], [118, 28], [112, 42], [94, 64], [71, 91], [52, 106], [38, 112], [23, 114]] },
    { kind: 'fulford', path: [[65, 100], [85, 117], [106, 134], [127, 151], [135, 156], [156, 169], [190, 187]] },
  ]);
  console.table(report.totals);
  for (const s of report.stuck) console.log(s.kind.padEnd(12), 'stuck at', s.at.map(Math.round).join(), 'heading for', s.next.map(Math.round).join(), s.left + ' m short');
} finally {
  await browser.close();
}
