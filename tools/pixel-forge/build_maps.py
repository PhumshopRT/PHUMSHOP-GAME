#!/usr/bin/env python3
"""16-bit SNES Diorama Map Generator + Visual Showcase Builder for Slotbound.

Renders crisp native 230x148 pixel-art stage battlefields upscaled 2x nearest-neighbor
to exact 460x296 PNGs in public/assets/maps/, writes maps_manifest.json, and builds
review/antigravity_showcase.png covering all classes, elites, enemies, bosses, slot
icons, and battle maps.
"""
from __future__ import annotations

import json
import random
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "public"
ASSETS = PUBLIC / "assets"
MAPS_DIR = ASSETS / "maps"
MANIFEST = ROOT / "src" / "data" / "roster_manifest.json"
REVIEW = ROOT / "review"

BAYER4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
]


def dither_band(px, w: int, y0: int, y1: int, colors: list[tuple[int, int, int]]) -> None:
    span = max(1, y1 - y0)
    n = len(colors) - 1
    for y in range(y0, y1):
        t = ((y - y0) / span) * n
        idx = min(n - 1, int(t))
        frac = t - idx
        c0 = colors[idx]
        c1 = colors[idx + 1]
        for x in range(w):
            col = c1 if frac > (BAYER4[y & 3][x & 3] + 0.5) / 16.0 else c0
            px[x, y] = col + (255,)


def poly_fill(im: Image.Image, pts: list[tuple[int, int]], col: tuple[int, int, int]) -> None:
    d = ImageDraw.Draw(im)
    d.polygon(pts, fill=col + (255,))


