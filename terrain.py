# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.5.5", "scipy==1.18.1", "pyshp==3.1.14", "shapely==2.2.0"]
# ///
"""Run with uv run terrain.py. Coordinates in metres east and south of the marina."""
import io
from pathlib import Path
from urllib.request import urlopen
import zipfile
import numpy as np
import shapefile
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import gaussian_filter, distance_transform_edt
from shapely import Polygon, LineString, contains_xy, prepare

url = 'https://islandstrust.bc.ca/DATA/SS/Shapefile/SS_CONTOUR_10M.ZIP'
with urlopen(url, timeout=60) as response:
    archive = zipfile.ZipFile(io.BytesIO(response.read()))
files = {k: io.BytesIO(archive.read('SS_CONTOUR_10M.' + k)) for k in ('dbf', 'shp', 'shx')}
grid = np.r_[np.arange(0, 300, 3), np.arange(300, 800, 4), np.arange(800, 1700, 18), np.arange(1700, 4900, 32)]
axis = np.r_[-grid[:0:-1], grid]
x, z = np.meshgrid(axis, axis)
land = np.zeros_like(x, dtype=bool)
samples = []
for row in shapefile.Reader(**files).iterShapeRecords():
    points = (np.array(row.shape.points) - [463350, 5411750]) * [1,-1]
    elevation = row.record[0]
    if elevation == 0:
        coast = Polygon(points).buffer(0)
        prepare(coast)
        land |= contains_xy(coast, x, z)
    line = LineString(points).simplify(1.5).segmentize(18)
    xy = np.array(line.coords)
    xy = xy[(np.abs(xy)<5400).all(axis=1)]
    samples.append(np.c_[xy, np.full(len(xy), elevation)])
data = np.vstack(samples)
height = LinearNDInterpolator(data[:,:2], data[:,2], fill_value=0)(x,z)
# Shore slopes and the underwater portion are illustrative. No soundings.
scale = np.minimum.outer(np.gradient(axis), np.gradient(axis))
inland = distance_transform_edt(land)*scale
offshore = distance_transform_edt(~land)*scale
height = np.where(land, np.maximum(height, np.minimum(4, inland*.26)), -np.minimum(12, offshore*.16))
# Model the developed waterfront as a low, level terrace. The contour spacing
# misses the small reclaimed sections at the wharves and the head of the basin.
front = Polygon([
    (-75, 216), (-49, 245), (-43, 292), (-33, 306), (-28, 344), (-12, 355),
    (-14, 378), (14, 382), (36, 399), (76, 400), (94, 415), (108, 425),
    (139, 449), (163, 469), (215, 516), (256, 535), (305, 574), (342, 610),
    (279, 588), (254, 590), (222, 586), (179, 579), (148, 565), (120, 604),
    (119, 639), (98, 665), (48, 711), (-16, 688), (-155, 775), (-165, 230)
])
quay = contains_xy(front, x, z)
distance = (distance_transform_edt(quay)-distance_transform_edt(~quay))*scale
terrace = np.clip(1.1+distance*.39, -7, 4.1)
mix = (np.clip((x+135)/60,0,1)*np.clip((350-x)/35,0,1)
       *np.clip((z-235)/65,0,1)*np.clip((735-z)/45,0,1))
# Retain the rocky point and the long stone breakwater.
mix[(x>215)&(z>600)] = 0
height += (terrace-height)*mix
height = gaussian_filter(height, .62)
out = Path(__file__).with_name('terrain.bin')
out.write_bytes(np.r_[len(axis),axis,(height.ravel()*10).round()].astype('<i2').tobytes())
print(out, height.shape, height.min(),height.max())
