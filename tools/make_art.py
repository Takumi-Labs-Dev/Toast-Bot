"""Draws all of Toast's pixel art. Run: python3 tools/make_art.py (needs Pillow)."""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / 'dashboard' / 'public' / 'assets'
PAL = {
    'o': '#5a3825', 'c': '#c9803f', 'C': '#a9622d', 'b': '#f6d59a', 'l': '#ffeabf',
    'p': '#f29a94', 'y': '#ffd75e', 'Y': '#e8ac35', 'w': '#fffaf0', 'r': '#d9675f',
    'g': '#8aae6e', 'u': '#7fa3c7', 's': '#bba996', 'k': '#3b2418',
}


def rgba(key):
    h = PAL[key].lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


def save(img, name, scale):
    img.resize((img.width * scale, img.height * scale), Image.NEAREST).save(OUT / name)


def sprite(rows):
    img = Image.new('RGBA', (len(rows[0]), len(rows)))
    for y, row in enumerate(rows):
        assert len(row) == img.width, row
        for x, key in enumerate(row):
            if key != '.':
                img.putpixel((x, y), rgba(key))
    return img


def bread(sleepy=False):
    """A 32x32 slice of toast with a face."""
    mask = Image.new('1', (32, 32))
    d = ImageDraw.Draw(mask)
    d.ellipse([3, 4, 17, 18], fill=1)
    d.ellipse([14, 4, 28, 18], fill=1)
    d.rectangle([9, 4, 22, 14], fill=1)
    d.rectangle([5, 12, 26, 27], fill=1)
    for corner in [(5, 27), (26, 27)]:
        mask.putpixel(corner, 0)

    inside = {(x, y) for x in range(32) for y in range(32) if mask.getpixel((x, y))}
    around = ((1, 0), (-1, 0), (0, 1), (0, -1))

    def edge(cells):
        return {(x, y) for x, y in cells if any((x + a, y + b) not in cells for a, b in around)}

    img = Image.new('RGBA', (32, 32))
    outline = edge(inside)
    crust1 = edge(inside - outline)
    crust2 = edge(inside - outline - crust1)
    for p in inside:
        img.putpixel(p, rgba('o' if p in outline else 'c' if p in crust1 | crust2 else 'b'))

    def dot(key, *points):
        for p in points:
            img.putpixel(p, rgba(key))

    dot('l', (9, 9), (10, 9), (11, 9), (9, 10), (9, 11))
    if sleepy:
        dot('k', (10, 17), (11, 18), (12, 18), (13, 17), (18, 17), (19, 18), (20, 18), (21, 17))
        dot('k', (15, 21), (16, 21))
    else:
        for x in (11, 19):
            dot('k', (x, 16), (x + 1, 16), (x, 17), (x + 1, 17), (x, 18), (x + 1, 18))
            dot('w', (x, 16))
        dot('k', (14, 20), (15, 21), (16, 21), (17, 20))
    dot('p', *[(x, y) for x in (8, 9, 10, 21, 22, 23) for y in (20, 21)])
    # little feet
    dot('o', *[(x, 28) for x in (9, 10, 11, 12, 19, 20, 21, 22)])
    dot('o', *[(x, 29) for x in (10, 11, 20, 21)])
    # a pat of butter on top
    d = ImageDraw.Draw(img)
    d.rectangle([13, 2, 20, 7], fill=rgba('y'), outline=rgba('o'))
    dot('l', (14, 3), (15, 3))
    dot('Y', (14, 6), (15, 6), (16, 6), (17, 6), (18, 6), (19, 6))
    return img


