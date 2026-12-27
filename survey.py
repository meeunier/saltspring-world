# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy==2.3.5", "scipy==1.16.3", "scikit-image==0.25.2", "pillow==12.0.0", "rasterio==1.4.4"]
# ///
"""Measure the trees and roofs of Ganges from the province's open LiDAR.

LidarBC flew the island in February 2024 and publishes 1 m surface and bare
earth models under the Open Government Licence - British Columbia. This reads
the six tiles around the village and writes ganges-survey.json:

  trees      x, z, height, crown radius (all in decimetres) and kind,
             0 broadleaf or 1 conifer, for each crown
  buildings  one entry for each building in ganges-osm.json, in order: the roof
             as overlapping blocks [x, z, angle, length, width, shape, eave,
             ridge], metres above the ground beside it, and the roof colour,
             judged by eye and kept from the last run. The map draws its own
             model of the ones marked modelled
  extra      buildings OpenStreetMap has not mapped yet, as rectangles, and
             whether a road runs under the roof

Usage: uv run survey.py [folder with the downloaded .tif files]
"""
import json
import math
from pathlib import Path
import sys
from urllib.request import urlretrieve

import numpy as np
from PIL import Image, ImageDraw
import rasterio
from rasterio.transform import from_origin
from rasterio.warp import Resampling, reproject
from scipy import ndimage as nd
from skimage.measure import regionprops
from skimage.segmentation import watershed

from roofs import Roofs

root = Path(__file__).parent
base = "https://nrs.objectstore.gov.bc.ca/gdwuts/092/092b/2024/"
tiles = ["1_4_4", "2_3_3", "3_2_2", "3_2_4", "4_1_1", "4_1_3"]
left, top, span, k = -680, -830, 1700, 2  # The village canvas in town.ts, in half metres.
size = span * k


def surface(folder, kind):
    out = np.full((size, size), np.nan, "f4")
    for tile in tiles:
        end = "20240214" if tile == "4_1_3" else "20240204"
        name = f"bc_092b083_{tile}_xli1m_utm10_20240204_{end}{'_dsm' if kind == 'dsm' else ''}.tif"
        path = folder / name
        if not path.exists():
            urlretrieve(f"{base}{kind}/{name}", path)
        part = np.full_like(out, np.nan)
        with rasterio.open(path) as source:
            reproject(rasterio.band(source, 1), part, dst_crs="EPSG:3157", dst_nodata=np.nan,
                      dst_transform=from_origin(463350 + left, 5411750 - top, 1 / k, 1 / k), resampling=Resampling.bilinear)
        out = np.where(np.isnan(out), part, out)
    return out


def mask(polygons, margin=0):
    image = Image.new("1", (size, size))
    draw = ImageDraw.Draw(image)
    for polygon in polygons:
        draw.polygon([((x - left) * k, (z - top) * k) for x, z in polygon], fill=1)
    return grow(np.array(image), margin)


def grow(area, metres):
    return nd.distance_transform_edt(~area) <= metres * k if metres else area


folder = Path(sys.argv[1]) if len(sys.argv) > 1 else root / ".lidar"
folder.mkdir(exist_ok=True)
dsm, dem = surface(folder, "dsm"), surface(folder, "dem")
height = np.nan_to_num(dsm - dem).clip(0, 60)
town = json.loads((root / "ganges-osm.json").read_text())
outlines = [b["rings"] for b in town["buildings"]]
shore = nd.binary_opening(np.nan_to_num(dem, nan=-1) > 1.7, iterations=5)


roofs_at = Roofs(dsm, dem, left, top, k)
old = root / "ganges-survey.json"
# Roof colours are judged by eye against an orthophoto and kept only in this
# file, like the stand-in palette. Carry them across.
previous = json.loads(old.read_text())
palette = previous["palette"]
colours = {tuple(b["at"]): b["roof"] for b in previous["buildings"] + previous["extra"] if "roof" in b}


# Hand-built in the map already: both wharf buildings, the inn, the shops with
# their own models and the boatyard at Hastings.
modelled = [
    (152, 428), (-120, 220), (-4.6, 432.2), (59.2, 427.1), (111.6, 444.4), (87.6, 426), (-59.3, 434.1), (-33.9, 525),
    (-81, -175), (-114, -162), (-114, -198),
]


def holds(ring, point):
    turns = [(b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]) for a, b in zip(ring, ring[1:])]
    return min(turns) > 0 or max(turns) < 0


def measure(rings):
    entry, seen, count = roofs_at.measure(rings)
    at = entry["at"]
    if tuple(at) in colours:
        entry["roof"] = colours[tuple(at)]
    if any(math.dist(at, p) < 9 for p in modelled):
        entry["modelled"] = True
    return entry, seen, count


measured = [measure(rings) for rings in outlines]
buildings = [m[0] for m in measured]
print(len(buildings), "roofs,", sum(m[1] for m in measured), "of", sum(m[2] for m in measured), "blocks measured")

