import * as T from 'three';
import type { Model } from '../model.ts';
import type { Point } from '../roads/network.ts';
import { chance, type Setting } from './scenery.ts';

type Put = (x: number, z: number, piece: (m: Model, group: T.Group) => void) => void;
type Tools = { put: Put; calm: (s: number) => boolean; onLane: (x: number, z: number, room?: number) => boolean };
type Draw = (c: CanvasRenderingContext2D) => void;
const wide = 256, tall = 128, columns = 8, rows = 12, half = 4.65;
const green = '#0f5a3c', yellow = '#f0b91d', ink = '#17191a';

// Every sign along the road shares one sheet and one material.
class Sheet {
  private canvas = document.createElement('canvas');
  private count = 0;
  private tiles = new Map<string, number>();
  readonly material: T.MeshLambertMaterial;
  constructor() {
    this.canvas.width = wide * columns;
    this.canvas.height = tall * rows;
    const map = new T.CanvasTexture(this.canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    this.material = new T.MeshLambertMaterial({ map, alphaTest: 0.5 });
  }
  tile(key: string, draw: Draw) {
    let i = this.tiles.get(key);
    if (i === undefined) {
      i = this.count++;
      if (i >= columns * rows) throw Error('Road sign sheet full');
      this.tiles.set(key, i);
      const c = this.canvas.getContext('2d')!;
      c.save();
      c.translate((i % columns) * wide, Math.floor(i / columns) * tall);
      c.beginPath(); c.rect(0, 0, wide, tall); c.clip();
      c.textAlign = 'center'; c.textBaseline = 'middle';
      draw(c);
      c.restore();
      this.material.map!.needsUpdate = true;
    }
    const u = (i % columns) / columns, v = 1 - Math.floor(i / columns) / rows;
    // Stay clear of the neighbours when the sheet is drawn small.
    return [u + 0.0006, v - 1 / rows + 0.001, u + 1 / columns - 0.0006, v - 0.001];
  }
}

const words = (text: string, y: number, size: number, most = wide - 24): Draw => (c) => {
  c.font = `700 ${size}px Inter, Arial, sans-serif`;
  c.fillText(text, wide / 2, y, most);
};
const plate = (fill: string, line: string, radius: number, ...rest: Draw[]): Draw => (c) => {
  c.fillStyle = fill; c.beginPath(); c.roundRect(1, 1, wide - 2, tall - 2, radius); c.fill();
  c.strokeStyle = line; c.lineWidth = 5; c.beginPath(); c.roundRect(7, 7, wide - 14, tall - 14, radius * 0.7); c.stroke();
  c.fillStyle = line;
  for (const draw of rest) draw(c);
};
// A street name on a blade more than twice as long as its tile.
const blade = (text: string): Draw => (c) => {
  const squeeze = 0.43;
  c.save(); c.scale(squeeze, 1);
  c.fillStyle = green; c.fillRect(0, 0, wide / squeeze, tall);
  c.strokeStyle = c.fillStyle = '#f3f3ea'; c.lineWidth = 6; c.beginPath(); c.roundRect(9, 9, wide / squeeze - 18, tall - 18, 14); c.stroke();
  c.font = '700 72px Inter, Arial, sans-serif';
  c.fillText(text, wide / squeeze / 2, tall * 0.54, wide / squeeze - 50);
  c.restore();
};
const speed = (n: number): Draw => (c) => {
  // The tile is stretched to a tall plate, so draw it squeezed.
  c.save(); c.scale(wide / 100, tall / 125);
  c.fillStyle = '#f5f4ef'; c.beginPath(); c.roundRect(1, 1, 98, 123, 7); c.fill();
  c.strokeStyle = ink; c.lineWidth = 2.5; c.beginPath(); c.roundRect(5, 5, 90, 115, 5); c.stroke();
  c.fillStyle = ink; c.font = '700 14px Inter, Arial, sans-serif'; c.fillText('MAXIMUM', 50, 24);
  c.font = '700 58px Inter, Arial, sans-serif'; c.fillText(String(n), 50, 72);
  c.restore();
};
// A curve ahead, on a yellow diamond.
const bend = (left: boolean): Draw => (c) => {
  c.save(); c.scale(wide / 100, tall / 100);
  c.translate(50, 50); c.rotate(Math.PI / 4);
  c.fillStyle = yellow; c.beginPath(); c.roundRect(-34.5, -34.5, 69, 69, 6); c.fill();
  c.strokeStyle = ink; c.lineWidth = 1.8; c.beginPath(); c.roundRect(-31.5, -31.5, 63, 63, 5); c.stroke();
  c.rotate(-Math.PI / 4);
  if (left) c.scale(-1, 1);
  c.lineWidth = 8; c.beginPath(); c.moveTo(-7, 27); c.bezierCurveTo(-7, 6, -3, 2, 7, -8); c.stroke();
  c.fillStyle = ink; c.beginPath(); c.moveTo(18, -20); c.lineTo(14, -1); c.lineTo(0, -15); c.closePath(); c.fill();
  c.restore();
};
const bus: Draw = (c) => {
  c.fillStyle = '#1c4e8c'; c.beginPath(); c.roundRect(1, 1, wide - 2, tall - 2, 12); c.fill();
  c.fillStyle = '#f5f4ef'; c.beginPath(); c.roundRect(78, 18, 100, 58, 10); c.fill();
  c.fillStyle = '#1c4e8c'; c.fillRect(88, 28, 24, 20); c.fillRect(116, 28, 24, 20); c.fillRect(144, 28, 24, 20);
  c.fillStyle = '#f5f4ef';
  for (const x of [100, 156]) { c.beginPath(); c.arc(x, 78, 9, 0, 7); c.fill(); }
  words('BUS STOP', 107, 24)(c);
};

export function roadSigns(setting: Setting, { put, calm, onLane }: Tools) {
  const { ground, line, land: { header } } = setting;
  const sheet = new Sheet();
  const quads = new Map<T.Group, { position: number[]; uv: number[]; normal: number[] }>();
  // A face with its centre at a point, looking along yaw.
  function face(group: T.Group, tile: number[], x: number, y: number, z: number, yaw: number, w: number, h: number) {
    if (!quads.has(group)) quads.set(group, { position: [], uv: [], normal: [] });
    const q = quads.get(group)!, c = Math.cos(yaw), s = Math.sin(yaw), [u0, v0, u1, v1] = tile;
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      const p = (a - 0.5) * w;
      q.position.push(x + p * c, y + (b - 0.5) * h, z - p * s);
      q.uv.push(a ? u1 : u0, b ? v1 : v0);
      q.normal.push(s, 0, c);
    }
  }
  // One sign on its own post. Direction 1 is read on the way to Fulford.
  function stand(s: number, direction: 1 | -1, plates: { key: string; draw: Draw; w: number; h: number; back?: string }[], out = 2.1, top = 2.75) {
    let p = line.pose(s, direction * (half + out));
    if (onLane(p.x, p.z, 0.6)) p = line.pose(s + 14 * direction, direction * (half + out));
    if (onLane(p.x, p.z, 0.6)) return;
    const y = ground(p.x, p.z), yaw = p.heading + (direction > 0 ? Math.PI : 0), dx = Math.sin(yaw), dz = Math.cos(yaw);
    if (y < 1.5) return;
    put(p.x, p.z, (m, group) => {
      const broad = plates[0].w > 1.5;
      for (const side of broad ? [-0.35, 0.35] : [0])
        m.box(p.x + dz * side * plates[0].w, y + (top + 0.05) / 2 - 0.15, p.z - dx * side * plates[0].w, 0.09, top + 0.35, 0.09, broad ? '#77705f' : '#7e8584', yaw);
      let at = top;
      for (const q of plates) {
        face(group, sheet.tile(q.key, q.draw), p.x + dx * 0.075, y + at - q.h / 2, p.z + dz * 0.075, yaw, q.w, q.h);
        if (!q.back) m.box(p.x + dx * 0.055, y + at - q.h / 2, p.z + dz * 0.055, q.w * 0.98, q.h * 0.97, 0.02, '#9aa09f', yaw);
        // The back of a diamond.
        else m.box(p.x + dx * 0.055, y + at - q.h / 2, p.z + dz * 0.055, q.w * 0.68, q.h * 0.68, 0.02, '#9aa09f', yaw, 0, Math.PI / 4);
        at -= q.h + 0.05;
      }
    });
  }

