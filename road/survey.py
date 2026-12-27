# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy==2.3.5", "scipy==1.16.3", "scikit-image==0.25.2", "pillow==12.0.0", "rasterio==1.4.4", "shapely==2.1.2"]
# ///
"""Measure the 14 km of Fulford-Ganges Road between the two villages.

Reads the province's open 1 m LiDAR and OpenStreetMap, and writes corridor.bin,
a gzipped file with a JSON header (roads, buildings, water and fields) followed
by the ground near the road on a 4 m grid, its cover, and every tree.

Usage: uv run road/survey.py [folder for the downloads]
"""
from concurrent.futures import ThreadPoolExecutor
import gzip
import json
import math
from pathlib import Path
import struct
import sys
import urllib.parse
import urllib.request

import numpy as np
from PIL import Image, ImageDraw
import rasterio
from rasterio.transform import from_origin
from rasterio.warp import Resampling, reproject, transform
from scipy import ndimage as nd
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import substring

here = Path(__file__).parent
sys.path.insert(0, str(here.parent))
from roofs import Roofs  # noqa: E402

folder = Path(sys.argv[1]) if len(sys.argv) > 1 else here / ".lidar"
base = "https://nrs.objectstore.gov.bc.ca/gdwuts/092/092b/2024/"
sheets = """092b073_3_4_2_0205 092b073_3_4_4_0205 092b073_4_1_3_0205 092b073_4_1_4_0205 092b073_4_2_3_0204 092b073_4_3_1_0205
092b073_4_3_2_0205 092b073_4_3_3_0205 092b083_1_4_4_0204 092b083_2_1_1_0204 092b083_2_1_2_0204 092b083_2_1_3_0204 092b083_2_1_4_0204
092b083_2_3_1_0204 092b083_2_3_2_0204 092b083_2_3_3_0204 092b083_3_2_2_0204 092b083_4_1_1_0204""".split()
left, top, width, height = -900, 700, 5000, 9500  # Metres, one sample each.
east, south = 3550, 9750  # Where the Fulford model stands.
cell, tile = 4, 160
wide = 210  # Beyond this the coarse island contours carry on,
open_wide = 760  # except across open fields, out to their far edge.


def download(url, path):
    if not path.exists():
        urllib.request.urlretrieve(url, path.with_suffix(".part"))
        path.with_suffix(".part").rename(path)


def surfaces():
    (folder / "lidar").mkdir(parents=True, exist_ok=True)
    cache = folder / "grid.npz"
    if cache.exists():
        grids = np.load(cache)
        return grids["dsm"], grids["dem"]
    jobs, grids = [], {}
    for kind in ("dsm", "dem"):
        for s in sheets:
            name = f"bc_{s[:13]}_xli1m_utm10_20240204_2024{s[14:]}{'_dsm' if kind == 'dsm' else ''}.tif"
            jobs.append((kind, f"{base}{kind}/{name}", folder / "lidar" / name))
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(lambda j: download(*j[1:]), jobs))
    for kind, _, path in jobs:
        out = grids.setdefault(kind, np.full((height, width), np.nan, "f4"))
        part = np.full_like(out, np.nan)
        with rasterio.open(path) as source:
            reproject(rasterio.band(source, 1), part, dst_crs="EPSG:3157", dst_nodata=np.nan,
                      dst_transform=from_origin(463350 + left, 5411750 - top, 1, 1), resampling=Resampling.bilinear)
        np.copyto(out, part, where=np.isnan(out))
    np.savez(cache, **grids)
    return grids["dsm"], grids["dem"]