ICONS = {
    'home': ['.....oo.....', '....orro....', '...orrrro...', '..orrrrrro..', '.orrrrrrrro.', 'oooooooooooo',
             '.obbbbbbbbo.', '.obuubbCCbo.', '.obuubbCCbo.', '.obbbbbCCbo.', '.oooooooooo.', '............'],
    'book': ['............', '.oooo..oooo.', 'owwwwoowwwwo', 'owsswoowsswo', 'owwwwoowwwwo', 'owsswoowsswo',
             'owwwwoowwwwo', 'owsswoowsswo', 'owwwwoowwwwo', 'orrrrrrrrrro', '.oooooooooo.', '............'],
    'warn': ['.....oo.....', '....oyyo....', '....oyyo....', '...oykkyo...', '...oykkyo...', '..oyykkyyo..',
             '..oyykkyyo..', '.oyyyyyyyyo.', '.oyyykkyyyo.', 'oyyyykkyyyyo', 'oooooooooooo', '............'],
    'scroll': ['..oooooooo..', '.obbbbbbbbo.', '..owwwwwwo..', '..owsssswo..', '..owwwwwwo..', '..owssswwo..',
               '..owwwwwwo..', '..owsssswo..', '..owwwwwwo..', '.obbbbbbbbo.', '..oooooooo..', '............'],
    'chart': ['............', '.........oo.', '........oggo', '........oggo', '....oo..oggo', '...oyyo.oggo',
              '...oyyo.oggo', 'oo.oyyo.oggo', 'rroyyyo.oggo', 'rroyyyo.oggo', 'oooooooooooo', '............'],
    'shield': ['.oooooooooo.', 'ouuuuuuuuuuo', 'ouuuuuuuuuuo', 'ouurruurruuo', 'ourrrrrrrruo', 'ourrrrrrrruo',
               'ouurrrrrruuo', '.ouurrrruuo.', '.ouuurruuuo.', '..ouuuuuuo..', '...ouuuuo...', '....oooo....'],
    'swap': ['............', '.......oo...', '.......ogo..', '.ooooooooggo', '.oggggggggo.', '.ooooooogo..',
             '...ogoooooo.', '.oyyyyyyyyo.', 'oyyoooooooo.', '.oyo........', '..oo........', '............'],
    'door': ['..oooooooo..', '..oCCCCCCo..', '..oCccccCo..', '..oCccccCo..', '..oCCCCCCo..', '..oCCCCyCo..',
             '..oCCCCCCo..', '..oCccccCo..', '..oCccccCo..', '..oCCCCCCo..', '.oooooooooo.', '............'],
    'hammer': ['..oooooo....', '.osssssso...', '.osssssso...', '.osssssso...', '..ooocco....', '....occo....',
               '.....occo...', '......occo..', '.......occo.', '........occo', '.........oo.', '............'],
    'boot': ['...ooooo....', '...oCCCo....', '...oyyyo....', '...oCCCo....', '...oCCCo....', '...oCCCCo...',
             '...oCCCCCoo.', '..oCCCCCCCCo', '..oCCCCCCCCo', '..oooooooooo', '..oo.....ooo', '............'],
    'sleep': ['......oooooo', '......ouuuuo', '.........ouo', '........ouo.', '......oouuoo', 'ooooo.ouuuuo',
              'ouuuo.oooooo', '..ouo.......', '.ouo........', 'ouuuo.......', 'ooooo.......', '............'],
    'trash': ['....oooo....', '.oooossoooo.', '.osssssssso.', '.oooooooooo.', '..ossssssо..'.replace('о', 'o'),
              '..osososoo..', '..osososoo..', '..osososoo..', '..osososoo..', '..osssssso..', '..oooooooo..',
              '............'],
    'people': ['............', '..ooo...ooo.', '.obbbo.obbbo', '.obkbo.obkbo', '.obbbo.obbbo', '..ooo...ooo.',
               '.orrro.ouuuo', 'orrrrroouuuu', 'orrrrroouuuu', 'orrrrroouuuu', 'oooooooooooo', '............'],
    'clock': ['...oooooo...', '..owwwwwwo..', '.owwwkwwwwo.', 'owwwwkwwwwwo', 'owwwwkwwwwwo', 'owwwwkkkkwwo',
              'owwwwwwwwwwo', 'owwwwwwwwwwo', '.owwwwwwwwo.', '..owwwwwwo..', '...oooooo...', '............'],
    'heart': ['............', '..oo....oo..', '.orro..orro.', 'orwrroorrrro', 'orrrrrrrrrro', 'orrrrrrrrrro',
              '.orrrrrrrro.', '..orrrrrro..', '...orrrro...', '....orro....', '.....oo.....', '............'],
    'calendar': ['..oo....oo..', 'oooooooooooo', 'orrrrrrrrrro', 'oooooooooooo', 'owwwwwwwwwwo', 'owsswsswsswo',
                 'owwwwwwwwwwo', 'owsswsswrrwo', 'owwwwwwwrrwo', 'owwwwwwwwwwo', 'oooooooooooo', '............'],
}


def wallpaper():
    """A seamless 32x32 tile: soft gingham with tiny hearts."""
    img = Image.new('RGBA', (32, 32), (251, 236, 208, 255))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 15, 15], fill=(247, 228, 196, 255))
    d.rectangle([16, 16, 31, 31], fill=(247, 228, 196, 255))
    for ox, oy in [(5, 6), (21, 22)]:
        for x, y in [(0, 0), (1, 0), (3, 0), (4, 0), (0, 1), (1, 1), (2, 1), (3, 1), (4, 1), (1, 2), (2, 2), (3, 2), (2, 3)]:
            img.putpixel((ox + x, oy + y), (235, 190, 165, 255))
    return img


OUT.mkdir(parents=True, exist_ok=True)
save(bread(), 'toast.png', 6)
save(bread(sleepy=True), 'toast-sleepy.png', 6)
for name, rows in ICONS.items():
    save(sprite(rows), f'{name}.png', 4)
save(wallpaper(), 'wallpaper.png', 3)
save(bread(), 'favicon.png', 2)

# Square avatar to upload in the Discord Developer Portal
avatar = Image.new('RGBA', (40, 40), (242, 176, 139, 255))
avatar.alpha_composite(bread(), (4, 4))
save(avatar, 'discord-avatar.png', 13)
