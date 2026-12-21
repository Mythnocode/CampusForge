"""Create a portable release from a clean Git tree, never from runtime user data."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED

root = Path(__file__).resolve().parents[1]
files = [
    'README.md', '.mcp.json', 'runtime.cmd', 'runtime.zip', 'XPU.cmd',
    'XPU-Web.cmd', 'XPU-Editor.cmd', 'XPU-MCP.cmd', 'build/studio.exe',
    'data/lintong.json', 'data/campus.tsv', 'data/jinhua.geojson',
    'web/dist/app.js', 'web/dist/app.css', 'web/dist/index.html',
    'sample.glb', 'sample.obj', 'vendor/LICENSE', 'mcp/dist/server.js',
    'mcp/package.json', 'mcp/package-lock.json', 'mcp/mapocr.ps1',
]
files += ['mcp/'+name+'.mjs' for name in (
    'generator-cli','generator','geom','maplabels','osm','photos','sources','walkmesh'
)]
target = root / 'XPU-Windows.zip'
with ZipFile(target, 'w', ZIP_DEFLATED, compresslevel=6) as out:
    for name in files:
        out.write(root/name, 'XPU-Windows/'+name,
                  compress_type=ZIP_STORED if name=='runtime.zip' else ZIP_DEFLATED)
    for pkg in ('three', 'vue'):
        license_file = root / 'vendor' / (pkg.capitalize()+'-LICENSE.txt')
        out.write(license_file,'XPU-Windows/'+pkg.capitalize()+'-LICENSE.txt')
with ZipFile(target) as archive:
    assert archive.testzip() is None
    print(len(archive.namelist()), 'files verified')
