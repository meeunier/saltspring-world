import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { taxiway } from './moorings';

export { buoyPoint } from './moorings';

// Two faces, with PRIV running down each side. The references show a
// Vancouver operator address, so omit that from the Ganges illustration.
function markings() {
  const sheet = document.createElement('canvas');
  sheet.width = 1024;
  sheet.height = 768;
  const c = sheet.getContext('2d')!;
  c.fillStyle = '#f8f7f1';
  c.fillRect(0, 0, 1024, 768);
  c.fillStyle = c.strokeStyle = '#bd2424';
  c.fillRect(0, 64, 1024, 48);
  c.fillRect(0, 366, 1024, 48);
  c.textAlign = 'center';
  c.fillStyle = '#18212a';
  c.lineWidth = 20;
  for (const x of [256, 768]) {
    c.beginPath();
    c.arc(x, 239, 116, 0, Math.PI * 2);
    c.stroke();
    c.font = '900 40px Arial';
    c.fillText('MAX', x, 189);
    c.fillText('KTS', x, 326);
    c.font = '900 110px Arial';
    c.fillText('5', x, 279);
    c.font = 'bold 42px Arial';
    for (const [i, ch] of [...'PRIV'].entries()) c.fillText(ch, x + 256, 173 + 55 * i);
  }
  for (const [i, ch] of [...'PRIV'].entries()) c.fillText(ch, 0, 173 + 55 * i);
  const map = new T.CanvasTexture(sheet);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function floatShape() {
  const pieces: T.BufferGeometry[] = [];
  function part(shape: T.BufferGeometry, color: string) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    const tint = new T.Color(color);
    const count = geometry.getAttribute('position').count;
    const colors = new T.BufferAttribute(new Float32Array(count * 3), 3);
    for (let i = 0; i < count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
    geometry.setAttribute('color', colors);
    pieces.push(geometry);
  }
  const shell = '#eeeFEb',
    metal = '#81786d';
  const lathe = (section: number[][], color: string) =>
    part(
      new T.LatheGeometry(
        section.map(([r, y]) => new T.Vector2(r, y)),
        36,
      ),
      color,
    );
  lathe(
    [
      [0, -0.22],
      [0.403, -0.22],
      [0.422, -0.05],
      [0.422, 0.02],
      [0.418, 0.025],
      [0.422, 0.031],
      [0.422, 0.13],
      [0.417, 0.135],
      [0.422, 0.14],
      [0.422, 0.24],
      [0.417, 0.245],
      [0.422, 0.25],
      [0.422, 0.34],
      [0.414, 0.357],
      [0.382, 0.364],
      [0, 0.364],
    ],
    shell,
  );
  lathe(
    [
      [0.42, -0.15],
      [0.425, -0.06],
      [0.424, 0.008],
    ],
    '#495958',
  );
  lathe(
    [
      [0.24, 0.363],
      [0.24, 0.382],
      [0.205, 0.39],
    ],
    '#494946',
  );
  lathe(
    [
      [0.232, 0.38],
      [0.234, 0.41],
      [0.223, 0.431],
      [0.182, 0.576],
      [0.169, 0.808],
      [0.169, 0.89],
    ],
    shell,
  );
  lathe(
    [
      [0.168, 1.688],
      [0.172, 1.696],
      [0.167, 1.713],
      [0.144, 1.727],
      [0.086, 1.735],
      [0, 1.738],
    ],
    shell,
  );
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const fin = new T.Shape();
    fin.moveTo(0.158, 0.403);
    fin.lineTo(0.248, 0.41);
    fin.lineTo(0.191, 0.765);
    fin.lineTo(0.163, 0.769);
    part(
      new T.ExtrudeGeometry(fin, { depth: 0.039, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 })
        .translate(0, 0, -0.0195)
        .rotateY(a),
      shell,
    );
    part(new T.CylinderGeometry(0.009, 0.009, 0.016, 6).translate(0.218, 0.427, 0).rotateY(a + 0.54), metal);
  }
  for (const side of [-1, 1]) {
    const lug = new T.Shape();
    lug.moveTo(-0.087, 0);
    lug.lineTo(0.087, 0);
    lug.lineTo(0.055, 0.141);
    lug.lineTo(-0.055, 0.141);
    const hole = new T.Path();
    hole.absarc(0, 0.073, 0.046, 0, Math.PI * 2, true);
    lug.holes.push(hole);
    part(
      new T.ExtrudeGeometry(lug, {
        depth: 0.019,
        curveSegments: 10,
        bevelSize: 0.004,
        bevelThickness: 0.003,
        bevelSegments: 1,
      })
        .rotateY(Math.PI / 2)
        .translate(-0.01, 0.365, side * 0.302),
      metal,
    );
  }
  return mergeGeometries(pieces);
}

export function taxiwayBuoys(floats: T.Group) {
  const marks = [...taxiway.northeast, ...taxiway.southwest];
  const base = new T.InstancedMesh(
    floatShape(),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.63 }),
    marks.length,
  );
  const drum = new T.InstancedMesh(
    new T.CylinderGeometry(0.169, 0.169, 0.81, 36, 1, true).translate(0, 1.29, 0),
    new T.MeshStandardMaterial({ map: markings(), roughness: 0.61 }),
    marks.length,
  );
  base.name = 'Floatplane taxiway';
  drum.instanceMatrix = base.instanceMatrix;
  base.frustumCulled = drum.frustumCulled = false;
  floats.add(base, drum);
  const pose = new T.Object3D();
  return (camera: T.PerspectiveCamera) => {
    const pixel = 2 / (camera.projectionMatrix.elements[5] * innerHeight);
    for (const [i, [x, z]] of marks.entries()) {
      pose.position.set(x, 0, z);
      const distance = Math.hypot(
        camera.position.x - x,
        camera.position.y - floats.position.y,
        camera.position.z - z,
      );
      // Keep the photographed proportions even when enlarged in the overview.
      pose.scale.setScalar(T.MathUtils.clamp(distance * pixel * 4.8, 1, 5.2));
      pose.rotation.y = -0.34 - Math.PI / 2 + 0.16 * Math.sin(i * 8);
      pose.updateMatrix();
      base.setMatrixAt(i, pose.matrix);
    }
    base.instanceMatrix.needsUpdate = true;
  };
}
