import { supportsHalfFloatRenderTarget } from './water/spectrum.ts';
import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

// Render only the floating station. The sea's own reflection pass must never
// start another mirror pass, and neither mirror should sample its own target.
const dockLayer = 7;
export function dampBoards(group: T.Object3D, deck: T.Mesh, grain: T.Texture) {
  const plane = deck.geometry
    .clone()
    .translate(0, -0.705, 0)
    .rotateX(Math.PI / 2);
  const mirror = new Reflector(plane, {
    textureWidth: 512,
    textureHeight: 320,
    multisample: 0,
    shader: {
      name: 'Damp timber',
      uniforms: {
        tDiffuse: { value: null },
        color: { value: null },
        textureMatrix: { value: null },
        wood: { value: null },
        strength: { value: 0 },
      },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 reflection;
        varying vec2 board;
        varying vec3 eye;
        void main(){
          reflection=textureMatrix*vec4(position,1.);
          board=uv;
          eye=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        uniform sampler2D tDiffuse, wood;
        uniform float strength;
        varying vec4 reflection;
        varying vec2 board;
        varying vec3 eye;
        void main(){
          vec2 coord=reflection.xy/reflection.w;
          float fibre=texture2D(wood,board).g;
          float wet=texture2D(wood,board*.29+vec2(.31,.4)).g;
          float moisture=sin(board.x*11.+sin(board.y*23.))+sin(board.y*39.+board.x*5.);
          float film=smoothstep(.21,.46,wet+.047*moisture)*smoothstep(.08,.28,fibre);
          float ripple=(fibre-.33)*.078;
          coord+=vec2(.17,1.)*ripple;
          vec2 blur=vec2(.001,.004+.006*(1.-film));
          vec3 light=texture2D(tDiffuse,coord).rgb*.4;
          light+=.2*(texture2D(tDiffuse,coord+blur).rgb+texture2D(tDiffuse,coord-blur).rgb);
          light+=.1*(texture2D(tDiffuse,coord+2.*blur).rgb+texture2D(tDiffuse,coord-2.*blur).rgb);
          float grazing=pow(1.-abs(normalize(eye).y),3.);
          gl_FragColor=vec4(light,strength*(.12+.88*film)*(.38+.62*grazing));
          #include <colorspace_fragment>
        }`,
    },
  });
  mirror.position.y = 0.706;
  mirror.rotation.x = -Math.PI / 2;
  const material = mirror.material as T.ShaderMaterial;
  mirror.userData.ignorePick = true;
  material.polygonOffset = true;
  material.polygonOffsetUnits = -2;
  material.transparent = true;
  material.depthWrite = false;
  material.uniforms.wood.value = grain;
  mirror.renderOrder = -1;
  const reflect = mirror.onBeforeRender;
  const pose = new T.Matrix4(),
    projection = new T.Matrix4();
  let height = NaN,
    sunlight = NaN;
  let sun: T.DirectionalLight | undefined;
  mirror.onBeforeRender = function (...args) {
    const [renderer, scene, camera] = args;
    const strength = material.uniforms.strength;
    strength.value = 0;
    if (!('isWebGLRenderer' in renderer) || !renderer.isWebGLRenderer) return;
    // Skip other mirrors, but not the film that the main view is drawn on.
    const target = renderer.getRenderTarget();
    if (target && !target.texture.userData.mainView) return;
    const distance = camera.position.distanceTo(new T.Vector3().setFromMatrixPosition(mirror.matrixWorld));
    if (distance > 30) return;
    if (!sun) {
      if (!supportsHalfFloatRenderTarget(renderer)) mirror.getRenderTarget().texture.type = T.UnsignedByteType;
      group.parent!.parent!.traverse((obj) => obj.layers.enable(dockLayer));
      mirror.layers.disable(dockLayer);
      scene.traverse((obj) => {
        if (obj instanceof T.Light) obj.layers.enable(dockLayer);
        if (obj instanceof T.DirectionalLight) sun = obj;
      });
    }
    const level = mirror.matrixWorld.elements[13],
      intensity = sun?.intensity ?? 1;
    if (camera.position.y <= level) return;
    strength.value = (1 - T.MathUtils.smoothstep(distance, 18, 30)) * (0.87 - 0.09 * intensity);
    if (
      !mirror.forceUpdate &&
      height === level &&
      sunlight === intensity &&
      pose.equals(camera.matrixWorld) &&
      projection.equals(camera.projectionMatrix)
    )
      return;
    pose.copy(camera.matrixWorld);
    projection.copy(camera.projectionMatrix);
    height = level;
    sunlight = intensity;
    mirror.getReflectionCamera(camera).layers.set(dockLayer);
    reflect.apply(mirror, args);
  };
  group.add(mirror);
  return mirror;
}
