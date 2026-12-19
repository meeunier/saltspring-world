import { Front } from '../waterfront/front';
import { pane } from './mouats-glass';
import { displayArt, displayKind } from './shop-displays';
import { deckBoards, sidingPanel, paving } from './street-materials';
import { apronWidth, type Frontage } from './layout';
import type { Signs } from './signs';
import type { Scene } from 'three';

// All positions are in the street wall's own frame. Retain the base solids
// for walking and picking. These thin finishes have no collision volume.
export class ShopFront extends Front {
  private frontage: Frontage;
  private signs: Signs;

  constructor(scene: Scene, f: Frontage, level: number, signs: Signs) {
    super(scene, f.name, f.x, level, f.z, f.angle);
    this.frontage = f;
    this.signs = signs;
  }

  override glass(x: number, y: number, z: number, w: number, h: number, frame: string, panes = 2) {
    super.glass(x, y, z, w, h, frame, panes);
    this.add(pane, x, y, z + 0.15, w - 0.05, h - 0.05, 1, frame);
    // Leave the doors, upstairs rooms and existing Harbour Building
    // illustrations unobstructed. Draw one strip behind each set of sashes.
    if (y > 2.2 || h > 2.25 || this.frontage.style === 'harbour') return;
    const { keys, width } = this.frontage;
    const index = Math.floor((x / width + 0.5) * keys.length);
    const kind = displayKind(keys[Math.min(keys.length - 1, Math.max(0, index))]);
    const strips = Math.max(1, Math.round(w / 4.7));
    const span = (w - 0.06) / strips;
    for (let i = 0; i < strips; i++) {
      this.signs.add(
        this.root.matrix,
        x + (i + 0.5 - strips / 2) * span,
        y,
        z + 0.142,
        span,
        h - 0.06,
        (c) => displayArt(c, kind),
        frame,
        frame,
        undefined,
        false,
        'window-' + kind,
      );
    }
  }

  override deck(x: number, z: number, w: number, d: number) {
    super.deck(x, z, w, d);
    this.add(deckBoards, x, 0.006, z, w, d, 1, '#e1cdb8', 0, -Math.PI / 2);
  }

  finishWalls() {
    const { width: w, depth: d, height: h, wall, style } = this.frontage;
    if (style === 'tree') {
      this.add(sidingPanel, 0, 1.65, -2.94, 9.96, 3.28, 1, wall);
      return;
    }
    const height = h - 0.73;
    const y = height / 2 + 0.48;
    this.add(sidingPanel, 0, y, 0.018, w - 0.17, height, 1, wall);
    if (d)
      for (const side of [-1, 1])
        this.add(
          sidingPanel,
          side * (w / 2 + 0.016),
          y,
          -d / 2,
          d - 0.04,
          height,
          1,
          wall,
          (side * Math.PI) / 2,
        );
    // The rear wall of the Harbour Building is the Oystercatcher frontage.
    if (d && style !== 'harbour') this.add(sidingPanel, 0, y, -d - 0.016, w - 0.04, height, 1, wall, Math.PI);
    if (style === 'deck' || style === 'gallery') return;
    const harbour = style === 'harbour';
    this.add(
      paving,
      0,
      harbour ? 0.018 : 0.032,
      harbour ? 1.465 : 1.04,
      harbour ? 24 : apronWidth(this.frontage) - 0.01,
      harbour ? 2.93 : 2.08,
      1,
      '#c7bead',
      0,
      -Math.PI / 2,
    );
  }
}
