"""Fulford Harbour village shops for Salt Spring World.

Hand-crafted painted architectural models of the commercial cluster at
Fulford-Ganges Road & Morningside Road (ground elevation h = 3.0 m):

  1. Rock Salt Restaurant & Cafe (2921 Fulford-Ganges Rd, ~x=60 z=115)
     including the west glazed sunroom, harbourfront patio deck, corner
     timber entry gable porch, rooftop skylight/vents, and connected navy-blue
     Fulford Harbour Post Office annex along Morningside Rd.
  2. Salt Spring Mercantile (2915 Fulford-Ganges Rd, ~x=108 z=107)
     gambrel-roofed general store with ribbed silver-white metal roof,
     stucco gable, gooseneck-lit signboard, full covered front porch,
     green fascia and posts, recessed brick
     storefront display windows, porch seating/planters/ICE chest, SSW
     delivery annex, and roadside Mercantile pylon & directory signs.
  3. The Wardrobe (2915B Fulford-Ganges Rd, ~x=94 z=84)
     weathered lavender clapboard boutique with teal trim, mustard window
     sash, corrugated metal roof, twin offset rising vent pipes, gable plaque,
     parking-lot wall mural, open display alcove, and notched cedar-log
     nasturtium planter bed.
  4. The Pottery (2909 Fulford-Ganges Rd, ~x=106 z=74)
     sage-green clapboard artisan studio with dark shingled gable roof,
     burgundy bargeboards, moss-dusted rustic cedar porch, turned ceramic
     display vessels, round hanging sign, roadside A-frame, and
     barrel planters.

World coordinates: x east, z SOUTH, h up, relative to UTM 466900E 5402000N.
"""

import math
from model import box, beam, poly, cone, sign, surface
from coast import plant
from terminal import build_vehicle

GROUND_H = 3.0


# ---------------------------------------------------------------------------
# Deterministic local hash (never touches shared random state)
# ---------------------------------------------------------------------------

def _h(a, b, c=0):
    n = ((int(a) * 374761393) ^ (int(b) * 668265263) ^ (int(c) * 2147483647)) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFFFF) / 4294967296.0


def _pick(palette, a, b, c=0):
    return palette[int(_h(a, b, c) * len(palette)) % len(palette)]


# ---------------------------------------------------------------------------
# Local building frame
# ---------------------------------------------------------------------------

class Frame:
    """Local right-handed building frame rotated by angle (east toward south).

    Local +x -> (cos(a), sin(a))
    Local +z -> (-sin(a), cos(a))  (outward face normal for sign(..., da=0))
    Local +h -> up from base_h
    """

    def __init__(self, cx, cz, base_h=GROUND_H, angle=0.0):
        self.cx = cx
        self.cz = cz
        self.h0 = base_h
        self.angle = angle
        self.ca = math.cos(angle)
        self.sa = math.sin(angle)

    def pt(self, lx, lz, lh):
        wx = self.cx + lx * self.ca - lz * self.sa
        wz = self.cz + lx * self.sa + lz * self.ca
        return (wx, wz, self.h0 + lh)

    def box(self, lx, lz, lh_center, w, d, h, color, da=0.0):
        wx, wz, wh = self.pt(lx, lz, lh_center)
        box(wx, wz, wh, w, d, h, color, self.angle + da)

    def box_base(self, lx, lz, lh_base, w, d, h, color, da=0.0):
        self.box(lx, lz, lh_base + h * 0.5, w, d, h, color, da)

    def beam(self, p0, p1, width, color):
        beam(self.pt(*p0), self.pt(*p1), width, color)

    def poly(self, pts, color):
        poly([self.pt(*p) for p in pts], color)

    def cone(self, lx, lz, lh_base, rb, rt, h, color, sides=8):
        wx, wz, wh = self.pt(lx, lz, lh_base)
        cone(wx, wz, wh, rb, rt, h, color, sides=sides)

    def sign(self, text, lx, lz, lh_center, w, h, color, da=0.0):
        wx, wz, wh = self.pt(lx, lz, lh_center)
        sign(text, wx, wz, wh, w, h, color, self.angle + da)

    def festoon(self, start, end, count, sag=.09):
        previous = start
        for i in range(1, count+1):
            t = i/count
            x,z,h = [a+(b-a)*t for a,b in zip(start,end)]
            point = x,z,h-4*sag*t*(1-t)
            self.beam(previous, point, .013, '#302a27')
            with surface('bulbs'):
                self.cone(x,z,point[2]-.099,.045,.027,.076,'#ffda88')
            self.cone(x,z,point[2]-.035,.027,.021,.039,'#352f28')
            previous = point

    def quad_z(self, x0, x1, lz, h0, h1, color, ns=1):
        """Single-sided outward-facing vertical quad parallel to local X (normal +/-Z)."""
        if x1 <= x0 or h1 <= h0:
            return
        if ns > 0:
            self.poly([(x0, lz, h0), (x1, lz, h0), (x1, lz, h1), (x0, lz, h1)], color)
        else:
            self.poly([(x1, lz, h0), (x0, lz, h0), (x0, lz, h1), (x1, lz, h1)], color)

    def quad_x(self, lx, z0, z1, h0, h1, color, ns=1):
        """Single-sided outward-facing vertical quad parallel to local Z (normal +/-X)."""
        if z1 <= z0 or h1 <= h0:
            return
        if ns > 0:
            self.poly([(lx, z1, h0), (lx, z0, h0), (lx, z0, h1), (lx, z1, h1)], color)
        else:
            self.poly([(lx, z0, h0), (lx, z1, h0), (lx, z1, h1), (lx, z0, h1)], color)

    def quad_up(self, x0, x1, z0, z1, lh, color, up=1):
        """Single-sided horizontal quad (up=+1 faces +h, up=-1 faces -h)."""
        if up > 0:
            self.poly([(x0, z1, lh), (x1, z1, lh), (x1, z0, lh), (x0, z0, lh)], color)
        else:
            self.poly([(x0, z0, lh), (x1, z0, lh), (x1, z1, lh), (x0, z1, lh)], color)

    def sloped_slab(self, p00, p10, p11, p01, thickness, top_col, bot_col=None, edge_col=None):
        """Closed sloped slab from 4 top corners ordered CCW looking from above (+h).

        p00=(x0,z1,h), p10=(x1,z1,h), p11=(x1,z0,h), p01=(x0,z0,h).
        """
        bc = bot_col or top_col
        ec = edge_col or bc
        q00 = (p00[0], p00[1], p00[2] - thickness)
        q10 = (p10[0], p10[1], p10[2] - thickness)
        q11 = (p11[0], p11[1], p11[2] - thickness)
        q01 = (p01[0], p01[1], p01[2] - thickness)
        self.poly([p00, p10, p11, p01], top_col)
        self.poly([q01, q11, q10, q00], bc)
        self.poly([q00, q10, p10, p00], ec)
        self.poly([q10, q11, p11, p10], ec)
        self.poly([q11, q01, p01, p11], ec)
        self.poly([q01, q00, p00, p01], ec)


# ---------------------------------------------------------------------------
# Solid wall subdivision around genuine recessed openings
# ---------------------------------------------------------------------------

def _solid_rects(u0, u1, h0, h1, openings):
    """Return non-overlapping (a0, a1, b0, b1) rectangles covering [u0,u1]x[h0,h1] minus openings."""
    clipped = []
    for oa0, oa1, ob0, ob1 in openings:
        ca0, ca1 = max(u0, oa0), min(u1, oa1)
        cb0, cb1 = max(h0, ob0), min(h1, ob1)
        if ca1 - ca0 > 1e-4 and cb1 - cb0 > 1e-4:
            clipped.append((ca0, ca1, cb0, cb1))
    if not clipped:
        return [(u0, u1, h0, h1)]

    us = sorted({u0, u1, *(v for r in clipped for v in (r[0], r[1]))})
    hs = sorted({h0, h1, *(v for r in clipped for v in (r[2], r[3]))})
    rects = []
    for j in range(len(hs) - 1):
        hb0, hb1 = hs[j], hs[j + 1]
        hm = 0.5 * (hb0 + hb1)
        if hb1 - hb0 <= 1e-4:
            continue
        run_start = None
        for i in range(len(us) - 1):
            ua0, ua1 = us[i], us[i + 1]
            um = 0.5 * (ua0 + ua1)
            if ua1 - ua0 <= 1e-4:
                continue
            blocked = any(r[0] <= um <= r[1] and r[2] <= hm <= r[3] for r in clipped)
            if not blocked:
                if run_start is None:
                    run_start = ua0
            else:
                if run_start is not None:
                    rects.append((run_start, ua0, hb0, hb1))
                    run_start = None
        if run_start is not None:
            rects.append((run_start, us[-1], hb0, hb1))
    return rects


def _wall_with_openings_z(f, x0, x1, lz_wall, h0, h1, wall_t, color, openings, ns=1):
    """Solid exterior wall shell parallel to local X with true cutout openings."""
    zc = lz_wall - ns * wall_t * 0.5
    for a0, a1, b0, b1 in _solid_rects(x0, x1, h0, h1, openings):
        f.box_base(0.5 * (a0 + a1), zc, b0, a1 - a0, wall_t, b1 - b0, color)


def _wall_with_openings_x(f, lx_wall, z0, z1, h0, h1, wall_t, color, openings, ns=1):
    """Solid exterior wall shell parallel to local Z with true cutout openings."""
    xc = lx_wall - ns * wall_t * 0.5
    for a0, a1, b0, b1 in _solid_rects(z0, z1, h0, h1, openings):
        f.box_base(xc, 0.5 * (a0 + a1), b0, wall_t, a1 - a0, b1 - b0, color)


def _clip_intervals(a0, a1, cuts):
    """Subtract sorted or unsorted [c0, c1] intervals from [a0, a1]."""
    segs = [(a0, a1)]
    for c0, c1 in cuts:
        nxt = []
        for s0, s1 in segs:
            if c1 <= s0 + 1e-4 or c0 >= s1 - 1e-4:
                nxt.append((s0, s1))
            else:
                if c0 > s0 + 1e-4:
                    nxt.append((s0, c0))
                if c1 < s1 - 1e-4:
                    nxt.append((c1, s1))
        segs = nxt
    return segs


# ---------------------------------------------------------------------------
# Dimensional exterior siding helpers (board-and-batten, clapboard, brick)
# ---------------------------------------------------------------------------

def _board_batten_z(
    f, x0, x1, lz_wall, h0, h1, spacing,
    board_cols, batten_cols, openings=(), ns=1, seed=11,
):
    """Dimensional horizontal front siding parallel to local X."""
    n = max(3, int(round((x1 - x0) / spacing)))
    step = (x1 - x0) / n
    with surface('wood_vertical'):
        # Subtle tonal plank panels (skip opening spans cleanly)
        for i in range(n):
            bx0 = x0 + i * step
            bx1 = bx0 + step
            xm = 0.5 * (bx0 + bx1)
            cuts = [(oh0, oh1) for oa0, oa1, oh0, oh1 in openings if oa0 < bx1 - 0.02 and oa1 > bx0 + 0.02]
            col = _pick(board_cols, seed, i, 3)
            for s0, s1 in _clip_intervals(h0, h1, cuts):
                if s1 - s0 > 0.06:
                    f.box_base(xm, lz_wall + ns * 0.008, s0, step - 0.012, 0.016, s1 - s0, col)
        # Projecting narrow battens
        for i in range(n + 1):
            lx = x0 + i * step
            cuts = [(oh0 - 0.03, oh1 + 0.03) for oa0, oa1, oh0, oh1 in openings if oa0 - 0.05 <= lx <= oa1 + 0.05]
            col = _pick(batten_cols, seed, i, 17)
            for s0, s1 in _clip_intervals(h0, h1, cuts):
                if s1 - s0 > 0.06:
                    f.box_base(lx, lz_wall + ns * 0.025, s0, 0.044, 0.032, s1 - s0, col)


def _board_batten_x(
    f, lx_wall, z0, z1, h0, h1, spacing,
    board_cols, batten_cols, openings=(), ns=1, seed=23,
):
    """Dimensional horizontal front siding parallel to local Z."""
    n = max(3, int(round((z1 - z0) / spacing)))
    step = (z1 - z0) / n
    with surface('wood_vertical'):
        for i in range(n):
            bz0 = z0 + i * step
            bz1 = bz0 + step
            zm = 0.5 * (bz0 + bz1)
            cuts = [(oh0, oh1) for oa0, oa1, oh0, oh1 in openings if oa0 < bz1 - 0.02 and oa1 > bz0 + 0.02]
            col = _pick(board_cols, seed, i, 5)
            for s0, s1 in _clip_intervals(h0, h1, cuts):
                if s1 - s0 > 0.06:
                    f.box_base(lx_wall + ns * 0.008, zm, s0, 0.016, step - 0.012, s1 - s0, col)
        for i in range(n + 1):
            lz = z0 + i * step
            cuts = [(oh0 - 0.03, oh1 + 0.03) for oa0, oa1, oh0, oh1 in openings if oa0 - 0.05 <= lz <= oa1 + 0.05]
            col = _pick(batten_cols, seed, i, 19)
            for s0, s1 in _clip_intervals(h0, h1, cuts):
                if s1 - s0 > 0.06:
                    f.box_base(lx_wall + ns * 0.025, lz, s0, 0.032, 0.044, s1 - s0, col)


def _board_batten_gable_z(
    f, x0, x1, lz_wall, h_eave, h_ridge, spacing, batten_cols, openings=(), ns=1, seed=31,
):
    """Vertical batten ribs trimmed cleanly to a triangular gable end (normal +/-Z)."""
    xm = 0.5 * (x0 + x1)
    half_w = 0.5 * (x1 - x0)
    rise = h_ridge - h_eave
    n = max(4, int(round((x1 - x0) / spacing)))
    step = (x1 - x0) / n
    with surface('wood_vertical'):
        for i in range(1, n):
            lx = x0 + i * step
            top_h = h_eave + rise * max(0.0, 1.0 - abs(lx - xm) / max(half_w, 0.01)) - 0.05
            if top_h <= h_eave + 0.08:
                continue
            cuts = [(oh0 - 0.04, oh1 + 0.04) for oa0, oa1, oh0, oh1 in openings if oa0 - 0.05 <= lx <= oa1 + 0.05]
            col = _pick(batten_cols, seed, i, 7)
            for s0, s1 in _clip_intervals(h_eave, top_h, cuts):
                if s1 - s0 > 0.08:
                    f.box_base(lx, lz_wall + ns * 0.025, s0, 0.044, 0.032, s1 - s0, col)


def _board_batten_gable_x(
    f, lx_wall, z0, z1, h_eave, h_ridge, spacing, batten_cols, openings=(), ns=1, seed=37,
):
    """Vertical batten ribs trimmed cleanly to a triangular gable end (normal +/-X)."""
    zm = 0.5 * (z0 + z1)
    half_d = 0.5 * (z1 - z0)
    rise = h_ridge - h_eave
    n = max(4, int(round((z1 - z0) / spacing)))
    step = (z1 - z0) / n
    with surface('wood_vertical'):
        for i in range(1, n):
            lz = z0 + i * step
            top_h = h_eave + rise * max(0.0, 1.0 - abs(lz - zm) / max(half_d, 0.01)) - 0.05
            if top_h <= h_eave + 0.08:
                continue
            cuts = [(oh0 - 0.04, oh1 + 0.04) for oa0, oa1, oh0, oh1 in openings if oa0 - 0.05 <= lz <= oa1 + 0.05]
            col = _pick(batten_cols, seed, i, 9)
            for s0, s1 in _clip_intervals(h_eave, top_h, cuts):
                if s1 - s0 > 0.08:
                    f.box_base(lx_wall + ns * 0.025, lz, s0, 0.032, 0.044, s1 - s0, col)


def _clapboard_z(
    f, x0, x1, lz_wall, h0, h1, course_h, cols, weathered_cols=None, openings=(), ns=1, seed=41,
):
    """Dimensional staggered horizontal clapboard siding parallel to local X."""
    weath = weathered_cols or cols
    n = max(2, int(round((h1 - h0) / course_h)))
    ch = (h1 - h0) / n
    with surface('wood'):
        for row in range(n):
            lh = h0 + row * ch
            hm = lh + ch * 0.5
            cuts = [(oa0 - 0.03, oa1 + 0.03) for oa0, oa1, oh0, oh1 in openings if oh0 < lh + ch and oh1 > lh]
            for seg_a, seg_b in _clip_intervals(x0, x1, cuts):
                if seg_b - seg_a < 0.08:
                    continue
                # Split long spans at staggered butt-joints for plank variation
                cursor = seg_a
                seg_i = 0
                offset = _h(seed, row, 1) * 1.9
                while cursor < seg_b - 0.06:
                    tlen = (1.6 + offset) if seg_i == 0 else (2.2 + _h(seed, row, seg_i + 5) * 1.8)
                    nxt = min(seg_b, cursor + tlen)
                    if seg_b - nxt < 0.35:
                        nxt = seg_b
                    sw = nxt - cursor
                    if sw > 0.08:
                        near_eave = hm > h1 - 0.42
                        near_base = hm < h0 + 0.38
                        pal = weath if (near_eave or (near_base and _h(seed, row, seg_i + 13) < 0.6)) else cols
                        col = _pick(pal, seed, row * 29 + seg_i, 11)
                        # Lower butt edge slightly prouder than upper overlap via thin lip
                        f.box_base(0.5 * (cursor + nxt), lz_wall + ns * 0.016, lh + 0.008, sw - 0.010, 0.026, ch - 0.012, col)
                    cursor = nxt
                    seg_i += 1


def _clapboard_x(
    f, lx_wall, z0, z1, h0, h1, course_h, cols, weathered_cols=None, openings=(), ns=1, seed=47,
):
    """Dimensional staggered horizontal clapboard siding parallel to local Z."""
    weath = weathered_cols or cols
    n = max(2, int(round((h1 - h0) / course_h)))
    ch = (h1 - h0) / n
    with surface('wood'):
        for row in range(n):
            lh = h0 + row * ch
            hm = lh + ch * 0.5
            cuts = [(oa0 - 0.03, oa1 + 0.03) for oa0, oa1, oh0, oh1 in openings if oh0 < lh + ch and oh1 > lh]
            for seg_a, seg_b in _clip_intervals(z0, z1, cuts):
                if seg_b - seg_a < 0.08:
                    continue
                cursor = seg_a
                seg_i = 0
                offset = _h(seed, row, 2) * 1.9
                while cursor < seg_b - 0.06:
                    tlen = (1.6 + offset) if seg_i == 0 else (2.2 + _h(seed, row, seg_i + 7) * 1.8)
                    nxt = min(seg_b, cursor + tlen)
                    if seg_b - nxt < 0.35:
                        nxt = seg_b
                    sd = nxt - cursor
                    if sd > 0.08:
                        near_eave = hm > h1 - 0.42
                        near_base = hm < h0 + 0.38
                        pal = weath if (near_eave or (near_base and _h(seed, row, seg_i + 15) < 0.6)) else cols
                        col = _pick(pal, seed, row * 31 + seg_i, 13)
                        f.box_base(lx_wall + ns * 0.016, 0.5 * (cursor + nxt), lh + 0.008, 0.026, sd - 0.010, ch - 0.012, col)
                    cursor = nxt
                    seg_i += 1


def _clapboard_gable_z(f, x0, x1, lz_wall, h_eave, h_ridge, course_h, cols, weathered_cols=None, ns=1, seed=53):
    """Stepped horizontal clapboard courses filling a triangular gable end (normal +/-Z)."""
    weath = weathered_cols or cols
    xm = 0.5 * (x0 + x1)
    w = x1 - x0
    rise = h_ridge - h_eave
    n = max(2, int(round(rise / course_h)))
    ch = rise / n
    with surface('wood'):
        for row in range(n):
            dy = row * ch
            span = w * max(0.0, 1.0 - (dy + ch * 0.65) / max(rise, 0.01))
            if span < 0.35:
                break
            pal = weath if dy > rise * 0.60 else cols
            col = _pick(pal, seed, row, 5)
            f.box_base(xm, lz_wall + ns * 0.016, h_eave + dy + 0.006, span, 0.026, ch - 0.012, col)


def _brick_courses_z(f, x0, x1, lz_wall, h0, h1, cols, mortar_col, openings=(), ns=1, seed=61):
    """Layered running-bond buff brick bands with mortar shadow reveals around openings."""
    course_h = 0.20
    n = max(2, int(round((h1 - h0) / course_h)))
    ch = (h1 - h0) / n
    for row in range(n):
        lh = h0 + row * ch
        cuts = [(oa0 - 0.02, oa1 + 0.02) for oa0, oa1, oh0, oh1 in openings if oh0 < lh + ch and oh1 > lh]
        for sa, sb in _clip_intervals(x0, x1, cuts):
            if sb - sa < 0.08:
                continue
            # Split into 2-3 slightly varied brick-tone runs per course
            cursor = sa
            seg = 0
            while cursor < sb - 0.05:
                tlen = 1.15 + _h(seed, row, seg + 3) * 1.45
                nxt = min(sb, cursor + tlen)
                if sb - nxt < 0.35:
                    nxt = sb
                sw = nxt - cursor
                col = _pick(cols, seed, row * 19 + seg, 7)
                f.box_base(0.5 * (cursor + nxt), lz_wall + ns * 0.010, lh + 0.012, sw - 0.008, 0.020, ch - 0.022, col)
                cursor = nxt
                seg += 1
            # Subtle recessed horizontal mortar shadow line
            if row > 0:
                f.box_base(0.5 * (sa + sb), lz_wall + ns * 0.004, lh, sb - sa, 0.008, 0.014, mortar_col)


# ---------------------------------------------------------------------------
# Roofs with dimensional shingles / metal ribs, flashing, rafters & gutters
# ---------------------------------------------------------------------------

