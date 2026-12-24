"""Morningside Road and the foot of Orchard Road, from reference photographs.

Buildings stand on their OpenStreetMap footprints, moved a few metres back
where the modelled road is wider than the real one.
"""
from math import atan2, cos, sin, pi
from model import surface
from coast import elevation, lane, plant
from shops import (Frame, _h, _pick, _clapboard_z, _clapboard_x, _gable_roof,
                   _recessed_window_x, _recessed_door_z)
from forms import limb, sheet, board_fence
from terminal import _fence_run, build_vehicle

ROAD = .681  # the lane beyond the post office runs 39 degrees south of east
CREOSOTE = (('#4a3c31', '#5b4939', '#6b4a32', '#403630'), ('#4d443c', '#3d3732', '#5c5248', '#463d37'))
SILVERED = (('#7d7262', '#8b7f6c', '#6d6355'), ('#94897a', '#857b6d', '#a09584', '#766d61'))
RUST = ('#8a4a2c', '#9b5530', '#7a3f28', '#a8643a', '#6c3a28', '#8f6a55')

cafe = Frame(87.45, 128.05, 3, ROAD)
hall = Frame(83.0, 135.7, 3, 2.034)
shop = Frame(114.0, 152.5, 3, ROAD)
barn = Frame(148.8, 118.2, 4.3, .584)
house = Frame(139.6, 128.6, 3, .353)