def openstreetmap():
    path = folder / "osm.json"
    if not path.exists():
        area = "(48.763,-123.52,48.856,-123.445)"
        kinds = ("building", "highway", "natural", "landuse", "leisure", "amenity")
        query = "[out:json][timeout:90];(" + "".join(f'way["{k}"]{area};' for k in kinds) + ");out geom;"
        request = urllib.request.Request("https://overpass-api.de/api/interpreter", urllib.parse.urlencode({"data": query}).encode(),
                                         {"User-Agent": "map-research"})
        path.write_bytes(urllib.request.urlopen(request, timeout=120).read())
    found = []
    for e in json.loads(path.read_text())["elements"]:
        if e["type"] == "way" and len(e.get("geometry", [])) > 1 and "tags" in e:
            found.append((e["id"], e["tags"], world([(g["lon"], g["lat"]) for g in e["geometry"]])))
    return found


def world(points):
    e, n = transform("EPSG:4326", "EPSG:3157", *zip(*points))
    return [(a - 463350, 5411750 - b) for a, b in zip(e, n)]


def sample(grid, x, z):
    return nd.map_coordinates(grid, [np.asarray(z) - top - 0.5, np.asarray(x) - left - 0.5], order=1, mode="nearest")


def paint(shapes, line=0):
    image = Image.new("1", (width, height))
    draw = ImageDraw.Draw(image)
    for shape in shapes:
        points = [(x - left, z - top) for x, z in shape]
        draw.line(points, fill=1, width=line, joint="curve") if line else draw.polygon(points, fill=1)
    return np.array(image)


def tidy(points, places=1):
    return [[round(float(x), places), round(float(z), places)] for x, z in points]


dsm, dem = surfaces()
osm = openstreetmap()
bare = np.nan_to_num(dem, nan=-2)
standing = np.nan_to_num(dsm - dem).clip(0, 65)

# The centreline. OpenStreetMap can be a metre or two off, so slide each point
# sideways to the flattest strip of ground, without sudden steps.
mapped = LineString(world(json.loads((here.parent / "island/fulford-ganges-osm.json").read_text())["coordinates"]))
stations = np.arange(330, mapped.length, 5.0)
line = np.array([mapped.interpolate(s).coords[0] for s in stations])
line = np.stack([nd.gaussian_filter1d(line[:, i], 1.3) for i in (0, 1)], 1)
ahead = np.gradient(line, axis=0)
ahead /= np.linalg.norm(ahead, axis=1)[:, None]
side = np.stack([-ahead[:, 1], ahead[:, 0]], 1)
shifts = np.arange(-4, 4.01, 0.5)
across = np.arange(-3, 3.1, 0.5)
cost = np.empty((len(line), len(shifts)))
for i, shift in enumerate(shifts):
    p = line[:, None] + side[:, None] * (shift + across)[None, :, None]
    y = sample(bare, p[..., 0], p[..., 1])
    slope = (y * across).sum(1) / (across ** 2).sum()
    rough = np.abs(y - y.mean(1)[:, None] - slope[:, None] * across).max(1)
    cost[:, i] = nd.uniform_filter1d(np.minimum(rough, 0.6), 5) + 0.012 * abs(shift)
total, back = cost.copy(), np.zeros(cost.shape, int)
for i in range(1, len(line)):
    step = total[i - 1][None] + 0.12 * np.abs(shifts[:, None] - shifts[None])
    back[i] = step.argmin(1)
    total[i] += step.min(1)
k = total[-1].argmin()
slide = np.empty(len(line))
for i in range(len(line) - 1, -1, -1):
    slide[i] = shifts[k]
    k = back[i, k]
# Both villages already draw their own end of it.
ease = np.clip((line[:, 1] - 890) / 160, 0, 1) * np.clip((east - 420 - line[:, 0]) / 120, 0, 1)
line += side * (nd.gaussian_filter1d(slide, 3) * ease)[:, None]
u, v = line[:, 0] - east, line[:, 1] - south
turn = np.clip((u + 360) / 122, 0, 1)
turn = turn * turn * (3 - 2 * turn)
line[:, 1] += turn * (-115.4 - v)
keep = u < -196
line = line[keep]
print("slid by", np.percentile(np.abs(slide), [50, 90, 100]))
road = LineString(line)
stations = np.array([road.project(Point(p)) for p in line])

