import * as T from 'three';
import { finishes } from './gpu/bindings.ts';
import { breeze } from './planting.ts';

// The turn that carries a flag's fly downwind, the way the grass leans.
export const downwind = Math.atan2(-0.05, 0.09);

// Cloth one unit long, hanging from the top of its hoist at the origin. In a
// light breeze the fly sags, lifts with each gust and ripples away from the pole.
const shape = new T.PlaneGeometry(1, 0.5, 30, 8).translate(0.5, -0.25, 0);
// The boundaries hold wherever the cloth swings. Nobody bumps into it.
shape.boundingSphere = new T.Sphere(new T.Vector3(0.5, -0.45, 0), 0.85);
shape.userData.ignoreObstacle = true;

// Shared by both renderers: the point, or a normal that still needs its length.
const body = (vec3: string, normal: boolean) => `
  float gust=.5+.3*sin(t*.41+seed)+.2*sin(t*.93+seed*2.1);
  float sag=mix(.58,.17,gust);
  float swell=.05+.035*gust;
  float near=u*7.5+v*1.4-t*3.4+seed;
  float fine=u*13.-v*2.-t*5.1+seed*1.7;
  float fold=sin(near)+.3*sin(fine);
  float swing=.17*sin(t*.53+seed);
  ${normal
    ? `float along=swell*fold+swell*u*(7.5*cos(near)+3.9*cos(fine))+2.*u*swing;
  float down=swell*u*(1.4*cos(near)-.6*cos(fine));
  float drop=sag*u;
  float draw=1.-.3*v*sag;
  return ${vec3}(4.*drop*down-along,.6*drop*along+2.*(draw-1.8*drop*drop)*down,draw-.6*drop*drop);`
    // The cloth keeps its length, so the fly draws in as it sags.
    : `return ${vec3}(u-.6*sag*sag*u*u*u-.3*v*sag*u,-.5*v-sag*u*u,swell*u*fold+u*u*swing);`}`;
const args = '(float u,float v,float t,float seed)';
const wgsl = (name: string, normal: boolean) =>
  `fn ${name}(u:f32,v:f32,t:f32,seed:f32)->vec3f{${body('vec3f', normal).replaceAll('float ', 'let ')}}`;
export const flagShaders = { point: wgsl('flagPoint', false), normal: wgsl('flagNormal', true) };

function flutter(material: T.Material, key: string, shaded: boolean) {
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = breeze;
    const at = '(position.x,-2.*position.y,breeze,dot(instanceMatrix[3].xyz,vec3(.71,.37,.53)))';
    shader.vertexShader = `uniform float breeze;\nvec3 flagPoint${args}{${body('vec3', false)}}\n` + shader.vertexShader
      .replace('#include <begin_vertex>', `vec3 transformed=flagPoint${at};`);
    if (!shaded) return;
    shader.vertexShader = `varying float flagFold;\nvec3 flagNormal${args}{${body('vec3', true)}}\n` + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        objectNormal=flagNormal${at};
        flagFold=-objectNormal.x;
        objectNormal=normalize(objectNormal);`);
    // Folds still show when the whole cloth is in shade.
    shader.fragmentShader = 'varying float flagFold;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=1.+.3*clamp(flagFold,-.8,.5);');
  };
}

// The National Flag of Canada, on its official 9600 by 4800 grid.
const field = 'M2400 0h4800v4800H2400zM4890 4430l-45-863a95 95 0 0 1 111-98l859 151-116-320a65 65 0 0 1 20-73l941-762-212-99a65 65 0 0 1-34-79l186-572-542 115a65 65 0 0 1-73-38l-105-247-423 454a65 65 0 0 1-111-57l204-1052-327 189a65 65 0 0 1-91-27l-332-652-332 652a65 65 0 0 1-91 27l-327-189 204 1052a65 65 0 0 1-111 57l-423-454-105 247a65 65 0 0 1-73 38l-542-115 186 572a65 65 0 0 1-34 79l-212 99 941 762a65 65 0 0 1 20 73l-116 320 859-151a95 95 0 0 1 111 98l-45 863z';
let cloth: { material: T.Material; depth: T.Material } | undefined;
function materials() {
  if (cloth) return cloth;
  const sheet = document.createElement('canvas');
  sheet.width = 512;
  sheet.height = 256;
  const c = sheet.getContext('2d')!;
  c.fillStyle = '#c8202c';
  c.fillRect(0, 0, 512, 256);
  c.scale(512 / 9600, 256 / 4800);
  c.fillStyle = '#f4f2ee';
  c.fill(new Path2D(field), 'evenodd');
  const map = new T.CanvasTexture(sheet);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new T.MeshLambertMaterial({ map, side: T.DoubleSide });
  const depth = new T.MeshDepthMaterial({ side: T.DoubleSide });
  flutter(material, 'flag', true);
  flutter(depth, 'flag-shadow', false);
  finishes.set(material, { type: 'flag' });
  return cloth = { material, depth };
}

// Each frame places the top of a hoist, scaled to the length of the flag.
export function flags(parent: T.Object3D, frames: T.Matrix4[]) {
  const { material, depth } = materials();
  const mesh = new T.InstancedMesh(shape, material, frames.length);
  frames.forEach((frame, i) => mesh.setMatrixAt(i, frame));
  mesh.name = 'Flags';
  mesh.castShadow = true;
  mesh.customDepthMaterial = depth;
  mesh.userData.ignorePick = true;
  parent.add(mesh);
  return mesh;
}
export function flagFrame(x: number, y: number, z: number, length: number, turn: number) {
  return new T.Matrix4().makeRotationY(turn).scale(new T.Vector3(length, length, length)).setPosition(x, y, z);
}
