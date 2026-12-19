# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "scipy", "pyshp", "shapely"]
# ///
"""uv run island/build.py [SS_CONTOUR_10M.ZIP]. Preserve the detailed Ganges grid."""
import gzip
from pathlib import Path
import sys
import numpy as np
import shapefile
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import distance_transform_edt, gaussian_filter
from shapely import Polygon, LineString, contains_xy, prepare

source = 'https://islandstrust.bc.ca/DATA/SS/Shapefile/SS_CONTOUR_10M.ZIP'
grid = np.arange(-10000, 16321, 40)
x, z = np.meshgrid(grid, grid)
land = np.zeros_like(x, dtype=bool)
samples = []
with shapefile.Reader(sys.argv[1] if len(sys.argv) > 1 else source) as reader:
    for row in reader.iterShapeRecords():
        points = (np.array(row.shape.points) - [463350, 5411750]) * [1,-1]
        elevation = row.record[0]
        if elevation == 0:
            coast = Polygon(points).buffer(0)
            prepare(coast)
            land |= contains_xy(coast, x, z)
        line = LineString(points).simplify(4).segmentize(40)
        xy = np.array(line.coords)
        samples.append(np.c_[xy, np.full(len(xy), elevation)])
data = np.vstack(samples)
height = LinearNDInterpolator(data[:,:2], data[:,2], fill_value=0)(x,z)
height = np.where(land, np.maximum(height, 4), -np.minimum(15, distance_transform_edt(~land)*6))
height = gaussian_filter(height, .48)
# Blend the surrounding hills into the slopes in fulford/coast.py. Leave
# the lower village and coves clear of the coarse grid under the model.
dx, dz = x-3550, z-9750
slope = np.maximum(dx-144, -dz-55)
distance = np.maximum.reduce([-dx-420, dx-600, -dz-350, dz-460])
blend = np.clip((distance+60)/330, 0, 1)
bank = 3 + .27*slope + np.clip((slope-90)/18, -12, 6)
# Limit the seaward slope along the curving east bank.
coast = 185 + .47*np.maximum(0, dz-190) + 9*np.sin(dz/47)
bank = np.where(dz > 170, np.minimum(bank, np.maximum(-12, (dx-coast)*.48)), bank)
bank = np.where((dx < 200) & (dz > -70), -10, bank)
bank = np.where((dx < -320) & (dz < -75), np.maximum(bank, 4), bank)
height = bank*(1-blend) + height*blend
raw = np.r_[len(grid), grid, np.round(height.ravel()*10)].astype('<i2')
Path(__file__).with_name('relief.bin').write_bytes(gzip.compress(raw.tobytes(), mtime=0))
print(height.shape, height.min(), height.max())