def _gable_roof(
    f, x0, x1, z0, z1, h_eave, h_ridge,
    wall_col, roof_col, trim_col,
    eave_over=0.42, rake_over=0.38,
    ridge_along='z',
    rib_col=None, rib_step=0.0,
    shingle_cols=None, shingle_step=0.0,
    cap_col=None,
    flashing_col='#383d42',
    gable_front=True, gable_back=True,
    gutter_col=None,
    eave_neg_gap=None,
    rafter_col=None, rafter_step=0.72,
    barge_inner_col=None,
):
    """Build a solid gable roof with outward-normal gable walls, dimensional roofing,
    profiled bargeboards, exposed rafter tails, flashing, and gutters."""
    cap = cap_col or trim_col
    gut = gutter_col or trim_col
    t = 0.10

    if ridge_along == 'z':
        xm = 0.5 * (x0 + x1)
        half_w = 0.5 * (x1 - x0)
        slope = (h_ridge - h_eave) / max(half_w, 0.01)
        h_drop = h_eave - slope * eave_over
        xe0 = x0 - eave_over
        xe1 = x1 + eave_over
        zr0 = z0 - rake_over
        zr1 = z1 + rake_over

        # Outward-facing gable end triangles
        if gable_back:
            # Faces -z (ns=-1)
            f.poly([(x1, z0, h_eave), (x0, z0, h_eave), (xm, z0, h_ridge)], wall_col)
        if gable_front:
            # Faces +z (ns=+1)
            f.poly([(x0, z1, h_eave), (x1, z1, h_eave), (xm, z1, h_ridge)], wall_col)

        # Roof deck planes (outward upward normals inside surface('roof'))
        with surface('roof'):
            # Left (-x) slope: normal points (-slope, 0, +1) -> CCW from above: (xe0,zr1), (xm,zr1), (xm,zr0), (xe0,zr0)
            f.poly([(xe0, zr1, h_drop + t), (xm, zr1, h_ridge + t),
                    (xm, zr0, h_ridge + t), (xe0, zr0, h_drop + t)], roof_col)
            # Right (+x) slope: normal points (+slope, 0, +1)
            f.poly([(xm, zr1, h_ridge + t), (xe1, zr1, h_drop + t),
                    (xe1, zr0, h_drop + t), (xm, zr0, h_ridge + t)], roof_col)

            # Optional horizontal architectural shingle course shadow ridges
            if shingle_cols and shingle_step > 0:
                run = half_w + eave_over
                n_courses = max(3, int(round(run / shingle_step)))
                for i in range(1, n_courses):
                    frac = i / n_courses
                    xl = xe0 + run * frac
                    xr = xe1 - run * frac
                    hc = h_drop + (h_ridge - h_drop) * frac + t + 0.018
                    sc = shingle_cols[i % len(shingle_cols)]
                    f.beam((xl, zr0 + 0.04, hc), (xl, zr1 - 0.04, hc), 0.032, sc)
                    f.beam((xr, zr0 + 0.04, hc), (xr, zr1 - 0.04, hc), 0.032, sc)

            # Optional standing-seam metal roof ribs
            if rib_col and rib_step > 0:
                n = max(3, int(round((zr1 - zr0) / rib_step)))
                for i in range(1, n):
                    zz = zr0 + (zr1 - zr0) * i / n
                    f.beam((xe0, zz, h_drop + t + 0.022), (xm, zz, h_ridge + t + 0.022), 0.036, rib_col)
                    f.beam((xm, zz, h_ridge + t + 0.022), (xe1, zz, h_drop + t + 0.022), 0.036, rib_col)

        # Soffit undersides & exposed eave rafter tails
        with surface('wood'):
            f.poly([(xe0, zr0, h_drop), (xm, zr0, h_ridge),
                    (xm, zr1, h_ridge), (xe0, zr1, h_drop)], trim_col)
            f.poly([(xm, zr0, h_ridge), (xe1, zr0, h_drop),
                    (xe1, zr1, h_drop), (xm, zr1, h_ridge)], trim_col)
            if rafter_col and rafter_step > 0:
                nr = max(3, int(round((z1 - z0) / rafter_step)))
                for i in range(nr + 1):
                    rz = z0 + (z1 - z0) * i / nr
                    f.beam((x0, rz, h_eave - 0.04), (xe0 + 0.05, rz, h_drop - 0.02), 0.065, rafter_col)
                    f.beam((x1, rz, h_eave - 0.04), (xe1 - 0.05, rz, h_drop - 0.02), 0.065, rafter_col)

        # Profiled bargeboards + metal rake drip-edge flashing at both gable ends
        for z_end, sgn in ((zr0, -1), (zr1, 1)):
            f.beam((xe0, z_end, h_drop + t * 0.45), (xm, z_end, h_ridge + t * 0.45), 0.16, trim_col)
            f.beam((xm, z_end, h_ridge + t * 0.45), (xe1, z_end, h_drop + t * 0.45), 0.16, trim_col)
            f.beam((xe0, z_end + sgn * 0.02, h_drop + t + 0.02), (xm, z_end + sgn * 0.02, h_ridge + t + 0.02), 0.065, flashing_col)
            f.beam((xm, z_end + sgn * 0.02, h_ridge + t + 0.02), (xe1, z_end + sgn * 0.02, h_drop + t + 0.02), 0.065, flashing_col)
            if barge_inner_col:
                f.beam((xe0 + 0.08, z_end - sgn * 0.04, h_drop - 0.04), (xm, z_end - sgn * 0.04, h_ridge - 0.08), 0.06, barge_inner_col)
                f.beam((xm, z_end - sgn * 0.04, h_ridge - 0.08), (xe1 - 0.08, z_end - sgn * 0.04, h_drop - 0.04), 0.06, barge_inner_col)

        # Eave fascia boards, gutters, and 2-tier ridge cap
        f.beam((xe0, zr0, h_drop + 0.02), (xe0, zr1, h_drop + 0.02), 0.14, trim_col)
        f.beam((xe1, zr0, h_drop + 0.02), (xe1, zr1, h_drop + 0.02), 0.14, trim_col)
        f.beam((xe0 - 0.07, zr0 - 0.02, h_drop + 0.01), (xe0 - 0.07, zr1 + 0.02, h_drop + 0.01), 0.095, gut)
        f.beam((xe1 + 0.07, zr0 - 0.02, h_drop + 0.01), (xe1 + 0.07, zr1 + 0.02, h_drop + 0.01), 0.095, gut)
        f.beam((xm, zr0 - 0.03, h_ridge + t + 0.04), (xm, zr1 + 0.03, h_ridge + t + 0.04), 0.17, cap)
        f.beam((xm, zr0 - 0.04, h_ridge + t + 0.10), (xm, zr1 + 0.04, h_ridge + t + 0.10), 0.08, flashing_col)
    else:
        zm = 0.5 * (z0 + z1)
        half_d = 0.5 * (z1 - z0)
        slope = (h_ridge - h_eave) / max(half_d, 0.01)
        h_drop = h_eave - slope * eave_over
        ze0 = z0 - eave_over
        ze1 = z1 + eave_over
        xr0 = x0 - rake_over
        xr1 = x1 + rake_over

        # Outward-facing gable end triangles
        if gable_back:
            # Faces -x (ns=-1)
            f.poly([(x0, z0, h_eave), (x0, z1, h_eave), (x0, zm, h_ridge)], wall_col)
        if gable_front:
            # Faces +x (ns=+1)
            f.poly([(x1, z1, h_eave), (x1, z0, h_eave), (x1, zm, h_ridge)], wall_col)

        with surface('roof'):
            # -z slope: outward upward normal (0, -slope, +1) -> CCW from above: (xr0,zm), (xr1,zm), (xr1,ze0), (xr0,ze0)
            f.poly([(xr0, zm, h_ridge + t), (xr1, zm, h_ridge + t),
                    (xr1, ze0, h_drop + t), (xr0, ze0, h_drop + t)], roof_col)
            # +z slope: outward upward normal (0, +slope, +1) -> CCW from above: (xr0,ze1), (xr1,ze1), (xr1,zm), (xr0,zm)
            f.poly([(xr0, ze1, h_drop + t), (xr1, ze1, h_drop + t),
                    (xr1, zm, h_ridge + t), (xr0, zm, h_ridge + t)], roof_col)

            if shingle_cols and shingle_step > 0:
                run = half_d + eave_over
                n_courses = max(3, int(round(run / shingle_step)))
                for i in range(1, n_courses):
                    frac = i / n_courses
                    zn = ze0 + run * frac
                    zp = ze1 - run * frac
                    hc = h_drop + (h_ridge - h_drop) * frac + t + 0.018
                    sc = shingle_cols[i % len(shingle_cols)]
                    f.beam((xr0 + 0.04, zn, hc), (xr1 - 0.04, zn, hc), 0.032, sc)
                    f.beam((xr0 + 0.04, zp, hc), (xr1 - 0.04, zp, hc), 0.032, sc)

            if rib_col and rib_step > 0:
                n = max(3, int(round((xr1 - xr0) / rib_step)))
                for i in range(1, n):
                    xx = xr0 + (xr1 - xr0) * i / n
                    f.beam((xx, ze0, h_drop + t + 0.022), (xx, zm, h_ridge + t + 0.022), 0.036, rib_col)
                    f.beam((xx, zm, h_ridge + t + 0.022), (xx, ze1, h_drop + t + 0.022), 0.036, rib_col)

        with surface('wood'):
            f.poly([(xr0, ze0, h_drop), (xr1, ze0, h_drop),
                    (xr1, zm, h_ridge), (xr0, zm, h_ridge)], trim_col)
            f.poly([(xr0, zm, h_ridge), (xr1, zm, h_ridge),
                    (xr1, ze1, h_drop), (xr0, ze1, h_drop)], trim_col)
            if rafter_col and rafter_step > 0:
                nr = max(3, int(round((x1 - x0) / rafter_step)))
                for i in range(nr + 1):
                    rx = x0 + (x1 - x0) * i / nr
                    if not (eave_neg_gap and eave_neg_gap[0] <= rx <= eave_neg_gap[1]):
                        f.beam((rx, z0, h_eave - 0.04), (rx, ze0 + 0.05, h_drop - 0.02), 0.065, rafter_col)
                    f.beam((rx, z1, h_eave - 0.04), (rx, ze1 - 0.05, h_drop - 0.02), 0.065, rafter_col)

        for x_end, sgn in ((xr0, -1), (xr1, 1)):
            f.beam((x_end, ze0, h_drop + t * 0.45), (x_end, zm, h_ridge + t * 0.45), 0.16, trim_col)
            f.beam((x_end, zm, h_ridge + t * 0.45), (x_end, ze1, h_drop + t * 0.45), 0.16, trim_col)
            f.beam((x_end + sgn * 0.02, ze0, h_drop + t + 0.02), (x_end + sgn * 0.02, zm, h_ridge + t + 0.02), 0.065, flashing_col)
            f.beam((x_end + sgn * 0.02, zm, h_ridge + t + 0.02), (x_end + sgn * 0.02, ze1, h_drop + t + 0.02), 0.065, flashing_col)
            if barge_inner_col:
                f.beam((x_end - sgn * 0.04, ze0 + 0.08, h_drop - 0.04), (x_end - sgn * 0.04, zm, h_ridge - 0.08), 0.06, barge_inner_col)
                f.beam((x_end - sgn * 0.04, zm, h_ridge - 0.08), (x_end - sgn * 0.04, ze1 - 0.08, h_drop - 0.04), 0.06, barge_inner_col)

        if eave_neg_gap:
            g0, g1 = eave_neg_gap
            if g0 > xr0 + 0.05:
                f.beam((xr0, ze0, h_drop + 0.02), (g0, ze0, h_drop + 0.02), 0.14, trim_col)
                f.beam((xr0, ze0 - 0.07, h_drop + 0.01), (g0, ze0 - 0.07, h_drop + 0.01), 0.095, gut)
            if xr1 > g1 + 0.05:
                f.beam((g1, ze0, h_drop + 0.02), (xr1, ze0, h_drop + 0.02), 0.14, trim_col)
                f.beam((g1, ze0 - 0.07, h_drop + 0.01), (xr1, ze0 - 0.07, h_drop + 0.01), 0.095, gut)
        else:
            f.beam((xr0, ze0, h_drop + 0.02), (xr1, ze0, h_drop + 0.02), 0.14, trim_col)
            f.beam((xr0, ze0 - 0.07, h_drop + 0.01), (xr1, ze0 - 0.07, h_drop + 0.01), 0.095, gut)
        f.beam((xr0, ze1, h_drop + 0.02), (xr1, ze1, h_drop + 0.02), 0.14, trim_col)
        f.beam((xr0, ze1 + 0.07, h_drop + 0.01), (xr1, ze1 + 0.07, h_drop + 0.01), 0.095, gut)
        f.beam((xr0 - 0.03, zm, h_ridge + t + 0.04), (xr1 + 0.03, zm, h_ridge + t + 0.04), 0.17, cap)
        f.beam((xr0 - 0.04, zm, h_ridge + t + 0.10), (xr1 + 0.04, zm, h_ridge + t + 0.10), 0.08, flashing_col)


def _downspout(f, lx, lz, h_bot, h_top, color='#444c52', kick_dx=0.0, kick_dz=0.0):
    """Vertical metal rainwater downspout with elbow and wall straps."""
    f.beam((lx, lz, h_bot + 0.14), (lx, lz, h_top), 0.068, color)
    f.beam((lx, lz, h_bot + 0.14), (lx + kick_dx, lz + kick_dz, h_bot + 0.04), 0.068, color)
    for frac in (0.28, 0.72):
        f.box_base(lx, lz, h_bot + (h_top - h_bot) * frac, 0.095, 0.095, 0.045, '#2e3338')


# ---------------------------------------------------------------------------
# Recessed layered display windows & doorways with surface('glass')
# ---------------------------------------------------------------------------

def _window_interior_z(f, lx, lz_back, lh_base, w, h, ns, style):
    """3D recessed shopfront display interior kept strictly in [lz_back, lz_back + ns*0.12]."""
    # Interior depth offset helper (d > 0 moves forward toward glass, max 0.115 m)
    def z_at(d):
        return lz_back + ns * d

    if style == 'dining':
        # Rock Salt main dining room: warm terracotta back wall band, pendant saucer lamps, table silhouettes
        f.quad_z(lx - w * 0.46, lx + w * 0.46, z_at(0.012), lh_base + 0.06, lh_base + h * 0.86, '#58291b', ns)
        # Warm framed coastal art on back wall
        f.box_base(lx, z_at(0.022), lh_base + h * 0.44, min(0.56, w * 0.28), 0.018, h * 0.26, '#383028')
        f.box_base(lx, z_at(0.032), lh_base + h * 0.46, min(0.48, w * 0.23), 0.012, h * 0.21, '#6a8692')
        # Twin saucer pendant lamps hung from ceiling
        for side in (-1, 1):
            px = lx + side * w * 0.24
            f.beam((px, z_at(0.065), lh_base + h - 0.05), (px, z_at(0.065), lh_base + h * 0.67), 0.016, '#222628')
            f.cone(px, z_at(0.065), lh_base + h * 0.63, 0.115, 0.032, 0.055, '#d6c496', sides=8)
            f.cone(px, z_at(0.065), lh_base + h * 0.615, 0.065, 0.085, 0.022, '#f0dca6', sides=8)
        # Wooden dining table tops & dark spindle chair backs in lower foreground
        for side in (-1, 1):
            tx = lx + side * w * 0.25
            f.box_base(tx, z_at(0.075), lh_base + h * 0.14, w * 0.30, 0.065, 0.04, '#6e4526')
            f.box_base(tx - w * 0.12, z_at(0.082), lh_base + 0.04, 0.04, 0.04, h * 0.26, '#262422')
            f.box_base(tx + w * 0.12, z_at(0.082), lh_base + 0.04, 0.04, 0.04, h * 0.26, '#262422')

    elif style == 'cafe':
        # Rock Salt east cafe wing: warm saffron-ochre wall, chalkboard menu, pastry counter, cylinder lamps
        f.quad_z(lx - w * 0.46, lx + w * 0.46, z_at(0.012), lh_base + 0.06, lh_base + h * 0.88, '#7a521f', ns)
        f.box_base(lx, z_at(0.022), lh_base + h * 0.56, w * 0.62, 0.018, h * 0.26, '#262a2c')
        # Counter & tiered pastry case
        f.box_base(lx, z_at(0.065), lh_base + 0.04, w * 0.78, 0.08, h * 0.24, '#5a3a24')
        for k in range(3):
            px = lx + (k - 1) * w * 0.22
            f.box_base(px, z_at(0.075), lh_base + h * 0.28, w * 0.16, 0.06, 0.11, ('#c89248', '#b87e3c', '#d4a65c')[k])
        for side in (-1, 1):
            px = lx + side * w * 0.22
            f.beam((px, z_at(0.065), lh_base + h - 0.05), (px, z_at(0.065), lh_base + h * 0.68), 0.016, '#282c2e')
            f.cone(px, z_at(0.065), lh_base + h * 0.57, 0.045, 0.045, 0.13, '#efe4c4', sides=8)

    elif style == 'mercantile':
        # Salt Spring Mercantile: dark timber shelves, artisan bottles/boxes, glowing amber cafe domes (Mercantile photograph)
        f.quad_z(lx - w * 0.47, lx + w * 0.47, z_at(0.010), lh_base + 0.04, lh_base + h - 0.04, '#1b2326', ns)
        # Two horizontal wooden display shelves
        for sh_frac in (0.18, 0.42):
            f.box_base(lx, z_at(0.055), lh_base + h * sh_frac, w * 0.86, 0.075, 0.028, '#664a30')
        # Stocked colorful artisan jars, tins, olive oil bottles, grocery boxes
        item_cols = ('#9e4832', '#c89a42', '#4a7052', '#d6c6a0', '#385872', '#8c5a38', '#b46238')
        n_items = max(5, int(w / 0.24))
        for row_i, sh_frac in enumerate((0.20, 0.44)):
            for k in range(n_items):
                ix = lx - w * 0.38 + w * 0.76 * (k + 0.5) / n_items
                ih = 0.11 + 0.09 * _h(int(lx * 10), row_i * 17 + k, 3)
                iw = min(0.14, w * 0.60 / n_items)
                col = _pick(item_cols, int(lx * 10), row_i * 13 + k, 9)
                bottom = lh_base+h*sh_frac
                if k%3:
                    f.box_base(ix, z_at(.068), bottom, iw, .052, ih, col)
                    f.box_base(ix, z_at(.097), bottom+ih*.39, iw*.78, .005, ih*.32, '#ddcc9c')
                else:
                    f.cone(ix,z_at(.065),bottom,.043,.043,ih,'#476049',sides=7)
                    f.cone(ix,z_at(.065),bottom+ih,.043,.018,.028,'#607049',sides=7)
                    f.cone(ix,z_at(.065),bottom+ih+.028,.017,.017,.046,'#d5aa60',sides=7)
                    f.cone(ix,z_at(.065),bottom+ih*.26,.045,.045,ih*.50,'#d6c9a6',sides=7)
        # Warm golden dome cafe pendant lamps lined up across upper third (matches Mercantile photograph)
        n_lamps = 2 if w > 1.7 else 1
        for k in range(n_lamps):
            px = lx if n_lamps == 1 else lx + (k - 0.5) * w * 0.46
            f.beam((px, z_at(0.072), lh_base + h - 0.04), (px, z_at(0.072), lh_base + h * 0.74), 0.016, '#1e2224')
            f.cone(px, z_at(0.072), lh_base + h * 0.66, 0.115, 0.030, 0.095, '#a86a2a', sides=8)
            f.cone(px, z_at(0.072), lh_base + h * 0.64, 0.072, 0.092, 0.030, '#f2ca78', sides=8)

    elif style == 'boutique':
        # The Wardrobe display window (Wardrobe photograph): hanging jewelry/bead strands, colorful textiles & figurines
        f.quad_z(lx - w * 0.45, lx + w * 0.45, z_at(0.012), lh_base + 0.05, lh_base + h - 0.05, '#22242c', ns)
        # Hanging bead/jewelry strands from upper rod
        f.beam((lx - w * 0.36, z_at(0.055), lh_base + h * 0.86), (lx + w * 0.36, z_at(0.055), lh_base + h * 0.86), 0.02, '#6c5238')
        strand_cols = ('#38989c', '#d88c38', '#c66ca8', '#e4c448', '#5c84b4')
        for k in range(5):
            sx = lx - w * 0.28 + k * w * 0.14
            sh = h * (0.34 + 0.14 * (k % 2))
            f.box_base(sx, z_at(0.060), lh_base + h * 0.85 - sh, 0.042, 0.028, sh, strand_cols[k])
        # Colorful display goods on the mustard inner sill shelf
        shelf_items = [
            (-0.30, 0.18, 0.24, '#c84a6a'),
            (-0.08, 0.20, 0.19, '#d6ccb4'),
            (0.14, 0.18, 0.26, '#3ea894'),
            (0.32, 0.16, 0.21, '#4a7cc4'),
        ]
        for fx, iw, ih, icol in shelf_items:
            f.box_base(lx + fx * w, z_at(0.078), lh_base + 0.06, iw, 0.065, ih, icol)

    elif style == 'pottery':
        # The Pottery gallery shelves with artisan stoneware vessels & warm gallery spotlights
        f.quad_z(lx - w * 0.46, lx + w * 0.46, z_at(0.012), lh_base + 0.05, lh_base + h - 0.05, '#2b2824', ns)
        vessel_cols = ('#b85c3a', '#355e8a', '#7aa28a', '#dfd6c2', '#8c4c34', '#4f7a6e')
        for row_i, sh_frac in enumerate((0.14, 0.48)):
            f.box_base(lx, z_at(0.058), lh_base + h * sh_frac, w * 0.86, 0.085, 0.032, '#7d5a3a')
            nv = max(3, int(w / 0.38))
            for k in range(nv):
                vx = lx - w * 0.34 + w * 0.68 * (k + 0.5) / nv
                vc = _pick(vessel_cols, int(lx * 10), row_i * 11 + k, 5)
                vh = 0.16 + 0.10 * ((k + row_i) % 3) * 0.5
                f.cone(vx, z_at(0.072), lh_base + h * sh_frac + 0.03, 0.068, 0.042, vh, vc, sides=7)
        for side in (-1, 1):
            px = lx + side * w * 0.24
            f.cone(px, z_at(0.070), lh_base + h - 0.15, 0.048, 0.022, 0.085, '#e8d49c', sides=7)


def _window_interior_x(f, lx_back, lz, lh_base, d, h, ns, style):
    """3D recessed window interior on a wall parallel to local Z."""
    def x_at(dist):
        return lx_back + ns * dist

    if style == 'pottery':
        f.quad_x(x_at(0.012), lz - d * 0.46, lz + d * 0.46, lh_base + 0.05, lh_base + h - 0.05, '#2b2824', ns)
        vessel_cols = ('#b85c3a', '#355e8a', '#7aa28a', '#dfd6c2', '#8c4c34')
        for row_i, sh_frac in enumerate((0.16, 0.50)):
            f.box_base(x_at(0.058), lz, lh_base + h * sh_frac, 0.085, d * 0.84, 0.032, '#7d5a3a')
            nv = max(3, int(d / 0.42))
            for k in range(nv):
                vz = lz - d * 0.34 + d * 0.68 * (k + 0.5) / nv
                vc = _pick(vessel_cols, int(lz * 10), row_i * 13 + k, 7)
                f.cone(x_at(0.072), vz, lh_base + h * sh_frac + 0.03, 0.066, 0.040, 0.19, vc, sides=7)
    elif style in ('dining', 'cafe'):
        f.quad_x(x_at(0.012), lz - d * 0.46, lz + d * 0.46, lh_base + 0.05, lh_base + h - 0.05, '#5a321e', ns)
        f.beam((x_at(0.068), lz, lh_base + h - 0.05), (x_at(0.068), lz, lh_base + h * 0.68), 0.016, '#24282a')
        f.cone(x_at(0.068), lz, lh_base + h * 0.62, 0.095, 0.030, 0.06, '#e8d49c', sides=8)


