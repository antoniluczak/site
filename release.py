"""Package the prebuilt static site for upload, without the development UI."""

from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


def production_js(source: str) -> str:
    """Remove marked development code without depending on JS formatting."""
    lines = []
    skipping = False
    for line in source.splitlines(keepends=True):
        marker = line.strip()
        if marker in {"// dev:start", "// dev:end"}:
            if skipping == (marker == "// dev:start"):
                raise ValueError(f"Unexpected development marker: {marker}")
            skipping = not skipping
        elif not skipping:
            lines.append(line)
    if skipping:
        raise ValueError("Missing // dev:end")
    return "".join(lines)


root = Path(__file__).resolve().parent
site = root / "site"
with ZipFile(root / "portfolio-vps.zip", "w") as archive:
    for source in sorted(site.rglob("*")):
        if not source.is_file() or source.suffix not in {".html", ".css", ".js", ".ttf"}:
            continue
        data = source.read_bytes()
        if source.suffix == ".js":
            data = production_js(data.decode()).encode()
        info = ZipInfo.from_file(source, source.relative_to(site).as_posix())
        info.external_attr = 0o100644 << 16
        archive.writestr(info, data, compress_type=ZIP_DEFLATED)
