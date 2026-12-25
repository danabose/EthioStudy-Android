#!/usr/bin/env python3
"""
Generate all Android launcher icons, round icons, adaptive icon foregrounds,
Android 12+ splash icon, and Web UI header icon from a single source image.

Usage:
    python3 scripts/generate_icons.py [path/to/icon.png]
Defaults to assets/icon.png if no argument is passed.
"""
import collections
import os
import sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RES_DIR = ROOT / "app" / "src" / "main" / "res"
WWW_ICON = ROOT / "app" / "src" / "main" / "assets" / "www" / "icon.png"
BG_HEX = "#f7f0df"
BG_RGB = (247, 240, 223)

LEGACY_SIZES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}

ADAPTIVE_FG_SIZES = {
    "mipmap-mdpi": 108,
    "mipmap-hdpi": 162,
    "mipmap-xhdpi": 216,
    "mipmap-xxhdpi": 324,
    "mipmap-xxxhdpi": 432,
}


def remove_outer_bg_to_transparent(img: Image.Image, tolerance: int = 28) -> Image.Image:
    """Flood-fill from the borders to make flat outer background transparent without affecting interior cream."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # If the source already has substantial transparency along corners, keep it as-is.
    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    if sum(1 for c in corners if c[3] < 200) >= 2:
        return rgba

    # Sample average outer corner RGB
    sr = sum(c[0] for c in corners) // 4
    sg = sum(c[1] for c in corners) // 4
    sb = sum(c[2] for c in corners) // 4

    def close(c):
        return (
            abs(c[0] - sr) <= tolerance
            and abs(c[1] - sg) <= tolerance
            and abs(c[2] - sb) <= tolerance
        )

    visited = bytearray(w * h)
    q = collections.deque()

    for x in range(w):
        for y in (0, h - 1):
            if close(px[x, y]):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if close(px[x, y]):
                idx = y * w + x
                if not visited[idx]:
                    visited[idx] = 1
                    q.append((x, y))

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx] and close(px[nx, ny]):
                    visited[idx] = 1
                    q.append((nx, ny))

    return rgba


def trim_and_pad(fg: Image.Image, target_size: int, content_ratio: float) -> Image.Image:
    bbox = fg.getbbox()
    cropped = fg.crop(bbox) if bbox else fg
    cw, ch = cropped.size
    max_dim = max(1, int(round(target_size * content_ratio)))
    scale = max_dim / max(cw, ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    canvas.paste(resized, ((target_size - nw) // 2, (target_size - nh) // 2), resized)
    return canvas


def make_square_icon(fg: Image.Image, size: int) -> Image.Image:
    bg = Image.new("RGBA", (size, size), (*BG_RGB, 255))
    inner = trim_and_pad(fg, size, 0.80)
    bg.alpha_composite(inner)
    # Subtle rounded border for legacy launchers
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    radius = max(4, int(size * 0.22))
    draw.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(bg, (0, 0), mask)
    return out


def make_round_icon(fg: Image.Image, size: int) -> Image.Image:
    bg = Image.new("RGBA", (size, size), (*BG_RGB, 255))
    inner = trim_and_pad(fg, size, 0.72)
    bg.alpha_composite(inner)
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse([0, 0, size - 1, size - 1], fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(bg, (0, 0), mask)
    return out


def main():
    src_path = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "assets" / "icon.png"
    if not src_path.exists():
        print(f"ERROR: Source icon not found at {src_path}", file=sys.stderr)
        sys.exit(1)

    img = Image.open(src_path).convert("RGBA")
    # Save normalized master PNG at assets/icon.png if a different path was supplied
    master_path = ROOT / "assets" / "icon.png"
    master_path.parent.mkdir(parents=True, exist_ok=True)
    if src_path.resolve() != master_path.resolve():
        img.resize((512, 512), Image.Resampling.LANCZOS).save(master_path, "PNG")

    fg_clean = remove_outer_bg_to_transparent(img, tolerance=30)

    # Legacy square & round launcher icons
    for folder, size in LEGACY_SIZES.items():
        out_dir = RES_DIR / folder
        out_dir.mkdir(parents=True, exist_ok=True)
        make_square_icon(fg_clean, size).save(out_dir / "ic_launcher.png", "PNG")
        make_round_icon(fg_clean, size).save(out_dir / "ic_launcher_round.png", "PNG")

    # Adaptive icon foregrounds (108dp canvas; keep emblem inside ~60% safe zone so circular/squircle masks never clip)
    for folder, size in ADAPTIVE_FG_SIZES.items():
        out_dir = RES_DIR / folder
        out_dir.mkdir(parents=True, exist_ok=True)
        trim_and_pad(fg_clean, size, 0.56).save(out_dir / "ic_launcher_foreground.png", "PNG")

    # Android 12+ SplashScreen icon (288dp centered inside transparent safe circle)
    drawable_dir = RES_DIR / "drawable-nodpi"
    drawable_dir.mkdir(parents=True, exist_ok=True)
    trim_and_pad(fg_clean, 512, 0.60).save(drawable_dir / "splash_icon.png", "PNG")

    # Compact UI header / about icon inside assets/www/
    WWW_ICON.parent.mkdir(parents=True, exist_ok=True)
    trim_and_pad(fg_clean, 192, 0.88).save(WWW_ICON, "PNG")

    # Play-store style 512x512 icon copy in assets/
    make_square_icon(fg_clean, 512).save(ROOT / "assets" / "ic_launcher_512.png", "PNG")

    print("Successfully generated all Android launcher, adaptive, splash, and Web UI icons!")


if __name__ == "__main__":
    main()
