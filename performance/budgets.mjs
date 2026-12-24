// Provisional ceilings for the public build. Keep the existing large
// exports from setting a precedent for every new building or animal.
const limits = {
  bytes: 52_000_000, jsGzip: 1_025_000, entryGzip: 228_000,
  triangles: 1_680_000, primitives: 285, pixels: 88_000_000,
};
const defaults = { bytes: 1_000_000, triangles: 50_000, primitives: 42, maxSide: 2048, pixels: 4_194_304 };
const exceptions = new Map(Object.entries({
  // The village, its wharf and Morningside Road.
  '/fulford.glb': { bytes: 6_250_000, triangles: 262_000 },
  '/assets/Ketch-world.glb': { bytes: 4_133_740, triangles: 114_480, maxSide: 4096 },
  '/assets/Pilothouse-world.glb': { bytes: 1_677_700 },
  // Every small fitting around the marina and Moby's, in one file. Fulford's own
  // file has the same built name and is far below these limits.
  '/assets/fittings.glb': { bytes: 1_400_000, triangles: 90_000 },
  '/assets/rescue-launch-map.glb': { bytes: 1_777_152, triangles: 65_949 },
  '/assets/george.glb': { bytes: 13_898_304, triangles: 300_000, maxSide: 4096, pixels: 37_748_736 },
  '/assets/river-otter.glb': { bytes: 1_308_184 },
  '/assets/cruiser-world.glb': { bytes: 2_425_756, triangles: 96_800 },
  '/assets/sheep.glb': { bytes: 3_404_004, pixels: 5_242_880 },
}));

export function violations({ total, assets }) {
  const errors = [];
  function check(label, values, caps) {
    for (const [name, value] of Object.entries(values)) {
      if (!Number.isFinite(value) || value > caps[name])
        errors.push(`${label} ${name} = ${value}, limit ${caps[name]}`);
    }
  }
  check('dist', total, limits);
  for (const [path, asset] of Object.entries(assets)) {
    const key = path.replace(/-[\w-]{8}(?=\.glb$)/, '');
    check(path, asset, { ...defaults, ...exceptions.get(key) });
  }
  return errors;
}
