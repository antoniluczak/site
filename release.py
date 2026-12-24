"""Package the prebuilt static site for upload, without the development UI."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parent
site = root / 'site'
with ZipFile(root / 'portfolio-vps.zip', 'w') as archive:
    for source in sorted(site.rglob('*')):
        if not source.is_file() or source.suffix not in {'.html', '.css', '.js', '.ttf'}:
            continue
        data = source.read_bytes()
        if source.name == 'app.js':
            text = data.decode()
            text = text[:text.index('function development()')] + text[text.index('await document.fonts.load'):]
            text = text[:text.index("addEventListener('keydown'")]
            text = text.replace(',debug,settings,status','').replace('selected=false,panel,hover','selected=false,hover')
            text = text.replace(' else if(panel)panel.querySelector(\'output\').value=status()', '')
            assert 'panel' not in text and 'development(' not in text
            data = text.encode()
        if source.name == 'metal.js':
            text = data.decode()
            text = text[:text.index('function fill(action)')] + text[text.index('function check()'):]
            data = text[:text.index('export function debug(')].encode()
        info = ZipInfo.from_file(source, source.relative_to(site).as_posix())
        info.external_attr = 0o100644 << 16
        archive.writestr(info, data, compress_type=ZIP_DEFLATED)