def _recessed_window_z(
    f, lx, lz_wall, lh_base, w, h,
    frame_col, glass_col='#243846',
    sill_col=None, inner_col=None,
    panes_x=2, panes_y=1,
    ns=1,
    recess=0.19,
    interior=None,
    header_hood=True,
    sill_corbels=False,
    slider_sash=False,
    sash_col='#d6d8d4',
):
    """Deeply recessed architectural storefront window on a wall parallel to local X.

    Assumes the outer wall at lz_wall has a real opening of size w x h.
    Dark backing sits `recess` (~19 cm) behind lz_wall; translucent surface('glass')
    plane sits at lz_wall - ns * 0.032 (15.8 cm ahead of backing) with zero wall poke-through.
    """
    x0, x1 = lx - w * 0.5, lx + w * 0.5
    h0, h1 = lh_base, lh_base + h
    lz_back = lz_wall - ns * recess
    lz_glass = lz_wall - ns * 0.032
    s_col = sill_col or frame_col

    # 1. Dark interior backing & shadowbox reveals (no z-fighting, 15.8 cm behind glass)
    f.quad_z(x0 + 0.02, x1 - 0.02, lz_back, h0 + 0.02, h1 - 0.02, '#182026', ns)
    rev_c = lz_wall - ns * (recess * 0.52)
    rev_d = recess - 0.02
    f.box_base(lx, rev_c, h1 - 0.035, w, rev_d, 0.035, '#2c2f32')
    f.box_base(lx, rev_c, h0, w, rev_d, 0.035, '#3b3834')
    f.box_base(x0 + 0.018, rev_c, h0, 0.036, rev_d, h, '#2c2f32')
    f.box_base(x1 - 0.018, rev_c, h0, 0.036, rev_d, h, '#2c2f32')

    # 2. Optional 3D shopfront interior display inside the shadowbox cavity
    if interior:
        _window_interior_z(f, lx, lz_back, lh_base, w, h, ns, interior)

    # 3. Translucent reflective front glass plane (single outward quad)
    with surface('glass'):
        f.quad_z(x0 + 0.035, x1 - 0.035, lz_glass, h0 + 0.035, h1 - 0.035, glass_col, ns)

    # 4. Inner sash & mullions sitting cleanly in front of glass (lz_wall - ns*0.008)
    sash_z = lz_wall - ns * 0.008
    mull_col = inner_col or (sash_col if slider_sash else frame_col)
    if inner_col:
        st = 0.068
        f.box_base(lx, sash_z + ns * 0.018, h1 - st, w - 0.04, 0.046, st, inner_col)
        f.box_base(lx, sash_z + ns * 0.018, h0, w - 0.04, 0.046, st, inner_col)
        f.box_base(x0 + st * 0.5 + 0.02, sash_z + ns * 0.018, h0, st, 0.046, h, inner_col)
        f.box_base(x1 - st * 0.5 - 0.02, sash_z + ns * 0.018, h0, st, 0.046, h, inner_col)
    elif slider_sash:
        st = 0.036
        f.box_base(lx, sash_z, h1 - st, w - 0.06, 0.030, st, sash_col)
        f.box_base(lx, sash_z, h0 + 0.02, w - 0.06, 0.030, st, sash_col)
        f.box_base(x0 + 0.04, sash_z, h0 + 0.02, st, 0.030, h - 0.04, sash_col)
        f.box_base(x1 - 0.04, sash_z, h0 + 0.02, st, 0.030, h - 0.04, sash_col)

    for ix in range(1, panes_x):
        mx = x0 + w * ix / panes_x
        f.box_base(mx, sash_z + ns * 0.004, h0 + 0.04, 0.038, 0.034, h - 0.08, mull_col)
    for iy in range(1, panes_y):
        mh = h0 + h * iy / panes_y
        f.box_base(lx, sash_z + ns * 0.004, mh - 0.02, w - 0.08, 0.034, 0.040, mull_col)

    # 5. Layered proud outer wood architrave casing, projecting sill & drip cap
    ft = 0.095
    with surface('wood'):
        # Side jamb casings
        f.box_base(x0 - ft * 0.32, lz_wall + ns * 0.048, h0 - 0.02, ft, 0.092, h + 0.08, frame_col)
        f.box_base(x1 + ft * 0.32, lz_wall + ns * 0.048, h0 - 0.02, ft, 0.092, h + 0.08, frame_col)
        # Top header casing
        f.box_base(lx, lz_wall + ns * 0.052, h1 - 0.02, w + ft * 1.4, 0.10, ft + 0.015, frame_col)
        # Deep projecting sill + apron board
        f.box_base(lx, lz_wall + ns * 0.085, h0 - 0.065, w + ft * 2.1, 0.165, 0.072, s_col)
        f.box_base(lx, lz_wall + ns * 0.042, h0 - 0.125, w + ft * 1.2, 0.070, 0.062, frame_col)
        if sill_corbels:
            for side in (-1, 1):
                f.box_base(lx + side * (w * 0.5 + 0.02), lz_wall + ns * 0.072, h0 - 0.16, 0.062, 0.11, 0.10, frame_col)
        if header_hood:
            # Projecting rain-drip crown cap & metal flashing above header
            f.box_base(lx, lz_wall + ns * 0.088, h1 + ft - 0.015, w + ft * 2.2, 0.15, 0.048, s_col)
            f.box_base(lx, lz_wall + ns * 0.092, h1 + ft + 0.030, w + ft * 2.3, 0.16, 0.022, '#4a5258')


def _recessed_window_x(
    f, lx_wall, lz, lh_base, d, h,
    frame_col, glass_col='#243846',
    sill_col=None, inner_col=None,
    panes_z=2, panes_y=1,
    ns=1,
    recess=0.19,
    interior=None,
    header_hood=True,
):
    """Deeply recessed architectural window on a wall parallel to local Z."""
    z0, z1 = lz - d * 0.5, lz + d * 0.5
    h0, h1 = lh_base, lh_base + h
    lx_back = lx_wall - ns * recess
    lx_glass = lx_wall - ns * 0.032
    s_col = sill_col or frame_col

    f.quad_x(lx_back, z0 + 0.02, z1 - 0.02, h0 + 0.02, h1 - 0.02, '#182026', ns)
    rev_c = lx_wall - ns * (recess * 0.52)
    rev_d = recess - 0.02
    f.box_base(rev_c, lz, h1 - 0.035, rev_d, d, 0.035, '#2c2f32')
    f.box_base(rev_c, lz, h0, rev_d, d, 0.035, '#3b3834')
    f.box_base(rev_c, z0 + 0.018, h0, rev_d, 0.036, h, '#2c2f32')
    f.box_base(rev_c, z1 - 0.018, h0, rev_d, 0.036, h, '#2c2f32')

    if interior:
        _window_interior_x(f, lx_back, lz, lh_base, d, h, ns, interior)

    with surface('glass'):
        f.quad_x(lx_glass, z0 + 0.035, z1 - 0.035, h0 + 0.035, h1 - 0.035, glass_col, ns)

    sash_x = lx_wall - ns * 0.008
    mull_col = inner_col or frame_col
    if inner_col:
        st = 0.062
        f.box_base(sash_x + ns * 0.016, lz, h1 - st, 0.044, d - 0.04, st, inner_col)
        f.box_base(sash_x + ns * 0.016, lz, h0, 0.044, d - 0.04, st, inner_col)
        f.box_base(sash_x + ns * 0.016, z0 + st * 0.5 + 0.02, h0, 0.044, st, h, inner_col)
        f.box_base(sash_x + ns * 0.016, z1 - st * 0.5 - 0.02, h0, 0.044, st, h, inner_col)

    for iz in range(1, panes_z):
        mz = z0 + d * iz / panes_z
        f.box_base(sash_x + ns * 0.004, mz, h0 + 0.04, 0.034, 0.038, h - 0.08, mull_col)
    for iy in range(1, panes_y):
        mh = h0 + h * iy / panes_y
        f.box_base(sash_x + ns * 0.004, lz, mh - 0.02, 0.034, d - 0.08, 0.038, mull_col)

    ft = 0.095
    with surface('wood'):
        f.box_base(lx_wall + ns * 0.048, z0 - ft * 0.32, h0 - 0.02, 0.092, ft, h + 0.08, frame_col)
        f.box_base(lx_wall + ns * 0.048, z1 + ft * 0.32, h0 - 0.02, 0.092, ft, h + 0.08, frame_col)
        f.box_base(lx_wall + ns * 0.052, lz, h1 - 0.02, 0.10, d + ft * 1.4, ft + 0.015, frame_col)
        f.box_base(lx_wall + ns * 0.085, lz, h0 - 0.065, 0.165, d + ft * 2.1, 0.072, s_col)
        f.box_base(lx_wall + ns * 0.042, lz, h0 - 0.125, 0.070, d + ft * 1.2, 0.062, frame_col)
        if header_hood:
            f.box_base(lx_wall + ns * 0.088, lz, h1 + ft - 0.015, 0.15, d + ft * 2.2, 0.048, s_col)
            f.box_base(lx_wall + ns * 0.092, lz, h1 + ft + 0.030, 0.16, d + ft * 2.3, 0.022, '#4a5258')


def _recessed_door_z(
    f, lx, lz_wall, lh_base, w, h, frame_col, door_col,
    glass_upper=True, ns=1, recess=0.18, transom=False, kick_col='#b89a56',
):
    """Deeply recessed framed doorway parallel to local X with brass hardware & surface('glass')."""
    x0, x1 = lx - w * 0.5, lx + w * 0.5
    h0, h1 = lh_base, lh_base + h
    lz_back = lz_wall - ns * recess
    lz_leaf = lz_wall - ns * (recess * 0.45)

    # Dark interior backing behind glass lite
    f.quad_z(x0 + 0.04, x1 - 0.04, lz_back, h0 + 0.04, h1 - 0.04, '#1b2226', ns)
    # Recessed jamb & head reveals
    rev_c = lz_wall - ns * (recess * 0.5)
    with surface('wood'):
        f.box_base(x0 + 0.02, rev_c, h0, 0.04, recess, h, frame_col)
        f.box_base(x1 - 0.02, rev_c, h0, 0.04, recess, h, frame_col)
        f.box_base(lx, rev_c, h1 - 0.03, w, recess, 0.04, frame_col)
        # Door leaf rails & stiles (open upper lite if glass_upper)
        if glass_upper:
            gh0 = h0 + h * 0.44
            gh1 = h1 - (0.38 if transom else 0.16)
            gx0, gx1 = x0 + w * 0.18, x1 - w * 0.18
            # Bottom panel + stiles + top rail
            f.box_base(lx, lz_leaf, h0, w - 0.08, 0.055, gh0 - h0, door_col)
            f.box_base(lx, lz_leaf, gh1, w - 0.08, 0.055, h1 - gh1 - 0.04, door_col)
            f.box_base(0.5 * (x0 + 0.04 + gx0), lz_leaf, gh0, gx0 - x0 - 0.04, 0.055, gh1 - gh0, door_col)
            f.box_base(0.5 * (gx1 + x1 - 0.04), lz_leaf, gh0, x1 - 0.04 - gx1, 0.055, gh1 - gh0, door_col)
            # Raised lower wood panel trim
            f.box_base(lx, lz_leaf + ns * 0.028, h0 + 0.24, w * 0.62, 0.024, (gh0 - h0) - 0.34, frame_col)
        else:
            f.box_base(lx, lz_leaf, h0, w - 0.08, 0.055, h - 0.04, door_col)

    if glass_upper:
        with surface('glass'):
            f.quad_z(gx0, gx1, lz_leaf + ns * 0.012, gh0, gh1, '#263a48', ns)
        if transom:
            th0 = h1 - 0.30
            with surface('glass'):
                f.quad_z(x0 + 0.08, x1 - 0.08, lz_leaf + ns * 0.012, th0, h1 - 0.06, '#263a48', ns)
            f.box_base(lx, lz_leaf + ns * 0.02, th0 - 0.04, w - 0.08, 0.06, 0.065, frame_col)

    # Outer layered casing + header drip cap
    ft = 0.105
    with surface('wood'):
        f.box_base(x0 - ft * 0.3, lz_wall + ns * 0.05, h0, ft, 0.095, h + 0.06, frame_col)
        f.box_base(x1 + ft * 0.3, lz_wall + ns * 0.05, h0, ft, 0.095, h + 0.06, frame_col)
        f.box_base(lx, lz_wall + ns * 0.055, h1 - 0.02, w + ft * 1.4, 0.105, ft, frame_col)
        f.box_base(lx, lz_wall + ns * 0.088, h1 + ft - 0.02, w + ft * 2.0, 0.15, 0.042, frame_col)
    # Threshold, brass kickplate & handle
    f.box_base(lx, lz_wall + ns * 0.05, h0 - 0.02, w + 0.16, 0.22, 0.055, '#727678')
    f.box_base(lx, lz_leaf + ns * 0.036, h0 + 0.04, w * 0.72, 0.016, 0.14, kick_col)
    f.box_base(lx + w * 0.30, lz_leaf + ns * 0.045, h0 + h * 0.42, 0.045, 0.065, 0.18, '#cfa858')


def _recessed_door_x(
    f, lx_wall, lz, lh_base, d, h, frame_col, door_col,
    glass_upper=True, ns=1, recess=0.18,
):
    """Deeply recessed framed doorway parallel to local Z with brass hardware & surface('glass')."""
    z0, z1 = lz - d * 0.5, lz + d * 0.5
    h0, h1 = lh_base, lh_base + h
    lx_back = lx_wall - ns * recess
    lx_leaf = lx_wall - ns * (recess * 0.45)

    f.quad_x(lx_back, z0 + 0.04, z1 - 0.04, h0 + 0.04, h1 - 0.04, '#1b2226', ns)
    rev_c = lx_wall - ns * (recess * 0.5)
    with surface('wood'):
        f.box_base(rev_c, z0 + 0.02, h0, recess, 0.04, h, frame_col)
        f.box_base(rev_c, z1 - 0.02, h0, recess, 0.04, h, frame_col)
        f.box_base(rev_c, lz, h1 - 0.03, recess, d, 0.04, frame_col)
        if glass_upper:
            gh0 = h0 + h * 0.46
            gh1 = h1 - 0.16
            gz0, gz1 = z0 + d * 0.18, z1 - d * 0.18
            f.box_base(lx_leaf, lz, h0, 0.055, d - 0.08, gh0 - h0, door_col)
            f.box_base(lx_leaf, lz, gh1, 0.055, d - 0.08, h1 - gh1 - 0.04, door_col)
            f.box_base(lx_leaf, 0.5 * (z0 + 0.04 + gz0), gh0, 0.055, gz0 - z0 - 0.04, gh1 - gh0, door_col)
            f.box_base(lx_leaf, 0.5 * (gz1 + z1 - 0.04), gh0, 0.055, z1 - 0.04 - gz1, gh1 - gh0, door_col)
        else:
            f.box_base(lx_leaf, lz, h0, 0.055, d - 0.08, h - 0.04, door_col)

    if glass_upper:
        with surface('glass'):
            f.quad_x(lx_leaf + ns * 0.012, gz0, gz1, gh0, gh1, '#263a48', ns)

    ft = 0.105
    with surface('wood'):
        f.box_base(lx_wall + ns * 0.05, z0 - ft * 0.3, h0, 0.095, ft, h + 0.06, frame_col)
        f.box_base(lx_wall + ns * 0.05, z1 + ft * 0.3, h0, 0.095, ft, h + 0.06, frame_col)
        f.box_base(lx_wall + ns * 0.055, lz, h1 - 0.02, 0.105, d + ft * 1.4, ft, frame_col)
        f.box_base(lx_wall + ns * 0.088, lz, h1 + ft - 0.02, 0.15, d + ft * 2.0, 0.042, frame_col)
    f.box_base(lx_wall + ns * 0.05, lz, h0 - 0.02, 0.22, d + 0.16, 0.055, '#727678')
    f.box_base(lx_leaf + ns * 0.045, lz + d * 0.30, h0 + h * 0.42, 0.065, 0.045, 0.18, '#cfa858')


# ---------------------------------------------------------------------------
# Awnings, hanging flower baskets, planters, street furniture & pottery
# ---------------------------------------------------------------------------

def _awning_x(f, lx_wall, lz, lh_top, d, proj, drop, color, shade_col, trim_col='#e8e2d4', ns=1):
    """Mouat's-caliber sloped fabric awning with seam ribs, closed cheeks, valance & iron brackets."""
    x0 = lx_wall
    x1 = lx_wall + ns * proj
    z0 = lz - d * 0.5
    z1 = lz + d * 0.5
    # Wall ledger mounting bar
    f.box_base(x0 + ns * 0.035, lz, lh_top - 0.02, 0.075, d + 0.08, 0.085, trim_col)
    # Thickened sloped canopy roof + shaded underside
    if ns > 0:
        f.sloped_slab(
            (x0, z1, lh_top), (x1, z1, lh_top - drop),
            (x1, z0, lh_top - drop), (x0, z0, lh_top),
            0.055, color, shade_col, color,
        )
    else:
        f.sloped_slab(
            (x1, z1, lh_top - drop), (x0, z1, lh_top),
            (x0, z0, lh_top), (x1, z0, lh_top - drop),
            0.055, color, shade_col, color,
        )
    # Raised fabric panel ribs along slope
    n_ribs = max(3, int(round(d / 0.44)))
    for i in range(1, n_ribs):
        rz = z0 + d * i / n_ribs
        f.beam((x0, rz, lh_top + 0.022), (x1, rz, lh_top - drop + 0.022), 0.028, shade_col)
    # Closed triangular side cheeks
    f.poly([(x0, z0, lh_top), (x0, z0, lh_top - drop), (x1, z0, lh_top - drop)], color)
    f.poly([(x0, z1, lh_top), (x1, z1, lh_top - drop), (x0, z1, lh_top - drop)], color)
    # Front layered valance with crisp white pinstripe & hem shadow
    f.box_base(x1, lz, lh_top - drop - 0.21, 0.065, d + 0.02, 0.22, color)
    f.box_base(x1 + ns * 0.008, lz, lh_top - drop - 0.19, 0.075, d + 0.04, 0.034, trim_col)
    # Side valance returns
    for zs in (z0, z1):
        f.box_base(0.5 * (x0 + x1), zs, lh_top - drop - 0.20, proj, 0.045, 0.20, color)
        f.box_base(0.5 * (x0 + x1), zs, lh_top - drop - 0.185, proj + 0.02, 0.055, 0.030, trim_col)
    # Exposed underside iron horizontal arms & diagonal wall struts
    for zs in (z0 + 0.08, z1 - 0.08):
        f.beam((x0, zs, lh_top - drop - 0.04), (x1 - ns * 0.04, zs, lh_top - drop - 0.04), 0.030, '#2c3034')
        f.beam((x0 + ns * 0.02, zs, lh_top - drop - 0.48), (x0 + ns * proj * 0.72, zs, lh_top - drop - 0.05), 0.026, '#2c3034')


def _hanging_basket(
    f, lx, lz, lh_top, drop=0.44, r=0.22,
    pot_col='#6d4d32', greens=('#396832', '#4c7e3e', '#2d5428'),
    flowers=('#de4848', '#f0c642', '#e888a4'), seed=71,
):
    """Hanging woven flower basket suspended from a porch header or bracket."""
    lh_rim = lh_top - drop
    # Iron hanger chains (2 V-chains + top ring)
    f.beam((lx, lz, lh_top), (lx - r * 0.78, lz, lh_rim), 0.018, '#2d3135')
    f.beam((lx, lz, lh_top), (lx + r * 0.78, lz, lh_rim), 0.018, '#2d3135')
    # Tapered woven basket pot + rim collar
    f.cone(lx, lz, lh_rim - 0.20, r * 0.56, r * 0.96, 0.20, pot_col, sides=8)
    f.cone(lx, lz, lh_rim - 0.03, r * 1.02, r * 1.02, 0.035, '#523822', sides=8)
    for k in range(6):
        a = k * math.tau/6 + seed
        x,z,y=f.pt(lx+r*.65*math.cos(a), lz+r*.65*math.sin(a),lh_rim-.13)
        plant('shrub',x,z,y,.28)
        plant('bloom',x,z,y+.17,.20)


def _bistro_table(f, lx, lz, lh_base, top_col='#b8bec4', frame_col='#42484e', chairs=2, umbrella_col=None):
    """Detailed outdoor cafe bistro table with splayed-leg slatted chairs & ribbed umbrella."""
    # Crossed feet + slender pedestal + beveled tabletop
    f.box_base(lx, lz, lh_base, 0.52, 0.06, 0.045, frame_col)
    f.box_base(lx, lz, lh_base, 0.06, 0.52, 0.045, frame_col)
    f.cone(lx, lz, lh_base + 0.04, 0.042, 0.032, 0.68, frame_col, sides=7)
    f.cone(lx, lz, lh_base + 0.72, 0.44, 0.43, 0.042, top_col, sides=10)
    f.cone(lx, lz, lh_base + 0.70, 0.41, 0.41, 0.022, frame_col, sides=10)
    for i in range(chairs):
        ang = (2.0 * math.pi * i / chairs) + 0.35
        ca, sa = math.cos(ang), math.sin(ang)
        cx = lx + ca * 0.60
        cz = lz + sa * 0.60
        # Seat + 4 slender legs + twin slatted backrest rails
        f.box_base(cx, cz, lh_base + 0.43, 0.36, 0.36, 0.036, top_col, da=ang)
        for sx in (-0.14, 0.14):
            for sz in (-0.14, 0.14):
                rx = sx * ca - sz * sa
                rz = sx * sa + sz * ca
                f.beam((cx + rx * 1.1, cz + rz * 1.1, lh_base), (cx + rx, cz + rz, lh_base + 0.43), 0.028, frame_col)
        # Backrest uprights & two curved-look slats
        for sz in (-0.14, 0.14):
            rx = 0.16 * ca - sz * sa
            rz = 0.16 * sa + sz * ca
            f.beam((cx + rx, cz + rz, lh_base + 0.44), (cx + rx * 1.12, cz + rz * 1.12, lh_base + 0.84), 0.028, frame_col)
        for bh in (0.60, 0.74):
            bx = cx + ca * 0.175
            bz = cz + sa * 0.175
            f.box_base(bx, bz, lh_base + bh, 0.032, 0.33, 0.085, top_col, da=ang)
    if umbrella_col:
        f.cone(lx, lz, lh_base + 0.74, 0.026, 0.024, 1.68, '#6a4c32', sides=6)
        f.cone(lx, lz, lh_base + 2.08, 1.12, 0.08, 0.38, umbrella_col, sides=8)
        f.cone(lx, lz, lh_base + 2.45, 0.055, 0.015, 0.10, '#c8a658', sides=6)


