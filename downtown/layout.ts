// Coordinates are in the tour's east/south grid. A frontage is specified
// at the centre of its street wall. Local +Z faces the customer. A frontage
// without depth hangs on the measured building behind it. See structures.ts.
import { directory, slug } from '../businesses.ts';

export type Frontage = {
  name: string;
  x: number;
  z: number;
  angle: number;
  width: number;
  depth: number;
  height: number;
  wall: string;
  trim: string;
  roof: string;
  style:
    | 'shop'
    | 'market'
    | 'harbour'
    | 'hardware'
    | 'tree'
    | 'inn'
    | 'moon'
    | 'nature'
    | 'square'
    | 'deck'
    | 'gallery'
    | 'centre'
    | 'clerestory'
    | 'trading';
  keys: string[];
};
const navy = '#263f52',
  pine = '#244a40',
  ivory = '#f4e7cc',
  red = '#aa4736',
  slate = '#625d56';
const east = Math.PI / 2,
  north = Math.PI;
// The coffee stand has a bistro set at each end of its concrete apron.
export function apronWidth(f: Frontage) {
  return f.width + (f.keys[0] === 'the-little-coffee-can' ? 2.44 : 0.44);
}

export const fronts: Frontage[] = [];
function row(
  x: number,
  z: number,
  angle: number,
  width: number,
  depth: number,
  height: number,
  wall: string,
  trim: string,
  roof: string,
  keys: string,
  style: Frontage['style'] = 'shop',
) {
  const tenants = keys.split(' ');
  const name = directory.find((b) => slug(b.entry.name) === tenants[0])!.entry.name;
  fronts.push({ name, x, z, angle, width, depth, height, wall, trim, roof, keys: tenants, style });
}
// Purvis Lane and the boardwalk
row(12, 426, east, 25, 17, 5.3, '#e9c679', pine, '#8d8a7f', 'thrifty-foods', 'market');
row(-26.12, 417, -1.79, 12, 12, 4.1, '#dcb77d', '#4b2e1c', '#443a34', 'thrifty-foods-liquor');
row(57.5, 442.5, 0, 20, 31, 7.3, '#edd6bc', pine, '#827f74', 'mouats-clothing-co old-salty', 'harbour');
row(81, 424, -1.37, 10, 8, 3.3, '#a46640', '#643c26', '#963829', 'tree-house-cafe', 'tree');
row(
  100,
  466,
  -0.67,
  33,
  36.6,
  7.7,
  '#fff0d7',
  pine,
  '#666964',
  'dragonfly-art-supplies mouats-home-hardware',
  'hardware',
);
row(86.6, 476.5, 2.47, 19, 0, 3.65, '#efcd89', '#aa4438', slate, 'west-of-the-moon waterfront-gallery', 'moon');
row(67.55, 434.8, east, 9, 0, 3.7, ivory, navy, pine, 'jill-louise-campbell-art-gallery', 'gallery');
row(57.5, 411.42, north, 20, 0, 6.9, ivory, navy, pine, 'oystercatcher shipstones', 'deck');
row(90, 430, -2.22, 10, 0, 3.6, '#e9dfc2', pine, slate, 'k-b-kitchen', 'deck');
// Hereford, Lower Ganges and McPhillips
row(-57.5, 435, east, 19, 11, 6.45, '#dcae85', '#623c2b', '#a84631', 'salt-spring-inn', 'inn');
// Keep the Hereford wall parallel to the curb, behind the walk and the garden wall.
row(-40.5, 473.5, east, 15, 0, 3.6, '#988a72', navy, slate, 'whiskers-pet-store');
row(
  -35.3,
  492,
  east,
  18,
  20,
  3.48,
  '#b2ae9b',
  '#394859',
  slate,
  'sothebys-realty ganges-yoga-studio folk-stock-and-trade',
  'clerestory',
);
row(-24, 515, east, 19, 24, 5.2, '#cfbca5', '#4e6355', red, 'natureworks', 'nature');
row(-22, 533, east, 16, 27, 6.15, '#bf9882', '#536557', red, 'tj-beans', 'trading');
row(-38.5, 541.08, 0, 20, 0, 5.65, '#c19980', '#4f6555', red, 'salt-spring-books ganges-fitness');
row(-9, 475.3, -1.23, 10, 0, 3.6, '#e4d8bc', '#2f615a', slate, 'salt-spring-visitor-centre');
row(44.5, 493.4, north, 29, 3, 6.39, '#debe8e', '#554635', '#7b4038', 'canada-post', 'centre');
row(59.4, 516.6, east, 18, 0, 4.4, '#d8bc91', '#98263c', slate, 'cibc');
row(81, 504.6, 0.87, 17, 0, 4.7, '#ceb995', '#1f5788', slate, 'bmo-bank-of-montreal');
row(-11.3, 559.4, 2.25, 7, 0, 4.2, '#c2ad99', '#7d342a', '#6e625b', 'cassette-cafe-dive-bar');
row(-59.8, 558.1, -3.08, 14, 0, 4.3, '#ede3ce', '#272e2a', '#706c68', 'salt-spring-coffee');
row(-78.4, 586, 1.6, 16, 0, 4, '#f0dbb9', '#246057', '#938776', 'barbs-bakery-bistro');
row(-120, 545, 0.015, 38, 0, 4.4, '#e8dfce', '#335450', '#786b5e', 'island-savings');
row(-98.2, 437.7, -0.04, 6, 0, 3.6, '#ead7aa', '#23504e', '#859389', 'twang-pearl');
row(-137.4, 437.1, 0.03, 10, 0, 4.2, '#e0d4bd', '#5a5044', slate, 'switchboard-cafe salt-spring-island-wellness-centre');
row(-116.3, 367, -3.13, 9, 0, 4.4, '#dfd1b5', navy, '#96958e', 'axe-reel-outdoor-emporium bohemia-consignment');
row(
  -84.8,
  372.2,
  3.13,
  15,
  0,
  3.9,
  '#cab9a4',
  navy,
  slate,
  'madrona-integrative-health sea-to-sky-premier-properties',
);
// Grace Point Square. Unit order follows the published ground-floor plan.
// The three public sides face the same court, including the short return of 1107.
const across = -0.68;
row(137.2, 501.6, across, 7.6, 0, 6.4, '#e7cca5', navy, slate, 'black-sheep-books', 'square');
row(
  152.9,
  511.3,
  across,
  28,
  0,
  6.4,
  '#e7cca5',
  navy,
  slate,
  'harbour-air coast-gallery-gallery-8 gallery-8 true-love-pizza rhubarb-designs',
  'square',
);
row(
  118,
  518.9,
  0.9,
  18.4,
  0,
  5.1,
  '#dfc49d',
  navy,
  slate,
  'anna-j-pugh-law-corporation apple-photo seafirst-insurance pemberton-holmes',
  'square',
);
row(124.2, 543.8, 2.47, 24, 1.5, 4.1, '#e4c39f', navy, slate, 'hearinglife-canada bc-liquor-store', 'square');
row(
  143.6,
  547.4,
  -2.26,
  21,
  3,
  6,
  '#e9cda6',
  navy,
  slate,
  'salt-spring-pharmacy spa-by-lenice auntie-pestos',
  'square',
);
row(-187.5, 410.2, -east, 7, 0, 2.9, '#a76b42', '#593e29', slate, 'the-shop-on-jackson');
row(-204.9, 412, -east, 6, 2.5, 2.81, '#27292b', '#c17444', navy, 'the-little-coffee-can');
row(-212.6, 380, -east, 6, 2.51, 2.7, '#dfb544', '#86492a', slate, 'pvs-patate');
row(-45.2, 329.4, -1.56, 13.6, 0, 3, '#22393e', '#2c393e', '#40636a', 'salt-spring-goods fishery-chips');
row(-84.2, 638.2, 0.02, 12, 0, 3.9, '#ece8d5', '#333331', '#787575', 'outspokin-bike-shop');
// South end of town
row(-2.4, 608.9, 0.84, 10, 0, 3.7, ivory, navy, slate, 'pizza-cavern');
// Harbour Place has a row of shops on each side.
const market = '#dbbc92', walnut = '#5b3c2c', shake = '#776851';
row(50.6, 663.3, 2.47, 26, 0, 3.3, market, walnut, shake, 'foxes-board-game-shop osisi-boutique');
row(27.2, 668.3, -0.67, 9, 0, 3.3, market, walnut, shake, 'buzzys-luncheonette');
row(52.2, 688.1, -0.67, 14, 0, 3.3, market, walnut, shake, 'the-local-bar');
row(-26.6, 637.3, 0.88, 16, 0, 4, '#d5c19e', '#514031', slate, 'raven-gold');
row(-64.3, 682.4, 0.87, 16, 0, 3.6, '#ecdeb7', pine, slate, 'harbour-food-market ganges-stationery-tech');
row(-122.5, 712, 1.09, 10, 0, 3.1, '#c4ad93', '#79352d', '#92513b', 'embe-bakery');

