// Coordinates are in the tour's east/south grid. A frontage is specified
// at the centre of its street wall. Local +Z faces the customer.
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
row(84, 475, 2.49, 19, 7, 3.65, '#efcd89', '#aa4438', slate, 'west-of-the-moon waterfront-gallery', 'moon');
row(67.55, 434.8, east, 9, 0, 3.7, ivory, navy, pine, 'jill-louise-campbell-art-gallery', 'gallery');
row(57.5, 411.42, north, 20, 0, 6.9, ivory, navy, pine, 'oystercatcher shipstones', 'deck');
row(90, 430, -2.22, 10, 0, 3.6, '#e9dfc2', pine, slate, 'k-b-kitchen', 'deck');
// Hereford, Lower Ganges and McPhillips
row(-57.5, 435, east, 19, 11, 6.45, '#dcae85', '#623c2b', '#a84631', 'salt-spring-inn', 'inn');
// Keep the Hereford wall parallel to the curb, behind the walk and the garden wall.
row(-40.5, 473.5, east, 15, 24, 4.2, '#988a72', navy, slate, 'whiskers-pet-store');
row(
  -36,
  492,
  1.35,
  18,
  22,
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
row(-9, 470, -1.92, 10, 6, 3.5, '#e4d8bc', '#2f615a', slate, 'salt-spring-visitor-centre');
row(41, 492, north, 29, 19, 6.39, '#debe8e', '#554635', slate, 'canada-post', 'centre');
row(55, 522, east, 20, 8, 4.65, '#d8bc91', '#98263c', slate, 'cibc');
row(84, 503, 0.91, 17, 13, 5, '#ceb995', '#1f5788', slate, 'bmo-bank-of-montreal');
row(-16, 562, 2.6, 14, 12, 4.6, '#c2ad99', '#7d342a', '#6e625b', 'cassette-cafe-dive-bar');
row(-50, 560, north, 33, 23, 4.65, '#ede3ce', '#272e2a', '#706c68', 'salt-spring-coffee');
row(-96, 562, north, 25, 31, 5, '#f0dbb9', '#246057', '#938776', 'barbs-bakery-bistro');
row(-119, 544, 0, 39, 21, 5.4, '#e8dfce', '#335450', '#786b5e', 'island-savings');
row(-99, 438, 0, 11, 14, 4.6, '#ead7aa', '#23504e', '#859389', 'twang-pearl');
row(-139, 437, 0, 16, 24, 5, '#e0d4bd', '#5a5044', slate, 'salt-spring-island-wellness-centre');
row(-158, 441, 0, 11, 10, 3.4, '#e1cead', '#424840', slate, 'switchboard-cafe');
row(-119, 366, north, 14, 21, 5, '#dfd1b5', navy, '#96958e', 'axe-reel-outdoor-emporium bohemia-consignment');
row(
  -81,
  372,
  north,
  23,
  11,
  5,
  '#cab9a4',
  navy,
  slate,
  'madrona-integrative-health sea-to-sky-premier-properties',
);
// Grace Point Square. Unit order follows the published ground-floor plan.
// The three public sides face the same court, including the short return of 1107.
const across = -0.655;
row(
  148,
  506,
  across,
  43,
  11,
  7.5,
  '#e7cca5',
  navy,
  slate,
  'black-sheep-books harbour-air coast-gallery-gallery-8 gallery-8 true-love-pizza rhubarb-designs',
  'square',
);
row(
  114,
  518,
  across + east,
  36,
  13,
  7.5,
  '#dfc49d',
  navy,
  slate,
  'anna-j-pugh-law-corporation apple-photo seafirst-insurance pemberton-holmes',
  'square',
);
row(
  126,
  541,
  across + north,
  24,
  9,
  4.1,
  '#e4c39f',
  navy,
  slate,
  'hearinglife-canada bc-liquor-store',
  'square',
);
row(
  145,
  546,
  across - east,
  26,
  10,
  7.3,
  '#e9cda6',
  navy,
  slate,
  'salt-spring-pharmacy spa-by-lenice auntie-pestos',
  'square',
);
row(-207, 416, north, 12, 10, 3.9, '#a76b42', '#593e29', slate, 'the-shop-on-jackson');
row(-207, 407, 0, 6, 2.5, 2.81, '#27292b', '#c17444', navy, 'the-little-coffee-can');
row(-212.6, 380, -east, 6, 2.51, 2.7, '#dfb544', '#86492a', slate, 'pvs-patate');
row(-42, 335, -1.75, 15, 13, 3.5, '#22393e', '#2c393e', '#40636a', 'salt-spring-goods');
row(-37, 348, -1.75, 9, 9, 3.35, '#263633', '#283f41', '#52504a', 'fishery-chips');
row(-102, 656, 0.5, 14, 12, 3.9, '#ece8d5', '#333331', '#787575', 'outspokin-bike-shop');
// South end of town
row(-21, 615, 0.86, 15, 11, 4.5, ivory, navy, slate, 'pizza-cavern');
row(
  35,
  648,
  across + north,
  58,
  12,
  4.6,
  '#dbbc92',
  '#5b3c2c',
  '#776851',
  'the-local-bar buzzys-luncheonette foxes-board-game-shop osisi-boutique',
);
row(-41, 639, 0.87, 18, 16, 6.2, '#d5c19e', '#514031', slate, 'raven-gold');
row(-63, 668, 0.87, 23, 15, 5.1, '#ecdeb7', pine, slate, 'ganges-stationery-tech harbour-food-market');
row(-116, 708, 0.66, 17, 15, 3.65, '#c4ad93', '#79352d', '#92513b', 'embe-bakery');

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
export function insideFront(x: number, z: number, padding = 0) {
  return fronts.some((f) => {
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
