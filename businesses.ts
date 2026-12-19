// Legacy illustration coordinates are retained for reference. Set 3D positions in landmarks.ts.
// First entries take precedence when labels compete for space.
export const categories = ['All', 'Food & drink', 'Shops', 'Stay', 'Arts', 'Marine', 'Services'] as const;
export type Category = (typeof categories)[number];
type Kind = Exclude<Category, 'All'>;
export type Listing = {
  name: string;
  kind: Kind;
  address: string;
  website?: string;
  point?: { x: number; y: number };
};
export type Site = { name: string; x: number; y: number; tenants: Listing[] };
const food = 'Food & drink',
  shop = 'Shops',
  stay = 'Stay',
  art = 'Arts',
  sea = 'Marine',
  service = 'Services';
type Tenant = [string, Kind, string?, string?];
function wingPoint(address: string, unit?: string) {
  if (address !== '115 Fulford-Ganges Rd' || !unit) return;
  const wings: Record<string, { x: number; y: number }> = {
    '1': { x: 795, y: 591 },
    '2': { x: 875, y: 624 },
    '3': { x: 907, y: 562 },
  };
  return wings[unit[0]];
}
function site(name: string, x: number, y: number, address: string, ...list: Tenant[]): Site {
  return {
    name,
    x,
    y,
    tenants: list.map(([name, kind, website, unit]) => ({
      name,
      kind,
      website,
      // The first digit of the suite identifies a wing on the square's floor plan.
      point: wingPoint(address, unit),
      address: unit ? unit + (address === 'Lower Ganges Rd' ? ' ' : ' — ') + address : address,
    })),
  };
}
function one(name: string, x: number, y: number, kind: Kind, address: string, url?: string) {
  return site(name, x, y, address, [name, kind, url]);
}

