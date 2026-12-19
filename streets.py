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
    # Estimate ridge heights where the mapped outline has no survey height.
    size = (max(xs) - min(xs)) * (max(zs) - min(zs))
    height = 8 if size > 420 else 6 if size > 120 else 4.5
    if tags.get("name") == "Mariner's Loft":
        height = 11
    if tags.get("building:levels", "").isdigit():
        height = int(tags["building:levels"]) * 3 + 2
    buildings.append(dict(rings=[path], height=height, base=0))

if len(buildings) < 250 or len(roads) < 180:
    raise ValueError("Incomplete Ganges extract")
data = dict(attribution="© OpenStreetMap contributors", license="https://opendatacommons.org/licenses/odbl/1-0/",
            source=source, buildings=buildings, roads=roads, parking=parking)
Path(__file__).with_name("ganges-osm.json").write_text(json.dumps(data, separators=(",", ":")) + "\n")
print(len(buildings), "buildings,", len(roads), "road and path segments,", len(parking), "parking areas")