# Its grade, taken from the crown and smoothed over the length of a car.
ahead = np.gradient(line, axis=0)
ahead /= np.linalg.norm(ahead, axis=1)[:, None]
side = np.stack([-ahead[:, 1], ahead[:, 0]], 1)
p = line[:, None] + side[:, None] * np.arange(-2.5, 2.6, 0.5)[None, :, None]
grade = np.median(sample(bare, p[..., 0], p[..., 1]), 1)
# The bridge over Fulford Creek is missing from the bare earth.
for _, tags, points in osm:
    if tags.get("bridge") and "Fulford-Ganges" in tags.get("name", ""):
        a, b = sorted(road.project(Point(points[i])) for i in (0, -1))
        over = (stations > a - 8) & (stations < b + 8)
        bridge = [round(a, 1), round(b, 1)]
        grade[over] = np.interp(stations[over], stations[~over], grade[~over])
grade = nd.gaussian_filter1d(nd.median_filter(grade, 5), 2.2)
grade = np.maximum(grade, 2.3)

# How far every metre of ground is from the road, and its grade there.
marks = np.full((height, width), -1, "i4")
for i, s in enumerate(np.arange(0, road.length, 0.5)):
    x, z = road.interpolate(s).coords[0]
    if 0 <= z - top < height and 0 <= x - left < width:
        marks[int(z - top), int(x - left)] = i
far, (j, i) = nd.distance_transform_edt(marks < 0, return_indices=True)
along = marks[j, i] * 0.5
level = np.interp(along, stations, grade).astype("f4")

landmarks = {351679622: "St Paul's", 390876598: "St Mary's", 390878478: "Burgoyne United", 372419364: "Fire hall", 416546293: "Fulford Hall"}
outlines, meadows, vines, ponds, lots, graves, courts, streets = [], [], [], [], [], [], [], []
kinds = {"secondary": 4.65, "tertiary": 3.85, "unclassified": 3.35, "residential": 3.35, "service": 2.2, "track": 2.2}
taken = {}
for number, tags, points in osm:
    shape = LineString(points)
    if shape.distance(road) > (open_wide if "building" in tags or tags.get("natural") == "water" else 260):
        continue
    kind = tags.get("highway")
    if "building" in tags and len(points) > 3:
        if number in landmarks:
            taken[landmarks[number]] = tidy(points)
        elif not points[0][1] < 880:
            outlines.append(points)
    elif kind in kinds or kind in ("path", "footway"):
        if "Fulford-Ganges" in tags.get("name", ""):
            continue
        reach = shape.intersection(road.buffer(wide))
        for part in getattr(reach, "geoms", [reach]):
            if part.geom_type == "LineString" and part.length > 6:
                run = [p for p in part.simplify(0.4).coords if p[1] > 868 and p[0] < east - 238]
                if len(run) > 1:
                    streets.append((kind, tags.get("name"), run, tags.get("access") == "private"))
    elif points[0] == points[-1] or len(points) > 3 and tags.get("natural") == "water":
        use = tags.get("landuse")
        if tags.get("natural") == "water": ponds.append(points)
        elif use == "vineyard": vines.append(points)
        elif use in ("farmland", "farmyard", "grass", "allotments", "meadow", "recreation_ground") or tags.get("leisure") in ("park", "recreation_ground"): meadows.append(points)
        elif tags.get("amenity") == "parking": lots.append(points)
        elif tags.get("amenity") == "grave_yard": graves.append(points)
        elif tags.get("leisure") == "pitch": courts.append((tags.get("sport", ""), points))
print(len(outlines), "buildings,", len(streets), "lanes,", len(ponds), "ponds,", len(vines), "vineyards,", taken.keys())

