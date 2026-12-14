"""Generate Focus Pet's pixel-art sprites and icons.

Original art: a round little kitten, drawn on a 32x32 grid from simple shapes
and scaled with nearest-neighbour so the pixels stay crisp. Run from the repo root:

    python tools/make_sprites.py

Writes assets/pet/<mood>-<size>.png for every mood and size.
"""

from pathlib import Path

from PIL import Image

N = 32
SIZES = [16, 32, 48, 128]
OUT = Path(__file__).resolve().parent.parent / "assets" / "pet"


# ---------- Shape helpers (continuous coordinates; pixel centres at x + 0.5) ----------

def in_ellipse(x, y, cx, cy, rx, ry):
    return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1


def in_triangle(x, y, a, b, c):
    def side(p, q, r):
        return (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1])
    d1, d2, d3 = side((x, y), a, b), side((x, y), b, c), side((x, y), c, a)
    has_neg = d1 < 0 or d2 < 0 or d3 < 0
    has_pos = d1 > 0 or d2 > 0 or d3 > 0
    return not (has_neg and has_pos)


def mirror(points):
    return [(N - px, py) for px, py in points]


def shrink(tri, k):
    cx = sum(p[0] for p in tri) / 3
    cy = sum(p[1] for p in tri) / 3
    return [(cx + (px - cx) * k, cy + (py - cy) * k) for px, py in tri]


# ---------- Ears per mood: up when happy, drooping as the mood drops ----------

EARS = {
    "up": [(6.0, 3.0), (5.0, 14.0), (14.5, 9.5)],
    "half": [(3.5, 6.5), (5.0, 15.0), (13.5, 10.0)],
}

BODY = dict(cx=16.0, cy=19.5, rx=12.6, ry=10.6)
MUZZLE = dict(cx=16.0, cy=22.4, rx=4.2, ry=2.6)


def kitten(ears):
    """Base layer: '.' clear, 'o' outline, 'g' fur, 'd' fur shade, 'l' shine, 'c' muzzle, 'i' inner ear."""
    left = EARS[ears]
    right = mirror(left)
    grid = [["." for _ in range(N)] for _ in range(N)]

    def shape(x, y):
        px, py = x + 0.5, y + 0.5
        return (in_ellipse(px, py, **BODY)
                or in_triangle(px, py, *left)
                or in_triangle(px, py, *right))

    # Trim one-pixel spurs (sharp ear tips) until every pixel has 2+ neighbours.
    mask = {(x, y) for y in range(N) for x in range(N) if shape(x, y)}
    while True:
        spurs = {(x, y) for x, y in mask
                 if sum((x + dx, y + dy) in mask for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))) < 2}
        if not spurs:
            break
        mask -= spurs

    def solid(x, y):
        return (x, y) in mask

    for y in range(N):
        for x in range(N):
            if not solid(x, y):
                continue
            px, py = x + 0.5, y + 0.5
            edge = any(
                not (0 <= x + dx < N and 0 <= y + dy < N and solid(x + dx, y + dy))
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
            )
            if edge:
                grid[y][x] = "o"
            elif in_triangle(px, py, *shrink(left, 0.5)) or in_triangle(px, py, *shrink(right, 0.5)):
                grid[y][x] = "i"
            elif in_ellipse(px, py, **MUZZLE):
                grid[y][x] = "c"
            elif py > BODY["cy"] + 6.5 or (py > BODY["cy"] + 4 and abs(px - 16) > 9):
                grid[y][x] = "d"
            else:
                grid[y][x] = "g"

    # Shine on the upper-left of the head.
    for x, y in [(8, 11), (9, 11), (7, 12), (8, 12), (7, 13)]:
        if grid[y][x] == "g":
            grid[y][x] = "l"
    return grid


# ---------- Faces ----------

def put(grid, pixels, ch):
    for x, y in pixels:
        grid[y][x] = ch


def both(pixels):
    """Pixels for the left side plus their mirror on the right."""
    return list(pixels) + [(N - 1 - x, y) for x, y in pixels]


def round_eyes(grid):
    eye = [(x, y) for y in range(15, 21) for x in range(8, 13)
           if in_ellipse(x + 0.5, y + 0.5, 10.5, 18.0, 2.4, 3.0)]
    put(grid, both(eye), "e")
    # Shines sit on the same side of both eyes, as if lit from the top-left.
    for dx in (0, 11):
        put(grid, [(9 + dx, 16), (10 + dx, 16), (9 + dx, 17), (10 + dx, 17)], "w")  # big shine
        put(grid, [(11 + dx, 19)], "w")  # little sparkle