def draw_crag(
    im: Image.Image,
    x_center: int,
    base_y: int,
    half_w: int,
    height: int,
    dark: tuple[int, int, int],
    mid: tuple[int, int, int],
    hi: tuple[int, int, int],
    rng: random.Random,
) -> None:
    top_y = base_y - height
    tip_dx = rng.randint(-half_w // 3, half_w // 3)
    peak = (x_center + tip_dx, top_y)
    left_mid = (x_center - half_w + rng.randint(1, 4), top_y + height // 2)
    right_mid = (x_center + half_w - rng.randint(1, 4), top_y + int(height * 0.45))
    bl = (x_center - half_w - 2, base_y)
    br = (x_center + half_w + 2, base_y)
    ridge = (x_center + tip_dx + rng.randint(-2, 3), top_y + int(height * 0.55))
    # Main mid body + dark right facet + sunlit left facet
    poly_fill(im, [bl, left_mid, peak, right_mid, br], dark)
    poly_fill(im, [bl, left_mid, peak, ridge, (x_center, base_y)], mid)
    poly_fill(im, [left_mid, peak, (x_center - 1, top_y + height // 2)], hi)


def draw_canopy(
    im: Image.Image,
    cx: int,
    cy: int,
    rx: int,
    ry: int,
    outline: tuple[int, int, int],
    dark: tuple[int, int, int],
    mid: tuple[int, int, int],
    hi: tuple[int, int, int],
) -> None:
    d = ImageDraw.Draw(im)
    d.ellipse([cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1], fill=outline + (255,))
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=dark + (255,))
    d.ellipse([cx - rx + 1, cy - ry + 1, cx + rx - 2, cy + ry - 3], fill=mid + (255,))
    d.ellipse([cx - int(rx * 0.65), cy - ry + 2, cx + int(rx * 0.35), cy - ry + max(4, ry // 2 + 2)], fill=hi + (255,))


def paint_ground(
    im: Image.Image,
    horizon_y: int,
    border_c: tuple[int, int, int],
    floor_main: tuple[int, int, int],
    floor_alt: tuple[int, int, int],
    pebble_dark: tuple[int, int, int],
    pebble_hi: tuple[int, int, int],
    rng: random.Random,
    tiles: bool = False,
) -> None:
    w, h = im.size
    px = im.load()
    # Horizon ground edge band + clean floor
    for y in range(horizon_y, h):
        for x in range(w):
            if y == horizon_y:
                px[x, y] = pebble_dark + (255,)
            elif y <= horizon_y + 3:
                px[x, y] = border_c + (255,)
            else:
                px[x, y] = floor_main + (255,)

    d = ImageDraw.Draw(im)
    # Organic subtle terrain depressions so arena stays uncluttered
    for _ in range(12):
        rx = rng.randint(10, w - 20)
        ry = rng.randint(horizon_y + 14, h - 12)
        rw = rng.randint(8, 20)
        rh = rng.randint(3, 6)
        d.ellipse([rx, ry, rx + rw, ry + rh], fill=floor_alt + (255,))

    if tiles:
        # Clean dungeon stone grid lines
        for ty in range(horizon_y + 12, h, 14):
            for x in range(w):
                if (x + ty) % 19 > 2:
                    px[x, ty] = floor_alt + (255,)
        for ty in range(horizon_y + 12, h, 14):
            off = 12 if ((ty // 14) % 2) else 0
            for tx in range(off, w, 24):
                for y in range(ty, min(h, ty + 14)):
                    px[tx, y] = floor_alt + (255,)

    # Crisp scattered micro pebbles (2-4px pixels)
    for _ in range(28):
        pxx = rng.randint(6, w - 8)
        pyy = rng.randint(horizon_y + 8, h - 5)
        px[pxx, pyy] = pebble_dark + (255,)
        px[pxx + 1, pyy] = pebble_dark + (255,)
        px[pxx, pyy - 1] = pebble_hi + (255,)


def load_user_map(stage_id: str) -> Image.Image | None:
    for ext in ("png", "jpg", "jpeg", "webp"):
        cand = ROOT / "output" / "ai_raw" / f"user_{stage_id}_map.{ext}"
        if cand.is_file():
            src = Image.open(cand).convert("RGBA")
            # Crop slightly from top sky so walkable ground aligns cleanly below WALK_MIN_Y
            target_h = min(src.height, round(src.width * 296 / 460))
            top = max(0, src.height - target_h)
            cropped = src.crop((0, top, src.width, src.height))
            return cropped.resize((460, 296), Image.Resampling.LANCZOS)
    return None


def build_wasteland() -> Image.Image:
    custom = load_user_map("wasteland")
    if custom is not None:
        return custom

    w, h = 230, 148
    im = Image.new("RGBA", (w, h), (0, 0, 0, 255))
    px = im.load()
    rng = random.Random(303)

    dither_band(px, w, 0, 72, [(78, 52, 46), (112, 72, 56), (148, 96, 70)])

    # Far brown mesa wall
    for cx in range(8, w, 18):
        draw_crag(im, cx, 71, rng.randint(10, 16), rng.randint(24, 42), (74, 48, 38), (112, 73, 55), (146, 98, 72), rng)

    # Foreground jagged canyon cliffs matching Slotbound Wasteland screenshot
    for cx in (14, 34, 62, 92, 134, 174, 208):
        draw_crag(im, cx, 72, rng.randint(11, 17), rng.randint(30, 50), (62, 38, 32), (104, 64, 47), (156, 102, 74), rng)

    paint_ground(im, 70, (166, 132, 96), (190, 156, 114), (168, 135, 96), (92, 62, 45), (218, 186, 142), rng)

    # Signature Slotbound Wasteland Giant Monster Ribcage + Skull along cliff base!
    d = ImageDraw.Draw(im)
    bone_hi = (242, 234, 218, 255)
    bone_mid = (214, 200, 178, 255)
    bone_sh = (158, 142, 122, 255)
    ink = (42, 28, 24, 255)

    # Giant curved white ribcage arcs (left-center)
    for i in range(5):
        rx = 118 + i * 7
        top = 55 + abs(i - 2) * 2
        d.arc([rx, top, rx + 14, 76], start=190, end=340, fill=ink, width=3)
        d.arc([rx, top + 1, rx + 13, 76], start=195, end=335, fill=bone_hi, width=2)

    # Sand drift mound hugging fossil skull base so it looks grounded into canyon dirt
    d.ellipse([116, 67, 184, 74], fill=(168, 135, 96, 255))

    # Horned monster skull (center-right cliff base)
    d.ellipse([162, 58, 182, 72], fill=ink)
    d.ellipse([163, 59, 181, 71], fill=bone_mid)
    d.ellipse([164, 60, 178, 68], fill=bone_hi)
    # Horns
    d.polygon([(164, 60), (158, 53), (166, 58)], fill=bone_hi)
    d.polygon([(179, 60), (185, 53), (177, 58)], fill=bone_mid)
    # Dark eye sockets & teeth
    d.rectangle([166, 63, 169, 66], fill=ink)
    d.rectangle([174, 63, 177, 66], fill=ink)
    d.rectangle([169, 68, 173, 70], fill=bone_sh)
    return im


def build_open_forest() -> Image.Image:
    custom = load_user_map("open_forest")
    if custom is not None:
        return custom

    w, h = 230, 148
    im = Image.new("RGBA", (w, h), (0, 0, 0, 255))
    px = im.load()
    rng = random.Random(101)

    dither_band(px, w, 0, 72, [(74, 134, 184), (118, 184, 218), (172, 224, 232)])

    # Distant olive ridge (varied irregular tree crowns)
    for cx in range(0, w, 14):
        draw_canopy(im, cx, rng.randint(54, 62), rng.randint(12, 17), rng.randint(10, 14), (24, 48, 32), (34, 72, 42), (48, 96, 52), (76, 132, 68))

    d = ImageDraw.Draw(im)
    # Ancient mossy stone forest ruin archway on left-center horizon
    d.rectangle([66, 36, 96, 72], fill=(38, 42, 46, 255))
    d.rectangle([68, 38, 94, 72], fill=(118, 126, 132, 255))
    d.ellipse([74, 46, 88, 73], fill=(26, 46, 36, 255))
    d.rectangle([74, 58, 88, 73], fill=(26, 46, 36, 255))
    d.ellipse([66, 32, 82, 42], fill=(72, 136, 54, 255))

    # Varied layered oak canopies (natural height/width rhythm, not identical circles)
    oak_specs = [
        (16, 38, 19, 13), (42, 43, 16, 11), (114, 36, 20, 14),
        (146, 41, 17, 12), (178, 38, 18, 13), (212, 42, 17, 11),
    ]
    for tx, ty, rx, ry in oak_specs:
        d.rectangle([tx - 4, ty + ry - 3, tx + 4, 72], fill=(42, 28, 22, 255))
        d.rectangle([tx - 3, ty + ry - 3, tx + 3, 72], fill=(98, 64, 42, 255))
        d.rectangle([tx - 3, ty + ry - 3, tx - 1, 71], fill=(134, 92, 58, 255))
        draw_canopy(im, tx - 5, ty + 3, rx - 4, ry - 2, (22, 34, 24), (28, 68, 38), (48, 110, 48), (94, 156, 58))
        draw_canopy(im, tx + 4, ty, rx - 2, ry, (22, 34, 24), (32, 76, 42), (58, 124, 54), (116, 178, 66))

    # Sunlit earthy meadow clearing + irregular mossy hedge edge
    paint_ground(im, 70, (86, 124, 58), (186, 152, 108), (162, 128, 88), (64, 96, 44), (212, 182, 134), rng)
    for gx in range(2, w - 4, 11):
        bh = rng.randint(5, 9)
        d.ellipse([gx, 70 - bh + 2, gx + rng.randint(10, 15), 72], fill=(56, 104, 44, 255))
        d.ellipse([gx + 2, 70 - bh + 3, gx + 9, 69], fill=(104, 162, 60, 255))
    return im


def build_deep_cave() -> Image.Image:
    custom = load_user_map("deep_cave")
    if custom is not None:
        return custom

    w, h = 230, 148
    im = Image.new("RGBA", (w, h), (0, 0, 0, 255))
    px = im.load()
    rng = random.Random(202)

    dither_band(px, w, 0, 72, [(16, 16, 34), (26, 28, 52), (40, 44, 74)])

    # Cavern rock walls
    for cx in range(10, w, 20):
        draw_crag(im, cx, 72, 14, rng.randint(30, 48), (20, 22, 42), (38, 44, 70), (62, 74, 104), rng)

    # Hanging stalactites from top ceiling
    d = ImageDraw.Draw(im)
    for sx in range(8, w, 17):
        sh = rng.randint(12, 26)
        d.polygon([(sx - 4, 0), (sx + 4, 0), (sx, sh)], fill=(28, 32, 56, 255))
        d.polygon([(sx - 3, 0), (sx, 0), (sx, sh - 2)], fill=(54, 62, 92, 255))

    # Glowing cyan & amethyst crystals embedded along cliff wall
    for kx, col_d, col_b in ((36, (14, 116, 144), (56, 189, 248)), (96, (107, 33, 168), (192, 132, 252)), (158, (14, 116, 144), (103, 232, 249)), (204, (107, 33, 168), (216, 180, 254))):
        d.polygon([(kx - 4, 70), (kx - 6, 56), (kx - 2, 52), (kx + 2, 70)], fill=col_d + (255,))
        d.polygon([(kx - 1, 70), (kx + 1, 49), (kx + 5, 54), (kx + 4, 70)], fill=col_b + (255,))

    paint_ground(im, 70, (66, 76, 108), (74, 84, 116), (56, 64, 92), (32, 36, 56), (118, 136, 176), rng, tiles=True)
    return im


def build_lost_ruins() -> Image.Image:
    w, h = 230, 148
    im = Image.new("RGBA", (w, h), (0, 0, 0, 255))
    px = im.load()
    rng = random.Random(404)

    dither_band(px, w, 0, 72, [(54, 48, 72), (108, 86, 98), (168, 132, 110)])

    # Distant crumbling pyramid / cliff silhouette
    for cx in (46, 184):
        draw_crag(im, cx, 71, 26, 40, (94, 78, 66), (132, 112, 92), (166, 144, 116), rng)

    # Sandstone columns + broken temple lintel + glowing turquoise rune pillar
    d = ImageDraw.Draw(im)
    for colx in (24, 68, 116, 162, 204):
        top = rng.randint(24, 38)
        d.rectangle([colx - 5, top, colx + 5, 71], fill=(56, 46, 38, 255))
        d.rectangle([colx - 4, top + 1, colx + 4, 71], fill=(164, 142, 114, 255))
        d.rectangle([colx - 4, top + 1, colx, 71], fill=(208, 186, 152, 255))
        # Glowing turquoise glyph on middle pillar
        if colx in (68, 116, 162):
            d.rectangle([colx - 1, top + 12, colx + 1, top + 18], fill=(45, 212, 191, 255))
    # Horizontal broken lintel spanning left pillars
    d.rectangle([18, 32, 74, 38], fill=(56, 46, 38, 255))
    d.rectangle([19, 33, 73, 37], fill=(196, 172, 138, 255))

    paint_ground(im, 70, (154, 136, 108), (176, 156, 124), (148, 128, 102), (96, 82, 66), (218, 198, 164), rng, tiles=True)
    return im


def build_crimson_hell() -> Image.Image:
    w, h = 230, 148
    im = Image.new("RGBA", (w, h), (0, 0, 0, 255))
    px = im.load()
    rng = random.Random(505)

    dither_band(px, w, 0, 72, [(32, 10, 16), (72, 18, 22), (124, 34, 24)])

    for cx in range(12, w, 19):
        draw_crag(im, cx, 72, rng.randint(9, 15), rng.randint(32, 52), (34, 16, 22), (62, 26, 32), (108, 42, 38), rng)

    # Flowing bright lava falls pouring down the cliffs
    d = ImageDraw.Draw(im)
    for lx in (56, 142, 192):
        d.rectangle([lx - 4, 36, lx + 4, 71], fill=(220, 38, 38, 255))
        d.rectangle([lx - 2, 37, lx + 2, 71], fill=(249, 115, 22, 255))
        d.rectangle([lx - 1, 39, lx + 1, 70], fill=(253, 224, 71, 255))
        d.ellipse([lx - 10, 65, lx + 10, 71], fill=(249, 115, 22, 255))

    paint_ground(im, 70, (94, 36, 34), (72, 54, 60), (54, 40, 46), (28, 18, 24), (146, 68, 52), rng, tiles=True)
    return im


def build_split_space() -> Image.Image:
    w, h = 230, 148
    im = Image.new("RGBA", (w, h), (0, 0, 0, 255))
    px = im.load()
    rng = random.Random(606)

    dither_band(px, w, 0, 72, [(10, 10, 28), (22, 20, 54), (42, 34, 88)])

    # Pixel starfield + cyan/violet dimensional rift streaks
    d = ImageDraw.Draw(im)
    for _ in range(48):
        sx, sy = rng.randint(2, w - 3), rng.randint(2, 62)
        px[sx, sy] = (224, 242, 254, 255) if rng.random() > 0.35 else (192, 132, 252, 255)

    # Glowing cosmic rift crack in center sky
    d.polygon([(94, 8), (118, 34), (110, 38), (84, 12)], fill=(168, 85, 247, 255))
    d.polygon([(95, 10), (114, 33), (109, 35), (89, 14)], fill=(103, 232, 249, 255))

    # Shattered floating astral monoliths along horizon
    for cx in (26, 76, 136, 188):
        draw_crag(im, cx, 71, rng.randint(10, 14), rng.randint(24, 42), (24, 22, 52), (48, 44, 92), (96, 92, 158), rng)
        d.rectangle([cx - 1, 54, cx + 1, 62], fill=(34, 211, 238, 255))

    paint_ground(im, 70, (76, 86, 146), (52, 50, 92), (38, 36, 70), (20, 18, 42), (103, 232, 249), rng, tiles=True)
    return im


def build_showcase() -> None:
    """Create review/antigravity_showcase.png summarizing our upgraded pixel suite."""
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    canvas = Image.new("RGBA", (960, 740), (20, 18, 30, 255))
    draw = ImageDraw.Draw(canvas)

    def paste_frame(path: Path, x: int, y: int, fw: int, fh: int, scale: int) -> None:
        sheet = Image.open(path).convert("RGBA")
        f0 = sheet.crop((0, 0, fw, fh)).resize((fw * scale, fh * scale), Image.Resampling.NEAREST)
        canvas.alpha_composite(f0, (x, y))

    draw.text((16, 10), "SLOTBOUND PIXEL-FORGE SHOWCASE (AI SPRITES + MAPS + ICONS)", fill=(254, 240, 138, 255))

    # Row 1: 7 Starters + Royal Blue Knight (user upload)
    allies = manifest["allies"]
    find_one = lambda cls, tier, fac=None: next(
        (u for u in allies if u["class"] == cls and u["tier"] == tier and (fac is None or u.get("faction") == fac)),
        next((u for u in allies if u["class"] == cls and u["tier"] == tier), next(u for u in allies if u["class"] == cls)),
    )
    starters = [
        find_one("warrior", 1),
        find_one("archer", 1),
        find_one("spearman", 1),
        find_one("mage", 1),
        find_one("cavalry", 1),
        find_one("duelist", 1),
        find_one("jester", 1),
        find_one("warrior", 3, "empire"),
    ]
    draw.text((16, 32), "STARTERS + USER ROYAL KNIGHT (2X)", fill=(148, 163, 184, 255))
    x = 16
    for u in starters:
        fw, fh = u["assets"]["frame_w"], u["assets"]["frame_h"]
        paste_frame(PUBLIC / u["assets"]["sheet"], x, 46, fw, fh, 2)
        x += fw * 2 + 8

    # Row 2: Elite & Prism tier heroes
    elites = [
        find_one("warrior", 4, "abyss"),
        find_one("archer", 3, "arcane"),
        find_one("spearman", 3, "outlaw"),
        find_one("mage", 4, "celestial"),
        find_one("cavalry", 4, "holy"),
        find_one("duelist", 4, "outlaw"),
        find_one("jester", 5),
        find_one("warrior", 5, "holy"),
    ]
    draw.text((16, 152), "PROMOTED ELITES & PRISM APEX (2X)", fill=(148, 163, 184, 255))
    x = 16
    for u in elites:
        fw, fh = u["assets"]["frame_w"], u["assets"]["frame_h"]
        paste_frame(PUBLIC / u["assets"]["sheet"], x, 168, fw, fh, 2)
        x += fw * 2 + 8

    # Row 3: Enemies across all 6 stages
    draw.text((16, 274), "STAGE ENEMIES (FOREST / CAVE / WASTELAND / RUINS / HELL / SPACE)", fill=(148, 163, 184, 255))
    sample_enemies = [manifest["enemies"][i] for i in (0, 3, 4, 7, 8, 11, 13, 15, 16, 19, 21, 23)]
    x = 16
    for en in sample_enemies:
        paste_frame(PUBLIC / en["assets"]["sheet"], x, 290, 48, 48, 1)
        draw.text((x + 4, 340), f"S{en['stage']}", fill=(203, 213, 225, 255))
        x += 60

    # Row 4: All 6 Stage Bosses
    draw.text((16, 366), "ALL 6 STAGE BOSSES (80x80)", fill=(252, 165, 165, 255))
    x = 16
    for b in manifest["bosses"]:
        paste_frame(PUBLIC / b["assets"]["sheet"], x, 384, 80, 80, 1)
        x += 92

    # Row 4 right: 7 Slot Machine Icons (4 top, 3 bottom)
    draw.text((610, 366), "7 SLOT CABINET ICONS (32x32)", fill=(253, 224, 71, 255))
    for i, cls in enumerate(("warrior", "archer", "spearman", "mage", "cavalry", "duelist", "jester")):
        sx = 610 + (i % 4) * 58
        sy = 386 + (i // 4) * 52
        ic = Image.open(ASSETS / "icons" / "slots" / f"symbol_{cls}_32.png").convert("RGBA").resize((40, 40), Image.Resampling.NEAREST)
        draw.rectangle([sx - 3, sy - 3, sx + 43, sy + 43], fill=(220, 215, 207, 255), outline=(77, 64, 97, 255))
        canvas.alpha_composite(ic, (sx, sy))

    # Row 5: All 6 Diorama Battle Maps
    draw.text((16, 484), "ALL 6 STAGE BATTLE MAPS (460x296 THUMBNAILS)", fill=(125, 211, 252, 255))
    stages = ["open_forest", "deep_cave", "wasteland", "lost_ruins", "crimson_hell", "split_space"]
    for i, st in enumerate(stages):
        mx = 16 + (i % 3) * 310
        my = 504 + (i // 3) * 114
        mp = Image.open(MAPS_DIR / f"{st}.png").convert("RGBA").resize((172, 110), Image.Resampling.NEAREST)
        canvas.alpha_composite(mp, (mx, my))
        draw.text((mx + 180, my + 40), st.upper(), fill=(248, 250, 252, 255))

    REVIEW.mkdir(parents=True, exist_ok=True)
    canvas.save(REVIEW / "antigravity_showcase.png", optimize=True)


def main() -> None:
    MAPS_DIR.mkdir(parents=True, exist_ok=True)
    builders = {
        "open_forest": build_open_forest,
        "deep_cave": build_deep_cave,
        "wasteland": build_wasteland,
        "lost_ruins": build_lost_ruins,
        "crimson_hell": build_crimson_hell,
        "split_space": build_split_space,
    }
    for stage_id, fn in builders.items():
        base = fn()
        full = base if base.size == (460, 296) else base.resize((460, 296), Image.Resampling.NEAREST)
        full.save(MAPS_DIR / f"{stage_id}.png", optimize=True)

    (MAPS_DIR / "maps_manifest.json").write_text(
        json.dumps({"maps": list(builders.keys())}, indent=2) + "\n",
        encoding="utf-8",
    )
    build_showcase()
    print("Generated 6 maps (460x296), maps_manifest.json, and review/antigravity_showcase.png cleanly!")


if __name__ == "__main__":
    main()
