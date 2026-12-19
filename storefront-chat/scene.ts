import * as T from 'three';
import type {
  AnimationKind,
  MaterialKind,
  SignShape,
  StorefrontBuild,
  StorefrontContext,
  StorefrontPart,
} from './spec.ts';

export type MountedStorefrontBuild = {
  root: T.Group;
  build: StorefrontBuild;
  storefront: StorefrontContext;
  visible: boolean;
  setVisible: (visible: boolean) => void;
  update: (seconds: number, phase: number, reducedMotion: boolean) => void;
  dispose: () => void;
};

type AnimatedEntry = {
  target: T.Object3D;
  kind: AnimationKind;
  spd: number;
  amp: number;
  phaseOffset: number;
  baseY: number;
  baseRotY: number;
  baseRotZ: number;
  material?: T.MeshStandardMaterial;
};

type EmissiveEntry = {
  material: T.MeshStandardMaterial;
  baseIntensity: number;
  nightBoost: number;
};

function makePrismGeometry(w: number, h: number, d: number): T.BufferGeometry {
  const shape = new T.Shape();
  shape.moveTo(-w / 2, -h / 2);
  shape.lineTo(w / 2, -h / 2);
  shape.lineTo(0, h / 2);
  shape.closePath();
  const geo = new T.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
  geo.translate(0, 0, -d / 2);
  geo.computeVertexNormals();
  return geo;
}