def _cafe():
    f = cafe
    f.box_base(0, .15, -.1, 6.0, 4.3, 2.45, '#3b3632')
    # A thick hand-plastered wall. Its face and top wander like the original.
    def face(x, h): return -2.36-.02*sin(x*1.7+h)-.012*cos(x*4.1-h*2.3)-.09*(1-h/2.1)**2
    xs = [2.75-i*.3 for i in range(13)]
    hs = [0, .22, .6, 1.05, 1.5, 1.9, 2.06]
    for i, (a, b) in enumerate(zip(xs, xs[1:])):
        for j, (l, h) in enumerate(zip(hs, hs[1:])):
            stain = ('#544f47', '#4e4a43', '#494540') if j == 0 else ('#403c39', '#3e3a38', '#42403c')
            f.poly([(a, face(a, l), l), (b, face(b, l), l), (b, face(b, h), h), (a, face(a, h), h)], _pick(stain, 801+j, i))
        f.poly([(a, face(a, 2.06), 2.06), (b, face(b, 2.06), 2.06), (b, -2.05, 2.1), (a, -2.05, 2.1)], '#47423e')
    # Copper panel, chalk disc and handprint tile.
    f.box(-.28, -2.45, 1.4, .56, .05, .74, '#7a5640')
    limb(f, [(.55, -2.38, 1.5), (.55, -2.47, 1.5)], .2, '#26292a', 18)
    limb(f, [(.98, -2.4, .82), (.98, -2.475, .82)], .19, '#47423c', 16)
    for a, l in ((-.7, .1), (-.35, .13), (0, .14), (.35, .13), (1.1, .1)):
        f.beam((.98, -2.49, .79), (.98-sin(a)*l, -2.49, .79+cos(a)*l), .035, '#c9b48a')
    # Log beam on the open eave, with lamps and marigold strings below.
    limb(f, [(2.95, -2.62, 2.35), (1, -2.65, 2.38), (-.9, -2.63, 2.36), (-3.0, -2.62, 2.33)], (.13, .15, .14, .16), '#8a6243', 9)
    for x in (.3, 1.7): f.box(x, -2.42, 2.16, .5, .12, .1, '#b8bab4')
    f.box(-.35, -2.86, 2.42, .46, .1, .17, '#b9bab3')
    f.box(-.5, -2.98, 2.24, .3, .16, .2, '#a9aba5')
    for x0, x1 in ((1.9, 1.15), (1.15, .5), (.5, -.35)):
        for i in range(12):
            t = i/12
            f.cone(x0+(x1-x0)*t, -2.55, 2.1-.95*t*(1-t), .028, .024, .045, _pick(('#e0a01f', '#d6881a', '#e8b63a'), 805, i), 5)
    # Two carved door leaves in front of a patterned curtain.
    f.box(-1.85, -2.12, 1.15, 1.95, .04, 2.2, '#5c3b26')
    for i in range(10):
        f.box(-.95-i*.2, -2.17+.03*(i % 2), 1.2, .12, .03, 2.2, _pick(('#6d4329', '#4f3222', '#83552f'), 811, i))
        for j in range(6): f.box(-.95-i*.2, -2.2+.03*(i % 2), .35+j*.33, .07, .012, .1, '#a97d45', da=.4)
    dark = '#2f2a27'
    for s in (-1, 1):
        x = -1.85+s*.05
        limb(f, [(x, -2.4, .08), (x+s*.03, -2.42, .75), (x, -2.4, 1.25), (x+s*.05, -2.4, 1.78)], (.08, .1, .07, .1), dark, 7)
        limb(f, [(x+s*.88, -2.4, .05), (x+s*.86, -2.4, .9), (x+s*.92, -2.4, 1.8)], (.09, .08, .1), dark, 7)
        limb(f, [(x, -2.42, 1.62), (x+s*.35, -2.44, 1.58), (x+s*.7, -2.43, 1.66), (x+s*.95, -2.42, 1.78)], (.11, .13, .13, .17), '#3a322d', 8)
        for j in range(4): f.box(x+s*.44, -2.36, .55+j*.17, .74, .07, .13, _pick(('#37302b', '#423a34'), 815, j))
        f.poly([(x, -2.4, .06), (x+s*.88, -2.4, .06), (x+s*.88, -2.4, .4), (x+s*.45, -2.4, .47), (x, -2.4, .42)], '#6d6354')
    limb(f, [(-2.97, -2.6, 0), (-2.96, -2.6, 1.3), (-2.95, -2.6, 2.4)], (.15, .13, .14), '#8b7a63', 8)
    f.beam((-3.18, -2.86, 0), (-3.12, -2.9, 2.45), .08, '#2f3132')
    # Driftwood at the open corner, and a split stump beside it.
    drift = '#8d8577'
    limb(f, [(2.8, -2.85, -.1), (2.72, -2.82, .7), (2.76, -2.84, 1.3), (2.55, -2.9, 1.75), (2.1, -2.98, 2.1), (1.4, -2.98, 2.45), (.9, -2.92, 2.52)],
         (.17, .12, .12, .13, .12, .1, .06), drift, 9)
    limb(f, [(2.74, -2.82, .9), (3.05, -2.86, 1.45), (3.2, -2.88, 1.95), (3.02, -2.9, 2.45)], (.11, .1, .1, .07), '#7b7264', 8)
    limb(f, [(3.08, -2.55, -.1), (3.12, -2.55, 1.2), (3.05, -2.6, 2.4)], (.2, .17, .15), '#4b4038', 8)
    limb(f, [(1.95, -2.82, -.05), (1.98, -2.76, .25), (2.03, -2.7, .7), (2.07, -2.66, 1.12)], (.4, .27, .22, .24), '#6f675b', 9)
    # Three round tables fixed along the wall.
    for x in (1.12, .42, -.28):
        limb(f, [(x, -2.86, -.05), (x, -2.86, .72)], .05, '#383a39', 8)
        f.cone(x, -2.86, 0.7, .34, .34, .035, '#4a4039', 14)
        f.cone(x, -2.86, .69, .35, .35, .02, '#1f2020', 14)
    # Pots, a glazed blue planter and a wheeled table with a printed cloth.
    for x, z, y, r, h, col in ((-.34, -2.8, .735, .12, .2, '#24282a'), (-.1, -2.95, .735, .1, .16, '#2b2f30'), (-1.0, -2.95, 0, .22, .34, '#33537a'),
                               (-1.95, -3.35, 0, .2, .42, '#2b2d2e'), (1.72, -3.12, 0, .2, .42, '#2c2e2f'), (-3.35, -3.1, 0, .26, .26, '#39443e')):
        f.cone(x, z, y, r*.76, r, h, col, 14)
        px, pz, py = f.pt(x, z, y+h-.06)
        plant('shrub', px, pz, py, .5+r)
    for x in (-2.95, -2.25):
        for z in (-3.12, -2.8): f.beam((x, z, .12), (x, z, .86), .035, '#45484a')
    f.box(-2.6, -2.96, .86, .78, .42, .035, '#4b4f50')
    f.box(-2.6, -2.96, .16, .78, .42, .035, '#3c4041')
    for i in range(8): f.box(-2.24-i*.1, -3.19-.012*(i % 2), .6, .1, .02, .52, _pick(('#92353a', '#a03e40', '#86303a'), 821, i))
    for i in range(7): f.box(-2.28-i*.105, -3.215, .42+.08*(i % 2), .045, .008, .05, '#d5b98c')
    f.box(-2.6, -3.2, .8, .82, .012, .025, '#d5b98c')
    for x in (-2.8, -2.45):
        px, pz, py = f.pt(x, -2.95, .88)
        plant('shrub', px, pz, py, .62)
    # The roof under its silver tarpaulin, creased and weighted at the ridge.
    def tarp(x, t):
        crease = .055*sin(x*3.1+t*5)+.045*sin(x*7.7-t*3)+.03*sin(t*21+x*2)
        half = 3.65-1.15*t
        return half, -3.12+2.7*t, 2.62+1.3*t+crease*(1 if .02 < t < 1 else .25)
    silver = ('#b9bfc3', '#a5acb1', '#c8cccd', '#8f989e', '#d3d5d4')
    nx, nt = 22, 9
    def p(i, j):
        half, z, h = tarp(i*.33, j/nt)
        return (half*(1-2*i/nx), z, h)
    with surface('steel'):
        for i in range(nx):
            for j in range(nt):
                f.poly([p(i, j), p(i+1, j), p(i+1, j+1), p(i, j+1)], _pick(silver, 831+j, i))
        for s in (-1, 1):
            f.poly([(s*3.65, -3.12, 2.6), (s*2.5, -.42, 3.92), (s*2.5, .5, 3.92), (s*3.65, 2.4, 2.7)], '#9aa3a8')
        f.poly([(-2.5, .5, 3.92), (2.5, .5, 3.92), (3.65, 2.4, 2.7), (-3.65, 2.4, 2.7)], '#8b949a')
        f.poly([(-2.5, -.42, 3.92), (2.5, -.42, 3.92), (2.5, .5, 3.92), (-2.5, .5, 3.92)], '#777f85')
    limb(f, [(2.4, -.4, 3.95), (1.3, -.45, 4.02), (.2, -.38, 3.98), (-1, -.42, 4.05), (-2.3, -.4, 3.96)], (.05, .1, .07, .11, .05), '#4b4e50', 6)
    f.box(0, -3.14, 2.56, 7.4, .07, .16, '#9b9f9e')
    f.poly([(-3.65, -3.1, 2.5), (3.65, -3.1, 2.5), (3.65, 2.35, 2.5), (-3.65, 2.35, 2.5)], '#42362d')
    # Plank signs on a bent pole: the lettering is in the streamed fittings.
    f.beam((3.35, -2.5, 2.3), (3.35, -2.5, 4.9), .09, '#55504a')
    f.beam((2.5, -2.5, 3.12), (4.2, -2.5, 3.12), .1, '#6e5c45')
    for x, h, tall in ((2.72, 3.15, 1.75), (3.35, 3.15, 2.15), (3.98, 3.15, 1.7)):
        outline = [(-.12, 0), (-.23, .25), (-.27, .5), (-.22, .75), (0, 1), (.22, .75), (.27, .5), (.23, .25), (.12, 0)]
        with surface('wood'):
            for z in (-2.6, -2.55):
                f.poly([(x+u, z, h+v*tall) for u, v in outline], '#b08a4e')


