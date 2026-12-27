import * as T from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  dFdx,
  dFdy,
  float,
  mix,
  normalMap,
  normalWorld,
  normalWorldGeometry,
  normalize,
  output,
  positionWorld,
  positionView,
  reflect,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
  wgslFn,
} from 'three/tsl';
import { dryFinish, harbourRoad, tarmac, weather, wgsl } from '../island/finishes';
import { aggregate, drift, relief } from './relief';
import type { Finish } from './bindings';

const eye = normalize(cameraPosition.sub(positionWorld));
const env = wgslFn(`
fn horizonUV(ray:vec3f)->vec2f{
  return vec2f(atan2(ray.z,ray.x)*.159155+.46,asin(clamp(ray.y,-1.,1.))*.225+.565);
}`);
function horizon(normal: T.Node<'vec3'>) {
  return env(reflect(eye.negate(), normal)) as T.Node<'vec2'>;
}

export function windows(u: T.ShaderMaterial['uniforms']) {
  const shop = !!u.hour;
  const material = new T.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: shop ? T.FrontSide : T.DoubleSide,
    fog: false,
  });
  const face = shop ? normalWorld : normalize(dFdx(positionWorld).cross(dFdy(positionWorld)));
  const hour = uniform(0);
  const tint = shop
    ? mix(vec3(0.77, 0.92, 1.04), vec3(1.12, 0.61, 0.36), hour.min(1))
    : vec3(0.77, 0.91, 1.07);
  const edge = eye.dot(face).abs().saturate().oneMinus().pow(3);
  material.colorNode = texture(u.horizon.value, horizon(face)).rgb.pow(2.2).mul(tint);
  const opacity = shop
    ? edge
        .mul(0.38)
        .add(0.32)
        .mul(smoothstep(0.7, 2, hour).mul(0.92).oneMinus())
    : edge.mul(0.39).add(0.3);
  material.opacityNode = opacity;
  if (shop) {
    const light = smoothstep(0.72, 1.85, hour);
    const band = uv().x.mul(8).sin().mul(0.12).add(0.82);
    const shade = smoothstep(0.04, 0.32, uv().y).mul(smoothstep(0.76, 1, uv().y).oneMinus());
    const room = vec3(0.98, 0.45, 0.115).mul(band).mul(shade.mul(0.7).add(0.25));
    material.colorNode = mix(material.colorNode, room, light);
    material.opacityNode = opacity.add(light.mul(0.48));
  }
  return {
    material,
    update() {
      hour.value = u.hour?.value ?? 0;
    },
  };
}

