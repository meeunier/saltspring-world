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
top_surface = np.nan_to_num(dsm)
town = json.loads((root / "ganges-osm.json").read_text())
outlines = [b["rings"] for b in town["buildings"]]
shore = nd.binary_opening(np.nan_to_num(dem, nan=-1) > 1.7, iterations=5)


# Roofs. A roof is a set of overlapping blocks: the largest rectangles that fit
# the outline, each with the simplest shape that explains the measured heights.
def sample(grid, x, z):
    return nd.map_coordinates(grid, [(z - top) * k - 0.5, (x - left) * k - 0.5], order=1, mode="nearest")


def heading(ring):
    turns = {}
    for (x, z), (u, v) in zip(ring, ring[1:]):
        a = math.degrees(math.atan2(v - z, u - x)) % 90
        for bucket in (round(a / 3) % 30, (round(a / 3) + 1) % 30, (round(a / 3) - 1) % 30):
            turns.setdefault(bucket, []).append((math.hypot(u - x, v - z), a, bucket))
    best = max(turns.values(), key=lambda t: sum(l for l, _, _ in t))
    centre = best[0][2] * 3
    return math.radians(centre + sum(l * ((a - centre + 45) % 90 - 45) for l, a, _ in best) / sum(l for l, _, _ in best))


def blocks(rings, angle):
    c, s = math.cos(angle), math.sin(angle)
    turned = [[(x * c + z * s, z * c - x * s) for x, z in ring] for ring in rings]
    lines = []
    for axis in (0, 1):
        cuts = sorted(p[axis] for p in turned[0])
        kept = [cuts[0]]
        for cut in cuts:
            if cut - kept[-1] > 1.2:
                kept.append(cut)
        kept[-1] = cuts[-1] if len(kept) > 1 else kept[-1]
        lines.append(kept)
    us, vs = lines
    if len(us) < 2 or len(vs) < 2:
        return []
    fine = 8
    image = Image.new("L", (round((us[-1] - us[0]) * fine) + 1, round((vs[-1] - vs[0]) * fine) + 1))
    draw = ImageDraw.Draw(image)
    for ring, fill in zip(turned, [1] + [0] * 9):
        draw.polygon([((u - us[0]) * fine, (v - vs[0]) * fine) for u, v in ring], fill=fill)
    inside = np.array(image)
    iu, iv = ([round((q - line[0]) * fine) for q in line] for line in lines)
    full = np.array([[inside[iv[j]:iv[j + 1], iu[i]:iu[i + 1]].mean() > 0.62 for i in range(len(us) - 1)] for j in range(len(vs) - 1)])
    area = np.outer(np.diff(vs), np.diff(us))
    left_over, total, found = full.copy(), (area * full).sum(), []
    while total and len(found) < 7 and (area * left_over).sum() > max(4, 0.03 * total):
        best = (0,)
        for j in range(len(vs) - 1):
            for i in range(len(us) - 1):
                right = len(us) - 1
                for b in range(j, len(vs) - 1):
                    run = i
                    while run < right and full[b, run]:
                        run += 1
                    right = run
                    if right == i:
                        break
                    gain = (area * left_over)[j:b + 1, i:right].sum()
                    whole = area[j:b + 1, i:right].sum()
                    if gain > max(3, 0.03 * total):
                        best = max(best, (gain + 0.05 * whole, i, j, right, b + 1))
        if len(best) == 1:
            break
        _, i, j, right, below = best
        left_over[j:below, i:right] = False
        found.append((us[i], vs[j], us[right], vs[below]))
    return found