def _yard():
    """A paved drive with a chain, between fretted cedar fences."""
    f = cafe
    pavers = ('#7f7a72', '#8a847b', '#75716a', '#928b80', '#6d6a64')
    for i in range(13):
        for j in range(16):
            x, z = -3.75-i*.38, -2.9+j*.38
            f.quad_up(x-.18, x+.18, z-.18, z+.18, .045, _pick(pavers, 841+j, i))
    f.quad_up(-8.55, -3.5, -3.1, 3.1, .034, '#4d4a45')
    for x, z in ((-4.7, -1.4), (-5.5, -1.7), (-6.3, -1.45), (-5.9, -.5)):
        f.cone(x, z, .04, .33, .33, .018, '#4c4c48', 16)
        f.cone(x, z, .05, .27, .27, .014, '#3a3b39', 16)
    wood = ('#4b3f35', '#574a3e', '#423830')
    def fretted(x0, z0, x1, z1, tall, arch=0.):
        run = Frame(*f.pt(x0, z0, 0)[:2], 3, 0)
        u, v = f.pt(x1, z1, 0)[:2]
        dx, dz = u-run.cx, v-run.cz
        length = (dx*dx+dz*dz)**.5
        g = Frame(run.cx, run.cz, 3, atan2(dz, dx))
        with surface('wood_vertical'):
            n = round(length/.17)
            for i in range(n):
                g.box_base((i+.5)*length/n, 0, .04, length/n-.01, .035, tall-.42, _pick(wood, 845, i))
        with surface('wood'):
            for i in range(round(length/.12)):
                t = (i+.5)*.12/length
                g.box_base(i*.12+.06, 0, tall-.36, .035, .04, .27+arch*(1-(2*t-1)**2), wood[1])
            for y in (tall-.4, tall-.05): g.box(length/2, 0, y, length, .1, .07, wood[2])
            for x in (0, length): g.box_base(x, 0, 0, .14, .14, tall+.22, wood[0])
    fretted(-3.45, -1.2, -3.45, 3.2, 2.0)
    fretted(-3.45, 3.2, -8.6, 3.2, 2.1)
    fretted(-8.6, 3.2, -8.6, .3, 1.95, .16)
    fretted(-8.6, .3, -8.6, -2.6, 1.8, .16)
    with surface('wood'):
        f.box(-5.9, 2.75, .48, 4.2, .42, .07, '#6c5d4c')
        for x in (-7.8, -5.9, -4.0): f.box_base(x, 2.75, 0, .1, .36, .45, '#54483b')
    chain = '#8a8c88'
    for i in range(12):
        def link(t): return (-3.45-5.15*t, -2.65, 1.0-2.3*t*(1-t))
        f.beam(link(i/12), link((i+1)/12), .022, chain)
    f.box_base(-3.45, -2.65, 0, .1, .1, 1.1, '#4a3f36')
    for x, z, h in ((-8.0, -1.6, .9), (-8.1, -.7, 1.1), (-7.9, .5, .9), (-8.1, 1.4, 1.2), (-7.7, 2.1, .8), (-8.2, -2.4, .8)):
        px, pz, py = f.pt(x, z, 0)
        plant('shrub', px, pz, py, h)


