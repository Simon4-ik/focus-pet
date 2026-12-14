"""Generate Focus Pet's pixel-art sprites and icons.

Original art, drawn here on a 16x16 grid and scaled up with nearest-neighbour
so the pixels stay crisp. Run from the repo root:

    python tools/make_sprites.py

Writes assets/pet/<mood>-<size>.png for every mood and size.
"""

from pathlib import Path

from PIL import Image

SIZES = [16, 32, 48, 128]
OUT = Path(__file__).resolve().parent.parent / "assets" / "pet"

def body():
    """Body rows, built mirrored around the centre. o = outline, g = body, l = shine, . = clear."""
    rows = ["." * 16 for _ in range(16)]
    # (row, first outline col): body is mirrored around the centre (cols 0..15).
    edges = {1: 5, 2: 3, 3: 2, 12: 2, 13: 3, 14: 5}
    for r in range(4, 12):
        edges[r] = 1
    for r, left in edges.items():
        right = 15 - left
        row = ["."] * 16
        if r in (1, 14):
            for c in range(left, right + 1):
                row[c] = "o"
        elif r in (2, 13):
            row[left] = row[left + 1] = row[right] = row[right - 1] = "o"
            for c in range(left + 2, right - 1):
                row[c] = "g"
        else:
            row[left] = row[right] = "o"
            for c in range(left + 1, right):
                row[c] = "g"
        rows[r] = "".join(row)
    # Shine on the upper-left of the body.
    for r, c in [(3, 4), (3, 5), (4, 3), (5, 3)]:
        rows[r] = rows[r][:c] + "l" + rows[r][c + 1:]
    return rows


def eyes(shine=True):
    px = {}
    for top, left in [(6, 4), (6, 10)]:
        for dr in (0, 1):
            for dc in (0, 1):
                px[(top + dr, left + dc)] = "e"
        if shine:
            px[(top, left)] = "w"
    return px


def face_happy():
    px = eyes()
    px.update({(9, 6): "e", (9, 9): "e", (10, 7): "e", (10, 8): "e"})  # smile
    px.update({(9, 3): "p", (9, 4): "p", (9, 11): "p", (9, 12): "p"})  # cheeks
    return px


def face_sad():
    px = eyes()
    px.update({(5, 4): "e", (4, 5): "e", (4, 10): "e", (5, 11): "e"})  # worried brows
    px.update({(9, 7): "e", (9, 8): "e", (10, 6): "e", (10, 9): "e"})  # frown
    px.update({(8, 4): "b", (9, 4): "b"})  # tear
    return px


def face_sick():
    px = {}
    for c in (3, 4, 5, 10, 11, 12):
        px[(7, c)] = "e"  # tired, half-closed eyes
    px.update({(10, 5): "e", (9, 6): "e", (10, 7): "e", (9, 8): "e", (10, 9): "e", (9, 10): "e"})  # wobbly mouth
    px.update({(4, 11): "b", (5, 11): "b", (5, 12): "b"})  # sweat drop
    return px


def face_dead():
    px = {}
    for cr, cc in [(7, 4), (7, 11)]:  # X eyes
        for dr, dc in [(-1, -1), (-1, 1), (0, 0), (1, -1), (1, 1)]:
            px[(cr + dr, cc + dc)] = "e"
    for c in range(6, 10):
        px[(10, c)] = "e"  # flat mouth
    return px


MOODS = {
    "happy": (face_happy, {"g": "#5cc47a", "l": "#a6e8b6", "o": "#3a2e25", "e": "#3a2e25"}),
    "sad": (face_sad, {"g": "#79b4c9", "l": "#b9dfea", "o": "#3a2e25", "e": "#3a2e25"}),
    "sick": (face_sick, {"g": "#b8c46a", "l": "#dde6a6", "o": "#3a2e25", "e": "#3a2e25"}),
    "dead": (face_dead, {"g": "#b0aaa4", "l": "#d6d2ce", "o": "#5a524c", "e": "#5a524c"}),
}
SHARED = {"w": "#ffffff", "p": "#f28b82", "b": "#4aa3df"}


def hex_rgba(value):
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


def draw(face, palette):
    grid = [list(row) for row in body()]
    for (r, c), ch in face().items():
        grid[r][c] = ch
    colors = {**SHARED, **palette}
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    for r, row in enumerate(grid):
        for c, ch in enumerate(row):
            if ch != ".":
                img.putpixel((c, r), hex_rgba(colors[ch]))
    return img


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for mood, (face, palette) in MOODS.items():
        base = draw(face, palette)
        for size in SIZES:
            base.resize((size, size), Image.NEAREST).save(OUT / f"{mood}-{size}.png")
    print(f"Wrote {len(MOODS) * len(SIZES)} sprites to {OUT}")


if __name__ == "__main__":
    main()
