import type { Illumination } from '../lighting/sky';
import { trawler } from './trawler';
import * as T from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  diffuseColor,
  faceDirection,
  transformNormalToView,
  float,
  instanceColor,
  materialColor,
  mix,
  normalMap,
  normalView,
  normalWorld,
  tangentWorld,
  normalize,
  output,
  positionGeometry,
  positionLocal,
  positionView,
  positionWorld,
  referenceAttribute,
  screenCoordinate,
  smoothstep,
  texture,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
  wgslFn,
} from 'three/tsl';
import { bank, facade, fulford } from './places';
import { breeze } from '../planting';
import { flagShaders } from '../flag';
import { pigment } from '../pigment';
import { finishes, paintByMaterial, coverageByMaterial, waterline } from './bindings';
import { groundColour } from './ground';

const matrix = referenceAttribute('instanceMatrix', 'mat4') as unknown as T.Node<'mat4'> &
  Record<number, T.Node<'vec4'>>;
const scale = varying(vec2(matrix[0].xyz.length(), matrix[1].xyz.length()));
const metres = uv().mul(scale);
const view = normalize(cameraPosition.sub(positionWorld));
const wood = wgslFn(`
fn streetFinish(p:vec2f,span:vec2f,fibre:f32,kind:f32)->f32{
  let row=p.y/.188;
  let relief=1.-smoothstep(.08,.65,fwidth(row));
  let course=.94+.15*fract(row)-.4*smoothstep(.84,1.,fract(row));
  let eaves=smoothstep(0.,.78,span.y-p.y);
  let skirt=smoothstep(0.,.52,p.y);
  let porch=smoothstep(2.3,2.74,p.y)+1.-smoothstep(.6,2.3,p.y);
  if(kind==0.){return (.78+fibre*.47)*mix(1.,course,relief)*(.69+.31*eaves)*(.81+.19*skirt)*(.83+.17*porch);}
  if(kind==1.){return .69+.31*smoothstep(0.,1.6,span.y-p.y);}
  let slab=p/(span/max(vec2f(1.),round(span/vec2f(1.8,1.35))));
  let seams=abs(fract(slab+.5)-.5);
  let edge=smoothstep(vec2f(0.),vec2f(.008)+fwidth(slab),seams);
  let fade=1.-smoothstep(.012,.12,length(fwidth(slab)));
  let variation=fract(sin(dot(floor(slab),vec2f(21.4,4.2)))*123.45);
  return (.55+.42*smoothstep(0.,1.9,span.y-p.y))*(.91+.12*variation)*mix(1.,.56+.44*min(edge.x,edge.y),fade);
}`);

function planks(mat: T.MeshStandardNodeMaterial, key: string, custom?: T.Node<'vec2'>) {
  const wall = key === 'street-wall';
  const row = varying(matrix[3].y.mul(8).floor());
  const grain =
    custom ??
    (key === 'painted-clapboard'
      ? vec2(
          row.mod(5).add(0.5).add(varying(positionGeometry.y).mul(0.94)).div(5),
          varying(positionGeometry.x).mul(scale.x).div(1.8).add(row.mul(0.37)),
        )
      : wall
        ? metres.yx.div(vec2(0.94, 2.65))
        : key.startsWith('street-')
          ? metres.div(vec2(0.825, 1.8))
          : uv());
  const sample = mat.map ? texture(mat.map, grain).rgb : vec3(0.47);
  const tint = uniform(mat.color).rgb;
  if (key.startsWith('street-')) {
    const kind = wall ? 0 : key === 'street-deck' ? 1 : 2;
    const factor = wood(metres, scale, sample.g, float(kind)) as T.Node<'float'>;
    mat.colorNode = tint.mul(factor).mul(kind === 1 && mat.map ? sample : vec3(1));
  } else if (mat.map) {
    mat.colorNode = tint.mul(
      custom
        ? vec3(sample.g.mul(1.55).add(0.49))
        : key === 'painted-clapboard'
          ? vec3(sample.g.mul(0.38).add(0.8))
          : sample,
    );
  }
  if (!mat.normalMap) return;
  const packed = texture(mat.normalMap, grain);
  const xy = packed.rg.mul(2).sub(1);
  const z = xy.dot(xy).oneMinus().saturate().sqrt();
  mat.normalNode = normalMap(vec3(packed.rg, z.add(1).mul(0.5)), uniform(mat.normalScale));
  mat.roughnessNode = packed.b.mul(mat.roughness).clamp(0.04, 1);
  if (mat.userData.packedSurfaceContract === 'nxyr-perforated') {
    mat.aoNode = mix(1, 0.34, smoothstep(0.62, 0.88, packed.b));
  }
}

