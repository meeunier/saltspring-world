import { finishes } from '../gpu/bindings.ts';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { georgeAt } from './george-path';
import { centre, georgePose, scale } from './george-pose';
type Height = (x: number, z: number) => number;

function contact() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(64, 64, 12, 64, 64, 64);
  gradient.addColorStop(0, '#070604');
  gradient.addColorStop(1, '#07060400');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(canvas),
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  shadow.scale.set(0.55, 1, 0.88);
  shadow.position.y = 0.009;
  return shadow;
}

async function loadGeorge(scene: T.Scene) {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const model = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(new URL('./george.glb', import.meta.url).href);
  const root = new T.Group();
  root.userData.ignorePick = true;
  root.userData.receptionCat = true;
  root.visible = false;
  const shadow = contact();
  root.add(model.scene, shadow);
  model.scene.scale.setScalar(scale);
  const body = model.scene.getObjectByName('George') as T.SkinnedMesh;
  body.receiveShadow = true;
  // Animated bounds change as the tail rises. The approach check below
  // limits rendering to the court without a per-frame scan of the skin.
  body.frustumCulled = false;
  const coat = body.material as T.MeshStandardMaterial;
  finishes.set(coat, { type: 'coat' });
  coat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
      // George has a cool grey-brown coat with dark charcoal stripes.
      float luma = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
      diffuseColor.rgb = mix(vec3(luma),diffuseColor.rgb,.34) * vec3(1.17,1.03,.91);`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
       // Warm diffuse bounce from the cedar wall on the shaded side.
       reflectedLight.indirectDiffuse *= vec3(2.22,1.79,1.56);`,
      );
  };
  const pose = georgePose(model.scene, body, T.AnimationClip.findByName(model.animations, 'sit')!);
  const paws = ['frontToeL', 'frontToeR', 'rearToeL', 'rearToeR'].map((name) => {
    const patch = shadow.clone();
    patch.material = shadow.material.clone();
    patch.scale.set(0.12, 1, 0.15);
    root.add(patch);
    return { toe: body.skeleton.getBoneByName(name)!, patch };
  });
  const point = new T.Vector3();
  scene.add(root);
  return {
    root,
    update(seconds: number, height: Height) {
      const p = georgeAt(seconds);
      const along = (d: number) => height(p.x + Math.sin(p.yaw) * d, p.z + Math.cos(p.yaw) * d);
      const front = along(0.19),
        rear = along(-0.15);
      root.position.set(p.x, (front + rear) / 2, p.z);
      root.rotation.set(-Math.atan2(front - rear, 0.34), p.yaw, 0, 'YXZ');
      model.scene.position.set(0, -0.003 * p.sit, -centre);
      pose(p);
      // Fade the contact patch as the paw lifts off the gravel.
      root.updateMatrixWorld(true);
      for (const { toe, patch } of paws) {
        root.worldToLocal(point.setFromMatrixPosition(toe.matrixWorld));
        patch.position.set(point.x, 0.006, point.z);
        patch.material.opacity = 0.78 * (1 - T.MathUtils.smoothstep(point.y, 0.02, 0.075));
      }
    },
  };
}

export function receptionCat(scene: T.Scene, height: Height, invalidate: () => void) {
  let george: Awaited<ReturnType<typeof loadGeorge>> | undefined;
  let loading = false,
    retryAt = 0;
  return (eye: T.Vector3, seconds: number) => {
    const distance = Math.hypot(eye.x - 7, eye.y - 13, eye.z + 240);
    if (!george && !loading && distance < 48 && performance.now() >= retryAt) {
      loading = true;
      void loadGeorge(scene)
        .then((result) => {
          george = result;
          invalidate();
        })
        .catch((error) => {
          loading = false;
          retryAt = performance.now() + 30000;
          console.warn('George unavailable', error);
        });
    }
    if (!george) return;
    george.root.visible = distance < 38;
    if (george.root.visible) george.update(seconds, height);
  };
}