  // Street names on every corner.
  const main = header.roads[0].path, named = new Map<string, Point[]>();
  for (const road of header.roads.slice(1)) {
    if (!road.name || road.kind === 'path') continue;
    for (const end of [road.path[0], road.path.at(-1)!]) {
      if (!main.some((p) => Math.hypot(p[0] - end[0], p[1] - end[1]) < 0.2)) continue;
      const seen = named.get(road.name) ?? [];
      if (seen.some((p) => Math.hypot(p[0] - end[0], p[1] - end[1]) < 60)) continue;
      named.set(road.name, [...seen, end]);
      const far = end === road.path[0] ? road.path[Math.min(2, road.path.length - 1)] : road.path.at(-Math.min(3, road.path.length))!;
      const at = line.nearest(...end), side = Math.sign(line.nearest(...far).right) || 1;
      // Look along the shoulder for a corner that is off both roads.
      const spot = [9, -9, 11, -11, 14, -14, 18].map((d) => line.pose(at.s + d, side * (half + 1.7))).find((p) => !onLane(p.x, p.z, 0.5));
      if (!spot) continue;
      const y = ground(spot.x, spot.z), label = road.name;
      put(spot.x, spot.z, (m, group) => {
        m.box(spot.x, y + 1.2, spot.z, 0.07, 3.02, 0.07, '#8a918f', spot.heading);
        const tile = sheet.tile(label, blade(label));
        const w = 1.25, h = 0.27, lift = y + 2.85;
        for (const [turn, push] of [[0, 0.02], [Math.PI, -0.02]])
          face(group, tile, spot.x + Math.sin(spot.heading) * push, lift, spot.z + Math.cos(spot.heading) * push, spot.heading + turn, w, h);
      });
    }
  }
  // Limits, then where the road leads.
  const start = line.nearest(-160, 940).s, end = line.length;
  for (const [s, d, n] of [[start + 260, 1, 50], [start + 1500, 1, 60], [4300, 1, 60], [7600, 1, 60], [end - 1900, 1, 50],
    [end - 420, -1, 50], [end - 1800, -1, 60], [7000, -1, 60], [3900, -1, 60], [start + 1700, -1, 50]] as [number, 1 | -1, number][])
    stand(s, d, [{ key: 'max' + n, draw: speed(n), w: 0.6, h: 0.75 }]);
  const lead = (key: string, a: string, b: string): { key: string; draw: Draw; w: number; h: number } =>
    ({ key, w: 2.3, h: 1.15, draw: plate(green, '#f3f3ea', 10, words(a, 42, 34), words(b, 87, 34)) });
  const km = (s: number) => Math.max(1, Math.round(s / 1000));
  stand(start + 620, 1, [lead('south', `Burgoyne Bay  ${km(line.nearest(55.7, 7910).s - start - 620)}`, `Fulford Harbour  ${km(end - start + 300)}`)], 2.8, 2.9);
  stand(end - 1300, -1, [lead('north', `Burgoyne Bay  ${km(end - 1300 - line.nearest(55.7, 7910).s)}`, `Ganges  ${km(end - 900)}`)], 2.8, 2.9);
  stand(end - 760, 1, [{ key: 'ferry', w: 2, h: 1, draw: plate('#1c4e8c', '#f3f3ea', 10, words('FERRY TERMINAL', 45, 28), words('1 km', 88, 32)) }], 2.6, 2.7);

