from pathlib import Path
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
DECK_DIR = REPO_ROOT / "packages" / "web" / "src" / "ui" / "deck"
OUT_DIR = REPO_ROOT / "packages" / "web" / "public" / "assets" / "cards"

GRID_X0 = 46.0
GRID_Y0 = 70.0
CELL_W = 271.333
CELL_H = 379.0

# (sheet_filename, row, col, art_id, mode)
CARDS = [
    # Sheet 1-7a180f14aa.jpg
    ("1-7a180f14aa.jpg", 0, 0, "codebreakers", "normal"),
    ("1-7a180f14aa.jpg", 0, 2, "scouting-party", "normal"),
    ("1-7a180f14aa.jpg", 1, 1, "craft-crossbow-mouse", "normal"),
    ("1-7a180f14aa.jpg", 1, 2, "craft-crossbow-bird", "normal"),
    ("1-7a180f14aa.jpg", 2, 0, "craft-sword-mouse", "normal"),
    ("1-7a180f14aa.jpg", 2, 1, "craft-sword-fox", "normal"),
    ("1-7a180f14aa.jpg", 2, 2, "craft-sword-bird", "normal"),
    # Sheet 3-99afb16641.jpg
    ("3-99afb16641.jpg", 0, 0, "craft-coins-mouse", "normal"),
    ("3-99afb16641.jpg", 0, 1, "craft-coins-rabbit", "normal"),
    ("3-99afb16641.jpg", 0, 2, "craft-coins-fox", "normal"),
    ("3-99afb16641.jpg", 1, 0, "craft-boots-mouse", "normal"),
    ("3-99afb16641.jpg", 1, 1, "craft-boots-rabbit", "normal"),
    ("3-99afb16641.jpg", 1, 2, "craft-boots-fox", "normal"),
    ("3-99afb16641.jpg", 2, 0, "craft-boots-bird", "normal"),
    ("3-99afb16641.jpg", 2, 1, "craft-tea-mouse", "normal"),
    ("3-99afb16641.jpg", 2, 2, "craft-tea-rabbit", "normal"),
    # Sheet 5-d47865c91d.jpg
    ("5-d47865c91d.jpg", 0, 0, "craft-tea-fox", "normal"),
    ("5-d47865c91d.jpg", 0, 1, "craft-bag-mouse", "normal"),
    ("5-d47865c91d.jpg", 0, 2, "craft-bag-bird", "normal"),
    ("5-d47865c91d.jpg", 1, 0, "craft-bag-rabbit", "normal"),
    ("5-d47865c91d.jpg", 1, 1, "craft-bag-fox", "normal"),
    ("5-d47865c91d.jpg", 1, 2, "craft-hammer-fox", "normal"),
    ("5-d47865c91d.jpg", 2, 0, "tax-collector", "normal"),
    # Sheet 7-f7c52a0a85.jpg
    ("7-f7c52a0a85.jpg", 0, 0, "brutal-tactics", "normal"),
    ("7-f7c52a0a85.jpg", 0, 2, "stand-and-deliver", "normal"),
    ("7-f7c52a0a85.jpg", 1, 1, "sappers", "normal"),
    ("7-f7c52a0a85.jpg", 2, 0, "cobbler", "normal"),
    ("7-f7c52a0a85.jpg", 2, 2, "command-warren", "normal"),
    # Sheet 9-a6d14ed595.jpg
    ("9-a6d14ed595.jpg", 0, 1, "armorers", "normal"),
    ("9-a6d14ed595.jpg", 1, 0, "better-burrow-bank", "normal"),
    ("9-a6d14ed595.jpg", 1, 2, "favor-mouse", "normal"),
    ("9-a6d14ed595.jpg", 2, 0, "favor-rabbit", "normal"),
    ("9-a6d14ed595.jpg", 2, 1, "favor-fox", "normal"),
    ("9-a6d14ed595.jpg", 2, 2, "ambush-bird", "ambush"),
    # Sheet 11-cd1ae98def.jpg
    ("11-cd1ae98def.jpg", 0, 1, "ambush-rabbit", "ambush"),
    ("11-cd1ae98def.jpg", 0, 2, "ambush-fox", "ambush"),
    ("11-cd1ae98def.jpg", 1, 0, "ambush-mouse", "ambush"),
    ("11-cd1ae98def.jpg", 1, 1, "royal-claim", "normal"),
    ("11-cd1ae98def.jpg", 1, 2, "dominance-rabbit", "dominance"),
    ("11-cd1ae98def.jpg", 2, 0, "dominance-bird", "dominance"),
    ("11-cd1ae98def.jpg", 2, 1, "dominance-mouse", "dominance"),
    ("11-cd1ae98def.jpg", 2, 2, "dominance-fox", "dominance"),
    # Sheet 13-b1f439c6f3.jpg (Vizier, Eyrie Leaders, Vagabond Characters)
    ("13-b1f439c6f3.jpg", 0, 0, "eyrie-vizier", "vizier"),
    ("13-b1f439c6f3.jpg", 0, 2, "eyrie-leader-commander", "leader"),
    ("13-b1f439c6f3.jpg", 1, 0, "eyrie-leader-despot", "leader"),
    ("13-b1f439c6f3.jpg", 1, 1, "eyrie-leader-builder", "leader"),
    ("13-b1f439c6f3.jpg", 1, 2, "eyrie-leader-charismatic", "leader"),
    ("13-b1f439c6f3.jpg", 2, 0, "vagabond-thief", "character"),
    ("13-b1f439c6f3.jpg", 2, 1, "vagabond-tinker", "character"),
    ("13-b1f439c6f3.jpg", 2, 2, "vagabond-ranger", "character"),
    # Quests: 15-cf62f029c9.jpg, 17-48eb330273.jpg, 19-95c3b3207a.jpg
    ("15-cf62f029c9.jpg", 2, 1, "quest-guard", "quest"),
    ("15-cf62f029c9.jpg", 2, 2, "quest-errand", "quest"),
    ("17-48eb330273.jpg", 0, 0, "quest-speech", "quest"),
    ("17-48eb330273.jpg", 0, 1, "quest-bear", "quest"),
    ("17-48eb330273.jpg", 0, 2, "quest-bandits", "quest"),
    ("17-48eb330273.jpg", 2, 0, "quest-escort", "quest"),
    ("17-48eb330273.jpg", 2, 1, "quest-logistic", "quest"),
    ("19-95c3b3207a.jpg", 0, 1, "quest-repair", "quest"),
    ("19-95c3b3207a.jpg", 1, 0, "quest-fundraising", "quest"),
]


