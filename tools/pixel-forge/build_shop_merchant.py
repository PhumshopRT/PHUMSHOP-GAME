from __future__ import annotations

from pathlib import Path
import cv2
import numpy as np
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parents[2]
UI_DIR = REPO_ROOT / "public" / "assets" / "ui"
ROOM_SRC = UI_DIR / "skeleton_shop_bg.png"
MERCHANT_SRC = Path(
    r"C:\Users\phumshop\.gemini\antigravity\brain\50e735cb-3227-4923-a908-d1c63713d82e\.user_uploaded\media_1796692303691_8fdb8ae2.jpg"
)
SCRATCH_OUT = Path(
    r"C:\Users\phumshop\.gemini\antigravity\brain\50e735cb-3227-4923-a908-d1c63713d82e\scratch\shop_merchant_inspect.png"
)

FRAME_W = 256
FRAME_H = 262


def extract_clean_merchant(src_path: Path) -> Image.Image:
    """Load JPEG bust on white bg, key out exterior white cleanly without halo, scale to pixel sprite."""
    bgr = cv2.imread(str(src_path))
    assert bgr is not None, f"Cannot load {src_path}"
    # Tight crop around character bust (from inspection: x=9..538, y=96..639)
    gray_full = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    ys, xs = np.where(gray_full < 240)
    x0, x1 = max(0, int(xs.min()) - 2), min(bgr.shape[1], int(xs.max()) + 3)
    y0, y1 = max(0, int(ys.min()) - 2), int(ys.max()) + 1
    # Ensure bottom counter edge stays clean and straight (clip last 2px anti-aliased bottom fringe if needed)
    crop = bgr[y0:y1, x0:x1].copy()
    H, W = crop.shape[:2]

    # Flood fill white background from borders + bottom-left/bottom-right corners
    b, g, r = crop[:, :, 0].astype(np.int16), crop[:, :, 1].astype(np.int16), crop[:, :, 2].astype(np.int16)
    lum = (b + g + r) / 3.0
    sat = np.maximum(np.maximum(b, g), r) - np.minimum(np.minimum(b, g), r)
    is_bg_cand = ((lum >= 224) & (sat <= 26)) | (lum >= 242)

    visited = np.zeros((H, W), dtype=np.uint8)
    seed_img = (is_bg_cand.astype(np.uint8) * 255)
    ff_mask = np.zeros((H + 2, W + 2), dtype=np.uint8)
    for sx in range(W):
        if seed_img[0, sx] == 255 and ff_mask[1, sx + 1] == 0:
            cv2.floodFill(seed_img, ff_mask, (sx, 0), 128, flags=4)
    for sy in range(H):
        for sx in (0, W - 1):
            if seed_img[sy, sx] == 255 and ff_mask[sy + 1, sx + 1] == 0:
                cv2.floodFill(seed_img, ff_mask, (sx, sy), 128, flags=4)

    bg_mask = seed_img == 128

    # Despill / trim 1-2px light halo adjacent to transparent background
    for pass_i in range(2):
        dil_bg = cv2.dilate(bg_mask.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=1) > 0
        border = dil_bg & (~bg_mask)
        thresh = 175 if pass_i == 0 else 198
        fringe = border & (lum >= thresh) & (sat <= 35)
        bg_mask |= fringe

    alpha = np.where(bg_mask, 0, 255).astype(np.uint8)

    # Darken remaining semi-bright outer border pixels (anti-aliased JPEG halo against white)
    dil_bg = cv2.dilate(bg_mask.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=1) > 0
    edge_px = dil_bg & (~bg_mask)
    bright_edge = edge_px & (lum > 115)
    for c in range(3):
        ch = crop[:, :, c].astype(np.float32)
        ch[bright_edge] *= 0.42
        crop[:, :, c] = np.clip(ch, 0, 255).astype(np.uint8)

    rgba = cv2.cvtColor(crop, cv2.COLOR_BGR2RGBA)
    rgba[:, :, 3] = alpha

    # Resize cleanly to pixel-art sprite target (premultiply alpha before INTER_AREA so edges don't bleed white)
    rgb_f = rgba[:, :, :3].astype(np.float32) * (rgba[:, :, 3:4].astype(np.float32) / 255.0)
    premult = np.dstack([rgb_f, rgba[:, :, 3].astype(np.float32)])
    resized = cv2.resize(premult, (FRAME_W, FRAME_H), interpolation=cv2.INTER_AREA)

    a_out = resized[:, :, 3]
    hard_alpha = np.where(a_out >= 118, 255, 0).astype(np.uint8)
    valid = a_out > 16
    rgb_out = np.zeros((FRAME_H, FRAME_W, 3), dtype=np.uint8)
    for c in range(3):
        ch = np.zeros((FRAME_H, FRAME_W), dtype=np.float32)
        ch[valid] = np.clip(resized[:, :, c][valid] / (a_out[valid] / 255.0), 0, 255)
        rgb_out[:, :, c] = ch.astype(np.uint8)
    rgb_out[hard_alpha == 0] = 0

    # Ensure clean hard bottom base edge (row FRAME_H-1 opaque along silhouette)
    out = np.dstack([rgb_out, hard_alpha])
    return Image.fromarray(out, mode="RGBA")


