"""Archive only distributable files. Never package the live database or test maps."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path("XPU-Windows")
with ZipFile("XPU-Windows.zip", "w", ZIP_DEFLATED, compresslevel=6) as out:
    for file in root.rglob("*"):
        p = file.relative_to(root)
        if not file.is_file():
            continue
        if len(p.parts) == 1 and (file.suffix in (".cmd", ".txt", ".obj", ".glb", ".md") or file.name == ".mcp.json"):
            out.write(file)
        elif p.as_posix() in ("build/studio.exe", "build/xpu.exe", "data/lintong.json", "data/campus.tsv"):
            out.write(file)
        elif p.parts[0] in ("web", "mcp"):
            out.write(file)
with ZipFile("XPU-Windows.zip") as archive:
    assert archive.testzip() is None
    print(len(archive.namelist()), "files verified")