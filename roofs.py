"""Fit simple blocks to a building outline from 1 m LiDAR. survey.py and road/survey.py share this.

A roof is a set of overlapping blocks: the largest rectangles that fit the
outline, each with the simplest shape that explains the measured heights.
"""
import math

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd


def heading(ring):
    turns = {}
    for (x, z), (u, v) in zip(ring, ring[1:]):
        a = math.degrees(math.atan2(v - z, u - x)) % 90
        for bucket in (round(a / 3) % 30, (round(a / 3) + 1) % 30, (round(a / 3) - 1) % 30):
            turns.setdefault(bucket, []).append((math.hypot(u - x, v - z), a, bucket))
    best = max(turns.values(), key=lambda t: sum(l for l, _, _ in t))
    centre = best[0][2] * 3
    return math.radians(centre + sum(l * ((a - centre + 45) % 90 - 45) for l, a, _ in best) / sum(l for l, _, _ in best))


def blocks(rings, angle):
    c, s = math.cos(angle), math.sin(angle)
    turned = [[(x * c + z * s, z * c - x * s) for x, z in ring] for ring in rings]
    lines = []
    for axis in (0, 1):
        cuts = sorted(p[axis] for p in turned[0])
        kept = [cuts[0]]
        for cut in cuts:
            if cut - kept[-1] > 1.2:
                kept.append(cut)
        kept[-1] = cuts[-1] if len(kept) > 1 else kept[-1]
        lines.append(kept)
    us, vs = lines
    if len(us) < 2 or len(vs) < 2:
        return []
    fine = 8
    image = Image.new("L", (round((us[-1] - us[0]) * fine) + 1, round((vs[-1] - vs[0]) * fine) + 1))
    draw = ImageDraw.Draw(image)
    for ring, fill in zip(turned, [1] + [0] * 9):
        draw.polygon([((u - us[0]) * fine, (v - vs[0]) * fine) for u, v in ring], fill=fill)
    inside = np.array(image)
    iu, iv = ([round((q - line[0]) * fine) for q in line] for line in lines)
    full = np.array([[inside[iv[j]:iv[j + 1], iu[i]:iu[i + 1]].mean() > 0.62 for i in range(len(us) - 1)] for j in range(len(vs) - 1)])
    area = np.outer(np.diff(vs), np.diff(us))
    left_over, total, found = full.copy(), (area * full).sum(), []
    while total and len(found) < 7 and (area * left_over).sum() > max(4, 0.03 * total):
        best = (0,)
        for j in range(len(vs) - 1):
            for i in range(len(us) - 1):
                right = len(us) - 1
                for b in range(j, len(vs) - 1):
                    run = i
                    while run < right and full[b, run]:
                        run += 1
                    right = run
                    if right == i:
                        break
                    gain = (area * left_over)[j:b + 1, i:right].sum()
                    whole = area[j:b + 1, i:right].sum()
                    if gain > max(3, 0.03 * total):
                        best = max(best, (gain + 0.05 * whole, i, j, right, b + 1))
        if len(best) == 1:
            break
        _, i, j, right, below = best
        left_over[j:below, i:right] = False
        found.append((us[i], vs[j], us[right], vs[below]))
    return found


