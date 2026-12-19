import * as T from 'three';
import { pane } from './mouats-glass';
import { deckBoards, sidingPanel } from './street-materials';
import { Model } from '../model';

// Mariner's Loft, viewed from the harbour. The decks step back towards
// the north end of the building. The lower suites sit above the bank.
export function marinersLoft(scene: T.Scene, ground: (x: number, z: number) => number) {
  const root = new T.Group(),
    m = new Model();
  root.name = 'Mariner’s Loft';
  root.position.set(-120, ground(-111, 222) + 1.2, 220);
  root.rotation.y = -0.19;
  const wood = '#b9763d',
    rail = '#534940',
    roof = '#605149';
  for (let i = 0; i < 4; i++) {
    const z = 7.8 - i * 5.2,
      front = 7.4 - i * 1.05,
      floors = [3, 3, 2, 2][i];
    const top = floors * 3.14 + 0.18;
    const paint = i % 2 ? '#e7decd' : '#afbec0';
    m.box((front - 9) / 2, (top - 5) / 2, z, front + 9, top + 5, 5.2, paint);
    m.add(sidingPanel, front + 0.016, top / 2, z, 5.18, top, 1, paint, Math.PI / 2);
    if (i === 0 || i === 3) {
      const side = i === 0 ? 1 : -1;
      m.add(
        sidingPanel,
        (front - 9) / 2,
        top / 2,
        z + side * 2.618,
        front + 9,
        top,
        1,
        paint,
        side === 1 ? 0 : Math.PI,
      );
    }
    for (const side of [-1, 1]) {
      m.box(front + 2.17, top / 2 - 1.65, z + side * 2.4, 0.21, top + 3.3, 0.21, wood);
    }
    for (let j = 0; j < floors; j++) {
      const deck = j * 3.14;
      m.box(front + 1.16, deck, z, 2.57, 0.25, 5.16, '#9b7959');
      m.add(deckBoards, front + 1.19, deck + 0.132, z, 5.15, 2.4, 1, '#e2c5a4', Math.PI / 2, -Math.PI / 2);
      m.add(pane, front + 0.225, deck + 1.33, z, 3.4, 2.16, 1, rail, Math.PI / 2);
      m.box(front + 0.23, deck + 1.85, z, 0.065, 0.062, 3.56, wood);
      m.box(front + 2.39, deck - 0.08, z, 0.13, 0.24, 5.18, wood);
      m.box(front + 0.23, deck + 0.26, z, 0.16, 0.1, 3.6, rail);
      m.box(front + 0.06, deck + 1.33, z, 0.2, 2.48, 3.62, wood);
      for (const k of [-1, 1]) {
        for (let j = 1; j < 8; j++)
          m.box(front + 0.13 + j * 0.26, deck + 0.61, z + k * 2.42, 0.038, 1.06, 0.038, rail);
        m.box(front + 1.85, deck + 2.72, z + k * 2.4, 0.91, 0.12, 0.135, wood, 0, 0, -0.79);
        m.light(front + 0.18, deck + 1.33, z + k * 0.87, 0.075, 2.19, 1.61, '#cee3e7');
        m.box(front + 1.22, deck + 1.15, z + k * 2.42, 2.43, 0.076, 0.08, rail);
      }
      m.box(front + 2.26, deck + 1.15, z, 0.08, 0.076, 4.9, rail);
      for (let n = -8; n <= 8; n++) m.box(front + 2.26, deck + 0.61, z + n * 0.28, 0.043, 1.06, 0.043, rail);
      // A bistro table and two chairs, set back inside the guardrail.
      const tx = front + 1.45;
      m.post(tx, deck + 0.5, z, 0.058, 0.75, rail);
      m.post(tx, deck + 0.89, z, 0.84, 0.052, wood);
      for (const side of [-1, 1]) {
        m.box(tx, deck + 0.59, z + side * 0.76, 0.49, 0.062, 0.48, wood);
        m.box(tx, deck + 0.84, z + side * 0.99, 0.49, 0.48, 0.055, wood, 0, side * 0.11);
        for (const leg of [-1, 1])
          m.box(tx + leg * 0.19, deck + 0.36, z + side * 0.76, 0.045, 0.46, 0.42, rail);
      }
      if ((i === 0 && j === 2) || (i === 2 && j === 1)) {
        m.post(tx, deck + 1.19, z, 0.065, 2.27, rail);
        m.add(new T.ConeGeometry(1.29, 0.46, 8), tx, deck + 2.39, z, 1, 1, 1, '#b52629');
      }
    }
    const pitch = i === 0 ? 0.24 : -0.16;
    m.box((front - 6.6) / 2, top + 0.45, z, front + 12.3, 0.28, 5.56, roof, 0, pitch);
    m.box(front + 2.76, top + 0.37, z, 0.18, 0.28, 5.59, wood, 0, pitch);
  }
  m.bake(root);
  scene.add(root);
}