def _hall():
    """The long painted building behind the cafe, with a band of small windows."""
    f = hall
    f.box_base(0, 0, -.5, 12.4, 5.8, .55, '#5b5650')
    f.box_base(0, 0, 0, 12.3, 5.7, 3.1, '#a8604a')
    pink, orange = ('#c9765f', '#d08069', '#bf6c56'), ('#cf6a32', '#d9773b', '#c25f2b')
    _clapboard_z(f, .4, 6.15, -2.88, .05, 3.0, .2, pink, None, (), ns=-1, seed=851)
    _clapboard_z(f, -6.15, .4, -2.88, .05, 3.0, .2, orange, None, (), ns=-1, seed=853)
    _clapboard_x(f, -6.18, -2.85, 2.85, .05, 3.0, .2, orange, None, (), ns=-1, seed=855)
    _clapboard_x(f, 6.18, -2.85, 2.85, .05, 3.0, .2, pink, None, (), ns=1, seed=857)
    for x in (-5.2, -3.5, -1.8, .1, 1.8, 3.5, 5.2):
        with surface('wood'): f.box(x, -2.93, 2.48, .66, .07, .6, '#6c4a37')
        f.box(x, -2.97, 2.48, .5, .02, .44, '#c9c4a8')
        with surface('glass'): f.poly([(x+.25, -2.99, 2.26), (x-.25, -2.99, 2.26), (x-.25, -2.99, 2.7), (x+.25, -2.99, 2.7)], '#52626a')
    with surface('roof'):
        f.sloped_slab((-6.6, 3.25, 3.1), (6.6, 3.25, 3.1), (6.6, -3.35, 3.5), (-6.6, -3.35, 3.5), .12, '#33353a', '#4a3f38', '#33353a')
    with surface('wood'):
        f.box(0, -3.36, 3.32, 13.3, .06, .3, '#2f9d9b')
        for x in (-6.63, 6.63): f.beam((x, -3.36, 3.34), (x, 3.25, 2.95), .2, '#2f9d9b')
    _recessed_window_x(f, 6.2, 0, 1.0, 2.2, 1.2, '#2f8f8f', ns=1)


