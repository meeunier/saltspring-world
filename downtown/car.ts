import { finishes } from '../gpu/bindings.ts';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import dimensions from './vehicles.json' with { type: 'json' };
import type { Model } from '../model';

// The little silhouettes are also the collision shapes. Use the same local
// +X nose and tyre datum as the detailed models in parked.glb.
type Vehicle = keyof typeof dimensions;
export type VehiclePlacement = [model: Vehicle, x: number, y: number, z: number, yaw: number, colour: string];
function silhouette(name: Vehicle) {
  const [length, height, width, cab, offset] = dimensions[name];
  const base = height * 0.54;
  const shape = mergeGeometries([
    new T.BoxGeometry(length, base - 0.16, width).translate(0, base / 2 + 0.16, 0),
    new T.BoxGeometry(cab, height - base, width * 0.92).translate(offset, (base + height) / 2, 0),
  ]);
  shape.name = name;
  shape.userData.vehicle = true;
  return shape;
}
const shapes = {
  pickup: silhouette('pickup'),
  square: silhouette('square'),
  trail: silhouette('trail'),
  kei: silhouette('kei'),
  saloon: silhouette('saloon'),
  wagon: silhouette('wagon'),
  compact: silhouette('compact'),
};
const { pickup, square, trail, kei, saloon, wagon, compact } = shapes;
const mix = [
  pickup,
  square,
  trail,
  kei,
  pickup,
  wagon,
  trail,
  compact,
  square,
  saloon,
  pickup,
  trail,
  saloon,
];
export function car(
  m: Model,
  x: number,
  y: number,
  z: number,
  colour: string,
  angle: number,
  placement: { high?: boolean; noseIn?: boolean; model?: Vehicle } = {},
) {
  const seed = Math.abs(Math.sin(241 * x + 51 * z) * 8192);
  const { high, noseIn } = placement;
  const vehicle = placement.model
    ? shapes[placement.model]
    : high
      ? seed % 2 < 1 ? trail : pickup
      : mix[Math.floor(seed) % mix.length];
  const reverse = !noseIn && !high && seed % 1 < 0.29;
  m.add(vehicle, x, y, z, 1, 1, 1, colour, reverse ? angle + Math.PI : angle);
}

export function carFinish(map: T.Texture | null = null) {
  const finish = new T.MeshPhongMaterial({
    map,
    vertexColors: !map,
    specular: 0x414951,
    shininess: 46,
    side: T.DoubleSide,
  });
  finishes.set(finish, { type: 'car' });
  finish.onBeforeCompile = (shader) => {
    // Magenta marks repaintable panels only. Keep the original trim,
    // windows, tyres and lights independent of the parking space colour.
    shader.vertexShader = shader.vertexShader.replace(
      '#include <color_vertex>',
      map
        ? 'vColor = vec4(instanceColor,1.);'
        : 'vColor = vec4(color.r>.99 && color.b>.99 && color.g<.01 ? instanceColor : pow(color.rgb,vec3(2.2)),1.);',
    );
    if (map)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      float paint=smoothstep(.018,.058,diffuseColor.g)*(1.-smoothstep(.26,.44,diffuseColor.g));
      diffuseColor.rgb=mix(diffuseColor.rgb, vColor.rgb*clamp(diffuseColor.g*6.5,.24,1.25),paint);
    `,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      outgoingLight+=vec3(.16,.21,.25)*rim*max(0.,normal.y+.4);
      #include <opaque_fragment>
    `,
    );
  };
  return finish;
}