def blush(grid, ch="p"):
    put(grid, both([(5, 21), (6, 21), (7, 21), (6, 22)]), ch)


def face_happy(grid):
    round_eyes(grid)
    blush(grid)
    put(grid, [(15, 21), (16, 21)], "n")  # nose
    put(grid, [(14, 22), (15, 23), (16, 23), (17, 22)], "e")  # little smile


def face_sad(grid):
    round_eyes(grid)
    put(grid, both([(8, 13), (9, 13), (10, 12)]), "e")  # worried brows
    put(grid, both([(8, 20), (8, 21), (7, 22), (8, 22)]), "b")  # tears
    put(grid, [(15, 21), (16, 21)], "n")
    put(grid, [(14, 24), (15, 23), (16, 23), (17, 24)], "e")  # frown


def face_sick(grid):
    put(grid, both([(8, 18), (9, 18), (10, 18), (11, 18), (12, 18), (9, 19), (10, 19), (11, 19)]), "e")  # droopy eyes
    blush(grid, "s")  # queasy green cheeks
    put(grid, [(15, 21), (16, 21)], "n")
    put(grid, [(13, 24), (14, 23), (15, 23), (16, 24), (17, 24), (18, 23)], "e")  # queasy wave
    put(grid, [(24, 12), (23, 13), (24, 13), (23, 14), (24, 14)], "b")  # sweat drop


def face_dead(grid):
    for cx in (10, 21):  # X eyes
        put(grid, [(cx - 1, 16), (cx + 1, 16), (cx, 17), (cx - 1, 18), (cx + 1, 18)], "e")
    put(grid, [(15, 21), (16, 21)], "n")
    put(grid, [(14, 23), (15, 23), (16, 23), (17, 23)], "e")  # flat mouth
    halo = [(x, y) for y in range(1, 7) for x in range(N)
            if in_ellipse(x + 0.5, y + 0.5, 16, 4.0, 6.5, 2.2)
            and not in_ellipse(x + 0.5, y + 0.5, 16, 4.0, 4.3, 0.9)]
    put(grid, halo, "h")


MOODS = {
    "happy": ("up", face_happy, {"g": "#f6a85b", "d": "#e48c3f", "l": "#ffd6a3", "c": "#fff0dc"}),
    "sad": ("half", face_sad, {"g": "#f0ae73", "d": "#d9925a", "l": "#ffd9b3", "c": "#fbefe0"}),
    "sick": ("half", face_sick, {"g": "#d9c07a", "d": "#c0a862", "l": "#efe0b0", "c": "#f4efd8"}),
    "dead": ("half", face_dead, {"g": "#bdb5ad", "d": "#a39a91", "l": "#dcd6d0", "c": "#e8e4df",
                                 "o": "#6b625a", "e": "#6b625a", "i": "#cfc3c3", "n": "#8d8178"}),
}
SHARED = {
    "o": "#3a2e25", "e": "#3a2e25", "w": "#ffffff", "i": "#f7a1a8", "n": "#e8737f",
    "p": "#f59aa3", "s": "#a7c98a", "b": "#5bb3ec", "h": "#ffd84d",
}


def hex_rgba(value):
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


def draw(ears, face, palette):
    grid = kitten(ears)
    face(grid)
    colors = {**SHARED, **palette}
    img = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    for y, row in enumerate(grid):
        for x, ch in enumerate(row):
            if ch != ".":
                img.putpixel((x, y), hex_rgba(colors[ch]))
    return img


def scaled(base, size):
    # Whole-number scales stay pixel-perfect; 16 and 48 are smoothed so the face stays readable.
    method = Image.NEAREST if size % N == 0 else Image.LANCZOS
    return base.resize((size, size), method)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for mood, (ears, face, palette) in MOODS.items():
        base = draw(ears, face, palette)
        for size in SIZES:
            scaled(base, size).save(OUT / f"{mood}-{size}.png")
    print(f"Wrote {len(MOODS) * len(SIZES)} sprites to {OUT}")


if __name__ == "__main__":
    main()
