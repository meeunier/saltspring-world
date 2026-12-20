import * as T from 'three';
import { fraction, route, speed } from './track.ts';

// An illustrative boat wake. Each past position emits a spreading circle.
// The outer edge of their union follows turns and keeps travelling after
// the boat has passed. Sample more densely near the bow.
const count = 40;
const travel = 1.04; // metres per second across still water
const k = 1.32; // radians per metre
const amplitude = .17;
// The radii and the overlap between the two bands never change. Limit
// both CPU and shader loops to their original rings, in their original order.
const radii = Array.from({ length: count }, (_, i) => {
  const u = i / (count - 1);
  return 62 * u * (.28 + .72 * u);
});
const olderStart = radii.findIndex(r => r >= 18);
const freshEnd = radii.findIndex(r => r > 33);

export function launchWake() {
  const rings = Array.from({ length: count }, () => new T.Vector3());
  const point = new T.Vector3();
  const bounds = new T.Vector4();
  let last = NaN;
  function advance(time: number) {
    if (time === last) return;
    last = time;
    bounds.set(Infinity, Infinity, -Infinity, -Infinity);
    for (let i = 0; i < count; i++) {
      const radius = radii[i];
      route.getPointAt(fraction((time - radius / travel) * speed + 4.9), point);
      rings[i].set(point.x, point.z, radius);
      const reach = radius + 2;
      bounds.x = Math.min(bounds.x, point.x - reach);
      bounds.y = Math.min(bounds.y, point.z - reach);
      bounds.z = Math.max(bounds.z, point.x + reach);
      bounds.w = Math.max(bounds.w, point.z + reach);
    }
  }

  // After a U-turn the bow can cross an older wave. Blend two overlapping
  // lengths of the track so the older front cannot erase the fresh wake.
  function band(x: number, z: number, older: boolean) {
    let edge = 2, radius = 0;
    const end = older ? count : freshEnd;
    for (let i = older ? olderStart : 0; i < end; i++) {
      const ring = rings[i];
      const dx = x - ring.x, dz = z - ring.y;
      const offset = Math.sqrt(dx * dx + dz * dz) - ring.z;
      if (offset < edge) {
        edge = offset;
        radius = ring.z;
      }
    }
    if (edge >= 1.6 || edge <= -14) return 0;
    const smooth = T.MathUtils.smoothstep;
    const strength = smooth(radius, 0, 2) * (1 - smooth(radius, 5, 60));
    const packet = smooth(edge, -14, 0) * (1 - smooth(edge, 0, 1.6));
    const blend = smooth(radius, 19, 31);
    return amplitude * strength * packet * Math.cos(k * edge) * (older ? blend : 1 - blend);
  }
  function height(x: number, z: number, t: number) {
    advance(t);
    if (x < bounds.x || z < bounds.y || x > bounds.z || z > bounds.w) return 0;
    return band(x, z, false) + band(x, z, true);
  }
  return { rings, bounds, advance, height };
}

// Keep the crest profile in sync with height() above. The horizontal
// gradient bends reflections and the positive crests catch broken foam.
export const wakeVertex = `
  uniform vec3 rings[${count}];
  uniform vec4 wakeBounds;
  uniform bool interactions;
  varying float crestFoam;
  void wakeBand(vec2 p, float lift, float seconds, bool older, inout vec4 chop) {
    float edge=2., radius=0.;
    vec2 normal=vec2(0.);
    int end=older ? ${count} : ${freshEnd};
    for (int i=older ? ${olderStart} : 0; i<end; i++) {
      vec2 delta=p-rings[i].xy;
      float r=length(delta);
      float offset=r-rings[i].z;
      if (offset<edge) {
        edge=offset;
        radius=rings[i].z;
        normal=delta/max(.01,r);
      }
    }
    if (edge>=1.6 || edge<=-14.) return;
    float strength=smoothstep(0.,2.,radius)*(1.-smoothstep(5.,60.,radius));
    float packet=smoothstep(-14.,0.,edge)*(1.-smoothstep(0.,1.6,edge));
    float blend=smoothstep(19.,31.,radius);
    float wave=lift*strength*packet*(older ? blend : 1.-blend);
    float phase=${k}*edge;
    chop.z+=${amplitude}*wave*cos(phase);
    chop.xy-=normal*(${amplitude * k}*wave*sin(phase));
    // Short breaking sections give way to unbroken ripples farther aft.
    float breaking=.75+.25*sin(dot(p,vec2(.73,.39))+seconds*1.1+chop.z*5.);
    crestFoam+=wave*max(0.,cos(phase))*breaking*mix(.49,1.,smoothstep(-6.,-1.,edge));
  }
  void applyWake(vec2 p, float lift, float seconds, inout vec4 chop) {
    crestFoam=0.;
    if (!interactions || lift<=0. || any(lessThan(p,wakeBounds.xy)) || any(greaterThan(p,wakeBounds.zw))) return;
    wakeBand(p,lift,seconds,false,chop);
    wakeBand(p,lift,seconds,true,chop);
  }
`;
