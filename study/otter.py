"""Build the original river otter mesh and bind it in Blender 4.5.

Run with Python 3.11, bpy 4.5.3, numpy 1.26.4, scipy and scikit-image.
python study/otter.py [optional-output.blend] always rebuilds river-otter.glb.
The browser adds the groom, eyes, whiskers and motion at runtime.
No input images. Dimensions are artistic estimates in millimetres.
"""

import sys
from pathlib import Path
import bpy
import numpy as np
from scipy.interpolate import PchipInterpolator
from skimage.measure import marching_cubes

bpy.ops.wm.read_factory_settings(use_empty=True)
# Model faces +X. The last axis runs across the body, positive on the right.
step = 1.65
origin = np.array([-830, -12, 0])
axes = [np.arange(a, b, step, dtype="f") for a, b in zip(origin, (540, 335, 152))]
x, y, z = np.ix_(*axes)
# Tail, pelvis, ribcage, throat, braincase and bridge of the nose.
profile = np.array(
    [
        [-814, 44, 0, 0],
        [-809, 44, 7, 7],
        [-765, 40, 13, 16],
        [-660, 37, 21, 24],
        [-540, 47, 29, 34],
        [-420, 79, 44, 48],
        [-350, 129, 59, 70],
        [-290, 161, 86, 94],
        [-210, 172, 112, 111],
        [-128, 173, 110, 106],
        [-35, 172, 104, 101],
        [60, 168, 106, 100],
        [140, 167, 103, 97],
        [205, 169, 95, 86],
        [265, 172, 83, 79],
        [310, 182, 81, 79],
        [354, 192, 82, 81],
        [389, 194, 78, 79],
        [418, 193, 71, 74],
        [446, 189, 57, 63],
        [467, 182, 44, 51],
        [483, 181, 32, 36],
        [495, 185, 19, 23],
        [499, 185, 0, 0],
    ]
)
cy, ry, rz = PchipInterpolator(profile[:, 0], profile[:, 1:], axis=0)(np.clip(x.ravel(), -814, 499)).T[
    :, :, None, None
]
field = (np.sqrt((y - cy) ** 2 + (z * (ry + 1) / (rz + 1)) ** 2) - ry).astype("f")
field = np.maximum(field, np.maximum(-814 - x, x - 499))


def sculpt(center, radius, blend, *, cut=False, tilt=0, yaw=0):
    # Smooth unions and differences of local, rotated ellipsoids.
    extent = max(radius) + blend + 3
    region = tuple(slice(*a.searchsorted([c - extent, c + extent])) for a, c in zip(axes, center))
    u, v, w = np.ix_(*[a[s] - c for a, s, c in zip(axes, region, center)])
    if tilt:
        u, v = u * np.cos(tilt) + v * np.sin(tilt), v * np.cos(tilt) - u * np.sin(tilt)
    if yaw:
        u, w = u * np.cos(yaw) + w * np.sin(yaw), w * np.cos(yaw) - u * np.sin(yaw)
    d = (np.sqrt((u / radius[0]) ** 2 + (v / radius[1]) ** 2 + (w / radius[2]) ** 2) - 1) * min(radius)
    f = field[region]
    a = -f if cut else f
    united = np.minimum(a, d) - np.maximum(blend - np.abs(a - d), 0) ** 2 / (4 * blend)
    f[:] = -united if cut else united


# Thick masseters, paired whisker pads, lower jaw and lip crease.
sculpt((391, 169, 48), (55, 43, 34), 15)
sculpt((462, 174, 24), (42, 29, 32), 12)
sculpt((446, 145, 0), (46, 19, 42), 10)
sculpt((476, 151, 0), (31, 2.8, 55), 1.3, cut=True, tilt=0.035)
sculpt((504, 161, 0), (5, 12, 2), 1, cut=True)
# Supraorbital ridge and almond-shaped socket. Thin raised eyelid margins.
sculpt((419, 235, 52), (25, 10, 14), 7, tilt=-0.27, yaw=-0.55)
sculpt((432, 216, 63), (14.2, 6.6, 15), 1.7, cut=True, yaw=-0.58)
for t in np.linspace(-1, 1, 17):
    for side in [-1, 1]:
        h = 216 + side * (7.1 if side > 0 else 5.8) * (1 - t * t) - 1.8 * t
        sculpt((431 + 11 * t, h, 64 - 7.7 * t - 3 * t * t), (3.3, 2.35, 3.7), 1.5)