def _shop():
    """A false-fronted store with a corrugated roof, half hidden by ivy."""
    f = shop
    white = ('#c9ccc6', '#bcc0ba', '#d3d4cd', '#aeb2ac')
    f.box_base(0, .1, -.3, 5.0, 8.7, 2.95, '#8d8168')
    for s in (-1, 1): _clapboard_x(f, s*2.52, -4.2, 4.4, .05, 2.6, .21, ('#9b8a68', '#a89672', '#8f7f60'), None, (), ns=s, seed=861+s)
    for s in (-1, 1):
        for z in (-1.8, 1.3):
            f.box(s*2.56, z, 1.45, .05, 1.1, 1.0, '#29363e')
            with surface('wood'):
                for y in (.92, 1.98): f.box(s*2.6, z, y, .08, 1.3, .1, '#4d7fa6')
                for w in (-.6, .6): f.box(s*2.6, z+w, 1.45, .08, .1, 1.1, '#4d7fa6')
    metal = ('#8f979b', '#9ba3a6', '#868e92', '#a3a9aa', '#7f8485')
    with surface('steel'):
        sheet(f, (2.95, -4.3, 2.55), (2.95, 4.75, 2.55), (0, 4.75, 4.05), (0, -4.3, 4.05), .24, 1, metal, .02, 21)
        sheet(f, (-2.95, 4.75, 2.55), (-2.95, -4.3, 2.55), (0, -4.3, 4.05), (0, 4.75, 4.05), .24, 1, metal, .02, 22)
        f.beam((0, -4.3, 4.08), (0, 4.8, 4.08), .16, '#8a9296')
    f.poly([(-2.5, 4.45, 2.6), (2.5, 4.45, 2.6), (0, 4.45, 3.95)], '#8d8168')
    # The parapet, with a moulded cornice.
    f.box_base(0, -4.4, 0, 5.1, .16, 4.75, '#a6aaa4')
    _clapboard_z(f, -2.55, 2.55, -4.48, 2.5, 4.62, .19, white, ('#9c9f98', '#b0b1a8', '#8f8c80'), (), ns=-1, seed=865)
    with surface('wood'):
        f.box(0, -4.56, 4.7, 5.4, .3, .16, '#8b8d86')
        for i in range(12): f.box(-2.4+i*.436, -4.57, 4.54, .2, .16, .14, '#d8d9d2')
        for x in (-2.55, 2.55): f.box_base(x, -4.5, 0, .14, .14, 4.7, '#d4d5ce')
    with surface('wood'):
        for x in (-2.35, -.75, .75, 2.35): f.box_base(x, -5.55, 0, .12, .12, 2.25, '#5b5045')
        for x in (-1.55, 1.55):
            for s in (-1, 1):
                for i in range(7):
                    a = -.75+i*.25
                    f.beam((x+max(-.75, min(.75, a-.35*s)), -5.55, 1.0), (x+max(-.75, min(.75, a+.35*s)), -5.55, 2.1), .022, '#6c6153')
    with surface('roof'):
        for i in range(6):
            z, h = -5.85+i*.26, 2.3+i*.12
            f.box(0, z, h, 5.5, .3, .05, _pick(('#4b4a42', '#5a5a4b', '#3f3e39'), 867, i))
    _recessed_door_z(f, 0, -4.42, .05, 1.0, 2.0, '#5d6f73', '#46565b', ns=-1)
    for i in range(16):
        x, z, y = f.pt(-2.3-1.1*_h(871, i), -5.3+1.6*_h(873, i), 1.9*_h(875, i))
        plant('shrub', x, z, y, 1.1+.5*_h(877, i))


