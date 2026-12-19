"""Blender modelling helpers. Distances in metres east, south and up."""
from math import cos, sin, tau
from functools import lru_cache
from contextlib import contextmanager
import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

# Keep the original per-area meshes, batching special finishes across the district.
batches = {}
current = 'paint'


@contextmanager
def surface(kind):
    global current
    previous, current = current, kind
    try:
        yield
    finally:
        current = previous


@lru_cache(None)
def rgb(hex_color):
    c = hex_color.lstrip('#')
    return tuple(int(c[i:i+2], 16) / 255 for i in (0, 2, 4)) + (1.,)


def solid(points, surfaces, color):
    vertices, faces, colors = batches.setdefault(current, ([], [], []))
    start = len(vertices)
    vertices.extend((x, -z, h) for x, z, h in points)
    faces.extend(tuple(start + i for i in face) for face in surfaces)
    colors.extend([rgb(color)] * (len(vertices) - start))


def poly(points, color):
    points = list(points)
    if len(points) > 3 and points[-1] == points[0]:
        points.pop()
    if len(points) < 3:
        return
    if len(points) > 4:
        indices = tessellate_polygon([[Vector(p) for p in points]])
        solid(points, indices, color)
    else:
        solid(points, [range(len(points))], color)


def prism(bottom, top, color):
    n = len(bottom)
    sides = [(i, i+n, (i+1)%n+n, (i+1)%n) for i in range(n)]
    solid(bottom+top, [range(n), reversed(range(n, n*2)), *sides], color)


def box(x, z, h, width, depth, height, color, angle=0):
    c, s = cos(angle), sin(angle)
    corners = [(x+c*i-s*j, z+s*i+c*j) for i,j in
               [(-width/2,-depth/2),(width/2,-depth/2),(width/2,depth/2),(-width/2,depth/2)]]
    prism([(u,v,h-height/2) for u,v in corners], [(u,v,h+height/2) for u,v in corners], color)


def cone(x, z, h, radius_bottom, radius_top, height, color, sides=8):
    def ring(r, y):
        return [(x+r*cos(tau*i/sides), z+r*sin(tau*i/sides), y) for i in range(sides)]
    prism(ring(radius_bottom,h), ring(max(.001,radius_top),h+height),color)


def beam(a, b, width, color):
    a, b = Vector(a), Vector(b)
    axis = (b-a).normalized()
    if not axis.length:
        return
    right = axis.cross(Vector((0,0,1) if abs(axis.z)<.99 else (1,0,0))).normalized()*width/2
    up = axis.cross(right)
    def end(p):
        return [p-right-up,p+right-up,p+right+up,p-right+up]
    prism(end(a),end(b),color)


def sign(text, x, z, h, width, height, color, angle=0):
    font = bpy.data.curves.new('Lettering', 'FONT')
    font.body = text
    font.align_x = font.align_y = 'CENTER'
    font.resolution_u = 3
    obj = bpy.data.objects.new('Temporary lettering',font)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.update()
    mesh = obj.to_mesh()
    xs = [p.co.x for p in mesh.vertices]
    ys = [p.co.y for p in mesh.vertices]
    if xs and max(xs)>min(xs) and max(ys)>min(ys):
        def point(v):
            i = width*((v.x-min_x)/w-.5)
            return x+i*cos(angle), z+i*sin(angle), h+height*((v.y-min_y)/d-.5)
        min_x, min_y = min(xs), min(ys)
        w, d = max(xs)-min_x, max(ys)-min_y
        solid([point(p.co) for p in mesh.vertices], [p.vertices[:] for p in mesh.polygons],color)
    obj.to_mesh_clear()
    bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.curves.remove(font)


def finish_surfaces():
    for kind in list(batches):
        finish('Finish ' + kind, kind)


def finish(name, kind='paint'):
    vertices, faces, colors = batches.pop(kind, ([], [], []))
    if not faces:
        return
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    attr = mesh.color_attributes.new(name='Color', type='BYTE_COLOR', domain='POINT')
    attr.data.foreach_set('color_srgb', [c for rgba in colors for c in rgba])
    mesh.validate(verbose=False)
    mat = bpy.data.materials.get('Gouache') or bpy.data.materials.new('Gouache')
    mat.use_nodes = True
    mat.use_backface_culling = False
    nodes = mat.node_tree.nodes
    if not nodes.get('Color Attribute'):
        tint = nodes.new('ShaderNodeVertexColor')
        tint.layer_name = 'Color'
        shader = nodes.get('Principled BSDF')
        shader.inputs['Roughness'].default_value = .91
        mat.node_tree.links.new(tint.outputs[0], shader.inputs['Base Color'])
    mesh.materials.append(mat)
    bpy.context.collection.objects.link(bpy.data.objects.new(name,mesh))
    print(name,len(vertices),'vertices',len(faces),'faces')
    return mesh
