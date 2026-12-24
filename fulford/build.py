# /// script
# requires-python = "==3.13.*"
# dependencies = ["bpy==5.3.1", "embreex==4.4.0.post1", "pillow==13.0.0", "numpy==2.5.5"]
# ///
"""Run uv run fulford/build.py to regenerate the Blender scene as glTF."""
from pathlib import Path
import json
import subprocess
import tempfile
import bpy
import coast, terminal, shops, waterside, morningside
from model import finish, finish_surfaces
from daylight import bake

bpy.ops.wm.read_factory_settings(use_empty=True)
coast.build()
coast.backdrop()
terminal.build()
finish('Fulford ferry landing')
shops.build()
waterside.build()
morningside.build()
finish('Village shops')
finish_surfaces()
bpy.data.objects['Village streetscape']['planting'] = json.dumps(coast.planting, separators=(',',':'))
bpy.data.objects['Village streetscape']['vehicles'] = json.dumps(terminal.vehicles, separators=(',',':'))
bake()
bpy.data.objects.remove(bpy.data.objects['Finish parking'], do_unlink=True)
with tempfile.TemporaryDirectory() as folder:
    raw = Path(folder) / 'fulford.glb'
    bpy.ops.export_scene.gltf(filepath=str(raw), export_format='GLB', export_yup=True,
                              export_extras=True, export_normals=False, export_vertex_color='ACTIVE', export_cameras=False, export_lights=False)
    subprocess.run(['node', Path(__file__).with_name('compress.mjs'), raw], check=True)
