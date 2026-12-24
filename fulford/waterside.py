"""The public wharf and the shed beside it, from reference photographs.

The shed stands on piles at its mapped footprint, with the shop front on the
approach and rusting corrugated sides over the water.
"""
from math import cos, sin, tau, atan2
from model import surface
from shops import Frame, _h, _pick, _clapboard_x
from forms import limb, sheet, timber, red_rail
from terminal import _deck, WHARF_PLANKS

DECK = 3.06
RED = '#a12c29'
STEEL = ('#7c878d', '#8b959a', '#717c83')

wharf = Frame(27.6, 144.8, DECK, atan2(155.43-144.11, 35.74-14.00))
shed = Frame(47.3, 124.1, DECK, .392)


def _store():
    f = shed
    f.box_base(0, 0, -.32, 9.4, 7.3, .3, '#54483b')
    # Floor joists and tarred piles, standing in the tide.
    for x in (-4.3, -1.5, 1.4, 4.3):
        f.beam((x, -3.6, -.42), (x, 3.6, -.42), .26, '#453a2f')
        for z in (-3.1, 0, 3.2):
            f.cone(x, z, -5.2, .17, .15, 4.75, '#4b4033', 9)
            f.cone(x, z, -3.35, .185, .18, .75, '#8c8b76', 9)
    # The front leans up towards the water and the roof falls to the back.
    def top(x, z):
        t, s = (x+4.7)/9.4, (z+3.65)/7.3
        return (3.12+.55*s)*(1-t) + (2.05+.5*s)*t
    shades = ('#a9aeac', '#b8bbb6', '#9aa19f', '#b0aca2', '#a1866f', '#8a5f45')
    for z, x0, x1, seed in ((3.65, -4.7, 4.7, 3), (-3.65, 4.7, -4.7, 8)):
        f.poly([(x0, z*.985, -.05), (x1, z*.985, -.05), (x1, z*.985, top(x1, z)), (x0, z*.985, top(x0, z))], '#3f3a33')
        with surface('steel'):
            low, mid = -.3, .56
            def h(x, t): return low+(top(x, z)-low)*t
            for t0, t1, k in ((0, mid, 0), (mid-.02, 1, 1)):
                sheet(f, (x0, z+(.006*k if z > 0 else -.006*k), h(x0, t0)), (x1, z, h(x1, t0)), (x1, z, h(x1, t1)), (x0, z, h(x0, t1)),
                      .11, 2, shades, .012, seed+k)
    with surface('steel'):
        sheet(f, (4.7, 3.65, -.3), (4.7, -3.65, -.3), (4.7, -3.65, top(4.7, -3.65)), (4.7, 3.65, top(4.7, 3.65)), .15, 2, shades, .012, 14)
    # Two patched windows in the long side.
    for x, w, y, tall, pane in ((-3.05, .82, .82, .95, '#33363a'), (.05, .66, .98, 1.02, '#a7a8a3')):
        f.box(x, 3.67, y+tall/2, w, .035, tall, pane)
        with surface('wood'):
            for s in (-1, 1): f.box(x+s*w/2, 3.7, y+tall/2, .085, .075, tall+.12, '#4c4033')
            for s in (0, 1): f.box(x, 3.7, y+s*tall, w+.16, .085, .085, '#54483a')
        if pane != '#33363a':
            for i in range(5):
                f.poly([(x-.27+.11*i, 3.692, y+.08), (x-.2+.11*i, 3.71, y+.1), (x-.24+.12*i, 3.70, y+tall-.09)], ('#c5c6c1', '#8f918e')[i % 2])
    # Weathered lap siding with the paint gone except in the lee of the boards.
    grey = ('#5a4f47', '#6d6157', '#4c433d', '#635a50', '#54483f', '#7a7267')
    worn = ('#8b8a72', '#a6a68c', '#77705f', '#5f564c')
    f.box(-4.62, 0, 1.4, .12, 7.26, 3.1, '#4a4039')
    _clapboard_x(f, -4.7, -3.62, 3.62, -.02, 3.1, .155, grey, worn, [(-1.75, 1.02, 0, 2.02)], ns=-1, seed=701)
    with surface('wood'):
        for i in range(4):
            z = 3.62-7.24*(i/4)**.8
            wide = 7.2*(1-i/4)
            f.box(-4.72, 3.6-wide/2, 3.13+i*.15, .03, wide, .145, grey[i])
        for z in (-3.62, 3.62):
            f.box_base(-4.73, z, -.1, .1, .12, top(-4.7, z)+.1, '#4d443c')
    # Mossy shingles, in courses.
    with surface('roof'):
        f.sloped_slab((-5.3, 4.05, top(-5.3, 4.05)+.13), (5, 4.05, top(5, 4.05)+.13), (5, -4.05, top(5, -4.05)+.13),
                      (-5.3, -4.05, top(-5.3, -4.05)+.13), .11, '#4a473c', '#4b3d30', '#3d3830')
        for i in range(24):
            x = -5.2+i*.43
            f.beam((x, -4.05, top(x, -4.05)+.14), (x, 4.05, top(x, 4.05)+.14), .035, _pick(('#57563f', '#3f3d35', '#65683d'), 709, i))
        for i in range(64):
            x, z = -5.1+9.6*_h(711, i), -3.9+7.8*_h(713, i)
            w = .1+.22*_h(715, i)
            f.box(x, z, top(x, z)+.155, w, w*1.3, .035, _pick(('#6d7a35', '#56672f', '#7e8a42'), 717, i), da=i)
    # Double doors, each with a diagonal brace, behind turned lavender posts.
    boards = ('#6e6050', '#5e5144', '#7a6c5b', '#87796a')
    pale = ('#8e96a0', '#9aa0a4')
    f.box(-4.68, -.36, 1.02, .05, 2.8, 2.05, '#2e2925')
    with surface('wood_vertical'):
        for i in range(18):
            f.box_base(-4.76, -1.68+i*.156, .03, .05, .148, 1.92, _pick(boards, 721, i))
    with surface('wood'):
        for z0, z1, slope in ((-1.72, -.42, 1), (-.32, .98, -1)):
            for y in (.18, 1.0, 1.78): f.box(-4.8, (z0+z1)/2, y, .045, z1-z0, .15, pale[slope > 0])
            a, b = (z0+.12, z1-.12) if slope > 0 else (z1-.12, z0+.12)
            f.beam((-4.81, a, 1.72), (-4.81, b, .24), .13, pale[slope < 0])
        f.box_base(-4.83, -.37, 0, .06, .1, 2.0, '#b0aea4')
        f.box(-4.82, -.37, 2.06, .09, 2.95, .12, '#89867d')
        f.box(-4.83, -.98, 1.98, .05, 1.2, .16, '#c8c4b4')
    for z in (-1.92, 1.18):
        limb(f, [(-5.45, z, y) for y in (0, .3, .34, .42, .5, 1.3, 1.36, 1.44, 1.52, 1.78)],
             (.085, .085, .11, .075, .1, .082, .115, .08, .115, .1), '#8580ad', 10)
        f.box_base(-5.45, z, 1.76, .2, .2, .36, '#8d88b6')
        with surface('wood'): f.beam((-5.45, z, 2.05), (-4.7, z, 2.05), .1, '#397079')
    with surface('wood'):
        f.box(-5.46, -.37, 2.16, .09, 3.5, .15, '#3a7580')
        f.beam((-5.42, -.75, 2.1), (-4.82, -.42, 1.05), .1, '#2f7480')
    with surface('roof'):
        for i in range(7):
            x, y = -5.68+i*.145, 2.2+i*.077
            for j in range(16):
                f.box(x, -2.15+j*.237, y, .19, .225, .035, _pick(('#3c3b33', '#4c4a3b', '#5c6436', '#47463b'), 731+i, j))
    # Meter, conduit and the old door track.
    with surface('steel'):
        f.beam((-4.82, -3.1, .5), (-4.82, -3.1, 3.75), .06, '#8a9294')
        f.box(-4.83, -3.1, 1.02, .16, .3, .4, '#8f9698')
        limb(f, [(-4.9, -3.1, 1.06), (-5.03, -3.1, 1.06)], .1, '#b8bebd', 12)
        f.box(-4.8, 2.0, 1.95, .05, 1.35, .07, '#9ca3a3')


