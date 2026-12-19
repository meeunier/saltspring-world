import { shops } from './downtown/layout';
import { directory, slug, type Site, type Listing } from './businesses';

// Approximate centres in the local east/south grid. Use a building or plaza,
// not a guessed storefront entrance. The illustration is not an orthophoto.
const anchors: Record<string, [number, number]> = {
  'salt-spring-marina': [-18, -41],
  'fuel-dock': [-6, 259],
  'grace-point-square': [135, 528],
  'tree-house-cafe': [76, 435],
  'salt-spring-inn': [-63, 435],
  'hastings-house': [11, -173],
  'centennial-park': [68, 614],
  'mobys-pub': [-81, -174],
  'salt-spring-coffee': [-64, 568],
  artspring: [-232, 633],
  'fishery-chips': [-27, 319],
  'harbour-house-hotel': [-197, -169],
  'mariners-loft': [-121, 219],
  'embe-bakery': [-131, 716],
  'gasoline-alley': [39, 655],
  artcraft: [-94, 290],
  'thrifty-foods': [-9, 428],
  'harbour-building': [58, 426],
  mouats: [111, 450],
  '126-upper-ganges': [-114, -197],
  'salt-spring-goods': [-30, 317],
  'switchboard-cafe': [-153, 442],
  'twang-pearl': [-107, 440],
  'salt-spring-island-wellness-centre': [-134, 442],
  'salt-spring-books': [-42, 532],
  'tj-beans': [-28, 532],
  'ganges-fitness': [-38, 515],
  'cassette-cafe-dive-bar': [-15, 559],
  'barbs-bakery-bistro': [-93, 569],
  'salt-spring-visitor-centre': [-8, 474],
  'lower-ganges': [-36, 492],
  '111-rainbow-rd': [-114, 385],
  '105-rainbow-rd': [-72, 397],
  'the-shop-on-jackson': [-214, 413],
  'pvs-patate': [-209, 381],
  'the-little-coffee-can': [-98, 339],
  'raven-gold': [-66, 654],
  'outspokin-bike-shop': [-85, 637],
  'ganges-stationery-tech': [-92, 678],
  'harbour-food-market': [-97, 683],
  'pizza-cavern': [-7, 609],
  'dragonfly-art-supplies': [90, 457],
  natureworks: [17, 526],
  'waterfront-gallery': [42, 513],
  'west-of-the-moon': [45, 494],
  '122-upper-ganges': [-113, -162],
  'k-b-kitchen': [104, 431],
  'whiskers-pet-store': [-53, 469],
  'bmo-bank-of-montreal': [75, 500],
  cibc: [52, 529],
  'island-savings': [-119, 533],
};
export function locationOf(site: Site, entry?: Listing) {
  const key = slug(site.name);
  const front = shops.find((s) =>
    entry ? s.entry === entry : site.tenants.length === 1 && site.tenants[0] === s.entry,
  );
  if (front) return { x: front.x, z: front.z };
  let point = anchors[key];
  if (key === 'grace-point-square' && entry?.point) {
    point = entry.address.startsWith('1')
      ? [108, 528]
      : entry.address.startsWith('2')
        ? [145, 554]
        : [153, 510];
  }
  if (!point) return;
  return { x: point[0], z: point[1] };
}

export const businesses = directory.flatMap(({ site, entry }) => {
  const point = locationOf(site, entry);
  return point ? [{ ...point, entry, site, key: 'place/' + slug(entry.name) }] : [];
});