# End side roads on the centreline, where the junction marks are cleared.
joined, meets = [], []
for kind, name, run, private in streets:
    for end in (0, -1):
        p = Point(run[end])
        if road.distance(p) < 9:
            run[end] = road.interpolate(road.project(p)).coords[0]
            if kind not in ("path", "footway"):
                meets.append(road.project(p))
    joined.append((kind, name, run, private))
streets = joined

# Farms further out count where their fields run up to the road.
canopy = nd.gaussian_filter((standing > 3.2).astype("f4"), 5)
fields = nd.binary_opening((canopy < 0.36) & (bare > 1.2) & (far < open_wide), iterations=14)
spread, _ = nd.label(fields | (far < wide - 30))
fields = nd.binary_dilation(spread == spread[far < 1][0], iterations=62)
region = (far < wide) | (nd.gaussian_filter(fields.astype("f4"), 9) > 0.5)
region = nd.gaussian_filter(region.astype("f4"), 9) > 0.5
region[far < wide - 24] = True
def inside(points):
    x, z = np.mean(points, 0) - (left, top)
    return 0 <= x < width and 0 <= z < height and region[int(z), int(x)] and LineString(points).distance(road) < open_wide - 40
outlines = [p for p in outlines if inside(p)]
ponds = [p for p in ponds if LineString(p).distance(road) < 200 or inside(p)]

roofs = paint(outlines + list(taken.values()))
near_roof = nd.distance_transform_edt(~roofs)
lanes = np.zeros((height, width), bool)
for kind, _, run, _ in streets:
    lanes |= paint([run], round(2 * kinds.get(kind, 0.9) + 1))
water = paint(ponds)

# Ground: smooth the bare earth, then lay the road bed on it.
soft = nd.gaussian_filter(bare, 1.7)
blend = np.clip((far - 6.6) / 6.5, 0, 1)
blend = blend * blend * (3 - 2 * blend)
ground = level * (1 - blend) + soft * blend
ground[water & (far > 9)] -= 1.1
ground[(bare < 0.7) & (far > 9)] = -1.6

# Cover: 0 woodland, 1 pasture, 2 lawn, 3 gravel, 4 vines, 5 paved, 6 mud under water.
cover = np.where(canopy > 0.42, 0, 1).astype("u1")
cover[(near_roof < 22) & (canopy < 0.6)] = 2
cover[paint(graves + [p for s, p in courts if s == "baseball"])] = 2
cover[paint(vines)] = 4
cover[paint(lots)] = 3
cover[paint([p for s, p in courts if s != "baseball"])] = 5
cover[water | (bare < 0.9)] = 6
cover[far < 9] = np.where(canopy > 0.6, 0, 1)[far < 9]

# The yards of the two halls, levelled where a slab or a terrace covers the ground.
def yard(origin, across, x0, z0, x1, z1):
    (ox, oz), (c, s) = origin, across
    return paint([[(ox + x * c - z * s, oz + x * s + z * c) for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))]])
hall, fire, paul = [(2388.2, 9493.4), (0.917, 0.399)], [(1846.2, 9292.5), (-0.914, -0.405)], [(2945.7, 9514.3), (0.474, -0.88)]
for shape in (yard(*hall, -26, -15, -1, 9), yard(*hall, -2, 1.5, 39, 9), yard(*fire, -27, 11, 6, 40), yard(*fire, 0.5, -9, 6, 12), yard(*fire, -27, -8, 0, 0)):
    cover[shape & (far > 4)] = 3
cover[yard(*fire, -21, 11, -2.5, 20)] = 5
for shape, height_of in ((yard(*fire, -22, -1, 2, 20), 12.98), (yard(*paul, -2, 11, 9, 18), 9.2)):
    weight = np.clip(1 - nd.distance_transform_edt(~shape) / 7, 0, 1) * np.clip((far - 6) / 5, 0, 1)
    weight = weight * weight * (3 - 2 * weight)
    ground += (np.where(ground > height_of, height_of, ground if height_of < 10 else height_of) - ground) * weight

