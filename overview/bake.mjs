// Run the same seeded layout as the detailed scene, including the hand-built
// waterfront. Only the aerial meshes below are shipped in the first request.
import * as T from 'three';
import { bulbs } from '../model';
import { pane } from '../downtown/mouats-glass';
import { fleet } from '@boat-catalog/map-fleet';
import { buildLandscape } from '../land';
import { buildDocks, featuredBoats } from '../marina';
import { marinaOutline } from '../marina/outline';
import { decodeGrid } from '../terrain/grid';
import { estateRoads } from '../hastings/drive';
import { drives, segments } from '../roads/network';
import { trawlerPose } from '../boats/grace-point';
import { ketch } from '../boats/ketch';
import { pilothouse } from '../boats/pilothouse';
import { sloop } from '../boats/sloop';
import { cruiser } from '../boats/cruiser';

function rgb(color) {
  const hex = color.getHex();
  return ((hex >> 9) & 0x7c00) | ((hex >> 6) & 0x3e0) | ((hex >> 3) & 31);
}

// Store the shared axis once. Keep the last row and column at the edge.
function sample({ axis, heights, n }, compact) {
  const steps = [];
  for (let i = 0; i < n - 1; i += compact ? (Math.abs(axis[i]) < 760 ? 6 : 12) : 4) steps.push(i);
  steps.push(n - 1);
  const grid = [steps.length, ...steps.map((i) => axis[i])];
  for (const j of steps) for (const i of steps) grid.push(Math.max(-100, heights[j * n + i]));
  return grid;
}

