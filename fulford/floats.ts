import * as T from 'three';

// terminal.py exports by finish, so the pontoons, boats and gangways share
// buffers with the stationary trestles. Work in the original local metres.
export function floatTide(root: T.Object3D) {
  const batches = ['Fulford_ferry_landing', 'Finish_wood'].map((name) => {
    const mesh = root.getObjectByName(name) as T.Mesh;
    const position = mesh.geometry.getAttribute('position');
    const moving: [number, number][] = [];
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i);
      // Measure along the piers from their fixed hinges. Each gangway has
      // vertices at its two ends, so only its seaward end changes height.
      const north = x < -20 && z > -5 && z < 30 && (x + 21.5) * 0.757 + (z - 26.2) * 0.653 < -4;
      const south = x > -15 && x < 15 && z > 123 && z < 146 && (x - 14.8) * 0.887 + (z - 142.7) * 0.462 < -1;
      if (!north && !south) continue;
      // The vertical guide piles extend from -2.5 m to 4.2 / 4.1 m.
      if (y < -2.4 || Math.abs(y - (north ? 4.2 : 4.1)) < 0.005) continue;
      moving.push([i, y]);
    }
    return { position, moving };
  });
  let previous = 0;
  return (level: number) => {
    if (level === previous) return;
    previous = level;
    for (const { position, moving } of batches) {
      for (const [i, y] of moving) position.setY(i, y + level);
      position.needsUpdate = true;
    }
  };
}
