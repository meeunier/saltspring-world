# /// script
# requires-python = ">=3.11"
# dependencies = ["pyproj==3.8.0"]
# ///
"""Rebuild the public town layer from a single OpenStreetMap map response."""
import json
from pathlib import Path
import sys
from urllib.request import Request, urlopen
from pyproj import Transformer

source = "https://api.openstreetmap.org/api/0.6/map.json?bbox=-123.509,48.85,-123.486,48.865"
if len(sys.argv) > 1:
    elements = json.loads(Path(sys.argv[1]).read_bytes())["elements"]
else:
    with urlopen(Request(source, headers={"User-Agent": "saltspring-world/1.0"}), timeout=45) as response:
        elements = json.load(response)["elements"]

transform = Transformer.from_crs(4326, 3157, always_xy=True)
def point(node):
    x, y = transform.transform(node["lon"], node["lat"])
    return [round(x - 463350, 1), round(5411750 - y, 1)]

nodes = {e["id"]: point(e) for e in elements if e["type"] == "node"}
ways = {e["id"]: e for e in elements if e["type"] == "way"}

# Estimate ridge heights where the mapped outline has no survey height.
def building(rings, tags):
    xs, zs = zip(*rings[0])
    size = (max(xs) - min(xs)) * (max(zs) - min(zs))
    height = 8 if size > 420 else 6 if size > 120 else 4.5
    if tags.get("name") == "Mariner's Loft":
        height = 11
    if tags.get("building:levels", "").isdigit():
        height = int(tags["building:levels"]) * 3 + 2
    return dict(rings=rings, height=height, base=0)
buildings, roads, parking = [], [], []
for way in elements:
    if way["type"] != "way":
        continue
    tags = way.get("tags", {})
    path = [nodes[i] for i in way["nodes"]]
    xs, zs = zip(*path)
    if min(xs) > 1000 or max(xs) < -670 or min(zs) > 850 or max(zs) < -825:
        continue
    if "highway" in tags and "tunnel" not in tags and tags.get("area") != "yes":
        kind = tags["highway"]
        if kind in ("footway", "steps", "cycleway", "bridleway"):
            kind = "path"
        roads.append(dict(kind=kind, path=path))
    if len(path) < 4 or path[0] != path[-1]:
        continue
    if tags.get("amenity") == "parking":
        parking.append(path)
    if tags.get("building") in (None, "no", "roof"):
        continue
    buildings.append(building([path], tags))

# A building with a courtyard, such as the elementary school, is a relation.
for relation in elements:
    tags = relation.get("tags", {})
    if relation["type"] != "relation" or tags.get("building") in (None, "no", "roof"):
        continue
    rings = {"outer": [], "inner": []}
    for member in relation["members"]:
        way = ways.get(member["ref"]) if member["type"] == "way" else None
        if way and way["nodes"][0] == way["nodes"][-1]:
            rings.get(member["role"], []).append([nodes[i] for i in way["nodes"]])
    if len(rings["outer"]) == 1:
        buildings.append(building(rings["outer"] + rings["inner"], tags))

if len(buildings) < 250 or len(roads) < 180:
    raise ValueError("Incomplete Ganges extract")
data = dict(attribution="© OpenStreetMap contributors", license="https://opendatacommons.org/licenses/odbl/1-0/",
            source=source, buildings=buildings, roads=roads, parking=parking)
Path(__file__).with_name("ganges-osm.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")
print(len(buildings), "buildings,", len(roads), "road and path segments,", len(parking), "parking areas")
