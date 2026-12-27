# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "rasterio", "scipy"]
# ///
"""uv run island/corridor.py /path/to/tile-cache

LidarBC 1 m bare earth, OGL-BC. Average before reducing to 20 m. Retain
the existing contour mesh at the coast, village grades and outer seams.
Coordinates relative to Ganges, EPSG:3157, south positive.
"""
import gzip
import json
from pathlib import Path
import sys
from urllib.request import urlretrieve

import numpy as np
import rasterio
from rasterio.warp import reproject, Resampling
from scipy.ndimage import distance_transform_edt
from scipy.spatial import cKDTree

root = Path(__file__).parent
cache = Path(sys.argv[1])
cache.mkdir(parents=True, exist_ok=True)
axis = np.arange(0, 4721, 20)
x, z = np.meshgrid(axis, axis + 5040)
dem = np.full(x.shape, np.nan, 'f4')
# The source sheets overlap by a few pixels. Mosaic in UTM before averaging
# so that a sheet boundary never gets treated as a low elevation.
mosaic = np.full((4740, 4740), np.nan, 'f4')
for sheet, parts in [('073_4', '13 14 23 31 32 33 34 41 43'), ('083_2', '11 12 13 14 21 23')]:
    for a, b in parts.split():
        end = '05' if sheet == '073_4' and a+b in ('13', '14', '31', '32', '33') else '04'
        name = f'bc_092b{sheet}_{a}_{b}_xli1m_utm10_20240204_202402{end}.tif'
        path = cache / name
        if not path.exists():
            urlretrieve('https://nrs.objectstore.gov.bc.ca/gdwuts/092/092b/2024/dem/' + name, path)
        with rasterio.open(path) as src:
            assert src.crs.to_epsg() == 6653 and src.res == (1, 1)
            reproject(rasterio.band(src, 1), mosaic, dst_crs=src.crs, dst_nodata=np.nan,
                      dst_transform=rasterio.transform.from_origin(463340, 5406720, 1, 1),
                      init_dest_nodata=False, resampling=Resampling.nearest)
dem[:] = mosaic.reshape(len(axis), 20, len(axis), 20).mean(axis=(1, 3))

raw = np.frombuffer(gzip.decompress((root / 'relief.bin').read_bytes()), '<i2')
n = raw[0]
h = raw[n+1:].reshape(n, n)
# Exact triangle interpolation, including the diagonal at cell centres.
i, j = (x+10000)//40, (z+10000)//40
u, v = x%40/40, z%40/40
base = ((1-u-v)*h[j, i] + u*h[j, i+1] + v*h[j+1, i])/10

def smooth(t):
    t = np.clip(t, 0, 1)
    return t*t*(3-2*t)

# Keep the cartographic road on the original grade through bends. Measure
# distance to the entire polyline, sampling at most one metre apart.
road = json.loads((root / 'fulford-ganges-osm.json').read_text())['coordinates']
e, north = rasterio.warp.transform('EPSG:4326', 'EPSG:3157', *zip(*road))
points = np.column_stack((np.array(e)-463350, 5411750-np.array(north)))
line = np.vstack([np.linspace(a, b, int(np.linalg.norm(a-b))+2) for a, b in zip(points, points[1:])])
distance = cKDTree(line).query(np.stack((x, z), axis=-1))[0]
edge = np.minimum.reduce([x, 4720-x, z-5040, 9760-z])
village = np.maximum.reduce([3130-x, x-4150, 9400-z, z-10210])
valid = np.isfinite(dem) & (dem > 4) & (base > 5)
weight = (smooth(edge/240) * smooth((village-280)/280) * smooth((distance-32)/125)
          * smooth((distance_transform_edt(valid)-1)/5))
# Reject isolated gross disagreements with the authored hills.
weight *= 1-smooth((np.abs(np.nan_to_num(dem)-base)-20)/25)
height = base + weight * (np.nan_to_num(dem)-base)
print('Valid cells', valid.sum(), 'blended cells', (weight>0).sum(), 'max change', abs(height-base).max())
assert (weight > 0).sum() > 15000
data = np.r_[len(axis), axis, np.rint(height.ravel()*10)].astype('<i2')
(root / 'corridor.bin').write_bytes(gzip.compress(data.tobytes(), mtime=0))
