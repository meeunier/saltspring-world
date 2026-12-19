import type { ShoreStop } from '../waterfront/stops';
import { shops, local } from './layout.ts';

const labels: Record<string, string> = {
  'mouats-home-hardware': 'Mouat’s Hardware',
  'mouats-clothing-co': 'Mouat’s Clothing',
  'the-little-coffee-can': 'Little Coffee Can',
  'folk-stock-and-trade': 'Folk',
  'dragonfly-art-supplies': 'Dragonfly',
  'thrifty-foods-liquor': 'Thrifty Liquor',
  'the-shop-on-jackson': 'The Shop',
  'salt-spring-inn': 'Inn',
  'tree-house-cafe': 'Tree House',
  'bmo-bank-of-montreal': 'BMO',
  'salt-spring-island-wellness-centre': 'Wellness Centre',
  'anna-j-pugh-law-corporation': 'Anna J. Pugh',
  'coast-gallery-gallery-8': 'Coast Gallery',
  'sea-to-sky-premier-properties': 'Sea to Sky',
  'madrona-integrative-health': 'Madrona',
  'ganges-stationery-tech': 'Stationery',
  'axe-reel-outdoor-emporium': 'Axe & Reel',
  'foxes-board-game-shop': 'Foxes',
  'cassette-cafe-dive-bar': 'Cassette',
  'salt-spring-visitor-centre': 'Visitor Centre',
  'bohemia-consignment': 'Bohemia',
  'barbs-bakery-bistro': 'Barb’s',
  'jill-louise-campbell-art-gallery': 'Jill’s gallery',
  'west-of-the-moon': 'West of the Moon',
};
const angleOffset: Record<string, number> = {
  'tree-house-cafe': -0.59,
  'auntie-pestos': 0.03,
  'k-b-kitchen': -0.6,
  'anna-j-pugh-law-corporation': 0,
};
const streetDistances: Record<string, number> = {
  'the-shop-on-jackson': 5.6,
  'the-little-coffee-can': 5.2,
  'tree-house-cafe': 8.2,
  // Look along the deck from the gap beside the café roof.
  'k-b-kitchen': 6.3,
  'jill-louise-campbell-art-gallery': 5.94,
  'auntie-pestos': 4.08,
};
export function shopStops(ground: (x: number, z: number) => number): ShoreStop[] {
  return [
    {
      label: 'Downtown',
      name: 'Downtown Ganges',
      key: 'thrifty-foods',
      hash: 'downtown-ganges',
      x: 33,
      y: 5,
      z: 473,
      angle: 0.48,
      tilt: 0.94,
      width: 244,
      min: 261,
    },
    {
      label: 'Purvis Lane',
      name: 'Purvis Lane',
      key: 'canada-post',
      hash: 'purvis-lane',
      x: 36,
      y: 8,
      z: 493,
      angle: Math.PI + 0.06,
      tilt: -0.013,
      width: 43,
      min: 43,
    },
    {
      label: 'Lower Ganges',
      name: 'Lower Ganges Road',
      key: 'thrifty-foods',
      hash: 'lower-ganges-road',
      x: -31,
      y: 4,
      z: 450,
      angle: 0.854,
      tilt: 0.581,
      width: 69,
      min: 62,
    },
    {
      label: 'Mouat’s',
      name: 'Mouat’s on Purvis Lane',
      key: 'mouats-home-hardware',
      hash: 'mouats',
      x: 94,
      y: 8.25,
      z: 463,
      angle: -1.58,
      tilt: 0.028,
      min: 32,
      width: 33,
    },
    {
      label: 'Harbour Building',
      name: 'Harbour Building',
      key: 'mouats-clothing-co',
      hash: 'harbour-building',
      x: 57.5,
      y: 8.04,
      z: 442.5,
      angle: 0.13,
      tilt: -0.018,
      min: 24,
      width: 26,
    },
    {
      label: 'Boardwalk',
      name: 'Mouat’s boardwalk',
      key: 'dragonfly-art-supplies',
      hash: 'mouats-boardwalk',
      x: 115,
      y: 7.62,
      z: 435.6,
      angle: 2.95,
      tilt: 0.19,
      min: 46,
      width: 44,
    },
    ...shops.map(({ key, entry, x, z, width, offset, f }): ShoreStop => {
      const y = Math.max(4.17, ground(f.x, f.z) + 0.07);
      const wide = ['market', 'harbour', 'hardware', 'inn', 'nature', 'trading'].includes(f.style);
      const span = Math.min(width + 4, wide ? 26 : 15);
      const centre = local(f, offset, -Math.min(f.depth * 0.35, 2));
      if (key === 'thrifty-foods')
        return {
          label: 'Thrifty Foods',
          name: entry.name,
          key,
          x: 15.45,
          y: y + 4.24,
          z: 435.92,
          angle: 0.72,
          tilt: -0.092,
          width: 15,
          min: 19,
          hit: [5, 7, 429, 21, 8, 29],
        };
      if (key === 'old-salty')
        return {
          label: entry.name,
          name: entry.name,
          key,
          x: 65.39,
          z: 443.9,
          y: y + 2.86,
          angle: -0.32,
          tilt: -0.084,
          width: 10.1,
          min: 11,
          hit: [x, y + 2.6, z, 8, 5, 5],
        };
      if (key === 'mouats-home-hardware')
        return {
          label: labels[key],
          name: entry.name,
          key,
          x,
          z,
          y: y + 4.21,
          angle: f.angle - Math.PI / 2 + 0.31,
          tilt: -0.06,
          width: 18.5,
          min: 20.8,
          hit: [x, y + 3.7, z, 12, 7, 13],
        };
      if (key === 'dragonfly-art-supplies')
        return {
          label: labels[key],
          name: entry.name,
          key,
          x,
          z,
          y: y + 2.09,
          angle: f.angle - Math.PI / 2,
          tilt: 0.026,
          width: 8,
          min: 5.95,
          hit: [x, y + 2.52, z, 7, 4, 5],
        };
      const lean =
        f.style === 'harbour'
          ? offset * 0.034
          : f.style === 'clerestory'
            ? 0.25
            : f.style === 'trading'
              ? 0.47
              : f.style === 'nature'
                ? -0.34
                : 0.11;
      const close = [
        'auntie-pestos',
        'anna-j-pugh-law-corporation',
        'jill-louise-campbell-art-gallery',
        'tree-house-cafe',
        'k-b-kitchen',
      ].includes(key);
      // Leave room for the opposing eaves and the cedar at Tree House.
      const longSign = key === 'auntie-pestos' || key === 'anna-j-pugh-law-corporation';
      const distance = streetDistances[key] ?? (close ? 7.75 : wide ? 17 : 12);
      return {
        label: labels[key] ?? entry.name,
        name: entry.name,
        key,
        x,
        z,
        y: y + (wide ? 3.56 : 2.52),
        angle: f.angle + (angleOffset[key] ?? (f.style === 'gallery' ? -0.22 : lean)),
        tilt: wide ? -0.034 : 0.018,
        width: longSign ? 15 : f.style === 'gallery' ? 12 : close ? 9.7 : span,
        min: distance,
        hit: [
          centre.x,
          y + 2.52,
          centre.z,
          Math.max(3, Math.abs(Math.cos(f.angle)) * width * 0.83),
          5,
          Math.max(3, Math.abs(Math.sin(f.angle)) * width * 0.83),
        ],
      };
    }),
  ];
}
