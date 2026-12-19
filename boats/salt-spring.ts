export const fingerWidth = 0.94;
export const rubRailWidth = 0.115;

// Main-walkway junction and outer end in world X/Z metres. Fingers run
// southeast (+) or northwest (-). Lengths include the half-width of the pier.
// Estimated from the 2025 CRD aerial.
type Pier = {
  root: [number, number];
  end: [number, number];
  // Distance from root, reach to northwest, reach to southeast.
  fingers: [number, number, number][];
};

export const piers = {
  E: {
    root: [-61, -90],
    end: [-90, -67],
    fingers: [[15, 0, 8], [29, 0, 8], [37, 0, 6]],
  },
  J: {
    root: [-61, -92],
    end: [-31, -117],
    fingers: [[11, 6, 9], [20, 6, 9], [29, 6, 8], [39, 0, 9]],
  },
  D: {
    root: [-42, -67],
    end: [-77, -37],
    fingers: [[13, 10, 11], [23, 10, 11], [35, 11, 12], [46, 11, 11]],
  },
  I: {
    root: [-40, -65],
    end: [-8, -91],
    fingers: [[12, 11, 10], [24, 11, 11], [35, 10, 11], [41, 10, 11]],
  },
  C: {
    root: [-21, -41],
    end: [-61, -8],
    fingers: [[13, 0, 12], [26, 0, 12], [39, 0, 12], [52, 5, 13]],
  },
  H: {
    root: [-12, -32],
    end: [20, -58],
    fingers: [[13, 13, 13], [26, 13, 13], [41, 13, 13]],
  },
  B: {
    root: [3, -13],
    end: [-39, 22],
    fingers: [[14, 0, 15], [27, 0, 15], [41, 0, 14], [54.67, 5, 10]],
  },
  G: {
    root: [23, 10],
    end: [54, -17],
    fingers: [[14, 16, 15], [28, 16, 15], [41, 16, 12]],
  },
} satisfies Record<string, Pier>;

type Point = [number, number];
export type Float = [Point, Point, number];
export const outerFloats: Float[] = [
  [[-61, -91], [56, 51], 3.1],
  [[-37, 54], [69, 51], 4.6],
  [[69, 51], [87, 13], 4.6],
  [[-6, 53], [-12, 39], 1.15],
  [[18, 52], [8, 36], 1.15],
  [[78, 32], [67, 21], 1.1],
];

export function pierFrame({ root, end }: Pier) {
  const dx = end[0] - root[0], dz = end[1] - root[1];
  const span = Math.hypot(dx, dz);
  const sx = Math.abs(dz) / span, sz = Math.abs(dx) / span;
  function point(along: number, across = 0): Point {
    return [root[0] + along * dx / span + across * sx, root[1] + along * dz / span + across * sz];
  }
  return { point, dx: dx / span, dz: dz / span, sx, sz };
}

export const pierWidth = 1.97;
export const marinaFloats = [...outerFloats];
for (const pier of Object.values(piers)) {
  marinaFloats.push([pier.root, pier.end, pierWidth]);
  const { point } = pierFrame(pier);
  for (const [station, northwest, southeast] of pier.fingers)
    marinaFloats.push([point(station, -northwest), point(station, southeast), fingerWidth]);
}
