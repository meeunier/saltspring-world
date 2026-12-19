import * as T from 'three';
import { waterHeight } from './otter-route.ts';

// Local spray at entry. All coordinates are relative to the tidal waterline.
export function spray(parent: T.Group) {
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(1, 5, 4),
    new T.MeshStandardMaterial({
      roughness: 0.14,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
      color: 0xe1f6ff,
    }),
    360,
  );
  drops.frustumCulled = false;
  drops.visible = false;
  drops.userData.ignorePick = true;
  parent.add(drops);
  const pose = new T.Object3D();
  return (age: number, x: number, z: number, seconds: number, phase: number, sample = waterHeight) => {
    drops.visible = age >= 0 && age < 0.88;
    if (!drops.visible) return;
    drops.material.color.set(0xe1f6ff).multiplyScalar(1 - 0.44 * phase);
    const surface = sample(x, z, seconds);
    let count = 0;
    for (let i = 0; i < drops.instanceMatrix.count; i++) {
      const a = i * 2.39996,
        t = age - (i % 9) * 0.017;
      const speed = 0.4 + 1.38 * ((i * 0.357) % 1);
      const vy = 1.1 + 2.05 * ((i * 0.721) % 1);
      const h = t * (vy - 4.905 * t);
      if (t < 0 || h < 0) continue;
      const r = 0.065 + speed * t;
      pose.position.set(x + Math.sin(a) * r, surface + h, z + Math.cos(a) * r);
      const size = 0.0018 + 0.0085 * (1 - t) * ((i * 0.433) % 1);
      pose.scale.set(size, size * (1 + Math.abs(vy - 9.81 * t) * 0.84), size);
      pose.updateMatrix();
      drops.setMatrixAt(count++, pose.matrix);
    }
    drops.count = count;
    drops.instanceMatrix.needsUpdate = true;
  };
}