def fit(rect, angle, ground, others):
    u0, v0, u1, v1 = rect
    a, b = (u1 - u0) / 2, (v1 - v0) / 2
    c, s = math.cos(angle), math.sin(angle)
    mu, mv = (u0 + u1) / 2, (v0 + v1) / 2
    u, v = np.meshgrid(np.arange(-a + 0.8, a - 0.7, 0.5), np.arange(-b + 0.8, b - 0.7, 0.5))
    u, v = u.ravel(), v.ravel()
    if u.size < 12:
        u, v = (g.ravel() for g in np.meshgrid(np.linspace(-a / 2, a / 2, 4), np.linspace(-b / 2, b / 2, 4)))
    # A fitted slope never rises past the heights measured on the roof itself.
    x, z = (u + mu) * c - (v + mv) * s, (u + mu) * s + (v + mv) * c
    lowest, highest = np.percentile(sample(top_surface, x, z) - ground, [3, 97])
    # Skip the parts of a wing that lie under a larger block.
    keep = np.ones(u.shape, bool)
    for p in others:
        keep &= ~((u + mu > p[0]) & (u + mu < p[2]) & (v + mv > p[1]) & (v + mv < p[3]))
    if keep.sum() > 12:
        u, v = u[keep], v[keep]
    x, z = (u + mu) * c - (v + mv) * s, (u + mu) * s + (v + mv) * c
    y = sample(top_surface, x, z) - ground
    shapes = {
        "flat": None, "gable": b - np.abs(v), "cross": a - np.abs(u), "hip": np.minimum(a - np.abs(u), b - np.abs(v)),
        "shed": v + b, "side": u + a,
    }
    best = None
    for name, rise in shapes.items():
        weight = np.ones(y.shape)
        for _ in range(8):
            if rise is None:
                eave, pitch = np.average(y, weights=weight), 0
            else:
                mean, middle = np.average(y, weights=weight), np.average(rise, weights=weight)
                pitch = np.average((y - mean) * (rise - middle), weights=weight) / max(np.average((rise - middle) ** 2, weights=weight), 1e-6)
                eave = mean - pitch * middle
            miss = np.abs(y - eave - (pitch * rise if rise is not None else 0))
            weight = 1 / np.maximum(miss, 0.15)
        error = np.median(miss) + (0 if rise is None else 0.05)
        reach = 0 if rise is None else pitch * {"gable": b, "cross": a, "hip": min(a, b), "shed": 2 * b, "side": 2 * a}[name]
        if rise is not None and (abs(reach) < 0.5 or name in ("gable", "cross", "hip") and pitch < 0.08):
            continue
        if best is None or error < best[0] - 0.02:
            best = (error, name, eave, eave + reach)
    error, name, eave, ridge = best
    eave, ridge = (float(np.clip(y, lowest - 0.6, highest + 0.4)) for y in (eave, ridge))
    trusted = error < 0.9 and 1.9 < max(eave, ridge) < 22
    if not trusted:  # A tree hides the roof. Assume a plain gable.
        name, eave, ridge = ("gable" if a >= b else "cross"), 2.7, 2.7 + min(2.4, min(a, b) * 0.45)
    # Give every ridge the block's own long axis, so the renderer needs four shapes.
    along, across, turn = 2 * a, 2 * b, angle
    if name in ("cross", "side"):
        name, along, across, turn = {"cross": "gable", "side": "shed"}[name], 2 * b, 2 * a, angle + math.pi / 2
        # Turning by a quarter puts local +v along -u.
        if best[1] == "side" and trusted:
            eave, ridge = ridge, eave
    x, z = mu * c - mv * s, mu * s + mv * c
    low = max(2.1, eave)
    return [round(x, 1), round(z, 1), round(turn, 3), round(along, 1), round(across, 1), name, round(low, 1), round(max(ridge, 2.1 if name == "shed" else low), 1)], trusted


def datum(ring):
    # The ground beside the walls, read from a window around the building.
    xs, zs = zip(*ring)
    i, j = max(0, int((min(xs) - left - 4) * k)), max(0, int((min(zs) - top - 4) * k))
    window = np.s_[j:int((max(zs) - top + 4) * k), i:int((max(xs) - left + 4) * k)]
    near = dem[window]
    image = Image.new("1", near.shape[::-1])
    ImageDraw.Draw(image).polygon([((x - left) * k - i, (z - top) * k - j) for x, z in ring], fill=1)
    away = nd.distance_transform_edt(~np.array(image)) / k
    return float(np.nanmedian(near[(away > 0.6) & (away < 2.5)]))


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
    angle = heading(rings[0])
    ground, rects, parts, seen = datum(rings[0]), blocks(rings, angle), [], 0
    for i, rect in enumerate(rects):
        part, trusted = fit(rect, angle, ground, rects[:i])
        parts.append(part)
        seen += trusted
    at = [round(sum(p[i] for p in rings[0][:-1]) / (len(rings[0]) - 1), 1) for i in (0, 1)]
    entry = dict(at=at, parts=parts)
    if tuple(at) in colours:
        entry["roof"] = colours[tuple(at)]
    if any(math.dist(at, p) < 9 for p in modelled):
        entry["modelled"] = True
    return entry, seen, len(rects)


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