// The villages load independently, but use the same decoded geometry and materials.
let sharedFleet: Promise<Map<string, T.Mesh>> | undefined;
async function loadFleet(vehicleFile?: string) {
  const fleet = new Map<string, T.Mesh>();
  if (!vehicleFile) {
    // The licensed models are supplied outside Git. Sculpt the public ones here.
    const { body } = await import('./bodies');
    const finish = carFinish();
    // The closed bodies cast from their far side, so the paint never shades itself.
    finish.shadowSide = T.BackSide;
    for (const name of Object.keys(dimensions) as Vehicle[]) {
      const mesh = new T.Mesh(body(name), finish);
      mesh.name = name;
      fleet.set(name, mesh);
    }
    return fleet;
  }
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(vehicleFile);
  scene.updateMatrixWorld();
  scene.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh)) return;
    const geo = mesh.geometry;
    // Unpack normalized coordinates before applying the glTF node's metre scale.
    const pos = geo.getAttribute('position');
    const metres = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
    for (let i = 0; i < pos.count; i++) metres.setXYZ(i, pos.getX(i), pos.getY(i), pos.getZ(i));
    geo.setAttribute('position', metres);
    geo.applyMatrix4(mesh.matrixWorld);
    geo.computeVertexNormals();
    const map = mesh.material.map ?? null;
    mesh.material = carFinish(map);
    fleet.set(mesh.name, mesh);
  });
  return fleet;
}

// Split only the parked cars in view range between two instanced draws.
// The harbour can render immediately without fetching or decoding any cars.
export function parking(
  scene: T.Object3D,
  invalidate: () => void,
  detailRadius = 76,
  vehicleFile = import.meta.glob<string>('./parked.glb', { query: '?url', import: 'default', eager: true })['./parked.glb'],
) {
  const lots: T.InstancedMesh[] = [];
  scene.traverse((obj) => {
    if (obj instanceof T.InstancedMesh && obj.geometry.userData.vehicle) lots.push(obj);
  });
  const eye = new T.Vector3();
  const updates: (() => void)[] = [];
  let requested = false;
  function install(fleet: Map<string, T.Mesh>) {
    for (const far of lots) {
      const source = fleet.get(far.geometry.name);
      if (!source) continue;
      const near = new T.InstancedMesh(source.geometry, source.material, far.count);
      // A boat download can defer the first update after install. Keep
      // this draw hidden until its instance matrices and colours exist.
      near.visible = false;
      near.name = source.name;
      near.castShadow = near.receiveShadow = true;
      far.parent!.add(near);
      far.updateWorldMatrix(true, false);
      const spots = Array.from({ length: far.count }, (_, i) => {
        const matrix = new T.Matrix4(),
          color = new T.Color();
        far.getMatrixAt(i, matrix);
        far.getColorAt(i, color);
        const centre = new T.Vector3().setFromMatrixPosition(matrix).applyMatrix4(far.matrixWorld);
        return { matrix, color, centre, detailed: false };
      });
      let first = true;
      updates.push(() => {
        let changed = first;
        for (const spot of spots) {
          const visible = spot.centre.distanceToSquared(eye) < (detailRadius + (spot.detailed ? 10 : 0)) ** 2;
          if (spot.detailed !== visible) changed = true;
          spot.detailed = visible;
        }
        if (!changed) return;
        first = false;
        near.count = far.count = 0;
        for (const { matrix, color, detailed } of spots) {
          const draw = detailed ? near : far;
          draw.setMatrixAt(draw.count, matrix);
          draw.setColorAt(draw.count++, color);
        }
        for (const draw of [far, near]) {
          draw.visible = draw.count > 0;
          if (!draw.visible) continue;
          draw.computeBoundingSphere();
          draw.instanceMatrix.needsUpdate = draw.instanceColor!.needsUpdate = true;
        }
      });
    }
    // The eye may have stopped moving while the asset was in transit.
    for (const update of updates) update();
    invalidate();
  }
  const refresh = (position: T.Vector3) => {
    eye.copy(position);
    if (!requested && lots.length && eye.y < Math.max(130, detailRadius)) {
      requested = true;
      sharedFleet ??= loadFleet(vehicleFile).catch((error) => {
        sharedFleet = undefined;
        throw error;
      });
      sharedFleet.then(install).catch((error) => console.warn('Using distant cars', error));
    }
    for (const update of updates) update();
  };
  return Object.assign(refresh, { local: !vehicleFile });
}
