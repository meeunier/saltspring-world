import * as T from 'three/webgpu';
import {
  cameraPosition,
  mix,
  normalWorld,
  output,
  positionWorld,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
  wgslFn,
} from 'three/tsl';
import { takeLighting } from './load';

// The first WebGPU frame can draw without either map. Keep neutral texels if a
// map is unavailable offline. A completed upload also invalidates paused views.
function field(image: HTMLImageElement, neutral: string, invalidate: () => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = neutral;
  ctx.fillRect(0, 0, 1024, 1024);
  const map = new T.CanvasTexture(canvas);
  map.flipY = false;
  const ready = () => {
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(image, 0, 0);
    map.needsUpdate = true;
    invalidate();
  };
  if (image.complete && image.naturalWidth) ready();
  else image.onload = ready;
  map.addEventListener('dispose', () => {
    image.onload = null;
  });
  return map;
}

const tideLight = wgslFn(`
fn tideLight(p:vec3f, n:vec3f, t:f32, tide:f32, day:f32) -> vec3f {
  let h = p.y-tide;
  let band = (1.-smoothstep(.08,2.15,h))*smoothstep(-.16,.08,h)*(1.-max(n.y,0.));
  if (band == 0. || day == 0.) { return vec3f(0.); }
  let ripple = sin(dot(p,vec3f(3.4,8.2,4.1))+t*1.7+sin(p.z*7.-t*2.))+
               sin(dot(p,vec3f(-4.2,5.6,6.4))-t*2.4+sin(p.x*5.+t));
  return vec3f(.16,.64,.72)*band*day*(.22+.45*pow(max(0.,1.-abs(ripple)*.8),5.));
}`);

export function illumination(invalidate: () => void) {
  const images = takeLighting();
  const town = field(images.harbour, '#ffffff', invalidate);
  const coast = field(images.island, '#008000', invalidate);
  const phase = uniform(0),
    seconds = uniform(0),
    level = uniform(0);
  const dusk = phase.sub(1).abs().oneMinus();
  const night = smoothstep(0.82, 2, phase);
  const day = night.oneMinus();
  const coord = positionWorld.xz.add(vec2(512, 400)).div(1024);
  const border = coord.sub(0.5).abs();
  const fade = smoothstep(0.475, 0.5, border.x.max(border.y)).oneMinus();
  const sample = texture(town, coord.add(normalWorld.xz.mul(0.0012)));
  const lamp = sample.a.oneMinus().mul(1.25).mul(fade);
  const hour = smoothstep(0.52, 1.88, phase);
  const bounce = tideLight(positionWorld, normalWorld, seconds, level, day) as T.Node<'vec3'>;
  function illuminate(mat: T.NodeMaterial, walls: boolean) {
    const base = (mat.outputNode ?? output) as T.Node<'vec4'>;
    const sky = vec3(sample.r, sample.g, sample.g.mul(0.83).add(0.17));
    // The field estimates the visible sky. Apply most of its attenuation to
    // indirect light only, preserving painted AO and the sun on exposed faces.
    let exposure = mix(vec3(1), sky, fade.mul(walls ? 0.68 : 0.94)) as T.Node<'vec3'>;
    if (mat.aoNode || !(mat as T.MeshStandardNodeMaterial).aoMap) {
      const indirect = exposure.g.mul(0.72).add(0.28);
      mat.aoNode = indirect.mul((mat.aoNode as T.Node<'float'>) ?? 1);
      exposure = exposure.div(indirect);
    }
    const height = positionWorld.y.sub(sample.b.mul(40));
    const falloff = smoothstep(-0.35, 2.3, height)
      .oneMinus()
      .mul(smoothstep(-8, -2, height))
      .mul(walls ? smoothstep(0.4, 0.87, normalWorld.y).oneMinus() : 1);
    const fill = vec3(0.98, 0.38, 0.095)
      .mul(lamp.mul(lamp.add(0.3)))
      .mul(hour)
      .mul(falloff);
    const lit = base.rgb.mul(exposure).mul(vec3(1, 0.94, 0.88).add(vec3(0, 0.06, 0.12).mul(dusk.oneMinus())));
    const spill = fill.mul(base.rgb.mul(3).add(walls ? 0.13 : 0.33));
    mat.outputNode = vec4(lit.add(spill).add(walls ? base.rgb.mul(bounce) : vec3(0)), base.a);
  }
  return {
    town,
    coast,
    dusk,
    night,
    day,
    bounce,
    illuminate,
    update(time: number, sky: number, tide: number) {
      phase.value = sky;
      seconds.value = time;
      level.value = tide;
    },
    dispose() {
      town.dispose();
      coast.dispose();
    },
  };
}