def _planter(
    f, lx, lz, lh_base, w, d, h,
    wood_col='#866444', dark_col='#6a4c30',
    greens=('#3e6e36', '#528444', '#2e582b'), flowers=(), seed=83,
):
    """Crafted plank-built cedar planter box with corner cleats, soil, organic foliage & blooms."""
    with surface('wood'):
        # 3 horizontal plank courses with subtle shadow seams
        n_planks = 3
        ph = h / n_planks
        for p in range(n_planks):
            col = wood_col if p % 2 == 0 else dark_col
            f.box_base(lx, lz, lh_base + p * ph + 0.006, w, d, ph - 0.012, col)
        # Corner vertical timber cleats + profiled rim cap
        for sx in (-1, 1):
            for sz in (-1, 1):
                f.box_base(lx + sx * (w * 0.5 - 0.03), lz + sz * (d * 0.5 - 0.03), lh_base, 0.08, 0.08, h + 0.01, dark_col)
        f.box_base(lx, lz, lh_base + h - 0.04, w + 0.07, d + 0.07, 0.055, dark_col)
    # Dark soil bed
    f.box_base(lx, lz, lh_base + h - 0.03, w - 0.09, d - 0.09, 0.045, '#382a1e')
    n = max(3, int(max(w,d)*5))
    for i in range(n):
        t = (i + .5)/n - .5
        x,z,y = f.pt(lx+t*(w-.2), lz+t*(d-.2) if d>w else lz+.08*(-1)**i, lh_base+h-.05)
        plant('shrub',x,z,y,.32+.17*_h(seed,i,1))
        if flowers:
            plant('bloom',x,z,y+.13,.26+.13*_h(seed,i,2))


def _shrub(f, lx, lz, lh_base, radius, height, colors, trunk_col=None, tiered=False):
    """Painterly multi-lobe coastal bush or sculpted ornamental small tree."""
    if trunk_col:
        f.cone(lx, lz, lh_base, radius * 0.11, radius * 0.065, height * 0.46, trunk_col, sides=6)
        if tiered:
            # Gnarled spreading limbs (e.g. Japanese maple)
            for ang in (0.3, 2.3, 4.4):
                f.beam((lx, lz, lh_base + height * 0.28),
                       (lx + math.cos(ang) * radius * 0.48, lz + math.sin(ang) * radius * 0.48, lh_base + height * 0.56),
                       0.055, trunk_col)
        base_f = lh_base + height * 0.34
        fh = height * 0.66
    else:
        base_f = lh_base
        fh = height
    for i in range(12):
        a=i*2.4
        reach=radius*.72*math.sqrt(i/12)
        x,z,y=f.pt(lx+math.cos(a)*reach,lz+math.sin(a)*reach,base_f)
        plant('crimson' if tiered else 'shrub',x,z,y,fh*(1.1-.036*i))


def _a_frame(f, lx, lz, lh_base, w, h, frame_col, board_col, lines, text_col, da=0.0):
    """Authentic hinged sidewalk A-frame sandwich chalkboard with splayed legs & top hinge."""
    ca = math.cos(da)
    sa = math.sin(da)
    spread = 0.26  # bottom half-spread

    def local_pt(u, v, z_h):
        return (lx + u * ca - v * sa, lz + u * sa + v * ca, lh_base + z_h)

    # Splayed wooden A-frame legs (front + rear pairs meeting at top ridge)
    with surface('wood'):
        for sx in (-w * 0.48, w * 0.48):
            f.beam(local_pt(sx, spread, 0.0), local_pt(sx, 0.025, h), 0.052, frame_col)
            f.beam(local_pt(sx, -spread, 0.0), local_pt(sx, -0.025, h), 0.052, frame_col)
            # Side spreader latch bar
            f.beam(local_pt(sx, spread * 0.58, h * 0.34), local_pt(sx, -spread * 0.58, h * 0.34), 0.022, '#4a4e52')
        # Top wooden hinge cap bar
        f.beam(local_pt(-w * 0.50, 0.0, h), local_pt(w * 0.50, 0.0, h), 0.068, frame_col)

    # Two leaning recessed chalkboard panels (tilted quad faces + trim rails)
    h_bot = 0.14
    h_top = h - 0.06
    v_bot = spread * (1.0 - h_bot / h)
    v_top = 0.025 + spread * (1.0 - h_top / h)
    for side in (1, -1):
        # Frame backing polygon
        vb = side * (v_bot - 0.01)
        vt = side * (v_top - 0.01)
        p00 = local_pt(-w * 0.46, vb, h_bot)
        p10 = local_pt(w * 0.46, vb, h_bot)
        p11 = local_pt(w * 0.46, vt, h_top)
        p01 = local_pt(-w * 0.46, vt, h_top)
        if side > 0:
            f.poly([p00, p10, p11, p01], frame_col)
        else:
            f.poly([p10, p00, p01, p11], frame_col)
        # Chalkboard slate surface proud of frame by 1.5 cm
        sb = side * (v_bot + 0.012)
        st = side * (v_top + 0.012)
        q00 = local_pt(-w * 0.41, sb, h_bot + 0.05)
        q10 = local_pt(w * 0.41, sb, h_bot + 0.05)
        q11 = local_pt(w * 0.41, st, h_top - 0.05)
        q01 = local_pt(-w * 0.41, st, h_top - 0.05)
        if side > 0:
            f.poly([q00, q10, q11, q01], board_col)
        else:
            f.poly([q10, q00, q01, q11], board_col)
        # Lettering positioned along the sloped face
        s_da = da if side > 0 else da + math.pi
        for idx, txt in enumerate(lines):
            lh = h_top - 0.17 - idx * (0.19 if len(lines) <= 3 else 0.15)
            frac = (lh - h_bot) / max(h_top - h_bot, 0.01)
            v_off = side * (v_bot + (v_top - v_bot) * frac + 0.032)
            sx = -v_off * sa
            sz = v_off * ca
            f.sign(txt, lx + sx, lz + sz, lh_base + lh, w * 0.74, 0.125, text_col, da=s_da)


def _railing(f, p0, p1, h_rail, post_step, col, cap_col=None, baluster_step=0.22):
    """Crafted timber deck/porch railing with capped posts, shoe rail, and vertical balusters."""
    x0, z0, h0 = p0
    x1, z1, h1 = p1
    dist = math.hypot(x1 - x0, z1 - z0)
    n_posts = max(1, int(round(dist / post_step)))
    with surface('wood'):
        for i in range(n_posts + 1):
            t = i / n_posts
            px = x0 + (x1 - x0) * t
            pz = z0 + (z1 - z0) * t
            ph = h0 + (h1 - h0) * t
            f.beam((px, pz, ph), (px, pz, ph + h_rail), 0.105, col)
            f.box_base(px, pz, ph + h_rail - 0.02, 0.145, 0.145, 0.055, cap_col or col)
        # Profiled top cap rail + bottom shoe rail
        f.beam((x0, z0, h0 + h_rail - 0.02), (x1, z1, h1 + h_rail - 0.02), 0.115, cap_col or col)
        f.beam((x0, z0, h0 + 0.12), (x1, z1, h1 + 0.12), 0.068, col)
        # Rhythmic vertical balusters
        n_bal = max(2, int(round(dist / baluster_step)))
        for i in range(1, n_bal):
            t = i / n_bal
            bx = x0 + (x1 - x0) * t
            bz = z0 + (z1 - z0) * t
            bh = h0 + (h1 - h0) * t
            f.beam((bx, bz, bh + 0.12), (bx, bz, bh + h_rail - 0.04), 0.036, col)


def _ceramic_vessel(f, lx, lz, lh_base, kind, color, accent_col='#382e26'):
    """Hand-thrown multi-tier ceramic vessel for The Pottery porch & shelves."""
    if kind == 'pitcher':
        f.cone(lx, lz, lh_base, 0.085, 0.125, 0.12, color, sides=8)
        f.cone(lx, lz, lh_base + 0.12, 0.125, 0.072, 0.12, color, sides=8)
        f.cone(lx, lz, lh_base + 0.24, 0.072, 0.088, 0.055, accent_col, sides=8)
        f.beam((lx + 0.10, lz, lh_base + 0.10), (lx + 0.13, lz, lh_base + 0.22), 0.024, color)
    elif kind == 'bowl':
        f.cone(lx, lz, lh_base, 0.085, 0.175, 0.13, color, sides=9)
        f.cone(lx, lz, lh_base + 0.125, 0.178, 0.172, 0.025, accent_col, sides=9)
    elif kind == 'vase':
        f.cone(lx, lz, lh_base, 0.075, 0.115, 0.15, color, sides=8)
        f.cone(lx, lz, lh_base + 0.15, 0.115, 0.052, 0.13, color, sides=8)
        f.cone(lx, lz, lh_base + 0.28, 0.052, 0.072, 0.07, color, sides=8)
    else:  # crock
        f.cone(lx, lz, lh_base, 0.13, 0.145, 0.19, color, sides=8)
        f.cone(lx, lz, lh_base + 0.19, 0.152, 0.148, 0.035, accent_col, sides=8)


def _porch_post(f, lx, lz, lh_base, h, col, brace_l=False, brace_r=False, brace_b=False, brace_dz=-0.52, shoe_col='#7e7e7a'):
    """Chamfered porch post with plinth shoe, neck collar, capital, and 45-degree timber braces."""
    f.box_base(lx, lz, lh_base, 0.23, 0.23, 0.075, shoe_col)
    with surface('wood'):
        f.box_base(lx, lz, lh_base + 0.07, 0.175, 0.175, h - 0.07, col)
        f.box_base(lx, lz, lh_base + h - 0.14, 0.215, 0.215, 0.055, col)
        f.box_base(lx, lz, lh_base + h - 0.07, 0.235, 0.235, 0.075, col)
        if brace_l:
            f.beam((lx, lz, lh_base + h - 0.56), (lx - 0.56, lz, lh_base + h - 0.04), 0.095, col)
        if brace_r:
            f.beam((lx, lz, lh_base + h - 0.56), (lx + 0.56, lz, lh_base + h - 0.04), 0.095, col)
        if brace_b:
            f.beam((lx, lz, lh_base + h - 0.52), (lx, lz + brace_dz, lh_base + h - 0.04), 0.095, col)


# ---------------------------------------------------------------------------
# 1. ROCK SALT RESTAURANT & CAFE + FULFORD HARBOUR POST OFFICE (x~60, z~115)
# ---------------------------------------------------------------------------

