import { finishes } from '../gpu/bindings.ts';
import * as T from 'three';
import { bulbs } from '../model';
import { fronts } from './layout';

// Keep the original footprint, window spacing and height for the surrounding
// map buildings. A single textured frame replaces each glowing rectangle.
export const sash = new T.BoxGeometry();

export function finishSashes(scene: T.Object3D) {
  const mat = new T.MeshLambertMaterial();
  mat.defines = { USE_UV: '' };
  finishes.set(mat, { type: 'sash', light: bulbs.color });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.windowLight = { value: bulbs.color };
    shader.fragmentShader =
      'uniform vec3 windowLight;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        vec2 p = abs(vUv - .5);
        vec2 width = max(fwidth(vUv), vec2(.002));
        vec2 reveal = smoothstep(vec2(.0), width, vec2(.46,.425) - p);
        vec2 sash = smoothstep(vec2(.009,.017), vec2(.009,.017) + width, vec2(p.x, abs(vUv.y - .65)));
        float glass = reveal.x * reveal.y * sash.x * sash.y;
        float trim = mix(.14, .59, smoothstep(.41,.49,max(p.x,p.y)));
        diffuseColor.rgb *= mix(vec3(trim), vec3(.004), glass);
        totalEmissiveRadiance = windowLight * glass * (.54 + .6 * vUv.y);
      `,
      );
  };
  for (const o of scene.children) {
    if (!(o instanceof T.InstancedMesh) || o.geometry !== sash) continue;
    o.material = mat;
    o.castShadow = false;
  }
}

// Soften the contact with the ground on all four sides. Restrict this to
// dry-land footprints, including their porches but excluding open decks.
export function shadeShops(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.strokeStyle = 'rgba(22,27,29,.16)';
  for (const f of fronts) {
    if (!f.depth || ['tree', 'hardware', 'harbour', 'deck', 'gallery'].includes(f.style)) continue;
    ctx.save();
    ctx.translate(f.x, f.z);
    ctx.rotate(-f.angle);
    if (f.x < -70) {
      // A gravel margin between the uphill thresholds and bare terrain.
      ctx.fillStyle = '#938d80cc';
      ctx.fillRect(-f.width / 2 - 0.5, -0.32, f.width + 1, 4.7);
    }
    for (const width of [5, 2.6, 1]) {
      ctx.lineWidth = width;
      ctx.strokeRect(-f.width / 2, -f.depth, f.width, f.depth + 2.2);
    }
    ctx.restore();
  }
  ctx.restore();
}