def _barn():
    f = barn
    f.box_base(0, 0, -1.6, 9.5, 12.7, 1.65, '#51483f')
    f.box_base(0, 0, 0, 9.4, 12.6, 3.4, '#3e342c')
    red, grey = ('#7d4a30', '#8d5736', '#6b3f2b', '#94643f', '#5c3a2b'), ('#857b6b', '#968b78', '#746a5c', '#a0957f', '#655c50')
    with surface('wood_vertical'):
        for i in range(44):
            x, w = -4.62+i*.215, .2
            if 2.6 < x < 3.5: continue
            f.box_base(x, 6.36, -1.4, w, .04, 4.75+.12*_h(881, i), _pick(red if _h(883, i) > .2 else grey, 885, i))
        for s in (-1, 1):
            for i in range(58):
                z = -6.25+i*.22
                f.box_base(s*4.74, z, -1.4, .04, .2, 4.75, _pick(grey, 887+s, i))
    # Lapped boards in the gable, some of them missing or slipped.
    with surface('wood'):
        for i in range(17):
            y = 3.4+i*.215
            half = 4.7*(1-(y-3.4)/3.75)
            if half < .2: break
            cut = half*(_h(891, i)*1.2-.6)
            for a, b, k in ((-half, cut, 0), (cut+.02, half, 1)):
                if b-a > .2: f.box((a+b)/2, 6.37+.02*(i % 2), y, b-a, .03, .205, _pick(red, 893+k, i))
        for z in (-3.9, -.4, 2.9):
            f.box(4.78, z, 1.55, .05, .8, 1.5, '#5a7f68')
            f.box(4.81, z, 1.55, .03, .62, 1.3, '#272d2d')
    f.box(3.05, 6.36, 1.6, .9, .06, 2.2, '#2e2723')
    f.poly([(4.7, 6.3, 3.4), (-4.7, 6.3, 3.4), (0, 6.3, 7.15)], '#3e342c')
    f.poly([(-4.7, -6.3, 3.4), (4.7, -6.3, 3.4), (0, -6.3, 7.15)], '#5b4a3c')
    with surface('steel'):
        sheet(f, (5.2, -6.75, 3.12), (5.2, 6.85, 3.12), (0, 6.85, 7.27), (0, -6.75, 7.27), .32, 3, RUST, .022, 31)
        sheet(f, (-5.2, 6.85, 3.12), (-5.2, -6.75, 3.12), (0, -6.75, 7.27), (0, 6.85, 7.27), .32, 3, RUST, .022, 32)
        f.beam((0, -6.8, 7.3), (0, 6.9, 7.3), .2, '#6d3c28')
    with surface('wood'):
        for s in (-1, 1):
            f.beam((s*5.15, 6.8, 3.06), (0, 6.8, 7.2), .16, '#6f5341')
            for i in range(14): f.beam((s*4.6, -6.3+i*.97, 3.5), (s*5.12, -6.3+i*.97, 3.08), .11, '#4b3a2e')


def _house():
    """The dark house in front of the barn: white trim, dormers and a gable to the road."""
    f = house
    coal, white = ('#2f3135', '#35373b', '#2a2c30'), '#d9dad5'
    f.box_base(0, 0, -.4, 9.3, 8.5, .5, '#6a6864')
    f.box_base(0, 0, 0, 9.2, 8.4, 2.7, '#2d2f33')
    south = [(-3.6, -2.4, .9, 2.1), (-.6, .4, .05, 2.1), (2.0, 3.6, .9, 2.1)]
    _clapboard_z(f, -4.6, 4.6, 4.22, .05, 2.7, .24, ('#4a352b', '#54392d', '#41302a'), None, south, ns=1, seed=901)
    _clapboard_x(f, 4.62, -4.2, 4.2, .05, 2.7, .24, coal, None, [(-.6, .5, .05, 2.1), (1.7, 2.9, .9, 2.1), (-3, -1.6, .9, 2.1)], ns=1, seed=903)
    _clapboard_x(f, -4.62, -4.2, 4.2, .05, 2.7, .3, coal, None, (), ns=-1, seed=905)
    _clapboard_z(f, -4.6, 4.6, -4.22, .05, 2.7, .3, coal, None, (), ns=-1, seed=907)
    _gable_roof(f, -4.6, 4.6, -4.2, 4.2, 2.7, 6.3, wall_col='#2d2f33', roof_col='#2f3034', trim_col='#232529',
                eave_over=.5, rake_over=.45, ridge_along='x', shingle_cols=('#2c2d31', '#37383c', '#313236'), shingle_step=.5, rafter_col=None)
    for x, y, w, h in ((-3.0, .9, 1.2, 1.2), (2.8, .9, 1.6, 1.2)):
        f.box(x, 4.26, y+h/2, w, .05, h, '#33424a')
        with surface('wood'):
            for s in (-1, 1): f.box(x+s*w/2, 4.3, y+h/2, .12, .09, h+.2, white)
            for s in (0, .5, 1): f.box(x, 4.3, y+s*h, w, .09, .12 if s != .5 else .05, white)
            f.box(x, 4.3, y+h/2, .05, .09, h, white)
    for z, y, w, h, back in ((-.05, .05, 1.1, 2.05, '#c7cbc8'), (2.3, .9, 1.2, 1.2, '#33424a'), (-2.3, .9, 1.4, 1.2, '#33424a'), (0, 3.5, 1.2, 1.3, '#33424a')):
        f.box(4.66, z, y+h/2, .05, w, h, back)
        with surface('wood'):
            for s in (-1, 1): f.box(4.7, z+s*w/2, y+h/2, .09, .14, h+.2, white)
            for s in (0, .5, 1): f.box(4.7, z, y+s*h, .09, w, .14 if s != .5 else .05, white)
    # Two small dormers light the upper floor.
    for x in (-2.2, 1.5):
        f.box(x, 2.3, 4.45, 1.5, 1.7, 1.2, '#2d2f33')
        f.box(x, 3.17, 4.5, 1.15, .05, .72, '#33424a')
        with surface('wood'):
            for s in (-1, 0, 1): f.box(x+s*.6, 3.2, 4.5, .1, .07, .85, white)
            for s in (-1, 1): f.box(x, 3.2, 4.5+s*.38, 1.3, .07, .1, white)
        with surface('roof'):
            f.sloped_slab((x-.95, 3.5, 5.0), (x+.95, 3.5, 5.0), (x+.95, .9, 5.72), (x-.95, .9, 5.72), .1, '#303135', '#26272a', '#232529')