def _build_rock_salt():
    # Palette observed in reference photograph, road photograph, junction photograph, reference photograph:
    # deep barn crimson board-and-batten, slate-blue-grey casings & water table,
    # cream-white fascia on east gable, natural varnished cedar doors & porch timbers,
    # weathered charcoal-brown dimensional shingles.
    RED = '#8d2d30'
    RED_BOARDS = ('#8f2e31', '#872a2d', '#963336', '#832a2c')
    RED_BATTENS = ('#742427', '#7b272a', '#6c2124')
    RED_RAIL = '#8c2228'
    SLATE_TRIM = '#59656f'
    SLATE_LIT = '#6b7781'
    CREAM_TRIM = '#e5dfd3'
    CEDAR = '#945e32'
    CEDAR_DARK = '#684020'
    CEDAR_TNG = ('#9a6436', '#8d582e', '#a36d3e', '#84522a')
    DECK_WOOD = '#867867'
    SHINGLE = '#413e3a'
    SHINGLE_COURSES = ('#363430', '#4c4943', '#3b3935', '#525042')
    SHINGLE_EAST = '#4a4742'
    CURB = '#94989a'
    GLASS = '#223544'
    SUNROOM_GLASS = '#5e8498'

    # Main wing aligned to Fulford-Ganges Rd frontage (-0.332 rad = -19.0 deg)
    # Local +x = ENE, Local +z = SSE (toward water), Local -z = NNW (toward street)
    f = Frame(59.8, 115.0, GROUND_H, -0.332)

    # --- A. MAIN NORTH-SOUTH DINING HALL WING ---
    # Footprint lx in [-4.5, +4.5] (9.0m), lz in [-6.8, +6.6] (13.4m)
    wall_t = 0.22
    # Concrete harbourfront foundation stem wall + front sidewalk curb & slate water-table cap (reference photograph)
    f.box_base(0.0, 0.1, -1.2, 8.92, 13.24, 1.2, '#626566')
    f.box_base(0.0, -6.92, -0.05, 9.26, 0.36, 0.24, CURB)
    with surface('wood'):
        f.box_base(0.0, -6.88, 0.16, 9.18, 0.24, 0.11, SLATE_TRIM)
        f.box_base(0.0, -6.91, 0.25, 9.22, 0.26, 0.035, SLATE_LIT)

    # Retracted solid interior core (inset 0.24m behind front & rear windowed walls so zero poke-through)
    f.box_base(0.0, -0.1, 0.0, 8.96, 12.92, 3.25, RED)
    # Front NNW wall shell (lz=-6.80, ns=-1) with genuine recessed openings
    front_openings = [
        (-0.52, 0.52, 0.22, 2.46),   # natural cedar front entrance door
        (-3.45, -1.25, 0.90, 2.58),  # left picture window
        (1.25, 3.45, 0.90, 2.58),    # right picture window
    ]
    _wall_with_openings_z(f, -4.5, 4.5, -6.80, 0.0, 3.25, wall_t, RED, front_openings, ns=-1)
    _board_batten_z(f, -4.40, 4.40, -6.80, 0.27, 3.16, 0.28, RED_BOARDS, RED_BATTENS, front_openings, ns=-1, seed=101)
    # Horizontal belt / drip trim board separating ground floor from front gable (reference photograph)
    with surface('wood'):
        f.box_base(0.0, -6.86, 3.16, 9.12, 0.13, 0.10, RED)
        f.box_base(0.0, -6.88, 3.24, 9.16, 0.15, 0.045, SLATE_TRIM)

    # Rear SSE harbourfront wall shell (lz=+6.60, ns=+1) with genuine recessed dining windows
    rear_openings = [
        (-3.48, -0.72, 0.92, 2.68),
        (0.52, 3.28, 0.92, 2.68),
    ]
    _wall_with_openings_z(f, -4.5, 4.5, 6.60, 0.0, 3.25, wall_t, RED, rear_openings, ns=1)
    _board_batten_z(f, -4.40, 4.40, 6.60, 0.05, 3.22, 0.34, RED_BOARDS, RED_BATTENS, rear_openings, ns=1, seed=103)

    # Exposed west side wall above sunroom & corner trim boards
    _board_batten_x(f, -4.50, -6.70, -3.75, 0.22, 3.24, 0.30, RED_BOARDS, RED_BATTENS, (), ns=-1, seed=105)
    with surface('wood'):
        for cx in (-4.48, 4.48):
            for cz in (-6.78, 6.58):
                f.box_base(cx, cz, 0.0, 0.16, 0.16, 3.28, SLATE_TRIM)

    # Main gable roof (ridge along z, eave 3.25m, ridge 6.55m) with dimensional shingle courses & rafters
    _gable_roof(
        f, -4.5, 4.5, -6.8, 6.6, 3.25, 6.55,
        wall_col=RED, roof_col=SHINGLE, trim_col=SLATE_TRIM,
        eave_over=0.52, rake_over=0.54,
        ridge_along='z', shingle_cols=SHINGLE_COURSES, shingle_step=0.46,
        cap_col='#33312e', flashing_col='#2c3236', gutter_col='#3c4a54',
        rafter_col=CEDAR_DARK, rafter_step=0.78, barge_inner_col=SLATE_LIT,
    )
    # Front gable vertical battens flanking clerestory windows
    gable_cuts = [(-2.22, -1.32, 3.35, 4.30), (-0.95, 0.95, 3.35, 5.65), (1.32, 2.22, 3.35, 4.30)]
    _board_batten_gable_z(f, -4.40, 4.40, -6.80, 3.28, 6.52, 0.30, RED_BATTENS, gable_cuts, ns=-1, seed=107)
    # Corner rainwater downspouts
    _downspout(f, -4.98, -6.85, 0.0, 2.95, '#3c4a54', kick_dx=-0.18)
    _downspout(f, -4.98, 6.65, 0.0, 2.95, '#3c4a54', kick_dx=-0.18)

    # Front NNW street-facing openings (lz = -6.80, ns = -1)
    # Center warm natural cedar entrance door (reference photograph)
    _recessed_door_z(f, 0.0, -6.80, 0.22, 1.04, 2.24, CEDAR, '#824e24', glass_upper=True, ns=-1, recess=0.19)
    # Left & right large slate-grey framed storefront picture/slider windows (reference photograph)
    _recessed_window_z(
        f, -2.35, -6.80, 0.90, 2.20, 1.68, SLATE_TRIM, GLASS,
        sill_col=SLATE_LIT, panes_x=2, panes_y=2, ns=-1, recess=0.20,
        interior='dining', header_hood=True, slider_sash=True, sash_col='#9ea6aa',
    )
    _recessed_window_z(
        f, 2.35, -6.80, 0.90, 2.20, 1.68, SLATE_TRIM, GLASS,
        sill_col=SLATE_LIT, panes_x=2, panes_y=2, ns=-1, recess=0.20,
        interior='dining', header_hood=True, slider_sash=True, sash_col='#9ea6aa',
    )

    # Upper front gable clerestory cathedral composition (reference photograph): recessed dark back + surface('glass')
    # A round-headed window behind the welded sign grid.
    arch = [(1.16*math.cos(a), 4.34+1.12*math.sin(a)) for a in (math.pi*i/16 for i in range(17))]
    outline = [(1.16, 3.42), *arch, (-1.16, 3.42)]
    f.poly([(x, -6.805, y) for x, y in outline], '#1a242c')
    with surface('glass'):
        f.poly([(x, -6.85, y) for x, y in outline], GLASS)
    with surface('wood'):
        for (x0, y0), (x1, y1) in zip(outline, outline[1:]+outline[:1]):
            f.beam((x0*1.03, -6.88, y0), (x1*1.03, -6.88, y1), 0.13, SLATE_TRIM)
        f.box(0, -6.9, 5.52, .2, .13, .22, SLATE_LIT)
    # Black mesh, open enough to see the glass behind it.
    for i in range(20): f.box(-1.42+i*.1495, -7.02, 4.18, .011, .011, 1.24, '#16191a')
    for i in range(9): f.box(0, -7.03, 3.58+i*.15, 2.86, .011, .011, '#16191a')
    for x in (-1.3, 1.3):
        for y in (3.7, 4.65): f.beam((x, -7.02, y), (x, -6.82, y), .03, '#16191a')
    # Flanking upper gable sidelight windows (set slightly proud in deep frame over gable wall)
    for sx in (-1.78, 1.78):
        f.quad_z(sx - 0.36, sx + 0.36, -6.81, 3.46, 4.22, '#1a242c', ns=-1)
        with surface('glass'):
            f.quad_z(sx - 0.34, sx + 0.34, -6.865, 3.48, 4.20, GLASS, ns=-1)
        with surface('wood'):
            f.box_base(sx, -6.885, 4.18, 0.84, 0.08, 0.09, SLATE_TRIM)
            f.box_base(sx, -6.895, 3.39, 0.90, 0.12, 0.08, SLATE_LIT)
            f.box_base(sx - 0.38, -6.885, 3.44, 0.08, 0.08, 0.80, SLATE_TRIM)
            f.box_base(sx + 0.38, -6.885, 3.44, 0.08, 0.08, 0.80, SLATE_TRIM)

    # A found-metal bird keeps watch from the peak. The lettering is in the fittings.
    f.box(0, -6.86, 5.86, .16, .1, .3, '#8f8b80')
    f.cone(0, -6.98, 5.98, .075, .075, .13, '#b3ada0', 10)
    for i in range(5): f.beam((0, -6.94, 6.1), (-.16+.08*i, -6.96, 6.3-.02*abs(i-2)), .02, '#a59f92')
    f.box(-.17, -7.0, 6.0, .13, .16, .1, '#c9a24b')
    # Delicate warm cafe string lights clipped cleanly along front gable rakes (reference photograph)
    for side in (-1, 1):
        f.beam((side * 4.92, -7.28, 2.90), (0.0, -7.28, 6.50), 0.014, '#242628')
        for i in range(1, 7):
            t = i / 7.0
            bx = side * (4.86 * (1.0 - t))
            bh = 2.90 + (6.48 - 2.90) * t - 0.04
            f.cone(bx, -7.29, bh, 0.030, 0.018, 0.045, '#f6de90', sides=6)

    # The lower west wing. Its wall is set back under a shallow continuation of the roof.
    f.box_base(-7.15, -4.95, -1.2, 5.3, 2.3, 1.72, '#8b8a80')
    f.box_base(-7.15, -4.95, .5, 5.2, 2.2, 2.5, RED)
    _board_batten_z(f, -9.72, -4.6, -6.05, .56, 2.98, .3, RED_BOARDS, RED_BATTENS, (), ns=-1, seed=151)
    _board_batten_x(f, -9.75, -6.0, -3.9, .56, 2.9, .3, RED_BOARDS, RED_BATTENS, (), ns=-1, seed=152)
    with surface('wood'):
        f.box(-7.2, -6.12, .53, 5.3, .16, .07, SLATE_TRIM)
        f.box(-9.72, -6.04, 1.75, .14, .14, 2.45, SLATE_TRIM)
        f.beam((-4.5, -7.22, 3.12), (-10.2, -7.22, 2.86), .2, SLATE_TRIM)
        f.beam((-10.2, -7.22, 2.86), (-10.2, -3.7, 3.16), .17, SLATE_TRIM)
        f.poly([(-4.5, -7.2, 3.03), (-10.15, -7.2, 2.77), (-10.15, -6.0, 2.9), (-4.5, -6.0, 3.16)], '#c9b9a3')
        for x in (-6.6, -8.6): f.box(x, -6.12, .86, .34, .08, .34, RED_BATTENS[0])
    with surface('roof'):
        f.poly([(-4.4, -7.28, 3.22), (-4.4, -3.6, 3.62), (-10.25, -3.6, 3.36), (-10.25, -7.28, 2.96)], SHINGLE)
        for i in range(1, 9):
            z, y = -7.28+i*.41, .0447*i
            f.beam((-4.4, z, 3.235+y), (-10.25, z, 2.975+y), .035, _pick(SHINGLE_COURSES, 153, i))
    # Raised walk in front of the cafe, with a worn yellow kerb.
    f.box_base(-2.9, -8.05, -.1, 14.4, 2.3, .2, '#5d6062')
    for i in range(18):
        f.box_base(-9.7+i*.8, -9.24, -.1, .79, .15, .215, _pick(('#d1a324', '#c2952a', '#dbb03a', '#a98a3c'), 155, i))
    # Rear SSE harbourfront gable facade (lz = +6.60, ns = +1)
    _recessed_window_z(
        f, -2.10, 6.60, 0.92, 2.76, 1.76, CREAM_TRIM, GLASS,
        panes_x=3, panes_y=1, ns=1, recess=0.20, interior='dining',
    )
    _recessed_window_z(
        f, 1.90, 6.60, 0.92, 2.76, 1.76, CREAM_TRIM, GLASS,
        panes_x=3, panes_y=1, ns=1, recess=0.20, interior='dining',
    )
    # Harbourfront triangular upper gable window
    f.poly([(-2.60, 6.61, 3.45), (2.60, 6.61, 3.45), (0.0, 6.61, 5.45)], '#1a242c')
    with surface('glass'):
        f.poly([(-2.55, 6.66, 3.48), (2.55, 6.66, 3.48), (0.0, 6.66, 5.42)], GLASS)
    with surface('wood'):
        f.beam((-2.66, 6.69, 3.45), (2.66, 6.69, 3.45), 0.11, CREAM_TRIM)
        f.beam((-2.66, 6.69, 3.45), (0.0, 6.69, 5.48), 0.11, CREAM_TRIM)
        f.beam((2.66, 6.69, 3.45), (0.0, 6.69, 5.48), 0.11, CREAM_TRIM)
        f.beam((0.0, 6.68, 3.45), (0.0, 6.68, 5.45), 0.07, CREAM_TRIM)

    # Rooftop insulated metal chimney / exhaust stack with flashing collar & rain cap
    f.box_base(-1.4, 2.4, 5.25, 0.44, 0.44, 0.25, '#34373a')
    f.cone(-1.4, 2.4, 5.45, 0.15, 0.15, 1.62, '#3d4044', sides=8)
    f.cone(-1.4, 2.4, 7.06, 0.27, 0.06, 0.16, '#2a2d30', sides=8)

    # --- B. WEST GLAZED SUNROOM / CONSERVATORY & HARBOURFRONT PATIO DECK ---
    f.box_base(-6.05, 0.3, -1.0, 3.1, 8.2, 1.0, '#5a5c5c')
    f.box_base(-6.05, 0.3, 0.0, 3.1, 8.2, 1.04, RED)
    _board_batten_x(f, -7.60, -3.72, 4.32, 0.05, 1.02, 0.34, RED_BOARDS, RED_BATTENS, (), ns=-1, seed=111)
    # Dark interior conservatory dining room floor & shadow backdrop (recessed inside glass)
    f.box_base(-5.80, 0.3, 1.02, 2.55, 7.7, 0.06, '#584432')
    f.quad_x(-4.62, -3.55, 4.15, 1.06, 2.95, '#3a221c', ns=-1)
    for tz in (-2.2, 0.3, 2.7):
        f.box_base(-6.1, tz, 1.08, 0.72, 0.72, 0.56, '#6e4a2c')
    # Outer conservatory glazing (surface('glass') single-sided outward panes)
    with surface('glass'):
        f.quad_x(-7.58, -3.76, 4.36, 1.06, 2.30, SUNROOM_GLASS, ns=-1)
        f.quad_z(-7.58, -4.52, -3.78, 1.06, 2.30, SUNROOM_GLASS, ns=-1)
        f.quad_z(-7.58, -4.52, 4.38, 1.06, 2.30, SUNROOM_GLASS, ns=1)
        # Sloped conservatory glass roof (normal upward & -x)
        f.poly([
            (-7.65, 4.40, 2.30), (-4.50, 4.40, 3.10),
            (-4.50, -3.80, 3.10), (-7.65, -3.80, 2.30),
        ], SUNROOM_GLASS)
    # Structural white conservatory rafters, purlins, mullions & eave gutter
    with surface('wood'):
        for i in range(9):
            mz = -3.8 + 8.2 * i / 8.0
            f.beam((-4.50, mz, 3.13), (-7.66, mz, 2.33), 0.075, CREAM_TRIM)
            f.beam((-7.60, mz, 1.04), (-7.60, mz, 2.32), 0.070, CREAM_TRIM)
        f.beam((-6.05, -3.80, 2.73), (-6.05, 4.40, 2.73), 0.065, CREAM_TRIM)
        f.beam((-7.66, -3.80, 2.32), (-7.66, 4.40, 2.32), 0.11, SLATE_TRIM)
        f.beam((-7.60, -3.80, 1.05), (-7.60, 4.40, 1.05), 0.095, CREAM_TRIM)
        f.beam((-7.60, -3.80, 1.72), (-7.60, 4.40, 1.72), 0.055, CREAM_TRIM)

    # Harbourfront wooden patio deck with planked surface, pilings, vertical-baluster red railings
    with surface('wood'):
        f.box_base(-8.7, 0.6, -0.06, 2.4, 10.6, 0.16, DECK_WOOD)
        f.box_base(-6.0, 5.4, -0.06, 3.4, 2.2, 0.16, DECK_WOOD)
        # Deck plank relief accents
        for i in range(16):
            pz = -4.5 + i * 0.68
            f.box_base(-8.7, pz, 0.08, 2.36, 0.025, 0.016, '#6e6254')
    for px in (-9.7, -7.8):
        for pz in (-4.4, -1.6, 1.2, 4.0, 5.7):
            f.cone(px, pz, -1.3, 0.11, 0.10, 1.26, CEDAR_DARK, sides=6)
    _railing(f, (-9.85, -3.8, 0.06), (-9.85, 5.85, 0.06), 1.02, 1.75, RED_RAIL, CEDAR, baluster_step=0.28)
    _railing(f, (-9.85, 5.85, 0.06), (-4.5, 6.45, 0.06), 1.02, 1.80, RED_RAIL, CEDAR, baluster_step=0.28)
    _bistro_table(f, -8.75, -2.5, 0.08, top_col='#cdc4ae', frame_col='#384046', chairs=2, umbrella_col='#2e5c78')
    _bistro_table(f, -8.75, 0.6, 0.08, top_col='#cdc4ae', frame_col='#384046', chairs=2, umbrella_col='#96362c')
    _bistro_table(f, -8.75, 3.6, 0.08, top_col='#cdc4ae', frame_col='#384046', chairs=2, umbrella_col='#2e5c78')
    _planter(f, -9.3, -3.2, 0.08, 0.95, 0.44, 0.42, CEDAR, CEDAR_DARK, flowers=('#e05c38', '#efc438'), seed=113)
    _planter(f, -6.2, 5.8, 0.08, 1.45, 0.46, 0.44, CEDAR, CEDAR_DARK, flowers=('#d94638', '#f0c840'), seed=115)

    # --- C. CENTER-EAST WING (CORNER ENTRY PORCH, CAFE & MORNINGSIDE FACADE) ---
    # Footprint lx in [+3.5, +12.5] (9.0m), lz in [-4.3, +4.2] (8.5m)
    f.box_base(8.0, -0.05, -0.4, 9.0, 8.5, 0.4, '#606364')
    # Concrete base plinth along north & east walls
    f.box_base(8.5, -4.34, 0.0, 8.2, 0.16, 0.16, CURB)
    f.box_base(12.54, -0.05, 0.0, 0.16, 8.6, 0.16, CURB)
    # Retracted solid core (inset 0.24m behind north lz=-4.30 and east lx=12.50 windowed walls)
    f.box_base(7.88, 0.07, 0.0, 8.76, 8.26, 3.12, RED)

    east_north_openings = [
        (5.40, 6.60, 0.08, 2.32),   # corner porch recessed cafe entrance door
        (8.90, 10.70, 0.94, 2.36),  # cafe street picture window
    ]
    _wall_with_openings_z(f, 4.45, 12.50, -4.30, 0.0, 3.12, wall_t, RED, east_north_openings, ns=-1)
    _board_batten_z(f, 4.55, 12.40, -4.30, 0.15, 3.10, 0.30, RED_BOARDS, RED_BATTENS, east_north_openings, ns=-1, seed=121)

    morningside_openings = [
        (2.07, 3.13, 0.06, 2.22),  # side door
        (0.10, 1.68, 0.94, 2.22),    # Morningside side window
    ]
    _wall_with_openings_x(f, 12.50, -4.30, 4.20, 0.0, 3.12, wall_t, RED, morningside_openings, ns=1)
    _board_batten_x(f, 12.50, -4.20, 4.10, 0.15, 3.06, 0.30, RED_BOARDS, RED_BATTENS, morningside_openings, ns=1, seed=123)
    with surface('wood'):
        f.box_base(12.48, -4.28, 0.0, 0.16, 0.16, 3.14, CREAM_TRIM)
        f.box_base(12.48, 4.18, 0.0, 0.16, 0.16, 3.14, CREAM_TRIM)
        # Belt trim across Morningside east gable base
        f.box_base(12.56, -0.05, 3.06, 0.12, 8.66, 0.10, CREAM_TRIM)

    # Gable roof running along lx (ridge at h=5.65m, eave 3.12m)
    _gable_roof(
        f, 3.4, 12.5, -4.3, 4.2, 3.12, 5.65,
        wall_col=RED, roof_col=SHINGLE_EAST, trim_col=CREAM_TRIM,
        eave_over=0.46, rake_over=0.44,
        ridge_along='x', shingle_cols=SHINGLE_COURSES, shingle_step=0.48,
        cap_col='#363432', flashing_col='#2c3236', gutter_col=CREAM_TRIM,
        gable_back=False, gable_front=True,
        eave_neg_gap=(4.15, 7.85),
        rafter_col=CEDAR_DARK, rafter_step=0.76,
    )
    _board_batten_gable_x(f, 12.50, -4.15, 4.05, 3.16, 5.62, 0.32, RED_BATTENS, [(-1.12, 1.12, 3.40, 4.60)], ns=1, seed=125)
    _downspout(f, 12.60, -4.74, 0.0, 2.86, CREAM_TRIM, kick_dz=-0.16)

    # Steep protruding corner entry timber gable porch (lx ~ +6.0, lz = -4.3 to -6.15, seen in reference photograph & junction photograph)
    _gable_roof(
        f, 4.45, 7.55, -6.15, -3.45, 2.75, 4.86,
        wall_col=CEDAR_DARK, roof_col=SHINGLE, trim_col=SLATE_TRIM,
        eave_over=0.34, rake_over=0.38,
        ridge_along='z', shingle_cols=SHINGLE_COURSES, shingle_step=0.42,
        cap_col='#33312e', flashing_col='#2b3034', gutter_col='#3e4a54',
        gable_front=False, gable_back=True,
        rafter_col=CEDAR_DARK, rafter_step=0.58,
    )
    # Horizontal natural cedar tongue-and-groove gable infill boards inside porch gable (reference photograph)
    _clapboard_gable_z(f, 4.55, 7.45, -6.15, 2.76, 4.80, 0.20, (CEDAR_DARK, '#5a3820', '#72492a'), ns=-1, seed=129)
    # Concrete porch entry pad + heavy rough-sawn natural cedar posts, tie beam, king post & braces
    f.box_base(6.0, -5.25, -0.02, 3.25, 2.05, 0.10, '#969896')
    for px in (4.56, 7.44):
        _porch_post(f, px, -6.02, 0.06, 2.72, CEDAR, brace_l=(px > 6.0), brace_r=(px < 6.0),
                    brace_b=True, brace_dz=0.55, shoe_col='#52565a')
    with surface('wood'):
        # Heavy exposed tie beam + king post + collar struts
        f.beam((4.52, -6.02, 2.74), (7.48, -6.02, 2.74), 0.19, CEDAR)
        f.beam((6.0, -6.48, 4.74), (6.0, -3.70, 4.74), 0.18, CEDAR)
        f.beam((6.0, -6.12, 2.80), (6.0, -6.12, 4.72), 0.14, CEDAR_DARK)
        # Exposed cedar side carrier beams back to building
        for px in (4.56, 7.44):
            f.beam((px, -6.02, 2.74), (px, -4.30, 2.74), 0.16, CEDAR)
    # Recessed cafe entrance door, hanging porch lantern, hanging flower basket & true A-frame menu
    _recessed_door_z(f, 6.0, -4.30, 0.08, 1.20, 2.24, CEDAR, '#6e4020', glass_upper=True, ns=-1, recess=0.19)
    f.beam((6.0, -5.18, 2.72), (6.0, -5.18, 2.48), 0.022, '#222628')
    f.cone(6.0, -5.18, 2.32, 0.085, 0.055, 0.17, '#f0d68a', sides=6)
    f.cone(6.0, -5.18, 2.48, 0.14, 0.035, 0.07, '#282c30', sides=6)
    _hanging_basket(f, 5.15, -5.92, 2.68, drop=0.40, r=0.20, flowers=('#de423c', '#f2c848', '#e882a2'), seed=131)
    _a_frame(f, 4.88, -6.58, 0.0, 0.62, 1.04, '#362820', '#242a2e',
             ['ROCK SALT', 'DAILY', 'SPECIALS'], '#efe8d4', da=math.pi + 0.18)

    # Northeast facade cafe window & detailed Canada Post mailboxes
    _recessed_window_z(
        f, 9.80, -4.30, 0.94, 1.80, 1.42, SLATE_TRIM, GLASS,
        sill_col=SLATE_LIT, panes_x=2, panes_y=1, ns=-1, recess=0.20,
        interior='cafe', header_hood=True, slider_sash=True,
    )
    # Red Canada Post street mailbox (beveled rain hood, drop chute, schedule plaque)
    f.box_base(8.15, -4.72, 0.0, 0.46, 0.44, 0.34, '#3e4246')
    f.box_base(8.15, -4.72, 0.34, 0.52, 0.50, 0.88, '#c62022')
    f.box_base(8.15, -4.72, 1.22, 0.58, 0.56, 0.09, '#98181a')
    f.box_base(8.15, -4.98, 0.98, 0.38, 0.04, 0.075, '#41151c')
    f.box_base(8.15, -5.01, 1.06, 0.42, 0.095, 0.045, '#983129')
    f.box_base(8.15, -4.98, 0.67, 0.22, 0.03, 0.20, '#e2e0d4')
    # Two community mailboxes on concrete feet, with red caps.
    for x in (9.05, 9.75):
        f.box_base(x, -4.78, 0, .74, .62, .2, '#96958d')
        f.box_base(x, -4.72, .2, .66, .5, 1.46, '#d9dbd8')
        f.box_base(x, -4.72, 1.66, .69, .54, .06, '#c4c7c4')
        f.box(x, -4.985, 1.59, .62, .02, .1, '#b62a2c')
        for i in range(2):
            for j in range(9):
                f.box(x-.15+i*.3, -4.985, .3+j*.135, .27, .022, .12, '#c9ccc9' if (i+j) % 7 else '#b9bcba')
                f.box(x-.06+i*.3, -5.0, .3+j*.135, .02, .012, .028, '#4e5355')
    # East Morningside-facing gable (lx = +12.50, ns = +1)
    # Arched semicircular white-trimmed gable attic fanlight with radial mullions
    f.poly([
        (12.505, 1.04, 3.50), (12.505, -1.04, 3.50),
        (12.505, -0.78, 4.18), (12.505, 0.0, 4.48), (12.505, 0.78, 4.18),
    ], '#1a242c')
    with surface('glass'):
        f.poly([
            (12.555, 1.01, 3.52), (12.555, -1.01, 3.52),
            (12.555, -0.76, 4.16), (12.555, 0.0, 4.45), (12.555, 0.76, 4.16),
        ], GLASS)
    with surface('wood'):
        f.beam((12.58, -1.10, 3.48), (12.58, 1.10, 3.48), 0.11, CREAM_TRIM)
        f.beam((12.58, -1.08, 3.48), (12.58, -0.80, 4.20), 0.10, CREAM_TRIM)
        f.beam((12.58, -0.80, 4.20), (12.58, 0.0, 4.52), 0.10, CREAM_TRIM)
        f.beam((12.58, 0.0, 4.52), (12.58, 0.80, 4.20), 0.10, CREAM_TRIM)
        f.beam((12.58, 0.80, 4.20), (12.58, 1.08, 3.48), 0.10, CREAM_TRIM)
        # Radial fanlight mullions
        f.beam((12.57, 0.0, 3.50), (12.57, 0.0, 4.48), 0.045, CREAM_TRIM)
        f.beam((12.57, 0.0, 3.50), (12.57, -0.76, 4.16), 0.040, CREAM_TRIM)
        f.beam((12.57, 0.0, 3.50), (12.57, 0.76, 4.16), 0.040, CREAM_TRIM)
    # Takeaway counter facing Morningside, striped valance and two menu panels.
    _recessed_door_x(f, 12.50, 2.60, 0.06, 1.06, 2.16, CREAM_TRIM, '#dad8cd', glass_upper=True, ns=1, recess=0.18)
    _recessed_window_x(f, 12.50, .89, .94, 1.58, 1.28, SLATE_TRIM, GLASS,
                       panes_z=2, panes_y=1, ns=1, recess=.19, interior='cafe')
    _awning_x(f, 12.52, .89, 2.72, 2.48, .63, .24, '#27454d', '#22343e', SLATE_TRIM, ns=1)
    f.box(12.74, .89, .9, .52, 1.9, .09, CEDAR)
    for z in (.19, 1.59):
        f.beam((12.56,z,.48), (12.94,z,.86), .07, CEDAR)
    for z, col, lines in [(-1.07, '#826035', ('Restaurant','Breakfast','Lunch & Dinner')),
                           (-2.15, '#993e2e', ('Espresso','Bakery','Take Out'))]:
        f.box(12.59,z,1.91,.09,1.08,1.12,col)
        for i,line in enumerate(lines):
            f.sign(line,12.65,z,2.24-i*.32,.91,.15,'#fff0ca',da=-math.pi/2)

    # Flush-curbed rooftop skylight with metal flashing & center mullion (north slope of east wing)
    # Slope plane: z=-2.75 -> h=4.09, z=-1.55 -> h=4.80
    f.poly([
        (8.10, -1.55, 4.82), (9.40, -1.55, 4.82),
        (9.40, -2.75, 4.11), (8.10, -2.75, 4.11),
    ], '#222a32')
    with surface('glass'):
        f.poly([
            (8.14, -1.58, 4.87), (9.36, -1.58, 4.87),
            (9.36, -2.72, 4.16), (8.14, -2.72, 4.16),
        ], '#8ca8ba')
    f.beam((8.06, -2.76, 4.16), (9.44, -2.76, 4.16), 0.095, '#3b4248')
    f.beam((8.06, -1.54, 4.88), (9.44, -1.54, 4.88), 0.095, '#3b4248')
    f.beam((8.06, -2.76, 4.16), (8.06, -1.54, 4.88), 0.095, '#3b4248')
    f.beam((9.44, -2.76, 4.16), (9.44, -1.54, 4.88), 0.095, '#3b4248')
    f.beam((8.75, -2.75, 4.17), (8.75, -1.55, 4.88), 0.045, '#586066')
    # Mushroom roof vents & louvered rooftop HVAC/exhaust hoods in roof valley
    for vx, vz, vh in ((10.6, -2.1, 4.46), (7.2, -1.4, 4.86)):
        f.cone(vx, vz, vh, 0.12, 0.12, 0.22, '#2d3033', sides=8)
        f.cone(vx, vz, vh + 0.21, 0.20, 0.05, 0.08, '#232629', sides=8)
    f.box_base(4.9, 1.4, 3.85, 0.86, 0.86, 0.58, '#d4d8dc')
    f.box_base(4.9, 1.4, 4.42, 0.92, 0.92, 0.08, '#aeb4ba')
    f.box_base(6.3, 1.6, 3.85, 0.72, 0.65, 0.48, '#ccd0d4')

    # --- D. FULFORD HARBOUR POST OFFICE ANNEX (SE NAVY-BLUE WING) ---
    # Connecting red breezeway from Rock Salt east wing to Post Office
    f.box_base(12.2, 5.2, 0.0, 3.8, 3.2, 2.75, RED)
    _board_batten_x(f, 14.10, 3.65, 6.75, 0.05, 2.72, 0.34, RED_BOARDS, RED_BATTENS, (), ns=1, seed=137)
    with surface('roof'):
        f.box_base(12.2, 5.2, 2.74, 4.14, 3.54, 0.22, SHINGLE_EAST)
    f.beam((14.27, 3.43, 2.86), (14.27, 6.97, 2.86), 0.09, CREAM_TRIM)

    # Navy-blue Post Office wing (centred at x=75.0, z=123.5, angle=+0.738 rad along Morningside Rd)
    po = Frame(75.0, 123.5, GROUND_H, 0.738)
    PO_NAVY = '#28364c'
    PO_BOARDS = ('#29374e', '#243146', '#2e3d56', '#222e42')
    PO_BATTENS = ('#1e293c', '#243044')
    PO_YELLOW = '#d3ab78'
    PO_YELLOW_LIT = '#dfbf92'
    PO_ROOF = '#4f4a42'
    po.box_base(0.0, 0.0, -0.4, 7.2, 6.0, 0.4, '#5a5c5c')
    po.box_base(0.0, 0.0, 0.0, 7.16, 5.52, 2.85, PO_NAVY)

    po_front_openings = [
        (-1.22, -0.18, 0.06, 2.22),  # Post Office entrance door
        (0.86, 2.14, 1.00, 2.10),    # front window
    ]
    _wall_with_openings_z(po, -3.6, 3.6, -3.0, 0.0, 2.85, 0.22, PO_NAVY, po_front_openings, ns=-1)
    _board_batten_z(po, -3.50, 3.50, -3.0, 0.14, 2.82, 0.32, PO_BOARDS, PO_BATTENS, po_front_openings, ns=-1, seed=141)
    po_rear_openings = [(-1.92, -0.48, 1.04, 2.20), (0.88, 2.32, 1.04, 2.20)]
    _wall_with_openings_z(po, -3.6, 3.6, 3.0, 0.0, 2.85, 0.22, PO_NAVY, po_rear_openings, ns=1)
    _board_batten_z(po, -3.50, 3.50, 3.0, 0.14, 2.82, 0.34, PO_BOARDS, PO_BATTENS, po_rear_openings, ns=1, seed=143)
    with surface('wood'):
        for cx in (-3.56, 3.56):
            for cz in (-2.96, 2.96):
                po.box_base(cx, cz, 0.0, 0.17, 0.17, 2.88, PO_YELLOW)
        po.box_base(0.0, -3.04, 0.0, 7.24, 0.10, 0.16, PO_YELLOW)

    # The street gable is boarded like the walls below it.
    _board_batten_gable_z(po, -3.5, 3.5, -3.0, 2.85, 5.0, .32, PO_BATTENS, (), ns=-1, seed=145)
    _gable_roof(
        po, -3.6, 3.6, -3.0, 3.0, 2.85, 5.05,
        wall_col=PO_NAVY, roof_col=PO_ROOF, trim_col=PO_YELLOW,
        eave_over=0.40, rake_over=0.38,
        ridge_along='z', shingle_cols=('#423e38', '#565048'), shingle_step=0.52,
        cap_col='#383430', flashing_col='#2c3034', gutter_col=PO_YELLOW_LIT,
        rafter_col='#6e542e', rafter_step=0.78,
    )
    _recessed_door_z(po, -0.70, -3.0, 0.06, 1.04, 2.16, PO_YELLOW, '#3c4c62', glass_upper=True, ns=-1, recess=0.18)
    _recessed_window_z(po, 1.50, -3.0, 1.00, 1.28, 1.10, PO_YELLOW, GLASS, sill_col=PO_YELLOW_LIT,
                       panes_x=2, panes_y=1, ns=-1, recess=0.18, header_hood=True)
    # Lock boxes under the small projecting postal gable.
    po.box(-2.45, -3.12, 1.28, 1.92, .22, 1.68, '#343d46')
    for col in range(10):
        for row in range(9):
            x, y = -3.28 + col*.185, .56 + row*.18
            po.box(x, -3.24, y, .175, .035, .17, _pick(('#bec1bf','#d1d1ca','#aaaeb1'),col,row))
            po.box(x, -3.264, y, .053, .015, .027, '#45484b')
    po.box(-2.45,-3.11,2.38,1.18,.13,.34,'#ae3232')
    po.sign('CANADA POST',-2.45,-3.19,2.38,1.03,.14,'#fff4dd',da=math.pi)
    _gable_roof(po,-3.77,-1.14,-3.62,-1.36,2.75,3.58,wall_col=PO_NAVY,
                roof_col=PO_ROOF,trim_col=PO_YELLOW,ridge_along='z')
    # Glass-covered community notice board with colorful pinned notices
    po.box_base(2.70, -3.06, 0.86, 0.96, 0.08, 1.06, PO_YELLOW)
    po.box_base(2.70, -3.09, 0.92, 0.84, 0.03, 0.94, '#e8e4d8')
    for k, (nx, nh, ncol) in enumerate(((-0.22, 1.52, '#d8c8a2'), (0.14, 1.48, '#c6d6df'), (-0.16, 1.16, '#dfbeb8'), (0.18, 1.14, '#d8dec2'))):
        po.box_base(2.70 + nx, -3.115, nh, 0.24, 0.015, 0.28, ncol)
    # Framed Canada Post header signboard
    po.box_base(-0.70, -3.06, 2.36, 2.28, 0.08, 0.40, '#f2eee4')
    po.box_base(-0.70, -3.09, 2.39, 2.18, 0.04, 0.34, '#c42224')
    po.sign('POST OFFICE', -0.70, -3.13, 2.56, 1.92, 0.22, '#faf8f2', da=math.pi)

    # Sloped timber-framed Post Office entry canopy with rafters, fascia, posts, braces & hanging basket
    with surface('roof'):
        po.poly([(-3.75, -3.02, 2.86), (-0.05, -3.02, 2.86),
                 (-0.05, -4.22, 2.54), (-3.75, -4.22, 2.54)], PO_ROOF)
    with surface('wood'):
        po.poly([(-3.75, -4.22, 2.48), (-0.05, -4.22, 2.48),
                 (-0.05, -3.02, 2.80), (-3.75, -3.02, 2.80)], PO_YELLOW)
        po.beam((-3.75, -4.20, 2.50), (-0.05, -4.20, 2.50), 0.14, PO_YELLOW)
        for rx in (-3.55, -2.70, -1.85, -1.00, -0.22):
            po.beam((rx, -3.02, 2.78), (rx, -4.16, 2.48), 0.065, PO_YELLOW)
    _porch_post(po, -3.55, -4.08, 0.0, 2.50, PO_YELLOW, brace_r=True, brace_b=True, brace_dz=0.45)
    _porch_post(po, -0.22, -4.08, 0.0, 2.50, PO_YELLOW, brace_l=True, brace_b=True, brace_dz=0.45)
    _hanging_basket(po, -1.90, -4.02, 2.46, drop=0.38, r=0.19, flowers=('#f2cc48', '#d84858', '#9c68b8'), seed=149)

    _recessed_window_z(po, -1.20, 3.0, 1.04, 1.44, 1.16, PO_YELLOW, GLASS, panes_x=2, panes_y=1, ns=1, recess=0.18)
    _recessed_window_z(po, 1.60, 3.0, 1.04, 1.44, 1.16, PO_YELLOW, GLASS, panes_x=2, panes_y=1, ns=1, recess=0.18)

    # Continuous covered walkway between the two angled wings. Coordinates
    # are in the site frame so both ends meet the existing porch eaves.
    walk = Frame(0,0)
    with surface('roof'):
        walk.poly([(73,114,3.05),(77,112.9,2.63),(80.3,120.5,2.63),(75,121,3.05)], PO_ROOF)
    with surface('wood'):
        walk.beam((77,112.9,2.59),(80.3,120.5,2.59),.16,'#423a33')
        for i in range(4):
            x,z = 77+i*1.1,112.9+i*7.6/3
            walk.box_base(x,z,0,.13,.13,2.59,'#765338')
            walk.beam((x,z,2.54),(x-2.2,z+.65,2.78),.105,'#765338')
            with surface('bulbs'):
                walk.box(x-.11,z,2.36,.12,.14,.19,'#ffd79a')
            walk.box(x-.11,z,2.48,.16,.18,.065,'#302b24')
            walk.box(x+.09,z,1.65,.035,.28,.38,'#e2dace',da=-.4)
    walk.festoon((77,112.9,2.5),(80.3,120.5,2.5),14)
    for x,z in ((78.9,115.2),):
        walk.cone(x,z,0,.095,.064,.96,'#d74122')
        walk.cone(x,z,.68,.08,.074,.15,'#eee6d8')
        walk.cone(x,z,0,.18,.17,.065,'#333234')
    # Rear garden plank fence & coastal shrubs between Rock Salt main wing and Post Office
    with surface('wood'):
        f.box_base(6.8, 7.6, 0.0, 5.2, 0.14, 1.35, '#8c765a')
        for fx in (4.3, 5.9, 7.5, 9.2):
            f.box_base(fx, 7.6, 0.0, 0.16, 0.18, 1.42, '#705c44')
    _shrub(f, 5.2, 7.0, 0.0, 1.35, 2.4, ('#466634', '#5c7c3e', '#365228'), trunk_col='#5e4530')
    _shrub(f, 8.6, 6.2, 0.0, 1.25, 2.1, ('#4f6e38', '#688442', '#3c582c'))