export function local(f: Frontage, x: number, z: number) {
  return {
    x: f.x + x * Math.cos(f.angle) + z * Math.sin(f.angle),
    z: f.z - x * Math.sin(f.angle) + z * Math.cos(f.angle),
  };
}
export const shops = fronts.flatMap((f) =>
  f.keys.map((key, i) => {
    const width = f.width / f.keys.length;
    const offset = width * (i + 0.5 - f.keys.length / 2);
    const entry = directory.find((b) => slug(b.entry.name) === key)!.entry;
    if (key === 'dragonfly-art-supplies')
      return { key, entry, f, offset: 5.65, width: 7, ...local(f, 5.65, -40.41) };
    if (key === 'mouats-home-hardware')
      return { key, entry, f, offset: -16.5, width: 13.2, ...local(f, -16.5, -7.5) };
    return { key, entry, f, offset, width, ...local(f, offset, 0) };
  }),
);
export function insideFront(x: number, z: number, padding = 0, only?: Frontage) {
  return (only ? [only] : fronts).some((f) => {
    const dx = x - f.x,
      dz = z - f.z,
      c = Math.cos(f.angle),
      s = Math.sin(f.angle);
    const depth = -(dx * s + dz * c);
    return (
      Math.abs(dx * c - dz * s) < f.width / 2 + padding && depth >= -padding && depth <= f.depth + padding
    );
  });
}