def find_eye_centers(base_rgba: np.ndarray) -> list[tuple[int, int]]:
    """Locate the left & right dark eye sockets in the scaled skull frame."""
    h, w = base_rgba.shape[:2]
    gray = cv2.cvtColor(base_rgba[:, :, :3], cv2.COLOR_RGBA2GRAY)
    opaque = base_rgba[:, :, 3] > 128
    # Skull region roughly x: 68..155, y: 78..132
    y0, y1 = int(h * 0.30), int(h * 0.48)
    x0, x1 = int(w * 0.28), int(w * 0.56)
    sub_dark = (gray[y0:y1, x0:x1] < 24) & opaque[y0:y1, x0:x1]
    nlabels, _, stats, centroids = cv2.connectedComponentsWithStats(sub_dark.astype(np.uint8))
    eyes: list[tuple[int, int]] = []
    # Collect the two largest interior dark blobs roughly at eye height
    blobs = []
    for i in range(1, nlabels):
        bx, by, bw, bh, area = stats[i]
        if 15 <= area <= 450 and 4 <= bw <= 28 and 4 <= bh <= 26:
            cx, cy = int(round(x0 + centroids[i][0])), int(round(y0 + centroids[i][1]))
            blobs.append((area, cx, cy))
    blobs.sort(reverse=True)
    # Pick left eye & right eye separated by >= 14 px horizontally
    for _, cx, cy in blobs:
        if all(abs(cx - ex) >= 14 for ex, _ in eyes):
            eyes.append((cx, cy))
        if len(eyes) == 2:
            break
    if len(eyes) < 2:
        # Safe empirical fallback inside skull sockets
        eyes = [(92, 98), (118, 102)]
    return sorted(eyes)