# ---------------------------------------------------------------------------
# 2. SALT SPRING MERCANTILE (x~108, z~107) + ROADSIDE SIGNS
# ---------------------------------------------------------------------------

def _build_mercantile():
    # Palette verified against Mercantile photograph & road photograph:
    # pale green porch trim & fascia, warm grey-sage pebbled stucco gambrel,
    # warm buff-tan running-bond brick storefront, silver-white standing-seam metal roof,
    # dark slate-forest gable signboard, green fascia and posts.
    STUCCO = '#b5b2a0'
    BRICK_BASE = '#9e8969'
    BRICK_COLS = ('#a89270', '#9c8666', '#b09a78', '#947e5f', '#a38d6b')
    BRICK_MORTAR = '#7a684e'
    GREEN_TRIM = '#38634e'
    GREEN_LIT = '#588461'
    GREEN_SHADE = '#274735'
    GREEN_POST = '#315742'
    METAL_ROOF = '#d6dce0'
    METAL_RIB = '#b2bcc2'
    METAL_FLASH = '#c2cacf'
    SIGN_BG = '#253533'
    CREAM = '#f2ede0'
    GLASS = '#20303a'

    # Local frame centred at (107.8, 106.9), angle 2.088 rad (+119.6 deg)
    # Local +z = WNW (outward from front porch toward parking lot)
    # Local +x = SSW (left-to-right across the front porch when facing store)
    # The store stands on the raised lot from coast.py.
    f = Frame(107.8, 106.9, GROUND_H + 1.25, 2.088)

    # --- A. MAIN STORE BODY (11.9m wide x 10.2m enclosed depth, lz in [-6.1, +4.1]) ---
    wall_t = 0.24
    # Foundation concrete curb
    f.box_base(0.0, -1.0, -0.4, 11.94, 10.24, 0.46, '#7e807e')
    # Retracted solid interior core (inset 0.25m behind front lz=4.10 & side windowed walls)
    f.box_base(0.0, -1.12, 0.0, 11.42, 9.94, 3.12, BRICK_BASE)

    # Front brick storefront wall (lz = +4.10, ns = +1) with true recessed window & door openings
    front_openings = [
        (-5.12, -3.18, 0.94, 2.52),  # left display bay
        (-2.72, -0.18, 0.94, 2.52),  # center-left display bay
        (0.12, 2.58, 0.94, 2.52),    # center-right display bay
        (2.74, 3.96, 0.08, 2.52),    # recessed main entrance doorway
        (4.22, 5.88, 1.10, 2.18),    # far-right Grab & Go sliding window
    ]
    _wall_with_openings_z(f, -5.95, 5.95, 4.10, 0.0, 3.12, wall_t, BRICK_BASE, front_openings, ns=1)
    _brick_courses_z(f, -5.90, 5.90, 4.10, 0.10, 3.06, BRICK_COLS, BRICK_MORTAR, front_openings, ns=1, seed=201)
    # Concrete base water-table plinth along bottom of brick storefront (Mercantile photograph)
    f.box_base(0.0, 4.13, 0.04, 11.96, 0.10, 0.14, '#8e908c')

    # Side wall shells (-x NNE and +x SSW) with real recessed side windows
    nne_openings = [(-1.50, 0.30, 1.18, 2.44), (-4.40, -2.60, 1.18, 2.44)]
    _wall_with_openings_x(f, -5.95, -6.10, 4.10, 0.0, 3.12, wall_t, BRICK_BASE, nne_openings, ns=-1)
    _recessed_window_x(f, -5.95, -0.60, 1.18, 1.80, 1.26, GREEN_TRIM, GLASS, sill_col=GREEN_LIT, panes_z=2, panes_y=1, ns=-1, recess=0.20)
    _recessed_window_x(f, -5.95, -3.50, 1.18, 1.80, 1.26, GREEN_TRIM, GLASS, sill_col=GREEN_LIT, panes_z=2, panes_y=1, ns=-1, recess=0.20)

    ssw_openings = [(-3.30, -1.70, 1.18, 2.34)]
    _wall_with_openings_x(f, 5.95, -6.10, 4.10, 0.0, 3.12, wall_t, BRICK_BASE, ssw_openings, ns=1)
    _recessed_window_x(f, 5.95, -2.50, 1.18, 1.60, 1.16, GREEN_TRIM, GLASS, sill_col=GREEN_LIT, panes_z=2, panes_y=1, ns=1, recess=0.20)
    with surface('wood'):
        for cx in (-5.92, 5.92):
            for cz in (-6.06, 4.06):
                f.box_base(cx, cz, 0.0, 0.16, 0.16, 3.14, GREEN_TRIM)

    # --- B. ICONIC GAMBREL / BARN ROOF ---
    x_e, h_e = 6.32, 2.98
    x_k, h_k = 3.25, 5.74
    h_r = 7.42
    zr0, zr1 = -6.48, 4.56
    t = 0.10

    # Front (+4.10) & Rear (-6.10) pentagonal pebbled-stucco gambrel gable walls (outward normals)
    # Build front gable wall with a real recessed cutout for the upper attic window
    # Lower stucco band around attic window (h in [3.10, 4.92]) + upper pentagon (h in [4.92, 7.42])
    attic_open = [(-1.30, 1.30, 3.62, 4.90)]
    _wall_with_openings_z(f, -4.15, 4.15, 4.10, 3.10, 4.92, 0.22, STUCCO, attic_open, ns=1)
    # Left & right lower gambrel corner triangles flanking [-4.15, 4.15]
    f.poly([(-5.95, 4.10, 3.10), (-4.15, 4.10, 3.10), (-4.15, 4.10, 4.92)], STUCCO)
    f.poly([(4.15, 4.10, 3.10), (5.95, 4.10, 3.10), (4.15, 4.10, 4.92)], STUCCO)
    # Upper front gambrel pentagon above h=4.92
    f.poly([
        (-4.15, 4.10, 4.92), (4.15, 4.10, 4.92),
        (x_k, 4.10, h_k), (0.0, 4.10, h_r), (-x_k, 4.10, h_k),
    ], STUCCO)
    # Rear gambrel gable wall (faces -z)
    f.poly([
        (5.95, -6.10, 3.10), (-5.95, -6.10, 3.10),
        (-x_k, -6.10, h_k), (0.0, -6.10, h_r), (x_k, -6.10, h_k),
    ], STUCCO)

    # Four standing-seam silver-white metal roof planes (outward upward normals inside surface('roof'))
    planes = [
        ((-x_e, h_e), (-x_k, h_k)),  # NNE lower steep
        ((-x_k, h_k), (0.0, h_r)),   # NNE upper gentle
        ((0.0, h_r), (x_k, h_k)),    # SSW upper gentle
        ((x_k, h_k), (x_e, h_e)),    # SSW lower steep
    ]
    for (xa, ha), (xb, hb) in planes:
        with surface('roof'):
            f.poly([(xa, zr1, ha + t), (xb, zr1, hb + t),
                    (xb, zr0, hb + t), (xa, zr0, ha + t)], METAL_ROOF)
            # Crisp standing-seam ribs
            for i in range(1, 15):
                zz = zr0 + (zr1 - zr0) * i / 15.0
                f.beam((xa, zz, ha + t + 0.022), (xb, zz, hb + t + 0.022), 0.032, METAL_RIB)
        with surface('wood'):
            # Yellow soffit underside
            f.poly([(xa, zr0, ha), (xb, zr0, hb),
                    (xb, zr1, hb), (xa, zr1, ha)], GREEN_TRIM)
            # Layered green gambrel bargeboard + inner shadow lip + top metal rake flashing
            for z_end, sgn in ((zr0, -1), (zr1, 1)):
                f.beam((xa, z_end, ha + t * 0.45), (xb, z_end, hb + t * 0.45), 0.17, GREEN_TRIM)
                f.beam((xa, z_end + sgn * 0.025, ha + t + 0.03), (xb, z_end + sgn * 0.025, hb + t + 0.03), 0.075, METAL_FLASH)

    # Ridge cap, gambrel knee flashing strips & eave gutters
    f.beam((0.0, zr0 - 0.03, h_r + t + 0.04), (0.0, zr1 + 0.03, h_r + t + 0.04), 0.18, '#aeb6bc')
    f.beam((-x_k, zr0, h_k + t + 0.02), (-x_k, zr1, h_k + t + 0.02), 0.10, METAL_FLASH)
    f.beam((x_k, zr0, h_k + t + 0.02), (x_k, zr1, h_k + t + 0.02), 0.10, METAL_FLASH)
    f.beam((-x_e, zr0, h_e + 0.02), (-x_e, zr1, h_e + 0.02), 0.14, GREEN_TRIM)
    f.beam((x_e, zr0, h_e + 0.02), (x_e, zr1, h_e + 0.02), 0.14, GREEN_TRIM)
    _downspout(f, -6.28, 4.18, 0.06, 2.94, '#b8c0c4', kick_dx=-0.16)

    # Rooftop skylights on NNE (-x) upper slope & vents on SSW (+x) slope
    for sz in (-3.6, -1.7, 0.2):
        f.poly([(-2.35, sz + 0.55, 6.32), (-1.25, sz + 0.55, 6.89),
                (-1.25, sz - 0.55, 6.89), (-2.35, sz - 0.55, 6.32)], '#202a32')
        with surface('glass'):
            f.poly([(-2.32, sz + 0.52, 6.36), (-1.28, sz + 0.52, 6.92),
                    (-1.28, sz - 0.52, 6.92), (-2.32, sz - 0.52, 6.36)], '#486070')
        f.beam((-2.36, sz - 0.55, 6.36), (-1.24, sz - 0.55, 6.93), 0.07, '#6c767e')
        f.beam((-2.36, sz + 0.55, 6.36), (-1.24, sz + 0.55, 6.93), 0.07, '#6c767e')
    for sz in (-2.5, 0.4):
        f.box_base(1.9, sz, 6.55, 0.48, 0.48, 0.22, '#3a3f44')

    # --- C. UPPER FRONT GAMBREL SIGNBOARD, GOOSENECK LAMPS & MULTI-PANE ATTIC WINDOW (Mercantile photograph) ---
    # Centered recessed 2-sash gridded colonial attic window (8x4 muntin grid matching Mercantile photograph)
    _recessed_window_z(
        f, 0.0, 4.10, 3.62, 2.60, 1.28, '#5a6066', '#2e3e4a',
        sill_col='#747a80', inner_col='#d4d8dc', panes_x=6, panes_y=3,
        ns=1, recess=0.19, header_hood=False,
    )
    # Center vertical meeting mullion slightly bolder
    f.box_base(0.0, 4.10, 3.64, 0.068, 0.055, 1.24, '#c4c8cc')

    # Dark charcoal-forest Mercantile gable signboard with scalloped cream heritage crest (Mercantile photograph)
    f.box_base(0.0, 4.16, 5.14, 3.74, 0.11, 1.08, '#1b2625')   # outer molded frame
    f.box_base(0.0, 4.20, 5.18, 3.62, 0.05, 1.00, SIGN_BG)     # slate-green face
    # Corner rosettes & heritage border pinstripe
    f.box_base(0.0, 4.225, 5.24, 3.46, 0.02, 0.032, '#7e8c86')
    f.box_base(0.0, 4.225, 6.10, 3.46, 0.02, 0.032, '#7e8c86')
    for rx in (-1.68, 1.68):
        for rh in (5.26, 6.08):
            f.box_base(rx, 4.23, rh, 0.09, 0.025, 0.09, '#c8c4b4')
    f.sign('SALT SPRING', 0.0, 4.255, 5.88, 1.80, 0.20, '#e7d9b5')
    f.sign('MERCANTILE', 0.0, 4.255, 5.54, 3.08, 0.32, '#f6f4ee')
    # 3 arched black gooseneck barn lamps over signboard with wall rosettes & white reflector interiors
    for lx in (-1.18, 0.0, 1.18):
        f.box_base(lx, 4.13, 6.34, 0.12, 0.05, 0.12, '#1e2123')
        f.beam((lx, 4.13, 6.40), (lx, 4.44, 6.56), 0.038, '#222528')
        f.beam((lx, 4.44, 6.56), (lx, 4.64, 6.48), 0.038, '#222528')
        f.beam((lx, 4.64, 6.48), (lx, 4.68, 6.32), 0.038, '#222528')
        f.cone(lx, 4.68, 6.18, 0.17, 0.055, 0.15, '#202426', sides=8)
        f.cone(lx, 4.68, 6.17, 0.14, 0.05, 0.04, '#e8e2cc', sides=8)

    # --- D. FULL-WIDTH COVERED FRONT PORCH & GREEN FASCIA (Mercantile photograph) ---
    # Concrete porch apron with edge lip
    f.box_base(0.0, 5.30, -0.04, 13.10, 2.48, 0.12, '#a8a69e')
    f.box_base(0.0, 6.52, -0.04, 13.14, 0.08, 0.13, '#8e8d86')
    # Sloped standing-seam metal porch roof + painted soffit & exposed timber porch rafters
    with surface('roof'):
        f.poly([(-6.62, 6.42, 2.78), (6.52, 6.42, 2.78),
                (6.52, 4.05, 3.16), (-6.62, 4.05, 3.16)], GREEN_LIT)
        for i in range(1, 17):
            rx = -6.50 + 12.90 * i / 17.0
            f.beam((rx, 4.08, 3.18), (rx, 6.40, 2.80), 0.028, GREEN_TRIM)
    with surface('wood'):
        f.poly([(-6.62, 4.05, 3.08), (6.52, 4.05, 3.08),
                (6.52, 6.40, 2.70), (-6.62, 6.40, 2.70)], GREEN_LIT)
        # Exposed longitudinal porch carrier beam & cross rafters underneath
        f.beam((-6.45, 6.26, 2.54), (6.35, 6.26, 2.54), 0.16, GREEN_SHADE)
        for i in range(11):
            rx = -6.10 + i * 1.22
            f.beam((rx, 4.10, 3.02), (rx, 6.32, 2.66), 0.068, GREEN_SHADE)

    # Profiled green horizontal fascia sign beam + top drip flashing + bottom bead molding (Mercantile photograph)
    with surface('wood'):
        f.box_base(-0.05, 6.40, 2.50, 13.14, 0.13, 0.38, GREEN_TRIM)
        f.box_base(-0.05, 6.43, 2.48, 13.18, 0.14, 0.042, GREEN_SHADE)
    f.box_base(-0.05, 6.43, 2.87, 13.20, 0.16, 0.036, METAL_FLASH)

    # Faded stall lines, striped pedestrian aisle and two parked vehicles.
    for x in (-6,-3,0,2.6,5.6):
        f.box(x, 9.68, .024, .085, 5.52, .012, '#c6bea6')
    for i in range(6):
        f.box(1.3, 7.34+i*.91, .025, 2.65, .08, .013, '#c6bea6', da=.31)
    for x,style,color in [(-4.55,'sedan','#b5b9b9'),(4.14,'suv','#27323e')]:
        wx,wz,wh = f.pt(x,9.52,.025)
        build_vehicle(wx,wz,wh,f.angle+math.pi/2,style,color)
    # Four green porch timber posts with concrete shoes, capitals & 45-degree knee braces (Mercantile photograph)
    for px in (-6.25, -2.70, 2.05, 5.95):
        _porch_post(f, px, 6.26, 0.08, 2.46, GREEN_POST,
                    brace_l=(px > -6.0), brace_r=(px < 5.5), brace_b=True, brace_dz=-0.50, shoe_col='#88867e')

    for i in range(3):
        f.festoon((-6+i*4,6.39,2.49),(-2+i*4,6.39,2.49),9)

    # Hanging lush flower baskets under the Mercantile porch eaves
    _hanging_basket(f, -4.45, 6.12, 2.52, drop=0.42, r=0.20, flowers=('#d84852', '#f2cc48', '#b074c4'), seed=209)
    _hanging_basket(f, 4.05, 6.12, 2.52, drop=0.42, r=0.20, flowers=('#e67a3c', '#f4d458', '#d84862'), seed=211)

    # Weathered wheel stops frame the open aisle.
    for x in (-4.5,-1.5,4.1):
        f.box(x,7.04,.10,1.86,.21,.15,'#8a8374')
    # Recessed front storefront display windows & entrance door (lz = +4.10, ns = +1)
    # Continuous profiled green sill ledger beneath the three main bays
    with surface('wood'):
        f.box_base(-1.25, 4.18, 0.86, 8.02, 0.18, 0.08, GREEN_TRIM)
    _recessed_window_z(
        f, -4.15, 4.10, 0.94, 1.94, 1.58, GREEN_TRIM, GLASS,
        sill_col=GREEN_LIT, panes_x=2, panes_y=1, ns=1, recess=0.21,
        interior='mercantile', header_hood=False, slider_sash=True, sash_col='#d4d6d2',
    )
    # Green produce poster inside left bay (Mercantile photograph)
    f.box_base(-4.68, 3.97, 1.08, 0.56, 0.02, 0.72, '#3d7838')
    _recessed_window_z(
        f, -1.45, 4.10, 0.94, 2.54, 1.58, GREEN_TRIM, GLASS,
        sill_col=GREEN_LIT, panes_x=2, panes_y=1, ns=1, recess=0.21,
        interior='mercantile', header_hood=False, slider_sash=True, sash_col='#d4d6d2',
    )
    _recessed_window_z(
        f, 1.35, 4.10, 0.94, 2.46, 1.58, GREEN_TRIM, GLASS,
        sill_col=GREEN_LIT, panes_x=2, panes_y=1, ns=1, recess=0.21,
        interior='mercantile', header_hood=False, slider_sash=True, sash_col='#d4d6d2',
    )
    # Deeply recessed right-of-center main entrance doorway with transom & dark mat (Mercantile photograph)
    _recessed_door_z(f, 3.35, 4.10, 0.08, 1.22, 2.44, CREAM, '#4a3222', glass_upper=True, ns=1, recess=0.22, transom=True)
    f.box_base(3.35, 4.58, 0.08, 1.30, 0.76, 0.025, '#343638')
    # Far-right horizontal Grab & Go white-sash sliding window in chunky green casing (Mercantile photograph)
    _recessed_window_z(
        f, 5.05, 4.10, 1.10, 1.66, 1.08, GREEN_TRIM, GLASS,
        sill_col=GREEN_LIT, inner_col='#eaeae6', panes_x=2, panes_y=1,
        ns=1, recess=0.20, interior='cafe', header_hood=True,
    )

    # --- E. PORCH LIFE & PROPS (Mercantile photograph) ---
    # White upright ICE chest freezer on far left with stainless door, latch & top louvered shroud
    f.box_base(-5.75, 4.65, 0.08, 1.16, 0.86, 1.58, '#e6e8ea')
    f.box_base(-5.75, 4.65, 1.66, 0.94, 0.74, 0.28, '#cfd4d8')
    f.box_base(-5.75, 5.09, 0.42, 0.78, 0.045, 0.98, '#5a6066')
    f.box_base(-6.08, 5.125, 0.84, 0.045, 0.04, 0.16, '#cfd4d8')  # chrome latch handle
    f.sign('ICE', -5.75, 5.04, 1.80, 0.55, 0.18, '#263646', da=0.0)
    # Three bright blue recycling/waste bins with hinged lids beside ICE chest
    for i in range(3):
        bx = -4.72 + i * 0.44
        f.box_base(bx, 4.56, 0.08, 0.36, 0.42, 0.72, '#2458a2')
        f.box_base(bx, 4.56, 0.80, 0.39, 0.45, 0.07, '#193d74')
        f.box_base(bx, 4.78, 0.48, 0.20, 0.02, 0.16, '#e6e4dc')
    # Four weathered rough-cedar plank planter boxes along front porch edge (Mercantile photograph)
    for idx, (px, pw) in enumerate(((-5.65, 1.46), (-3.85, 1.46), (-1.45, 1.78), (0.95, 1.78))):
        _planter(f, px, 6.08, 0.08, pw, 0.48, 0.38, '#8b6a4a', '#6d5034',
                 greens=('#456a38', '#587e46', '#38582e'), flowers=('#9270b0', '#ecc648', '#d85c52'), seed=220 + idx)
    # Two distinctive arched-top cream wooden notice signs mounted on inner porch posts (Mercantile photograph)
    for px in (-2.70, 2.05):
        f.box_base(px, 6.38, 1.12, 0.58, 0.045, 0.68, '#ebe5d4')
        f.box_base(px, 6.38, 1.80, 0.42, 0.045, 0.12, '#ebe5d4')   # arched crest
        f.box_base(px, 6.408, 1.18, 0.48, 0.02, 0.56, '#d8d0bc')
        # Subtle fine printed text line hints
        for ly in (1.64, 1.52, 1.40, 1.28):
            f.box_base(px, 6.422, ly, 0.36, 0.012, 0.022, '#5a564c')
    # Brushed-metal outdoor bistro tables & cafe chairs under the porch (Mercantile photograph)
    _bistro_table(f, 0.65, 5.10, 0.08, top_col='#bac0c6', frame_col='#646c74', chairs=2)
    _bistro_table(f, 5.15, 5.38, 0.08, top_col='#bac0c6', frame_col='#646c74', chairs=2)
    # Wood-framed chalkboard menu leaning under far-right window (Mercantile photograph)
    with surface('wood'):
        f.box_base(4.48, 4.30, 0.46, 0.74, 0.06, 0.94, '#7d5b3e')
    f.box_base(4.48, 4.34, 0.52, 0.62, 0.03, 0.82, '#222628')
    f.sign('FRESH', 4.48, 4.37, 1.14, 0.50, 0.12, '#ede8d6', da=0.0)
    f.sign('BAKED', 4.48, 4.37, 0.94, 0.50, 0.12, '#ede8d6', da=0.0)
    # Tall stainless pyramid patio heater on far right (Mercantile photograph)
    f.box_base(6.05, 4.85, 0.08, 0.52, 0.52, 0.68, '#8a9096')
    for sx in (-0.20, 0.20):
        for sz in (-0.20, 0.20):
            f.beam((6.05 + sx, 4.85 + sz, 0.76), (6.05 + sx * 0.38, 4.85 + sz * 0.38, 1.94), 0.030, '#6a7076')
    f.cone(6.05, 4.85, 0.76, 0.065, 0.055, 1.16, '#cfd6dc', sides=6)
    f.cone(6.05, 4.85, 1.92, 0.48, 0.08, 0.14, '#9ea4aa', sides=4)

    # --- F. SSW SIDE DELIVERY / UTILITY ANNEX (textured clapboard + trim + roof flashing) ---
    f.box_base(7.25, -0.5, 0.0, 2.6, 7.6, 2.55, '#d8d2be')
    _clapboard_z(f, 6.00, 8.50, 3.30, 0.08, 2.50, 0.24, ('#ded8c6', '#d4cebc', '#e2dcd0'), ns=1, seed=231)
    _clapboard_x(f, 8.55, -4.25, 3.25, 0.08, 2.48, 0.24, ('#ded8c6', '#d4cebc', '#e2dcd0'), ns=1, seed=233)
    with surface('wood'):
        f.box_base(8.53, 3.28, 0.0, 0.14, 0.14, 2.56, GREEN_TRIM)
        f.box_base(8.53, -4.28, 0.0, 0.14, 0.14, 2.56, GREEN_TRIM)
    with surface('roof'):
        f.poly([(5.95, 3.45, 2.88), (8.78, 3.45, 2.48),
                (8.78, -4.45, 2.48), (5.95, -4.45, 2.88)], '#dce0e2')
    f.beam((8.78, -4.45, 2.48), (8.78, 3.45, 2.48), 0.11, GREEN_TRIM)
    f.beam((5.95, 3.45, 2.88), (8.78, 3.45, 2.48), 0.10, GREEN_TRIM)

    # --- G. FREESTANDING SALT SPRING MERCANTILE PYLON SIGN (road photograph & Wardrobe photograph) ---
    py = Frame(88.2, 83.6, GROUND_H, 0.698)
    with surface('wood'):
        py.box_base(0.0, 0.0, -0.2, 0.24, 0.24, 5.40, '#6e5842')
    # Iron collar straps & weathered rust-patinated steel cabinet box (Wardrobe photograph)
    py.box_base(0.0, 0.0, 2.65, 0.28, 0.28, 0.08, '#4a4e50')
    py.box_base(0.0, 0.0, 3.32, 1.92, 0.28, 2.08, '#5f675b')
    py.box_base(0.0, 0.0, 5.38, 1.98, 0.32, 0.06, '#7a5d42')  # weathered top cap
    for side, da in ((1, 0.0), (-1, math.pi)):
        py.box_base(0.0, side * 0.145, 3.42, 1.74, 0.035, 1.88, '#f0ece0')
        # Teal-turquoise medallion border ring (road photograph street side & Wardrobe photograph lot side)
        for radius, depth, color in ((.82,.17,'#245766'),(.76,.18,'#eeeadd')):
            py.poly([(side*radius*math.cos(i*math.pi/20),side*depth,
                      4.36+radius*math.sin(i*math.pi/20)) for i in range(40)],color)
        for dy in (-.55,.55):
            py.box(0,side*.186,4.36+dy,.82,.009,.09,'#258695')
        # Small black crow accent perched on upper crest
        py.poly([(side*u,side*.192,4.72+y) for u,y in
                 [(-.19,.07),(-.10,.09),(-.03,.07),(.01,.03),(.27,-.06),(.06,-.05),(-.08,0),(-.1,.04)]],'#222628')
        py.sign('SALT SPRING', 0.0, side * 0.198, 4.50, 1.10, 0.20, '#385c54', da=da)
        py.sign('MERCANTILE', 0.0, side * 0.198, 4.14, 1.18, 0.21, '#466a58', da=da)

    # Roadside beveled concrete Jersey barrier & arched dark-teal Mercantile directory board (road photograph & junction photograph)
    jb = Frame(82.4, 93.4, GROUND_H, 0.65)
    jb.box_base(0.0, 0.0, 0.0, 6.8, 0.58, 0.34, '#949692')
    jb.box_base(0.0, 0.0, 0.34, 6.8, 0.42, 0.32, '#9e9f9b')
    jb.box_base(0.0, 0.0, 0.66, 6.8, 0.26, 0.18, '#a9aba7')
    jb.box_base(1.58, 0.0, 0.0, 0.10, 0.10, 2.28, '#24282b')
    jb.box_base(2.62, 0.0, 0.0, 0.10, 0.10, 2.28, '#24282b')
    jb.box_base(2.10, 0.0, 0.78, 1.08, 0.12, 1.54, '#1e3034')
    jb.box_base(2.10, 0.0, 2.32, 0.84, 0.12, 0.12, '#1e3034')  # arched top
    for side, da in ((-1, math.pi), (1, 0.0)):
        jb.box_base(2.10, side * 0.07, 0.88, 0.92, 0.025, 1.34, '#2d5c62')
        jb.sign('MERCANTILE', 2.10, side * 0.095, 1.98, 0.82, 0.14, '#f0ead8', da=da)
        jb.sign('GROCERIES', 2.10, side * 0.095, 1.66, 0.72, 0.11, '#dfd6be', da=da)
        jb.sign('CAFE', 2.10, side * 0.095, 1.40, 0.44, 0.11, '#dfd6be', da=da)
        jb.sign('GIFTS', 2.10, side * 0.095, 1.14, 0.48, 0.11, '#dfd6be', da=da)


