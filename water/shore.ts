import type { Illumination } from '../lighting/sky';
import * as T from 'three/webgpu';
import {
  positionWorld,
  normalWorld,
  normalize,
  uniform,
  reflect,
  screenCoordinate,
  varying,
  attribute,
  cameraPosition,
  mix,
  positionGeometry,
  faceDirection,
  normalView,
  output,
  vertexIndex,
  referenceAttribute,
  smoothstep,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
  wgslFn,
} from 'three/tsl';
import { fir, maple } from '../foliage';
import { pigment } from '../pigment';

// Custom WebGL colour and UV hooks are skipped by the node renderer. Restore
// the layers that form the shoreline silhouette in both the main and mirror passes.
const billboard = wgslFn(`
fn forestVertex(m: mat4x4f, p: vec3f, eye: vec3f) -> vec3f {
  let centre = m[3].xyz;
  let axis = normalize(eye-centre);
  let right = normalize(vec3f(axis.z+.00001,0.,-axis.x));
  let up = cross(axis,right);
  let spread = right*p.x + up*p.y;
  let local = vec3f(dot(spread,normalize(m[0].xyz)),spread.y,dot(spread,normalize(m[2].xyz)));
  return (m * vec4f(local,1.)).xyz;
}`);
function canopy(map: T.Texture, distant: boolean) {
  const material = new T.MeshLambertNodeMaterial({ alphaTest: 0.32, side: T.DoubleSide });
  const coords = distant ? uv().add(vec2(2, 0)) : uv();
  // NodeMaterial evaluates positionNode after the instancing transform.
  const matrix = referenceAttribute('instanceMatrix', 'mat4') as unknown as T.Node<'mat4'> &
    Record<number, T.Node<'vec4'>>;
  if (distant) {
    material.positionNode = billboard(matrix, positionGeometry, cameraPosition) as T.Node<'vec3'>;
  } else {
    const centre = matrix[3].xyz;
    const fade = smoothstep(0.18, 0.65, cameraPosition.sub(centre).normalize().y);
    const width = vertexIndex.greaterThanEqual(8).select(fade, 1);
    material.positionNode = matrix.mul(vec4(positionGeometry.mul(vec3(width, 1, width)), 1)).xyz;
  }
  material.normalNode = normalView.mul(faceDirection);
  const shade = mix(vec3(0.29, 0.42, 0.53), vec3(1.32, 1.25, 1.06), smoothstep(0.04, 0.94, coords.y));
  const brush = texture(pigment(), coords.mul(vec2(0.84, 1.38))).rgb;
  const dapple = mix(vec3(0.41, 0.59, 0.76), vec3(1.48, 1.39, 1.15), brush.dot(vec3(0.32, 0.54, 0.14)));
  material.colorNode = texture(map, coords).mul(vec4(shade, 1));
  const light = output.rgb.mul(dapple);
  const fleck = smoothstep(0.63, 0.8, brush.g.mul(0.7).add(brush.b.mul(0.3)));
  material.outputNode = vec4(light.add(vec3(0.16, 0.104, 0.023).mul(fleck).mul(light.length())), output.a);
  return material;
}

export function shoreline() {
  const trees = [new WeakMap<T.Texture, T.Material>(), new WeakMap<T.Texture, T.Material>()];
  return (mesh: T.Mesh) => {
    const mat = mesh.material;
    if (!(mat instanceof T.MeshLambertMaterial) || !mat.map) return;
    const map = mat.map;
    if (mat === fir.material || mat === maple.material) {
      const distant = !!mesh.geometry.userData.treeBillboard;
      const cache = trees[Number(distant)];
      if (!cache.has(map)) cache.set(map, canopy(map, distant));
      return cache.get(map);
    }
  };
}

// Match the catalogue boats' per-vertex finishes and complementary LOD masks.
export function fleetPaint() {
  const material = new T.MeshLambertNodeMaterial({ side: T.DoubleSide });
  const finish = attribute('finish', 'float');
  material.colorNode = varying(
    finish
      .greaterThan(1.5)
      .select(
        attribute('cover', 'vec3'),
        finish.greaterThan(0.5).select(attribute('hullTint', 'vec3'), attribute('color', 'vec3')),
      ),
  );
  const weight = attribute('coverage', 'float');
  const noise = screenCoordinate.xy.floor().dot(vec2(0.06711056, 0.00583715)).fract().mul(52.9829189).fract();
  material.maskNode = weight
    .lessThan(0)
    .select(noise.greaterThanEqual(weight.add(1)), noise.lessThan(weight));
  return material;
}

// The catalogue distinguishes fixed fittings, painted topsides and fabric.
// Keep the artwork's diffuse colours and add a moving sky reflection to paint.
export function enamel(mat: T.NodeMaterial, light: Illumination, sun: T.DirectionalLight) {
  const base = mat.outputNode as T.Node<'vec4'>;
  const paint = varying(attribute('finish', 'float').sub(1).abs().oneMinus().saturate());
  const view = normalize(cameraPosition.sub(positionWorld));
  const ray = reflect(view.negate(), normalWorld);
  const rim = view.dot(normalWorld).abs().saturate().oneMinus().pow(4);
  const sky = mix(vec3(0.032, 0.127, 0.15), vec3(0.46, 0.75, 0.89), smoothstep(-0.06, 0.12, ray.y));
  const glint = ray
    .dot(normalize(uniform(sun.position).sub(uniform(sun.target.position))))
    .max(0)
    .pow(96);
  const shine = sky.mul(rim.mul(0.46).add(0.047)).add(uniform(sun.color).mul(glint.mul(1.8)));
  // Roll off sunlit gelcoat before adding highlights. This keeps the
  // waterline visible on white hulls without tinting the canvas.
  const body = base.rgb.div(base.rgb.sub(0.54).max(0).mul(0.74).add(1));
  mat.outputNode = vec4(body.mul(vec3(1).add(light.bounce)).add(shine.mul(paint).mul(light.day)), base.a);
}
