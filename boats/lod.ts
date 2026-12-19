import { coverageByMaterial } from '../gpu/bindings.ts';
import * as T from 'three';

export type Level = 0 | 1 | 2;
export type BoatTarget = { x: number; z: number; r: number; tracking: boolean };

// Approximate the projected hull length in CSS pixels. Use view depth so
// changing field of view, portrait framing and camera.zoom all count.
export class BoatView {
  queue = new DetailQueue();
  now = 0;
  reduced = false;
  private frustum = new T.Frustum();
  private projection = new T.Matrix4();
  private bounds = new T.Sphere();
  private focal = 0;
  private target?: BoatTarget;
  private destinationScale = 0;
  private eyeHeight = 0;
  private horizontal = 0;
  private vertical = 0;
  private view = new T.Matrix4();

  set(camera: T.PerspectiveCamera, height: number, now: number, reduced = false, target?: BoatTarget) {
    this.target = target;
    this.eyeHeight = camera.position.y;
    this.queue.beginFrame();
    this.now = now;
    this.reduced = reduced;
    camera.updateMatrixWorld();
    this.view.copy(camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(
      this.projection.multiplyMatrices(camera.projectionMatrix, this.view),
    );
    this.horizontal = camera.projectionMatrix.elements[0];
    this.vertical = camera.projectionMatrix.elements[5];
    this.focal = (height * this.vertical) / 2;
    // Guided boat views end at normal zoom, even when leaving a zoomed view.
    this.destinationScale = target ? this.focal / (camera.zoom * target.r) : 0;
  }

  // The destination can still be off screen at the start of a guided zoom.
  // Only preload the resolution that will be useful at the end of the trip.
  destination(x: number, z: number, length: number, tracking = false) {
    const target = this.target;
    if (!target || target.tracking !== tracking) return 0;
    if (!tracking && Math.hypot(x - target.x, z - target.z) > 0.1) return 0;
    return this.destinationScale * length;
  }

  // Keep distinct rigs and cabins readable in a portrait marina view.
  // Do not fetch the whole fleet from the high harbour camera.
  featuredMid(onScreen: boolean) {
    return onScreen && this.eyeHeight < 400;
  }

  project(x: number, y: number, z: number, length: number) {
    // Include tall rigs and fittings when the hull centre is just off screen.
    this.bounds.center.set(x, y + length * 0.5, z);
    this.bounds.radius = length * 1.3;
    const visible = this.frustum.intersectsSphere(this.bounds);
    const centre = this.bounds.center.set(x, y, z);
    const onScreen = visible && this.frustum.containsPoint(centre);
    // A pan changes visibility, not the level needed when the hull returns.
    // Outside the viewport use range, since view depth can be zero or negative.
    centre.applyMatrix4(this.view);
    const pixels = (this.focal * length) / Math.max(onScreen ? -centre.z : centre.length(), 0.1);
    // Allow a quarter viewport of overscan, or just over half a hull from the
    // sightline when zoomed in on a bow or stern. A mast sphere alone
    // can overlap the frustum even with the hull behind the camera.
    const margin = -1.5 * centre.z;
    const nearFrame = centre.z < 0 &&
      Math.abs(centre.x) <= Math.max(margin / this.horizontal, length * 0.52) &&
      Math.abs(centre.y) <= Math.max(margin / this.vertical, length * 0.52);
    return { pixels, visible, onScreen, nearFrame };
  }
}

// Slots belong to designs, never to camera positions or individual sightings.
// Rebuild priorities every frame so a pan drops stale work before it starts.
class DetailQueue {
  private active = new Map<DetailSlot, { abort: AbortController; close: boolean }>();
  private pending = new Map<DetailSlot, { priority: number; close: boolean }>();
  private focus = new Set<DetailSlot>();

  beginFrame() {
    this.pending.clear();
    this.focus.clear();
  }

  preload(
    { pixels, visible, onScreen, nearFrame }: ReturnType<BoatView['project']>,
    middle: DetailSlot,
    close: DetailSlot,
    destination = 0,
    featured = false,
  ) {
    if (destination >= 40) {
      this.focus.add(middle);
      this.request(middle, destination);
      if (destination >= 125) {
        this.focus.add(close);
        this.request(close, destination * 0.8, true);
      }
      return;
    }
    if (!visible) return;
    // A rig or bounding sphere at the edge must not outrank a visible hull.
    const priority = onScreen ? pixels : Math.min(pixels, 39);
    if (pixels >= (featured ? 28 : 40)) this.request(middle, featured ? priority * 2 : priority);
    if ((onScreen || nearFrame) && pixels >= 125) this.request(close, priority * 0.8, true);
  }