zz, xx = np.mgrid[top:top + height, left:left + width]
region |= (xx > east - 440) & (xx < east - 236) & (zz > south - 360) & (zz < south - 30)
# How much of the coarse contours to mix in towards the outer edge, and of
# Ganges's own ground where its road takes over.
inner = nd.distance_transform_edt(np.pad(region, 1, constant_values=True))[1:-1, 1:-1]
mix = np.clip((86 - inner) / 28, 0, 1)
mix = np.maximum(mix, np.clip((960 - zz) / 45, 0, 1))
# corridor.ts climbs to the Fulford model's avenue over the last stretch.
mix = np.where(xx > east - 392, mix * (inner < 86) * (zz < south - 330), mix)
tiles, heights, covers = [], [], []
for tz in range(math.floor(860 / tile), math.floor(9900 / tile) + 1):
    for tx in range(math.floor(left / tile) + 1, math.floor(3400 / tile) + 1):
        xs = np.arange(tx * tile, (tx + 1) * tile + 1, cell)
        zs = np.arange(tz * tile, (tz + 1) * tile + 1, cell)
        gi, gj = np.clip(xs - left, 0, width - 1), np.clip(zs - top, 0, height - 1)
        known = region[np.ix_(gj, gi)]
        if not known.any():
            continue
        gx, gz = np.meshgrid(xs, zs)
        y = np.round(sample(ground, gx, gz) * 40).astype("i4")
        y[~known] = -32768
        # Carry the last height outward so the differences stay small.
        fill = nd.distance_transform_edt(~known, return_distances=False, return_indices=True)
        full = y[tuple(fill)]
        code = full.copy()
        code[:, 1:] -= full[:, :-1]
        code[1:] -= full[:-1]
        code[1:, 1:] += full[:-1, :-1]
        tiles.append([tx, tz])
        heights.append(code.astype("i2"))
        covers.append(np.where(known, cover[np.ix_(gj, gi)] + 16 * np.round(mix[np.ix_(gj, gi)] * 14), 255).astype("u1"))
print(len(tiles), "tiles")

# Trees. Each crown is a hill in the smoothed canopy.
blocked = roofs | lanes | water | (far < 7) | (bare < 1.2)
top_of = nd.gaussian_filter(standing, 1.0)
top_of[nd.binary_dilation(roofs, iterations=1)] = 0
trees = []
rim = nd.distance_transform_edt(~region) < 60
window = np.isfinite(dsm) & (zz > 868)
for lower, upper, size, least in ((0, 95, 3, 2.4), (95, 230, 7, 5), (230, open_wide + 60, 13, 7)):
    crest = (nd.maximum_filter(top_of, size) == top_of) & (top_of > least) & (far >= lower) & (far < upper) & window & ((far < 460) | rim)
    zs, xs = np.nonzero(crest)
    for z, x in zip(zs, xs):
        h = float(standing[max(0, z - 1):z + 2, max(0, x - 1):x + 2].max())
        ring = standing[max(0, z - 4):z + 5, max(0, x - 4):x + 5]
        r = math.sqrt(np.count_nonzero(ring > h * 0.55) / math.pi)
        # Poles, wires and signs come back as single tall samples.
        if lower == 0 and (r < 0.9 or h > 5 and r < 1.3) or h > 58:
            continue
        # A trunk stands beside the road, even where its crown reaches over it.
        if blocked[z, x]:
            continue
        trees.append((x + left + 0.5, z + top + 0.5, h, max(1.0, r), int(h > 17 or h > 9 and r / h < 0.16)))
