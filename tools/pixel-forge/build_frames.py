"""Generate crisp 9-slice pixel-art UI frames matching SlotBound v1.0.4."""

from pathlib import Path
from PIL import Image, ImageDraw

OUT_DIR = Path(__file__).resolve().parents[2] / "public" / "assets" / "ui" / "frames"


def make_parchment_frame() -> Image.Image:
    w, h = 64, 64
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = img.load()

    dark = (34, 26, 43, 255)
    cream = (229, 212, 166, 255)
    hi = (245, 234, 198, 255)
    mid = (205, 184, 138, 255)
    shade = (162, 141, 102, 255)

    for y in range(2, h - 2):
        for x in range(2, w - 2):
            # Stepped corners
            if (x + y < 6) or (w - 1 - x + y < 5) or (x + h - 1 - y < 5) or (w - 1 - x + h - 1 - y < 6):
                continue
            # Side pixel-tear notches cleanly inside the center edge segments so 9-slice repeats subtly
            if (y == 2 and x in (26, 27, 42)) or (y == h - 3 and x in (30, 31)):
                continue
            if x == 2 or y == 2 or x == w - 3 or y == h - 3:
                px[x, y] = dark
            else:
                px[x, y] = cream

    # Dark stepped diagonal corner outlines & highlight/shadow bevels
    for y in range(2, h - 2):
        for x in range(2, w - 2):
            if px[x, y][3] == 0:
                continue
            has_empty = any(
                px[nx, ny][3] == 0
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))
                if 0 <= nx < w and 0 <= ny < h
            )
            if has_empty:
                px[x, y] = dark

    # Inner bevel shading
    for y in range(3, h - 3):
        for x in range(3, w - 3):
            if px[x, y] == cream:
                if px[x - 1, y] == dark or px[x, y - 1] == dark:
                    px[x, y] = hi
                elif px[x + 1, y] == dark or px[x, y + 1] == dark:
                    px[x, y] = shade
                elif y == h - 5 or x == w - 5:
                    px[x, y] = mid

    # Top-left dog-ear paper fold accent (stays strictly inside top-left 16x16 slice corner)
    for k in range(4, 12):
        for j in range(4, 12):
            if j + k <= 14 and px[j, k][3] > 0:
                if j + k == 14:
                    px[j, k] = shade
                elif j >= 4 and k >= 4 and j + k >= 12:
                    px[j, k] = mid

    return img


def make_slate_panel(
    fill=(50, 39, 66, 255),
    hi=(109, 90, 134, 255),
    shadow=(28, 21, 39, 255),
    outline=(18, 13, 25, 255),
    rivet=(156, 132, 184, 255),
) -> Image.Image:
    w, h = 64, 64
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = img.load()

    for y in range(1, h - 1):
        for x in range(1, w - 1):
            # Stepped pixel-cut corners
            if (x + y < 5) or (w - 1 - x + y < 5) or (x + h - 1 - y < 5) or (w - 1 - x + h - 1 - y < 5):
                continue
            px[x, y] = fill

    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if px[x, y][3] == 0:
                continue
            adj = any(
                px[nx, ny][3] == 0
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))
                if 0 <= nx < w and 0 <= ny < h
            )
            if adj or x in (1, w - 2) or y in (1, h - 2):
                px[x, y] = outline

    # Inner bevel (2px top/left highlight, 2px bottom/right shadow)
    for y in range(2, h - 2):
        for x in range(2, w - 2):
            if px[x, y] != fill:
                continue
            if px[x - 1, y] == outline or px[x, y - 1] == outline or x == 3 or y == 3:
                px[x, y] = hi
            elif px[x + 1, y] == outline or px[x, y + 1] == outline or x == w - 4 or y == h - 4:
                px[x, y] = shadow

    # Corner iron rivets cleanly inside the 14px corners
    for rx, ry in ((6, 6), (w - 7, 6), (6, h - 7), (w - 7, h - 7)):
        px[rx, ry] = rivet
        px[rx + 1, ry] = shadow
        px[rx, ry + 1] = shadow
        px[rx + 1, ry + 1] = outline

    return img


def make_scroll_card_frame() -> Image.Image:
    w, h = 80, 96
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    dark = (36, 26, 41, 255)
    paper = (238, 223, 185, 255)
    paper_hi = (250, 241, 214, 255)
    paper_mid = (212, 192, 149, 255)
    paper_edge = (163, 141, 102, 255)
    wood_hi = (176, 134, 88, 255)
    wood_mid = (132, 95, 58, 255)
    wood_dark = (84, 57, 36, 255)

    # Vertical paper sheet between rollers (x=7..72, y=8..87)
    d.rectangle([7, 8, 72, 87], fill=paper, outline=dark, width=2)
    d.line([9, 10, 9, 85], fill=paper_hi)
    d.line([70, 10, 70, 85], fill=paper_edge)

    # Tiny authentic side paper-tear notches in middle edges (y=44..47)
    for ny in (42, 43):
        d.point([(7, ny), (8, ny)], fill=(0, 0, 0, 0))
        d.point([(9, ny)], fill=dark)
    d.point([(9, 41), (9, 44)], fill=dark)

    def draw_roller(top_y: int):
        # Protruding left/right wooden dowel end caps (x=1..6 and x=73..78)
        d.rectangle([1, top_y + 3, 7, top_y + 12], fill=wood_mid, outline=dark, width=2)
        d.line([3, top_y + 5, 5, top_y + 5], fill=wood_hi)
        d.line([3, top_y + 10, 5, top_y + 10], fill=wood_dark)

        d.rectangle([72, top_y + 3, 78, top_y + 12], fill=wood_mid, outline=dark, width=2)
        d.line([74, top_y + 5, 76, top_y + 5], fill=wood_hi)
        d.line([74, top_y + 10, 76, top_y + 10], fill=wood_dark)

        # Horizontal curled parchment cylinder (x=6..73, height=16px)
        d.rectangle([6, top_y, 73, top_y + 15], fill=paper, outline=dark, width=2)
        d.line([8, top_y + 2, 71, top_y + 2], fill=paper_hi)
        d.line([8, top_y + 3, 71, top_y + 3], fill=paper_hi)
        d.line([8, top_y + 11, 71, top_y + 11], fill=paper_mid)
        d.line([8, top_y + 12, 71, top_y + 12], fill=paper_edge)
        d.line([8, top_y + 13, 71, top_y + 13], fill=paper_edge)

    draw_roller(1)
    draw_roller(h - 17)
    # Shadow line directly under top roller
    d.line([9, 17, 70, 17], fill=paper_edge)
    d.line([9, h - 18, 70, h - 18], fill=paper_edge)

    return img


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    make_parchment_frame().save(OUT_DIR / "frame_parchment.png")
    make_slate_panel().save(OUT_DIR / "frame_slate_panel.png")
    make_slate_panel(
        fill=(56, 39, 59, 255),
        hi=(116, 82, 118, 255),
        shadow=(30, 19, 34, 255),
        outline=(18, 11, 22, 255),
        rivet=(184, 152, 166, 255),
    ).save(OUT_DIR / "frame_cabinet.png")
    make_scroll_card_frame().save(OUT_DIR / "frame_scroll_card.png")
    print(f"Generated 4 9-slice pixel frames in {OUT_DIR}")


if __name__ == "__main__":
    main()