const panes = wgslFn(`
fn sashPane(st:vec2f,v:vec3f,hour:f32,bounce:vec3f,reflection:vec3f,fresnel:f32,up:f32,yard:f32)->vec3f{
  var tint=mix(vec3f(.78,.94,1.1),vec3f(1.25,.65,.36),min(1.,hour));
  tint=mix(tint,vec3f(.09,.16,.25),max(0.,hour-1.));
  let glass=pow(reflection,vec3f(2.2))*tint*(.56+.34*fresnel)*(1.-yard*(1.-smoothstep(.02,.5,up)));
  let shade=1.-smoothstep(0.,.125,min(st.x,1.-st.x));
  let folds=.7+.24*sin(st.x*119.)+.06*sin(st.x*223.);
  let inside=max(yard*.2,smoothstep(.28,1.8,hour));
  let back=st+.22*v.xy;
  let lamps=exp(-16.*length(vec2f(fract(back.x*2.)-.5,back.y-.62)));
  let falloff=.38+.62*smoothstep(.04,.68,back.y);
  let room=mix(vec3f(.017,.025,.031),vec3f(.68,.32,.108)*falloff,inside)+vec3f(1.8,.88,.23)*lamps*inside;
  let ledge=1.-smoothstep(.005,.024,abs(st.y-.21));
  return glass*(.44+.61*bounce)+room*(.51+shade*folds)*(.62+bounce*.52)*(1.-.41*ledge);
}`);
export function facade(mat: T.MeshStandardNodeMaterial, spec: Extract<Finish, { type: 'facade' }>) {
  const kind = attribute('finishId', 'float');
  const board = kind.lessThan(0.5),
    pane = kind.sub(3).abs().lessThan(0.25);
  const finish = texture(spec.wood, board.select(uv().yx, uv()));
  const detail = board.select(finish.r, kind.lessThan(1.5).select(finish.g, finish.b));
  const depth = board.select(
    0.72,
    kind.lessThan(1.5).select(1.31, kind.lessThan(2.5).select(0.34, 0.09)),
  );
  const bounce = texture(spec.baked, attribute('lightUV', 'vec2')).rgb.pow(1.54);
  const base = attribute('color', 'vec3');
  const tint = board
    .select(mix(base, vec3(base.dot(vec3(0.3, 0.59, 0.11))), 0.115), base)
    .mul(
      kind
        .sub(1)
        .abs()
        .lessThan(0.25)
        .select(vec3(0.88, 0.94, 0.96), vec3(1)),
    )
    .mul(
      kind
        .sub(2)
        .abs()
        .lessThan(0.25)
        .select(vec3(1.12, 1.14, 1.19), vec3(1)),
    );
  mat.vertexColors = false;
  mat.colorNode = tint.mul(detail.sub(0.54).mul(depth).add(1).max(0.19)).mul(pane.select(0.22, 1));
  mat.roughnessNode = pane.select(
    0.19,
    kind.greaterThan(3.5).select(0.41, float(0.85).sub(detail.mul(0.23)).clamp(0.48, 0.9)),
  );
  mat.metalnessNode = kind.greaterThan(3.5).select(0.42, 0);
  mat.normalNode = relief(detail.mul(depth).mul(0.004));
  const id = uv().mul(vec2(8, 5)).floor();
  const coord = horizon(normalWorld).add(id.yx.mul(14.1).add(id.mul(7.9)).sin().mul(0.0024));
  const reflection = texture(spec.sky, coord).bias(float(-0.64)).rgb;
  const hour = uniform(spec.phase.value).onRenderUpdate(() => spec.phase.value);
  const fresnel = eye.dot(normalWorld).saturate().oneMinus().pow(3);
  const glass = panes(
    uv(),
    normalize(positionView.negate()),
    hour,
    bounce,
    reflection,
    fresnel,
    reflect(eye.negate(), normalWorld).y,
    float(spec.yard),
  ) as T.Node<'vec3'>;
  const indirect = mix(vec3(0.22), vec3(1.47, 1.4, 1.32), bounce);
  mat.outputNode = vec4(
    pane.select(
      glass.add(output.rgb.mul(0.19)),
      output.rgb.mul(mix(indirect, bounce.mul(0.26).add(0.79), 0.45)),
    ),
    output.a,
  );
}

