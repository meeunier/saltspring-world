// Fictional examples for the map viewer. No real listings or address data.
export type StandKind = 'firewood' | 'eggs' | 'flowers' | 'produce' | 'baking' | 'craft' | 'mixed';

export interface FarmStand {
  name: string;
  x: number;
  z: number;
  kind: StandKind;
  angle?: number;
}

export const stands: FarmStand[] = [
  { name: 'Demo Cedar Cart', x: -1920, z: -475, kind: 'craft' },
  { name: 'Demo Daisy Shed', x: -1200, z: -300, kind: 'flowers' },
  { name: 'Demo Egg Stand', x: -1600, z: 150, kind: 'eggs' },
  { name: 'Demo Orchard', x: -2000, z: -400, kind: 'produce' },
  { name: 'Demo Bake Stand', x: -1960, z: -380, kind: 'baking' },
  { name: 'Demo Woodpile', x: -1880, z: -335, kind: 'firewood' },
  { name: 'Demo Market', x: -1400, z: -700, kind: 'mixed' },
];