trees.sort(key=lambda t: -t[2])
bins, kept = {}, []
for t in trees:
    x, z, h, r, _ = t
    d = far[int(z - top), int(x - left)]
    gap = 0.6 + 0.55 * min(r, 3.5) if d < 60 else 4.4 if d < 95 else 8 if d < 230 else 12.5
    a, b = int(x // 13), int(z // 13)
    if any(math.hypot(x - q, z - w) < gap for m in (-1, 0, 1) for n in (-1, 0, 1) for q, w in bins.get((a + m, b + n), ())):
        continue
    bins.setdefault((a, b), []).append((x, z))
    kept.append(t)
groups = {}
for t in kept:
    groups.setdefault((math.floor(t[0] / tile), math.floor(t[1] / tile)), []).append(t)
stands, plants = [], []
for (tx, tz), members in sorted(groups.items(), key=lambda g: (g[0][1], g[0][0])):
    stands += [tx, tz, len(members)]
    for x, z, h, r, conifer in sorted(members):
        plants.append((min(255, round((x / tile - tx) * 256)), min(255, round((z / tile - tz) * 256)), min(255, round(h * 4)), min(127, round(r * 12)) + 128 * conifer))
print(len(trees), "crowns,", len(kept), "kept")

fitter = Roofs(np.nan_to_num(dsm), np.nan_to_num(dem), left, top, 1)
buildings = []
for ring in outlines:
    try:
        entry, _, _ = fitter.measure([ring])
    except (ValueError, IndexError):
        continue
    if entry["parts"] and Polygon(ring).area > 9:
        buildings.append(dict(ring=tidy(ring), at=entry["at"], parts=entry["parts"]))
print(len(buildings), "roofs")

near = lambda points, d: LineString(points).distance(road) < d
cuts = [0, *sorted(meets), road.length]
main = [road.coords[0]]
for a, b in zip(cuts, cuts[1:]):
    if b - a > 1:
        main += list(substring(road, a, b).simplify(0.05).coords)[1:]
header = dict(
    attribution="Contains information licensed under the Open Government Licence - British Columbia (LidarBC, 2024). "
                "Roads, buildings, water and fields © OpenStreetMap contributors, ODbL 1.0.",
    license=["https://www2.gov.bc.ca/gov/content/data/policy-standards/open-data/open-government-licence-bc", "https://opendatacommons.org/licenses/odbl/1-0/"],
    line=[[round(float(x), 1), round(float(z), 1), round(float(y), 2)] for (x, z), y in zip(line, grade)], bridge=bridge,
    palette=json.loads((here.parent / "ganges-survey.json").read_text())["palette"],
    roads=[dict(kind="secondary", name="Fulford-Ganges Road", path=tidy(main))] + [dict(kind={"track": "service", "footway": "path"}.get(k, k), path=tidy(p), **({"name": n} if n else {})) for k, n, p, _ in streets],
    buildings=buildings, landmarks=taken,
    water=[dict(ring=tidy(p), level=round(float(np.median(bare[paint([p])])), 2)) for p in ponds if paint([p]).any()],
    vines=[tidy(p) for p in vines if near(p, 130)], graves=[tidy(p) for p in graves], courts=[[s, tidy(p)] for s, p in courts if near(p, 200)],
    tiles=[q for t in tiles for q in t], stands=stands)
data = json.dumps(header, separators=(",", ":"), ensure_ascii=False).encode()
data += b" " * (-len(data) % 4)
code = np.stack(heights)
low, high = (code & 255).astype("u1"), (code >> 8).astype("i1").astype("u1")
body = struct.pack("<I", len(data)) + data + low.tobytes() + high.tobytes() + np.stack(covers).tobytes() + np.array(plants, "u1").T.tobytes()
(here / "corridor.bin").write_bytes(gzip.compress(body, 9, mtime=0))
for name, part in (("header", data), ("heights", low.tobytes() + high.tobytes()), ("cover", np.stack(covers).tobytes()), ("trees", np.array(plants, "u1").T.tobytes())):
    print(name, len(gzip.compress(part, 9)))
