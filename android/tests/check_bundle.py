"""Verify that an assembled APK contains the web game and Android overrides."""
from pathlib import Path
import sys
import zipfile

app = Path(__file__).resolve().parents[1] / 'app'
root = app.parents[1]
overlay = app / 'src/main/overlay'
expected = {}
for folder in ('cars', 'fx', 'skaters', 'tex', 'js'):
    for path in (root / folder).rglob('*'):
        if path.is_file() and path != root / 'js/track.js':
            expected[path.relative_to(root)] = path
for name in ('icon.png', 'share.jpg', 'friends.css', 'phone.css', 'power.css', 'style.css'):
    expected[Path(name)] = root / name
for path in overlay.rglob('*'):
    if path.is_file():
        expected[path.relative_to(overlay)] = path

with zipfile.ZipFile(sys.argv[1]) as apk:
    for name, source in expected.items():
        if apk.read('assets/' + name.as_posix()) != source.read_bytes():
            raise SystemExit(f'Asset differs from source: {name}')
    music = [i for i in apk.infolist() if i.filename.endswith('.ogg')]
    if any(i.compress_type != zipfile.ZIP_STORED for i in music):
        raise SystemExit('Native music must be uncompressed')
    if sorted(apk.read(i) for i in music) != sorted(p.read_bytes() for p in (app / 'src/main/res/raw').glob('*.ogg')):
        raise SystemExit('Music differs from source')
    print(f'Verified {len(expected)} game files and {len(music)} music tracks')