export async function bake(raw, town, compact) {
  const docks = new T.Group(),
    scene = new T.Scene();
  const harbour = buildDocks(docks, false, marinaOutline);
  // Boxes stand for the buildings beyond this many metres. They also cast baked shade.
  const land = await buildLandscape(scene, decodeGrid(raw), town, compact ? 100 : 200);
  await harbour.aircraft;
  harbour.tide(0, 0, 0);
  scene.add(docks);
  scene.updateMatrixWorld();
  const paint = land.surface.map.image;
  const ctx = paint.getContext('2d');
  ctx.setTransform(
    paint.width / 1700,
    0,
    0,
    paint.height / 1700,
    (680 * paint.width) / 1700,
    (830 * paint.height) / 1700,
  );
  ctx.lineCap = 'round';
  for (const [x, z, u, v, a, b, kind] of segments([...estateRoads(town.roads), ...drives])) {
    if (kind <= 0) continue;
    ctx.beginPath();
    ctx.moveTo(x, z);
    ctx.lineTo(u, v);
    ctx.lineWidth = a + b;
    ctx.strokeStyle = '#655f59';
    ctx.stroke();
  }

  const lamps = [],
    faces = [],
    boxes = [],
    floating = [],
    trees = [];
  const position = new T.Vector3(),
    rotation = new T.Quaternion(),
    scale = new T.Vector3();
  const matrix = new T.Matrix4(),
    angles = new T.Euler(0, 0, 0, 'YXZ'),
    color = new T.Color();
  // Eighth-metre positions, sixteenth-metre dimensions, yaw in milliradians.
  function box(target, x, y, z, w, h, d, yaw, tint) {
    target.push(
      Math.round(x * 8),
      Math.round(y * 8),
      Math.round(z * 8),
      tint,
      Math.round(w * 16),
      Math.round(h * 16),
      Math.round(d * 16),
      Math.round(yaw * 1000),
    );
  }
  function visit(mesh, afloat = false) {
    if (mesh === harbour.floats) afloat = true;
    if (mesh.isLOD) return visit(mesh.levels[0].object, afloat);
    for (const child of mesh.children) visit(child, afloat);
    if (!mesh.isMesh || mesh.material === land.surface) return;
    const geometry = mesh.geometry;
    if (!mesh.isInstancedMesh) {
      if (!geometry.attributes.color || geometry.index) return;
      if (afloat) return;
      for (let i = 0; i < geometry.attributes.position.count; i++) {
        position.fromBufferAttribute(geometry.attributes.position, i).applyMatrix4(mesh.matrixWorld);
        color.fromBufferAttribute(geometry.attributes.color, i);
        faces.push(
          Math.round(position.x * 8),
          Math.round(position.y * 8),
          Math.round(position.z * 8),
          rgb(color),
        );
      }
      return;
    }
    const light = mesh.material === bulbs || geometry === pane;
    if (!light && !mesh.userData.tree && geometry.type !== 'BoxGeometry') return;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      matrix.premultiply(mesh.matrixWorld).decompose(position, rotation, scale);
      const { x, y, z } = position;
      if (light) {
        if (!afloat) lamps.push([x, y, z, geometry === pane ? 0.64 : Math.min(0.84, 0.27 + scale.y * 0.26)]);
        if (geometry === pane) continue;
      }
      mesh.getColorAt(i, color);
      if (mesh.userData.tree) {
        const distance = Math.hypot(x, z - 330);
        const step = compact
          ? distance < 490
            ? 3
            : distance < 1100
              ? 17
              : 96
          : distance < 490
            ? 1
            : distance < 1100
              ? 5
              : 18;
        if (i % step || distance > 3000) continue;
        const height = Math.min(55, Math.round(scale.y * Math.pow(step, 0.31)));
        trees.push(
          Math.round(x),
          Math.round(y - scale.y * 0.5),
          Math.round(z),
          height * 128 + (color.r > color.g ? 64 : 0) + Math.min(63, Math.round(color.g * 100)),
        );
        continue;
      }
      const { x: w, y: h, z: d } = scale;
      if (Math.max(w, d) < 2 || w * d < 2.2 || (h < 0.16 && w * d < 10)) continue;
      box(afloat ? floating : boxes, x, y, z, w, h, d, angles.setFromQuaternion(rotation).y, rgb(color));
    }
  }
  visit(scene);
  // Low-detail hulls share the berth centres and headings of the GLBs.
  // Negative widths distinguish the tapered hull from a rectangular deck.
  function hull(x, z, yaw, length, beam, sail) {
    box(floating, x, 0.6, z, -beam, 1.2, length, yaw, rgb(color.set('#efece2')));
    box(floating, x, 1.55, z, beam * 0.7, 1, length * 0.49, yaw, rgb(color.set('#b9c5c8')));
    if (sail) box(floating, x, length * 0.62, z, 0.22, length * 1.24, 0.22, yaw, rgb(color.set('#efecdf')));
  }
  for (const { x, z, yaw, key } of harbour.placements) {
    const { length, beam, sail } = fleet[key];
    hull(x, z, yaw, length, beam, sail);
  }
  hull(...trawlerPose.position, trawlerPose.yaw, 16.61, 5.05, false);
  for (const boat of featuredBoats) {
    const model = new T.Group();
    boat.place(model);
    const { x, z } = boat.berth;
    const yaw = model.rotation.y + (boat.fullFrame === 'stern+X' ? Math.PI / 2 : 0);
    // Approximate the rig and pilothouse from the existing study meshes.
    // Offsets run forward from midships, heights above the waterline.
    function part(forward, bottom, top, width, depth, tint) {
      box(floating, x + forward * Math.sin(yaw), (bottom + top) / 2,
        z + forward * Math.cos(yaw), width, top - bottom, depth, yaw, rgb(color.set(tint)));
    }
    if (boat === ketch) {
      part(0, 0, 1.9, -6.5, boat.length, '#725650');
      part(-1, 1.9, 2.1, 4.9, 23, '#b4a28a');
      part(-3, 2.1, 3.5, 4.2, 6, '#656970');
      part(-3, 3.5, 3.8, 4.4, 6, '#dbd5c7');
      part(4.6, 2, 35.58, 0.32, 0.32, '#dedacc');
      part(-7.6, 2, 25.58, 0.28, 0.28, '#dedacc');
    } else if (boat === pilothouse) {
      part(0, 0, 2.2, -5.4864, boat.length, '#dbd8d0');
      part(-1.3, 2.2, 3.7, 4.7, 10.5, '#455461');
      part(-1.3, 3.7, 4.2, 5, 11, '#f4f2ea');
      part(-0.8, 4.2, 5.6, 4, 5, '#485966');
      part(-0.8, 5.6, 6, 4.3, 5.5, '#f4f2ea');
      part(-3.5, 6, 8.95, 0.35, 0.35, '#eeeae2');
      part(-3.5, 7.7, 8, 3, 0.48, '#eeeae2');
    } else {
      hull(x, z, yaw, boat.length, boat.length * 0.23, boat === sloop || boat === cruiser);
    }
  }
  return {
    lighting: { lamps, boxes, trees, ground: land.meshHeight },
    parts: [sample(land, compact), faces, boxes, floating, trees],
    paint: paint.toBuffer('image/png'),
  };
}
