"""Shapes shared by the waterfront and Morningside Road: sheet metal, limbs and board fences."""
from math import cos, sin, tau, hypot, atan2
from mathutils import Vector
from model import solid, poly, prism, surface
from shops import Frame, _h, _pick


def limb(f, points, radii, color, sides=7):
    """A tapering tube through several points, for driftwood, trunks and steel."""
    points = [Vector(f.pt(*p)) for p in points]
    if isinstance(radii, (int, float)): radii = [radii] * len(points)
    vertices = []
    for i, p in enumerate(points):
        axis = (points[min(i+1, len(points)-1)] - points[max(i-1, 0)]).normalized()
        right = axis.cross(Vector((0, 0, 1) if abs(axis.z) < .9 else (1, 0, 0))).normalized()
        up = axis.cross(right)
        vertices += [tuple(p + radii[i] * (right*cos(tau*k/sides) + up*sin(tau*k/sides))) for k in range(sides)]
    faces = [(i*sides+k, i*sides+(k+1) % sides, (i+1)*sides+(k+1) % sides, (i+1)*sides+k)
             for i in range(len(points)-1) for k in range(sides)]
    last = len(vertices) - sides
    solid(vertices, [*faces, tuple(range(sides)), tuple(range(last+sides-1, last-1, -1))], color)


def sheet(f, a, b, c, d, pitch, rows, colours, amp=.014, seed=1):
    """Corrugated metal between four corners. The ribs run from a to d and b to c."""
    a, b, c, d = (Vector(p) for p in (a, b, c, d))
    n = max(2, 2*round((b-a).length/pitch))
    out = (b-a).cross(d-a).normalized()*amp
    def at(i, t):
        s = i/n
        return tuple((a.lerp(b, s)).lerp(d.lerp(c, s), t) + out*(1 if i % 2 else -1))
    for i in range(n):
        for j in range(rows):
            # Neighbouring ribs belong to one 80 cm sheet, so they rust together.
            panel = int(i*pitch/2/.8)
            wear = _h(seed, panel, j)*.72 + _h(seed+5, i//2, j)*.28
            f.poly([at(i, j/rows), at(i+1, j/rows), at(i+1, (j+1)/rows), at(i, (j+1)/rows)],
                   colours[min(len(colours)-1, int(wear*len(colours)))])


def board_fence(path, height, ground, palette, seed=1, width=.16, cap='#5b5145'):
    """Vertical boards along a line. Each is one double-sided face with a sawn top."""
    k = 0
    for (x, z), (u, v) in zip(path, path[1:]):
        length = hypot(u-x, v-z)
        dx, dz = (u-x)/length, (v-z)/length
        n = round(length/width)
        for i in range(n):
            k += 1
            s, e = i*length/n + .005, (i+1)*length/n - .005
            lean = .012*(_h(seed, k)-.5)
            p, q = (x+dx*s-dz*lean, z+dz*s+dx*lean), (x+dx*e-dz*lean, z+dz*e+dx*lean)
            low = ground((p[0]+q[0])/2, (p[1]+q[1])/2)
            top = low + height + .05*(_h(seed+3, k)-.5)
            break_h = low + height*(.3+.4*_h(seed+7, k))
            with surface('wood_vertical'):
                poly([(*p, low-.12), (*q, low-.12), (*q, break_h), (*p, break_h)], _pick(palette[0], seed, k))
                poly([(*p, break_h), (*q, break_h), (*q, top), (*p, top)], _pick(palette[1], seed, k))
        with surface('wood'):
            steps = max(1, round(length/2.4))
            for i in range(steps):
                ends = [(x+dx*length*t/steps, z+dz*length*t/steps) for t in (i, i+1)]
                run = Frame(0, 0, 0)
                run.beam((*ends[0], ground(*ends[0])+height+.03), (*ends[1], ground(*ends[1])+height+.03), .1, cap)


def timber(f, a, b, size, seed=1):
    """A weathered bull rail in sawn lengths, raised on blocks and bolted."""
    colours = ('#6f6b52', '#7f7a60', '#666049', '#77745a', '#837b66')
    length = hypot(b[0]-a[0], b[1]-a[1])
    n = max(1, round(length/3.1))
    angle = atan2(b[1]-a[1], b[0]-a[0])
    for i in range(n):
        t = (i+.5)/n
        x, z = a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t
        with surface('wood'):
            f.box_base(x, z, .07, length/n-.012, size, size, _pick(colours, seed, i), da=angle)
            f.box_base(x, z, 0, .4, size*.8, .08, '#4b463a', da=angle)
        for s in (-.32, .32):
            f.cone(x+cos(angle)*s*length/n, z+sin(angle)*s*length/n, .07+size, .05, .035, .022, '#87867c', 6)


def red_rail(f, path, height=1.02, seed=1):
    """The harbour authority's painted two-board railing."""
    for (x, z), (u, v) in zip(path, path[1:]):
        length = hypot(u-x, v-z)
        angle = atan2(v-z, u-x)
        n = max(1, round(length/2.1))
        with surface('wood'):
            for i in range(n+1):
                f.box_base(x+(u-x)*i/n, z+(v-z)*i/n, 0, .13, .13, height-.03, '#8f2826', da=angle)
            for y, w, h in ((height-.02, .16, .13), (height*.56, .055, .14)):
                f.box((x+u)/2, (z+v)/2, y, length+.1, w, h, _pick(('#a52f2b', '#9b2b28'), seed, int(y*9)), da=angle)