const courses = wgslFn(`
fn siding(site:vec3f,n:vec3f)->f32{
  var fall=n.xz*sign(n.y);
  fall=select(vec2f(0.,1.),normalize(fall),length(fall)>.01);
  var tile=vec2f(dot(site.xz,fall)/.21,dot(site.xz,vec2f(-fall.y,fall.x))/.45);
  let aa=1.-smoothstep(vec2f(.06),vec2f(.53),fwidth(tile));
  tile.y+=floor(tile.x)*.5;
  let boards=site.y/.19;
  let lap=smoothstep(.84,1.,fract(boards))*(1.-smoothstep(.05,.6,fwidth(boards)));
  return mix(.35*lap,.22*smoothstep(.77,1.,fract(tile.x))*aa.x+.13*smoothstep(.93,1.,fract(tile.y))*aa.y,smoothstep(.15,.72,abs(n.y)));
}`);

export function brushNode(mat: T.NodeMaterial, mode: string, key = '', site: T.Node<'vec3'> = varying(positionLocal)) {
  const grain = texture(
    pigment(),
    site.xz.add(site.y.mul(vec2(0.58, 1.27))).div(mode === 'land' ? 82 : 13),
  ).rgb.sub(0.5);
  const flecks = grain
    .dot(vec3(2, 2, 3))
    .mul(3)
    .floor()
    .div(3);
  let col = output.rgb.mul(flecks.mul(0.072).add(0.99));
  if (mode === 'shore') {
    const tide = uniform(0).onRenderUpdate(() => waterline.value);
    col = col.mul(mix(vec3(0.4, 0.45, 0.44), vec3(1), smoothstep(0.06, 0.46, positionWorld.y.sub(tide).add(grain.g.mul(0.55)))));
  }
  if (mode === 'land')
    col = output.rgb
      .mul(flecks.mul(0.16).add(0.85))
      .mul(mix(vec3(0.61, 0.78, 0.81), vec3(1), smoothstep(-0.75, 2.6, site.y.add(grain.g.mul(2)))));
  if (mode === 'facade')
    col = output.rgb.mul(
      flecks
        .mul(0.093)
        .add(0.98)
        .sub(courses(site, normalWorld) as T.Node<'float'>),
    );
  if (key === 'ganges-asphalt') {
    const grit = texture(pigment(), site.xz.mul(0.41)).rgb.sub(0.5);
    col = mix(
      col,
      vec3(0.145, 0.14, 0.134),
      smoothstep(0.1, 0.38, grit.r.add(grain.g.mul(0.8))).mul(0.61),
    ).mul(grit.g.mul(0.38).add(grit.b.mul(0.43)).add(grain.r.mul(0.32)).add(1));
  }
  mat.outputNode = vec4(col, output.a);
}

const bend = wgslFn(`
fn foliageShape(m:mat4x4f,p:vec3f,time:f32)->vec3f {
  let seed=fract(dot(m[3].xz,vec2f(.3917,.7381)));
  let h=p.y+.5;
  let gust=sin(dot(m[3].xz,vec2f(.092,.057))-time*1.35);
  let v=p.xz*(.92+seed*.29+.13*sin(27.*h+seed*35.))+(vec2f(seed-.5,.32-seed)*.083+vec2f(.019,.009)*gust)*h*h;
  return (m*vec4f(v.x,p.y+dot(p.xz,vec2f(seed-.5,.31-seed))*.093,v.y,1.)).xyz;
}`);
const flutter = wgslFn(`
fn meadowWind(m:mat4x4f,p:vec3f,time:f32,growth:f32)->vec3f {
  let root=m[3].xz;
  let gust=sin(dot(root,vec2f(1.23,.58))-time*1.6)+.35*sin(dot(root,vec2f(4.,-3.))-time*2.6);
  let sway=vec3f(.10,0.,.045)*(1.+gust)*pow(max(p.y,0.),2.)*m[1].y;
  return (m*vec4f(p-vec3f(0.,1.1*(1.-growth),0.),1.)).xyz+sway;
}`);
const flagPoint = wgslFn(flagShaders.point), flagNormal = wgslFn(flagShaders.normal);
function changing(value: { value: number }) {
  return uniform(value.value).onRenderUpdate(() => value.value);
}