  // Warn of each sharp bend, a little before it from either side.
  const turnAt = (s: number, reach = 35) => {
    const d = line.pose(s + reach).heading - line.pose(s - reach).heading;
    return Math.atan2(Math.sin(d), Math.cos(d));
  };
  let quiet = start;
  for (let s = start + 150; s < end - 150; s += 10) {
    const turn = turnAt(s);
    if (Math.abs(turn) < 0.5 || Math.abs(turn) < Math.abs(turnAt(s + 10)) || s < quiet) continue;
    quiet = s + 260;
    const slow = Math.abs(turn) > 0.85 ? 30 : 40;
    const tab = { key: 'slow' + slow, w: 0.5, h: 0.3, draw: plate(yellow, ink, 8, words(slow + ' km/h', 68, 50)) };
    for (const d of [1, -1] as const) {
      const at = s - d * 105;
      if (!calm(at)) continue;
      // Towards Fulford the heading grows on a left-hand bend.
      const left = turn * d > 0;
      stand(at, d, [{ key: left ? 'left' : 'right', draw: bend(left), w: 1.02, h: 1.02, back: 'diamond' }, tab], 2, 2.95);
    }
  }

  // Concrete barriers where the shoulder drops away, and rails over the creek.
  const [from, to] = header.bridge;
  for (const side of [-1, 1]) for (let s = start; s < end - 40; s += 2.55) {
    const p = line.pose(s, side * (half + 0.75)), here = ground(p.x, p.z);
    const bridge = s > from - 4 && s < to + 4;
    const steep = (at: number) => { const a = line.pose(at, side * (half + 0.5)), b = line.pose(at, side * (half + 7)); return ground(a.x, a.z) - ground(b.x, b.z) > 2.7; };
    if (!bridge && !(steep(s) && (steep(s - 6) || steep(s + 6)) && (steep(s - 14) || steep(s + 14)))) continue;
    if (onLane(p.x, p.z, 0.15) || !calm(s)) continue;
    const next = line.pose(s + 2.55, side * (half + 0.75)), rise = Math.atan2(ground(next.x, next.z) - here, 2.55);
    put(p.x, p.z, (m) => {
      const tone = ['#b4b1a8', '#aaa79e', '#bdbab1'][Math.floor(chance(p.x, p.z) * 3)];
      m.box(p.x, here + 0.13, p.z, 0.46, 0.34, 2.5, tone, p.heading, -rise);
      m.box(p.x, here + 0.5, p.z, 0.2, 0.5, 2.5, tone, p.heading, -rise);
    });
  }

