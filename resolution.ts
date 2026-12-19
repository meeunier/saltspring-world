// Keep labels at native CSS resolution. Only shrink the WebGL buffer when
// sustained motion misses 30 fps, and restore it once the camera settles.
export class MotionResolution {
  private full = 1;
  private slow = 0;
  private reduced = false;

  reset(pixelRatio: number) {
    this.full = Math.min(pixelRatio, 1.65);
    this.slow = 0;
    this.reduced = false;
    return this.full;
  }

  sample(ms: number, moving: boolean) {
    if (!moving) return this.reset(this.full);
    if (ms > 34 && ms < 250) this.slow++;
    else this.slow = Math.max(0, this.slow - 1);
    if (this.slow >= 4) this.reduced = true;
    return this.reduced ? this.full * 0.75 : this.full;
  }
}
