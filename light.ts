import { finishes } from './gpu/bindings.ts';
import * as T from 'three';
import type { Wake } from './otter-wake';
import { seascape } from './sea';
import { bulbs } from './model';
import { skies as presets, type Look } from './studio/look';
import { leanShading } from './lighting/shading';

leanShading();

export function lighting(
  scene: T.Scene,
  renderer: T.WebGLRenderer,
  terrain: { heights: Int16Array; n: number },
  waves: T.Texture,
  wakes: Wake[],
) {
  const sky = new T.Mesh(
    new T.SphereGeometry(60000, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        coverage: { value: 0 },
        strength: { value: 1 },
        horizon: { value: new T.Color() },
        zenith: { value: new T.Color() },
        sun: { value: new T.Vector3() },
        glow: { value: new T.Color() },
      },
      vertexShader: `varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform float coverage,strength; uniform vec3 horizon,zenith,sun,glow; varying vec3 ray;
    float hash(vec2 p){p=fract(p*vec2(.1031,.1127));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*37.);}
    float field(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    float heap(vec2 p){
      p+=(vec2(field(p*1.7),field(p*1.7+9.2))-.5)*.42;
      mat2 turn=mat2(.8,.6,-.6,.8);
      float sum=0.,size=.52;
      for(int i=0;i<6;i++){sum+=size*field(p);p=turn*p*2.17+4.3;size*=.48;}
      return sum;
    }
    void main(){
      vec3 dir=normalize(ray);
      float d=max(0.,dot(dir,sun));
      // Haze is brightest along the horizon and around the sun.
      float up=max(0.,dir.y);
      vec3 rgb=mix(horizon,zenith,1.-exp(-up*3.1));
      rgb=mix(rgb,horizon*1.06,.55*exp(-up*11.));
      rgb+=glow*strength*(.10*pow(d,5.)+.34*pow(d,32.)+1.4*pow(d,500.)+2.*smoothstep(.99984,.99992,d));
      // A broken deck of fair-weather cumulus. Compare the depth of cloud here
      // with the depth towards the sun to light one side of each heap.
      // Each comparison is costly, so leave out clear sky and the horizon.
      float low=smoothstep(.012,.13,dir.y);
      if(low>0.){
        vec2 p=dir.xz/(max(0.,dir.y)+.075)*1.05+vec2(3.1,1.7);
        float here=heap(p);
        float bank=smoothstep(.50,.66,here+coverage)*low;
        if(bank>0.){
          float towards=heap(p+normalize(sun.xz+vec2(.0001))*.17);
          float thick=smoothstep(.52,.86,here+coverage);
          float lit=clamp(.62+(here-towards)*3.6-.42*thick,0.,1.);
          vec3 base=mix(horizon*.70,zenith,.16);
          vec3 vapour=mix(base,mix(horizon,glow,.36)*1.2,lit);
          vapour+=glow*strength*.35*pow(d,9.)*(1.-thick);
          // Distant heaps sink into the haze.
          vapour=mix(horizon,vapour,smoothstep(.0,.2,dir.y)*.85+.15);
          rgb=mix(rgb,vapour,bank*.94);
        }
      }
      gl_FragColor=vec4(rgb,1.);
      #include <colorspace_fragment>
    }`,
    }),
  );
  const fog = (scene.fog = new T.FogExp2('#dae4eb', 0.00075));
  const sun = new T.DirectionalLight();
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -500, right: 500, top: 490, bottom: -490, near: 10, far: 1800 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00019;
  sun.shadow.normalBias = 0.22;
  sun.target.position.set(14, 0, 228);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  const ambient = new T.HemisphereLight(0xffffff, 0x9ba398, 1.7);
  const sea = seascape(terrain.heights, terrain.n, waves, wakes);
  const reflect = sea.onBeforeRender;
  // The reflection texture is projected from world space. Reuse it
  // between samples while keeping Fresnel and the ripples at frame rate.
  const reflectedPose = new T.Matrix4(),
    reflectedLens = new T.Matrix4();
  let reflectedAt = -Infinity,
    reflectedLevel = NaN,
    reflectedSun = NaN,
    previousSeconds = NaN;
  sea.onBeforeRender = function (...args) {
    const camera = args[2];
    const changed =
      !reflectedPose.equals(camera.matrixWorld) ||
      !reflectedLens.equals(camera.projectionMatrix) ||
      reflectedLevel !== sea.position.y ||
      reflectedSun !== sun.intensity;
    const seconds = u.seconds.value;
    const paused = previousSeconds === seconds;
    previousSeconds = seconds;
    if (
      !sea.userData.refreshReflection &&
      !sea.userData.otterMirror && seconds >= reflectedAt &&
      seconds - reflectedAt < (changed ? 0.075 : 0.22) &&
      !(changed && (paused || seconds === 0))
    ) {
      u.eye.value.setFromMatrixPosition(camera.matrixWorld);
      return;
    }
    reflectedAt = seconds;
    reflectedPose.copy(camera.matrixWorld);
    reflectedLens.copy(camera.projectionMatrix);
    reflectedLevel = sea.position.y;
    reflectedSun = sun.intensity;
    const world = sea.matrixWorld.elements;
    const y = world[13];
    world[13] += sea.userData.otterMirror ?? 0;
    try {
      reflect.apply(this, args);
    } finally {
      world[13] = y;
    }
  };
  sea.receiveShadow = true;
  // Draw solid land and buildings first so hidden water and sky fragments
  // can fail the depth test before the wave and cloud calculations.
  sea.renderOrder = 2;
  sky.renderOrder = 3;
  sea.rotation.x = -Math.PI / 2;
  sea.userData.tideAnchored = true;
  sea.userData.pickSurface = 'water';
  sky.userData.ignorePick = true;
  const u = sea.material.uniforms;
  u.size.value = 2.7;
  scene.add(sky, sea, sun, sun.target, ambient);
  const halo = new T.PointsMaterial({
    size: 8,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    color: 0xffaa48,
  });
  const lights = new T.Points(new T.BufferGeometry(), halo);
  lights.userData.ignorePick = true;
  const positions: number[] = [];
  scene.add(lights);
  finishes.set(halo, { type: 'halo' });
  halo.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float glow = max(0.,1.-length(gl_PointCoord-.5)*2.);
      diffuseColor.a *= pow(glow,3.) + 1.5*pow(glow,18.);
      #include <opaque_fragment>
    `,
    );
  };
  const direction = new T.Vector3();
  let previousLook: Look | undefined;
  // Use the same shadow budget for the counter and hose details up close.
  let shadowArea = 'wide';
  const reflectedLight = new T.PointLight(0xffecd2, 0, 30);
  const porchLight = new T.PointLight(0xffc581, 0, 8);
  scene.add(reflectedLight, porchLight);
  return (
    time: number,
    level: number,
    phase: number,
    radius: number,
    closeDock: boolean,
    shore?: { x: number; y: number; z: number },
    followStop = false,
    shadowCenter?: { x: number; z: number },
    look?: Look,
  ) => {
    if (look !== previousLook) {
      reflectedAt = -Infinity;
      renderer.shadowMap.needsUpdate = true;
      previousLook = look;
    }
    // Move the shadow map in steps during pans. Keep the local lights at
    // their original buildings, independent of the camera target.
    const snap = (v: number) => Math.round(v / 16) * 16;
    const center = shore && shadowCenter
      ? { x: snap(shadowCenter.x), y: shore.y, z: snap(shadowCenter.z) }
      : followStop ? shore : undefined;
    const area = center
      ? [center.x, center.y, center.z, radius > 126].join()
      : shore ? 'marina' : closeDock ? 'fuel' : radius > 900 ? 'aerial' : 'wide';
    if (area !== shadowArea) {
      shadowArea = area;
      const size = shore ? (center && radius > 126 ? 215 : 68) : closeDock ? 49 : area === 'aerial' ? 900 : 500;
      Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.normalBias = closeDock || shore ? 0.016 : 0.22;
      sun.shadow.bias = closeDock || shore ? -0.000026 : -0.00019;
      if (center) sun.target.position.set(center.x, center.y, center.z);
      else if (shore) sun.target.position.set(-100, 5, -172);
      else sun.target.position.set(closeDock ? -6 : 14, 0, closeDock ? 259 : 228);
      renderer.shadowMap.needsUpdate = true;
    }
    reflectedLight.position.set(1, level + 6, 255);
    reflectedLight.intensity = closeDock ? T.MathUtils.lerp(98, 21, phase / 2) : 0;
    porchLight.position.set(-8, level + 3.31, 255.4);
    porchLight.intensity = closeDock ? 3 + phase * 3 : 0;

    if (shore && !followStop && radius >= 64) {
      reflectedLight.position.set(-89.55, 8.3, -151.4);
      reflectedLight.intensity = 8 + phase * 31;
      porchLight.position.set(-75, 7.5, -164);
      porchLight.intensity = 6 + phase * 20;
    } else if (shore) {
      if (followStop) reflectedLight.position.set(shore.x - 3, shore.y + 6, shore.z - 5);
      else reflectedLight.position.set(shore.x + 3, shore.y + 3, shore.z + 5);
      reflectedLight.intensity = 42;
      if (followStop) porchLight.position.set(shore.x, shore.y - 1.1, shore.z + 2.4);
      else porchLight.position.set(shore.x, shore.y + 0.6, shore.z + 1.4);
      porchLight.intensity = phase * 4;
    }
    const a = presets[Math.floor(phase)],
      b = presets[Math.ceil(phase)],
      t = phase % 1;
    const color = (i: 0 | 1 | 2 | 3 | 4 | 5) => new T.Color(a[i]).lerp(new T.Color(b[i]), t);
    const value = (i: 6 | 7 | 8) => T.MathUtils.lerp(a[i], b[i], t);
    if (!positions.length) {
      scene.traverse((obj) => {
        if (
          obj instanceof T.InstancedMesh &&
          obj.material === bulbs &&
          obj.parent?.name === 'floating docks'
        ) {
          const matrix = new T.Matrix4();
          // Aerial LOD can hide every pedestal on the first frame. Read the
          // complete, static instance buffer once for both renderers.
          for (let i = 0; i < obj.instanceMatrix.count; i++) {
            obj.getMatrixAt(i, matrix);
            const [x, y, z] = matrix.elements.slice(12);
            if (Math.hypot(x, z) < 220) positions.push(x, y + 0.27, z);
          }
        }
      });
      lights.geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    }
    lights.position.y = level;
    direction.set(-0.82, look?.elevation ?? value(8), 0.59).normalize();
    if (look?.rotation) direction.applyAxisAngle(T.Object3D.DEFAULT_UP, T.MathUtils.degToRad(look.rotation));
    sun.position.copy(direction).multiplyScalar(915).add(sun.target.position);
    fog.color.copy(look ? new T.Color(look.horizon) : color(0));
    // Separate successive ridges in the aerial view without washing out the docks.
    fog.density = Math.min(0.00015, 0.16 / radius) +
      0.000415 * (1 - T.MathUtils.smoothstep(radius, 200, 1300));
    fog.density *= look?.haze ?? 1;
    sky.material.uniforms.coverage.value = look?.clouds ?? 0;
    sky.material.uniforms.strength.value = look?.glow ?? 1;
    sky.material.uniforms.horizon.value.copy(fog.color);
    sky.material.uniforms.zenith.value.copy(look ? new T.Color(look.zenith) : color(1));
    sky.material.uniforms.sun.value.copy(direction);
    sun.color.copy(look ? new T.Color(look.sunlight) : color(3));
    sky.material.uniforms.glow.value.copy(sun.color);
    halo.opacity = 0.84 * Math.pow(phase / 2, 1.65);
    sun.intensity = look?.sun ?? value(6);
    ambient.color.copy(look ? new T.Color(look.skylight) : color(4));
    ambient.intensity = (look?.ambient ?? value(7)) * (shore && followStop ? 1.37 : 1);
    bulbs.color.copy(look ? new T.Color(look.lamps) : color(5));
    u.waterColor.value.copy(look ? new T.Color(look.water) : color(2));
    u.sunColor.value.copy(sun.color).multiplyScalar(sun.intensity * 0.53 * (look?.sparkle ?? 1));
    u.reflections.value = look?.reflections ?? 1;
    u.ripples.value = look?.ripples ?? 1;
    u.sunDirection.value.copy(direction);
    u.time.value = time * 0.42;
    u.seconds.value = time;
    u.daylight.value = 1 - T.MathUtils.smoothstep(phase, 0, 1.6);
    sea.position.y = level;
    return direction;
  };
}