def _apple(x, z, s, seed):
    """A pruned, leafless orchard tree with a spreading crown."""
    f = Frame(x, z, elevation(x, z), seed)
    bark = ('#5d544c', '#6b6158', '#544b44')
    limb(f, [(0, 0, -.2), (.05, .02, .7*s), (.1, -.05, 1.35*s)], (.2*s, .16*s, .13*s), bark[0], 8)
    for i in range(7):
        a = i*.9+.5*_h(seed, i)
        r = (1.7+1.1*_h(seed, i, 1))*s
        tip = (r*cos(a), r*sin(a), (2.3+.7*_h(seed, i, 2))*s)
        knee = (r*.5*cos(a+.25), r*.5*sin(a+.25), 1.95*s)
        limb(f, [(.1, -.05, 1.3*s), knee, tip], (.1*s, .07*s, .035*s), _pick(bark, seed, i), 5)
        for k in range(7):
            b = a+(k-3)*.42
            base = tuple(knee[j]+(tip[j]-knee[j])*(.15+k*.13) for j in range(3))
            e = (base[0]+.75*s*cos(b), base[1]+.75*s*sin(b), base[2]+(.35+.6*_h(seed, i, k+4))*s)
            f.beam(base, e, .03*s, bark[1])
            for t in (-1, 1): f.beam(tuple((p+q)/2 for p, q in zip(base, e)), (e[0]+t*.3*s*sin(b), e[1]-t*.3*s*cos(b), e[2]+.28*s), .016*s, bark[1])