def crop_box_and_size(cx0: int, cy0: int, mode: str) -> tuple[tuple[int, int, int, int], tuple[int, int]]:
    if mode == "normal":
        return (cx0 + 5, cy0 + 54, cx0 + 266, cy0 + 262), (320, 255)
    if mode == "ambush":
        return (cx0 + 5, cy0 + 58, cx0 + 266, cy0 + 274), (320, 265)
    if mode == "dominance":
        return (cx0 + 14, cy0 + 115, cx0 + 257, cy0 + 223), (320, 142)
    if mode == "vizier":
        return (cx0 + 6, cy0 + 50, cx0 + 265, cy0 + 370), (280, 345)
    if mode == "leader":
        return (cx0 + 6, cy0 + 46, cx0 + 265, cy0 + 264), (300, 253)
    if mode == "character":
        return (cx0 + 6, cy0 + 58, cx0 + 265, cy0 + 246), (300, 218)
    if mode == "quest":
        return (cx0 + 24, cy0 + 108, cx0 + 252, cy0 + 236), (280, 157)
    raise ValueError(f"Unknown mode: {mode}")


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    loaded_sheets: dict[str, Image.Image] = {}

    for filename, row, col, art_id, mode in CARDS:
        if filename not in loaded_sheets:
            loaded_sheets[filename] = Image.open(DECK_DIR / filename).convert("RGBA")
        sheet = loaded_sheets[filename]
        cx0 = round(GRID_X0 + col * CELL_W)
        cy0 = round(GRID_Y0 + row * CELL_H)
        box, target_size = crop_box_and_size(cx0, cy0, mode)
        cropped = sheet.crop(box).resize(target_size, Image.Resampling.LANCZOS)
        cropped.save(OUT_DIR / f"{art_id}.webp", format="WEBP", quality=88, method=6)

    # Card back from 12-e388ef92de.jpg
    back_sheet = Image.open(DECK_DIR / "12-e388ef92de.jpg").convert("RGBA")
    back_crop = back_sheet.crop((83, 103, 284, 416)).resize((240, 374), Image.Resampling.LANCZOS)
    back_crop.save(OUT_DIR / "card-back.webp", format="WEBP", quality=88, method=6)

    print(f"Generated {len(CARDS) + 1} WebP files in {OUT_DIR}")


if __name__ == "__main__":
    main()