// Right-triangle wedge rising from front (+z, bottom -h/2) to back (-z, top +h/2).
function makeRampGeometry(w: number, h: number, d: number): T.BufferGeometry {
  const shape = new T.Shape();
  shape.moveTo(-d / 2, -h / 2);
  shape.lineTo(d / 2, -h / 2);
  shape.lineTo(-d / 2, h / 2);
  shape.closePath();
  const geo = new T.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
  geo.translate(0, 0, -w / 2);
  // ExtrudeGeometry builds in XY and extrudes along +Z. Rotate +90° around Y so
  // shape X maps to -Z? Wait: rotateY(-PI/2) maps (x, y, z) -> (-z, y, x):
  // shape X (-d/2 -> +d/2) becomes +Z (-d/2 -> +d/2), extrusion Z becomes X.
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createMaterial(
  color: string,
  kind: MaterialKind,
  opacity: number,
  emissiveEntries: EmissiveEntry[],
): T.MeshStandardMaterial {
  const transparent = opacity < 0.995 || kind === 'glass';
  const mat = new T.MeshStandardMaterial({
    color: new T.Color(color),
    roughness: kind === 'metal' ? 0.34 : kind === 'glass' ? 0.14 : kind === 'wood' ? 0.88 : kind === 'glow' ? 0.3 : 0.78,
    metalness: kind === 'metal' ? 0.68 : kind === 'glass' ? 0.12 : 0.04,
    transparent,
    opacity,
    side: kind === 'glass' ? T.DoubleSide : T.FrontSide,
  });
  if (kind === 'glow') {
    mat.emissive = new T.Color(color);
    mat.emissiveIntensity = 0.75;
    emissiveEntries.push({ material: mat, baseIntensity: 0.65, nightBoost: 1.15 });
  }
  return mat;
}

function createSignTexture(
  text: string,
  bg: string,
  ink: string,
  w: number,
  h: number,
  shape: SignShape,
): T.CanvasTexture | undefined {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return undefined;
  const canvas = document.createElement('canvas');
  const aspect = Math.max(0.4, Math.min(8, w / Math.max(0.05, h)));
  canvas.width = 512;
  canvas.height = Math.max(96, Math.min(512, Math.round(512 / aspect)));
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  const cw = canvas.width;
  const ch = canvas.height;
  ctx.clearRect(0, 0, cw, ch);

  ctx.save();
  if (shape === 'oval' || shape === 'round') {
    ctx.beginPath();
    ctx.ellipse(cw / 2, ch / 2, cw * 0.48, ch * 0.46, 0, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = Math.max(4, ch * 0.045);
    ctx.strokeStyle = ink;
    ctx.stroke();
  } else {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);
    const inset = Math.max(6, Math.min(cw, ch) * 0.06);
    ctx.lineWidth = Math.max(3, Math.min(cw, ch) * 0.03);
    ctx.strokeStyle = ink;
    ctx.strokeRect(inset, inset, cw - inset * 2, ch - inset * 2);
  }

  const fontSize = Math.max(24, Math.min(88, Math.round(ch * 0.48)));
  ctx.font = `700 ${fontSize}px Georgia, serif`;
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const maxWidth = shape === 'rect' ? cw * 0.86 : cw * 0.74;
  const measured = ctx.measureText(text).width;
  if (measured > maxWidth && measured > 0) {
    ctx.translate(cw / 2, ch / 2);
    ctx.scale(maxWidth / measured, 1);
    ctx.fillText(text, 0, 2);
  } else {
    ctx.fillText(text, cw / 2, ch / 2 + 2);
  }
  ctx.restore();

  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function buildSignNode(
  part: Extract<StorefrontPart, { kind: 'sign' }>,
  disposables: { geometries: T.BufferGeometry[]; materials: T.Material[]; textures: T.Texture[] },
  emissiveEntries: EmissiveEntry[],
): { node: T.Object3D; primaryMaterial: T.MeshStandardMaterial } {
  const group = new T.Group();
  const depth = 0.08;
  const boardMat = createMaterial(part.bg, part.material, part.opacity, emissiveEntries);
  disposables.materials.push(boardMat);

  let boardGeo: T.BufferGeometry;
  if (part.shape === 'oval' || part.shape === 'round') {
    const diameter = part.shape === 'round' ? Math.min(part.w, part.h) : 1;
    boardGeo = new T.CylinderGeometry(0.5, 0.5, depth, 24);
    boardGeo.rotateX(Math.PI / 2);
    boardGeo.scale(part.shape === 'round' ? diameter : part.w, part.shape === 'round' ? diameter : part.h, 1);
  } else {
    boardGeo = new T.BoxGeometry(part.w, part.h, depth);
  }
  disposables.geometries.push(boardGeo);

  const board = new T.Mesh(boardGeo, boardMat);
  board.castShadow = true;
  board.receiveShadow = true;
  group.add(board);

  const faceW = part.shape === 'round' ? Math.min(part.w, part.h) : part.w;
  const faceH = part.shape === 'round' ? Math.min(part.w, part.h) : part.h;
  const texture = createSignTexture(part.text, part.bg, part.ink, faceW, faceH, part.shape);
  if (texture) {
    disposables.textures.push(texture);
    const faceGeo = new T.PlaneGeometry(faceW * 0.98, faceH * 0.98);
    disposables.geometries.push(faceGeo);
    const faceMat = new T.MeshStandardMaterial({
      map: texture,
      emissiveMap: texture,
      emissive: new T.Color('#ffffff'),
      emissiveIntensity: 0.28,
      roughness: 0.72,
      metalness: 0.04,
      transparent: part.shape !== 'rect' || part.opacity < 0.995,
      alphaTest: part.shape !== 'rect' ? 0.2 : 0,
      opacity: part.opacity,
    });
    disposables.materials.push(faceMat);
    emissiveEntries.push({ material: faceMat, baseIntensity: 0.24, nightBoost: 0.55 });

    const frontFace = new T.Mesh(faceGeo, faceMat);
    frontFace.position.z = depth / 2 + 0.004;
    group.add(frontFace);

    if (part.side === 'both') {
      const backFace = new T.Mesh(faceGeo, faceMat);
      backFace.position.z = -(depth / 2 + 0.004);
      backFace.rotation.y = Math.PI;
      group.add(backFace);
    }
  }

  return { node: group, primaryMaterial: boardMat };
}

function buildGeometry(part: Exclude<StorefrontPart, { kind: 'sign' }>): T.BufferGeometry {
  switch (part.kind) {
    case 'box':
      return new T.BoxGeometry(part.w, part.h, part.d);
    case 'light': {
      const ratio = Math.max(part.w, part.h, part.d) / Math.max(0.01, Math.min(part.w, part.h, part.d));
      if (ratio < 1.35 && Math.max(part.w, part.h, part.d) <= 0.35) {
        return new T.SphereGeometry(Math.max(part.w, part.h, part.d) * 0.5, 12, 10);
      }
      return new T.BoxGeometry(part.w, part.h, part.d);
    }
    case 'cyl':
      return new T.CylinderGeometry(part.rt, part.r, part.h, part.seg);
    case 'cone':
      return new T.ConeGeometry(part.r, part.h, part.seg);
    case 'sph':
      return new T.SphereGeometry(part.r, 16, 12);
    case 'prism':
      return makePrismGeometry(part.w, part.h, part.d);
    case 'ramp':
      return makeRampGeometry(part.w, part.h, part.d);
    case 'arch':
      return new T.TorusGeometry(part.r, part.t, 10, 24, Math.PI);
    case 'ring':
      return new T.TorusGeometry(part.r, part.t, 10, 24, Math.PI * 2);
  }
}

export function mountStorefrontBuild(
  scene: T.Object3D,
  build: StorefrontBuild,
  storefront: StorefrontContext,
): MountedStorefrontBuild {
  const root = new T.Group();
  root.name = `storefront-build:${storefront.key}`;
  root.position.set(storefront.origin.x, storefront.origin.y, storefront.origin.z);
  root.rotation.y = storefront.yaw;
  root.userData.storefrontBuild = storefront.key;
  root.userData.storefrontBuildTitle = build.title;

  const disposables: { geometries: T.BufferGeometry[]; materials: T.Material[]; textures: T.Texture[] } = {
    geometries: [],
    materials: [],
    textures: [],
  };
  const animated: AnimatedEntry[] = [];
  const emissiveEntries: EmissiveEntry[] = [];

  for (let pIndex = 0; pIndex < build.parts.length; pIndex++) {
    const part = build.parts[pIndex];
    if (part.kind === 'sign') {
      for (let i = 0; i < part.rep; i++) {
        const { node, primaryMaterial } = buildSignNode(part, disposables, emissiveEntries);
        const rx = T.MathUtils.degToRad(part.rx);
        const ry = T.MathUtils.degToRad(part.ry + part.dry * i);
        const rz = T.MathUtils.degToRad(part.rz);
        node.position.set(part.x + part.dx * i, part.y + part.dy * i, part.z + part.dz * i);
        node.rotation.set(rx, ry, rz, 'YXZ');
        node.scale.set(part.sx, part.sy, part.sz);
        root.add(node);
        if (part.anim) {
          animated.push({
            target: node,
            kind: part.anim,
            spd: part.spd,
            amp: part.amp,
            phaseOffset: pIndex * 0.9 + i * 0.55,
            baseY: node.position.y,
            baseRotY: ry,
            baseRotZ: rz,
            material: primaryMaterial,
          });
        }
      }
      continue;
    }

    const geometry = buildGeometry(part);
    disposables.geometries.push(geometry);
    const sharedMat = createMaterial(part.color, part.material, part.opacity, emissiveEntries);
    disposables.materials.push(sharedMat);

    const castsShadow = part.material !== 'glass' && part.material !== 'glow';
    const receivesShadow = part.material !== 'glow';

    for (let i = 0; i < part.rep; i++) {
      // Give pulsing parts their own material instance so waves ripple along a string of lights.
      const mat =
        part.anim === 'pulse' && part.rep > 1
          ? (() => {
              const cloned = sharedMat.clone();
              disposables.materials.push(cloned);
              if (part.material === 'glow') {
                emissiveEntries.push({ material: cloned, baseIntensity: 0.65, nightBoost: 1.15 });
              }
              return cloned;
            })()
          : sharedMat;

      const mesh = new T.Mesh(geometry, mat);
      const rx = T.MathUtils.degToRad(part.rx);
      const ry = T.MathUtils.degToRad(part.ry + part.dry * i);
      const rz = T.MathUtils.degToRad(part.rz);
      mesh.position.set(part.x + part.dx * i, part.y + part.dy * i, part.z + part.dz * i);
      mesh.rotation.set(rx, ry, rz, 'YXZ');
      mesh.scale.set(part.sx, part.sy, part.sz);
      mesh.castShadow = castsShadow;
      mesh.receiveShadow = receivesShadow;
      root.add(mesh);

      if (part.anim) {
        animated.push({
          target: mesh,
          kind: part.anim,
          spd: part.spd,
          amp: part.amp,
          phaseOffset: pIndex * 0.9 + i * 0.55,
          baseY: mesh.position.y,
          baseRotY: ry,
          baseRotZ: rz,
          material: mat,
        });
      }
    }
  }

  scene.add(root);

  const handle: MountedStorefrontBuild = {
    root,
    build,
    storefront,
    visible: true,
    setVisible(visible: boolean) {
      handle.visible = visible;
      root.visible = visible;
    },
    update(seconds: number, phase: number, reducedMotion: boolean) {
      const duskFactor = T.MathUtils.clamp(phase / 2, 0, 1);
      for (const entry of emissiveEntries) {
        entry.material.emissiveIntensity = entry.baseIntensity + duskFactor * entry.nightBoost;
      }
      for (const entry of animated) {
        if (reducedMotion) {
          entry.target.position.y = entry.baseY;
          entry.target.rotation.y = entry.baseRotY;
          entry.target.rotation.z = entry.baseRotZ;
          continue;
        }
        const t = seconds * entry.spd + entry.phaseOffset;
        if (entry.kind === 'sway') {
          entry.target.rotation.z = entry.baseRotZ + Math.sin(t * 1.65) * 0.075 * entry.amp;
        } else if (entry.kind === 'spin') {
          entry.target.rotation.y = entry.baseRotY + seconds * 0.85 * entry.spd;
        } else if (entry.kind === 'bob') {
          entry.target.position.y = entry.baseY + Math.sin(t * 1.85) * 0.085 * entry.amp;
        } else if (entry.kind === 'pulse' && entry.material) {
          const base = 0.65 + duskFactor * 1.15;
          const wave = 0.72 + 0.28 * Math.sin(t * 2.5);
          entry.material.emissiveIntensity = base * (1 - 0.35 * entry.amp + 0.35 * entry.amp * wave);
        }
      }
    },
    dispose() {
      root.removeFromParent();
      for (const geo of disposables.geometries) geo.dispose();
      for (const mat of disposables.materials) mat.dispose();
      for (const tex of disposables.textures) tex.dispose();
    },
  };

  return handle;
}