# Ear rim, concha and tragus.
sculpt((342, 225, 72), (17, 20, 14), 7, tilt=-0.45)
sculpt((347, 227, 84), (10, 13, 9), 2.5, cut=True, tilt=-0.42)
sculpt((351, 220, 82), (6, 6, 4), 2)
# Shoulder, elbow, carpus and folded hind leg. Five webbed digits per paw.
for front in (False, True):
    joint = 172 if front else -207
    if front:
        sculpt((156, 124, 68), (44, 79, 38), 23, tilt=0.28)
        sculpt((148, 76, 72), (29, 54, 27), 14, tilt=-0.24)
        sculpt((166, 45, 74), (20, 36, 22), 9, tilt=-0.52)
    else:
        sculpt((-207, 142, 72), (76, 101, 51), 27, tilt=-0.32)
        sculpt((-213, 84, 83), (38, 64, 35), 17, tilt=-0.68)
        sculpt((-230, 51, 82), (24, 45, 24), 9, tilt=-0.53)
    lateral = 74 if front else 82
    sculpt((joint + 4, 20, lateral), (42, 19, 29), 8)
    for toe in range(-2, 3):
        sculpt((joint + 37 - 3 * toe**2, 13, lateral + toe * 12.3), (27, 12.5, 8.5), 2.5, yaw=toe * 0.13)


def mesh(name, values, base, spacing, ratio):
    v, f, _, _ = marching_cubes(values, 0, spacing=(spacing,) * 3, allow_degenerate=False)
    v += base
    v = v[:, [0, 2, 1]] * [0.001, -0.001, 0.001]
    data = bpy.data.meshes.new(name)
    data.from_pydata(v.tolist(), [], f.tolist())
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    mirror = obj.modifiers.new("Symmetry", "MIRROR")
    mirror.use_axis[0] = False
    mirror.use_axis[1] = True
    mirror.merge_threshold = 0.00001
    bpy.ops.object.modifier_apply(modifier=mirror.name)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    smooth = obj.modifiers.new("Polish", "SMOOTH")
    smooth.factor = 0.55
    smooth.iterations = 4
    bpy.ops.object.modifier_apply(modifier=smooth.name)
    dec = obj.modifiers.new("Web", "DECIMATE")
    dec.ratio = ratio / len(data.polygons)
    bpy.ops.object.modifier_apply(modifier=dec.name)
    bpy.ops.object.shade_smooth()
    obj.select_set(False)
    print(name, len(data.vertices), len(data.polygons), flush=True)
    return obj


skin = mesh("Pelt", field, origin, step, 42500)
# A second, finer volume for the leathery nose and actual nasal openings.
step = 0.53
origin = np.array([465, 159, 0])
axes = [np.arange(a, b, step, dtype="f") for a, b in zip(origin, (526, 227, 47))]
field = np.full(tuple(map(len, axes)), 60, dtype="f")
sculpt((498, 192, 0), (17, 16, 29), 2, tilt=-0.29)
sculpt((500, 185, 0), (15, 13, 19), 4)
sculpt((510, 186, 15), (12, 5.6, 7.5), 1.2, cut=True, tilt=0.08, yaw=0.5)
sculpt((507, 184, 23), (7, 1.75, 10), 1, cut=True, yaw=-0.47)
sculpt((515, 179, 0), (3, 10, 1.1), 1, cut=True)
nose = mesh("Rhinarium", field, origin, step, 3900)

