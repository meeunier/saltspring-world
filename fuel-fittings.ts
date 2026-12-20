import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function fittings(group: T.Object3D, sky: T.CubeTexture) {
  const hardware: T.BufferGeometry[] = [];
  const rubber: T.BufferGeometry[] = [];
  const rounded = (x: number, y: number, z: number, w: number, h: number, d: number, r = 0.004) =>
    new RoundedBoxGeometry(w, h, d, 1, r).translate(x, y, z);
  for (const s of [-1, 1]) {
    // Threaded outlet, swivel nut and strain relief on the outside of the cabinet.
    for (const [x, r, w, n] of [
      [1.071, 0.086, 0.022, 24],
      [1.094, 0.054, 0.041, 12],
      [1.128, 0.064, 0.043, 6],
      [1.162, 0.048, 0.032, 18],
      [1.19, 0.042, 0.018, 18],
    ]) {
      hardware.push(
        new T.CylinderGeometry(r, r, w, n)
          .rotateZ(Math.PI / 2)
          .translate(s * x, 2.12, -0.019)
          .toNonIndexed(),
      );
    }
    for (let j = 0; j < 5; j++) {
      rubber.push(
        new T.CylinderGeometry(0.039, 0.039, 0.013, 16)
          .rotateZ(Math.PI / 2 - 0.24 * s)
          .translate(s * (1.21 + j * 0.021), 2.096 - j * 0.005, -0.036 - j * 0.004)
          .toNonIndexed(),
      );
    }
    // Side inspection door, folded seams and louvres.
    rubber.push(rounded(s * 1.023, 1.42, 0, 0.009, 0.55, 0.57));
    hardware.push(rounded(s * 1.03, 1.42, 0, 0.01, 0.537, 0.555));
    for (let j = 0; j < 7; j++) {
      rubber.push(rounded(s * 1.036, 1.23 + j * 0.045, 0, 0.01, 0.022, 0.357));
      hardware.push(rounded(s * 1.044, 1.242 + j * 0.045, 0, 0.018, 0.009, 0.363));
    }
    for (const z of [-0.246, 0.246])
      for (const y of [1.18, 1.655])
        hardware.push(
          new T.CylinderGeometry(0.014, 0.014, 0.012, 6)
            .rotateZ(Math.PI / 2)
            .translate(s * 1.041, y, z)
            .toNonIndexed(),
        );
    // Reinforced lip and traction ridges on the spill tray.
    hardware.push(rounded(s * 1.368, 0.807, 0, 0.035, 0.19, 1.064));
    for (let i = 0; i < 12; i++)
      hardware.push(rounded(s * 1.198, 0.906, -0.451 + i * 0.081, 0.262, 0.009, 0.027));
    for (const y of [0.744, 0.865]) hardware.push(rounded(s * 0.99, y, 0.522, 0.672, 0.009, 0.017));
    for (const y of [1.012, 1.049, 1.312])
      hardware.push(
        new T.CylinderGeometry(0.061, 0.061, 0.012, 24).translate(s * 1.955, y, 0.08).toNonIndexed(),
      );
    // Mounting rails and the lip of the light over the meter.
    rubber.push(rounded(0.553 * s, 2.323, 0.394, 1.043, 0.044, 0.093));
    hardware.push(rounded(0.553 * s, 2.346, 0.42, 1.048, 0.012, 0.087));
    hardware.push(rounded(0.553 * s, 1.831, 0.384, 0.974, 0.012, 0.011));
    hardware.push(rounded(0.553 * s, 0.91, 0.369, 0.962, 0.014, 0.021));
    for (const dx of [-0.416, 0.416]) {
      hardware.push(rounded(0.553 * s + dx, 1.506, 0.37, 0.009, 0.282, 0.013));
    }
  }
  const metal = new T.Mesh(
    mergeGeometries(hardware),
    new T.MeshStandardMaterial({
      color: 0xd0d0c7,
      metalness: 0.83,
      roughness: 0.29,
      envMap: sky,
      envMapIntensity: 0.69,
    }),
  );
  const seals = new T.Mesh(
    mergeGeometries(rubber),
    new T.MeshStandardMaterial({ color: 0x181f21, roughness: 0.61 }),
  );
  metal.receiveShadow = seals.receiveShadow = true;
  group.add(metal, seals);
}

