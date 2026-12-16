"""Check the release payload without access to any documents."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile
import json

assets = Path('.local/assets.zip')
exe = Path('PortAtlas.exe').read_bytes()
assert exe.startswith(b'MZ') and assets.read_bytes() in exe
assert '--remote-debugging-port'.encode('utf-16le') not in exe
with ZipFile(assets) as z:
    assert z.testzip() is None
    ui = 'index.html ports.js app.js navigation.js gif.js map.js scan.js style.css viewer.js'.split()
    allowed = set(ui + ['icons.js', 'countries.json', '10m.json', '50m.json',
                        'pdf.min.mjs', 'pdf.worker.min.mjs'])
    assert allowed.issubset(z.namelist())
    for name in z.namelist():
        assert name in allowed or name.startswith(('cmaps/', 'wasm/', 'standard_fonts/', 'iccs/', 'flags/')), name
    for name in ui:
        assert z.read(name) == Path('ui', name).read_bytes()
    countries = json.loads(z.read('countries.json'))
    assert len(countries) > 200
    for code in countries.values():
        assert z.getinfo('flags/' + code + '.svg').file_size > 0

package = Path('PortAtlas-2024-Windows-x64.zip')
with ZipFile(package) as z:
    assert z.testzip() is None
    required = {'PortAtlas.exe', 'Readme.txt', 'WebView2Loader.dll',
                'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll',
                'Licenses/WebView2.txt', 'Licenses/pdfjs.txt', 'Licenses/lucide.txt',
                'Licenses/world-atlas.txt', 'Licenses/flag-icons.txt'}
    for item in z.infolist():
        name = item.filename.replace('\\', '/')
        if item.is_dir():
            continue
        assert name in required or (name.startswith('Licenses/') and name.endswith('.txt')), name
        assert z.read(item) == Path(name).read_bytes()
        required.discard(name)
    assert not required, required
print('Release files and offline assets verified. No embedded archive inventory.')
print(sha256(package.read_bytes()).hexdigest(), package)
