"""Fulford Harbour ferry terminal, staging lanes, ramp, dolphins and side piers.

Standalone Blender geometry module for the Fulford Harbour scene.
Axes: (x, z, h) = East, South, Up in metres relative to UTM Zone 10N
(EPSG:3157) 466900 E, 5402000 N, sea level h = 0.0.
Terminal pavement sits at h = 3.06 over terrain built to h = 3.00 and
connects smoothly to the Fulford-Ganges / Morningside junction at (65, 100).

Evidence sources used for coordinates and proportions:
- 2025 CRD nadir orthophoto (EPSG:3157, 20 cm/px)
- OpenStreetMap Fulford Harbour ways (reprojected EPSG:4326 -> EPSG:3157)
- Calibrated 11-lane staging geometry from the local Fulford study
- Public terminal views of BC Ferries Fulford Harbour signage, railings and ramp
"""

import math
from model import box, beam, poly, cone, prism, surface

# ---------------------------------------------------------------------------
# Surface elevations (metres)
# ---------------------------------------------------------------------------
H_LAND = 3.00
H_PAVE = 3.06
H_PAINT = 3.074
H_SIDEWALK = 3.12
H_FLOAT_DECK = 0.55
H_PIER_DECK = 3.10
H_WHARF_DECK = 3.06

# ---------------------------------------------------------------------------
# Gouache-harmonious palette
# ---------------------------------------------------------------------------
COL_ASPHALT = '#585c62'
COL_ASPHALT_DARK = '#4d5157'
COL_ASPHALT_APRON = '#61656b'
COL_CONCRETE = '#c2bdb3'
COL_CONCRETE_DARK = '#99958d'
COL_CURB = '#b4afa5'
COL_PAINT_WHITE = '#f0efe8'
COL_PAINT_YELLOW = '#e5b828'
COL_BARRIER_YELLOW = '#e6b420'
COL_BARRIER_BASE = '#c89b18'
COL_RAIL_YELLOW = '#e8ba26'
COL_FENCE_POST = '#32363c'
COL_FENCE_MESH = '#5a6169'
COL_STEEL = '#8f98a0'
COL_STEEL_LIGHT = '#c6ccd2'
COL_STEEL_DARK = '#4d545c'
COL_GALV = '#a7b0b7'
COL_RUBBER = '#23262a'
COL_PILING = '#3f362e'
COL_PILING_CAP = '#5e5044'
COL_TIMBER_DECK = '#877968'
COL_TIMBER_DECK_ALT = '#7c6e5e'
COL_TIMBER_RAIL = '#6a5b4d'
COL_BULLRAIL_WHITE = '#e4e0d6'
COL_FLOAT_DECK = '#9a8d7a'
COL_FLOAT_PONTOON = '#33383d'
COL_BCF_BLUE = '#1d5488'
COL_BCF_BLUE_LIGHT = '#2c6ca6'
COL_WALL_WHITE = '#eceae3'
COL_WALL_SHED = '#75808a'
COL_ROOF_DARK = '#3f454c'
COL_ROOF_SLATE = '#4d545d'
COL_GLASS = '#2f4150'
COL_WINDOW_FRAME = '#d8dad6'
COL_CONE_ORANGE = '#e85a1c'
COL_SIGN_RED = '#c9322c'
COL_SIGNAL_GREEN = '#38a856'
COL_LAMP_GLOW = '#fff2c6'
COL_WOOD_BENCH = '#9a7149'
COL_TIRE = '#222428'
COL_HUB = '#adb2b8'
COL_HEADLIGHT = '#f4f0d8'
COL_TAILLIGHT = '#c82828'

# ---------------------------------------------------------------------------
# Calibrated 11-lane ground frame (EPSG:3157 -> local x, z)
# ---------------------------------------------------------------------------
_GF_ORIGIN_E = 466921.3957
_GF_ORIGIN_N = 5401892.3025
_GF_AZ_RAD = math.radians(305.54)
_GF_UX = (math.sin(_GF_AZ_RAD), math.cos(_GF_AZ_RAD))
_GF_UY = (math.cos(_GF_AZ_RAD), -math.sin(_GF_AZ_RAD))

# (lane_num, rear_m, front_m, y_center_m, half_width_m)
_LANES = [
    (1, -0.903, 28.800, 1.250, 1.250),
    (2, -2.581, 28.604, 3.573, 1.073),
    (3, -4.224, 28.250, 5.846, 1.201),
    (4, -5.982, 27.147, 8.280, 1.233),
    (5, -7.822, 25.807, 10.827, 1.314),
    (6, -9.677, 23.348, 13.394, 1.253),
    (7, -11.541, 21.945, 15.974, 1.328),
    (8, -13.398, 20.656, 18.544, 1.243),
    (9, -9.141, 19.256, 21.041, 1.254),
    (10, -9.141, 18.156, 23.549, 1.254),
    (11, -9.141, 16.604, 26.050, 1.247),
]


def _gf_to_xz(lx, ly):
    """Convert calibrated lane-frame (lx, ly) metres to world (x, z)."""
    e = _GF_ORIGIN_E + lx * _GF_UX[0] + ly * _GF_UY[0]
    n = _GF_ORIGIN_N + lx * _GF_UX[1] + ly * _GF_UY[1]
    return (e - 466900.0, 5402000.0 - n)


def _lane_angle():
    p0 = _gf_to_xz(0.0, 0.0)
    p1 = _gf_to_xz(10.0, 0.0)
    return math.atan2(p1[1] - p0[1], p1[0] - p0[0])


# ---------------------------------------------------------------------------
# Low-level geometry helpers (stdlib + box/beam/poly/cone only)
# ---------------------------------------------------------------------------
def _flat_poly(pts_xz, h, color):
    """Emit a horizontal upward-facing planar polygon at elevation h."""
    pts = list(pts_xz)
    if len(pts) < 3:
        return
    # Positive area in Blender (x, -z) means sum(x1*z0 - x0*z1) > 0 -> normal +h
    area2 = 0.0
    for i in range(len(pts)):
        x0, z0 = pts[i]
        x1, z1 = pts[(i + 1) % len(pts)]
        area2 += x1 * z0 - x0 * z1
    if area2 < 0:
        pts.reverse()
    poly([(x, z, h) for x, z in pts], color)


def _slab_poly(pts_xz, h_bottom, h_top, color_top, color_side=None):
    """Extrude a planar polygon vertically between h_bottom and h_top."""
    pts = list(pts_xz)
    if len(pts) < 3:
        return
    area2 = 0.0
    for i in range(len(pts)):
        x0, z0 = pts[i]
        x1, z1 = pts[(i + 1) % len(pts)]
        area2 += x1 * z0 - x0 * z1
    if area2 < 0:
        pts.reverse()
    poly([(x, z, h_top) for x, z in pts], color_top)
    sc = color_side or color_top
    for i in range(len(pts)):
        x0, z0 = pts[i]
        x1, z1 = pts[(i + 1) % len(pts)]
        poly([(x0, z0, h_bottom), (x1, z1, h_bottom),
              (x1, z1, h_top), (x0, z0, h_top)], sc)


def _sloped_deck(p0, h0, p1, h1, width, thickness, color, side_color=None):
    """Thin rectangular sloped walkway/gangway/catwalk deck (not square beam)."""
    dx, dz = p1[0] - p0[0], p1[1] - p0[1]
    L = math.hypot(dx, dz)
    if L < 1e-4:
        return
    nx, nz = -dz / L * (width * 0.5), dx / L * (width * 0.5)
    t0l = (p0[0] - nx, p0[1] - nz, h0)
    t0r = (p0[0] + nx, p0[1] + nz, h0)
    t1r = (p1[0] + nx, p1[1] + nz, h1)
    t1l = (p1[0] - nx, p1[1] - nz, h1)
    b0l = (p0[0] - nx, p0[1] - nz, h0 - thickness)
    b0r = (p0[0] + nx, p0[1] + nz, h0 - thickness)
    b1r = (p1[0] + nx, p1[1] + nz, h1 - thickness)
    b1l = (p1[0] - nx, p1[1] - nz, h1 - thickness)
    sc = side_color or color
    poly([t0l, t1l, t1r, t0r], color)
    poly([b0l, b0r, b1r, b1l], sc)
    poly([b0l, b1l, t1l, t0l], sc)
    poly([b0r, t0r, t1r, b1r], sc)
    poly([b0l, t0l, t0r, b0r], sc)
    poly([b1l, b1r, t1r, t1l], sc)


def _ribbon_poly(pts_xz, width, h_top, color, h_bottom=None, side_color=None):
    """Build a continuous mitered non-overlapping flat or slab ribbon along a polyline."""
    if len(pts_xz) < 2:
        return
    hw = width * 0.5
    left_pts, right_pts = [], []
    n = len(pts_xz)
    for i in range(n):
        if i == 0:
            dx, dz = pts_xz[1][0] - pts_xz[0][0], pts_xz[1][1] - pts_xz[0][1]
            L = math.hypot(dx, dz) or 1.0
            nx, nz = -dz / L, dx / L
            scale = hw
        elif i == n - 1:
            dx, dz = pts_xz[-1][0] - pts_xz[-2][0], pts_xz[-1][1] - pts_xz[-2][1]
            L = math.hypot(dx, dz) or 1.0
            nx, nz = -dz / L, dx / L
            scale = hw
        else:
            dx0, dz0 = pts_xz[i][0] - pts_xz[i - 1][0], pts_xz[i][1] - pts_xz[i - 1][1]
            dx1, dz1 = pts_xz[i + 1][0] - pts_xz[i][0], pts_xz[i + 1][1] - pts_xz[i][1]
            L0 = math.hypot(dx0, dz0) or 1.0
            L1 = math.hypot(dx1, dz1) or 1.0
            n0x, n0z = -dz0 / L0, dx0 / L0
            n1x, n1z = -dz1 / L1, dx1 / L1
            mx, mz = n0x + n1x, n0z + n1z
            mL = math.hypot(mx, mz)
            if mL < 1e-4:
                nx, nz, scale = n0x, n0z, hw
            else:
                nx, nz = mx / mL, mz / mL
                dot = max(0.45, nx * n0x + nz * n0z)
                scale = hw / dot
        x, z = pts_xz[i]
        left_pts.append((x - nx * scale, z - nz * scale))
        right_pts.append((x + nx * scale, z + nz * scale))
    outline = left_pts + list(reversed(right_pts))
    if h_bottom is not None:
        _slab_poly(outline, h_bottom, h_top, color, side_color or color)
    else:
        _flat_poly(outline, h_top, color)