  // Letter boxes where a drive meets the road.
  for (const { path, kind } of header.roads.slice(1)) {
    if (kind !== 'service' && kind !== 'drive') continue;
    const at = line.nearest(...path[0]);
    if (at.distance > 3 || chance(...path[0]) > 0.72) continue;
    const side = Math.sign(line.nearest(...path[1]).right) || 1, p = line.pose(at.s + 6.5, side * (half + 1.3));
    if (onLane(p.x, p.z, 0.3) || !calm(at.s)) continue;
    const y = ground(p.x, p.z), v = chance(p.x, p.z), n = 1 + Math.floor(v * 3);
    put(p.x, p.z, (m) => {
      for (let i = 0; i < n; i++) {
        const q = line.pose(at.s + 6.5 + i * 0.5, side * (half + 1.3)), colour = ['#30343a', '#8c2f28', '#d7d3c8', '#3e5b45', '#4a627a'][Math.floor(v * 50 + i) % 5];
        m.box(q.x, y + 0.5, q.z, 0.09, 1.1, 0.09, '#7a6c58', q.heading);
        m.box(q.x, y + 1.17, q.z, 0.5, 0.2, 0.22, colour, q.heading);
        m.box(q.x, y + 1.29, q.z, 0.5, 0.06, 0.16, colour, q.heading);
      }
    });
  }

  // Bus stops, with a cedar shelter at Burgoyne Bay Road.
  const burgoyne = line.nearest(55.7, 7910).s;
  for (const [s, d, roof] of [[burgoyne + 32, 1, true], [burgoyne - 32, -1, false], [line.nearest(1634.7, 3793.6).s + 34, 1, true], [line.nearest(154.9, 1553.9).s - 30, -1, false]] as [number, 1 | -1, boolean][]) {
    stand(s, d, [{ key: 'bus', draw: bus, w: 0.62, h: 0.42 }], 1.6, 2.6);
    const p = [4, 9, 15, 22].map((on) => line.pose(s + on * d, d * (half + 3.6))).find((q) => !onLane(q.x, q.z, 1.7));
    if (!roof || !p) continue;
    const y = ground(p.x, p.z), yaw = p.heading + (d > 0 ? -Math.PI / 2 : Math.PI / 2);
    put(p.x, p.z, (m) => {
      const c = Math.cos(yaw), n = Math.sin(yaw);
      const at = (u: number, v: number): Point => [p.x + u * c + v * n, p.z - u * n + v * c];
      const part = (u: number, h: number, v: number, w: number, t: number, deep: number, colour: string, pitch = 0) => { const [x, z] = at(u, v); m.box(x, y + h, z, w, t, deep, colour, yaw, pitch); };
      part(0, 0.02, 0, 3.2, 0.24, 1.8, '#a8a59b');
      for (const u of [-1.4, 1.4]) for (const v of [-0.7, 0.7]) part(u, 1.2, v, 0.14, 2.4, 0.14, '#7a5738');
      for (let i = 0; i < 7; i++) part(0, 0.5 + i * 0.2, -0.7, 2.8, 0.17, 0.05, ['#8a6440', '#946d47', '#80593a'][i % 3]);
      for (const u of [-1.4, 1.4]) for (let i = 0; i < 4; i++) part(u, 0.5 + i * 0.2, 0, 0.05, 0.17, 1.3, '#8a6440');
      part(0, 0.55, -0.4, 2.5, 0.07, 0.42, '#9b744d');
      part(0, 2.55, 0.1, 3.5, 0.1, 2.3, '#5b6156', 0.14);
    });
  }

  return {
    finish(group: T.Group) {
      const q = quads.get(group);
      if (!q) return;
      quads.delete(group);
      const shape = new T.BufferGeometry();
      shape.setAttribute('position', new T.Float32BufferAttribute(q.position, 3));
      shape.setAttribute('normal', new T.Float32BufferAttribute(q.normal, 3));
      shape.setAttribute('uv', new T.Float32BufferAttribute(q.uv, 2));
      const mesh = new T.Mesh(shape, sheet.material);
      mesh.name = 'Road signs';
      mesh.receiveShadow = true;
      group.add(mesh);
    },
  };
}
