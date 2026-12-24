"""Original 8-column grid. Rows are hex bytes, high bit on the left."""

import json
import subprocess
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

source = """
A 183c66c38181ff81818181
B fe81818181fe81818181fe
C 7e8181808080808081817e
D fc828181818181818182fc
E ff80808080fc80808080ff
F ff80808080fc8080808080
G 7e818180808f818181817e
H 8181818181ff8181818181
I 7e1818181818181818187e
J 3f04040404040404844830
K 8182848890e09088848281
L 80808080808080808080ff
M 81c3a59999818181818181
N 81c1a19191898985858381
O 7e8181818181818181817e
P fe81818181fe8080808080
Q 7e8181818181818185827d
R fe81818181fe9088848281
S 7e818080807e010101817e
T ff10101010101010101010
U 818181818181818181817e
V 8181818142424224241818
W 8181818181819999a5c381
X 8181424224182442428181
Y 8181424224181010101010
Z ff010204081010204080ff
a 7c02027e8282827e
b 808080fc828282828282fc
c 7c8280808080827c
d 0202027e8282828282827e
e 7c8282fe8080827c
f 0e10107c10101010101010
g 7e8282828282827e02027c
h 808080fc82828282828282
i 1000003010101010101038
j 0800003808080808080808080870
k 808080828488b0c8888482
l 301010101010101010100c
m ee91919191919191
n fc82828282828282
o 7c8282828282827c
p fc828282828282fc808080
q 7e8282828282827e020202
r bcC2808080808080
s 7e80807c020202fc
t 1010107c1010101010100e
u 828282828282827e
v 8282828244442810
w 8181818199999966
x 8244281010284482
y 828282828282827e02027c
z fe020408102040fe
0 7e818183858991a1c1817e
1 103050101010101010107c
2 7e818101020408102040ff
3 fe010101013e01010101fe
4 02060a12224282ff020202
5 ff808080fe01010101817e
6 7e818080fe81818181817e
7 ff01020408101010101010
8 7e818181817e818181817e
9 7e818181817f010101817e
. 1010
, 101020
: 100000000010
" 2424240000000000000000
' 1010200000000000000000
( 081020202020202020201008
) 201008080808080808081020
- 7e00000000
– ff00000000
/ 0101020404081020204080
@ 7e81819da5a5a59e80817e
^ 1028440000000000000000
² 3c420418207e0000000000
+ 101010fe1010100000
_ 00ff
[ 382020202020202020202038
] 380808080808080808080838
? 7c82020204081010000010
! 1010101010101010000010
& 3844444820508986848279
"""
pixels = {" ": []}
for line in source.strip().splitlines():
    c, data = line.split()
    rows = bytes.fromhex(data)
    end = 3 if c in "gpqyj" else 2 if c == "_" else 1 if c in ",()[]" else 0
    pixels[c] = [
        (x, y) for y, row in enumerate(rows, end - len(rows)) for x in range(8) if row & (128 >> x)
    ]
for c, b in zip("ąćęłńóśźżĄĆĘŁŃÓŚŹŻ", "acelnoszzACELNOSZZ"):
    if c.lower() in "ąę":
        marks = [(5, 0), (4, 1), (5, 2), (6, 2)]
    elif c == "Ł":
        marks = [(x, -4 - x // 2) for x in range(-1, 5)]
    elif c == "ł":
        marks = [(x, -4 - x // 2) for x in range(1, 7)]
    elif c.lower() == "ż":
        marks = [(3, -11)]
    else:
        marks = [(4, -11), (3, -10)]
    pixels[c] = pixels[b] + [(x, y - 3 if c.isupper() and y <= -10 else y) for x, y in marks]
pixels["A"] = [(x, y) for x, y in pixels["A"] if y >= -8] + [
    (3, -11),
    (4, -11),
    (2, -10),
    (5, -10),
    (1, -9),
    (6, -9),
]
pixels["Ł"] = (
    [(2, y) for y in range(-11, 0)]
    + [(x, -1) for x in range(2, 9)]
    + [(x, -4 - x // 2) for x in range(7)]
)
pixels["I"] = [(3, y) for y in range(-10, -1)] + [(x, y) for x in range(1, 6) for y in [-11, -1]]
glyphs = {}
metrics = {}
atlas = {}


def build(c, points):
    pen = TTGlyphPen(None)
    w = 7 if c == " " else 8 if c in "il.,:()'!" else 12
    left = min((x for x, y in points), default=0)
    width = max((x for x, y in points), default=0) - left + 1
    cells = sorted(set((x - left + (w - width) // 2, y) for x, y in points))
    for x, y in cells:
        pen.moveTo((100 * x, -100 * y))
        pen.lineTo((100 * x + 100, -100 * y))
        pen.lineTo((100 * x + 100, -100 * y - 100))
        pen.lineTo((100 * x, -100 * y - 100))
        pen.closePath()
    name = "u%04X" % ord(c) if c else ".notdef"
    glyphs[name] = pen.glyph()
    metrics[name] = (100 * w, 100 * min((x for x, y in cells), default=0))
    if c:
        atlas[c] = [w, cells]


build("", [])
for c, p in pixels.items():
    build(c, p)
fb = FontBuilder(2000, isTTF=True)
fb.setupGlyphOrder(list(glyphs))
fb.setupCharacterMap({ord(c): "u%04X" % ord(c) for c in pixels})
fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics(metrics)
fb.setupHorizontalHeader(ascent=1500, descent=-500)
fb.setupNameTable({"familyName": "Okrag", "styleName": "Regular", "psName": "Okrag-Regular"})
fb.setupOS2(sTypoAscender=1500, sTypoDescender=-500, usWinAscent=1500, usWinDescent=500)
fb.setupPost()
fb.save("site/type.ttf")
# Keep generated data in the same format as the rest of the site.
atlas_path = Path("site/atlas.js")
atlas_path.write_text("export default " + json.dumps(atlas, ensure_ascii=False), encoding="utf-8")
subprocess.run(
    ["node", "node_modules/prettier/bin/prettier.cjs", "--write", str(atlas_path)], check=True
)