def _strip(p0, p1, width, h_bottom, height, color):
    """Oriented rectangular solid spanning p0 -> p1 in (x, z)."""
    dx = p1[0] - p0[0]
    dz = p1[1] - p0[1]
    length = math.hypot(dx, dz)
    if length < 1e-4:
        return
    ang = math.atan2(dz, dx)
    box((p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5,
        h_bottom + height * 0.5, length, width, height, color, ang)


def _paint_line(p0, p1, width, color=COL_PAINT_WHITE, h=H_PAINT):
    """Crisp flat painted line on the asphalt (zero coplanar underside)."""
    dx, dz = p1[0] - p0[0], p1[1] - p0[1]
    L = math.hypot(dx, dz)
    if L < 1e-4:
        return
    nx, nz = -dz / L * (width * 0.5), dx / L * (width * 0.5)
    _flat_poly([
        (p0[0] - nx, p0[1] - nz),
        (p1[0] - nx, p1[1] - nz),
        (p1[0] + nx, p1[1] + nz),
        (p0[0] + nx, p0[1] + nz),
    ], h, color)


def _local_pt(cx, cz, ang, u, v):
    c, s = math.cos(ang), math.sin(ang)
    return (cx + c * u - s * v, cz + s * u + c * v)


def _box_local(cx, cz, ang, u, v, h_bottom, length, width, height, color):
    """Place a box at local (u along angle, v transverse) resting at h_bottom."""
    wx, wz = _local_pt(cx, cz, ang, u, v)
    box(wx, wz, h_bottom + height * 0.5, length, width, height, color, ang)


def _railing_run(pts_xz, h_base, height=1.05, post_spacing=2.2,
                 color=COL_STEEL, mid_rail=True, rail_w=0.055, post_w=0.065):
    """Build posts + top (and optional mid) rails along a 2D polyline."""
    for i in range(len(pts_xz) - 1):
        x0, z0 = pts_xz[i]
        x1, z1 = pts_xz[i + 1]
        seg = math.hypot(x1 - x0, z1 - z0)
        if seg < 0.05:
            continue
        beam((x0, z0, h_base + height), (x1, z1, h_base + height), rail_w, color)
        if mid_rail:
            beam((x0, z0, h_base + height * 0.52),
                 (x1, z1, h_base + height * 0.52), rail_w * 0.85, color)
        n = max(1, int(round(seg / post_spacing)))
        for k in range(n + 1):
            if i > 0 and k == 0:
                continue
            t = k / n
            px = x0 + (x1 - x0) * t
            pz = z0 + (z1 - z0) * t
            beam((px, pz, h_base), (px, pz, h_base + height), post_w, color)


def _jersey_barrier_run(pts_xz, h_base, fence_height=0.0,
                        top_rail_yellow=False):
    """Tapered yellow Jersey barriers along a polyline with optional fence/rail."""
    for i in range(len(pts_xz) - 1):
        p0, p1 = pts_xz[i], pts_xz[i + 1]
        seg = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        if seg < 0.1:
            continue
        # Segmented blocks (~2.8 m each) with subtle joints
        n = max(1, int(round(seg / 2.8)))
        for k in range(n):
            t0 = (k + 0.02) / n
            t1 = (k + 0.98) / n
            a = (p0[0] + (p1[0] - p0[0]) * t0, p0[1] + (p1[1] - p0[1]) * t0)
            b = (p0[0] + (p1[0] - p0[0]) * t1, p0[1] + (p1[1] - p0[1]) * t1)
            _strip(a, b, 0.56, h_base, 0.24, COL_BARRIER_BASE)
            _strip(a, b, 0.38, h_base + 0.24, 0.32, COL_BARRIER_YELLOW)
            _strip(a, b, 0.22, h_base + 0.56, 0.28, COL_BARRIER_YELLOW)
        if top_rail_yellow:
            _railing_run([p0, p1], h_base + 0.82, height=0.62,
                         post_spacing=2.6, color=COL_RAIL_YELLOW,
                         mid_rail=True, rail_w=0.05, post_w=0.055)
        if fence_height > 0.0:
            # Chain-link fence posts, horizontal rails and crisp mesh diagonals
            h0 = h_base + 0.82
            h1 = h0 + fence_height
            beam((p0[0], p0[1], h1), (p1[0], p1[1], h1), 0.055, COL_FENCE_POST)
            beam((p0[0], p0[1], h0 + fence_height * 0.5),
                 (p1[0], p1[1], h0 + fence_height * 0.5), 0.035, COL_FENCE_POST)
            beam((p0[0], p0[1], h0 + 0.06), (p1[0], p1[1], h0 + 0.06),
                 0.035, COL_FENCE_POST)
            np = max(1, int(round(seg / 2.6)))
            for k in range(np + 1):
                t = k / np
                px = p0[0] + (p1[0] - p0[0]) * t
                pz = p0[1] + (p1[1] - p0[1]) * t
                beam((px, pz, h0), (px, pz, h1 + 0.04), 0.065, COL_FENCE_POST)
            # Subtle translucent-look diagonal mesh wires every ~1.3 m
            nm = max(2, int(round(seg / 1.3)))
            for k in range(nm):
                ta, tb = k / nm, (k + 1) / nm
                xa = p0[0] + (p1[0] - p0[0]) * ta
                za = p0[1] + (p1[1] - p0[1]) * ta
                xb = p0[0] + (p1[0] - p0[0]) * tb
                zb = p0[1] + (p1[1] - p0[1]) * tb
                beam((xa, za, h0 + 0.08), (xb, zb, h1 - 0.04), 0.018, COL_FENCE_MESH)
                beam((xb, zb, h0 + 0.08), (xa, za, h1 - 0.04), 0.018, COL_FENCE_MESH)


def _fence_run(pts_xz, h_base, height=1.85, post_spacing=2.6,
               post_color=COL_FENCE_POST, mesh_color=COL_FENCE_MESH):
    """Standalone chain-link perimeter fence."""
    for i in range(len(pts_xz) - 1):
        p0, p1 = pts_xz[i], pts_xz[i + 1]
        seg = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        if seg < 0.1:
            continue
        beam((p0[0], p0[1], h_base + height), (p1[0], p1[1], h_base + height),
             0.05, post_color)
        beam((p0[0], p0[1], h_base + height * 0.5),
             (p1[0], p1[1], h_base + height * 0.5), 0.03, post_color)
        np = max(1, int(round(seg / post_spacing)))
        for k in range(np + 1):
            t = k / np
            px = p0[0] + (p1[0] - p0[0]) * t
            pz = p0[1] + (p1[1] - p0[1]) * t
            beam((px, pz, h_base), (px, pz, h_base + height + 0.04),
                 0.06, post_color)
        nm = max(2, int(round(seg / 1.4)))
        for k in range(nm):
            ta, tb = k / nm, (k + 1) / nm
            xa = p0[0] + (p1[0] - p0[0]) * ta
            za = p0[1] + (p1[1] - p0[1]) * ta
            xb = p0[0] + (p1[0] - p0[0]) * tb
            zb = p0[1] + (p1[1] - p0[1]) * tb
            beam((xa, za, h_base + 0.10), (xb, zb, h_base + height - 0.05),
                 0.016, mesh_color)
            beam((xb, zb, h_base + 0.10), (xa, za, h_base + height - 0.05),
                 0.016, mesh_color)


# ---------------------------------------------------------------------------
# Blocky road-paint numerals (readable flat on asphalt)
# Coordinates in glyph space: gx in [0, 1] left->right, gy in [0, 1] bot->top
# ---------------------------------------------------------------------------
_DIGIT_STROKES = {
    '0': [
        ((0.15, 0.06), (0.85, 0.06)),
        ((0.85, 0.06), (0.85, 0.94)),
        ((0.85, 0.94), (0.15, 0.94)),
        ((0.15, 0.94), (0.15, 0.06)),
    ],
    '1': [
        ((0.52, 0.06), (0.52, 0.94)),
        ((0.26, 0.78), (0.52, 0.94)),
        ((0.22, 0.06), (0.82, 0.06)),
    ],
    '2': [
        ((0.14, 0.80), (0.28, 0.94)),
        ((0.28, 0.94), (0.76, 0.94)),
        ((0.76, 0.94), (0.88, 0.78)),
        ((0.88, 0.78), (0.88, 0.62)),
        ((0.88, 0.62), (0.14, 0.08)),
        ((0.14, 0.08), (0.88, 0.08)),
    ],
    '3': [
        ((0.16, 0.92), (0.84, 0.92)),
        ((0.84, 0.92), (0.84, 0.52)),
        ((0.30, 0.52), (0.84, 0.52)),
        ((0.84, 0.52), (0.84, 0.08)),
        ((0.84, 0.08), (0.16, 0.08)),
    ],
    '4': [
        ((0.72, 0.06), (0.72, 0.94)),
        ((0.72, 0.94), (0.14, 0.36)),
        ((0.14, 0.36), (0.90, 0.36)),
    ],
    '5': [
        ((0.84, 0.92), (0.18, 0.92)),
        ((0.18, 0.92), (0.18, 0.54)),
        ((0.18, 0.54), (0.82, 0.54)),
        ((0.82, 0.54), (0.82, 0.08)),
        ((0.82, 0.08), (0.16, 0.08)),
    ],
    '6': [
        ((0.82, 0.92), (0.18, 0.92)),
        ((0.18, 0.92), (0.18, 0.08)),
        ((0.18, 0.08), (0.84, 0.08)),
        ((0.84, 0.08), (0.84, 0.52)),
        ((0.84, 0.52), (0.18, 0.52)),
    ],
    '7': [
        ((0.14, 0.92), (0.86, 0.92)),
        ((0.86, 0.92), (0.36, 0.06)),
    ],
    '8': [
        ((0.16, 0.08), (0.84, 0.08)),
        ((0.84, 0.08), (0.84, 0.92)),
        ((0.84, 0.92), (0.16, 0.92)),
        ((0.16, 0.92), (0.16, 0.08)),
        ((0.16, 0.52), (0.84, 0.52)),
    ],
    '9': [
        ((0.84, 0.08), (0.84, 0.92)),
        ((0.84, 0.92), (0.16, 0.92)),
        ((0.16, 0.92), (0.16, 0.50)),
        ((0.16, 0.50), (0.84, 0.50)),
        ((0.20, 0.08), (0.84, 0.08)),
    ],
}


def _paint_number(text, cx, cz, fwd_ang, char_h=1.45, char_w=0.78,
                  stroke_w=0.17, color=COL_PAINT_WHITE, h=H_PAINT + 0.010):
    """Paint crisp flat road-stencil numerals centred at (cx, cz) facing fwd_ang."""
    fx, fz = math.cos(fwd_ang), math.sin(fwd_ang)
    rx, rz = -fz, fx  # driver's right (90 deg CW in x-east, z-south)
    gap = char_w * 0.28
    n = len(text)
    total_w = n * char_w + (n - 1) * gap
    x_start = -total_w * 0.5

    def to_world(lx, ly):
        return (cx + lx * rx + ly * fx, cz + lx * rz + ly * fz)

    stroke_idx = 0
    for idx, ch in enumerate(text):
        strokes = _DIGIT_STROKES.get(ch)
        if not strokes:
            continue
        ox = x_start + idx * (char_w + gap)
        for (x0, y0), (x1, y1) in strokes:
            p0 = to_world(ox + x0 * char_w, (y0 - 0.5) * char_h)
            p1 = to_world(ox + x1 * char_w, (y1 - 0.5) * char_h)
            dx, dz = p1[0] - p0[0], p1[1] - p0[1]
            L = math.hypot(dx, dz)
            if L < 1e-4:
                continue
            ext = stroke_w * 0.42
            ux, uz = dx / L, dz / L
            q0 = (p0[0] - ux * ext, p0[1] - uz * ext)
            q1 = (p1[0] + ux * ext, p1[1] + uz * ext)
            # Tiny 0.5 mm vertical stagger prevents coplanar z-fighting at stroke corners
            _paint_line(q0, q1, stroke_w, color, h + stroke_idx * 0.0005)
            stroke_idx += 1


def _paint_arrow(cx, cz, fwd_ang, length=3.2, head_w=1.2, shaft_w=0.34,
                 color=COL_PAINT_WHITE, h=H_PAINT + 0.008):
    """Paint a directional road arrow centred at (cx, cz) pointing fwd_ang."""
    p_tail = _local_pt(cx, cz, fwd_ang, -length * 0.5, 0.0)
    p_neck = _local_pt(cx, cz, fwd_ang, length * 0.05, 0.0)
    _paint_line(p_tail, p_neck, shaft_w, color, h)
    tip = _local_pt(cx, cz, fwd_ang, length * 0.5, 0.0)
    hl = _local_pt(cx, cz, fwd_ang, length * 0.04, -head_w * 0.5)
    hr = _local_pt(cx, cz, fwd_ang, length * 0.04, head_w * 0.5)
    _flat_poly([tip, hr, hl], h + 0.001, color)


def _paint_crosswalk(p0, p1, stripe_len=2.5, stripe_w=0.45,
                     color=COL_PAINT_WHITE, h=H_PAINT + 0.009):
    """Zebra crosswalk stripes distributed from p0 to p1."""
    dx, dz = p1[0] - p0[0], p1[1] - p0[1]
    dist = math.hypot(dx, dz)
    if dist < 0.5:
        return
    ang = math.atan2(dz, dx)
    perp = ang + math.pi * 0.5
    n = max(3, int(round(dist / (stripe_w * 2.05))))
    for i in range(n):
        t = (i + 0.5) / n
        mx = p0[0] + dx * t
        mz = p0[1] + dz * t
        a = _local_pt(mx, mz, perp, -stripe_len * 0.5, 0.0)
        b = _local_pt(mx, mz, perp, stripe_len * 0.5, 0.0)
        _paint_line(a, b, stripe_w, color, h)


# ---------------------------------------------------------------------------
# 1. Terminal Pavement, Outbound Exit Road to (65, 100), Sidewalks & Curbs
# ---------------------------------------------------------------------------
def _build_pavement():
    # Main terminal compound & apron slab (h = 3.00 .. 3.06), meeting (65, 100)
    apron_poly = [
        (-16.8, 91.8),
        (-15.2, 84.4),
        (-10.5, 81.2),
        (4.5, 74.0),
        (13.2, 68.4),
        (17.5, 70.6),
        (43.2, 89.6),
        (50.8, 92.5),
        (65.2, 95.4),
        (66.5, 101.6),
        (61.5, 104.2),
        (51.8, 108.4),
        (42.2, 114.6),
        (33.2, 124.5),
        (26.2, 125.8),
        (-4.8, 111.0),
        (-12.6, 106.4),
        (-21.8, 98.5),
    ]
    _slab_poly(apron_poly, H_LAND - 0.04, H_PAVE, COL_ASPHALT, COL_CONCRETE_DARK)

    # Slightly lighter concrete-ish asphalt tone for the staging lane compound
    lot_poly = [
        _gf_to_xz(-2.5, -0.2),
        _gf_to_xz(29.8, -0.2),
        _gf_to_xz(17.2, 27.6),
        _gf_to_xz(-10.5, 27.6),
        _gf_to_xz(-14.6, 19.8),
    ]
    _flat_poly(lot_poly, H_PAVE + 0.004, COL_ASPHALT_APRON)

    # Smooth non-overlapping outbound exit road ribbon curving to junction (65, 100)
    exit_pts = [
        (-16.0, 88.4), (-9.2, 92.6), (3.5, 101.4), (13.0, 107.2),
        (21.8, 112.4), (30.2, 113.6), (41.5, 110.5), (53.2, 105.8),
        (64.5, 99.8),
    ]
    _ribbon_poly(exit_pts, 6.2, H_PAVE + 0.007, COL_ASPHALT_DARK)

    # Entry road flare from junction (65, 100) into rear apron
    _ribbon_poly([(64.2, 98.0), (55.5, 97.4), (48.0, 98.5)], 5.4,
                 H_PAVE + 0.005, COL_ASPHALT_DARK)

    # South wharf paved access spur stopping cleanly at timber trestle abutment
    _ribbon_poly([(41.5, 113.8), (36.0, 128.1)], 5.0, H_PAVE + 0.003,
                 COL_ASPHALT_DARK, h_bottom=H_LAND - 0.04, side_color=COL_CONCRETE_DARK)

    # Paved footpath connecting NE terminal crosswalk cleanly to North Pier root
    _ribbon_poly([(49.5, 90.0), (44.0, 83.2), (36.5, 76.2)], 3.0, H_PAVE + 0.002,
                 COL_CONCRETE_DARK, h_bottom=H_LAND - 0.02, side_color=COL_CURB)

    # Perimeter concrete pedestrian walkway along SW seawall & buildings
    walkway_pts = [
        (-16.4, 92.6), (-21.2, 98.4), (-12.7, 106.0), (-4.2, 111.1),
        (22.8, 125.0), (27.0, 125.8), (30.8, 124.2), (36.8, 117.4),
    ]
    _ribbon_poly(walkway_pts, 2.0, H_SIDEWALK, COL_CONCRETE,
                 h_bottom=H_PAVE, side_color=COL_CURB)

    # Seawall concrete edge curb along NW apron edge
    _ribbon_poly([(-15.0, 84.5), (-10.3, 81.2), (4.6, 74.1), (13.2, 68.5)],
                 0.45, H_PAVE + 0.16, COL_CURB, h_bottom=H_LAND, side_color=COL_CONCRETE_DARK)


# ---------------------------------------------------------------------------
# 2. 11 Numbered Staging Lanes, Stop Bars, Numerals, Crosswalks & Arrows
# ---------------------------------------------------------------------------
def _build_lanes_and_markings():
    lang = _lane_angle()

    # Lane divider stripes (12 boundary lines for 11 lanes)
    for idx, (num, rear_m, front_m, yc, hw) in enumerate(_LANES):
        # SW border of each lane
        p0 = _gf_to_xz(rear_m, yc - hw)
        p1 = _gf_to_xz(front_m, yc - hw)
        _paint_line(p0, p1, 0.14)
        # NE outer border on lane 11
        if idx == len(_LANES) - 1:
            q0 = _gf_to_xz(rear_m, yc + hw)
            q1 = _gf_to_xz(front_m, yc + hw)
            _paint_line(q0, q1, 0.14)

        # Front staggered stop bar across lane width
        sb0 = _gf_to_xz(front_m, yc - hw + 0.08)
        sb1 = _gf_to_xz(front_m, yc + hw - 0.08)
        _paint_line(sb0, sb1, 0.44, COL_PAINT_WHITE, H_PAINT + 0.003)

        # Rear entry boundary bar (on L09-L11 where lanes square off)
        if num >= 9:
            rb0 = _gf_to_xz(rear_m, yc - hw)
            rb1 = _gf_to_xz(rear_m, yc + hw)
            _paint_line(rb0, rb1, 0.16, COL_PAINT_WHITE, H_PAINT + 0.003)

        # Readable bold painted lane numeral near REAR entry (like real FUL lot)
        num_rear_x = rear_m + 3.6
        nx, nz = _gf_to_xz(num_rear_x, yc)
        two_digit = num >= 10
        _paint_number(
            str(num), nx, nz, lang,
            char_h=1.60,
            char_w=0.64 if two_digit else 0.84,
            stroke_w=0.17 if two_digit else 0.19,
        )

        # Secondary painted lane numeral near FRONT stop bar
        num_front_x = front_m - 2.3
        fx, fz = _gf_to_xz(num_front_x, yc)
        _paint_number(
            str(num), fx, fz, lang,
            char_h=0.98,
            char_w=0.44 if two_digit else 0.58,
            stroke_w=0.13,
        )

    # Continuous diagonal rear compound line tying L01..L08 tails cleanly
    _paint_line(_gf_to_xz(-0.903, 0.0), _gf_to_xz(-13.398, 19.787),
                0.18, COL_PAINT_WHITE, H_PAINT + 0.004)

    # White solid edge line along outbound road SW shoulder (single mitered ribbon)
    sw_edge = [
        (-11.0, 96.4), (1.0, 104.0), (16.5, 113.5), (27.5, 116.5),
        (39.0, 113.4), (53.5, 107.8), (62.5, 103.2),
    ]
    _ribbon_poly(sw_edge, 0.15, H_PAINT + 0.004, COL_PAINT_WHITE)

    # Yellow centerline dividing entry vs exit approaching junction (65, 100)
    _ribbon_poly([(46.5, 104.8), (55.5, 101.4), (61.5, 99.4)],
                 0.14, H_PAINT + 0.005, COL_PAINT_YELLOW)

    # Angled visitor parking stalls along SW sidewalk (visible in aerial)
    stall_base = [(4.0, 112.0), (9.0, 114.6), (14.0, 117.2),
                  (19.0, 119.8), (24.0, 122.4)]
    for sx, sz in stall_base:
        _paint_line((sx, sz), (sx + 1.8, sz - 4.2), 0.12, COL_PAINT_WHITE, H_PAINT + 0.002)

    # Crosswalk 1: across SW outbound lane (calibrated xwalk_1..3 GCPs)
    _paint_crosswalk((56.7, 99.1), (60.4, 106.7), h=3.091)
    _paint_crosswalk((6.0, 99.1), (1.4, 103.7), stripe_len=2.6, stripe_w=0.42)

    # Crosswalk 2: at NE terminal entry across footpath to North Pier
    _paint_crosswalk((45.5, 90.2), (50.5, 86.2), stripe_len=2.2, stripe_w=0.40)

    # Directional exit arrows on outbound road
    _paint_arrow(-5.0, 95.8, math.atan2(6.0, 9.2), length=3.0)
    _paint_arrow(14.5, 108.5, math.atan2(5.2, 8.8), length=3.2)
    _paint_arrow(38.0, 111.5, math.atan2(-3.2, 10.0), length=3.2)

    # Ramp boarding guide arrow in front of L01-L03
    _paint_arrow(-8.5, 86.2, math.atan2(-2.2, -10.0), length=3.4)


# ---------------------------------------------------------------------------
# 3. Yellow Jersey Barriers, Railings, Chain-Link Fences, Bollards & Signs
# ---------------------------------------------------------------------------
def _build_barriers_and_fences():
    # SW barrier separating Lane 1 from outbound road (with crosswalk gap!)
    # NW section: from L01 front back to crosswalk
    sw_nw = [_gf_to_xz(27.5, -0.35), _gf_to_xz(19.5, -0.35)]
    _jersey_barrier_run(sw_nw, H_PAVE, top_rail_yellow=True)
    # SE section: from crosswalk to rear of L01 and curving around entry corner
    sw_se = [
        _gf_to_xz(15.2, -0.35),
        _gf_to_xz(0.2, -0.35),
        (25.0, 109.6),
        (30.5, 110.2),
        (36.0, 108.6),
    ]
    _jersey_barrier_run(sw_se, H_PAVE, top_rail_yellow=True)

    # SE foreground barrier + black chain-link fence along entry side of lot
    # Leaves vehicle entry throat open near (46..51, 93..98)
    se_fence = [
        (37.0, 108.2),
        (46.0, 104.2),
        (51.8, 101.6),
    ]
    _jersey_barrier_run(se_fence, H_PAVE, fence_height=1.55)

    # NE seawall barrier + chain-link fence alongside Lane 11 & North Pier
    ne_fence = [
        (44.2, 90.6),
        (25.2, 76.8),
        (14.0, 69.2),
    ]
    _jersey_barrier_run(ne_fence, H_PAVE, fence_height=1.65)

    # NW seawall chain-link fence from North shed around to ramp throat
    _fence_run([(13.5, 69.0), (4.5, 74.2), (-9.8, 81.2), (-14.5, 84.4)],
               H_PAVE, height=1.75)

    # SW seawall safety railing along pedestrian waterfront promenade
    _railing_run(
        [(-17.4, 92.4), (-22.0, 98.6), (-13.0, 106.4), (-4.5, 111.5),
         (22.5, 125.6), (28.0, 126.4), (32.2, 124.0)],
        H_SIDEWALK, height=1.05, post_spacing=2.4, color=COL_STEEL_DARK,
    )

    # Fixed orange safety bollard at NW tip of SW barrier (seen in BCF front cam)
    bx, bz = _gf_to_xz(28.0, -0.35)
    cone(bx, bz, H_PAVE, 0.14, 0.12, 0.95, COL_CONE_ORANGE, sides=10)
    cone(bx, bz, H_PAVE + 0.65, 0.13, 0.125, 0.16, COL_PAINT_WHITE, sides=10)

    # Fixed rear apron bollards at L08-L09
    for lx, ly in [(-13.6, 19.6), (-11.6, 20.1), (-9.6, 20.6)]:
        px, pz = _gf_to_xz(lx, ly)
        cone(px, pz, H_PAVE, 0.11, 0.09, 0.85, COL_CONE_ORANGE, sides=8)
        cone(px, pz, H_PAVE + 0.58, 0.10, 0.095, 0.14, COL_PAINT_WHITE, sides=8)

    # Movable orange traffic cones near L11 (afternoon crew lane delineators)
    for lx, ly in [(-9.5, 25.0), (-9.5, 26.2), (-9.5, 27.1)]:
        px, pz = _gf_to_xz(lx, ly)
        box(px, pz, H_PAVE + 0.025, 0.36, 0.36, 0.05, COL_RUBBER)
        cone(px, pz, H_PAVE + 0.05, 0.14, 0.035, 0.68, COL_CONE_ORANGE, sides=8)
        cone(px, pz, H_PAVE + 0.42, 0.09, 0.065, 0.15, COL_PAINT_WHITE, sides=8)

    # Terminal signs: BC Ferries blue info board at NE entry + warning sign on SE fence
    _build_sign_post(48.8, 92.8, H_PAVE, math.radians(-145), 1.6, 1.1, COL_BCF_BLUE)
    _build_sign_post(43.5, 105.0, H_PAVE, math.radians(-115), 0.75, 0.75, COL_SIGN_RED)
    _build_sign_post(23.5, 109.2, H_PAVE, math.radians(-145), 0.85, 0.65, COL_BCF_BLUE)
    # Crosswalk pedestrian sign on SW divider
    _build_sign_post(7.0, 97.6, H_PAVE, math.radians(-145), 0.65, 0.65, COL_PAINT_WHITE)


def _build_sign_post(x, z, h_base, angle, board_w, board_h, board_color):
    pole_h = 2.4
    beam((x, z, h_base), (x, z, h_base + pole_h), 0.07, COL_GALV)
    box(x, z, h_base + pole_h - board_h * 0.4, 0.06, board_w, board_h,
        board_color, angle)
    # Crisp white lettering band on sign
    c, s = math.cos(angle), math.sin(angle)
    box(x + c * 0.036, z + s * 0.036, h_base + pole_h - board_h * 0.32,
        0.015, board_w * 0.76, board_h * 0.16, COL_PAINT_WHITE, angle)
    box(x + c * 0.036, z + s * 0.036, h_base + pole_h - board_h * 0.56,
        0.015, board_w * 0.56, board_h * 0.12, COL_PAINT_WHITE, angle)


# ---------------------------------------------------------------------------
# 4. Terminal Buildings & Passenger Waiting Shelter
# ---------------------------------------------------------------------------
def _build_gabled_roof(cx, cz, ang, length, width, h_eave, ridge_h,
                       overhang, roof_color, gable_color):
    """Build a crisp pitched gabled roof with eaves and gable-end triangles."""
    hl = length * 0.5 + overhang
    hw = width * 0.5 + overhang
    l_in = length * 0.5
    w_in = width * 0.5

    def p(u, v, h):
        wx, wz = _local_pt(cx, cz, ang, u, v)
        return (wx, wz, h)

    # Two roof slopes (with thickness via soffit underside + fascia)
    e1 = p(-hl, -hw, h_eave)
    e2 = p(hl, -hw, h_eave)
    e3 = p(hl, hw, h_eave)
    e4 = p(-hl, hw, h_eave)
    r1 = p(-hl, 0.0, h_eave + ridge_h)
    r2 = p(hl, 0.0, h_eave + ridge_h)

    poly([e1, e2, r2, r1], roof_color)
    poly([r1, r2, e3, e4], roof_color)
    # Ridge cap beam
    beam(r1, r2, 0.14, COL_ROOF_DARK)
    # Eave fascia beams
    beam(e1, e2, 0.14, COL_ROOF_DARK)
    beam(e4, e3, 0.14, COL_ROOF_DARK)
    beam(e1, r1, 0.12, COL_ROOF_DARK)
    beam(e4, r1, 0.12, COL_ROOF_DARK)
    beam(e2, r2, 0.12, COL_ROOF_DARK)
    beam(e3, r2, 0.12, COL_ROOF_DARK)

    # Gable end triangular walls
    g1a, g1b, g1t = p(-l_in, -w_in, h_eave), p(-l_in, w_in, h_eave), p(-l_in, 0.0, h_eave + ridge_h - 0.05)
    g2a, g2b, g2t = p(l_in, -w_in, h_eave), p(l_in, w_in, h_eave), p(l_in, 0.0, h_eave + ridge_h - 0.05)
    poly([g1a, g1b, g1t], gable_color)
    poly([g2a, g2t, g2b], gable_color)


def _build_terminal_buildings():
    # A. Main Terminal Waiting Room & Washroom Building (OSM 346608076)
    # Footprint corners: (-15.87,94.03), (-8.60,100.48), (-12.29,104.62), (-19.56,98.17)
    cx, cz = -14.08, 99.32
    ang = math.atan2(100.48 - 94.03, -8.60 - (-15.87))  # ~41.6 deg SE
    L, W, wall_h = 9.5, 5.2, 3.15
    h0 = H_SIDEWALK

    # Foundation plinth
    _box_local(cx, cz, ang, 0.0, 0.0, H_PAVE, L + 0.35, W + 0.35, 0.24, COL_CONCRETE_DARK)
    # Main white siding body
    _box_local(cx, cz, ang, 0.0, 0.0, h0, L, W, wall_h, COL_WALL_WHITE)
    # BC Ferries blue fascia band near roofline
    _box_local(cx, cz, ang, 0.0, 0.0, h0 + wall_h - 0.28, L + 0.08, W + 0.08, 0.26, COL_BCF_BLUE)
    # Gabled dark slate roof with sheltered porch overhang on compound-facing side (-v)
    _build_gabled_roof(cx, cz, ang, L, W + 0.6, h0 + wall_h, 1.65, 0.65,
                       COL_ROOF_SLATE, COL_WALL_WHITE)

    # Compound-facing (-v) BC Ferries royal blue washroom doors & glazed windows
    for u_door in (-2.5, 1.8):
        _box_local(cx, cz, ang, u_door, -W * 0.5 - 0.03, h0 + 0.02,
                   1.05, 0.08, 2.15, COL_BCF_BLUE)
        _box_local(cx, cz, ang, u_door, -W * 0.5 - 0.05, h0 + 1.35,
                   0.58, 0.06, 0.62, COL_GLASS)
    for u_win in (-0.4, 3.5):
        _box_local(cx, cz, ang, u_win, -W * 0.5 - 0.03, h0 + 1.05,
                   1.65, 0.08, 1.20, COL_WINDOW_FRAME)
        _box_local(cx, cz, ang, u_win, -W * 0.5 - 0.05, h0 + 1.12,
                   1.48, 0.06, 1.04, COL_GLASS)
    # Seaward-facing (+v) windows
    for u_win in (-2.8, 0.0, 2.8):
        _box_local(cx, cz, ang, u_win, W * 0.5 + 0.03, h0 + 1.10,
                   1.55, 0.08, 1.15, COL_GLASS)

    # Porch canopy posts & outdoor waiting bench along compound side
    for u_post in (-4.4, -1.4, 1.6, 4.4):
        px, pz = _local_pt(cx, cz, ang, u_post, -W * 0.5 - 0.75)
        beam((px, pz, h0), (px, pz, h0 + wall_h), 0.12, COL_STEEL_LIGHT)
    # Wooden passenger bench under eaves
    _box_local(cx, cz, ang, -0.3, -W * 0.5 - 0.45, h0 + 0.42, 2.2, 0.48, 0.08, COL_WOOD_BENCH)
    _box_local(cx, cz, ang, -0.3, -W * 0.5 - 0.24, h0 + 0.68, 2.2, 0.07, 0.36, COL_WOOD_BENCH)
    for u_leg in (-1.15, 0.55):
        _box_local(cx, cz, ang, u_leg, -W * 0.5 - 0.45, h0, 0.10, 0.44, 0.42, COL_STEEL_DARK)

    # B. White Modular Passenger Waiting Shelter Annex (SE of main building)
    ax, az = -7.6, 102.6
    a_ang = math.radians(33.0)
    aL, aW, aH = 6.8, 3.0, 2.95
    _box_local(ax, az, a_ang, 0.0, 0.0, H_PAVE, aL + 0.25, aW + 0.25, 0.20, COL_CONCRETE_DARK)
    _box_local(ax, az, a_ang, 0.0, 0.0, h0, aL, aW, aH, COL_WALL_WHITE)
    # Low-pitched dark roof + trim parapet
    _box_local(ax, az, a_ang, 0.0, 0.0, h0 + aH, aL + 0.35, aW + 0.35, 0.22, COL_ROOF_DARK)
    _build_gabled_roof(ax, az, a_ang, aL, aW, h0 + aH + 0.18, 0.55, 0.25,
                       COL_ROOF_SLATE, COL_WALL_WHITE)
    # Modular panel seams + large windows facing compound (-v)
    for u_win in (-2.0, 0.0, 2.0):
        _box_local(ax, az, a_ang, u_win, -aW * 0.5 - 0.03, h0 + 1.0,
                   1.45, 0.07, 1.25, COL_WINDOW_FRAME)
        _box_local(ax, az, a_ang, u_win, -aW * 0.5 - 0.05, h0 + 1.07,
                   1.30, 0.06, 1.10, COL_GLASS)
    _box_local(ax, az, a_ang, 0.0, -aW * 0.5 - 0.04, h0 + aH - 0.28,
               aL * 0.92, 0.06, 0.22, COL_BCF_BLUE)

    # C. Small Ticket / Attendant Booth (OSM 1134374994)
    # Corners: (-2.08,108.28), (1.84,110.20), (0.72,112.45), (-3.20,110.52)
    kx, kz = -0.68, 110.36
    k_ang = math.atan2(110.20 - 108.28, 1.84 - (-2.08))  # ~26.1 deg
    kL, kW, kH = 4.25, 2.45, 2.75
    _box_local(kx, kz, k_ang, 0.0, 0.0, H_PAVE, kL + 0.22, kW + 0.22, 0.18, COL_CONCRETE_DARK)
    _box_local(kx, kz, k_ang, 0.0, 0.0, h0, kL, kW, kH, COL_WALL_WHITE)
    _box_local(kx, kz, k_ang, 0.0, 0.0, h0, kL + 0.05, kW + 0.05, 0.72, COL_BCF_BLUE)
    # Corner glazing wrap-around
    _box_local(kx, kz, k_ang, 0.0, -kW * 0.5 - 0.03, h0 + 1.12, kL * 0.78, 0.06, 1.12, COL_GLASS)
    _box_local(kx, kz, k_ang, -kL * 0.5 - 0.03, 0.0, h0 + 1.12, 0.06, kW * 0.65, 1.12, COL_GLASS)
    _box_local(kx, kz, k_ang, kL * 0.5 + 0.03, 0.0, h0 + 1.12, 0.06, kW * 0.65, 1.12, COL_GLASS)
    # Overhanging dark flat/low-pitched roof
    _box_local(kx, kz, k_ang, 0.0, 0.0, h0 + kH, kL + 0.65, kW + 0.65, 0.24, COL_ROOF_DARK)
    _box_local(kx, kz, k_ang, 0.0, 0.0, h0 + kH + 0.24, kL + 0.25, kW + 0.25, 0.16, COL_ROOF_SLATE)

    # D. North Utility / Maintenance Shed (at NW corner by North Pier, clear of tree at (9,70))
    sx, sz = 13.4, 71.2
    s_ang = math.radians(35.5)
    sL, sW, sH = 4.2, 2.6, 2.55
    _box_local(sx, sz, s_ang, 0.0, 0.0, H_PAVE, sL, sW, sH, COL_WALL_SHED)
    _build_gabled_roof(sx, sz, s_ang, sL, sW, H_PAVE + sH, 0.85, 0.30,
                       COL_ROOF_DARK, COL_WALL_SHED)
    _box_local(sx, sz, s_ang, 0.0, sW * 0.5 + 0.03, H_PAVE + 0.02, 1.4, 0.06, 2.0, COL_ROOF_DARK)
    # Two bright yellow utility/sand bins beside north shed (visible in HD cam)
    _box_local(sx, sz, s_ang, -2.9, 0.4, H_PAVE, 1.15, 0.85, 0.95, COL_BARRIER_YELLOW)
    _box_local(sx, sz, s_ang, -2.9, -0.65, H_PAVE, 1.05, 0.80, 0.90, COL_BARRIER_YELLOW)


# ---------------------------------------------------------------------------
# 5. Boarding Ramp (Transfer Span), Lift Towers, Wingwalls & Berth Dolphins
# ---------------------------------------------------------------------------
def _build_piling_cluster(cx, cz, radius, count, h_bot=-2.2, h_top=3.4,
                          piling_r=0.22):
    """Cluster of driven steel/creosote marine pilings."""
    cone(cx, cz, h_bot, piling_r, piling_r * 0.95, h_top - h_bot, COL_PILING, sides=8)
    for i in range(count):
        a = math.tau * i / count
        px = cx + radius * math.cos(a)
        pz = cz + radius * math.sin(a)
        cone(px, pz, h_bot, piling_r, piling_r * 0.92, h_top - h_bot, COL_PILING, sides=8)


def _build_lift_pier(poly_pts, h_deck=3.45):
    """Heavy concrete/timber lift pier & wingwall on pilings with rubber fenders."""
    _slab_poly(poly_pts, h_deck - 0.65, h_deck, COL_CONCRETE_DARK, COL_STEEL_DARK)
    # Driven pilings along perimeter and interior
    cx = sum(p[0] for p in poly_pts) / len(poly_pts)
    cz = sum(p[1] for p in poly_pts) / len(poly_pts)
    for px, pz in poly_pts:
        ix = px + (cx - px) * 0.18
        iz = pz + (cz - pz) * 0.18
        cone(ix, iz, -2.5, 0.28, 0.26, h_deck + 2.3, COL_PILING, sides=8)
    _build_piling_cluster(cx, cz, 2.2, 6, h_bot=-2.5, h_top=h_deck - 0.4, piling_r=0.28)
    # Perimeter timber/steel bullrail & railing on non-berth edges
    _railing_run(poly_pts + [poly_pts[0]], h_deck, height=1.0,
                 post_spacing=2.6, color=COL_GALV, mid_rail=True)


def _build_ramp_and_dolphins():
    # A. Vehicle Transfer Span (Boarding Ramp): (-16.2, 88.0) -> (-47.4, 81.5)
    r0 = (-16.2, 88.0)
    r1 = (-47.4, 81.5)
    rdx, rdz = r1[0] - r0[0], r1[1] - r0[1]
    rlen = math.hypot(rdx, rdz)
    rang = math.atan2(rdz, rdx)  # ~ -168.2 deg (WNW)
    rcx, rcz = (r0[0] + r1[0]) * 0.5, (r0[1] + r1[1]) * 0.5
    h_ramp_shore = H_PAVE
    h_ramp_sea = 2.65  # slight tidal ramp slope toward ferry deck

    # Sloped ramp roadway deck (built with sloped quads so it tilts cleanly!)
    road_hw = 2.95
    girder_off = 3.25

    def rpt(t, lateral, dh=0.0):
        bx = r0[0] + rdx * t
        bz = r0[1] + rdz * t
        # lateral > 0 is right (+v = north side of ramp!)
        nx, nz = -math.sin(rang), math.cos(rang)
        h = h_ramp_shore + (h_ramp_sea - h_ramp_shore) * t + dh
        return (bx + nx * lateral, bz + nz * lateral, h)

    # Top roadway asphalt/steel surface + underside
    poly([rpt(0, -road_hw), rpt(1, -road_hw), rpt(1, road_hw), rpt(0, road_hw)],
         COL_ASPHALT_DARK)
    poly([rpt(0, -road_hw, -0.55), rpt(0, road_hw, -0.55),
          rpt(1, road_hw, -0.55), rpt(1, -road_hw, -0.55)], COL_STEEL_DARK)
    # Grating panels and steel curbs, as seen from the arriving ferry.
    with surface('steel'):
        for j in range(1,64):
            t=j/65
            beam(rpt(t,-road_hw,.002),rpt(t,road_hw,.002),.025,'#595655')
        for side in (-1,1):
            lat=side*girder_off
            beam(rpt(0,lat,-.20),rpt(1,lat,-.20),.48,COL_STEEL_DARK)
            beam(rpt(0,lat,-.01),rpt(1,lat,-.01),.38,COL_STEEL)
            for k in range(16):
                t=k/15
                beam(rpt(t,lat,-.4),rpt(t,lat,1.16),.077,COL_STEEL_LIGHT)
            for height in (.62,1.13):
                beam(rpt(0,lat,height),rpt(.90,lat,height),.068,'#e8e7dc')
                beam(rpt(.90,lat,height),rpt(1,lat,height),.075,'#bb3733')
    for side in (-1,1):
        beam(rpt(0,side*road_hw,.08),rpt(1,side*road_hw,.08),.19,'#f8c736')

    # Concrete shore abutment hinge wall at (-16.2, 88.0)
    box(r0[0] + 0.4, r0[1] - 0.1, H_PAVE - 0.7, 1.6, 8.2, 1.5, COL_CONCRETE_DARK, rang)

    # Seaward articulated steel apron finger flaps at (-47.4, 81.5)
    for i in range(10):
        lat=(i-4.5)*.59
        a = rpt(0.98, lat, 0.0)
        b = rpt(1.06, lat, -0.16)
        _sloped_deck((a[0], a[1]), a[2], (b[0], b[1]), b[2], .574, .12, '#695f55' if i%3 else '#836e5e')
        beam(rpt(.98,lat-.275,.01),rpt(.98,lat+.275,.01),.082,COL_STEEL_DARK)

    # B. Steel Passenger Walkway along south side of ramp (OSM 346608099)
    walk_pts = [
        (-16.5, 92.4), (-18.5, 91.8), (-35.6, 88.1), (-38.7, 85.8), (-44.8, 84.3)
    ]
    for i in range(len(walk_pts) - 1):
        p0, p1 = walk_pts[i], walk_pts[i + 1]
        h0 = 3.18 - 0.08 * i
        h1 = 3.18 - 0.08 * (i + 1)
        _sloped_deck(p0, h0, p1, h1, 1.65, 0.18, COL_GALV, COL_STEEL_DARK)
        # Side truss rails on both sides of walkway
        dx, dz = p1[0] - p0[0], p1[1] - p0[1]
        L = math.hypot(dx, dz)
        if L > 0.1:
            nx, nz = -dz / L * 0.80, dx / L * 0.80
            for s in (-1, 1):
                beam((p0[0] + nx * s, p0[1] + nz * s, h0 + 1.10),
                     (p1[0] + nx * s, p1[1] + nz * s, h1 + 1.10), 0.06, COL_STEEL_LIGHT)
                beam((p0[0] + nx * s, p0[1] + nz * s, h0 + 0.55),
                     (p1[0] + nx * s, p1[1] + nz * s, h1 + 0.55), 0.045, COL_STEEL)
                npost = max(2, int(round(L / 2.2)))
                for k in range(npost + 1):
                    t = k / npost
                    px = p0[0] + dx * t + nx * s
                    pz = p0[1] + dz * t + nz * s
                    ph = h0 + (h1 - h0) * t
                    beam((px, pz, ph), (px, pz, ph + 1.12), 0.055, COL_STEEL_LIGHT)
        # Support bents down to seabed under walkway
        if i >= 1:
            cone(p1[0], p1[1], -2.2, 0.18, 0.16, h1 + 2.2, COL_PILING, sides=8)

    # C. Twin Lift Piers / Wingwalls (OSM 1134374991 north & 1134374992 south)
    north_pier = [
        (-45.5, 77.7), (-35.5, 80.2), (-34.1, 74.5), (-40.0, 73.0),
        (-40.9, 72.2), (-40.0, 71.2), (-45.0, 66.2), (-51.0, 72.2),
    ]
    south_pier = [
        (-47.2, 85.8), (-43.5, 86.7), (-37.4, 88.6), (-38.8, 94.5),
        (-46.2, 92.8), (-52.2, 94.7), (-54.3, 88.1),
    ]
    _build_lift_pier(north_pier, h_deck=3.45)
    _build_lift_pier(south_pier, h_deck=3.45)

    # Heavy black rubber & timber wingwall berth fenders facing seaward
    beam((-51.0, 72.2, 2.2), (-45.5, 77.7, 2.2), 0.75, COL_RUBBER)
    beam((-51.0, 72.2, 1.1), (-45.5, 77.7, 1.1), 0.75, COL_RUBBER)
    beam((-54.3, 88.1, 2.2), (-47.2, 85.8, 2.2), 0.75, COL_RUBBER)
    beam((-54.3, 88.1, 1.1), (-47.2, 85.8, 1.1), 0.75, COL_RUBBER)

    # D. Twin Overhead Steel Lift Gantry Towers & Cross-Bridge straddling ramp
    t_north = (-41.5, 77.8)
    t_south = (-43.3, 86.6)
    h_tower_base = 3.40
    h_tower_top = 13.40
    t_ang = rang

    for tx, tz in (t_north, t_south):
        # 4 corner steel H-columns per tower (1.5m x 1.5m footprint)
        corners = [
            _local_pt(tx, tz, t_ang, -0.75, -0.75),
            _local_pt(tx, tz, t_ang, 0.75, -0.75),
            _local_pt(tx, tz, t_ang, 0.75, 0.75),
            _local_pt(tx, tz, t_ang, -0.75, 0.75),
        ]
        for cx0, cz0 in corners:
            beam((cx0, cz0, h_tower_base), (cx0, cz0, h_tower_top), 0.24, COL_STEEL_LIGHT)
            box(cx0,cz0,h_tower_base+.09,.47,.47,.18,COL_STEEL_DARK,t_ang)
        # Fixed maintenance ladder and adjustable straps at each lift point.
        with surface('steel'):
            for v in (-.27,.27):
                _box_local(tx,tz,t_ang,.88,v,3.5,.06,.06,9.7,COL_STEEL)
            for j in range(32):
                _box_local(tx,tz,t_ang,.88,0,3.64+j*.3,.05,.54,.044,COL_STEEL_LIGHT)
            for y in (6.8,10.,13.12):
                _box_local(tx,tz,t_ang,0,0,y,1.89,1.89,.12,COL_STEEL_DARK)
        # Horizontal girts and X-bracing at 3 levels
        levels = [3.6, 6.8, 10.0, 13.1]
        for h_lv in levels:
            for j in range(4):
                a, b = corners[j], corners[(j + 1) % 4]
                beam((a[0], a[1], h_lv), (b[0], b[1], h_lv), 0.14, COL_STEEL_LIGHT)
        for li in range(len(levels) - 1):
            ha, hb = levels[li], levels[li + 1]
            for j in range(4):
                a, b = corners[j], corners[(j + 1) % 4]
                beam((a[0], a[1], ha), (b[0], b[1], hb), 0.08, COL_STEEL)
        # Counterweight housing / pulley head at top of tower
        box(tx, tz, h_tower_top + 0.45, 2.2, 2.1, 0.9, COL_STEEL, t_ang)
        # Vertical hydraulic / suspension cables down to ramp girder
        beam((tx, tz, h_tower_top), (tx, tz, 3.2), 0.09, COL_STEEL_DARK)

    # Overhead gantry cross-truss bridging north & south towers
    for dh in (11.8, 13.2):
        for off in (-0.65, 0.65):
            a = _local_pt(t_north[0], t_north[1], t_ang, off, 0.0)
            b = _local_pt(t_south[0], t_south[1], t_ang, off, 0.0)
            beam((a[0], a[1], dh), (b[0], b[1], dh), 0.20, COL_STEEL_LIGHT)
    # Cross-gantry machinery box & overhead traffic signals (red / green)
    gmx, gmz = (t_north[0] + t_south[0]) * 0.5, (t_north[1] + t_south[1]) * 0.5
    box(gmx, gmz, 12.6, 1.5, 2.8, 1.1, COL_STEEL, t_ang)
    with surface('steel'):
        # Housing ribs, access door and suspension for the signal heads.
        for side in (-1,1):
            for j in range(6):
                _box_local(gmx,gmz,t_ang,.76*side,0,12.34+j*.11,.05,1.94,.039,COL_STEEL_DARK)
            _box_local(gmx,gmz,t_ang,.76*side,1.18,12.08,.055,.28,.99,'#d6b256')
        for j in range(8):
            a=_local_pt(gmx,gmz,t_ang,.65,-3.6+j*.9)
            b=_local_pt(gmx,gmz,t_ang,.65,-3.6+(j+1)*.9)
            beam((*a,11.8+(j%2)*1.4),(*b,13.2-(j%2)*1.4),.085,COL_STEEL)
        beam((gmx+.9,gmz-.8,9.95),(gmx+.9,gmz-.8,11.86),.095,COL_STEEL_DARK)
    # Traffic signal heads facing the staging compound (+east)
    box(gmx + 0.9, gmz - 0.8, 9.6, 0.35, 0.42, 0.95, COL_RUBBER, t_ang)
    box(gmx + 1.08, gmz - 0.8, 9.85, 0.08, 0.24, 0.24, COL_SIGN_RED, t_ang)
    box(gmx + 1.08, gmz - 0.8, 9.38, 0.08, 0.24, 0.24, COL_SIGNAL_GREEN, t_ang)

    # E. Operator Control Cabin on south lift pier (OSM 1134374993)
    ocx, ocz = -41.8, 86.7
    _box_local(ocx, ocz, rang, 0.0, 0.0, 3.45, 2.1, 1.7, 2.55, COL_WALL_WHITE)
    _box_local(ocx, ocz, rang, 0.0, 0.0, 4.55, 2.18, 1.78, 1.05, COL_GLASS)
    _box_local(ocx, ocz, rang, 0.0, 0.0, 6.00, 2.45, 2.05, 0.22, COL_ROOF_DARK)

    # F. Long Berth Dolphin Row & Steel Catwalks (OSM 1134374995)
    h_cat = 3.75
    catwalk_main = [
        (-14.2, 79.3),  # shore access from NW corner of compound
        (-20.8, 68.5),  # junction platform
        (-44.0, 64.8),  # past north lift pier
        (-55.8, 62.9),  # dolphin D2
        (-72.6, 60.4),  # dolphin D3
        (-85.5, 57.6),  # dolphin D4
        (-103.2, 52.6), # outer dolphin D5
    ]
    for i in range(len(catwalk_main) - 1):
        p0, p1 = catwalk_main[i], catwalk_main[i + 1]
        h0 = H_PAVE + 0.15 if i == 0 else h_cat
        h1 = h_cat
        _sloped_deck(p0, h0, p1, h1, 1.35, 0.18, COL_GALV, COL_STEEL_DARK)
        # Side handrails along catwalk
        dx, dz = p1[0] - p0[0], p1[1] - p0[1]
        L = math.hypot(dx, dz)
        nx, nz = -dz / L * 0.65, dx / L * 0.65
        for s in (-1, 1):
            beam((p0[0] + nx * s, p0[1] + nz * s, h0 + 1.05),
                 (p1[0] + nx * s, p1[1] + nz * s, h1 + 1.05), 0.055, COL_STEEL_LIGHT)
            beam((p0[0] + nx * s, p0[1] + nz * s, h0 + 0.55),
                 (p1[0] + nx * s, p1[1] + nz * s, h1 + 0.55), 0.04, COL_STEEL)
            np = max(2, int(round(L / 2.8)))
            for k in range(np + 1):
                t = k / np
                px = p0[0] + dx * t + nx * s
                pz = p0[1] + dz * t + nz * s
                ph = h0 + (h1 - h0) * t
                beam((px, pz, ph), (px, pz, ph + 1.08), 0.05, COL_STEEL_LIGHT)

    # Diagonal spur catwalk from (-21.0, 66.2) to inner bow mooring dolphin (-33.0, 56.7)
    _sloped_deck((-21.0, 66.2), h_cat, (-33.0, 56.7), h_cat, 1.15, 0.16,
                 COL_GALV, COL_STEEL_DARK)
    _railing_run([(-21.0, 66.8), (-33.0, 57.3)], h_cat, height=1.0,
                 post_spacing=2.6, color=COL_STEEL_LIGHT)
    _railing_run([(-21.0, 65.6), (-33.0, 56.1)], h_cat, height=1.0,
                 post_spacing=2.6, color=COL_STEEL_LIGHT)
    # Junction platform support pilings
    _build_piling_cluster(-20.8, 68.5, 1.2, 4, h_bot=-2.2, h_top=h_cat - 0.1, piling_r=0.22)
    box(-20.8, 68.5, h_cat - 0.1, 3.2, 3.2, 0.35, COL_CONCRETE_DARK, math.radians(-12))

    # Inner bow mooring dolphin at (-33.0, 56.7)
    _build_piling_cluster(-33.0, 56.7, 1.3, 5, h_bot=-2.5, h_top=h_cat - 0.1, piling_r=0.24)
    box(-33.0, 56.7, h_cat - 0.05, 2.8, 2.8, 0.45, COL_CONCRETE_DARK, math.radians(-14))
    cone(-33.0, 56.7, h_cat + 0.18, 0.26, 0.22, 0.55, COL_BARRIER_YELLOW, sides=8)

    # 4 Main Berth Dolphins along the straight catwalk (D2, D3, D4, D5)
    dolphins = [
        (-56.2, 63.8, 4.8, 3.6, math.radians(-13.0)),
        (-73.0, 61.6, 5.2, 3.8, math.radians(-13.0)),
        (-85.8, 59.0, 5.2, 3.8, math.radians(-13.0)),
        (-104.0, 52.8, 5.8, 5.4, math.radians(-13.0)),
    ]
    for idx, (dx, dz, dw, dd, dang) in enumerate(dolphins):
        _build_piling_cluster(dx, dz, 1.8, 6, h_bot=-2.8, h_top=h_cat - 0.25, piling_r=0.26)
        box(dx, dz, h_cat - 0.25, dw, dd, 0.65, COL_CONCRETE_DARK, dang)
        # Seaward-facing heavy rubber fender facing north toward ferry hull (-v)
        fx, fz = _local_pt(dx, dz, dang, 0.0, -dd * 0.5 - 0.28)
        box(fx, fz, 2.1, dw * 0.86, 0.55, 2.6, COL_RUBBER, dang)
        # Yellow steel mooring bollard on top
        cone(dx, dz, h_cat + 0.08, 0.28, 0.24, 0.60, COL_BARRIER_YELLOW, sides=8)
        cone(dx, dz, h_cat + 0.64, 0.34, 0.34, 0.12, COL_BARRIER_YELLOW, sides=8)
        # Tall marine navigation beacon on outermost dolphin D5
        if idx == len(dolphins) - 1:
            beam((dx - 1.4, dz - 0.8, h_cat + 0.1),
                 (dx - 1.4, dz - 0.8, h_cat + 5.2), 0.14, COL_STEEL_LIGHT)
            box(dx - 1.4, dz - 0.8, h_cat + 4.3, 0.9, 0.10, 0.9, COL_PAINT_WHITE, dang)
            cone(dx - 1.4, dz - 0.8, h_cat + 5.2, 0.22, 0.18, 0.38, COL_SIGNAL_GREEN, sides=8)


# ---------------------------------------------------------------------------
# 6. Curved Gooseneck Streetlamps & Entrance Beacon Pole
# ---------------------------------------------------------------------------
def _build_gooseneck_lamp(x, z, h_base, arm_ang, pole_h=8.2, arm_len=2.1):
    """Galvanized gooseneck streetlamp pole with curved arm and luminaire."""
    # Concrete base pedestal
    cone(x, z, h_base, 0.26, 0.22, 0.55, COL_CONCRETE_DARK, sides=8)
    # Tapered galvanized pole
    cone(x, z, h_base + 0.55, 0.12, 0.075, pole_h - 0.55, COL_GALV, sides=8)
    # Segmented curved gooseneck arch
    c, s = math.cos(arm_ang), math.sin(arm_ang)
    pts = [
        (x, z, h_base + pole_h),
        (x + c * arm_len * 0.30, z + s * arm_len * 0.30, h_base + pole_h + 0.72),
        (x + c * arm_len * 0.70, z + s * arm_len * 0.70, h_base + pole_h + 0.98),
        (x + c * arm_len, z + s * arm_len, h_base + pole_h + 0.85),
    ]
    for i in range(len(pts) - 1):
        beam(pts[i], pts[i + 1], 0.075, COL_GALV)
    # Luminaire head + warm glowing diffuser
    lx, lz, lh = pts[-1]
    box(lx, lz, lh, 0.62, 0.30, 0.14, COL_STEEL_DARK, arm_ang)
    box(lx, lz, lh - 0.08, 0.48, 0.22, 0.05, COL_LAMP_GLOW, arm_ang)


def _build_lighting():
    # Compound gooseneck lamps (positions matched to aerial + HD cam)
    lamps = [
        (16.5, 71.5, math.radians(125)),    # NW corner by north shed
        (29.0, 80.2, math.radians(125)),    # NE fence mid
        (41.5, 89.0, math.radians(125)),    # NE fence near entry
        (-9.5, 81.8, math.radians(65)),     # NW ramp approach
        (1.5, 106.5, math.radians(-55)),    # SW by crosswalk / booth
        (22.5, 117.5, math.radians(-55)),   # SW outbound curve
        (43.5, 108.5, math.radians(-110)),  # SE entry road
    ]
    for lx, lz, lang in lamps:
        _build_gooseneck_lamp(lx, lz, H_PAVE, lang, pole_h=8.4, arm_len=2.2)

    # Signature tall white entrance beacon pole with red/white candy-striped base (NE corner)
    ex, ez = 48.2, 93.4
    cone(ex, ez, H_PAVE, 0.30, 0.28, 0.65, COL_CONCRETE_DARK, sides=8)
    for k in range(5):
        col = COL_SIGN_RED if k % 2 == 0 else COL_PAINT_WHITE
        cone(ex, ez, H_PAVE + 0.65 + k * 0.32, 0.11, 0.11, 0.32, col, sides=8)
    cone(ex, ez, H_PAVE + 2.25, 0.10, 0.07, 4.8, COL_WALL_WHITE, sides=8)
    # Blue lantern housing at top
    box(ex, ez, H_PAVE + 7.25, 0.56, 0.56, 0.42, COL_BCF_BLUE)
    box(ex, ez, H_PAVE + 7.05, 0.44, 0.44, 0.16, COL_LAMP_GLOW)


# ---------------------------------------------------------------------------
# 7. Realistic Multi-Part Queued Vehicles (Sedans, SUVs, Pickups, Vans, Wagons)
# ---------------------------------------------------------------------------
def build_vehicle(cx, cz, h_ground, angle, style, body_color):
    """Build a detailed multi-part vehicle resting on h_ground facing angle."""
    # Archetype dimensions: (length, width, body_h, cab_len, cab_off_u, cab_h)
    specs = {
        'sedan':     (4.55, 1.80, 0.72, 2.25, -0.18, 0.56),
        'hatchback': (4.05, 1.76, 0.74, 2.35, -0.35, 0.58),
        'suv':       (4.70, 1.92, 0.84, 2.85, -0.38, 0.68),
        'wagon':     (4.72, 1.84, 0.74, 2.80, -0.40, 0.58),
        'pickup':    (5.35, 1.98, 0.88, 2.05, 0.15, 0.68),
        'van':       (5.05, 1.96, 0.92, 3.65, -0.32, 0.88),
    }
    L, W, bh, cab_l, cab_u, cab_h = specs[style]
    clearance = 0.24
    wheel_r = 0.34 if style in ('pickup', 'suv', 'van') else 0.30
    wheel_w = 0.22

    # 4 Wheels (dark tires + metallic hubcaps)
    axles_u = (L * 0.31, -L * 0.31)
    for au in axles_u:
        for side in (-1, 1):
            av = side * (W * 0.5 - wheel_w * 0.35)
            def wheel(radius, offset):
                return [(*_local_pt(cx, cz, angle, au + radius * math.cos(k*math.tau/12),
                                     av + side * offset),
                         h_ground + wheel_r + radius * math.sin(k*math.tau/12)) for k in range(12)]
            prism(wheel(wheel_r, -.11), wheel(wheel_r, .11), COL_TIRE)
            prism(wheel(wheel_r*.56, .11), wheel(wheel_r*.56, .13), COL_HUB)
            prism(wheel(wheel_r*.26, .13), wheel(wheel_r*.26, .14), COL_STEEL_DARK)

    # Dark lower bumper/rocker sill trim
    _box_local(cx, cz, angle, 0.0, 0.0, h_ground + clearance - 0.05,
               L + 0.06, W - 0.04, 0.22, COL_RUBBER)

    if style == 'pickup':
        # Front hood + cab lower body
        _box_local(cx, cz, angle, L * 0.14, 0.0, h_ground + clearance + 0.10,
                   L * 0.72, W, bh - 0.08, body_color)
        # Rear pickup bed side walls + tailgate + recessed dark bed floor
        bed_u = -L * 0.28
        bed_l = L * 0.42
        _box_local(cx, cz, angle, bed_u, 0.0, h_ground + clearance + 0.10,
                   bed_l, W, 0.32, COL_RUBBER)
        for side in (-1, 1):
            _box_local(cx, cz, angle, bed_u, side * (W * 0.5 - 0.09),
                       h_ground + clearance + 0.38, bed_l, 0.18, bh - 0.36, body_color)
        _box_local(cx, cz, angle, -L * 0.5 + 0.09, 0.0,
                   h_ground + clearance + 0.38, 0.18, W, bh - 0.36, body_color)
    else:
        # Full lower body shell
        _box_local(cx, cz, angle, 0.0, 0.0, h_ground + clearance + 0.10,
                   L, W, bh - 0.08, body_color)

    # Upper greenhouse / cabin
    h_belt = h_ground + clearance + bh + 0.02
    def cabin(u, length, width, height):
        return [(*_local_pt(cx, cz, angle, u + du*length/2, dv*width/2), h_belt + height)
                for du,dv in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    sill = cabin(cab_u, cab_l * 1.06, W * .93, 0)
    roof_length = cab_l * (.67 if style == 'sedan' else .81)
    top = cabin(cab_u - .16, roof_length, W * .80, cab_h * .90)
    prism(sill, top, COL_GLASS)
    with surface('glass'):
        base=cabin(cab_u,cab_l*1.065,W*.935,0)
        edge=cabin(cab_u-.16,roof_length+.012,W*.805,cab_h*.90)
        for j in range(4):
            poly([base[j-1],base[j],edge[j],edge[j-1]],COL_GLASS)
    for side in (-1,1):
        for u in (cab_u-cab_l*.52,cab_u,cab_u+cab_l*.52):
            _box_local(cx,cz,angle,u,side*(W*.5+.002),h_ground+.41,.014,.011,bh-.16,'#444848')
        _box_local(cx,cz,angle,0,side*(W*.5+.002),h_ground+.43,L*.87,.025,.045,COL_RUBBER)
    prism(top, cabin(cab_u - .16, roof_length * .95, W * .77, cab_h), body_color)
    for start,end in zip(sill,top):
        beam(start,end,.085,body_color)
    for side in (-1,1):
        beam((*_local_pt(cx,cz,angle,cab_u,side*W*.465),h_belt),
             (*_local_pt(cx,cz,angle,cab_u,side*W*.4),h_belt + cab_h*.9),.075,COL_STEEL_DARK)
        for u in (cab_u - .24*cab_l, cab_u + .08*cab_l):
            _box_local(cx, cz, angle, u, side * W*.50, h_belt - .14, .19,.04,.045,COL_HUB)

    # Roof rack rails on SUVs and wagons (classic Salt Spring detail!)
    if style in ('suv', 'wagon'):
        for side in (-1, 1):
            _box_local(cx, cz, angle, cab_u - 0.05, side * (W * 0.34),
                       h_belt + cab_h * 1.02, cab_l * 0.72, 0.06, 0.07, COL_STEEL_DARK)

    # Side mirrors
    for side in (-1, 1):
        _box_local(cx, cz, angle, cab_u + cab_l * 0.38, side * (W * 0.5 + 0.08),
                   h_belt + 0.04, 0.18, 0.14, 0.12, body_color)

    # Headlights (+u front) and red taillights (-u rear)
    for side in (-1, 1):
        _box_local(cx, cz, angle, L * 0.5 + 0.01, side * (W * 0.34),
                   h_ground + clearance + bh * 0.55, 0.05, 0.36, 0.16, COL_HEADLIGHT)
        _box_local(cx, cz, angle, -L * 0.5 - 0.01, side * (W * 0.35),
                   h_ground + clearance + bh * 0.60, 0.05, 0.34, 0.16, COL_TAILLIGHT)
    # Front grille
    _box_local(cx, cz, angle, L * 0.5 + 0.015, 0.0,
               h_ground + clearance + bh * 0.40, 0.04, W * 0.44, 0.24, COL_RUBBER)


def _build_vehicles():
    lang = _lane_angle()
    lane_map = {n: (rear, front, yc) for n, rear, front, yc, _ in _LANES}

    # Realistic varied queued vehicles across L01-L06 + afternoon crew cars in L11.
    # Placed behind stop bars while leaving rear/front lane numbers clearly readable!
    # (lane_num, slot_from_front_m, style, color, lat_jitter, ang_jitter)
    queued = [
        # Lane 1: 3 cars queued
        (1, 3.8, 'suv',       '#2b4a6f',  0.04,  0.01),
        (1, 10.2, 'sedan',    '#c4c8cc', -0.05, -0.015),
        (1, 16.4, 'pickup',   '#7e2323',  0.03,  0.01),
        # Lane 2: 3 cars queued
        (2, 4.0, 'wagon',     '#355c47', -0.04,  0.015),
        (2, 10.5, 'hatchback','#d9a82e',  0.05, -0.01),
        (2, 16.5, 'van',      '#e8e8e2', -0.02,  0.005),
        # Lane 3: 2 cars queued
        (3, 4.1, 'pickup',    '#2f3338',  0.05, -0.01),
        (3, 10.9, 'sedan',    '#a6342c', -0.04,  0.015),
        # Lane 4: 2 cars queued
        (4, 3.9, 'suv',       '#e4e2da', -0.03,  0.01),
        (4, 10.2, 'hatchback','#487096',  0.04, -0.01),
        # Lane 5: 2 cars queued
        (5, 4.2, 'wagon',     '#6f675e',  0.02,  0.01),
        (5, 10.6, 'sedan',    '#3a444e', -0.05, -0.012),
        # Lane 6: 1 car queued
        (6, 4.3, 'suv',       '#8c3c2e',  0.03,  0.008),
        # Lane 11: 3 parked ferry crew vehicles (authentic Fulford Harbour pattern!)
        (11, 3.6, 'hatchback','#3f5e7a',  0.02,  0.01),
        (11, 9.2, 'suv',      '#b83830', -0.03, -0.008),
        (11, 14.9, 'wagon',   '#c9c7be',  0.04,  0.012),
    ]
    for lane_num, dist_front, style, col, dy, da in queued:
        rear_m, front_m, yc = lane_map[lane_num]
        lx = front_m - dist_front
        if lx < rear_m + 5.5:
            continue
        vx, vz = _gf_to_xz(lx, yc + dy)
        build_vehicle(vx, vz, H_PAVE, lang + da, style, col)

    # 1 parked car in SW visitor stall near (12.5, 114.5)
    build_vehicle(12.2, 114.2, H_PAVE, math.radians(-68), 'sedan', '#384654')
    # 1 outbound car driving SE along the exit road toward junction (65, 100)
    build_vehicle(36.0, 112.0, H_PAVE, math.radians(-16), 'suv', '#d8d6ce')


# ---------------------------------------------------------------------------
# 8. Long North Pier (Community Float Pier) + Floating Dock + Small Boats
# ---------------------------------------------------------------------------
def _build_small_boat(cx, cz, angle, length, beam_w, hull_color,
                      is_sailboat=False, cabin_color=COL_WALL_WHITE,
                      stripe_color=COL_BCF_BLUE):
    """Build a small moored Gulf Islands sailboat or cabin cruiser at h = 0."""
    # Pointed bow hull using planar deck + flared hull sides via box & poly
    hl = length * 0.5
    hw = beam_w * 0.5
    h_wl = -0.17
    h_gun = 0.72 if is_sailboat else 0.68

    def bp(u, v, h):
        wx, wz = _local_pt(cx, cz, angle, u, v)
        return (wx, wz, h)

    # Hull deck polygon (pointed bow at +hl, transom at -hl)
    hull_pts = [
        (-hl, -hw * 0.82),
        (hl * 0.35, -hw),
        (hl, 0.0),
        (hl * 0.35, hw),
        (-hl, hw * 0.82),
    ]
    # Extruded hull sides & deck
    top_ring = [bp(u, v, h_gun) for u, v in hull_pts]
    bot_ring = [bp(u * 0.90, v * 0.76, h_wl) for u, v in hull_pts]
    poly(top_ring, COL_WALL_WHITE)
    n = len(hull_pts)
    for i in range(n):
        j = (i + 1) % n
        poly([bot_ring[i], bot_ring[j], top_ring[j], top_ring[i]], hull_color)
    # Colored sheer stripe near gunwale
    stripe_top = [bp(u * 1.005, v * 1.01, h_gun - 0.06) for u, v in hull_pts]
    stripe_bot = [bp(u * 0.99, v * 0.98, h_gun - 0.18) for u, v in hull_pts]
    for i in range(n):
        j = (i + 1) % n
        poly([stripe_bot[i], stripe_bot[j], stripe_top[j], stripe_top[i]], stripe_color)

    # Grab rails, fenders and cleats run along each sheer.
    for side in (-1,1):
        prev=None
        for u,v in [(-.89,.80),(-.38,.88),(.25,.94),(.55,.64),(.93,.07)]:
            at=bp(u*hl,side*v*hw,h_gun)
            cap=bp(u*hl,side*v*hw,h_gun+.39)
            beam(at,cap,.033,COL_STEEL_LIGHT)
            if prev: beam(prev,cap,.025,COL_STEEL_LIGHT)
            prev=cap
        for u in (-.66,.19):
            px,pz,_=bp(u*hl,side*hw*1.04,h_gun)
            cone(px,pz,h_gun-.47,.085,.105,.4,'#e1dbca',8)
            cone(px,pz,h_gun-.08,.105,.045,.076,'#345585',8)
            beam((px,pz,h_gun),bp(u*hl,side*hw*.9,h_gun+.39),.018,COL_TIMBER_DECK)
    if is_sailboat:
        # Low streamlined cabin coachroof + dark portlights + cockpit coaming
        _box_local(cx, cz, angle, 0.15, 0.0, h_gun, length * 0.42, beam_w * 0.62,
                   0.42, cabin_color)
        _box_local(cx, cz, angle, 0.15, 0.0, h_gun + 0.14, length * 0.30,
                   beam_w * 0.64, 0.14, COL_GLASS)
        # Tall tapered aluminum mast + boom + stays
        mast_h = length * 1.08
        mx, mz = _local_pt(cx, cz, angle, length * 0.06, 0.0)
        cone(mx, mz, h_gun + 0.40, 0.085, 0.045, mast_h, COL_STEEL_LIGHT, sides=8)
        # Furled boom extending aft
        b0 = (mx, mz, h_gun + 1.25)
        bx, bz = _local_pt(cx, cz, angle, -length * 0.34, 0.0)
        beam(b0, (bx, bz, h_gun + 1.20), 0.10, COL_BCF_BLUE_LIGHT)
        # Forestay & backstay
        bow_pt = bp(hl * 0.92, 0.0, h_gun + 0.05)
        stern_pt = bp(-hl * 0.92, 0.0, h_gun + 0.05)
        mast_top = (mx, mz, h_gun + 0.40 + mast_h * 0.95)
        beam(mast_top, bow_pt, 0.022, COL_STEEL)
        beam(mast_top, stern_pt, 0.022, COL_STEEL)
    else:
        # Cabin cruiser / Gulf Islands workboat wheelhouse
        _box_local(cx, cz, angle, 0.25, 0.0, h_gun, length * 0.46, beam_w * 0.68,
                   0.82, cabin_color)
        _box_local(cx, cz, angle, 0.32, 0.0, h_gun + 0.32, length * 0.48,
                   beam_w * 0.70, 0.34, COL_GLASS)
        _box_local(cx, cz, angle, 0.20, 0.0, h_gun + 0.82, length * 0.52,
                   beam_w * 0.74, 0.10, COL_WALL_WHITE)
        # Outboard / stern transom motor
        _box_local(cx, cz, angle, -hl - 0.18, 0.0, h_gun - 0.25, 0.34, 0.32,
                   0.62, COL_RUBBER)


def _deck(p0,p1,width,level):
    """Individual transverse timbers on a recessed dark subdeck."""
    x,z=p0
    dx,dz=p1[0]-x,p1[1]-z
    angle=math.atan2(dz,dx)
    length=math.hypot(dx,dz)
    count=round(length/.285)
    pitch=length/count
    _strip(p0,p1,width-.05,level-.18,.11,COL_PILING_CAP)
    shades=['#99866d','#95816b','#8d806d','#ac9578','#988675','#927b62','#8b7d67']
    with surface('wood'):
        for i in range(count):
            u=(i+.5)*pitch
            _box_local(x,z,angle,u,0,level-.079,pitch-.011,width,.079,shades[(i*47+i//4)%7])
            if width>4 and i%2==0:
                for edge in (-1,1):
                    px,pz=_local_pt(x,z,angle,u,edge*(width/2-.42))
                    cone(px,pz,level,.025,.023,.01,'#4a4942',6)


def _wharf_fittings(x,z,a,h):
    """Shed joinery, mooring fittings and the tidal bands on the exposed piles."""
    def board(u,v,y,w,d,t,col):
        _box_local(x,z,a,u,v,h+y,w,d,t,col)
    with surface('wood'):
        for side in (-1,1):
            for i in range(24):
                u=-11.1+i*.20
                board(u,-2.8+1.61*side,.06,.19,.04,2.39,['#936448','#845839','#865e40'][i%3])
            for i in range(16):
                board(-8.8+2.41*side,-4.3+i*.2,.06,.04,.19,2.39,'#885e3f')
            for u in (-11.2,-6.4):
                board(u,-2.8+1.6*side,0,.12,.15,2.52,'#ddcea9')
            board(-8.8,-2.8+1.64*side,2.38,4.96,.12,.14,'#e5d8b7')
        for i in range(10):
            board(-10.6+i*.144,-1.13,.04,.14,.11,2.12,'#30535a')
        for u in (-10.72,-9.18):
            board(u,-1.06,.03,.12,.14,2.2,'#ddc49c')
        board(-9.95,-1.06,2.16,1.7,.14,.14,'#dcc59e')
        for y in (.27,1.86):
            board(-10.,-1.05,y,1.32,.09,.11,'#527372')
        board(-7.78,-1.13,1.,1.58,.1,1.03,'#dbccae')
        board(-7.78,-1.06,1.07,1.44,.07,.89,'#384d55')
        for u in (-8.02,-7.54): board(u,-1.,1.07,.04,.08,.89,'#d7c8aa')
        board(-7.78,-1.,1.46,1.44,.08,.055,'#d7c8aa')
        board(-7.78,-1.,.95,1.71,.22,.08,'#e0d3b5')
    with surface('glass'):
        poly([(*_local_pt(x,z,a,u,-1.02),h+y) for u,y in
              [(-8.48,1.08),(-7.08,1.08),(-7.08,1.95),(-8.48,1.95)]],'#516976')
    with surface('steel'):
        for u in (-10.5,-5.,.5,6.,11.2):
            px,pz=_local_pt(x,z,a,u,5.92)
            for y in (h+.41,h-.3,1.1):
                cone(px,pz,y,.227,.225,.092,'#706651',12)
            cone(px,pz,h+.75,.22,.19,.05,'#aa936d',12)
            cone(px,pz,-.4,.22,.218,1.15,'#36453b',12)
            board(u,6.16,-2.14,.30,.13,2.38,'#292926')
        for u in (-8.5,0.,9.):
            px,pz=_local_pt(x,z,a,u,5.05)
            board(u,5.05,0,.64,.54,.08,'#554d3f')
            cone(px,pz,h+.44,.25,.238,.09,COL_BARRIER_YELLOW,12)
            for du in (-.24,.24):
                for dv in (-.19,.19):
                    board(u+du,5.05+dv,.08,.055,.055,.05,COL_STEEL_LIGHT)
    # Bracing on the seaward face, landing ladder and galvanized rungs.
    for u in (-11.1,-7.4,-3.7,0,3.7,7.4):
        for start,end in ((u,u+3.7),(u+3.7,u)):
            beam((*_local_pt(x,z,a,start,5.04),h-.53),
                 (*_local_pt(x,z,a,end,5.04),.52),.14,COL_PILING_CAP)
    for u in (2.8,3.35):
        board(u,6.03,-3.6,.07,.075,4.54,'#d89b2a')
        board(u,5.72,.82,.07,.69,.07,'#e1b547')
    for j in range(13):
        board(3.075,6.03,.5-j*.3,.55,.065,.065,'#ccd0bc')


def _build_north_pier():
    # Long timber trestle pier (OSM 390002171):
    # Shore abutment (36.5, 76.2) -> pier head (-21.5, 26.2)
    p0 = (36.5, 76.2)
    p1 = (-21.5, 26.2)
    dx, dz = p1[0] - p0[0], p1[1] - p0[1]
    plen = math.hypot(dx, dz)  # ~76.6 m
    pang = math.atan2(dz, dx)  # ~-139.2 deg (NW)
    nx, nz = -math.sin(pang), math.cos(pang)
    deck_w = 3.2

    _deck(p0,p1,deck_w,H_PIER_DECK)

    # Longitudinal under-deck stringers
    for lat in (-1.15, 0.0, 1.15):
        beam((p0[0] + nx * lat, p0[1] + nz * lat, H_PIER_DECK - 0.28),
             (p1[0] + nx * lat, p1[1] + nz * lat, H_PIER_DECK - 0.28),
             0.22, COL_PILING_CAP)

    # Timber piling bents every 4.5 m
    n_bents = int(round(plen / 4.5))
    for k in range(n_bents + 1):
        t = k / n_bents
        bx, bz = p0[0] + dx * t, p0[1] + dz * t
        # Transverse pile cap beam
        beam((bx - nx * 1.75, bz - nz * 1.75, H_PIER_DECK - 0.42),
             (bx + nx * 1.75, bz + nz * 1.75, H_PIER_DECK - 0.42),
             0.26, COL_PILING_CAP)
        for side in (-1.35, 1.35):
            cone(bx + nx * side, bz + nz * side, -1.5, 0.19, 0.17,
                 H_PIER_DECK + 1.12, COL_PILING, sides=8)
        # Diagonal sway brace on deeper bents
        if t > 0.35:
            beam((bx - nx * 1.35, bz - nz * 1.35, H_PIER_DECK - 0.5),
                 (bx + nx * 1.35, bz + nz * 1.35, 0.5), 0.12, COL_PILING_CAP)

    # Rustic timber railings along both sides of the North Pier
    for side in (-1, 1):
        lat = side * (deck_w * 0.5 - 0.10)
        _railing_run(
            [(p0[0] + nx * lat, p0[1] + nz * lat),
             (p1[0] + nx * lat, p1[1] + nz * lat)],
            H_PIER_DECK, height=1.08, post_spacing=2.3,
            color=COL_TIMBER_RAIL, mid_rail=True, rail_w=0.08, post_w=0.09,
        )

    # 4 Pier light standards along the North Pier
    for t in (0.18, 0.44, 0.70, 0.96):
        lx = p0[0] + dx * t + nx * 1.48
        lz = p0[1] + dz * t + nz * 1.48
        beam((lx, lz, H_PIER_DECK), (lx, lz, H_PIER_DECK + 4.4), 0.10, COL_GALV)
        beam((lx, lz, H_PIER_DECK + 4.35),
             (lx - nx * 0.95, lz - nz * 0.95, H_PIER_DECK + 4.55), 0.07, COL_GALV)
        box(lx - nx * 0.95, lz - nz * 0.95, H_PIER_DECK + 4.48,
            0.38, 0.24, 0.12, COL_LAMP_GLOW, pang)

    # Hinged metal gangway ramp descending from pier head (-21.5, 26.2) to float (-28.2, 20.4)
    g0 = p1
    g1 = (-28.2, 20.4)
    _sloped_deck(g0, H_PIER_DECK, g1, H_FLOAT_DECK + 0.08, 1.65, 0.16,
                 COL_GALV, COL_STEEL_DARK)
    for side in (-1, 1):
        lat = side * 0.80
        beam((g0[0] + nx * lat, g0[1] + nz * lat, H_PIER_DECK + 1.0),
             (g1[0] + nx * lat, g1[1] + nz * lat, H_FLOAT_DECK + 1.05),
             0.06, COL_STEEL_LIGHT)
        beam((g0[0] + nx * lat, g0[1] + nz * lat, H_PIER_DECK + 0.5),
             (g1[0] + nx * lat, g1[1] + nz * lat, H_FLOAT_DECK + 0.55),
             0.045, COL_STEEL)

    # Floating timber/concrete dock extending NW from (-27.0, 21.4) to (-45.5, 5.5)
    f0 = (-27.0, 21.4)
    f1 = (-45.5, 5.5)
    _strip(f0, f1, 3.6, 0.02, 0.36, COL_FLOAT_PONTOON)
    _deck(f0,f1,3.8,H_FLOAT_DECK)
    # White timber bullrails along float edges
    for side in (-1, 1):
        lat = side * 1.80
        _strip((f0[0] + nx * lat, f0[1] + nz * lat),
               (f1[0] + nx * lat, f1[1] + nz * lat),
               0.14, H_FLOAT_DECK, 0.14, COL_BULLRAIL_WHITE)
    # Short cross-float / T-head at the outer NW tip (-44.5, 6.4)
    t_head_a = (-44.5 - nx * 4.5, 6.4 - nz * 4.5)
    t_head_b = (-44.5 + nx * 2.5, 6.4 + nz * 2.5)
    _strip(t_head_a, t_head_b, 2.6, 0.02, 0.36, COL_FLOAT_PONTOON)
    _deck(t_head_a,t_head_b,2.8,H_FLOAT_DECK)

    # Guide pilings holding the North Float in place
    for t in (0.12, 0.45, 0.78, 0.98):
        px = f0[0] + (f1[0] - f0[0]) * t
        pz = f0[1] + (f1[1] - f0[1]) * t
        for side in (-2.05, 2.05):
            cone(px + nx * side, pz + nz * side, -2.5, 0.19, 0.17, 6.7,
                 COL_PILING, sides=8)

    # 6 Detailed Small Boats moored along the North Float (matching aerial)
    boats = [
        # (along_float_t, lateral_offset, length, beam, hull_col, is_sail, stripe_col)
        (0.18, -3.5, 8.2, 2.6, '#f0eee8', True,  COL_BCF_BLUE),
        (0.52, -3.3, 7.6, 2.4, '#ebe8df', True,  '#8c2d28'),
        (0.86, -3.4, 6.4, 2.2, '#e6e4dc', False, '#2e5942'),
        (0.22,  3.3, 6.8, 2.3, '#ecebe4', False, COL_BCF_BLUE),
        (0.58,  3.5, 8.6, 2.7, '#f2f0ea', True,  '#2b4f6e'),
        (0.88,  3.4, 7.2, 2.4, '#e8e5dc', False, '#7c3a2b'),
    ]
    for bt, blat, blen, bwid, hcol, sail, scol in boats:
        bx = f0[0] + (f1[0] - f0[0]) * bt + nx * blat
        bz = f0[1] + (f1[1] - f0[1]) * bt + nz * blat
        _build_small_boat(bx, bz, pang, blen, bwid, hcol,
                          is_sailboat=sail, stripe_color=scol)


# ---------------------------------------------------------------------------
# 9. Government South Wharf + Gangway + Floating Dock + Small Boats
# ---------------------------------------------------------------------------
def _build_south_wharf():
    # A. Access Trestle from SW paved spur (35.7, 128.8) -> north edge of wharf head (30.2, 139.8)
    t0 = (35.7, 128.8)
    t1 = (30.2, 139.8)
    tdx, tdz = t1[0] - t0[0], t1[1] - t0[1]
    tlen = math.hypot(tdx, tdz)
    tang = math.atan2(tdz, tdx)
    tnx, tnz = -math.sin(tang), math.cos(tang)

    _deck(t0,t1,5.4,H_WHARF_DECK)
    # Trestle piling bents
    for k in range(5):
        t = k / 4.0
        bx, bz = t0[0] + tdx * t, t0[1] + tdz * t
        beam((bx - tnx * 2.8, bz - tnz * 2.8, H_WHARF_DECK - 0.42),
             (bx + tnx * 2.8, bz + tnz * 2.8, H_WHARF_DECK - 0.42),
             0.28, COL_PILING_CAP)
        for lat in (-2.2, 0.0, 2.2):
            cone(bx + tnx * lat, bz + tnz * lat, -1.8, 0.20, 0.18,
                 H_WHARF_DECK + 1.45, COL_PILING, sides=8)
    # White timber bullrails & safety railing on trestle sides
    for side in (-1, 1):
        lat = side * 2.55
        _strip((t0[0] + tnx * lat, t0[1] + tnz * lat),
               (t1[0] + tnx * lat, t1[1] + tnz * lat),
               0.24, H_WHARF_DECK, 0.26, COL_BULLRAIL_WHITE)
        _railing_run([(t0[0] + tnx * lat, t0[1] + tnz * lat),
                      (t1[0] + tnx * lat, t1[1] + tnz * lat)],
                     H_WHARF_DECK + 0.24, height=0.82, post_spacing=2.4,
                     color=COL_TIMBER_RAIL, mid_rail=True)

    # B. Main Government Wharf Head (OSM 390002060)
    # Rectangular heavy timber wharf centered around (27.6, 144.8), 24.5 m x 11.4 m
    wcx, wcz = 27.6, 144.8
    wang = math.atan2(155.43 - 144.11, 35.74 - 14.00)  # ~27.5 deg ESE
    wL, wW = 24.5, 11.4

    _deck(_local_pt(wcx,wcz,wang,-wL/2,0),_local_pt(wcx,wcz,wang,wL/2,0),wW,H_WHARF_DECK)
    _wharf_fittings(wcx,wcz,wang,H_WHARF_DECK)

    # Heavy creosote piling grid under wharf head (7 x 4 grid)
    for iu in range(-3, 4):
        u = iu * 3.7
        a = _local_pt(wcx, wcz, wang, u, -wW * 0.48)
        b = _local_pt(wcx, wcz, wang, u, wW * 0.48)
        beam((a[0], a[1], H_WHARF_DECK - 0.44), (b[0], b[1], H_WHARF_DECK - 0.44),
             0.30, COL_PILING_CAP)
        for iv in (-4.8, -1.6, 1.6, 4.8):
            px, pz = _local_pt(wcx, wcz, wang, u, iv)
            cone(px, pz, -2.5, 0.22, 0.20, H_WHARF_DECK + 2.15, COL_PILING, sides=8)

    # White painted heavy timber bullrails around wharf perimeter
    _box_local(wcx, wcz, wang, 0.0, wW * 0.5 - 0.16, H_WHARF_DECK, wL, 0.30, 0.28, COL_BULLRAIL_WHITE)
    _box_local(wcx, wcz, wang, wL * 0.5 - 0.16, 0.0, H_WHARF_DECK, 0.30, wW, 0.28, COL_BULLRAIL_WHITE)
    _box_local(wcx, wcz, wang, -wL * 0.5 + 0.16, 0.0, H_WHARF_DECK, 0.30, wW, 0.28, COL_BULLRAIL_WHITE)
    # Fender pilings sticking up slightly above deck along seaward face
    for iu in (-10.5, -5.0, 0.5, 6.0, 11.2):
        px, pz = _local_pt(wcx, wcz, wang, iu, wW * 0.5 + 0.22)
        cone(px, pz, -2.5, 0.22, 0.20, H_WHARF_DECK + 3.25, COL_PILING, sides=8)
    # Cast-iron mooring bollards on wharf edges
    for iu in (-8.5, 0.0, 9.0):
        px, pz = _local_pt(wcx, wcz, wang, iu, wW * 0.5 - 0.65)
        cone(px, pz, H_WHARF_DECK, 0.22, 0.18, 0.45, COL_BARRIER_YELLOW, sides=8)

    # Small weathered cedar Wharf Storage Shed on NW corner of wharf head (seen in aerial!)
    _box_local(wcx, wcz, wang, -8.8, -2.8, H_WHARF_DECK, 4.8, 3.2, 2.5, COL_TIMBER_RAIL)
    shx, shz = _local_pt(wcx, wcz, wang, -8.8, -2.8)
    _build_gabled_roof(shx, shz, wang, 4.8, 3.2, H_WHARF_DECK + 2.5, 0.95, 0.32,
                       COL_ROOF_SLATE, COL_TIMBER_RAIL)

    # Two wharf light poles + parked utility truck on east corner of wharf
    for u, v in ((-10.8, 4.4), (10.8, 4.4)):
        lx, lz = _local_pt(wcx, wcz, wang, u, v)
        beam((lx, lz, H_WHARF_DECK), (lx, lz, H_WHARF_DECK + 5.2), 0.11, COL_GALV)
        box(lx, lz, H_WHARF_DECK + 5.25, 0.45, 0.32, 0.14, COL_LAMP_GLOW, wang)
    tx, tz = _local_pt(wcx, wcz, wang, 8.2, 1.5)
    build_vehicle(tx, tz, H_WHARF_DECK, wang + math.pi, 'pickup', '#e8e7e0')

    # C. Hinged Gangway Ramp descending from wharf head to South Float (OSM 390002146)
    g0 = (14.8, 142.7)
    g1 = (5.0, 136.5)
    gdx, gdz = g1[0] - g0[0], g1[1] - g0[1]
    glen = math.hypot(gdx, gdz)
    gnx, gnz = -gdz / glen, gdx / glen
    _sloped_deck(g0, H_WHARF_DECK, g1, H_FLOAT_DECK + 0.08, 1.55, 0.16,
                 COL_GALV, COL_STEEL_DARK)
    for side in (-1, 1):
        lat = side * 0.76
        beam((g0[0] + gnx * lat, g0[1] + gnz * lat, H_WHARF_DECK + 1.02),
             (g1[0] + gnx * lat, g1[1] + gnz * lat, H_FLOAT_DECK + 1.05),
             0.06, COL_STEEL_LIGHT)
        beam((g0[0] + gnx * lat, g0[1] + gnz * lat, H_WHARF_DECK + 0.52),
             (g1[0] + gnx * lat, g1[1] + gnz * lat, H_FLOAT_DECK + 0.55),
             0.045, COL_STEEL)

    # D. South Floating Dock (OSM 1134374990): (-8.6, 129.4) <-> (13.1, 140.8)
    sf0 = (13.1, 140.8)
    sf1 = (-8.6, 129.4)
    sdx, sdz = sf1[0] - sf0[0], sf1[1] - sf0[1]
    slen = math.hypot(sdx, sdz)
    sang = math.atan2(sdz, sdx)
    snx, snz = -math.sin(sang), math.cos(sang)

    _strip(sf0, sf1, 3.5, 0.02, 0.36, COL_FLOAT_PONTOON)
    _deck(sf0,sf1,3.7,H_FLOAT_DECK)
    for side in (-1, 1):
        lat = side * 1.75
        _strip((sf0[0] + snx * lat, sf0[1] + snz * lat),
               (sf1[0] + snx * lat, sf1[1] + snz * lat),
               0.14, H_FLOAT_DECK, 0.14, COL_BARRIER_YELLOW)
    # Guide pilings along the South Float
    for t in (0.10, 0.42, 0.72, 0.96):
        px = sf0[0] + sdx * t
        pz = sf0[1] + sdz * t
        for side in (-2.0, 2.0):
            cone(px + snx * side, pz + snz * side, -2.5, 0.19, 0.17, 6.6,
                 COL_PILING, sides=8)

    # 2 Small Boats moored at the South Float (facing WNW along float)
    b1x = sf0[0] + sdx * 0.78 - snx * 3.1
    b1z = sf0[1] + sdz * 0.78 - snz * 3.1
    _build_small_boat(b1x, b1z, sang, 6.2, 2.1, '#eceae2',
                      is_sailboat=False, stripe_color='#2a5a44')
    b2x = sf0[0] + sdx * 0.56 + snx * 3.2
    b2z = sf0[1] + sdz * 0.56 + snz * 3.2
    _build_small_boat(b2x, b2z, sang, 7.8, 2.4, '#f0eee8',
                      is_sailboat=True, stripe_color=COL_BCF_BLUE)


# ---------------------------------------------------------------------------
# Public entry point
# ---------------------------------------------------------------------------
def build():
    """Populate the Fulford Harbour ferry terminal, lanes, ramp and piers."""
    with surface('asphalt'):
        _build_pavement()
    _build_lanes_and_markings()
    _build_barriers_and_fences()
    _build_terminal_buildings()
    _build_ramp_and_dolphins()
    with surface('steel'):
        _build_lighting()
    _build_vehicles()
    _build_north_pier()
    _build_south_wharf()
