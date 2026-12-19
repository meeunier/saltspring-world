// Boat Catalog map fleet. Dimensions are metres in the model, measured at rest.
// The hull midpoint sits at (0,0,0), +Z forward, +Y up. The stem height is
// the approximate attachment point for a mooring pennant.
function design(id: string, name: string, length: number, beam: number, stem: number, sail = true) {
  return {
    id,
    name,
    length,
    beam,
    stem,
    sail,
    mid: new URL(`./models/${id}.mid.glb`, import.meta.url).href,
    url: new URL(`./models/${id}.glb`, import.meta.url).href,
  };
}

export const silhouettes = new URL('./models/silhouettes.glb', import.meta.url).href;
export const fleet = {
  c22: design('catalina-22', 'Catalina 22', 6.553, 2.337, 0.8),
  c25: design('catalina-25', 'Catalina 25', 7.62, 2.438, 0.9),
  c27: design('catalina-27', 'Catalina 27', 8.179, 2.692, 1),
  c30: design('catalina-30', 'Catalina 30', 9.12, 3.301, 1.24),
  saturna: design('saturna-33', 'Saturna 33 Pilothouse', 10.058, 3.252, 1.45),
  hunter: design('hunter-33-2004', 'Hunter 33', 10.08, 3.505, 1.29),
  oceanis35: design('beneteau-oceanis-35-1', 'Bénéteau Oceanis 35.1', 9.97, 3.72, 1.4),
  oceanis38: design('beneteau-oceanis-38-1', 'Bénéteau Oceanis 38.1', 11.13, 3.99, 1.52),
  oceanis41: design('beneteau-oceanis-41-1', 'Bénéteau Oceanis 41.1', 11.98, 4.2, 1.52),
  moody: design('moody-45-ds', 'Moody 45 DS', 13.719, 4.57, 1.9),
  lagoon: design('lagoon-42', 'Lagoon 42', 13.22, 7.68, 1.4),
  dory: design('c-dory-22-cruiser', 'C-Dory 22 Cruiser', 6.706, 2.337, 0.92, false),
  banks: design('grand-banks-42-classic-1975', 'Grand Banks 42 Classic', 12.979, 4.14, 1.74, false),
  b3288: design('bayliner-3270-explorer-3270-3288-motor-yacht-1981', 'Bayliner 3288', 9.779, 3.505, 1.43, false),
  b3988: design('bayliner-3988-motor-yacht-1995', 'Bayliner 3988', 11.887, 4.242, 1.75, false),
  r27: design('ranger-tugs-r-27-ob', 'Ranger Tugs R-27 OB', 8.255, 2.591, 1.35, false),
  nt32: design('nordic-tugs-nt32-nt34-1986', 'Nordic Tug 32', 9.754, 3.353, 1.48, false),
  b4788: design('bayliner-4788-pilothouse-1994', 'Bayliner 4788', 14.427, 4.547, 2.03, false),
  m411: design('meridian-411-sedan-2003', 'Meridian 411 Sedan', 14.021, 4.318, 1.87, false),
  b4087: design('bayliner-4087-cockpit-motor-yacht-1996', 'Bayliner 4087', 12.624, 3.988, 1.72, false),
  nt37: design('nordic-tugs-nt37-nt39-1998', 'Nordic Tug 37', 11.278, 3.937, 1.67, false),
  tender: design('inflatable-tender-240', 'Inflatable tender with outboard', 2.4, 1.54, 0.43, false),
  f55: design('fleming-55', 'Fleming 55', 16.993, 4.877, 2.59, false),
  b5788: design('bayliner-5788-motor-yacht-1997', 'Bayliner 5788', 18.085, 5.232, 2.46, false),
  sr340: design('sea-ray-340-sundancer-2003', 'Sea Ray 340 Sundancer', 11.43, 3.658, 1.48, false),
  t37: design('tollycraft-37-convertible-1974', 'Tollycraft 37 Sedan', 11.379, 4.013, 1.64, false),
  cw28: design('cutwater-c-28-2012', 'Cutwater C-28', 8.636, 2.591, 1.33, false),
  at365: design('american-tug-365', 'American Tug 365', 11.125, 4.039, 1.83, false),
  c320: design('catalina-320', 'Catalina 320', 9.906, 3.581, 1.24),
  so45: design('jeanneau-sun-odyssey-45', 'Jeanneau Sun Odyssey 45', 13.38, 4.371, 1.5),
  oceanis50: design('beneteau-oceanis-50', 'Bénéteau Oceanis 50', 14.75, 4.499, 1.65),
};
export type Design = keyof typeof fleet;
