"""Rebuild the six prepackaged web fonts from the pinned OFL sources."""
import hashlib
import sys
from pathlib import Path

from fontTools.ttLib import TTFont, woff2

source = Path(sys.argv[1])
if hashlib.sha256(source.read_bytes()).hexdigest() != '76f45ef4a6bcff344c837c95a7dcc26e017e38b5846d5ae0cdcb5b86be2e2d31':
    raise SystemExit('Expected the Nanum Gothic Regular source listed in licenses/Assets.txt')

root = Path(__file__).resolve().parents[1]
editor = root / 'editor'
# Preserve the original glyf/loca tables, including the empty glyph in the emoji metrics font.
for path in (root / 'node_modules/@open-pencil/core/assets').glob('*.ttf'):
    woff2.compress(path, editor / (path.stem + '.woff2'), transform_tables=set())

font = TTFont(source, recalcTimestamp=False)
# The OFL reserves the original family names. Rename every locale, keeping all credits.
names = {1: 'Orbit Hangul', 3: '3.020;OrbitHangul-Regular', 4: 'Orbit Hangul Regular',
         6: 'OrbitHangul-Regular', 16: 'Orbit Hangul'}
for record in font['name'].names:
    if record.nameID in names:
        record.string = names[record.nameID].encode(record.getEncoding())
del font['DSIG']
font.flavor = 'woff2'
font.save(editor / 'OrbitHangul-Regular.woff2')