# ---------------------------------------------------------------------------
# 3. THE WARDROBE (x~94, z~84, 2915B Fulford-Ganges Rd)
# ---------------------------------------------------------------------------

def _build_wardrobe():
    # Palette verified against Wardrobe photograph:
    # weathered lavender-purple horizontal clapboard (multi-tone), bright teal-turquoise trim,
    # mustard-yellow inner window sash & planter trough, corrugated galvanized metal roof,
    # twin lavender->slate offset vent pipes + 3rd slim conduit, notched cedar-log nasturtium bed.
    LAVENDER = '#8876a8'
    LAV_BOARDS = ('#a39bb3', '#9f94af', '#b3a8be', '#998fa9', '#aea4bb')
    LAV_WEATH = ('#746494', '#6d5e8c', '#7c6c9c')
    TEAL = '#1e7b7d'
    TEAL_LIT = '#2a9092'
    MUSTARD = '#dba630'
    MUSTARD_DARK = '#b88622'
    METAL_ROOF = '#ced6da'
    METAL_RIB = '#aeb8be'
    GLASS = '#22303a'
    LOG_WOOD = '#8e653e'
    LOG_DARK = '#724f2e'

    # Local frame at (94.17, 83.58), angle +0.698 rad (+40 deg)
    # Local +z = SW (front gable facing parking lot entrance, seen in Wardrobe photograph)
    # Local +x = SE (parking-lot-facing mural wall)
    # Local -x = NW (Fulford-Ganges Rd side wall, prominently seen on left of)
    f = Frame(94.17, 83.58, GROUND_H, 0.698)
    wall_t = 0.22

    # Foundation skirting
    f.box_base(0.0, 0.0, -0.35, 6.52, 8.92, 0.35, '#66686c')
    # Recess the core past the garment rail and the back of the alcove.
    f.box_base(0.0, -0.28, 0.0, 6.02, 8.32, 2.68, LAVENDER)

    # Front SW wall (lz = +4.45, ns = +1) with genuine deep open bay & recessed boutique window (Wardrobe photograph)
    front_openings = [
        (-2.85, -0.95, 0.42, 2.38),  # deep open display porch bay (left)
        (-0.12, 1.36, 1.22, 2.44),   # square mustard-sash display window (right-of-center)
    ]
    _wall_with_openings_z(f, -3.25, 3.25, 4.45, 0.0, 2.68, wall_t, LAVENDER, front_openings, ns=1)
    _clapboard_z(f, -3.16, 3.16, 4.45, 0.08, 2.65, 0.21, LAV_BOARDS, LAV_WEATH, front_openings, ns=1, seed=301)

    # Rear NE wall (lz = -4.45, ns = -1) with real clapboards so no flat sides anywhere
    _wall_with_openings_z(f, -3.25, 3.25, -4.45, 0.0, 2.68, wall_t, LAVENDER, (), ns=-1)
    _clapboard_z(f, -3.16, 3.16, -4.45, 0.08, 2.65, 0.22, LAV_BOARDS, LAV_WEATH, (), ns=-1, seed=303)

    # SE parking-lot wall (lx = +3.25, ns = +1) with clapboard + side door opening
    se_openings = [(-2.32, -1.28, 0.04, 2.18)]
    _wall_with_openings_x(f, 3.25, -4.45, 4.45, 0.0, 2.68, wall_t, LAVENDER, se_openings, ns=1)
    _clapboard_x(f, 3.25, -4.35, 4.35, 0.08, 2.65, 0.21, LAV_BOARDS, LAV_WEATH, se_openings, ns=1, seed=305)

    # NW Fulford-Ganges Rd wall (lx = -3.25, ns = -1)
    nw_openings = [(-0.85, 0.85, 1.14, 2.26), (-3.15, -1.85, 1.14, 2.26)]
    _wall_with_openings_x(f, -3.25, -4.45, 4.45, 0.0, 2.68, wall_t, LAVENDER, nw_openings, ns=-1)
    _clapboard_x(f, -3.25, -4.35, 4.35, 0.08, 2.65, 0.21, LAV_BOARDS, LAV_WEATH, nw_openings, ns=-1, seed=307)
    # Recessed boutique windows on the road-facing NW wall
    _recessed_window_x(
        f, -3.25, 0.0, 1.14, 1.70, 1.12, TEAL, GLASS,
        sill_col=TEAL_LIT, inner_col=MUSTARD, panes_z=2, panes_y=1, ns=-1, recess=0.19, header_hood=True,
    )
    _recessed_window_x(
        f, -3.25, -2.50, 1.14, 1.30, 1.12, TEAL, GLASS,
        sill_col=TEAL_LIT, inner_col=MUSTARD, panes_z=2, panes_y=1, ns=-1, recess=0.19, header_hood=True,
    )
    # Teal corner boards & water-table baseboard along road-facing NW & SE walls
    with surface('wood'):
        for cx in (-3.22, 3.22):
            for cz in (-4.42, 4.42):
                f.box_base(cx, cz, 0.0, 0.20, 0.20, 2.70, TEAL)
        f.box_base(-3.29, 0.0, 0.0, 0.09, 8.92, 0.16, TEAL)
        f.box_base(3.29, 0.0, 0.0, 0.09, 8.92, 0.16, TEAL)

    # Corrugated galvanized metal gable roof with close ribs, teal bargeboards, flashing & rafters
    _gable_roof(
        f, -3.25, 3.25, -4.45, 4.45, 2.68, 4.38,
        wall_col=LAVENDER, roof_col=METAL_ROOF, trim_col=TEAL,
        eave_over=0.40, rake_over=0.42,
        ridge_along='z', rib_col=METAL_RIB, rib_step=0.36,
        cap_col='#aeb8be', flashing_col='#9aa4aa', gutter_col=TEAL_LIT,
        rafter_col=TEAL, rafter_step=0.74,
    )
    # Stepped clapboards on both front & rear triangular gable ends
    _clapboard_gable_z(f, -3.16, 3.16, 4.45, 2.68, 4.35, 0.21, LAV_BOARDS, LAV_WEATH, ns=1, seed=309)
    _clapboard_gable_z(f, -3.16, 3.16, -4.45, 2.68, 4.35, 0.22, LAV_BOARDS, LAV_WEATH, ns=-1, seed=311)
    for side in (-1,1):
        f.festoon((0,4.85,4.07),(side*3.38,4.85,2.53),13)
    # NW corner rainwater downspout (visible on far left of Wardrobe photograph)
    _downspout(f, -3.35, 4.48, 0.04, 2.52, '#4a545a', kick_dx=-0.16)

    # Small flashed skylight on SE slope
    f.poly([(0.60, 0.50, 3.94), (1.70, 0.50, 3.38),
            (1.70, -0.60, 3.38), (0.60, -0.60, 3.94)], '#2a343c')
    with surface('glass'):
        f.poly([(0.64, 0.46, 3.98), (1.66, 0.46, 3.42),
                (1.66, -0.56, 3.42), (0.64, -0.56, 3.98)], '#586e7e')

    # --- FRONT SW GABLE FACADE DETAILS (Wardrobe photograph) ---
    # 1. Left deeply recessed open porch / display bay
    # Recessed bay depth 0.52m with dark timber ceiling, back shelf, hanging garments & mustard trough
    f.box_base(-1.90, 3.96, 0.42, 1.92, 0.06, 1.98, '#26242c')   # shaded back wall
    with surface('wood'):
        f.box_base(-1.90, 4.20, 2.34, 1.92, 0.52, 0.06, '#3e324a')  # shadowed alcove ceiling
        f.box_base(-2.84, 4.20, 0.42, 0.06, 0.52, 1.96, '#383044')  # left return
        f.box_base(-0.96, 4.20, 0.42, 0.06, 0.52, 1.96, '#383044')  # right return
        # Bold teal outer casing surround
        f.box_base(-1.90, 4.50, 2.34, 2.18, 0.14, 0.15, TEAL)
        f.box_base(-2.90, 4.50, 0.36, 0.15, 0.14, 2.12, TEAL)
        f.box_base(-0.90, 4.50, 0.36, 0.15, 0.14, 2.12, TEAL)
    # Interior hanging boutique garments & wooden display shelf visible inside open bay
    f.beam((-2.62, 4.14, 2.08), (-1.18, 4.14, 2.08), 0.028, '#5a4a38')
    for k, gcol in enumerate(('#b85268', '#3c8086', '#d8a644', '#725694')):
        x=-2.45+k*.36
        for side in (-1,1):
            f.beam((x,4.14,2.08),(x+side*.13,4.14,1.99),.013,'#d1af74')
        f.poly([(x+u,4.16,y) for u,y in [(-.05,2.025),(-.14,1.99),(-.17,1.8),
                (-.11,1.78),(-.09,1.88),(-.14,1.30+.06*k),(.14,1.30+.06*k),(.09,1.88),
                (.11,1.78),(.17,1.80),(.14,1.99),(.05,2.025),(0,1.99)]],gcol)
        f.box_base(x,4.172,1.75,.19,.008,.032,'#dac597')
    # Sunlit mustard-yellow wood planter trough across open bay sill (Wardrobe photograph)
    _planter(f, -1.90, 4.46, 0.62, 1.76, 0.34, 0.30, MUSTARD, MUSTARD_DARK,
             greens=('#4a7a36', '#629442', '#3a662c'), flowers=('#ec7624', '#f6ca34', '#d84838'), seed=315)

    # 2. Right-of-center square display window: teal outer casing + mustard inner sash + OPEN card (Wardrobe photograph)
    _recessed_window_z(
        f, 0.62, 4.45, 1.22, 1.48, 1.22, TEAL, GLASS,
        sill_col=TEAL_LIT, inner_col=MUSTARD, panes_x=1, panes_y=1,
        ns=1, recess=0.20, interior='boutique', header_hood=True,
    )
    f.box(.24,4.38,1.42,.42,.025,.19,'#283553')
    f.sign('OPEN',.24,4.402,1.42,.36,.13,'#fff3e4')

    # 3. High gable illustrated plaque: "The Wardrobe" (Wardrobe photograph)
    f.box_base(-0.25, 4.50, 2.94, 1.60, 0.09, 0.76, '#222426')
    f.box_base(-0.25, 4.54, 2.99, 1.46, 0.03, 0.66, '#dcdce0')
    f.box_base(-0.25, 4.558, 3.04, 1.36, 0.015, 0.16, '#4c5258')  # decorative scrollwork band
    f.sign('The Wardrobe', -0.25, 4.558, 3.36, 1.34, 0.27, '#1c1e22', da=0.0)
    f.sign('Clothing · Jewelry', -0.25, 4.569, 3.12, 1.10, 0.10, '#f2f2f4', da=0.0)

    # 4. Signature twin vertical offset vent pipes + 3rd slim conduit & brackets (Wardrobe photograph)
    for px in (1.82, 2.14):
        # Lower lavender-painted conduit climbing wall
        f.beam((px, 4.58, 0.30), (px, 4.58, 2.52), 0.085, '#7e6ea0')
        # Wall mounting brackets
        for bh in (1.05, 1.95):
            f.box_base(px, 4.52, bh, 0.13, 0.09, 0.045, '#5e5276')
        # 45-degree elbow offset clearing teal bargeboard eave
        f.beam((px, 4.58, 2.52), (px - 0.22, 4.78, 2.96), 0.085, '#64627e')
        # Upper tall slate-blue-grey stack rising high past roof + flared dark weather cap
        f.beam((px - 0.22, 4.78, 2.96), (px - 0.22, 4.78, 4.84), 0.082, '#4a546a')
        f.cone(px - 0.22, 4.78, 4.84, 0.068, 0.084, 0.09, '#282c34', sides=8)
    # Third slender wall conduit just to the left (Wardrobe photograph)
    f.beam((1.54, 4.55, 0.30), (1.54, 4.55, 2.38), 0.042, '#7c6c9c')
    f.box_base(1.54, 4.55, 2.34, 0.11, 0.09, 0.13, '#6c5e88')

    # --- SE PARKING-LOT WALL MURAL & SIDE ENTRY (Wardrobe photograph) ---
    with surface('wood'):
        f.box_base(3.31, 1.25, 0.60, 0.09, 2.42, 2.02, '#d4cdc0')   # weathered cream outer frame
        f.box_base(3.34, 1.25, 2.60, 0.14, 2.52, 0.06, '#b8ae9c')   # top drip cap hood
    # 3-band smooth teal-to-lavender-to-magenta painted mural backdrop
    f.box_base(3.345, 1.25, 1.94, 0.035, 2.22, 0.62, '#78b0b6')
    f.box_base(3.345, 1.25, 1.32, 0.035, 2.22, 0.62, '#a696be')
    f.box_base(3.345, 1.25, 0.68, 0.035, 2.22, 0.64, '#cb78c4')
    f.sign('The Wardrobe', 3.385, 1.25, 2.28, 1.88, 0.24, '#243c44', da=-math.pi * 0.5)
    f.sign('Beads', 3.385, 1.25, 1.90, 1.46, 0.28, '#f8f4fc', da=-math.pi * 0.5)
    f.sign('Jewelry', 3.385, 1.25, 1.50, 1.64, 0.28, '#f8f4fc', da=-math.pi * 0.5)
    f.sign('Clothing', 3.385, 1.25, 1.10, 1.74, 0.28, '#f8f4fc', da=-math.pi * 0.5)
    # Recessed side boutique door + cedar entry step + hanging flower basket
    _recessed_door_x(f, 3.25, -1.80, 0.04, 1.04, 2.14, TEAL, '#5c4b76', glass_upper=True, ns=1, recess=0.18)
    with surface('wood'):
        f.box_base(3.52, -1.80, 0.0, 0.54, 1.24, 0.12, LOG_WOOD)
    _hanging_basket(f, 3.55, -0.90, 2.54, drop=0.38, r=0.19, flowers=('#d8589c', '#f4cc48', '#8662c4'), seed=319)
    # White NO SMOKING plaque with red prohibition emblem near SE corner (Wardrobe photograph)
    f.box_base(3.30, 3.65, 1.36, 0.04, 0.36, 0.48, '#eeece6')
    f.box_base(3.325, 3.65, 1.50, 0.015, 0.16, 0.16, '#c82828')
    f.box_base(3.335, 3.65, 1.53, 0.012, 0.10, 0.10, '#eeece6')

    # --- NOTCHED CEDAR-LOG RAISED NASTURTIUM FLOWER BED ALONG SW FRONT (Wardrobe photograph) ---
    # 4 courses of rounded/beveled stacked cedar logs with protruding notched corner ends
    with surface('wood'):
        for course in range(4):
            lh = 0.03 + course * 0.115
            lcol = LOG_WOOD if course % 2 == 0 else LOG_DARK
            # Front & side notched cedar logs (rounded octagonal log beams via beam())
            f.beam((-3.30, 5.34, lh + 0.055), (2.68, 5.34, lh + 0.055), 0.11, lcol)
            f.beam((-3.20, 4.46, lh + 0.055), (-3.20, 5.42, lh + 0.055), 0.11, lcol)
            f.beam((2.58, 4.46, lh + 0.055), (2.58, 5.42, lh + 0.055), 0.11, lcol)
    f.box_base(-0.32, 4.90, 0.38, 5.66, 0.78, 0.09, '#36281c')  # dark soil bed
    # Lush overflowing nasturtium foliage & tangerine/gold/scarlet blooms (Wardrobe photograph)
    for i in range(29):
        x,z,y=f.pt(-3+i*.19,4.96+.15*(-1)**i,.38)
        plant('shrub',x,z,y,.48+.22*_h(325,i))
        plant('bloom',x,z,y+.18,.34+.14*_h(327,i))
    # Taller leafy shrub & flowering stems tucked by right vent pipes & mural corner (Wardrobe photograph)
    _shrub(f, 2.35, 5.05, 0.42, 0.62, 0.92, ('#32622a', '#447836', '#285222'))
    _shrub(f, 3.45, 4.05, 0.0, 0.55, 0.85, ('#4a7a36', '#629240', '#38642c'))

    stall_lights = Frame(*f.pt(-3.47,0,0), f.angle+math.pi/2)
    stall_lights.festoon((-4.4,0,2.53),(4.4,0,2.53),23,.14)
    # Roadside stall. The short end faces the lot, the long wall faces the road.
    stall = Frame(*f.pt(-4.91,-.84,0), f.angle+math.pi/2)
    corners = [(-1.68,-1.56),(1.68,-1.56),(1.68,1.56),(-1.68,1.56)]
    for i,(x,z) in enumerate(corners):
        u,v = corners[(i+1)%4]
        stall.box_base(x,z,0,.045,.045,2.36,'#858585')
        stall.beam((x,z,2.31),(u,v,2.31),.135,'#262632')
        stall.poly([(x,z,2.38),(u,v,2.38),(0,0,3.05)],('#383845','#282936')[i%2])
        stall.beam((x,z,2.39),(0,0,3.06),.022,'#595962')
    for z in (.14,1.05):
        stall.beam((-1.64,z,2.04),(1.64,z,2.04),.035,'#342e27')
        for x in (-1.62,1.62):
            stall.beam((x,z,2.04),(x,z,2.36),.028,'#342e27')
        for i in range(14):
            x = -1.48+i*.225
            y = .62+.44*_h(i,int(z*9))
            col = _pick(('#95394c','#e4bb73','#312839','#527068','#755269','#b56445','#dbcec2'),i,int(z*9))
            stall.beam((x,z,2.04),(x,z,1.88),.022,'#c6ab83')
            # Cloth falls from the shoulders with alternating light and dark pleats.
            depth = z+.08*_h(i,7)
            hem = .15+.055*_h(i,9)
            for j in range(6):
                def fold(k,h,width):
                    return x+(k/3-1)*width, depth+.038*(k%2), h
                shade = col if j%2 else '#'+''.join(f'{int(int(col[k:k+2],16)*.74):02x}' for k in (1,3,5))
                stall.poly([fold(j,y,hem),fold(j+1,y,hem),fold(j+1,1.79,.128),fold(j,1.79,.128)],shade)
                stall.poly([fold(j,1.79,.128),fold(j+1,1.79,.128),(x,z,1.91)],col)
            for side in (-1,1):
                stall.beam((x+side*.088,depth,1.78),(x+side*.154,depth,1.46+.24*_h(i,8)),.077,col)
            if i%3==0:
                for dy in (.04,.096):
                    stall.box(x,depth+.046,y+dy,hem*2,.014,.024,'#d3ba92')
    with surface('wood'):
        stall.beam((-1.8,1.64,.81),(1.8,1.64,.81),.112,LOG_WOOD)
        for x in (-1.49,1.49):
            stall.box_base(x,1.64,0,.12,.12,.91,LOG_WOOD)
    for x in (-1.45,-.78,.1,1.32):
        _shrub(stall,x,1.76,0,.54,.76,('#48612c','#638036','#395639'))
    f.box(-3.36,3.16,1.2,.16,1.08,2.4,'#703f38')
    for i in range(3):
        f.box(-3.54-i*.24,3.16,.26-i*.09,.28,1.32,.14,LOG_WOOD)

    # Authentic hinged roadside A-frame chalkboard for The Wardrobe near Fulford-Ganges Rd
    af = Frame(85.2, 89.6, GROUND_H, -0.85)
    _a_frame(af, 0.0, 0.0, 0.0, 0.68, 1.12, '#2c2a28', '#1e2226',
             ['OPEN', 'The Wardrobe', 'Clothing'], '#eee8dc', da=math.pi)


