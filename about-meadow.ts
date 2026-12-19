import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export async function createSheep(link: HTMLAnchorElement) {
  const { scene: sheep, animations } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(new URL('./meadow-sheep.glb', import.meta.url).href);

  // Match the pose, lighting and framing of the static meadow illustration.
  const mixer = new T.AnimationMixer(sheep);
  mixer.clipAction(T.AnimationClip.findByName(animations, 'idle')!).play();
  mixer.setTime(0.7);
  const scene = new T.Scene();
  const sun = new T.DirectionalLight(0xfff4d9, 2.25);
  sun.position.set(-4, 8, 4);
  scene.add(sheep, sun, new T.HemisphereLight(0xfffaff, 0x948268, 1.75));
  const camera = new T.OrthographicCamera(-0.57, 0.57, 0.57, -0.57, 0.01, 10);
  const centre = new T.Vector3(0, 0.46, 0.18);
  camera.position.copy(centre).addScaledVector(new T.Vector3(-0.38, 0.115, 1), 4);
  camera.lookAt(centre);

  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(360, 360, false);
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.addEventListener('webglcontextlost', () => canvas.remove());

  // Each joint takes a little more of the glance. Always start from the same resting pose.
  const neck = ['neck', 'neck1', 'head'].map(name => {
    const bone = sheep.getObjectByName(name)!;
    return { bone, rest: bone.getWorldQuaternion(new T.Quaternion()) };
  });
  const rotation = new T.Quaternion();
  const parent = new T.Quaternion();
  const angles = new T.Euler(0, 0, 0, 'YXZ');
  return (yaw: number, pitch: number) => {
    for (const [i, { bone, rest }] of neck.entries()) {
      angles.set((pitch - 0.23) * [0.14, 0.5, 1][i], (yaw - 0.76) * [0.25, 0.57, 1][i], 0);
      bone.parent!.getWorldQuaternion(parent);
      bone.quaternion.copy(parent.invert()).multiply(rotation.setFromEuler(angles)).multiply(rest);
    }
    renderer.render(scene, camera);
    if (!canvas.isConnected && !renderer.getContext().isContextLost()) link.append(canvas);
  };
}
