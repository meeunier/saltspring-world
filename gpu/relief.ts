import type * as T from 'three/webgpu';
import { mix, normalView, normalize, positionView, smoothstep, texture, vec2, vec4 } from 'three/tsl';
import { pigment } from '../pigment';
import { closeGround } from '../street/ground';

// Tilt the surface by a height in metres, like reliefShader in WebGL. Three's
// bumpMap() normalises the position derivatives, so its scale is per pixel.
export function relief(height: T.Node<'float'>) {
  const dx = positionView.dFdx(), dy = positionView.dFdy();
  const a = dy.cross(normalView), b = normalView.cross(dx);
  const det = dx.dot(a);
  const tilt = a.mul(height.dFdx()).add(b.mul(height.dFdy())).mul(det.sign()).div(det.abs().max(1e-6));
  return normalize(normalView.sub(tilt.div(tilt.length().mul(1.6).max(1))));
}

// asphaltGrain() from street/ground.ts. One until the photograph arrives.
export function aggregate(p: T.Node<'vec2'>, k: T.Node<'float'>) {
  const photo = (at: T.Node<'vec2'>) =>
    texture(closeGround.asphaltMap.value, at).onRenderUpdate(() => closeGround.asphaltMap.value) as unknown as T.Node<'vec4'>;
  const q = p.div(2.6);
  const turned = vec2(q.dot(vec2(0.8, -0.6)), q.dot(vec2(0.6, 0.8))).mul(0.83).add(0.37);
  return mix(photo(q).r, photo(turned).r, smoothstep(0.38, 0.62, k)).mul(2);
}

// drift() from island/finishes.ts.
export function drift(p: T.Node<'vec2'>) {
  const at = (x: number, y: number) => texture(pigment(), p.add(vec2(x, y)).mul(0.0173));
  const n = at(0, 0);
  return vec4(n.rg.sub(0.5), at(0.12, 0).r.sub(n.r), at(0, 0.12).r.sub(n.r));
}