# Independent control bones, animated in model space by the map. Store the
# same weights in the editable Blender file and the glTF skin.
rig = bpy.data.armatures.new("Otter")
arm = bpy.data.objects.new("Otter", rig)
bpy.context.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
arm.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
spine = [
    ("Tip", -795, 42),
    ("TailEnd", -645, 39),
    ("TailMid", -505, 55),
    ("TailRoot", -365, 119),
    ("Pelvis", -207, 164),
    ("Loin", -92, 173),
    ("Ribs", 42, 167),
    ("Chest", 172, 163),
    ("Neck", 254, 175),
    ("Skull", 337, 194),
]
bones = {}


def bone(name, a, b):
    node = rig.edit_bones.new(name)
    node.head = (a[0] * 0.001, -a[2] * 0.001, a[1] * 0.001)
    node.tail = (b[0] * 0.001, -b[2] * 0.001, b[1] * 0.001)
    bones[name] = len(bones)


for i, (name, u, v) in enumerate(spine):
    end = spine[i + 1][1:] if i < len(spine) - 1 else (493, 188)
    bone(name, (u, v, 0), (*end, 0))
for side, sign in [("L", -1), ("R", 1)]:
    for prefix, points in [
        ("Fore", [(172, 160, 68), (141, 82, 72), (172, 20, 74), (228, 12, 74)]),
        ("Hind", [(-207, 164, 72), (-198, 95, 83), (-207, 20, 82), (-153, 12, 82)]),
    ]:
        for j, part in enumerate(["Upper", "Lower", "Paw"]):
            a, b = points[j : j + 2]
            bone(prefix + part + side, (*a[:2], a[2] * sign), (*b[:2], b[2] * sign))
bpy.ops.object.mode_set(mode="OBJECT")


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def bind(obj):
    mesh = obj.data
    xyz = np.array([v.co[:] for v in mesh.vertices]) * 1000
    x, z, y = xyz.T
    z = -z
    w = np.zeros((len(x), len(bones)))
    knots = np.array([b[1] for b in spine])
    i = np.clip(np.searchsorted(knots, x), 1, len(knots) - 1)
    f = smooth((x - knots[i - 1]) / (knots[i] - knots[i - 1]))
    w[np.arange(len(x)), i - 1] = 1 - f
    w[np.arange(len(x)), i] = f
    for prefix, center in [("Fore", 172), ("Hind", -207)]:
        near = 1 - smooth((abs(x - center) - 76) / 42)
        amount = near * (1 - smooth((y - 64) / 103)) * smooth((abs(z) - 19) / 37)
        amount = np.maximum(amount, near * (1 - smooth((y - 54) / 29)))
        w *= 1 - amount[:, None]
        upper = smooth((y - 58) / 51)
        paw = 1 - smooth((y - 22) / 29)
        for sign, side in [(-1, "L"), (1, "R")]:
            value = amount * (sign * z > 0)
            for part, a in [("Upper", upper), ("Lower", 1 - upper - paw), ("Paw", paw)]:
                w[:, bones[prefix + part + side]] = value * a
    # Limit the browser skin to four influences, including blended shoulders.
    slots = np.argsort(-w, axis=1)[:, :4]
    weights = np.take_along_axis(w, slots, axis=1)
    weights /= weights.sum(axis=1)[:, None]
    groups = [obj.vertex_groups.new(name=n) for n in bones]
    for index, row in enumerate(slots):
        for j, k in enumerate(row):
            if weights[index, j] > 0.00001:
                groups[k].add([index], float(weights[index, j]), "REPLACE")
    obj.parent = arm
    obj.modifiers.new("Skin", "ARMATURE").object = arm


for obj in (skin, nose):
    bind(obj)
    mat = bpy.data.materials.new(obj.name)
    mat.diffuse_color = (0.09, 0.055, 0.035, 1) if obj == skin else (0.014, 0.01, 0.009, 1)
    obj.data.materials.append(mat)

if len(sys.argv) > 1:
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[1]).resolve()), compress=True)
bpy.ops.export_scene.gltf(
    filepath=str(Path(__file__).with_name("river-otter.glb").resolve()),
    export_format="GLB",
    export_animations=False,
    export_yup=True,
)