  private request(slot: DetailSlot, priority: number, close = false) {
    if ((!slot.started || this.active.has(slot)) && priority > (this.pending.get(slot)?.priority ?? 0))
      this.pending.set(slot, { priority, close });
  }

  run(refresh: () => void, moving = false, slow = false) {
    const now = performance.now();
    const work = [...this.pending].filter(([slot]) => now >= (slot.retryAt ?? 0));
    const selected = work.some(([slot]) => this.focus.has(slot));
    const replacement = !moving && work.some(([, job]) => job.close && job.priority > 39);
    let loadingClose = false;
    for (const [slot, job] of this.active) {
      if (job.close) loadingClose = true;
      if (this.focus.has(slot)) continue;
      // A selection takes precedence even during the flight. For a manual
      // pan, only interrupt a close model once another hull replaces it.
      if (selected || (replacement && job.close && !this.pending.has(slot))) job.abort.abort();
    }
    work.sort((a, b) => b[1].priority - a[1].priority);
    for (const [slot, { close }] of work) {
      if (this.active.size >= (slow ? 1 : 2)) break;
      if (slot.started || (selected && !this.focus.has(slot))) continue;
      if (close && (loadingClose || ((moving || this.focus.size > 0) && !this.focus.has(slot)))) continue;
      if (close) loadingClose = true;
      const abort = new AbortController();
      slot.started = true;
      this.active.set(slot, { abort, close });
      void slot
        .load(abort.signal)
        .catch(() => {
          slot.started = false;
          // A change of destination can be reversed immediately.
          if (!abort.signal.aborted) slot.retryAt = performance.now() + 30000;
        })
        .finally(() => {
          this.active.delete(slot);
          refresh();
        });
    }
    this.beginFrame();
    return selected || loadingClose;
  }
}

export type DetailSlot = { load: (signal: AbortSignal) => Promise<void>; started?: boolean; retryAt?: number };

export class BoatLod {
  private desired: Level = 0;
  private current: Level = 0;
  private next: Level = 0;
  private progress = 0;
  private last = 0;

  update(pixels: number, mid: boolean, full: boolean, now: number, reduced = false, featured = false) {
    const intermediate = featured ? (this.desired ? 23 : 28) : (this.desired ? 50 : 64);
    this.desired = pixels >= (this.desired === 2 ? 154 : 190) ? 2 : pixels >= intermediate ? 1 : 0;
    const target = this.desired === 2 && full ? 2 : this.desired && mid ? 1 : 0;
    if (reduced) {
      this.current = this.next = target;
      this.progress = 0;
      return;
    }
    if (this.current === this.next) {
      this.next = target;
      this.last = now;
    }
    if (this.current === this.next) return;
    // Reverse an in-flight pair without resetting the mask or drawing a third hull.
    const reverse = (target - this.current) * (this.next - this.current) <= 0;
    this.progress += ((reverse ? -1 : 1) * (now - this.last)) / 250;
    this.last = now;
    if (this.progress >= 1 || (reverse && this.progress <= 0)) {
      if (this.progress >= 1) this.current = this.next;
      this.next = this.current;
      this.progress = 0;
    }
  }

  get shadow() {
    return this.progress < 0.5 ? this.current : this.next;
  }

  // Negative coverage takes the opposite end of the same screen-space mask.
  coverage(level: Level) {
    if (level === this.current) return this.progress ? this.progress - 1 : 1;
    return level === this.next ? this.progress : 0;
  }
}

export function boatDither(material: T.Material, coverage?: T.Uniform<number>) {
  if (coverage) coverageByMaterial.set(material, coverage);
  const apply = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + (coverage ? '-boat' : '-boat-instances');
  material.onBeforeCompile = (shader, renderer) => {
    apply(shader, renderer);
    if (coverage) shader.uniforms.boatCoverage = coverage;
    else
      shader.vertexShader =
        'attribute float coverage; varying float boatCoverage;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nboatCoverage = coverage;',
        );
    shader.fragmentShader =
      (coverage ? 'uniform' : 'varying') +
      ' float boatCoverage;\n' +
      shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `
        #include <clipping_planes_fragment>
        if (boatCoverage < 1.) {
          float noise = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
          if (boatCoverage < 0. ? noise < 1. + boatCoverage : noise >= boatCoverage) discard;
        }
      `,
      );
  };
}
