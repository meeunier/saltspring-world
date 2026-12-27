import { reflectionUrl } from '../study/reflection.ts';
import * as T from 'three';

// An instanced layer in front of the recesses but behind the sash bars.
// Reflect the same illustrated horizon as the Hastings windows. At night
// let the shop displays and the existing lamps show through.
export const pane = new T.PlaneGeometry();
pane.userData.ignoreObstacle = true;

export function shopGlass(scene: T.Scene, refresh: () => void) {
  const batches: { mesh: T.InstancedMesh; bounds: T.Box3 }[] = [];
  scene.traverse((o) => {
    if (o instanceof T.InstancedMesh && o.geometry === pane)
      batches.push({ mesh: o, bounds: new T.Box3().setFromObject(o) });
  });
  if (!batches.length) return () => {};
  const horizon = { value: null as T.Texture | null },
    hour = { value: 0 };
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { horizon, hour },
    vertexShader: `
      varying vec3 eye, face;
      void main(){
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.);
        face = normalize(mat3(modelMatrix) * instanceMatrix[2].xyz);
        eye = cameraPosition - world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform sampler2D horizon;
      uniform float hour;
      varying vec3 eye, face;
      void main(){
        vec3 v = normalize(eye);
        vec3 ray = reflect(-v, face);
        vec2 env = vec2(atan(ray.z, ray.x) * .159155 + .46, asin(clamp(ray.y,-1.,1.)) * .225 + .565);
        vec3 colour = pow(texture2D(horizon, env).rgb, vec3(2.2));
        colour *= mix(vec3(.77,.92,1.04), vec3(1.12,.61,.36), min(hour, 1.));
        float edge = pow(1. - clamp(dot(v,face),0.,1.), 3.);
        gl_FragColor = vec4(colour, (.32 + .38*edge) * (1. - .92*smoothstep(.7,2.,hour)));
        #include <colorspace_fragment>
      }`,
  });
  for (const { mesh } of batches) {
    mesh.material = material;
    mesh.userData.ignorePick = true;
    mesh.castShadow = mesh.visible = false;
  }
  let requested = false;
  return (eye: T.Vector3, phase: number, warm?: T.WebGLRenderer) => {
    hour.value = phase;
    let needed = false;
    for (const { mesh, bounds } of batches) {
      const near = bounds.distanceToPoint(eye) < 90;
      mesh.visible = near && !!horizon.value && mesh.count > 0;
      needed ||= near;
    }
    if ((!needed && !warm) || requested) return;
    requested = true;
    new T.TextureLoader().load(reflectionUrl(), (t) => {
      t.wrapS = T.RepeatWrapping;
      warm?.initTexture(t);
      horizon.value = t;
      refresh();
    });
  };
}
