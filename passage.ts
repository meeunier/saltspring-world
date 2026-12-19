import * as T from 'three';
import { swell } from './sea.ts';

// Follow the channel just outside the marina fingers. Distances along the track
// are measured from amidships, positive towards the bow.
const route = new T.CatmullRomCurve3(
  [
    [150, 136],
    [129, 86],
    [126, 54],
    [144, 40],
    [168, 66],
    [202, 154],
    [216, 211],
    [198, 229],
    [175, 207],
  ].map(([x, z]) => new T.Vector3(x, 0, z)),
  true,
);
const length = route.getLength();
const speed = (5 * 1852) / 3600;
const fraction = (metres: number) => T.MathUtils.euclideanModulo(metres / length, 1);
const samples = route.getSpacedPoints(120);
export const inPassage = (x: number, z: number) =>
  samples.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 23 ** 2);

function wake() {
  const rows = 120,
    cols = 12;
  const geometry = new T.PlaneGeometry(1, 1, cols, rows);
  const pos = geometry.getAttribute('position') as T.BufferAttribute;
  pos.setUsage(T.DynamicDrawUsage);
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    depthWrite: false,
    transparent: true,
    uniforms: { seconds: { value: 0 }, brightness: { value: 1 } },
    vertexShader: `varying vec2 point;
    void main(){point=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 point;uniform float seconds,brightness;
    float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
    float field(vec2 p){
      vec2 f=fract(p),i=floor(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    void main(){
      float d=(1.-point.y)*58.;
      float w=max(.0,d-13.);
      float x=(point.x-.5)*(8.+w*.68);
      vec2 p=vec2(x,d-seconds*2.572);
      float foam=field(p*2.3)*.52+field(p*6.2)*.27+field(p*20.)*.21;
      float rail=abs(x)-min(2.02,sqrt(d)*.91)-w*.22+(foam-.5)*(.9+w*.055);
      float bow=exp(-abs(rail)*3.)*(1.-smoothstep(1.,10.,d))*.9;
      float waves=exp(-abs(rail)/(.23+.036*w))*.73;
      float wash=exp(-abs(x)/(.88+w*.049))*.88;
      float opacity=(bow+smoothstep(10.,14.,d)*(waves+wash))*(1.-smoothstep(15.,57.,d));
      opacity*=smoothstep(.27,.69,foam)*smoothstep(0.,.8,d);
      gl_FragColor=vec4(mix(vec3(.14,.55,.59),vec3(.96,1.,.99),smoothstep(.29,.72,foam))*brightness,opacity);
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const p = new T.Vector3(),
    tangent = new T.Vector3();
  function update(metres: number, time: number, phase: number, height: typeof swell) {
    material.uniforms.seconds.value = time;
    material.uniforms.brightness.value = 1 - 0.88 * T.MathUtils.smoothstep(phase, 0.45, 2);
    for (let i = 0; i <= rows; i++) {
      const d = (58 * i) / rows;
      const u = fraction(metres + 6.55 - d);
      route.getPointAt(u, p);
      route.getTangentAt(u, tangent);
      for (let j = 0; j <= cols; j++) {
        const offset = (j / cols - 0.5) * (8 + Math.max(0, d - 13) * 0.68);
        const x = p.x + tangent.z * offset,
          z = p.z - tangent.x * offset;
        pos.setXYZ(i * (cols + 1) + j, x, height(x, z, time) + 0.055, z);
      }
    }
    pos.needsUpdate = true;
  }
  return { mesh, update };
}

export function passage(parent: T.Group, proxy: T.Group) {
  const launch = new T.Group();
  launch.name = 'Grand Banks passage';
  launch.rotation.order = 'YXZ';
  launch.userData.movingBoat = {
    id: 'grand-banks-42',
    name: 'Grand Banks 42',
    detail: 'Illustrative passage',
  };
  launch.add(proxy);
  const foam = wake();
  foam.mesh.name = 'Grand Banks wake';
  foam.mesh.userData.ignorePick = true;
  parent.add(launch, foam.mesh);
  const heading = new T.Vector3();
  return (time: number, phase: number, sample = swell) => {
    const metres = time * speed;
    const u = fraction(metres),
      p = launch.position;
    route.getPointAt(u, p);
    route.getTangentAt(u, heading);
    const height = (along: number, across: number) =>
      sample(p.x + along * heading.x + across * heading.z, p.z + along * heading.z - across * heading.x, time);
    p.y = (height(3, 0) + height(-3, 0)) * 0.5;
    launch.rotation.set(
      (height(-4, 0) - height(4, 0)) / 8,
      Math.atan2(heading.x, heading.z),
      (height(0, 1.8) - height(0, -1.8)) / 3.6,
      'YXZ',
    );
    foam.update(metres, time, phase, sample);
    return p;
  };
}