def _roadside():
    # Three storage containers beside the Mercantile. Unmarked.
    for i, (off, col) in enumerate(((8.4, '#d9d9d1'), (11.0, '#cfd0c9'), (13.6, '#dcdbd4'))):
        x, z = lane(-12.2+i*.7, off)
        f = Frame(x, z, elevation(x, z)+.05, ROAD)
        f.box_base(0, 0, .02, 6.0, 2.4, 2.56, '#bfc0b8')
        with surface('steel'):
            for s in (-1, 1):
                a, b = ((-3, s*1.22, .1), (3, s*1.22, .1)) if s > 0 else ((3, -1.22, .1), (-3, -1.22, .1))
                sheet(f, a, b, (b[0], b[1], 2.5), (a[0], a[1], 2.5), .28, 1, (col, '#d2d2ca', col, '#c5c6be'), .025, 41+i)
            for y in (.08, 2.55):
                for s in (-1, 1): f.box(0, s*1.2, y, 6.08, .1, .14, col)
            for x in (-3.02, 3.02):
                for s in (-1, 1): f.box(x, s*1.17, 1.3, .1, .14, 2.6, col)
                for s in (-.58, .58): f.box(x, s, 1.32, .04, 1.1, 2.3, col)
                for s in (-.85, -.3, .3, .85):
                    f.beam((x*1.012, s, .16), (x*1.012, s, 2.46), .035, '#9da09b')
                    f.box(x*1.014, s, 1.05, .04, .2, .06, '#8b8e8a')
    # Creosoted boards follow the lane, turn at the corner and stop at the house.
    uphill = [lane(a, 6.3) for a in (12, 18, 25.4)]+[(133.4, 147.6), (137.9, 141.2)]
    board_fence(uphill, 1.75, elevation, CREOSOTE, 911, cap='#4a4038')
    board_fence([lane(12, 6.3), lane(12.2, 11)], 1.75, elevation, CREOSOTE, 912, cap='#4a4038')
    # Below the corner, a silvered fence carries a wall of ivy.
    lower = [(131.6, 161.0), (141.5, 167.2), (152.4, 174.0)]
    board_fence(lower, 1.85, elevation, SILVERED, 913, cap='#6d6456')
    for i in range(70):
        t = _h(915, i)
        x, z = 133+t*17.5, 161.7+t*10.9
        plant('shrub', x+.5*_h(917, i), z-.35-.5*_h(919, i), elevation(x, z)+1.5*_h(921, i), .7+.75*_h(923, i))
    # A two-board fence and mailbox shelter on the uphill side of the bend.
    f = Frame(0, 0, 0)
    with surface('wood'):
        line = [(140.4, 152.6), (147, 156.7), (154, 161)]
        for (x, z), (u, v) in zip(line, line[1:]):
            for y in (.42, .85): f.beam((x, z, elevation(x, z)+y), (u, v, elevation(u, v)+y), .14, '#5a4a3c')
            for t in (0, .5): f.box_base(x+(u-x)*t, z+(v-z)*t, elevation(x+(u-x)*t, z+(v-z)*t)-.1, .15, .15, 1.15, '#4e4136')
    # Chain link between the cafe and the store, half taken by brambles.
    _fence_run([cafe.pt(3.5, -1.9, 0)[:2], lane(3.4, -6.6)], 3.0, height=1.9, post_color='#a4aaa8', mesh_color='#8f9694')
    for i in range(34):
        t = _h(925, i)
        a, b = cafe.pt(3.7, -1.5, 0)[:2], lane(3.2, -7)
        plant('shrub', a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, 2.9+.5*_h(927, i), .6+.8*_h(929, i))
    # Propane tank on its cradles, on the grass in front of the willow.
    x, z = lane(8.2, 8.3)
    f = Frame(x, z, elevation(x, z), ROAD)
    limb(f, [(u, 0, .78) for u in (-1.55, -1.45, -1.2, 1.2, 1.45, 1.55)], (.12, .33, .45, .45, .33, .12), '#d6d6cd', 16)
    f.cone(0, 0, 1.2, .2, .2, .16, '#c3c3ba', 12)
    for u in (-.85, .85): f.box_base(u, 0, 0, .24, .8, .42, '#7f7466')
    # Willow trunk. Its hanging branches are in the streamed fittings.
    x, z = willow
    f = Frame(x, z, elevation(x, z), 0)
    with surface('wood_vertical'):
        limb(f, [(0, 0, -.3), (.05, .05, 1.2), (0, .1, 3.2), (.1, 0, 5)], (.62, .47, .4, .36), '#66574a', 11)
    for i in range(8):
        a = i*.79+.2
        limb(f, [(0, .05, 3.6+.22*i), (1.2*cos(a), 1.2*sin(a), 6.2+.3*i), (2.7*cos(a), 2.7*sin(a), 8.8+.35*(i % 4)), (3.7*cos(a), 3.7*sin(a), 9.3+.3*(i % 3))],
             (.24, .17, .1, .04), '#75643f', 6)
    _apple(133.2, 139.5, 1.25, 931)
    _apple(128.3, 139.0, 1.1, 933)
    # Street name, no through road, and the advisory before the bend.
    for x, z, h in ((132.6, 150.6, 2.75), (148.6, 159.8, 2.5)):
        with surface('steel'): Frame(x, z, elevation(x, z)-.1).beam((0, 0, 0), (0, 0, h), .06, '#8f9793')


willow = lane(8.5, 10.2)
# Fictional parked cars. Colours and body styles do not follow the photographs.
CARS = [(-33, 5.8, 'sedan', '#a9adad', pi), (-27.2, 5.75, 'suv', '#2e4155', pi), (-21.4, 4.6, 'wagon', '#8a3b35', pi), (-15.6, 4.6, 'hatchback', '#c9c4b4', pi),
        (10.4, 4.5, 'pickup', '#3c4348', pi), (17.2, 4.45, 'hatchback', '#4d6b7c', pi), (23.6, 4.5, 'suv', '#d9d7cf', pi),
        (.5, -4.95, 'hatchback', '#6d8f52', 0), (5.9, -4.55, 'suv', '#454a4e', 0)]


def build():
    _cafe()
    _yard()
    _hall()
    _shop()
    _barn()
    _house()
    _roadside()
    for along, off, style, colour, turn in CARS:
        build_vehicle(*lane(along, off), 3.03, ROAD+turn+.03*(_h(941, int(along))-.5), style, colour)
    build_vehicle(141.4, 149.6, 3.05, -.99, 'pickup', '#8e2b27')