export function lamps(group: T.Object3D) {
  // Additive halos are local to the luminous strips. Occluding geometry still wins the depth test.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!;
  const glow = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  glow.addColorStop(0, '#fff');
  glow.addColorStop(0.23, 'rgba(255,255,255,.52)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = glow;
  c.fillRect(0, 0, 128, 128);
  const map = new T.CanvasTexture(canvas);
  const material = new T.MeshBasicMaterial({
    map,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    color: 0xffd194,
    opacity: 0.27,
  });
  const planes: T.BufferGeometry[] = [];
  function halo(x: number, y: number, z: number, w: number, h: number) {
    planes.push(new T.PlaneGeometry(w, h).translate(x, y, z));
  }
  for (const s of [-1, 1]) {
    halo(0.553 * s, 2.283, 0.464, 1.45, 0.286);

    halo(4.065 + s * 2.105, 2.78, -3.432, 0.98, 0.97);
  }
  halo(4.08, 2.895, -3.56, 4.72, 0.91);
  const bloom = new T.Mesh(mergeGeometries(planes), material);
  bloom.userData.ignorePick = true;
  group.add(bloom);
  const tubes: T.BufferGeometry[] = [];
  for (const s of [-1, 1]) tubes.push(new T.PlaneGeometry(0.875, 0.019).translate(s * 0.553, 2.288, 0.447));
  tubes.push(new T.PlaneGeometry(3.16, 0.041).translate(4.08, 2.9, -3.628));
  group.add(new T.Mesh(mergeGeometries(tubes), new T.MeshBasicMaterial({ color: 0xfff2cc })));
}

// A flaked dock line runs from the left cleat to the coil. The braid follows
// the tube UVs so the strands turn with the line rather than the camera.
export function dockLine(group: T.Object3D) {
  const points: T.Vector3[] = [];
  for (let i = 0; i <= 240; i++) {
    const a = (i * Math.PI) / 20,
      r = 0.112 + i * 0.00073;
    points.push(new T.Vector3(-2.39 + Math.cos(a) * r, 0.723, -Math.sin(a) * r + 0.78));
  }
  points.push(
    new T.Vector3(-2.069, 0.723, 0.59),
    new T.Vector3(-1.91, 0.723, 0.69),
    new T.Vector3(-1.82, 0.725, 1.42),
    new T.Vector3(-1.6, 0.747, 1.79),
  );
  for (let j = 0; j < 42; j++) {
    const a = -Math.PI * 0.8 + (j * Math.PI) / 10;
    points.push(new T.Vector3(-1.4 + 0.202 * Math.cos(a), 0.738 + j * 0.00154, 1.88 + 0.087 * Math.sin(a)));
  }
  const path = new T.CatmullRomCurve3(points);
  const cord = new T.TubeGeometry(path, 620, 0.0135, 8);
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#c6af86';
  c.fillRect(0, 0, 128, 128);
  for (let i = -3; i < 7; i++) {
    c.beginPath();
    c.moveTo(i * 32, 0);
    c.lineTo(i * 32 - 96, 128);
    c.lineWidth = 8;
    c.strokeStyle = '#725d46';
    c.stroke();
    c.lineWidth = 3;
    c.strokeStyle = '#f7deb0';
    c.stroke();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = T.RepeatWrapping;
  map.repeat.x = path.getLength() / 0.084;
  const line = new T.Mesh(
    cord,
    new T.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.001, roughness: 0.92 }),
  );
  line.castShadow = line.receiveShadow = true;
  group.add(line);
}
