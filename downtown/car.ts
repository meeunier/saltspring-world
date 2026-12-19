import { finishes } from '../gpu/bindings.ts';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Model } from '../model';

// The little silhouettes are also the collision shapes. Use the same local
// +X nose and tyre datum as the detailed models in parked.glb.
function silhouette(
  name: string,
  length: number,
  height: number,
  width: number,
  cab: number,
  offset: number,
) {
  const base = height * 0.54;
  const shape = mergeGeometries([
    new T.BoxGeometry(length, base - 0.16, width).translate(0, base / 2 + 0.16, 0),
    new T.BoxGeometry(cab, height - base, width * 0.92).translate(offset, (base + height) / 2, 0),
  ]);
  shape.name = name;
  shape.userData.vehicle = true;
  return shape;
}
const pickup = silhouette('pickup', 5.17, 1.83, 2.04, 2.48, 0.15),
  square = silhouette('square', 5.01, 1.83, 2.04, 1.96, 0.36),
  trail = silhouette('trail', 4.85, 1.94, 2.02, 3.56, -0.38),
  kei = silhouette('kei', 3.39, 1.8, 1.73, 1.34, 1),
  saloon = silhouette('saloon', 4.81, 1.45, 1.99, 2.8, -0.1),
  wagon = silhouette('wagon', 4.74, 1.42, 1.87, 2.8, -0.21),
  compact = silhouette('compact', 4.38, 1.38, 1.78, 2.6, -0.23);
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
  placement: { high?: boolean; noseIn?: boolean } = {},
) {
  const seed = Math.abs(Math.sin(241 * x + 51 * z) * 8192);
  const { high, noseIn } = placement;
  const vehicle = high ? (seed % 2 < 1 ? trail : pickup) : mix[Math.floor(seed) % mix.length];
  const reverse = !noseIn && !high && seed % 1 < 0.29;
  m.add(vehicle, x, y, z, 1, 1, 1, colour, reverse ? angle + Math.PI : angle);
}

async function loadFleet(vehicleFile: string) {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(vehicleFile);
  scene.updateMatrixWorld();
  const fleet = new Map<string, T.Mesh>();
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
    mesh.material = finish;
    fleet.set(mesh.name, mesh);
  });
  return fleet;
}

// Split only the parked cars in view range between two instanced draws.
// The harbour can render immediately without fetching or decoding any cars.
export function parking(scene: T.Scene, invalidate: () => void) {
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
          const visible = spot.centre.distanceToSquared(eye) < (spot.detailed ? 86 : 76) ** 2;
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
    invalidate();
  }
  const vehicleFile = import.meta.glob<string>('./parked.glb', { query: '?url', import: 'default', eager: true })['./parked.glb'];
  return (position: T.Vector3) => {
    eye.copy(position);
    if (vehicleFile && !requested && eye.y < 130) {
      requested = true;
      loadFleet(vehicleFile)
        .then(install)
        .catch((error) => console.warn('Using distant cars', error));
    }
    for (const update of updates) update();
  };
}