# Roofs that OpenStreetMap lacks: flat or evenly pitched patches of the right size.
mapped = mask([r[0] for r in outlines], 1.5)
slope = np.hypot(nd.gaussian_laplace(height, 1.2), 0)
smooth = (height > 2.1) & (height < 11) & (nd.uniform_filter(slope, 5) < 0.085) & ~mapped & shore
extra = []
for region in regionprops(nd.label(nd.binary_opening(smooth, iterations=3))[0]):
    if region.area < 22 * k * k or region.solidity < 0.86:
        continue
    zs, xs = np.nonzero(grow(np.pad(region.image, 4), 0.9))
    points = np.stack([xs - 4 + region.bbox[1], zs - 4 + region.bbox[0]], 1) / k + [left, top]
    best = min(((np.ptp(points @ [math.cos(a), math.sin(a)]) * np.ptp(points @ [-math.sin(a), math.cos(a)]), a) for a in np.radians(np.arange(0, 90, 2))))
    a = best[1]
    u, v = points @ [math.cos(a), math.sin(a)], points @ [-math.sin(a), math.cos(a)]
    if region.area / k / k < 0.62 * best[0] or min(np.ptp(u), np.ptp(v)) < 3.4:
        continue
    corners = [(p * math.cos(a) - q * math.sin(a), p * math.sin(a) + q * math.cos(a)) for p, q in
               [(u.min(), v.min()), (u.max(), v.min()), (u.max(), v.max()), (u.min(), v.max())]]
    ring = [[round(float(x), 1), round(float(z), 1)] for x, z in corners + corners[:1]]
    entry, seen, count = measure([ring])
    # Cars pass under a covered entrance, such as the one at the hospital.
    under = any(holds(ring, p) for r in town["roads"] if r["kind"] != "path" for p in r["path"])
    if seen == count:
        extra.append(dict(ring=ring, **entry, **({"canopy": True} if under else {})))
print(len(extra), "roofs missing from the map")

# Trees. Each crown is a hill in the smoothed canopy.
half = {"secondary": 5.4, "tertiary": 4.6, "service": 2.9, "path": 0.9}
streets = np.zeros((size, size), bool)
for kind in {r["kind"] for r in town["roads"]}:
    image = Image.new("1", (size, size))
    draw = ImageDraw.Draw(image)
    for road in town["roads"]:
        if road["kind"] == kind:
            draw.line([((x - left) * k, (z - top) * k) for x, z in road["path"]], fill=1)
    streets |= grow(np.array(image), half.get(kind, 4.1))
roofs = mask([r[0] for r in outlines] + [e["ring"] for e in extra], 0.8)
canopy = nd.gaussian_filter(height, 1.2)
canopy[roofs | ~shore] = 0
reach = np.clip(1.3 + 0.055 * canopy, 1.3, 3)
crest = np.zeros_like(canopy, bool)
for r in (1.5, 2, 2.5, 3):
    n = round(r * k)
    y, x = np.ogrid[-n:n + 1, -n:n + 1]
    crest |= (nd.maximum_filter(canopy, footprint=x * x + y * y <= n * n) == canopy) & (reach <= r) & (reach > r - 0.5)
labels, count = nd.label(crest & (canopy > 2.6))
crowns = watershed(-canopy, labels, mask=canopy > 1.8)
ids = np.arange(1, count + 1)
radius = np.sqrt(nd.sum(np.ones_like(canopy), crowns, ids) / k / k / math.pi)
tallest = nd.maximum(height, crowns, ids)
place = np.array(nd.center_of_mass(crest, labels, ids)) / k + [top, left]
# A trunk stands beside the street, even where its crown reaches over it.
lots = mask(town["parking"])
# Boats on stands, a fuel canopy and patio umbrellas, judged by eye.
clutter = [(-38, 280, -8, 352), (0, 628, 24, 660), (-62, 268, -42, 316)]
beside = nd.distance_transform_edt(~roofs) / k
blocked = streets | roofs | ~shore
_, nearest = nd.distance_transform_edt(blocked, return_indices=True)
trees = []
for (z, x), h, r in zip(place, tallest, radius):
    j, i = min(size - 1, int((z - top) * k)), min(size - 1, int((x - left) * k))
    if blocked[j, i]:
        b, a = nearest[:, j, i]
        moved = math.hypot(a - i, b - j) / k
        if moved > min(3.5, r) or h < 4:
            continue
        x, z, j, i = a / k + left + 0.25, b / k + top + 0.25, b, a
    # Vans in a lot, lamp posts, hydro poles and gutters are not trees.
    if any(a < x < c and b < z < d and h < 6 for a, b, c, d in clutter):
        continue
    if r < 1.15 or r < 1.5 and h / r > 5 or lots[j, i] and h < 4.5 or beside[j, i] < 1.6 and r < 1.7:
        continue
    trees.append((float(x), float(z), float(h), float(r)))
# Tall crowns are conifers here. LidarBC flew in February, so bare maples and
# alders come back lower and wider than firs and cedars.
def conifer(h, r):
    return int(h > 18 or h > 9 and r / h < 0.15)


# Draw every tree where people walk. Beyond it keep the tallest of each clump.
trees.sort(key=lambda t: -t[2])
village = lambda x, z: -330 < x < 240 and 90 < z < 760
cells, kept = {}, []
for x, z, h, r in trees:
    gap = 0.75 * min(r, 3) + 0.6 if village(x, z) else 10
    if not village(x, z) and h < 5:
        continue
    i, j = int(x // 8), int(z // 8)
    if any(math.hypot(x - u, z - v) < gap for a in (-1, 0, 1) for b in (-1, 0, 1) for u, v in cells.get((i + a, j + b), ())):
        continue
    cells.setdefault((i, j), []).append((x, z))
    kept.append((x, z, h, r))
flat = [q for x, z, h, r in sorted(kept) for q in (round(x * 10), round(z * 10), round(h * 10), round(r * 10), conifer(h, r))]
print(len(trees), "crowns,", len(kept), "kept,", sum(village(x, z) for x, z, *_ in kept), "in the village")

data = dict(
    attribution="Contains information licensed under the Open Government Licence - British Columbia (LidarBC, 2024). "
                "Building outlines © OpenStreetMap contributors, ODbL 1.0.",
    license=["https://www2.gov.bc.ca/gov/content/data/policy-standards/open-data/open-government-licence-bc", "https://opendatacommons.org/licenses/odbl/1-0/"],
    source=base, palette=palette, trees=flat, buildings=buildings, extra=extra)
old.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False) + "\n")