export type Illumination = ReturnType<typeof illumination>;

const wash = wgslFn(`
fn islandWash(p:vec2f, base:vec3f, shore:f32, ink:vec3f, day:f32, dusk:f32) -> vec3f {
  let field=sin(p.x*.00072+p.y*.0013+ink.r*1.5+2.*sin(p.y*.001+p.x*.0006));
  let streak=sin(p.x*.005+p.y*.034+ink.g*17.+field*6.+1.3*sin(p.x*.018+p.y*.004));
  let band=pow(max(0.,1.-abs(p.x*.00028+p.y*.00017-.14+.17*field)),3.);
  let sky=vec3f(.29,.54,.63)*day+vec3f(.83,.32,.13)*dusk;
  let path=band*(.085+.52*pow(max(0.,streak),8.)*ink.g);
  let deep=base*(.57+ink.b*.39+.04*field+.028*streak);
  let edge=mix(vec3f(.008,.068,.082),vec3f(.055,.381,.323),day);
  return mix(deep,edge,shore*shore*.67)+sky*(path+.009*field+.012);
}`);

export function islandLight(relief: T.Mesh, sea: T.Mesh, grain: T.Texture, light: Illumination) {
  const { coast, day, night, dusk } = light;
  const site = positionWorld.xz;
  const field = texture(coast, site.div(32768).add(0.5));
  const ink = texture(grain, site.div(11900)).rgb;
  const colour = uniform((sea.material as T.MeshBasicMaterial).color);
  const ocean = new T.MeshBasicNodeMaterial();
  ocean.colorNode = wash(site, colour, field.r, ink, day, dusk) as T.Node<'vec3'>;
  sea.material = ocean;
  const land = relief.material as T.MeshLambertNodeMaterial;
  const sunward = smoothstep(0.28, 0.88, field.g);
  const west = sunward.oneMinus().mul(dusk);
  const cover = field.b.mul(0.32).add(west.mul(0.36)).min(0.7);
  const ridge = smoothstep(15, 520, positionWorld.y);
  const blue = vec3(0.018, 0.044, 0.078).mul(cover).mul(day.mul(0.68).add(0.15));
  const gold = ridge
    .mul(dusk)
    .mul(sunward)
    .mul(vec3(0.115, 0.046, 0.011));
  const haze = smoothstep(16500, 35000, cameraPosition.sub(positionWorld).length());
  const slope = output.rgb
    .mul(cover.oneMinus())
    .mul(vec3(1.61, 1.38, 1.04).mul(sunward.mul(1.8).add(0.48)))
    .add(blue)
    .add(gold);
  const horizon = mix(vec3(0.27, 0.48, 0.59), vec3(0.026, 0.065, 0.14), night);
  const local = site.add(vec2(512, 400)).div(1024);
  const edge = local.sub(0.5).abs();
  const lights = texture(light.town, local)
    .a.oneMinus()
    .mul(night)
    .mul(smoothstep(0.47, 0.5, edge.x.max(edge.y)).oneMinus());
  land.outputNode = vec4(mix(slope, horizon, haze.mul(0.065)).add(vec3(1.6, 0.59, 0.11).mul(lights)), 1);
}
