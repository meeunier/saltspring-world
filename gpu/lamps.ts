import * as T from 'three/webgpu';
import { instancedBufferAttribute, uniform, uv } from 'three/tsl';
import { finishes } from './bindings';

// WebGPU points are a single pixel. Draw the same radial falloff on
// camera-facing quads at the lamp positions, in one instanced draw.
export function dockLights(scene: T.Scene) {
  const lights = scene.children.find(
    (o) => o instanceof T.Points && finishes.get(o.material)?.type === 'halo',
  ) as T.Points<T.BufferGeometry, T.PointsMaterial>;
  const mat = new T.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  mat.color = lights.material.color;
  const glow = uv().sub(0.5).length().mul(2).oneMinus().max(0);
  const opacity = uniform(0);
  mat.opacityNode = glow.pow(3).add(glow.pow(18).mul(1.5)).mul(opacity);
  const sprites = new T.Sprite(mat);
  sprites.frustumCulled = false;
  sprites.scale.setScalar(lights.material.size * 0.5);
  sprites.userData.ignorePick = true;
  let positions: T.BufferAttribute | T.InterleavedBufferAttribute | undefined;
  let visible = true;
  return {
    show() {
      visible = lights.visible;
      lights.visible = false;
      const points = lights.geometry.getAttribute('position');
      if (!visible || !points?.count || !lights.material.opacity) return;
      if (positions !== points) {
        positions = points;
        mat.positionNode = instancedBufferAttribute(new T.InstancedBufferAttribute(points.array, 3), 'vec3');
        sprites.count = points.count;
        mat.needsUpdate = true;
      }
      opacity.value = lights.material.opacity;
      sprites.position.copy(lights.position);
      scene.add(sprites);
    },
    hide() {
      scene.remove(sprites);
      lights.visible = visible;
    },
    dispose() {
      mat.dispose();
    },
  };
}