// Structural properties are stable across batches. Live colours and scalar
// uniforms stay attached to the originals, including at dusk and during LOD fades.
function convert(
  gpu: T.WebGPURenderer,
  source: T.Material,
  sun: T.DirectionalLight,
  light: Illumination,
) {
  const spec = finishes.get(source),
    mode = paintByMaterial.get(source),
    coverage = coverageByMaterial.get(source);
  const key = source.customProgramCacheKey();
  if (
    !spec &&
    !mode &&
    !coverage &&
    !source.userData.packedSurfaceContract &&
    !key.startsWith('street-') &&
    key !== 'village-sidewalk' &&
    key !== 'boardwalk' &&
    key !== 'painted-clapboard'
  )
    return;
  const mat = gpu.library.fromMaterial(source) as T.MeshStandardNodeMaterial;
  if (!mat) return;
  if (mode) brushNode(mat, mode, key);
  if (coverage) {
    const weight = changing(coverage);
    const noise = screenCoordinate.xy
      .floor()
      .dot(vec2(0.06711056, 0.00583715))
      .fract()
      .mul(52.9829189)
      .fract();
    mat.maskNode = weight.lessThan(0).select(noise.greaterThanEqual(weight.add(1)), noise.lessThan(weight));
  }
  if (
    source.userData.packedSurfaceContract ||
    key.startsWith('street-') ||
    key === 'boardwalk' ||
    key === 'painted-clapboard'
  )
    planks(mat, key);
  if (key === 'village-sidewalk') {
    const width = uv().x.fwidth().max(0.006);
    const joint = smoothstep(
      float(0.012).sub(width),
      width.add(0.012),
      uv().x.min(uv().x.oneMinus()),
    ).oneMinus();
    mat.colorNode = vec3(
      joint
        .mul(0.46)
        .mul(uv().y)
        .mul(smoothstep(0.025, 0.12, width).oneMinus())
        .oneMinus(),
    );
  }
  switch (spec?.type) {
    case 'trawler':
      trawler(mat, spec, sun);
      break;
    case 'facade':
      facade(mat, spec);
      break;
    case 'fulford':
      if (spec.timber)
        planks(mat, key, (spec.mapped ? attribute('metres', 'vec2') : positionWorld.xz).div(vec2(1.36, 2.4)));
      fulford(mat, spec);
      break;
    case 'bank':
      bank(mat, spec);
      break;
    case 'road':
      mat.vertexColors = false;
      mat.colorNode = groundColour(source as T.MeshLambertMaterial, mat, spec);
      break;
    case 'grass':
    case 'pasture':
    case 'foliage':
    case 'fern': {
      mat.normalNode = normalView.mul(faceDirection);
      if (spec.type === 'pasture') {
        mat.positionNode = flutter(
          matrix,
          positionGeometry,
          changing(spec.time),
          changing(spec.growth),
        ) as T.Node<'vec3'>;
        if (spec.shadow.value) {
          const projected = varying(uniform(spec.projection.value).mul(matrix[3]).xy);
          const mask = texture(spec.shadow.value, projected.mul(vec2(0.5, -0.5)).add(0.5)).r;
          mat.colorNode = vec3(mask.mul(changing(spec.shadowStrength)).oneMinus());
        }
      }
      if (spec.type === 'foliage' || spec.type === 'fern') {
        const fern = spec.type === 'fern';
        const bias = smoothstep(fern ? 18 : 58, fern ? 52 : 155, positionView.z.negate())
          .oneMinus()
          .mul(fern ? -1.25 : -2.03);
        const sample = texture(mat.map!, uv()).bias(bias);
        mat.colorNode = sample;
        if (spec.type === 'foliage') {
          if (spec.tree) mat.positionNode = bend(matrix, positionGeometry, changing(breeze)) as T.Node<'vec3'>;
          const shade = mix(
            vec3(0.44, 0.5, 0.5),
            vec3(1.4, 1.2, 0.84),
            smoothstep(-0.42, 0.45, varying(positionGeometry.y)),
          );
          const spray = sample.rgb.mul(
            vec3(0.43, 0.48, 0.47).add(vec3(1.86, 1.56, 0.84).mul(sample.r.sub(0.18).max(0))),
          );
          mat.colorNode = vec4(spray.mul(shade), sample.a);
          const dir = normalize(uniform(sun.position).sub(uniform(sun.target.position)));
          const rim = view.negate().dot(dir).max(0).pow(4);
          const transmission = normalWorld.negate().dot(dir).max(0).mul(0.083).add(0.012).add(rim.mul(0.16));
          mat.emissiveNode = diffuseColor.rgb
            .mul(uniform(sun.color))
            .mul(uniform(sun.intensity).onRenderUpdate(() => sun.intensity))
            .mul(transmission);
          if (mat.vertexColors) {
            const setup = mat.setupDiffuseColor.bind(mat);
            mat.setupDiffuseColor = (builder) => {
              setup(builder);
              diffuseColor.rgb.assign(
                attribute('color', 'vec3')
                  .r.lessThan(0)
                  .select(spray.mul(vec3(0.091, 0.058, 0.034)), diffuseColor.rgb),
              );
            };
          }
        }
      }
      break;
    }
    case 'hotel': {
      const coord = varying(
        vec2(
          matrix[3].x.add(32).add(positionGeometry.x.mul(matrix[0].x)).div(49),
          uv().y.mul(0.8).add(matrix[3].y.greaterThan(3).select(0.18, 0)),
        ),
      );
      mat.colorNode = texture(mat.map!, coord).rgb.mul(uniform(mat.color));
      break;
    }
    case 'flag': {
      const seed = matrix[3].xyz.dot(vec3(0.71, 0.37, 0.53));
      const at = [positionGeometry.x, positionGeometry.y.mul(-2), changing(breeze), seed] as const;
      const normal = flagNormal(...at) as T.Node<'vec3'>;
      mat.positionNode = matrix.mul(vec4(flagPoint(...at) as T.Node<'vec3'>, 1)).xyz;
      mat.colorNode = texture(mat.map!, uv()).rgb.mul(varying(normal.x.negate()).clamp(-0.8, 0.5).mul(0.3).add(1));
      mat.normalNode = varying(transformNormalToView(normalize(matrix.mul(vec4(normal, 0)).xyz))).normalize().mul(faceDirection);
      break;
    }
    case 'sash': {
      const p = uv().sub(0.5).abs(),
        w = uv().fwidth().max(0.002);
      const reveal = smoothstep(vec2(0), w, vec2(0.46, 0.425).sub(p));
      const sash = smoothstep(
        vec2(0.009, 0.017),
        w.add(vec2(0.009, 0.017)),
        vec2(p.x, uv().y.sub(0.65).abs()),
      );
      const glass = reveal.x.mul(reveal.y).mul(sash.x).mul(sash.y);
      mat.colorNode = vec3(mix(mix(0.14, 0.59, smoothstep(0.41, 0.49, p.x.max(p.y))), 0.004, glass));
      mat.emissiveNode = uniform(spec.light).mul(glass).mul(uv().y.mul(0.6).add(0.54));
      break;
    }
    case 'otter-hair': {
      const sunRay = normalize(uniform(sun.position).sub(uniform(sun.target.position)));
      const half = normalize(view.add(sunRay));
      const along = half.dot(tangentWorld);
      const gloss = along.mul(along).mul(-115).exp().mul(normalWorld.dot(half).max(0).pow(7));
      const rim = normalWorld.dot(view).saturate().oneMinus().pow(3).mul(normalWorld.y.add(.15).max(0));
      const intensity = uniform(sun.intensity).onRenderUpdate(() => sun.intensity);
      const shine = uniform(sun.color).mul(intensity).mul(gloss.mul(.12))
        .add(vec3(.15, .22, .30).mul(rim).mul(intensity.mul(.45).min(1)));
      mat.emissiveNode = shine.mul(changing(spec.wet)).mul(attribute('tangent', 'vec4').w);
      mat.roughnessNode = uniform(0).onRenderUpdate(() => (source as T.MeshStandardMaterial).roughness);
      break;
    }
    case 'otter-eye': {
      const ray = normalize(positionView).reflect(normalView);
      const rim = smoothstep(.1, .75, ray.y);
      const streak = smoothstep(0, .3, ray.y).mul(smoothstep(.24, .95, ray.y).oneMinus());
      const glint = ray.dot(normalize(vec3(.4, .35, .84))).max(0).pow(78);
      const sky = rim.mul(.034).add(streak.mul(.036)).add(glint.mul(.64)).mul(changing(spec.light));
      mat.outputNode = vec4(output.rgb.mul(.58).add(vec3(.75, .85, 1).mul(sky)), output.a);
      break;
    }
    case 'otter-nose':
      mat.outputNode = vec4(output.rgb.mul(smoothstep(0, .015, attribute('color', 'vec3').r)), output.a);
      break;
    case 'otter-drop': {
      const sky = smoothstep(.03, .32, view.negate().reflect(normalWorld).y);
      const light = uniform(0).onRenderUpdate(() => Math.min(1, sun.intensity * .45));
      mat.emissiveNode = vec3(.51, .72, .9).mul(sky).mul(light);
      mat.opacityNode = uniform(0).onRenderUpdate(() => source.opacity);
      break;
    }
    case 'coat': {
      const luma = materialColor.rgb.dot(vec3(0.2126, 0.7152, 0.0722));
      mat.colorNode = mix(vec3(luma), materialColor.rgb, 0.34).mul(vec3(1.17, 1.03, 0.91));
      mat.emissiveNode = diffuseColor.rgb.mul(vec3(0.24, 0.16, 0.11));
      break;
    }
    case 'car': {
      mat.vertexColors = false;
      const baked = attribute('color', 'vec3');
      const repaint = baked.r.greaterThan(0.99).and(baked.b.greaterThan(0.99)).and(baked.g.lessThan(0.01));
      const tex = materialColor.rgb;
      const weight = smoothstep(0.018, 0.058, tex.g).mul(smoothstep(0.26, 0.44, tex.g).oneMinus());
      const setup = mat.setupDiffuseColor.bind(mat);
      mat.setupDiffuseColor = (builder) => {
        setup(builder);
        diffuseColor.rgb.assign(
          mat.map
            ? mix(tex, instanceColor.mul(tex.g.mul(6.5).clamp(0.24, 1.25)), weight)
            : varying(repaint.select(instanceColor, baked.pow(2.2))),
        );
      };
      const rim = normalWorld.dot(view).abs().oneMinus().pow(3);
      mat.outputNode = vec4(
        output.rgb.add(vec3(0.16, 0.21, 0.25).mul(rim).mul(normalView.y.add(0.4).max(0))),
        output.a,
      );
      break;
    }
  }
  if (
    mode ||
    key.startsWith('street-') ||
    key === 'boardwalk' ||
    key === 'painted-clapboard' ||
    spec?.type === 'facade' ||
    source.userData.packedSurfaceContract
  ) {
    light.illuminate(mat, mode !== 'land');
  }
  return mat;
}