# ---------------------------------------------------------------------------
# 4. THE POTTERY (x~106, z~74, 2909 Fulford-Ganges Rd)
# ---------------------------------------------------------------------------

def _build_pottery():
    # Palette verified against road photograph:
    # soft sage-green horizontal front siding, dark charcoal dimensional shingled gable roof,
    # deep burgundy-brown bargeboard trim, rough-hewn weathered cedar covered porch,
    # moss-dusted cedar shake porch roof, carved round cream hanging sign, barrel planters.
    TURQUOISE = ('#35898b','#47989a','#367f87')
    SAGE = '#597667'
    SAGE_BOARDS = ('#638372', '#607b6b', '#6a8674', '#547362')
    SAGE_BATTENS = ('#6a8264', '#728a6c', '#637a5d')
    SHINGLE = '#353539'
    SHINGLE_COURSES = ('#2c2c30', '#414044', '#313135', '#47483e')
    BARGE = '#854e5b'
    CREAM_TRIM = '#ebe4d4'
    CEDAR = '#6c4d32'
    CEDAR_DARK = '#543a24'
    CEDAR_LIGHT = '#8d6b48'
    PORCH_ROOF = '#6a604b'
    PORCH_MOSS = '#52643c'
    GLASS = '#22323c'

    # Local frame at (105.56, 73.18), angle +2.180 rad (+124.9 deg)
    # Local +z = NW (front gable & rustic porch facing Fulford-Ganges Rd, seen in road photograph)
    # Local +x = SW (parking-lot-facing side wall, seen behind The Wardrobe)
    f = Frame(105.56, 73.18, GROUND_H, 2.180)
    wall_t = 0.22

    # Main studio foundation skirting
    f.box_base(0.0, -1.24, -0.4, 8.28, 11.80, 0.4, '#5c5e5a')
    # Retracted solid interior core (inset 0.24m behind front +z and SW +x windowed walls)
    f.box_base(-0.12, -1.36, 0.0, 8.02, 11.54, 2.85, SAGE)

    # Front NW wall (lz = +4.65, ns = +1) with genuine recessed studio door & gallery windows
    front_openings = [
        (-0.14, 0.94, 0.08, 2.28),   # cedar studio door
        (-3.24, -1.06, 0.90, 2.40),  # left gallery display window
        (1.56, 3.34, 0.90, 2.40),    # right gallery display window
    ]
    _wall_with_openings_z(f, -4.13, 4.13, 4.65, 0.0, 2.85, wall_t, SAGE, front_openings, ns=1)
    _clapboard_z(f, -4.02, 4.02, 4.65, 0.10, 2.82, 0.28, SAGE_BOARDS, SAGE_BOARDS, front_openings, ns=1, seed=401)

    # SW parking-lot wall (lx = +4.13, ns = +1)
    sw_openings = [
        (-0.15, 1.75, 0.98, 2.26),   # forward gallery window
        (-4.15, -2.25, 0.98, 2.26),  # rear studio window
    ]
    _wall_with_openings_x(f, 4.13, -7.13, 4.65, 0.0, 2.85, wall_t, SAGE, sw_openings, ns=1)
    _clapboard_x(f, 4.13, -7.02, 4.54, 0.10, 2.82, 0.21, TURQUOISE, TURQUOISE, sw_openings, ns=1, seed=403)

    # NE opposite side wall (lx = -4.13, ns = -1) & corner cedar boards + base skirting
    _board_batten_x(f, -4.13, -7.02, 4.54, 0.10, 2.82, 0.38, SAGE_BOARDS, SAGE_BATTENS, (), ns=-1, seed=405)
    with surface('wood'):
        for cx in (-4.10, 4.10):
            for cz in (-7.10, 4.62):
                f.box_base(cx, cz, 0.0, 0.18, 0.18, 2.88, CEDAR)
        f.box_base(4.17, -1.24, 0.0, 0.09, 11.82, 0.16, CEDAR)
        f.box_base(0.0, 4.69, 0.0, 8.30, 0.09, 0.14, CEDAR)

    # Dark charcoal dimensional shingled gable roof with burgundy-brown bargeboards & exposed rafters (road photograph)
    _gable_roof(
        f, -4.13, 4.13, -7.13, 4.65, 2.85, 5.45,
        wall_col=SAGE, roof_col=SHINGLE, trim_col=BARGE,
        eave_over=0.50, rake_over=0.54,
        ridge_along='z', shingle_cols=SHINGLE_COURSES, shingle_step=0.44,
        cap_col='#2a2a2e', flashing_col='#26282c', gutter_col=BARGE,
        rafter_col=CEDAR_DARK, rafter_step=0.72, barge_inner_col=CREAM_TRIM,
    )
    # Horizontal courses and the small painted pendant beneath the peak.
    _clapboard_gable_z(f,-4.1,4.1,4.65,2.85,5.44,.28,SAGE_BOARDS)
    for side in (-1,1):
        f.beam((0,5.19,4.68),(side*.58,5.19,5.02),.053,'#bc845f')
        f.beam((0,5.20,4.68),(side*.16,5.20,4.78),.078,'#498986')
    f.cone(0,5.19,4.8,.02,.08,.56,'#ca915c')
    f.cone(0,5.19,5.36,.08,.018,.45,'#634332')
    _downspout(f, 4.60, 4.55, 0.04, 2.55, '#4c2c28', kick_dx=0.16)

    # Kiln / woodstove matte-black insulated chimney stack with roof flashing boot & spark-arrestor cap
    f.box_base(-1.6, -3.8, 4.18, 0.42, 0.42, 0.24, '#2a2c30')
    f.cone(-1.6, -3.8, 4.34, 0.14, 0.14, 1.92, '#34363a', sides=8)
    f.cone(-1.6, -3.8, 6.26, 0.25, 0.06, 0.15, '#26282c', sides=8)

    # Studio recessed front entrance door & gallery pottery display windows (lz = +4.65, ns = +1)
    _recessed_door_z(f, 0.40, 4.65, 0.08, 1.08, 2.20, CEDAR, '#624228', glass_upper=True, ns=1, recess=0.19)
    _recessed_window_z(
        f, -2.15, 4.65, 0.90, 2.18, 1.50, CEDAR, GLASS,
        sill_col=CEDAR_LIGHT, panes_x=3, panes_y=2, ns=1, recess=0.20,
        interior='pottery', header_hood=True, sill_corbels=True,
    )
    _recessed_window_z(
        f, 2.45, 4.65, 0.90, 1.78, 1.50, CEDAR, GLASS,
        sill_col=CEDAR_LIGHT, panes_x=2, panes_y=2, ns=1, recess=0.20,
        interior='pottery', header_hood=True, sill_corbels=True,
    )

    # SW parking-lot gallery windows with cedar flower window-boxes underneath
    _recessed_window_x(
        f, 4.13, 0.80, 0.98, 1.90, 1.28, CEDAR, GLASS,
        sill_col=CEDAR_LIGHT, panes_z=2, panes_y=2, ns=1, recess=0.20, interior='pottery', header_hood=True,
    )
    _recessed_window_x(
        f, 4.13, -3.20, 0.98, 1.90, 1.28, CEDAR, GLASS,
        sill_col=CEDAR_LIGHT, panes_z=2, panes_y=2, ns=1, recess=0.20, interior='pottery', header_hood=True,
    )
    _planter(f, 4.44, 0.80, 0.56, 0.36, 1.82, 0.30, CEDAR, CEDAR_DARK,
             flowers=('#d84a3c', '#f2cc48', '#a064b4'), seed=411)
    _planter(f, 4.44, -3.20, 0.56, 0.36, 1.82, 0.30, CEDAR, CEDAR_DARK,
             flowers=('#e47834', '#f0d24c', '#d84a58'), seed=413)

    # --- DEEP RUSTIC COVERED FRONT PORCH (lz = +4.65 to +7.15, facing Fulford-Ganges Rd, road photograph) ---
    with surface('wood'):
        # Weathered plank porch deck
        f.box_base(0.0, 5.90, -0.04, 8.28, 2.52, 0.16, CEDAR_LIGHT)
        for i in range(7):
            f.box_base(0.0, 4.82 + i * 0.36, 0.12, 8.22, 0.025, 0.015, CEDAR_DARK)
    # Sloped moss-dusted rustic cedar shake porch roof (outward upward normal inside surface('roof'))
    with surface('roof'):
        f.poly([(-4.48, 7.42, 2.40), (4.48, 7.42, 2.40),
                (4.48, 4.60, 2.94), (-4.48, 4.60, 2.94)], PORCH_ROOF)
        # Rustic cedar shake course shadow ridges + lush organic moss patches (road photograph)
        for i in range(1, 6):
            frac = i / 6.0
            zz = 7.36 - (7.36 - 4.66) * frac
            hh = 2.42 + (2.94 - 2.42) * frac + 0.02
            f.beam((-4.44, zz, hh), (4.44, zz, hh), 0.032, '#5c5240')
        # Organic multi-patch mossy sheen across rustic porch roof
        f.poly([(-3.4, 6.85, 2.55), (0.8, 6.85, 2.55),
                (0.5, 5.20, 2.86), (-3.1, 5.20, 2.86)], PORCH_MOSS)
        f.poly([(1.2, 6.55, 2.61), (3.6, 6.55, 2.61),
                (3.4, 5.35, 2.84), (1.4, 5.35, 2.84)], '#5d6e42')

    # Underside cedar soffit, exposed rough-sawn rafter tails & sturdy header beam (road photograph)
    with surface('wood'):
        f.poly([(-4.48, 4.60, 2.86), (4.48, 4.60, 2.86),
                (4.48, 7.42, 2.32), (-4.48, 7.42, 2.32)], CEDAR)
        f.beam((-4.46, 7.22, 2.32), (4.46, 7.22, 2.32), 0.17, CEDAR)
        for i in range(11):
            rx = -4.25 + i * 0.85
            f.beam((rx, 4.62, 2.84), (rx, 7.48, 2.28), 0.072, CEDAR_DARK)

    for i in range(4):
        f.festoon((-4+2*i,7.18,2.24),(-2+2*i,7.18,2.24),6)
    # Cedar privacy fence on the uphill side of the porch.
    with surface('wood'):
        for i in range(23):
            x = -4.25-i*.19
            f.box_base(x,4.87,0,.183,.09,1.94+.05*math.cos(i*.7),_pick(('#765441','#614739','#805e4b'),i,7))
        for x in (-4.23,-6.31,-8.42):
            f.box_base(x,4.96,0,.14,.15,2.24,CEDAR_DARK)
        f.box(-6.32,4.87,2.15,4.35,.15,.09,CEDAR)
    # Side access leaves an uninterrupted display rail across the front.
    for x in (-4,-2,0,2,4):
        f.box_base(x,7.09,.11,.115,.12,2.21,'#285052')
    _railing(f,(-4,7.06,.12),(4,7.06,.12),.96,2,CEDAR_DARK,CEDAR,baluster_step=.16)
    f.box(0,7.09,1.1,8.14,.34,.07,CEDAR_DARK)
    for i,col in enumerate(('#45494b','#e9ddc5','#99624a','#61847f')):
        _ceramic_vessel(f,-3.42+i*.61,7.08,1.14,'bowl',col)
    # Woven throws folded over the rail, with contrasting selvage and fringe.
    for x,col,ink in [(-.52,'#b37e74','#f0dbc3'),(1.37,'#d7ac63','#554340'),(3,'#39343a','#d7b688')]:
        f.box(x,7.08,1.16,1.02,.39,.052,col)
        f.box(x,7.28,.865,1.02,.045,.64,col)
        for y in (.59,.65,1.10):
            f.box(x,7.31,y,1.02,.018,.022,ink)
        for j in range(4):
            u = x-.48+.24*j
            for side in (-1,1):
                f.beam((u+.12,7.31,1.03),(u+.12+side*.12,7.31,.74),.033,ink)
        for j in range(17):
            f.box(x-.48+j*.06,7.28,.51,.026,.032,.085+.04*_h(j,3),'#d4bd96')
    for i in range(7):
        x = -3.65+1.21*i
        f.cone(x,7.84,0,.32,.39,.36,CEDAR,12)
        for y in (.08,.29):
            f.cone(x,7.84,y,.35+y*.18,.35+y*.18,.035,'#383b34',12)
        _shrub(f,x,7.84,.34,.34,.19+.15*_h(i,6),('#526745','#68774b','#405947','#95815a'))

    # Two-tier weathered cedar pottery display bench & hand-thrown stoneware vessels (road photograph)
    with surface('wood'):
        f.box_base(-2.75, 6.52, 0.12, 2.20, 0.56, 0.06, CEDAR_LIGHT)  # lower shelf
        f.box_base(-2.75, 6.52, 0.78, 2.24, 0.58, 0.06, CEDAR_LIGHT)  # top table slab
        for sx in (-3.76, -1.74):
            for sz in (6.28, 6.76):
                f.box_base(sx, sz, 0.12, 0.08, 0.08, 0.70, CEDAR)
    _ceramic_vessel(f, -3.52, 6.54, 0.84, 'pitcher', '#b85a3a', '#6e3422')
    _ceramic_vessel(f, -3.02, 6.50, 0.84, 'bowl', '#2f5c8c', '#c8bfa6')
    _ceramic_vessel(f, -2.52, 6.56, 0.84, 'vase', '#76a088', '#3c5446')
    _ceramic_vessel(f, -2.02, 6.52, 0.84, 'crock', '#e2d8c4', '#7a5234')
    # Lower shelf bowls
    _ceramic_vessel(f, -3.22, 6.54, 0.18, 'bowl', '#8e4c36', '#d8ccb4')
    _ceramic_vessel(f, -2.28, 6.54, 0.18, 'crock', '#48746e', '#2e4844')

    # Iconic hanging round cream wooden medallion sign ("THE POTTERY", road photograph)
    sx, sz, sh = -4.39, 7.26, 1.65
    r_outer, r_inner = 0.58, 0.52
    sides = 32
    rim_front = [(sx + r_outer * math.cos(2 * math.pi * i / sides), sz + 0.036, sh + r_outer * math.sin(2 * math.pi * i / sides)) for i in range(sides)]
    rim_back = list(reversed([(sx + r_outer * math.cos(2 * math.pi * i / sides), sz - 0.036, sh + r_outer * math.sin(2 * math.pi * i / sides)) for i in range(sides)]))
    face_front = [(sx + r_inner * math.cos(2 * math.pi * i / sides), sz + 0.046, sh + r_inner * math.sin(2 * math.pi * i / sides)) for i in range(sides)]
    face_back = list(reversed([(sx + r_inner * math.cos(2 * math.pi * i / sides), sz - 0.046, sh + r_inner * math.sin(2 * math.pi * i / sides)) for i in range(sides)]))
    f.poly(rim_front, CEDAR)
    f.poly(rim_back, CEDAR)
    f.poly(face_front, CREAM_TRIM)
    f.poly(face_back, CREAM_TRIM)
    f.beam((-4,7.26,2.32),(-4.98,7.26,2.32),.095,CEDAR)
    # Iron suspension chains to porch beam
    f.beam((sx - 0.34, sz, sh + 0.46), (sx - 0.34, sz, 2.32), 0.032, '#34302c')
    f.beam((sx + 0.34, sz, sh + 0.46), (sx + 0.34, sz, 2.32), 0.032, '#34302c')
    f.sign('THE', sx, sz + 0.068, sh + 0.15, 0.50, 0.16, '#6a4a30', da=0.0)
    f.sign('POTTERY', sx, sz + 0.068, sh - 0.10, 0.86, 0.18, '#6a4a30', da=0.0)
    f.sign('THE', sx, sz - 0.068, sh + 0.15, 0.50, 0.16, '#6a4a30', da=math.pi)
    f.sign('POTTERY', sx, sz - 0.068, sh - 0.10, 0.86, 0.18, '#6a4a30', da=math.pi)

    # Authentic hinged roadside A-frame chalkboard sign ("THE POTTERY STUDIO", road photograph)
    _a_frame(f, -5.35, 8.25, 0.0, 0.72, 1.12, '#dcd4c4', '#464e52',
             ['THE', 'POTTERY', 'STUDIO'], '#f2ece0', da=0.18)

    _shrub(f,-5.6,4.7,0,1.28,2.22,('#7c1e1d','#982a24','#5e1616','#ac362c'),trunk_col='#4a3022',tiered=True)
    _shrub(f,4.35,7.65,0,.78,1.12,('#466e34','#5c843c','#385c2a'))


def build():
    """Build all Fulford Harbour village shops."""
    _build_rock_salt()
    _build_mercantile()
    _build_wardrobe()
    _build_pottery()