def _approach():
    # Timbers in front of the shop meet the older trestle at an angle.
    f = shed
    with surface('wood'):
        for i in range(46):
            z = -3.45+i*.285
            left, right = -9.1-.25*max(0, z-3), min(-4.78, -4.95-.2*(z-1.75))
            f.box((left+right)/2, z, -.028, right-left, .272, .08, WHARF_PLANKS[(i*47+i//4) % 7])
    # Planks carry on past the shop to the pavement.
    _deck((35.4, 128.5), (39.5, 118.0), 5.3, DECK+.006, WHARF_PLANKS)
    rail = Frame(0, 0, DECK)
    corner = f.pt(-4.95, 1.75, 0)[:2]
    red_rail(rail, [corner, (38.0, 129.9), (32.46, 140.98)], seed=2)
    timber(rail, corner, (38.0, 129.9), .27, 3)
    timber(rail, (38.0, 129.9), (32.46, 140.98), .27, 4)
    west = [(33.4, 127.7), (27.9, 138.7)]
    red_rail(rail, west, seed=3)
    timber(rail, *west, .27, 5)
    red_rail(f, [(-4.95, -2.15), (-6.3, -2.75)], .95)
    # Vehicles stop at the yellow post.
    for x, z in ((37.7, 125.6),):
        rail.box_base(x, z, 0, .13, .13, 1.02, '#e3ae1e')
        for y in (.72, .84): rail.box_base(x, z, y, .136, .136, .06, '#d9b98c')


def _head():
    f = wharf
    edge = 5.52
    red_rail(f, [(2.55, -5.55), (12.05, -5.55), (12.05, 5.1)], seed=5)
    red_rail(f, [(-2.55, -5.55), (-5.7, -5.55)], seed=6)
    red_rail(f, [(-12.05, -1.8), (-12.05, 3.0)], 1.12, 7)
    red_rail(f, [(-12.05, 4.98), (-12.05, 5.5)], 1.12, 8)
    timber(f, (2.55, -edge), (12.05, -edge), .28, 11)
    timber(f, (-2.55, -edge), (-12.0, -edge), .28, 12)
    timber(f, (12.05, -edge+.3), (12.05, edge-.3), .28, 13)
    timber(f, (-12.0, edge), (12.05, edge), .32, 14)
    timber(f, (-12.05, -1.8), (-12.05, 3.0), .28, 15)
    # White boards below the north rail, and access plates in the deck.
    f.box(4.3, -5.63, .55, 2.6, .03, .66, '#dcded9')
    for u, v in ((-8.2, .9), (-2.2, 2.4), (3.0, -2.9), (8.6, -1.4), (-4.0, -3.6), (9.6, 3.1)):
        f.box_base(u, v, .001, .98, .6, .014, '#6d4a3c')
        f.box_base(u, v, .012, .56, .36, .01, '#5d463c')
        for s in (-.37, .37): f.cone(u+s, v, .014, .035, .03, .012, '#40332c', 6)
    # Three timber piles bound with wire at the head of the gangway.
    for u, v, h in ((-12.5, 5.75, 1.62), (-12.15, 6.1, 1.5), (-12.72, 6.2, 1.55)):
        f.cone(u, v, -5.4, .2, .18, 5.4+h, '#58483a', 10)
        f.cone(u, v, h, .19, .1, .07, '#d5d3c7', 10)
    for i in range(4): limb(f, [(-12.46+.42*cos(a*tau/12), 6.02+.4*sin(a*tau/12), .98+i*.05) for a in range(13)], .022, '#6d4030', 5)
    limb(f, [(-12.6, 2.95, -5), (-12.6, 2.95, 1.2)], .24, '#824630', 14)
    f.cone(-12.6, 2.95, 1.2, .24, .22, .03, '#3e3029', 14)
    # Bench, looking down the wharf.
    with surface('wood'):
        for v in (-1.55, .85):
            for u in (-11.65, -11.05): f.box_base(u, v, 0, .11, .11, .66 if u > -11.3 else .98, '#66594a')
            f.box(-11.35, v, .67, .8, .12, .05, '#77695a')
            f.box(-11.35, v, .36, .62, .1, .1, '#5d5143')
        for i in range(4): f.box(-11.56+i*.155, -.35, .44, .14, 2.62, .045, _pick(('#786a59', '#695c4d', '#857666'), 741, i))
        for i in range(3): f.beam((-11.66-.02*i, -1.62, .6+i*.16), (-11.66-.02*i, .92, .6+i*.16), .11, _pick(('#786a59', '#6b5d4e'), 743, i))
    # Camera and light pole.
    with surface('wood_vertical'): f.cone(-12.35, 1.55, -1, .13, .095, 5.7, '#7b7360', 9)
    white = '#e4e7e5'
    for s in (-1, 1):
        limb(f, [(-12.35, 1.55, 3.35), (-12.35, 1.55+s*.2, 3.5), (-12.35, 1.55+s*.45, 3.45), (-12.35, 1.55+s*.5, 3.25)], .035, white, 6)
        f.cone(-12.35, 1.55+s*.5, 3.08, .12, .1, .19, white, 12)
        f.cone(-12.35, 1.55+s*.5, 2.97, .045, .11, .11, '#22282b', 12)
    limb(f, [(-12.35, 1.55, 4.3), (-12.2, 1.55, 4.55), (-12.2, 1.55, 4.72)], .035, white, 6)
    f.box_base(-12.15, 1.55, 4.68, .34, .24, .2, white)
    # Low mooring cleats.
    for u in (-8.5, 0., 9.):
        for s in (-.17, .17): f.cone(u+s, 4.95, .02, .065, .05, .15, '#5b4133', 8)
        limb(f, [(u-.4, 4.95, .2), (u-.2, 4.95, .21), (u+.2, 4.95, .21), (u+.4, 4.95, .2)], (.03, .055, .055, .03), '#694a38', 8)
        f.box_base(u, 4.95, .002, .62, .3, .025, '#4b3a31')


def _office():
    """The authority's cream metal office, with red trim and two white doors."""
    f = Frame(*wharf.pt(-8.85, -3.65, 0)[:2], DECK, wharf.angle)
    w, d, eave, ridge = 5.9, 3.3, 2.42, 3.42
    cream = ('#cdbf9f', '#d3c6a8', '#c7b998')
    f.box_base(0, 0, 0, w-.06, d-.06, eave, '#beb091')
    # Wide ribs every 23 cm.
    with surface('steel'):
        for z in (-d/2, d/2):
            for i in range(26):
                x = -w/2+.115+i*.2268
                f.box_base(x, z, .03, .19, .012, eave-.03, _pick(cream, 751, i))
                f.box_base(x+.113, z, .03, .036, .05, eave-.03, '#c4b594')
        for x in (-w/2, w/2):
            for i in range(14):
                z = -d/2+.118+i*.2357
                h = eave+(ridge-eave)*(1-abs(z)/(d/2))-.04
                f.box_base(x, z, .03, .012, .2, h-.03, _pick(cream, 753, i) if x > 0 else cream[0])
                f.box_base(x, z+.115, .03, .05, .036, h-.09, '#c4b594')
    # Brown standing-rib roof.
    brown = ('#5d4c49', '#665450', '#584845')
    with surface('steel'):
        for s in (-1, 1):
            for i in range(14):
                x0, x1 = [-w/2-.32+(w+.64)*k/14 for k in (i, i+1)]
                pts = [(x0, s*(d/2+.36), eave-.14), (x1, s*(d/2+.36), eave-.14), (x1, 0, ridge+.09), (x0, 0, ridge+.09)]
                f.poly(pts if s > 0 else pts[::-1], _pick(brown, 755+s, i))
                f.beam((x0, s*(d/2+.36), eave-.12), (x0, 0, ridge+.115), .045, '#51423f')
        f.beam((-w/2-.33, 0, ridge+.11), (w/2+.33, 0, ridge+.11), .17, '#544441')
    with surface('wood'):
        for s in (-1, 1):
            f.box(0, s*(d/2+.3), eave-.17, w+.6, .05, .17, RED)
            for x in (-w/2-.29, w/2+.29): f.beam((x, s*(d/2+.37), eave-.18), (x, 0, ridge+.02), .13, RED)
    f.beam((-w/2-.33, d/2+.41, eave-.1), (w/2+.3, d/2+.41, eave-.14), .11, '#e6e5dd')
    limb(f, [(-w/2-.2, d/2+.41, eave-.16), (-w/2-.1, d/2+.2, eave-.38), (-w/2+.02, d/2+.07, eave-.5), (-w/2+.02, d/2+.07, .12), (-w/2-.02, d/2+.2, .04)], .045, '#e6e5dd', 8)
    # The two doors on the deck side.
    for x in (-1.55, 1.95):
        with surface('wood'):
            f.box_base(x, d/2+.035, .02, 1.02, .08, 2.12, '#b9b4a4')
        f.box_base(x, d/2+.07, .05, .88, .05, 2.02, '#e9e9e4')
        f.box(x, d/2+.097, 1.46, .56, .015, .92, '#262c30')
        with surface('glass'): f.poly([(x-.27, d/2+.108, 1.01), (x+.27, d/2+.108, 1.01), (x+.27, d/2+.108, 1.9), (x-.27, d/2+.108, 1.9)], '#52626a')
        for s in (-.18, .18): f.box(x+s, d/2+.1, .5, .26, .012, .56, '#dedfda')
        for y in (.98, 1.16): f.cone(x-.36, d/2+.12, y, .03, .03, .05, '#8b7c55', 8)
    # Notice case, moorage envelopes and a fire extinguisher.
    f.box(-.35, d/2+.07, 1.46, 1.16, .1, .9, RED)
    f.box(-.35, d/2+.125, 1.48, 1.02, .02, .76, '#a88f6d')
    f.box(-.35, d/2+.17, 1.94, 1.28, .24, .05, RED)
    f.box(-.56, d/2+.2, 1.12, .52, .16, .24, '#2d3030')
    f.box(-2.42, d/2+.1, 1.36, .28, .16, .78, '#b42523')
    f.box(-2.42, d/2+.185, 1.36, .15, .02, .55, '#6c1b1a')
    # A shuttered window looks up the approach.
    with surface('wood'):
        f.box(w/2+.07, .15, 1.45, .09, 1.05, 1.18, RED)
        f.box(w/2+.12, .15, .86, .16, 1.15, .07, '#8f2725')
        f.poly([(w/2+.04, -.55, 2.24), (w/2+.04, .85, 2.24), (w/2+.64, .85, 1.95), (w/2+.64, -.55, 1.95)], RED)
        for z in (-.45, .75): f.beam((w/2+.05, z, 1.72), (w/2+.55, z, 1.98), .065, '#8f2725')
    f.box(w/2+.122, .15, 1.47, .012, .84, .92, '#30383b')
    for z in (-.13, .15, .43): f.box(w/2+.135, z, 1.47, .02, .035, .92, '#9d302d')
    for y in (1.3, 1.62): f.box(w/2+.135, .15, y, .02, .84, .035, '#9d302d')
    # Conduit and a camera on the gable.
    limb(f, [(w/2+.1, d/2-.12, .4), (w/2+.1, d/2-.12, 2.2), (w/2+.42, d/2-.1, 2.7), (w/2+.42, d/2-.1, 3.0)], .032, '#dfe2df', 7)
    f.cone(w/2+.5, .9, 2.35, .06, .12, .1, '#23292c', 12)
    f.cone(w/2+.5, .9, 2.45, .12, .1, .16, '#e4e7e5', 12)
    f.beam((w/2, .9, 2.62), (w/2+.5, .9, 2.6), .045, '#e4e7e5')


def _crane():
    """The hand-built derrick at the seaward edge, folded inboard."""
    f = Frame(*wharf.pt(5.2, 0, 0)[:2], DECK, wharf.angle)
    with surface('steel'):
        f.box_base(0, 4.72, 0, .95, .78, .035, '#4d4540')
        f.cone(0, 4.72, .035, .2, .13, .3, '#5b5049', 12)
        f.box(0, 4.72, 2.25, .2, .2, 4.0, STEEL[0])
        limb(f, [(0, 4.72, 4.2), (0, 4.72, 4.58)], .12, '#5d4c40', 12)
        # Boom and the folded brace cross in one plane.
        for s in (-.11, .11):
            f.beam((s, 4.5, .36), (s*.6, .15, 5.35), .13, STEEL[1])
            f.beam((s*2.2, 4.62, 4.25), (s*2.2, .62, .14), .1, STEEL[2])
        for t in (.12, .36, .6, .84):
            v, h = 4.5+(.15-4.5)*t, .36+(5.35-.36)*t
            f.box(0, v, h, .24, .1, .1, STEEL[2])
        f.box_base(0, .62, 0, .62, .3, .03, '#59605f')
        f.box_base(0, .62, .03, .34, .1, .2, STEEL[0])
        # Head plates, sheaves and the hook block.
        for s in (-.13, .13):
            f.poly([(s, .5, 5.0), (s, .05, 5.72), (s, -.75, 5.86), (s, -.72, 5.7), (s, .1, 5.1)], '#4e595e')
        for v, h, r in ((-.6, 5.77, .08), (0, 5.52, .15), (.72, 5.28, .2), (4.42, 4.15, .24), (4.9, 4.0, .2)):
            limb(f, [(-.075, v, h), (.075, v, h)], r, '#5a5955', 16)
            limb(f, [(-.1, v, h), (.1, v, h)], .045, '#332c28', 8)
        f.poly([(.09, -.42, 1.85), (.09, .02, 1.95), (.09, .02, 1.55), (.09, -.14, 1.32), (.09, -.36, 1.4)], '#8c989c')
        f.poly([(-.09, -.42, 1.85), (-.09, .02, 1.95), (-.09, .02, 1.55), (-.09, -.14, 1.32), (-.09, -.36, 1.4)], '#8c989c')
        limb(f, [(0, -.2, 1.34), (0, -.2, 1.2), (0, -.32, 1.08), (0, -.2, .98), (0, -.1, 1.07)], (.03, .03, .04, .035, .015), '#7c5c45', 7)
        # Two gear cases on the post, with the motor over the water.
        limb(f, [(-.22, 4.5, 1.42), (.22, 4.5, 1.42)], .24, '#5b453a', 16)
        limb(f, [(-.16, 4.42, 1.1), (.16, 4.42, 1.1)], .2, '#4a3d37', 16)
        limb(f, [(0, 4.85, 1.35), (0, 5.42, 1.35)], .13, '#2e3131', 12)
        for i in range(4): limb(f, [(0, 4.95+i*.12, 1.35), (0, 4.99+i*.12, 1.35)], .155, '#3b3e3d', 12)
    wire = '#2e3032'
    for s, a, b in ((-.05, (-.62, 5.85), (4.62, 4.35)), (.05, (.02, 5.66), (4.45, 4.38)), (0, (.8, 5.1), (4.2, 4.1))):
        f.beam((s, *a), (s, *b), .017, wire)
    for s, v in ((-.05, -.66), (.05, -.55), (0, -.36)): f.beam((s, v, 5.7), (s, -.2, 1.86), .015, wire)
    f.beam((0, -.12, 1.0), (0, .55, .22), .02, '#5f5850')
    # Switch box beside it, with its cable to the deck.
    f.box(-1.15, 1.9, 1.2, .16, .62, .78, '#40332d')
    f.box(-1.15, 1.42, 1.26, .14, .3, .46, '#a8afae')
    f.beam((-1.15, 1.9, 0), (-1.15, 1.9, .85), .07, '#7b8587')
    limb(f, [(-1.15, 1.5, 1.02), (-1.2, 1.45, .5), (-1.12, 1.62, .05)], .014, '#25292a', 5)
    # Ladder grabs at the edge.
    for u in (-1.9, -1.45): limb(f, [(u, 5.3, .35), (u, 5.3, .75), (u, 5.55, .82), (u, 5.9, .7), (u, 5.95, -.3)], .03, '#b2bab9', 7)


def _loaner():
    """Life jackets to borrow, under a small green roof."""
    f = Frame(*wharf.pt(4.2, -5.0, 0)[:2], DECK, wharf.angle-.12)
    with surface('wood'):
        for x in (-1.0, 1.0):
            f.box_base(x, 0, 0, .14, .14, 2.85, '#6f5c45')
            f.beam((x, -.75, 2.72), (x, .75, 2.72), .12, '#7d6749')
            for s in (-1, 1): f.beam((x, s*.7, 2.74), (x, 0, 3.14), .1, '#7d6749')
        f.beam((-1.35, 0, 3.12), (1.35, 0, 3.12), .12, '#7d6749')
        for y in (1.18, 2.5): f.box(0, .03, y, 2.0, .09, .1, '#6d5a43')
    f.box(0, .02, 1.84, 1.86, .05, 1.24, '#30424c')
    with surface('steel'):
        for s in (-1, 1):
            a, b = (-1.45, s*.98, 2.68), (1.45, s*.98, 2.68)
            if s < 0: a, b = b, a
            sheet(f, a, b, (b[0], 0, 3.27), (a[0], 0, 3.27), .22, 1, ('#2c5b4c', '#316555', '#295546'), .016, 9)
        f.beam((-1.46, 0, 3.29), (1.46, 0, 3.29), .1, '#284f43')
    # Two folded vests hang from hooks under the panel.
    for x, w in ((-.42, .4), (.3, .46)):
        f.beam((x, .1, 1.16), (x, .16, 1.02), .015, '#262a2b')
        for s in (-1, 1):
            f.poly([(x+s*.03, .17, .98), (x+s*w*.32, .2, 1.03), (x+s*w*.5, .21, .82), (x+s*w*.45, .23, .42), (x+s*.03, .24, .4)], '#b3221f')
            f.poly([(x+s*.03, .12, .98), (x+s*w*.32, .1, 1.03), (x+s*w*.5, .1, .82), (x+s*w*.45, .09, .42), (x+s*.03, .09, .4)], '#8b1c1b')
        for y in (.56, .74): f.box(x, .245, y, w*.94, .012, .035, '#20262a')


def build():
    _store()
    _approach()
    _head()
    _office()
    _crane()
    _loaner()