const harbour = wgslFn(wgsl(harbourRoad + tarmac));
export function fulford(mat: T.MeshStandardNodeMaterial, s: Extract<Finish, { type: 'fulford' }>) {
  const p = positionWorld.sub(uniform(s.root.getWorldPosition(new T.Vector3())));
  const plane = p.xz.add(p.y.mul(vec2(0.68, -0.89)));
  const metres = s.mapped ? attribute('metres', 'vec2') : p.xz;
  const rough = texture(s.shore.value, p.xz.div(3.6));
  let tint: T.Node<'vec3'> = vec3(1);
  let grain = rough.g;
  if (s.kind === 'rock') {
    grain = texture(s.shore.value, plane.div(2.2)).b;
    tint = mix(vec3(0.19, 0.3, 0.28), vec3(1), smoothstep(0.15, 2.4, p.y)).mul(grain.mul(1.49).add(0.24));
  } else if (s.kind === 'meadow') {
    grain = texture(s.shore.value, p.xz.div(4.4)).r;
    tint = vec3(grain.add(0.42).mul(texture(s.shore.value, p.xz.div(36)).r.mul(0.56).add(0.67)));
  } else if (s.ground) {
    tint = vec3(
      grain
        .mul(0.54)
        .add(0.48)
        .add(texture(s.shore.value, p.xz.div(29)).b.mul(0.29))
        .add(texture(s.shore.value, p.zx.div(9)).g.mul(0.28)),
    );
  } else if (s.kind === 'roof') {
    grain = texture(s.cladding.value, metres.div(4.5)).g;
    tint = vec3(grain.mul(1.04).add(0.43));
  } else {
    grain = texture(s.cladding.value, plane.div(3.8)).b;
    tint = vec3(grain.mul(0.25).add(0.86));
  }
  if (s.kind === 'Tidal_rock_and_village_roads') {
    const edge = texture(s.shore.value, p.xz.div(240)).g;
    mat.maskNode = p.x.lessThanEqual(edge.mul(95).add(450)).and(p.z.lessThanEqual(edge.mul(86).add(350)));
    mat.vertexColors = false;
    tint = mix(
      attribute('color', 'vec3').mul(tint),
      vec3(0.015, 0.055, 0.029).mul(edge.add(0.65)),
      smoothstep(170, 325, p.xz.length()),
    );
  }
  const site = p.xz.add(vec2(48, 0)).div(vec2(192, 168));
  const edge = site.sub(0.5).abs();
  const light = s.ground
    ? mix(texture(s.floor.value, site.clamp()).r, 1, smoothstep(0.46, 0.5, edge.x.max(edge.y)))
    : s.mapped
      ? uv().x.greaterThan(0).select(texture(s.faces.value, uv()).r, 0.94)
      : float(1);
  mat.aoNode = light.mul(0.75).add(0.25).pow(2);
  // Vertex colours are part of the wear here, so the colour node applies them.
  let col = (mat.colorNode ? (mat.colorNode as T.Node<'vec3'>) : vec3(1)).mul(tint);
  const finish = dryFinish(s.kind);
  const shore = (at: T.Node<'vec2'>) => texture(s.shore.value, at);
  if (finish || s.kind === 'asphalt') {
    mat.vertexColors = false;
    const paint = attribute('color', 'vec3');
    col = col.mul(paint);
    if (finish) {
      const broad = shore(plane.div(9)).bias(float(s.kind === 'rock' ? 0 : 4)).rgb.sub(vec3(0.25, 0.38, 0.32));
      const dry = smoothstep(2.4, 3.2, p.y).mul(smoothstep(0.03, 0.14, p.fwidth().length()).oneMinus());
      const worn = wgslFn(wgsl(weather(s.kind)))(col, grain, broad, normalWorldGeometry.y.abs()) as T.Node<'vec3'>;
      col = mix(col, worn, dry);
      const original = (mat.roughnessNode as T.Node<'float'> | null) ?? float(mat.roughness);
      const polish = mix(finish.rough, finish.smooth, smoothstep(0.23, 0.71, grain));
      mat.roughnessNode = mix(original, polish, dry.mul(s.timber ? 0.38 : 1));
      if (finish.height) mat.normalNode = relief(grain.mul(mix(s.kind === 'rock' ? 0.006 : 0, finish.height, dry)));
    } else {
      const near = smoothstep(70, 240, positionView.length()).oneMinus();
      const tone = vec3(shore(p.xz.div(29)).b, shore(p.zx.div(17)).g, shore(p.xz.div(23).add(0.4)).r).sub(vec3(0.32, 0.37, 0.25));
      const stone = aggregate(p.xz, tone.b.mul(1.7).add(0.5));
      const road = harbour(
        p.xz, paint, tone, shore(p.xz.div(6.1)).gbr.sub(vec3(0.37, 0.32, 0.25)), stone,
        drift(p.xz),
        p.xz.dFdx().length().max(p.xz.dFdy().length()),
      ) as T.Node<'vec3'>;
      col = mix(col, road, near);
      mat.normalNode = relief(mix(grain.mul(0.006), stone.mul(0.0042), near));
    }
  } else if (s.ground) mat.normalNode = relief(grain.mul(0.006));
  mat.colorNode = col.mul(light.mul(0.32).add(0.68));
}

// The same weed line and moving wet edge as stoneFinish in fulford/bank.ts.
export function bank(mat: T.MeshStandardNodeMaterial, s: Extract<Finish, { type: 'bank' }>) {
  const stone = texture(mat.map!, uv()).rgb, packed = texture(mat.normalMap!, uv());
  const tide = uniform(0).onRenderUpdate(() => s.tide.value);
  const ragged = positionWorld.y.add(stone.g.sub(0.2).mul(1.6));
  const bare = smoothstep(-0.3, 1.15, ragged), dry = smoothstep(0.08, 0.5, ragged.sub(tide));
  mat.colorNode = stone.mul(mix(vec3(0.43, 0.47, 0.33), vec3(1), bare)).mul(mix(0.6, 1, dry));
  const xy = packed.rg.mul(2).sub(1);
  mat.normalNode = normalMap(vec3(packed.rg, xy.dot(xy).oneMinus().saturate().sqrt().add(1).mul(0.5)), vec2(1, -1));
  mat.roughnessNode = mix(0.4, packed.b, dry);
}