class Roofs:
    """The two height grids, k samples to the metre from the corner (left, top)."""

    def __init__(self, dsm, dem, left, top, k):
        self.dem, self.top_surface = dem, np.nan_to_num(dsm)
        self.left, self.top, self.k = left, top, k

    def sample(self, grid, x, z):
        return nd.map_coordinates(grid, [(z - self.top) * self.k - 0.5, (x - self.left) * self.k - 0.5], order=1, mode="nearest")

    def fit(self, rect, angle, ground, others):
        u0, v0, u1, v1 = rect
        a, b = (u1 - u0) / 2, (v1 - v0) / 2
        c, s = math.cos(angle), math.sin(angle)
        mu, mv = (u0 + u1) / 2, (v0 + v1) / 2
        u, v = np.meshgrid(np.arange(-a + 0.8, a - 0.7, 0.5), np.arange(-b + 0.8, b - 0.7, 0.5))
        u, v = u.ravel(), v.ravel()
        if u.size < 12:
            u, v = (g.ravel() for g in np.meshgrid(np.linspace(-a / 2, a / 2, 4), np.linspace(-b / 2, b / 2, 4)))
        # A fitted slope never rises past the heights measured on the roof itself.
        x, z = (u + mu) * c - (v + mv) * s, (u + mu) * s + (v + mv) * c
        lowest, highest = np.percentile(self.sample(self.top_surface, x, z) - ground, [3, 97])
        # Skip the parts of a wing that lie under a larger block.
        keep = np.ones(u.shape, bool)
        for p in others:
            keep &= ~((u + mu > p[0]) & (u + mu < p[2]) & (v + mv > p[1]) & (v + mv < p[3]))
        if keep.sum() > 12:
            u, v = u[keep], v[keep]
        x, z = (u + mu) * c - (v + mv) * s, (u + mu) * s + (v + mv) * c
        y = self.sample(self.top_surface, x, z) - ground
        shapes = {
            "flat": None, "gable": b - np.abs(v), "cross": a - np.abs(u), "hip": np.minimum(a - np.abs(u), b - np.abs(v)),
            "shed": v + b, "side": u + a,
        }
        best = None
        for name, rise in shapes.items():
            weight = np.ones(y.shape)
            for _ in range(8):
                if rise is None:
                    eave, pitch = np.average(y, weights=weight), 0
                else:
                    mean, middle = np.average(y, weights=weight), np.average(rise, weights=weight)
                    pitch = np.average((y - mean) * (rise - middle), weights=weight) / max(np.average((rise - middle) ** 2, weights=weight), 1e-6)
                    eave = mean - pitch * middle
                miss = np.abs(y - eave - (pitch * rise if rise is not None else 0))
                weight = 1 / np.maximum(miss, 0.15)
            error = np.median(miss) + (0 if rise is None else 0.05)
            reach = 0 if rise is None else pitch * {"gable": b, "cross": a, "hip": min(a, b), "shed": 2 * b, "side": 2 * a}[name]
            if rise is not None and (abs(reach) < 0.5 or name in ("gable", "cross", "hip") and pitch < 0.08):
                continue
            if best is None or error < best[0] - 0.02:
                best = (error, name, eave, eave + reach)
        error, name, eave, ridge = best
        eave, ridge = (float(np.clip(y, lowest - 0.6, highest + 0.4)) for y in (eave, ridge))
        trusted = error < 0.9 and 1.9 < max(eave, ridge) < 22
        if not trusted:  # A tree hides the roof. Assume a plain gable.
            name, eave, ridge = ("gable" if a >= b else "cross"), 2.7, 2.7 + min(2.4, min(a, b) * 0.45)
        # Give every ridge the block's own long axis, so the renderer needs four shapes.
        along, across, turn = 2 * a, 2 * b, angle
        if name in ("cross", "side"):
            name, along, across, turn = {"cross": "gable", "side": "shed"}[name], 2 * b, 2 * a, angle + math.pi / 2
            # Turning by a quarter puts local +v along -u.
            if best[1] == "side" and trusted:
                eave, ridge = ridge, eave
        x, z = mu * c - mv * s, mu * s + mv * c
        low = max(2.1, eave)
        return [round(x, 1), round(z, 1), round(turn, 3), round(along, 1), round(across, 1), name, round(low, 1), round(max(ridge, 2.1 if name == "shed" else low), 1)], trusted

    def datum(self, ring):
        left, top, k, dem = self.left, self.top, self.k, self.dem
        # The ground beside the walls, read from a window around the building.
        xs, zs = zip(*ring)
        i, j = max(0, int((min(xs) - left - 4) * k)), max(0, int((min(zs) - top - 4) * k))
        window = np.s_[j:int((max(zs) - top + 4) * k), i:int((max(xs) - left + 4) * k)]
        near = dem[window]
        image = Image.new("1", near.shape[::-1])
        ImageDraw.Draw(image).polygon([((x - left) * k - i, (z - top) * k - j) for x, z in ring], fill=1)
        away = nd.distance_transform_edt(~np.array(image)) / k
        return float(np.nanmedian(near[(away > 0.6) & (away < 2.5)]))

    def measure(self, rings):
        angle = heading(rings[0])
        ground, rects, parts, seen = self.datum(rings[0]), blocks(rings, angle), [], 0
        for i, rect in enumerate(rects):
            part, trusted = self.fit(rect, angle, ground, rects[:i])
            parts.append(part)
            seen += trusted
        at = [round(sum(p[i] for p in rings[0][:-1]) / (len(rings[0]) - 1), 1) for i in (0, 1)]
        return dict(at=at, parts=parts), seen, len(rects)
