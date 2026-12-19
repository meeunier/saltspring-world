#!/usr/bin/env node
/**
 * Reproducible centerline converter for Fulford-Ganges Road.
 *
 * Reads an OpenStreetMap GeoJSON LineString (ordered Purvis Lane -> Morningside
 * Road, 256 WGS84 [lon, lat] nodes across 21 OSM ways) or validates the
 * committed `island/fulford-ganges-osm.json`, projects to NAD83(CSRS) / UTM
 * zone 10N (EPSG:3157) to verify total length and both Ganges and Fulford
 * endpoints, and writes the clean ODbL-attributed JSON file.
 *
 * Usage:
 *   node island/build-route.mjs [path/to/line.geojson]
 */
import { lonLatToUtm10N } from './projection.ts';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const GANGES_ORIGIN = { easting: 463350, northing: 5411750 };
const FULFORD_ORIGIN = { easting: 466900, northing: 5402000 };

const outPath = fileURLToPath(new URL('./fulford-ganges-osm.json', import.meta.url));
const inputPath = process.argv[2] ?? outPath;
const raw = JSON.parse(readFileSync(inputPath, 'utf8'));

let coordinates;
let ways;
if (raw?.type === 'Feature' && raw?.geometry?.type === 'LineString') {
  coordinates = raw.geometry.coordinates;
  ways = raw.properties?.ways ?? [];
} else if (Array.isArray(raw?.coordinates)) {
  coordinates = raw.coordinates;
  ways = raw.ways ?? [];
} else {
  throw new Error('Expected a GeoJSON LineString Feature or fulford-ganges-osm.json');
}

if (!Array.isArray(coordinates) || coordinates.length !== 256) {
  throw new Error(`Expected 256 centerline nodes, got ${coordinates?.length}`);
}

if (!Array.isArray(ways) || ways.length !== 21 || !ways.every(Number.isSafeInteger)) {
  throw new Error('Expected 21 OpenStreetMap way IDs');
}

const projected = coordinates.map(([lon, lat]) => {
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
    throw new Error(`Invalid WGS84 coordinate: [${lon}, ${lat}]`);
  }
  return lonLatToUtm10N(lon, lat);
});

let length = 0;
for (let i = 1; i < projected.length; i++) {
  length += Math.hypot(projected[i][0] - projected[i - 1][0], projected[i][1] - projected[i - 1][1]);
}

const startRelGanges = [
  Number((projected[0][0] - GANGES_ORIGIN.easting).toFixed(2)),
  Number((GANGES_ORIGIN.northing - projected[0][1]).toFixed(2)),
];
const endRelFulford = [
  Number((projected.at(-1)[0] - FULFORD_ORIGIN.easting).toFixed(2)),
  Number((FULFORD_ORIGIN.northing - projected.at(-1)[1]).toFixed(2)),
];

if (Math.abs(length - 14054) > 30) {
  throw new Error(`Unexpected road length ${length.toFixed(2)} m (expected ~14054 m)`);
}
if (Math.hypot(startRelGanges[0] - 109.70, startRelGanges[1] - 488.48) > 0.2) {
  throw new Error(`Start node does not match Purvis Lane in Ganges: ${startRelGanges}`);
}
if (Math.hypot(endRelFulford[0] - 65.21, endRelFulford[1] - 99.80) > 0.2) {
  throw new Error(`End node does not match Morningside Road in Fulford: ${endRelFulford}`);
}

const output = {
  name: 'Fulford-Ganges Road',
  from: 'Purvis Lane, Ganges',
  to: 'Morningside Road, Fulford Harbour',
  attribution: '© OpenStreetMap contributors',
  license: 'https://opendatacommons.org/licenses/odbl/1-0/',
  crs: 'WGS84 lon/lat (projected at runtime to NAD83(CSRS) / UTM zone 10N, EPSG:3157)',
  origins: {
    ganges: GANGES_ORIGIN,
    fulford: FULFORD_ORIGIN,
  },
  notes: {
    centerline: 'Ordered OpenStreetMap highway centerline for Fulford-Ganges Road (256 nodes across 21 ways).',
    heights: 'Estimated road elevation profile; not a survey.',
    scenery: 'Illustrative Salt Spring Island corridor scenery; no live traffic, weather, or ferry data.',
  },
  lengthMetres: Number(length.toFixed(2)),
  ways,
  coordinates: coordinates.map(([lon, lat]) => [Number(lon.toFixed(7)), Number(lat.toFixed(7))]),
};

writeFileSync(outPath, JSON.stringify(output, null, 2) + '\n');
console.log(
  `Wrote ${outPath}: ${coordinates.length} nodes, ${ways.length} ways, ${length.toFixed(2)} m`,
  `start(Ganges)=${JSON.stringify(startRelGanges)} end(Fulford)=${JSON.stringify(endRelFulford)}`,
);
