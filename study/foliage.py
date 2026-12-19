"""Generate the tour's original cutout textures. Run from prototypes/harbour."""
import math
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance

dst = Path(__file__).parent
rand = random.Random(96124)
r = rand.uniform
sin, cos = math.sin, math.cos
size = 1024


def branch(evergreen):
    # Draw large so even a hair-thin stem survives area filtering.
    im = Image.new('LA', (size, size))
    pen = ImageDraw.Draw(im)

    def twig(p, q, width, tone):
        pen.line([p, q], fill=(int(tone), 255), width=max(1, round(width)))

    def offset(p, a, length):
        return p[0] + sin(a) * length, p[1] - cos(a) * length

    def leaf(p, a, length, value):
        w = length * r(.19, .39)
        mid = offset(p, a, length * .55)
        tip = offset(p, a, length)
        for side in (-1, 1):
            pen.polygon([p, offset(mid, a + side * 1.57, w), tip],
                        (int(value * (1 if side == 1 else .72)), 255))
        twig(p, tip, 1.5, value * 1.12)

    def spray(p, angle, length, shade):
        q = offset(p, angle, length)
        twig(p, q, 4, shade * .48)
        for k in range(28 if evergreen else 9):
            t = (k + r(.1, .85)) / (28 if evergreen else 9)
            start = offset(p, angle, t * length)
            a = angle + (-1)**k * r(.29, 1.64) * (1 - t * .49)
            value = shade * r(.56, 1.22) * (.7 + t * .55)
            if evergreen:
                tip = offset(start, a, r(10, 26))
                twig(start, tip, r(2, 5), value)
            else:
                leaf(start, a, r(22, 51), value)

    def offshoot(p, a, length, shade):
        for j in range(11):
            t = j / 11
            q = offset(p, a, length / 11)
            twig(p, q, (1 - t) * 10, 59)
            angle = a + (-1)**j * r(.4, 1.36)
            spray(q, angle, r(.38, 1) * (1 - t * .58) * 93, shade * (.58 + t * .62))
            p, a = q, a + r(-.15, .14)
        spray(p, a, 62, shade * 1.08)

    count = 24 if evergreen else 18
    p = (512, 1022)
    shoots = []
    for i in range(count):
        t = i / count
        q = offset(p, r(-.17, .17), 850 / count)
        twig(p, q, 17 - 14 * t, 57)
        a = (-1)**i * r(.59, 1.8) * (1 - .47 * t)
        scale = (1 - t)**.63 if evergreen else sin(t * 3.1)**.52
        length = r(.39, 1) * (340 * scale + 19)
        shoots.append((q, a, length, r(117, 226) * (.84 + t * .24)))
        p = q
    rand.shuffle(shoots)
    for args in shoots:
        offshoot(*args)
    spray(p, 0, 96, 196)
    return im.convert('RGBA').resize((512, 512), Image.Resampling.LANCZOS)


def save(im, name):
    # Quantize coverage rather than sending every subpixel of every twig.
    im.putalpha(im.getchannel('A').point(lambda x: round(x/17)*17))
    im.save(dst / (name + '.webp'), quality=79, method=5, alpha_quality=70)


def tree(sprays):
    im = Image.new('RGBA', (640, 1280))
    pen = ImageDraw.Draw(im)
    pen.polygon([(305, 1280), (321, 24), (335, 1280)], (87, 87, 87, 255))
    for i in range(115):
        t = 1 - i / 115
        angle = i * 2.39996 + r(-.45, .45)
        y = int(19 + t * 1030)
        span = t**.72
        reach = (12 + span * 280 * r(.49, 1.07))
        x = int(cos(angle) * reach)
        length = math.hypot(x, reach * .39)
        lean = math.atan2(x, reach * r(-.28, .12))
        w = max(6, int(reach * .67))
        limb = rand.choice(sprays).resize((w, int(length)))
        limb = ImageEnhance.Brightness(limb).enhance(r(.66, 1.32))
        limb = limb.rotate(-math.degrees(lean), expand=True, resample=Image.Resampling.BILINEAR)
        im.alpha_composite(limb, (int(320 + sin(lean)*length*.5 - limb.width*.5),
                                  int(y - cos(lean)*length*.5 - limb.height*.5)))
    return im.resize((288, 576), Image.Resampling.LANCZOS)


for name in ('fir', 'leaf'):
    fir = name == 'fir'
    sprays = [branch(fir) for _ in range(2)]
    atlas = Image.new('RGBA', (1024, 512))
    for i, item in enumerate(sprays):
        atlas.paste(item, (i * 512, 0))
    # Opaque sample for trunk geometry.
    ImageDraw.Draw(atlas).rectangle((245, 245, 267, 267), (150, 150, 150, 255))
    save(atlas, name)
    if fir:
        save(tree(sprays), 'stand')
