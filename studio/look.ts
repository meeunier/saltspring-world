// Shared scene parameters. Colours are sRGB, angles in degrees, phase is the tour's sky index.
export const skies = [
  ['#c1ddeb', '#4d95ca', '#064556', '#ffedcc', '#bfdff9', '#264459', 4.55, 1.38, 0.84],
  ['#ffd1a2', '#8382b6', '#384e64', '#ffac62', '#f9c7b4', '#e1ac8b', 2.65, 1.47, 0.28],
  ['#394764', '#091531', '#0b2033', '#97b9fb', '#89ace8', '#ffcb80', 0.51, 0.43, 0.61],
] as const;

export function defaults(phase: number) {
  const [horizon, zenith, water, sunlight, skylight, lamps, sun, ambient, elevation] = skies[phase];
  return {
    phase,
    horizon: String(horizon),
    zenith: String(zenith),
    water: String(water),
    sunlight: String(sunlight),
    skylight: String(skylight),
    lamps: String(lamps),
    sun: Number(sun),
    ambient: Number(ambient),
    elevation: Number(elevation),
    rotation: 0,
    haze: 1,
    clouds: 0,
    glow: 1,
    reflections: 1,
    ripples: 1,
    sparkle: 1,
  };
}
export type Look = ReturnType<typeof defaults>;
export const ranges = {
  phase: [0, 2, 1],
  sun: [0, 9, 0.01],
  ambient: [0, 4, 0.01],
  elevation: [0.03, 3, 0.01],
  rotation: [-180, 180, 1],
  haze: [0, 4, 0.01],
  clouds: [-0.6, 0.6, 0.01],
  glow: [0, 3, 0.01],
  reflections: [0, 3, 0.01],
  ripples: [0, 3, 0.01],
  sparkle: [0, 3, 0.01],
} as const;

export function patch(base: Look, changes: unknown): Look {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes))
    throw Error('Expected a scene preset.');
  for (const [key, value] of Object.entries(changes)) {
    const limits = Object.hasOwn(ranges, key) ? ranges[key as keyof typeof ranges] : undefined;
    if (
      !Object.hasOwn(base, key) ||
      (limits
        ? typeof value !== 'number' ||
          !Number.isFinite(value) ||
          value < limits[0] ||
          value > limits[1] ||
          Math.abs(value / limits[2] - Math.round(value / limits[2])) > 1e-6
        : typeof value !== 'string' || !/^#[a-f0-9]{6}$/i.test(value))
    )
      throw Error('Invalid preset field: ' + key);
  }
  return { ...base, ...changes };
}

export function preset(data: unknown) {
  const look = patch(defaults(0), data);
  return patch(defaults(look.phase), data);
}
export const examples = new Map<string, Look>([
  [
    'Morning mist',
    preset({
      horizon: '#cadddf',
      zenith: '#94b7cf',
      water: '#436b75',
      sunlight: '#ffe9c8',
      sun: 1.8,
      ambient: 1.95,
      elevation: 0.23,
      rotation: 155,
      haze: 2.4,
      clouds: 0.18,
      ripples: 0.28,
      reflections: 1.3,
    }),
  ],
  [
    'Late summer',
    preset({
      phase: 1,
      horizon: '#ffd8ad',
      zenith: '#6193c8',
      water: '#245160',
      sun: 3.7,
      ambient: 1.6,
      elevation: 0.38,
      haze: 0.82,
      clouds: -0.09,
      glow: 1.3,
      sparkle: 1.6,
    }),
  ],
  [
    'Blue hour',
    preset({
      phase: 2,
      horizon: '#879db8',
      zenith: '#1c315a',
      water: '#173c5a',
      sun: 0.72,
      ambient: 0.85,
      haze: 1.15,
      clouds: 0.07,
      glow: 0.48,
      reflections: 1.7,
      ripples: 0.48,
    }),
  ],
]);
