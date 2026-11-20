#!/usr/bin/env python3
"""
Copies the Driftspire backdrop & sprite sheets into assets/sprites/ and slices
alpha-keyed transparent PNG tiles, bridges, and structures into assets/sprites/extracted/.
"""

from collections import deque
from pathlib import Path
import shutil
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SPRITES_DIR = ROOT / "assets" / "sprites"
OUT_DIR = SPRITES_DIR / "extracted"

UPLOADED_DIR = Path(
    "/Users/hueandlogic/.gemini/antigravity/brain/3591cb29-0206-46fd-b1db-4b406a52667f/.user_uploaded"
)

SOURCES = {
    "squall_backdrop.jpg": UPLOADED_DIR / "media_1795192857148_460c1cdd.jpg",
    "basalt_hex_sheet.jpg": UPLOADED_DIR / "media_1795192873597_bd43bb07.jpg",
    "bridge_structure_sheet.jpg": UPLOADED_DIR / "media_1795192884446_4cabf501.jpg",
}


def flood_remove_dark_bg(img: Image.Image, threshold: int = 34, soft_band: int = 18) -> Image.Image:
    """
    Flood-fills from the outer border of a cropped sprite to remove the uniform dark
    background (#0c1220 / #0a0e14) while preserving dark interior cracks & shadows.
    """
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    visited = [[False] * w for _ in range(h)]
    q = deque()

    def brightness(r, g, b):
        return (r * 299 + g * 587 + b * 114) // 1000

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if brightness(r, g, b) <= threshold + soft_band:
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x]:
                r, g, b, _ = px[x, y]
                if brightness(r, g, b) <= threshold + soft_band:
                    visited[y][x] = True
                    q.append((x, y))

    while q:
        x, y = q.popleft()
        r, g, b, a = px[x, y]
        lum = brightness(r, g, b)
        if lum <= threshold:
            px[x, y] = (r, g, b, 0)
        else:
            # Soft feathering on edge pixels
            alpha = int(255 * (lum - threshold) / max(1, soft_band))
            px[x, y] = (r, g, b, max(0, min(255, alpha)))

        if lum <= threshold + soft_band // 2:
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                    nr, ng, nb, _ = px[nx, ny]
                    if brightness(nr, ng, nb) <= threshold + soft_band:
                        visited[ny][nx] = True
                        q.append((nx, ny))

    # Trim transparent margins
    bbox = rgba.getbbox()
    if bbox:
        rgba = rgba.crop(bbox)
    return rgba


def main():
    SPRITES_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    for dest_name, src_path in SOURCES.items():
        if src_path.exists():
            shutil.copy2(src_path, SPRITES_DIR / dest_name)
            print(f"Copied {dest_name} -> assets/sprites/{dest_name}")

    # 1. Slice Basalt Hex Island Tiles (1024x687, 3 rows x 4 cols, label margins on top/left)
    hex_sheet = Image.open(SPRITES_DIR / "basalt_hex_sheet.jpg")
    # Grid boxes tuned to the 4 columns (x: 68..280, 304..516, 540..752, 776..988)
    # and 3 rows (y: 44..234, 240..432, 438..640)
    hex_slices = {
        "tile_basalt_clean.png": (68, 44, 280, 234),     # Row 1, Var 1: clean basalt
        "tile_basalt_cracked.png": (304, 44, 516, 234),  # Row 1, Var 2: cracked basalt
        "tile_basalt_haven.png": (776, 44, 988, 234),    # Row 1, Var 4: smooth haven basalt
        "tile_basalt_crater.png": (540, 240, 752, 432),  # Row 2, Var 3: vent crater pad
        "tile_basalt_eroded.png": (64, 438, 280, 642),   # Row 3, Var 1: eroded/fractured rim
    }
    for fname, box in hex_slices.items():
        crop = hex_sheet.crop(box)
        clean = flood_remove_dark_bg(crop, threshold=34, soft_band=16)
        clean.save(OUT_DIR / fname)
        print(f"Extracted {fname} ({clean.size[0]}x{clean.size[1]})")

    # 2. Slice Bridges & Structures (1024x687)
    bs_sheet = Image.open(SPRITES_DIR / "bridge_structure_sheet.jpg")
    bs_slices = {
        # Cyan-seamed isometric bridge tiles (middle-right isometric blocks + top slabs)
        "bridge_solid.png": (556, 268, 666, 368),        # Solid cyan-seamed isometric block
        "bridge_stabilizing.png": (668, 268, 766, 368),  # Lightly worn cyan-seamed block
        "bridge_cracked.png": (764, 268, 868, 368),      # Heavily cracked cyan-seamed block
        # 4 Structures along the bottom row
        "struct_tower.png": (36, 392, 234, 650),         # Tower (bottom-left)
        "struct_outpost.png": (244, 376, 442, 654),      # Spire / Outpost Relay (2nd)
        "struct_workshop.png": (446, 374, 662, 654),     # Tiered Citadel / Workshop (3rd)
        "struct_generator.png": (682, 360, 944, 662),    # Cyan Aether Generator / Altar (4th)
    }
    for fname, box in bs_slices.items():
        crop = bs_sheet.crop(box)
        clean = flood_remove_dark_bg(crop, threshold=28, soft_band=14)
        clean.save(OUT_DIR / fname)
        print(f"Extracted {fname} ({clean.size[0]}x{clean.size[1]})")


if __name__ == "__main__":
    main()