export const sites: Site[] = [
  one('Salt Spring Marina', 743, 200, sea, '124 Upper Ganges Rd', 'saltspringmarina.com'),
  one('Fuel Dock', 732, 341, sea, '161 Lower Ganges Rd', 'gangesmarina.com'),
  site(
    'Grace Point Square',
    835,
    607,
    '115 Fulford-Ganges Rd',
    ['Auntie Pesto’s', food, 'auntiepestos.com', '2104'],
    ['Gallery 8', art, 'gallery8saltspring.com', '3104/3105'],
    ['Black Sheep Books', shop, 'blacksheepbooks.ca', '3101'],
    ['Harbour Air', sea, 'harbourair.com/locations/salt-spring-island/', '3102'],
    ['True Love Pizza', food, 'truelovepizza.com', '3106'],
    ['Rhubarb Designs', shop, 'rhubarbdesigns.com', '3107'],
    ['Salt Spring Pharmacy', shop, 'saltspringpharmacy.com', '2101/2102'],
    ['Spa by Lenice', service, 'spabylenice.com', '2103'],
    ['BC Liquor Store', shop, undefined, '1107'],
    ['Coast Gallery & Gallery 8', art, undefined, '3103'],
    ['Pemberton Holmes', service, undefined, '1101/1201'],
    ['SeaFirst Insurance', service, undefined, '1102/1103'],
    ['Apple Photo', service, undefined, '1104'],
    ['Anna J. Pugh Law Corporation', service, undefined, '1105'],
    ['HearingLife Canada', service, undefined, '1108'],
    ['Salt Spring Dental', service, undefined, '2201/2202'],
    ['Gabrielle Steinberg', service, undefined, '2203A'],
    ['Cat Wilson Massage Therapy', service, undefined, '2203B'],
    ['Roundtable Consulting', service, undefined, '2203C'],
    ['Gulf Island Picture Framing', art, undefined, '3203'],
    ['Fulford Harbour Consulting', service, undefined, '1202'],
    ['Blossom Tree Spa', service, undefined, '1204'],
    ['West Coast Baptist Association', service, undefined, '1205'],
    ['Meron Moroz Bookkeeping', service, undefined, '1206A/B'],
    ['Southern Gulf Islands Tourism Partnership', service, undefined, '1206C'],
    ['Lighthouse Ventures', service, undefined, '1206D'],
    ['Raffi Foundation', service, undefined, '1206F/G/H'],
    ['Alison Rowley', service, undefined, '1206E'],
  ),
  one('Tree House Café', 768, 477, food, '106 Purvis Ln', 'treehousecafe.ca'),
  one('Salt Spring Inn', 498, 456, stay, '132 Lower Ganges Rd', 'saltspringinn.com'),
  site(
    'Hastings House',
    836,
    116,
    '160 Upper Ganges Rd',
    ['Hastings House', stay, 'hastingshouse.com'],
    ['Manor Dining', food, 'hastingshouse.com/manor-dining/'],
    ['Wellspring Spa', service, 'hastingshouse.com/spa/'],
  ),
  site(
    'Centennial Park',
    685,
    687,
    'Centennial Park',
    ['Salt Spring Saturday Market', shop, 'saltspringmarket.com'],
    ['Tuesday Farmers Market', shop, 'ssituesdaymarket.com'],
  ),
  site(
    '122 Upper Ganges',
    649,
    161,
    '122 Upper Ganges Rd',
    ['Pacific Paint & More', shop],
    ['FedEx OnSite', service, 'local.fedex.com/en-ca/bc/salt-spring-island/yyjgq'],
  ),
  one('Moby’s Pub', 672, 151, food, '124A Upper Ganges Rd', 'mobyspub.ca'),
  one('Salt Spring Coffee', 455, 614, food, '109 McPhillips Ave', 'saltspringcoffee.com/pages/cafe-kitchen'),
  one('ArtSpring', 181, 591, art, '100 Jackson Ave', 'artspring.ca'),
  one('Fishery & Chips', 624, 391, food, '151 Lower Ganges Rd', 'saltspringgroup.com/fishery-chips'),
  site(
    'Harbour House Hotel',
    563,
    140,
    '121 Upper Ganges Rd',
    ['Harbour House Hotel', stay, 'harbourhousessi.com'],
    ['Woodleys', food, 'harbourhousessi.com'],
  ),
  one('Mariner’s Loft', 464, 354, stay, '118 Rainbow Rd', 'marinersloftsaltspring.ca'),
  one('Embe Bakery', 241, 762, food, '174 Fulford-Ganges Rd'),
  site(
    'Gasoline Alley',
    563,
    763,
    '149 Fulford-Ganges Rd',
    ['The Local Bar', food, 'saltspringgroup.com/the-local-bar'],
    ['Buzzy’s Luncheonette', food, 'buzzys.ca', '122'],
    ['Osisi Boutique', shop, 'osisiboutique.com', '105'],
    ['Foxes Board Game Shop', shop, 'facebook.com/foxesboardgameshop', '110'],
  ),
  one('Artcraft', 518, 371, art, 'Mahon Hall, 114 Rainbow Rd', 'artcraft.saltspringarts.com'),
  one('Thrifty Foods Liquor', 558, 447, shop, '133 Lower Ganges Rd'),
  one('Canada Post', 645, 548, service, '109 Purvis Ln', 'canadapost-postescanada.ca'),
  one('Thrifty Foods', 613, 463, shop, '114 Purvis Ln', 'thriftyfoods.com'),
  site(
    'Harbour Building',
    727,
    466,
    '110 Purvis Ln',
    ['Shipstones', food, 'saltspringgroup.com/shipstones', '201'],
    ['Oystercatcher', food, 'saltspringgroup.com/oystercatcher', '201'],
    ['Mouat’s Clothing Co.', shop, 'mouatsclothing.ca', '101'],
    ['Old Salty', shop, 'oldsalty.ca', '102'],
    ['Jill Louise Campbell Art Gallery', art, 'jilllouisecampbell.com', '3'],
  ),
  site('Mouat’s', 823, 503, '106 Fulford-Ganges Rd', [
    'Mouat’s Home Hardware',
    shop,
    'homehardware.ca/en/store/54106',
  ]),
  site(
    '126 Upper Ganges',
    623,
    128,
    '126 Upper Ganges Rd',
    ['Salt Spring Adventure Co.', sea, 'saltspringadventures.com'],
    ['Salt Spring Car & Scooter Rentals', service, 'saltspringcarrental.com', '7'],
    ['Gail’s Hair', service, undefined, '1'],
  ),
  one('Salt Spring Goods', 630, 371, shop, '151 Lower Ganges Rd', 'saltspringgoods.com'),
  one('Switchboard Café', 331, 441, food, '122 Hereford Ave', 'switchboardcafe.ca'),
  one('Twang & Pearl', 405, 440, shop, '112 Hereford Ave', 'twangandpearl.com'),
  one('Salt Spring Island Wellness Centre', 366, 436, service, '120 Hereford Ave', 'ssiwellness.com'),
  one('Salt Spring Books', 483, 560, shop, '104 McPhillips Ave', 'saltspringbooks.ca'),
  one('TJ Beans', 511, 563, food, '110 Lower Ganges Rd', 'tjbeans.com'),
  one('Ganges Fitness', 476, 540, service, '102 McPhillips Ave', 'gangesfitness.com'),
  one('Cassette Café & Dive Bar', 515, 607, food, '106 Lower Ganges Rd', 'cassettecafebar.com'),
  one('Barb’s Bakery & Bistro', 408, 616, food, '1 — 121 McPhillips Ave', 'barbsbakeryandbistro.ca'),
  one('Salt Spring Visitor Centre', 598, 556, service, '121 Lower Ganges Rd', 'saltspringtourism.com'),
  site(
    'Lower Ganges',
    500,
    505,
    'Lower Ganges Rd',
    ['Folk Stock and Trade', shop, 'folkstockandtrade.com', '124'],
    ['Ganges Yoga Studio', service, 'gangesyogastudio.com', '122'],
    ['Sotheby’s Realty', service, 'thehobbs.ca', '120'],
  ),
  site(
    '111 Rainbow Rd',
    434,
    398,
    '111 Rainbow Rd',
    ['Bohemia Consignment', shop, 'facebook.com/bohemiaconsignmentssi'],
    ['Axe & Reel Outdoor Emporium', shop, 'axeandreel.com', '102'],
  ),
  site(
    '105 Rainbow Rd',
    508,
    404,
    '105 Rainbow Rd',
    ['Madrona Integrative Health', service, 'madronaintegrativehealth.ca', '1'],
    ['Sea to Sky Premier Properties', service, 'liread.com', '5'],
  ),
  one('The Shop on Jackson', 250, 420, shop, '116 Jackson Ave', 'theshoponjackson.ca'),
  one('PV’s Patate', 277, 392, food, '151 Rainbow Rd', 'pvspatate.com'),
  one('The Little Coffee Can', 257, 427, food, '116 Jackson Ave', 'thelittlecoffeecan.ca'),
  one('Raven & Gold', 328, 714, art, '106 — 150 Fulford-Ganges Rd', 'ravenandgold.ca'),
  one('OutSpokin’ Bike Shop', 337, 662, service, '102 Seaview Ave', 'outspokinbikeshop.com'),
  one('Ganges Stationery & Tech', 281, 737, shop, '166 Fulford-Ganges Rd', 'gangesstationery.ca'),
  one('Harbour Food Market', 269, 745, shop, '168 Fulford-Ganges Rd'),
  one('Pizza Cavern', 513, 663, food, '142 Fulford-Ganges Rd', 'pizzacavern.com'),
  one('Dragonfly Art Supplies', 791, 510, art, '102 Fulford-Ganges Rd', 'dragonflyartsupplies.com'),
  one('Natureworks', 663, 564, shop, '116 Lower Ganges Rd', 'saltspringnatureworks.com'),
  one('Waterfront Gallery', 681, 542, art, '107 Purvis Ln', 'waterfrontgallery.ca'),
  one('West of the Moon', 666, 533, shop, '105 Purvis Ln', 'westmoonkids.com'),
  one('K+B Kitchen', 795, 476, food, '106 Purvis Ln', 'saltspringgroup.com/k-b-kitchen'),
  one('Whiskers Pet Store', 505, 486, shop, '128 Lower Ganges Rd', 'whiskerspetstore.com'),
  one(
    'BMO Bank of Montreal',
    697,
    554,
    service,
    '116 Fulford-Ganges Rd',
    'branches.bmo.com/bc/salt-spring-island/b0715/',
  ),
  one('CIBC', 660, 579, service, '120 Fulford-Ganges Rd', 'locations.cibc.com/bc/salt-spring-island/08030'),
  one('Island Savings', 355, 547, service, '124 McPhillips Ave', 'islandsavings.ca'),
];

export const directory = sites
  .flatMap((site) => site.tenants.map((entry) => ({ site, entry })))
  .sort((a, b) => a.entry.name.localeCompare(b.entry.name));
export const isAntoineSearch = (query: string) => query.trim().toLowerCase() === 'antoine';

export const slug = (s: string) =>
  s
    .normalize('NFD')
    .toLowerCase()
    .replace(/[’'\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-$/, '');
