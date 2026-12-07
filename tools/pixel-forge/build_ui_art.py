#!/usr/bin/env python3
"""16-bit Pixel UI Asset Generator for Slotbound Pixel.

Generates crisp native pixel-art UI assets upscaled 2x NEAREST into public/assets/ui/:
- cabinet_skull_topper.png (288x64)
- skeleton_shop_bg.png (460x296)
- icons/*.png (32x32)
- items/*.png (40x40)
- cores/*.png (40x40)
"""
from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
UI_DIR = ROOT / "public" / "assets" / "ui"
ICONS_DIR = UI_DIR / "icons"
ITEMS_DIR = UI_DIR / "items"
CORES_DIR = UI_DIR / "cores"
IMPRINTS_DIR = UI_DIR / "imprints"

OUTLINE = (23, 17, 26, 255)


def add_outline(im: Image.Image, outline_col=OUTLINE) -> Image.Image:
    w, h = im.size
    src = im.load()
    out = im.copy()
    dst = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3] == 0:
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h and src[nx, ny][3] > 0:
                        dst[x, y] = outline_col
                        break
    return out


def save_2x(im: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    up = im.resize((im.width * 2, im.height * 2), Image.Resampling.NEAREST)
    up.save(path, optimize=True)


def build_skull_topper() -> None:
    w, h = 144, 32
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # Top horizontal iron pipe + chains hanging left & right
    d.rectangle([8, 2, w - 9, 6], fill=(64, 52, 76, 255), outline=OUTLINE)
    d.line([(9, 3), (w - 10, 3)], fill=(116, 100, 134, 255))
    for cx in (22, 121):
        for cy in range(6, 23, 4):
            d.rectangle([cx - 2, cy, cx + 2, cy + 3], fill=(90, 78, 104, 255), outline=OUTLINE)

    # Left & right bone clamp ears (sitting at cabinet outer corners)
    for ex, sign in ((6, 1), (w - 18, -1)):
        d.rectangle([ex, 22, ex + 11, 30], fill=(214, 206, 222, 255), outline=OUTLINE)
        d.rectangle([ex + 2, 23, ex + 9, 25], fill=(244, 240, 250, 255))
        nx = ex if sign > 0 else ex + 7
        d.rectangle([nx, 19, nx + 4, 23], fill=(168, 158, 180, 255), outline=OUTLINE)

    # Curved Devil Horns rising from skull sides
    horn_l = [(54, 15), (41, 13), (32, 5), (36, 2), (46, 8), (58, 10)]
    horn_r = [(w - 54, 15), (w - 41, 13), (w - 32, 5), (w - 36, 2), (w - 46, 8), (w - 58, 10)]
    d.polygon(horn_l, fill=(96, 84, 112, 255), outline=OUTLINE)
    d.polygon(horn_r, fill=(96, 84, 112, 255), outline=OUTLINE)
    d.line([(38, 5), (50, 10)], fill=(164, 152, 182, 255), width=2)
    d.line([(w - 38, 5), (w - 50, 10)], fill=(164, 152, 182, 255), width=2)

    # Shaded Cranium + Cheekbones + Tapered Jaw
    cx = w // 2
    d.ellipse([cx - 17, 5, cx + 17, 24], fill=(196, 188, 208, 255), outline=OUTLINE)
    d.ellipse([cx - 14, 6, cx + 14, 19], fill=(238, 234, 245, 255))
    d.ellipse([cx - 9, 7, cx + 6, 13], fill=(252, 250, 255, 255))
    # Cheekbone notches + Jaw
    d.polygon([(cx - 11, 21), (cx + 11, 21), (cx + 9, 30), (cx - 9, 30)], fill=(176, 168, 190, 255), outline=OUTLINE)
    # Eye sockets + subtle brow shadow
    d.rectangle([cx - 12, 13, cx - 4, 19], fill=OUTLINE)
    d.rectangle([cx + 4, 13, cx + 12, 19], fill=OUTLINE)
    d.rectangle([cx - 10, 15, cx - 7, 17], fill=(78, 62, 92, 255))
    d.rectangle([cx + 7, 15, cx + 10, 17], fill=(78, 62, 92, 255))
    # Nose cavity & crisp individual pixel teeth
    d.polygon([(cx, 17), (cx - 2, 21), (cx + 2, 21)], fill=OUTLINE)
    for tx in range(cx - 7, cx + 7, 4):
        d.rectangle([tx, 24, tx + 2, 29], fill=(236, 232, 242, 255))
        d.line([(tx + 3, 24), (tx + 3, 29)], fill=OUTLINE)

    save_2x(im, UI_DIR / "cabinet_skull_topper.png")


def build_skeleton_shop_bg() -> None:
    w, h = 230, 148
    im = Image.new("RGBA", (w, h), (30, 20, 28, 255))
    d = ImageDraw.Draw(im)

    # Dark plank tavern back wall
    for bx in range(0, w, 18):
        col = (38, 24, 34, 255) if (bx // 18) % 2 == 0 else (33, 21, 30, 255)
        d.rectangle([bx, 0, bx + 17, 94], fill=col)
        d.line([(bx, 0), (bx, 94)], fill=(20, 12, 20, 255))

    # Top timber ceiling beam
    d.rectangle([0, 0, w, 12], fill=(64, 42, 36, 255))
    d.line([(0, 10), (w, 10)], fill=(96, 66, 52, 255))
    d.line([(0, 12), (w, 12)], fill=OUTLINE)

    # Background apothecary shelves + bottles (skip behind SHOP sign for clean readability)
    potion_cols = [
        (175, 42, 56), (42, 138, 188), (208, 152, 42), (56, 152, 84),
        (132, 68, 184), (176, 114, 66)
    ]
    for sy in (30, 62):
        d.rectangle([6, sy, w - 7, sy + 4], fill=(74, 48, 38, 255), outline=OUTLINE)
        for idx, px in enumerate(range(14, w - 16, 15)):
            if 58 <= px <= 116:
                continue
            if 126 <= px <= 190:
                continue
            pc = potion_cols[(idx + sy) % len(potion_cols)]
            bh = 10 + (idx % 3) * 3
            d.rectangle([px, sy - bh, px + 7, sy - 1], fill=pc + (255,), outline=OUTLINE)
            d.rectangle([px + 2, sy - bh - 3, px + 5, sy - bh], fill=(168, 134, 98, 255), outline=OUTLINE)
            d.point((px + 2, sy - bh + 2), fill=(248, 250, 252, 255))

    # Vertical wooden tavern posts framing left & right
    for vx in (5, 218):
        d.rectangle([vx, 0, vx + 7, 96], fill=(78, 50, 38, 255), outline=OUTLINE)
        d.line([(vx + 2, 0), (vx + 2, 96)], fill=(116, 78, 58, 255))

    # Hanging "SHOP" pixel signboard on chains (right-center above counter)
    for cx in (140, 178):
        for cy in range(12, 28, 3):
            d.rectangle([cx - 1, cy, cx + 1, cy + 2], fill=(120, 108, 132, 255), outline=OUTLINE)
    d.rectangle([128, 27, 190, 52], fill=(64, 52, 72, 255), outline=OUTLINE)
    d.rectangle([130, 29, 188, 50], fill=(34, 26, 40, 255), outline=(104, 86, 116, 255))
    glyphs = {
        "S": ["01110", "10001", "10000", "01110", "00001", "00001", "10001", "01110"],
        "H": ["10001", "10001", "10001", "11111", "10001", "10001", "10001", "10001"],
        "O": ["01110", "10001", "10001", "10001", "10001", "10001", "10001", "01110"],
        "P": ["11110", "10001", "10001", "11110", "10000", "10000", "10000", "10000"],
    }
    ox = 136
    for ch in "SHOP":
        mat = glyphs[ch]
        for gy, row in enumerate(mat):
            for gx, bit in enumerate(row):
                if bit == "1":
                    d.rectangle([ox + gx * 2, 32 + gy * 2, ox + gx * 2 + 1, 33 + gy * 2], fill=(244, 232, 212, 255))
        ox += 12

    # Hooded Skeleton Merchant on Left-Center
    # Layered draped cloak shoulders + fold shadows + pale highlight rim
    d.polygon([(54, 94), (62, 54), (78, 46), (100, 46), (114, 56), (120, 94)], fill=(82, 36, 52, 255), outline=OUTLINE)
    d.polygon([(64, 94), (70, 58), (88, 54), (104, 62), (108, 94)], fill=(54, 22, 36, 255))
    d.line([(63, 55), (56, 92)], fill=(122, 58, 76, 255), width=2)
    d.line([(112, 56), (118, 92)], fill=(42, 16, 26, 255), width=2)
    # Hood silhouette & deep inner shadow
    d.ellipse([66, 18, 110, 62], fill=(96, 44, 62, 255), outline=OUTLINE)
    d.arc([68, 20, 108, 58], start=190, end=330, fill=(138, 70, 92, 255), width=2)
    d.ellipse([72, 24, 106, 56], fill=(28, 14, 24, 255), outline=OUTLINE)
    # Skeleton skull face tilted thoughtfully
    d.ellipse([77, 29, 101, 49], fill=(224, 212, 198, 255), outline=OUTLINE)
    d.ellipse([80, 31, 96, 38], fill=(244, 236, 224, 255))
    d.rectangle([81, 45, 97, 54], fill=(198, 186, 172, 255), outline=OUTLINE)
    d.rectangle([81, 37, 87, 42], fill=OUTLINE)
    d.rectangle([91, 37, 97, 42], fill=OUTLINE)
    d.point((84, 39), fill=(250, 204, 21, 255))
    d.point((94, 39), fill=(250, 204, 21, 255))
    d.rectangle([88, 43, 90, 45], fill=OUTLINE)
    for tx in range(83, 96, 3):
        d.line([(tx, 49), (tx, 53)], fill=OUTLINE)
    # Slanted bony forearm + curled fingers propped thoughtfully on jaw
    d.line([(106, 76), (99, 58)], fill=OUTLINE, width=6)
    d.line([(106, 76), (99, 58)], fill=(214, 200, 186, 255), width=4)
    for fx, fy in ((94, 52), (97, 51), (100, 52)):
        d.rectangle([fx, fy, fx + 2, fy + 5], fill=(232, 220, 206, 255), outline=OUTLINE)
    # Left bony hand resting gracefully on front tavern counter
    d.ellipse([60, 88, 74, 95], fill=(214, 200, 186, 255), outline=OUTLINE)
    for fx in (62, 66, 70):
        d.line([(fx, 90), (fx, 94)], fill=OUTLINE)

    # Front Wooden Tavern Counter Base (y = 92..148)
    d.rectangle([0, 92, w, 98], fill=(122, 86, 68, 255), outline=OUTLINE)
    d.line([(0, 93), (w, 93)], fill=(166, 122, 96, 255))
    d.rectangle([0, 98, w, h], fill=(58, 40, 38, 255))
    for px in range(0, w, 20):
        d.line([(px, 98), (px, h)], fill=(38, 24, 26, 255))

    save_2x(im, UI_DIR / "skeleton_shop_bg.png")


def new_grid(size: int) -> tuple[Image.Image, ImageDraw.ImageDraw]:
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def build_hud_and_nav_icons() -> None:
    specs: dict[str, callable] = {}

    def icon_gold(im, d):
        d.ellipse([2, 2, 13, 13], fill=(245, 158, 11, 255))
        d.ellipse([3, 3, 12, 12], fill=(254, 240, 138, 255))
        d.rectangle([6, 5, 9, 10], fill=(217, 119, 6, 255))

    def icon_heart(im, d):
        d.polygon([(8, 13), (2, 7), (3, 3), (6, 3), (8, 5), (10, 3), (13, 3), (14, 7)], fill=(220, 38, 38, 255))
        d.rectangle([4, 4, 6, 6], fill=(254, 202, 202, 255))

    def icon_unit(im, d):
        d.ellipse([5, 2, 10, 7], fill=(248, 250, 252, 255))
        d.polygon([(3, 13), (5, 7), (10, 7), (12, 13)], fill=(226, 232, 240, 255))
        d.rectangle([2, 12, 13, 14], fill=(203, 213, 225, 255))

    def icon_essence(im, d):
        d.polygon([(8, 1), (13, 6), (8, 14), (3, 6)], fill=(56, 189, 248, 255))
        d.polygon([(8, 2), (10, 6), (8, 11), (5, 6)], fill=(186, 230, 253, 255))

    def icon_skull(im, d):
        d.ellipse([3, 2, 12, 11], fill=(226, 232, 240, 255))
        d.rectangle([5, 9, 10, 13], fill=(203, 213, 225, 255))
        d.rectangle([5, 6, 6, 8], fill=OUTLINE)
        d.rectangle([9, 6, 10, 8], fill=OUTLINE)

    def icon_boss(im, d):
        d.polygon([(3, 5), (2, 2), (5, 4)], fill=(239, 68, 68, 255))
        d.polygon([(12, 5), (13, 2), (10, 4)], fill=(239, 68, 68, 255))
        d.ellipse([4, 4, 11, 13], fill=(220, 38, 38, 255))
        d.point((6, 7), fill=(254, 240, 138, 255))
        d.point((9, 7), fill=(254, 240, 138, 255))

    def icon_nudge_fist(im, d):
        d.rectangle([5, 2, 10, 7], fill=(203, 213, 225, 255))
        d.rectangle([3, 6, 12, 11], fill=(148, 163, 184, 255))
        d.polygon([(8, 14), (4, 10), (12, 10)], fill=(248, 250, 252, 255))

    def icon_book(im, d):
        d.rectangle([2, 3, 13, 12], fill=(240, 227, 189, 255))
        d.line([(8, 3), (8, 12)], fill=(120, 92, 68, 255))
        d.line([(4, 5), (6, 5)], fill=(120, 92, 68, 255))
        d.line([(4, 8), (6, 8)], fill=(120, 92, 68, 255))
        d.line([(10, 5), (12, 5)], fill=(120, 92, 68, 255))

    def icon_shop_bag(im, d):
        d.rectangle([5, 2, 10, 5], fill=(217, 119, 6, 255))
        d.ellipse([3, 5, 12, 14], fill=(245, 158, 11, 255))
        d.rectangle([6, 7, 9, 11], fill=(254, 240, 138, 255))

    def icon_swords(im, d):
        d.line([(3, 12), (12, 3)], fill=(226, 232, 240, 255), width=2)
        d.line([(12, 12), (3, 3)], fill=(148, 163, 184, 255), width=2)
        d.rectangle([2, 10, 5, 13], fill=(217, 119, 6, 255))
        d.rectangle([10, 10, 13, 13], fill=(217, 119, 6, 255))

    def icon_stage_scroll(im, d):
        d.rectangle([4, 2, 12, 13], fill=(240, 227, 189, 255))
        d.rectangle([2, 3, 4, 6], fill=(185, 164, 119, 255))
        d.rectangle([11, 10, 13, 13], fill=(185, 164, 119, 255))
        d.line([(6, 6), (10, 6)], fill=(120, 92, 68, 255))
        d.line([(6, 9), (10, 9)], fill=(120, 92, 68, 255))

    def icon_tree(im, d):
        d.rectangle([7, 9, 8, 13], fill=(124, 78, 52, 255))
        d.ellipse([3, 2, 12, 10], fill=(74, 222, 128, 255))
        d.point((7, 5), fill=(103, 232, 249, 255))

    def icon_syn(im, d):
        d.polygon([(3, 2), (12, 2), (12, 9), (8, 13), (3, 9)], fill=(168, 85, 247, 255))
        d.rectangle([5, 5, 10, 8], fill=(254, 240, 138, 255))

    def icon_dice(im, d):
        d.rectangle([2, 2, 13, 13], fill=(235, 232, 226, 255))
        d.rectangle([3, 3, 11, 11], fill=(250, 248, 244, 255))
        for px, py in ((4, 4), (10, 4), (7, 7), (4, 10), (10, 10)):
            d.point((px, py), fill=OUTLINE)

    def icon_ban_cross(im, d):
        d.line([(3, 3), (12, 12)], fill=(239, 68, 68, 255), width=2)
        d.line([(12, 3), (3, 12)], fill=(249, 115, 22, 255), width=2)

    def icon_dps_chart(im, d):
        d.rectangle([2, 12, 13, 13], fill=(203, 213, 225, 255))
        d.rectangle([3, 6, 5, 12], fill=(239, 68, 68, 255))
        d.rectangle([7, 3, 9, 12], fill=(56, 189, 248, 255))
        d.rectangle([11, 8, 13, 12], fill=(250, 204, 21, 255))

    def icon_faction_flag(im, d):
        d.rectangle([3, 2, 12, 13], fill=(185, 28, 28, 255))
        d.polygon([(3, 13), (8, 10), (12, 13)], fill=(30, 20, 32, 255))
        d.rectangle([5, 3, 10, 9], fill=(245, 158, 11, 255))
        d.rectangle([7, 4, 8, 8], fill=(254, 240, 138, 255))

    def icon_portal_absorb(im, d):
        d.ellipse([2, 2, 13, 13], fill=(52, 40, 62, 255))
        d.ellipse([4, 3, 11, 12], fill=(18, 12, 24, 255))
        d.rectangle([5, 6, 6, 8], fill=(168, 85, 247, 255))
        d.rectangle([9, 6, 10, 8], fill=(168, 85, 247, 255))
        d.point((5, 7), fill=(240, 171, 252, 255))
        d.point((9, 7), fill=(240, 171, 252, 255))

    def icon_wave_foes_badge(im, d):
        d.ellipse([2, 2, 13, 13], fill=(64, 54, 76, 255))
        d.ellipse([4, 4, 11, 11], fill=(148, 163, 156, 255))
        d.rectangle([5, 6, 6, 8], fill=OUTLINE)
        d.rectangle([9, 6, 10, 8], fill=OUTLINE)
        d.polygon([(12, 6), (15, 8), (12, 10)], fill=(239, 68, 68, 255))

    def icon_anvil(im, d):
        d.polygon([(2, 5), (14, 5), (11, 9), (4, 9)], fill=(148, 163, 184, 255))
        d.line([(3, 6), (12, 6)], fill=(226, 232, 240, 255))
        d.rectangle([5, 9, 10, 12], fill=(100, 116, 139, 255))
        d.rectangle([3, 12, 12, 14], fill=(71, 85, 105, 255))

    def icon_trophy(im, d):
        d.rectangle([3, 2, 12, 13], fill=(240, 227, 189, 255))
        d.rectangle([2, 2, 13, 4], fill=(185, 164, 119, 255))
        d.ellipse([5, 5, 10, 10], fill=(220, 38, 38, 255))
        d.point((7, 7), fill=(254, 240, 138, 255))

    def icon_play(im, d):
        d.polygon([(4, 2), (13, 8), (4, 14)], fill=(248, 250, 252, 255))

    specs = {
        "hud_gold": icon_gold,
        "hud_heart": icon_heart,
        "hud_unit": icon_unit,
        "hud_essence": icon_essence,
        "hud_skull": icon_skull,
        "hud_boss": icon_boss,
        "btn_nudge_fist": icon_nudge_fist,
        "btn_book": icon_book,
        "btn_shop_bag": icon_shop_bag,
        "btn_swords": icon_swords,
        "btn_stage_scroll": icon_stage_scroll,
        "btn_tree": icon_tree,
        "btn_syn": icon_syn,
        "shop_reroll_dice": icon_dice,
        "shop_ban_cross": icon_ban_cross,
        "btn_dps_chart": icon_dps_chart,
        "btn_faction_flag": icon_faction_flag,
        "portal_absorb": icon_portal_absorb,
        "wave_foes_badge": icon_wave_foes_badge,
        "btn_anvil": icon_anvil,
        "btn_trophy": icon_trophy,
        "btn_play": icon_play,
    }
    for name, fn in specs.items():
        im, d = new_grid(16)
        fn(im, d)
        save_2x(add_outline(im), ICONS_DIR / f"{name}.png")


def draw_book_icon(d, cover_dark, cover_mid, cover_hi, emblem_fn):
    d.rectangle([3, 2, 16, 17], fill=cover_dark)
    d.rectangle([5, 2, 16, 15], fill=cover_mid)
    d.rectangle([6, 3, 15, 14], fill=cover_hi)
    # Book spine & bottom cream pages
    d.rectangle([3, 2, 5, 17], fill=cover_dark)
    d.rectangle([5, 15, 16, 17], fill=(240, 227, 189, 255))
    emblem_fn(d)


def build_item_icons() -> None:
    def draw_gem(d, dark, mid, hi):
        d.polygon([(10, 2), (16, 7), (14, 15), (6, 15), (4, 7)], fill=dark)
        d.polygon([(10, 3), (15, 7), (13, 13), (7, 13), (5, 7)], fill=mid)
        d.polygon([(10, 4), (12, 7), (10, 10), (7, 7)], fill=hi)

    def draw_bottle(d, liquid_dark, liquid_bright, heart_neck=False):
        d.rectangle([8, 2, 11, 4], fill=(180, 120, 72, 255))
        d.rectangle([7, 4, 12, 7], fill=(186, 230, 253, 255))
        d.ellipse([4, 7, 15, 17], fill=liquid_dark)
        d.ellipse([5, 8, 14, 15], fill=liquid_bright)
        d.rectangle([6, 9, 8, 11], fill=(255, 255, 255, 255))
        if heart_neck:
            d.point((10, 12), fill=(254, 226, 226, 255))

    def free_spin_token(im, d):
        d.ellipse([3, 3, 16, 16], fill=(217, 119, 6, 255))
        d.ellipse([4, 4, 15, 15], fill=(251, 191, 36, 255))
        d.rectangle([8, 6, 11, 13], fill=(254, 240, 138, 255))

    def nudge_kit(im, d):
        d.line([(4, 15), (14, 5)], fill=(148, 163, 184, 255), width=3)
        d.ellipse([11, 2, 17, 8], fill=(203, 213, 225, 255))
        d.rectangle([13, 3, 16, 5], fill=(0, 0, 0, 0))

    def golden_lever(im, d):
        d.rectangle([5, 13, 14, 17], fill=(146, 64, 14, 255))
        d.line([(10, 13), (13, 6)], fill=(251, 191, 36, 255), width=2)
        d.ellipse([10, 2, 16, 8], fill=(220, 38, 38, 255))
        d.point((12, 4), fill=(254, 202, 202, 255))

    def fate_basic(im, d):
        draw_gem(d, (21, 128, 61, 255), (74, 222, 128, 255), (187, 247, 208, 255))

    def fate_rare(im, d):
        draw_gem(d, (107, 33, 168, 255), (168, 85, 247, 255), (233, 213, 255, 255))

    def fate_legendary(im, d):
        draw_gem(d, (180, 83, 9, 255), (251, 191, 36, 255), (254, 249, 195, 255))

    def fate_prism(im, d):
        draw_gem(d, (8, 145, 178, 255), (34, 211, 238, 255), (224, 242, 254, 255))
        d.point((6, 10), fill=(244, 114, 182, 255))
        d.point((13, 10), fill=(250, 204, 21, 255))

    def command_banner(im, d):
        d.line([(5, 2), (5, 17)], fill=(180, 130, 82, 255), width=2)
        d.polygon([(6, 3), (16, 6), (13, 9), (16, 12), (6, 13)], fill=(185, 28, 28, 255))
        d.rectangle([8, 6, 11, 9], fill=(251, 191, 36, 255))

    def absorb_elixir(im, d):
        draw_bottle(d, (180, 83, 9, 255), (251, 191, 36, 255))

    def heart_tonic(im, d):
        draw_bottle(d, (185, 28, 28, 255), (248, 113, 113, 255), True)

    def battle_whetstone(im, d):
        d.polygon([(3, 13), (12, 4), (16, 7), (7, 16)], fill=(148, 163, 184, 255))
        d.polygon([(4, 12), (12, 5), (14, 6), (6, 13)], fill=(226, 232, 240, 255))
        d.point((14, 3), fill=(253, 224, 71, 255))
        d.point((16, 10), fill=(253, 224, 71, 255))

    def iron_gauntlet(im, d):
        # Flexed muscle power arm like Shotbound shop icon!
        d.polygon([(4, 14), (4, 10), (7, 8), (11, 8), (14, 5), (16, 6), (15, 11), (10, 15)], fill=(214, 140, 106, 255))
        d.polygon([(6, 10), (11, 9), (13, 12), (8, 13)], fill=(242, 182, 152, 255))

    def steel_cuirass(im, d):
        # Gleaming steel torso armor like Shotbound shop icon!
        d.polygon([(4, 5), (8, 3), (12, 3), (16, 5), (15, 11), (13, 16), (7, 16), (5, 11)], fill=(148, 163, 184, 255))
        d.polygon([(6, 6), (10, 5), (14, 6), (13, 12), (7, 12)], fill=(226, 232, 240, 255))
        d.rectangle([8, 4, 11, 7], fill=(251, 191, 36, 255))

    def m_warrior(im, d):
        draw_book_icon(d, (153, 27, 27, 255), (220, 38, 38, 255), (239, 68, 68, 255),
                       lambda dr: dr.line([(8, 12), (13, 5)], fill=(254, 240, 138, 255), width=2))

    def m_archer(im, d):
        draw_book_icon(d, (22, 101, 52, 255), (34, 197, 94, 255), (74, 222, 128, 255),
                       lambda dr: dr.arc([7, 5, 13, 12], start=270, end=90, fill=(254, 240, 138, 255), width=2))

    def m_spearman(im, d):
        draw_book_icon(d, (15, 118, 110, 255), (20, 184, 166, 255), (45, 212, 191, 255),
                       lambda dr: dr.polygon([(11, 4), (13, 8), (9, 8)], fill=(248, 250, 252, 255)))

    def m_mage(im, d):
        draw_book_icon(d, (107, 33, 168, 255), (147, 51, 234, 255), (192, 132, 252, 255),
                       lambda dr: (dr.polygon([(10, 4), (7, 11), (14, 11)], fill=(251, 191, 36, 255)),
                                   dr.line([(6, 11), (15, 11)], fill=(254, 240, 138, 255), width=1)))

    def m_cavalry(im, d):
        draw_book_icon(d, (180, 83, 9, 255), (217, 119, 6, 255), (251, 191, 36, 255),
                       lambda dr: dr.polygon([(8, 12), (8, 7), (11, 5), (14, 7), (11, 12)], fill=(120, 53, 15, 255)))

    def m_duelist(im, d):
        draw_book_icon(d, (67, 56, 202, 255), (99, 102, 241, 255), (129, 140, 248, 255),
                       lambda dr: (dr.line([(7, 12), (13, 5)], fill=(248, 250, 252, 255)),
                                   dr.line([(13, 12), (7, 5)], fill=(248, 250, 252, 255))))

    items = {
        "free_spin_token": free_spin_token,
        "nudge_kit": nudge_kit,
        "golden_lever": golden_lever,
        "fate_stone_basic": fate_basic,
        "fate_stone_rare": fate_rare,
        "fate_stone_legendary": fate_legendary,
        "fate_stone_prism": fate_prism,
        "command_banner": command_banner,
        "absorb_elixir": absorb_elixir,
        "heart_tonic": heart_tonic,
        "battle_whetstone": battle_whetstone,
        "iron_gauntlet": iron_gauntlet,
        "steel_cuirass": steel_cuirass,
        "manual_warrior": m_warrior,
        "manual_archer": m_archer,
        "manual_spearman": m_spearman,
        "manual_mage": m_mage,
        "manual_cavalry": m_cavalry,
        "manual_duelist": m_duelist,
    }
    for name, fn in items.items():
        im, d = new_grid(20)
        fn(im, d)
        save_2x(add_outline(im), ITEMS_DIR / f"{name}.png")


def build_core_icons() -> None:
    def c_twisted_bell(im, d):
        d.polygon([(7, 4), (12, 4), (15, 13), (4, 13)], fill=(168, 85, 247, 255))
        d.rectangle([8, 13, 11, 16], fill=(251, 191, 36, 255))

    def c_ban_stamp(im, d):
        d.rectangle([4, 11, 15, 15], fill=(120, 53, 15, 255))
        d.rectangle([8, 5, 11, 11], fill=(180, 83, 9, 255))
        d.line([(6, 6), (13, 13)], fill=(239, 68, 68, 255), width=2)

    def c_nutrient_leaf(im, d):
        d.ellipse([4, 5, 15, 14], fill=(34, 197, 94, 255))
        d.line([(5, 14), (14, 5)], fill=(187, 247, 208, 255))

    def c_coin_sack(im, d):
        d.rectangle([7, 3, 12, 6], fill=(180, 83, 9, 255))
        d.ellipse([4, 6, 15, 16], fill=(217, 119, 6, 255))
        d.rectangle([8, 9, 11, 13], fill=(254, 240, 138, 255))

    def c_double_ledger(im, d):
        d.rectangle([4, 3, 15, 16], fill=(240, 227, 189, 255))
        d.rectangle([6, 6, 13, 8], fill=(217, 119, 6, 255))
        d.rectangle([6, 10, 13, 12], fill=(217, 119, 6, 255))

    def c_golden_crest(im, d):
        d.polygon([(4, 4), (15, 4), (14, 12), (10, 16), (5, 12)], fill=(245, 158, 11, 255))
        d.rectangle([7, 6, 12, 11], fill=(254, 240, 138, 255))

    def c_prism_magnet(im, d):
        d.arc([4, 4, 15, 16], start=180, end=360, fill=(239, 68, 68, 255), width=3)
        d.rectangle([4, 10, 7, 15], fill=(56, 189, 248, 255))
        d.rectangle([12, 10, 15, 15], fill=(56, 189, 248, 255))

    def c_war_drum(im, d):
        d.rectangle([4, 6, 15, 15], fill=(185, 28, 28, 255))
        d.ellipse([4, 4, 15, 9], fill=(240, 227, 189, 255))
        d.line([(6, 3), (13, 7)], fill=(251, 191, 36, 255))

    def c_aegis_anvil(im, d):
        d.rectangle([3, 6, 16, 10], fill=(100, 116, 139, 255))
        d.rectangle([6, 10, 13, 15], fill=(71, 85, 105, 255))
        d.line([(4, 7), (15, 7)], fill=(226, 232, 240, 255))

    def c_essence_vein(im, d):
        d.polygon([(6, 4), (14, 3), (15, 15), (4, 15)], fill=(71, 85, 105, 255))
        d.polygon([(7, 6), (11, 4), (13, 12), (8, 12)], fill=(56, 189, 248, 255))

    def c_blood_pact(im, d):
        d.polygon([(10, 3), (15, 9), (13, 15), (7, 15), (5, 9)], fill=(185, 28, 28, 255))
        d.point((9, 9), fill=(254, 202, 202, 255))

    def c_overclock_gear(im, d):
        d.ellipse([4, 4, 15, 15], fill=(245, 158, 11, 255))
        d.ellipse([7, 7, 12, 12], fill=(56, 42, 62, 255))
        for px, py in ((9, 2), (9, 16), (2, 9), (16, 9)):
            d.rectangle([px, py, px + 1, py + 1], fill=(254, 240, 138, 255))

    def c_echo_reel(im, d):
        d.rectangle([4, 4, 15, 15], fill=(124, 58, 237, 255))
        d.line([(7, 4), (7, 15)], fill=(196, 181, 253, 255))
        d.line([(12, 4), (12, 15)], fill=(196, 181, 253, 255))

    def c_lucky_horseshoe(im, d):
        d.arc([4, 4, 15, 16], start=180, end=360, fill=(251, 191, 36, 255), width=3)
        d.rectangle([4, 10, 6, 15], fill=(251, 191, 36, 255))
        d.rectangle([13, 10, 15, 15], fill=(251, 191, 36, 255))

    cores = {
        "twisted_bell": c_twisted_bell,
        "ban_stamp": c_ban_stamp,
        "nutrient_leaf": c_nutrient_leaf,
        "coin_sack": c_coin_sack,
        "double_ledger": c_double_ledger,
        "golden_crest": c_golden_crest,
        "prism_magnet": c_prism_magnet,
        "war_drum": c_war_drum,
        "aegis_anvil": c_aegis_anvil,
        "essence_vein": c_essence_vein,
        "blood_pact": c_blood_pact,
        "overclock_gear": c_overclock_gear,
        "echo_reel": c_echo_reel,
        "lucky_horseshoe": c_lucky_horseshoe,
    }
    for name, fn in cores.items():
        im, d = new_grid(20)
        fn(im, d)
        save_2x(add_outline(im), CORES_DIR / f"{name}.png")


def build_imprint_icons() -> None:
    def imp_bg(d, dark, mid):
        d.rectangle([2, 2, 17, 17], fill=dark)
        d.rectangle([3, 3, 16, 16], fill=mid)

    def i_chain(im, d):
        imp_bg(d, (12, 74, 110, 255), (2, 132, 199, 255))
        d.polygon([(11, 3), (6, 10), (10, 10), (8, 16), (14, 9), (10, 9)], fill=(224, 242, 254, 255))

    def i_overlord(im, d):
        imp_bg(d, (146, 64, 14, 255), (217, 119, 6, 255))
        d.polygon([(4, 14), (4, 7), (7, 10), (10, 5), (13, 10), (16, 7), (16, 14)], fill=(254, 240, 138, 255))

    def i_shadow_clone(im, d):
        imp_bg(d, (88, 28, 135, 255), (126, 34, 206, 255))
        d.ellipse([4, 5, 10, 11], fill=(192, 132, 252, 255))
        d.ellipse([9, 8, 15, 14], fill=(243, 232, 255, 255))

    def i_volley(im, d):
        imp_bg(d, (120, 82, 34, 255), (180, 128, 56, 255))
        for dy in (-3, 0, 3):
            d.line([(4, 13 + dy), (15, 6 + dy)], fill=(254, 240, 138, 255), width=1)
            d.point((15, 6 + dy), fill=(255, 255, 255, 255))

    def i_vampiric(im, d):
        imp_bg(d, (127, 29, 29, 255), (185, 28, 28, 255))
        d.polygon([(5, 5), (7, 13), (9, 5)], fill=(254, 226, 226, 255))
        d.polygon([(11, 5), (13, 13), (15, 5)], fill=(254, 226, 226, 255))

    def i_frostbite(im, d):
        imp_bg(d, (14, 116, 144, 255), (8, 145, 178, 255))
        d.line([(10, 4), (10, 15)], fill=(207, 250, 254, 255), width=2)
        d.line([(4, 10), (15, 10)], fill=(207, 250, 254, 255), width=2)
        d.line([(6, 6), (14, 14)], fill=(165, 243, 252, 255), width=1)
        d.line([(14, 6), (6, 14)], fill=(165, 243, 252, 255), width=1)

    def i_thorns(im, d):
        imp_bg(d, (63, 98, 18, 255), (101, 163, 13, 255))
        d.polygon([(5, 15), (7, 5), (9, 15)], fill=(236, 252, 203, 255))
        d.polygon([(11, 15), (13, 6), (15, 15)], fill=(236, 252, 203, 255))

    def i_executioner(im, d):
        imp_bg(d, (136, 19, 55, 255), (225, 29, 72, 255))
        d.line([(5, 15), (14, 5)], fill=(226, 232, 240, 255), width=2)
        d.polygon([(10, 4), (16, 6), (14, 11)], fill=(248, 250, 252, 255))

    def i_aegis(im, d):
        imp_bg(d, (30, 58, 138, 255), (37, 99, 235, 255))
        d.polygon([(5, 5), (14, 5), (14, 11), (10, 15), (5, 11)], fill=(191, 219, 254, 255))
        d.rectangle([8, 7, 11, 12], fill=(254, 240, 138, 255))

    def i_frenzy(im, d):
        imp_bg(d, (154, 52, 18, 255), (234, 88, 12, 255))
        d.polygon([(10, 4), (5, 14), (15, 14)], fill=(254, 215, 170, 255))
        d.polygon([(10, 7), (7, 14), (13, 14)], fill=(254, 249, 195, 255))

    def i_arcane_echo(im, d):
        imp_bg(d, (112, 26, 117, 255), (192, 38, 211, 255))
        d.ellipse([5, 5, 14, 14], outline=(250, 232, 255, 255), width=2)
        d.ellipse([8, 8, 11, 11], fill=(255, 255, 255, 255))

    def i_midas_touch(im, d):
        imp_bg(d, (133, 77, 14, 255), (202, 138, 4, 255))
        d.ellipse([5, 5, 14, 14], fill=(254, 240, 138, 255))
        d.rectangle([8, 7, 11, 12], fill=(217, 119, 6, 255))

    imprints = {
        "chain": i_chain,
        "overlord": i_overlord,
        "shadow_clone": i_shadow_clone,
        "volley": i_volley,
        "vampiric": i_vampiric,
        "frostbite": i_frostbite,
        "thorns": i_thorns,
        "executioner": i_executioner,
        "aegis": i_aegis,
        "frenzy": i_frenzy,
        "arcane_echo": i_arcane_echo,
        "midas_touch": i_midas_touch,
    }
    for name, fn in imprints.items():
        im, d = new_grid(20)
        fn(im, d)
        save_2x(add_outline(im), IMPRINTS_DIR / f"{name}.png")


def build_title_bg() -> None:
    w, h = 240, 135
    im = Image.new("RGBA", (w, h), (38, 30, 48, 255))
    d = ImageDraw.Draw(im)

    # Twilight purple gradient bands
    for y in range(92):
        ratio = y / 92.0
        r = int(34 + 34 * ratio)
        g = int(26 + 24 * ratio)
        b = int(46 + 26 * ratio)
        d.line([(0, y), (w, y)], fill=(r, g, b, 255))

    # Crescent moon & faint stars
    d.ellipse([128, 12, 142, 26], fill=(164, 148, 184, 255))
    d.ellipse([132, 10, 146, 24], fill=(40, 31, 52, 255))
    for sx, sy in ((42, 18), (74, 28), (112, 16), (174, 22), (206, 32)):
        d.point((sx, sy), fill=(216, 204, 232, 255))

    # Distant ruined keep & hills silhouette
    d.polygon([(0, 92), (38, 58), (82, 74), (132, 62), (186, 76), (240, 56), (240, 96), (0, 96)], fill=(48, 39, 58, 255))
    d.rectangle([58, 44, 72, 72], fill=(42, 34, 52, 255))
    d.rectangle([60, 41, 64, 44], fill=(42, 34, 52, 255))
    d.rectangle([66, 41, 70, 44], fill=(42, 34, 52, 255))

    # Earthy twilight glade floor & stone path
    d.rectangle([0, 92, w, h], fill=(44, 34, 38, 255))
    d.ellipse([48, 94, 192, 134], fill=(64, 48, 44, 255))
    for px, py in ((98, 114), (122, 120), (144, 112), (82, 124), (160, 124)):
        d.rectangle([px, py, px + 14, py + 6], fill=(82, 68, 72, 255))

    # Cozy glowing campfire bottom-left-center (warm light pool)
    d.ellipse([36, 92, 82, 126], fill=(92, 52, 36, 255))
    for lx, ly in ((46, 114), (54, 116), (62, 116), (70, 113)):
        d.ellipse([lx, ly, lx + 6, ly + 4], fill=(96, 84, 92, 255), outline=OUTLINE)
    d.polygon([(54, 113), (59, 98), (64, 113)], fill=(249, 115, 22, 255))
    d.polygon([(56, 113), (59, 102), (62, 113)], fill=(253, 224, 71, 255))

    # Framing gnarled ancient trees left & right
    d.polygon([(0, 0), (26, 0), (18, 120), (0, 126)], fill=(30, 22, 28, 255))
    d.polygon([(w, 0), (206, 0), (188, 118), (w, 128)], fill=(28, 20, 26, 255))
    for cx, cy, rad in ((14, 14, 24), (48, 8, 20), (222, 12, 26), (192, 8, 22)):
        d.ellipse([cx - rad, cy - rad // 2, cx + rad, cy + rad // 2], fill=(44, 62, 42, 255), outline=OUTLINE)

    save_2x(im, UI_DIR / "title_bg.png")


def main() -> None:
    build_skull_topper()
    build_skeleton_shop_bg()
    build_hud_and_nav_icons()
    build_item_icons()
    build_core_icons()
    build_imprint_icons()
    build_title_bg()
    print(f"Generated Slotbound pixel UI assets in {UI_DIR}")


if __name__ == "__main__":
    main()