export function scenery(gpu: T.WebGPURenderer, sun: T.DirectionalLight, light: Illumination) {
  const cache = new WeakMap<
    T.Material,
    {
      version: number;
      channels?: string | number;
      map?: T.Texture | null;
      layer?: T.Texture | null;
      material?: T.NodeMaterial;
    }
  >();
  return (source: T.Material) => {
    const map = (source as T.MeshLambertMaterial).map;
    const spec = finishes.get(source);
    const layer =
      spec?.type === 'road'
        ? (source.userData.soil.value ?? null)
        : spec?.type === 'pasture'
          ? spec.shadow.value
          : null;
    const channels =
      spec?.type === 'fulford'
        ? [spec.shore, spec.floor, spec.cladding, spec.faces].map((c) => c.value.id).join('-')
        : spec?.type === 'road'
          ? source.userData.pasture.value?.id
          : undefined;
    let entry = cache.get(source);
    if (
      !entry ||
      entry.channels !== channels ||
      entry.version !== source.version ||
      entry.map !== map ||
      entry.layer !== layer
    ) {
      entry?.material?.dispose();
      entry = {
        channels,
        version: source.version,
        map,
        layer,
        material: convert(gpu, source, sun, light),
      };
      cache.set(source, entry);
    }
    return entry.material;
  };
}