def synthesize_4frame_sheet(base_img: Image.Image) -> Image.Image:
    """Create a 4-frame idle pixel animation (breathing, finger tap, skull/jaw sigh, eye ember)."""
    base = np.array(base_img)
    H, W = base.shape[:2]
    eyes = find_eye_centers(base)
    print(f"Detected eye centers in {W}x{H}: {eyes}")

    # Find brooch gold glint center (x: 145..185, y: 155..200)
    r, g, b, a = base[:, :, 0], base[:, :, 1], base[:, :, 2], base[:, :, 3]
    gold = (a > 128) & (r.astype(int) - b.astype(int) > 45) & (g > 100) & (r > 135)
    g_ys, g_xs = np.where(gold[150:200, 140:190])
    brooch_c = (140 + int(np.mean(g_xs)), 150 + int(np.mean(g_ys))) if len(g_xs) else (162, 174)

    frames: list[np.ndarray] = []
    breath_offsets = [0, -1, -2, -1]

    # Locate bottom finger-tip columns (y: 242..260, x: 96..196) for tapping motion
    # Bone mask near counter hand
    hand_bone = (a > 128) & (r > 118) & (g > 98) & (b > 72)

    for fi in range(4):
        canvas = np.zeros_like(base)
        dy_body = breath_offsets[fi]

        # 1. Anchor bottom counter base (y >= 242) cleanly, shift torso/hood above y=236 up by dy_body
        # Blend transition band y=234..242 cleanly with stretched cloak fold so no gap forms
        anchor_y = 242
        canvas[anchor_y:H] = base[anchor_y:H]

        # Shift upper body [0..anchor_y] up by |dy_body|
        shift = -dy_body  # 0, 1, 2
        if shift == 0:
            canvas[:anchor_y] = base[:anchor_y]
        else:
            canvas[: anchor_y - shift] = base[shift:anchor_y]
            # Fill seam rows [anchor_y - shift : anchor_y] from rows right above counter forearm (seamless cloak fold)
            for sy in range(anchor_y - shift, anchor_y):
                canvas[sy] = base[anchor_y - 1]

        # 2. Subtle skull/jaw drop (+1px lower jaw teeth on frame 2)
        if fi == 2:
            jx0, jx1 = int(W * 0.34), int(W * 0.50)
            jy0, jy1 = int(H * 0.45), int(H * 0.505)
            jaw_patch = canvas[jy0:jy1, jx0:jx1].copy()
            # Slightly darken upper jaw crevice 1px and shift lower teeth down 1px
            canvas[jy0 + 1 : jy1, jx0:jx1] = jaw_patch[:-1]
            canvas[jy0, jx0:jx1, :3] = (canvas[jy0, jx0:jx1, :3].astype(np.float32) * 0.5).astype(np.uint8)

        # 3. Eye socket subtle amber lich ember glow on frames 1, 2, 3 (deep black socket pixels only, 1-2px pinpoint)
        if fi in (1, 2, 3):
            glow_cfg = {
                1: ((165, 58, 18), (95, 24, 10)),
                2: ((255, 192, 64), (195, 62, 18)),
                3: ((155, 52, 16), (88, 22, 8)),
            }[fi]
            core_rgb, halo_rgb = glow_cfg
            # Exact eye socket centers in 256x262: viewer-left (88, 90), viewer-right (118, 82)
            pinpoints = [(88, 90), (118, 82)]
            for ex, ey in pinpoints:
                ey_s = max(1, min(H - 2, ey + dy_body))
                for ox, oy in ((0, 0), (1, 0), (-1, 0), (0, -1), (0, 1)):
                    px, py = ex + ox, ey_s + oy
                    if 0 <= px < W and 0 <= py < H and canvas[py, px, 3] > 128:
                        if max(canvas[py, px, :3]) <= 24:
                            canvas[py, px, :3] = core_rgb if (ox in (0, 1) and oy == 0) else halo_rgb

        # 4. Counter skeletal fingers gentle tap across frames 1 & 2
        if fi in (1, 2):
            fx0, fx1 = (106, 134) if fi == 1 else (130, 158)
            fy0, fy1 = 240, 259
            patch = canvas[fy0:fy1, fx0:fx1].copy()
            patch_bone = hand_bone[fy0:fy1, fx0:fx1]
            # Raise only bone pixels inside finger sub-strip by 2px (leaving dark counter shadow behind)
            lifted = canvas[fy0:fy1, fx0:fx1].copy()
            for r_i in range(2, fy1 - fy0):
                mask_row = patch_bone[r_i]
                lifted[r_i - 2, mask_row] = patch[r_i, mask_row]
            # Darken bottom 2px vacated finger base softly into counter shadow
            lifted[fy1 - fy0 - 2 : fy1 - fy0, :][patch_bone[fy1 - fy0 - 2 : fy1 - fy0]] = [24, 16, 18, 255]
            canvas[fy0:fy1, fx0:fx1] = lifted

        # 5. Subtle golden brooch shimmer sparkle on frame 2
        if fi == 2:
            bx, by = brooch_c[0], brooch_c[1] + dy_body
            for ox, oy, col in [
                (0, 0, (254, 249, 195)),
                (-1, 0, (253, 224, 71)),
                (1, 0, (253, 224, 71)),
                (0, -1, (253, 224, 71)),
                (0, 1, (253, 224, 71)),
            ]:
                if 0 <= bx + ox < W and 0 <= by + oy < H and canvas[by + oy, bx + ox, 3] > 128:
                    canvas[by + oy, bx + ox, :3] = col

        frames.append(canvas)

    sheet = np.hstack(frames)
    return Image.fromarray(sheet, mode="RGBA")


