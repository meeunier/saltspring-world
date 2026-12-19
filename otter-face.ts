import * as T from 'three';
import { finishes } from './gpu/bindings.ts';

// The eyes sit behind the raised lids. Reflect a strip of sky on the
// cornea in view space, so the highlights move as the camera or head turns.
export function face(skin: T.SkinnedMesh) {
  // Draw each lid toward the canthi in bind space. The upper lid travels
  // farther than the lower and rolls outward over the cornea.
  if (!skin.geometry.morphAttributes.position) {
    const positions3D = skin.geometry.attributes.position;
    const lid = new T.BufferAttribute(new Float32Array(positions3D.count * 3), 3);
    for (let i = 0; i < positions3D.count; i++) {
      const x = positions3D.getX(i) - 0.431,
        z = positions3D.getZ(i);
      const y = positions3D.getY(i) - 0.215 + x * 0.16;
      const weight =
        T.MathUtils.smoothstep(Math.abs(z), 0.044, 0.055) *
        (1 - T.MathUtils.smoothstep(Math.abs(x), 0.008, 0.015)) *
        (1 - T.MathUtils.smoothstep(Math.abs(y), 0.006, 0.017));
      lid.setXYZ(i, 0.001 * weight, -y * weight * 0.97, Math.sign(z) * 0.002 * weight);
    }
    skin.geometry.morphAttributes.position = [lid];
    skin.geometry.morphTargetsRelative = true;
  }
  skin.updateMorphTargets();
  const corneas: T.Mesh[] = [];
  function blink(amount: number) {
    skin.morphTargetInfluences![0] = amount;
    for (const eye of corneas) eye.scale.y = 1 - amount * 0.93;
  }
  const head = new T.Group();
  head.matrixAutoUpdate = false;
  const beads = waterBeads(skin.geometry);
  head.add(beads);
  const eyes = new T.MeshStandardMaterial({ roughness: 0.21, color: '#382011' });
  const light = { value: 1 };
  finishes.set(eyes, { type: 'otter-eye', light });
  eyes.onBeforeCompile = (shader) => {
    shader.uniforms.sky = light;
    shader.fragmentShader =
      'uniform float sky;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
     vec3 reflected = reflect(-normalize(vViewPosition), normal);
     float rim=smoothstep(0.1,.75,reflected.y);
     float streak=smoothstep(.0,.3,reflected.y)*(1.-smoothstep(.24,.95,reflected.y));
     float glint=pow(max(0.,dot(reflected,normalize(vec3(.4,.35,.84)))),78.);
     outgoingLight=outgoingLight*.58+sky*vec3(.75,.85,1.)*(rim*.034+streak*.036+glint*.64);
     #include <opaque_fragment>`,
      );
  };
  const globe = new T.SphereGeometry(0.014, 28, 20);
  const positions: number[] = [],
    tints: number[] = [],
    indices: number[] = [];
  // Slightly curved, tapered vibrissae with fine pale tips and dark roots.
  for (const sign of [-1, 1]) {
    const eye = new T.Mesh(globe, eyes);
    eye.position.set(0.425, 0.216, sign * 0.0555);
    head.add(eye);
    corneas.push(eye);
    for (let j = 0; j < 32; j++) {
      const brow = j >= 28,
        row = Math.floor(j / 7),
        a = j % 7;
      const reach = (brow ? 0.26 : 1) * (0.042 + 0.058 * (0.5 + 0.5 * Math.sin(j * 42 + sign)));
      const start = brow
        ? new T.Vector3(0.42 + 0.004 * a, 0.235, sign * 0.059)
        : new T.Vector3(0.487 - 0.005 * a, 0.184 - 0.0062 * row, sign * (0.045 + 0.002 * a - 0.002 * row));
      const end = start
        .clone()
        .add(
          new T.Vector3(
            0.033 - 0.012 * a,
            brow ? 0.053 : -0.02 * row - 0.006 * a + 0.018 * Math.sin(j * 8),
            sign * reach,
          ),
        );
      const control = start.clone().lerp(end, 0.51);
      control.x += 0.017;
      control.y += 0.013;
      const curve = new T.QuadraticBezierCurve3(start, control, end);
      const base = positions.length / 3;
      for (let i = 0; i <= 9; i++) {
        const p = curve.getPoint(i / 9);
        const radius = (brow ? 0.00028 : 0.00041) * (1 - (0.94 * i) / 9);
        for (let k = 0; k < 3; k++) {
          const theta = (k * 2 * Math.PI) / 3;
          positions.push(p.x + Math.cos(theta) * radius, p.y + Math.sin(theta) * radius, p.z);
          const c = (0.53 + 0.16 * Math.sin(j * 92)) * (i === 0 ? 0.18 : 1);
          tints.push(c, c * 0.88, c * 0.72);
          const v = base + 3 * i + k,
            w = base + 3 * i + ((k + 1) % 3);
          if (i) indices.push(v - 3, w - 3, v, v, w - 3, w);
        }
      }
    }
  }
  const strands = new T.BufferGeometry();
  strands.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  strands.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
  strands.setIndex(indices);
  strands.computeVertexNormals();
  head.add(
    new T.Mesh(
      strands,
      new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.69 }),
    ),
  );
  function damp(wet: number, close: boolean) {
    beads.visible = close && wet > 0.25;
    if (beads.visible) beads.material.opacity = 0.82 * T.MathUtils.smoothstep(wet, 0.25, 1);
  }
  return { head, light, blink, damp };
}

// Pin millimetre-scale beads to the short hair on the brow and whisker pads.
// The face is rigidly weighted to the skull outside the eyelid margins.
function waterBeads(g: T.BufferGeometry) {
  const material = new T.MeshStandardMaterial({
    transparent: true,
    depthWrite: false,
    roughness: 0.16,
    color: 0x382d21,
  });
  finishes.set(material, { type: 'otter-drop' });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 ray=reflect(-normalize(vViewPosition),normal);
      float sky=smoothstep(.03,.32,(vec4(ray,0.)*viewMatrix).y);
      outgoingLight+=vec3(.51,.72,.9)*sky*min(1.,ambientLightColor.r+irradiance.g*.3);
      #include <opaque_fragment>`,
    );
  };
  const drops = new T.InstancedMesh(new T.SphereGeometry(1, 7, 5), material, 380);
  const { position, normal } = g.attributes;
  const pose = new T.Object3D(),
    n = new T.Vector3();
  let count = 0;
  for (let i = 0; i < position.count && count < drops.instanceMatrix.count; i++) {
    const p = pose.position.fromBufferAttribute(position, i);
    if (p.x < 0.345 || p.y < 0.154 || p.x > 0.484 || Math.hypot(p.x - 0.431, p.y - 0.216) < 0.021) continue;
    if ((i * 0.61803399) % 1 > 0.065) continue;
    const size = 0.00041 + 0.00123 * ((i * 0.38147) % 1) ** 3;
    n.fromBufferAttribute(normal, i);
    p.addScaledVector(n, 0.0013 + size * 0.76);
    pose.scale.set(size, size * 1.13, size);
    pose.updateMatrix();
    drops.setMatrixAt(count++, pose.matrix);
  }
  drops.count = count;
  drops.name = 'Water beads';
  return drops;
}
