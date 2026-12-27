import * as T from 'three';
import { insideFront } from '../downtown/layout.ts';
import type { Model } from '../model.ts';
import type { Obstacles } from '../obstacles.ts';
import { projection, type Network, type Road } from '../roads/network.ts';

// Wooden power poles follow the main roads, as they do across the island. The
// spacing is illustrative. Spans keep clear of shops, lots and side streets.
type Height = (x: number, z: number) => number;
type Pole = { x: number; z: number; y: number; yaw: number; height: number; side: number; wires?: boolean };
const spacing = 36;

export function polePlaces(roads: Road[], streets: Network, ground: Height, obstacles?: Obstacles) {
  const runs: Pole[][] = [];
  for (const { kind, path } of roads) {
    if (kind !== 'secondary' && kind !== 'tertiary') continue;
    const offset = (kind === 'secondary' ? 4.65 : 3.85) + 3.1;
    let run: Pole[] = [], since = spacing * 0.5, side = 1;
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1], [u, v] = path[i], length = Math.hypot(u - x, v - z);
      const dx = (u - x) / length, dz = (v - z) / length;
      for (let d = 0; d < length; d += 2) {
        since += 2;
        if (since < spacing) continue;
        const place = (s: number): Pole | undefined => {
          const px = x + dx * d - dz * offset * s, pz = z + dz * d + dx * offset * s, y = ground(px, pz);
          if (Math.hypot(px, pz) > 1500 || y < 2) return;
          if (pz > 280 && pz < 750 && insideFront(px, pz, 5)) return;
          // The modelled junction and wharf approaches have their own lamps.
          if (px > -80 && px < 24 && pz > 405 && pz < 500) return;
          if (streets.nearby(px, pz).some((s) => s[6] !== 0 && projection(s, px, pz) < 1.9)) return;
          // Shops, tree trunks, walls and parked cars.
          if (obstacles?.resolvePedestrian(px, pz, y, 0.6).collided) return;
          return { x: px, z: pz, y, yaw: Math.atan2(dx, dz), height: 9.6 + Math.abs(Math.sin(px * 7 + pz)) * 0.8, side: s };
        };
        let next = place(side);
        // Cross the road only between runs or after a long gap.
        if (!next && since > spacing * 1.5) {
          next = place(-side);
          if (next) side = -side;
        }
        if (!next) {
          if (since > spacing * 2) { if (run.length > 1) runs.push(run); run = []; }
          continue;
        }
        run.push(next);
        since = 0;
      }
    }
    if (run.length > 1) runs.push(run);
  }
  return runs;
}

export function utilityPoles(scene: T.Object3D, m: Model, runs: Pole[][]) {
  const points: number[] = [];
  const at = (p: Pole, across: number, h: number): [number, number, number] =>
    [p.x + Math.cos(p.yaw) * across, p.y + h, p.z - Math.sin(p.yaw) * across];
  let count = 0;
  for (const run of runs) {
    run.forEach((p, i) => {
      if (!p.wires) {
        const wood = ['#6d5a49', '#75655a', '#645344'][count++ % 3];
        m.post(p.x, p.y + p.height / 2 - 0.4, p.z, 0.29, p.height + 0.8, wood);
        m.box(...at(p, 0, p.height - 0.55), 2.3, 0.12, 0.1, '#66564a', p.yaw);
        for (const side of [-1, 1]) m.box(...at(p, side * 0.4, p.height - 0.85), 0.85, 0.045, 0.03, '#7d7f7f', p.yaw, 0, -side * 0.72);
        for (const across of [-1.02, 0.1, 1.02]) m.post(...at(p, across, p.height - 0.4), 0.08, 0.2, '#8d9896');
        if (count % 4 === 0) {
          m.post(...at(p, 0.42, p.height - 1.75), 0.48, 0.92, '#8b9390');
          m.post(...at(p, 0.42, p.height - 1.24), 0.09, 0.2, '#6e4a3a');
        }
        // Some carry a street light over the lane.
        if (count % 3 === 0) {
          m.box(...at(p, 0.95 * p.side, p.height - 2.6), 1.8, 0.055, 0.055, '#8e9494', p.yaw, 0, 0.12 * p.side);
          m.box(...at(p, 1.95 * p.side, p.height - 2.47), 0.55, 0.1, 0.2, '#a3a9a8', p.yaw);
        }
      }
      if (!i) return;
      const q = run[i - 1];
      for (const [across, drop, sag] of [[-1.02, 0.3, 0.9], [0.1, 0.3, 0.95], [1.02, 0.3, 0.9], [0.17, 3, 1.15], [0.17, 3.35, 1.3]]) {
        const a = at(q, across, q.height - drop), b = at(p, across, p.height - drop);
        const span = Math.hypot(b[0] - a[0], b[2] - a[2]), 
          // Long spans are pulled tighter, so they stay high over the road.
          dip = Math.min(sag * 1.3, sag * (span / spacing) ** 2);
        for (let k = 0; k < 14; k++)
          for (const t of [k / 14, (k + 1) / 14])
            points.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - dip * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t);
      }
    });
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  // A wire is thinner than a pixel, so fade it with distance instead of drawing it bolder.
  const material = new T.LineBasicMaterial({ color: '#1d2021', transparent: true, opacity: 0.8, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying float away;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\naway=-mvPosition.z;');
    shader.fragmentShader = 'varying float away;\n' + shader.fragmentShader.replace('#include <opaque_fragment>',
      'diffuseColor.a*=clamp(15./max(away,1.),.0,1.)*(1.-smoothstep(150.,260.,away));\n#include <opaque_fragment>');
  };
  const wires = new T.LineSegments(shape, material);
  wires.name = 'Power lines';
  wires.userData.ignorePick = true;
  scene.add(wires);
  return wires;
}