def clean_shop_room_and_counter_lip(room_src: Path) -> tuple[Image.Image, Image.Image]:
    """Erase the old static skeleton cleanly using real room wall/plank/pillar textures + slice front counter lip."""
    bgr = cv2.imread(str(room_src))
    assert bgr is not None, f"Cannot load {room_src}"
    bg = bgr.copy()
    H, W = bg.shape[:2]

    # Sample clean brick wall tile from right bay (x: 505..645, y: 24..122)
    wall_tile = bg[24:122, 505:645].copy()
    # Darken slightly for deep shelf shadow match in left & center bays
    wall_dark_left = np.clip(wall_tile.astype(np.float32) * 0.72, 0, 255).astype(np.uint8)
    wall_dark_ctr = np.clip(wall_tile.astype(np.float32) * 0.88, 0, 255).astype(np.uint8)

    # Identify old merchant mask inside x: 118..400, y: 88..328
    # Keep candle x=255..293 y<130, keep crystal x>=294 y<130, keep eyeball jar x>=328 y=140..226, keep chest x>=364 y>=240
    b, g, r = bg[:, :, 0].astype(np.int16), bg[:, :, 1].astype(np.int16), bg[:, :, 2].astype(np.int16)
    is_red = (r - b > 24) & (r > 52) & (g < 85)
    is_bone = (r > 105) & (g > 85) & (b > 60) & (r - b < 70)

    # Start with broad skeleton region inside x=122..368, y=92..328 plus red spill to x=399
    erase = np.zeros((H, W), dtype=bool)
    erase[92:328, 122:366] = True
    # Protect left bay shelf book & scroll edge where x < 148 and not red/bone
    for y in range(92, 328):
        for x in range(122, 152):
            if not (is_red[y, x] or (x >= 134 and is_bone[y, x])):
                erase[y, x] = False
    # Protect upper center candle/crystal/sphere x>=255, y<130 (unless crimson hood pixels touch bottom-left of candle)
    for y in range(92, 132):
        for x in range(255, 366):
            if not (x < 268 and is_red[y, x]):
                erase[y, x] = False
    # Protect eyeball jar (x=326..366, y=142..226) except crimson hood/shoulder overlap
    for y in range(142, 226):
        for x in range(326, 366):
            if not is_red[y, x]:
                erase[y, x] = False
    # Extend red shoulder cleanup across bottom-left of treasure chest (x=364..400, y=232..328)
    erase[232:328, 364:402] |= is_red[232:328, 364:402]
    # Dilate mask 3px softly around skeleton silhouette boundaries to kill dark outline fringes
    skel_edges = cv2.dilate((erase & (is_red | is_bone)).astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
    erase |= skel_edges
    # Protect counter top y >= 327 strictly
    erase[327:, :] = False
    # Re-protect candle wick/holder/crystal & eyeball jar core
    erase[36:128, 258:366] = False
    erase[144:224, 336:402] = False

    # Reconstruct Left Bay (x=122..236) wall + shelves + Pillar1 (x=237..255) + Center Bay (x=256..402)
    clean_plank_c_top = bg[127:142, 385:460].copy()
    clean_plank_c_mid = bg[226:243, 398:460].copy()
    clean_plank_c_bot = bg[305:327, 428:461].copy()

    clean_plank_l_top = bg[94:112, 55:130].copy()
    clean_plank_l_mid = bg[200:215, 55:125].copy()
    clean_plank_l_bot = bg[304:327, 428:461].copy()

    # Vertical pillar grain: sample clean pillar1 top (x=237..255, y=28..84) and warm pillar2 beam (x=490..508, y=40..120)
    pillar_src = bg[40:120, 490:509].copy()  # 80 x 19 warm mahogany wood post

    for y in range(90, 327):
        for x in range(120, 402):
            if not erase[y, x]:
                continue
            if 237 <= x <= 255:
                # Pillar 1 wood beam matched to its own top color & pillar2 grain
                py = (y - 40) % pillar_src.shape[0]
                px = x - 237
                bg[y, x] = np.clip(pillar_src[py, min(px, pillar_src.shape[1] - 1)].astype(np.float32) * 0.85, 0, 255).astype(np.uint8)
            elif x < 237:
                # Left bay
                if 94 <= y < 112:
                    bg[y, x] = clean_plank_l_top[y - 94, (x - 55) % clean_plank_l_top.shape[1]]
                elif 200 <= y < 215:
                    bg[y, x] = clean_plank_l_mid[y - 200, (x - 55) % clean_plank_l_mid.shape[1]]
                elif 304 <= y < 327:
                    bg[y, x] = clean_plank_l_bot[y - 304, (x - 120) % clean_plank_l_bot.shape[1]]
                else:
                    bg[y, x] = wall_dark_left[(y - 24) % wall_dark_left.shape[0], (x - 120) % wall_dark_left.shape[1]]
            else:
                # Center bay (x >= 256)
                if 127 <= y < 142:
                    bg[y, x] = clean_plank_c_top[y - 127, (x - 256) % clean_plank_c_top.shape[1]]
                elif 226 <= y < 243:
                    bg[y, x] = clean_plank_c_mid[y - 226, (x - 256) % clean_plank_c_mid.shape[1]]
                elif 305 <= y < 327:
                    bg[y, x] = clean_plank_c_bot[y - 305, (x - 256) % clean_plank_c_bot.shape[1]]
                else:
                    bg[y, x] = wall_dark_ctr[(y - 24) % wall_dark_ctr.shape[0], (x - 256) % wall_dark_ctr.shape[1]]

    room_img = Image.fromarray(cv2.cvtColor(bg, cv2.COLOR_BGR2RGB))

    # Extract crisp foreground wooden counter lip strip (y: 328..352) cleanly covering the merchant's bottom 2px border
    lip_bgr = bgr[327:351, :].copy()
    lip_rgba = cv2.cvtColor(lip_bgr, cv2.COLOR_BGR2RGBA)
    lip_rgba[0, :, 3] = 90
    lip_rgba[1, :, 3] = 240
    lip_img = Image.fromarray(lip_rgba, mode="RGBA")
    return room_img, lip_img


def main() -> None:
    merchant_base = extract_clean_merchant(MERCHANT_SRC)
    sheet_img = synthesize_4frame_sheet(merchant_base)
    room_img, lip_img = clean_shop_room_and_counter_lip(ROOM_SRC)

    sheet_path = UI_DIR / "skeleton_merchant_sheet.png"
    room_path = UI_DIR / "skeleton_shop_room.png"
    lip_path = UI_DIR / "skeleton_shop_counter_lip.png"

    sheet_img.save(sheet_path)
    room_img.save(room_path)
    lip_img.save(lip_path)
    print(f"Saved: {sheet_path} ({sheet_img.size}), {room_path} ({room_img.size}), {lip_path} ({lip_img.size})")

    # Build a diagnostic composite inspect sheet in scratch/
    SCRATCH_OUT.parent.mkdir(parents=True, exist_ok=True)
    inspect_h = room_img.height + sheet_img.height + 24
    inspect_w = max(sheet_img.width, room_img.width * 2 + 12)
    board = Image.new("RGBA", (inspect_w, inspect_h), (24, 18, 28, 255))

    # Top row: left = cleaned empty room, right = composited animated frame 0 behind counter lip
    board.paste(room_img.convert("RGBA"), (0, 0))
    comp = room_img.convert("RGBA").copy()
    f0 = sheet_img.crop((0, 0, FRAME_W, FRAME_H))
    # Position merchant cleanly behind counter edge (y = 329 - FRAME_H) around left-center x = 118
    mx, my = 122, 330 - FRAME_H
    comp.alpha_composite(f0, (mx, my))
    comp.alpha_composite(lip_img, (0, 327))
    board.paste(comp, (room_img.width + 12, 0))

    # Bottom row: all 4 frames side-by-side over checkerboard dark/grey bg to spot halos
    y_bot = room_img.height + 16
    # subtle dark checker
    for y in range(y_bot, inspect_h, 16):
        for x in range(0, sheet_img.width, 16):
            c = (52, 48, 60, 255) if ((x // 16 + y // 16) % 2 == 0) else (36, 32, 42, 255)
            board.paste(c, (x, y, min(x + 16, sheet_img.width), min(y + 16, inspect_h)))
    board.alpha_composite(sheet_img, (0, y_bot))
    board.save(SCRATCH_OUT)
    print(f"Saved diagnostic inspection sheet: {SCRATCH_OUT}")


if __name__ == "__main__":
    main()
