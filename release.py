"""Package the prebuilt static site for upload, without the development UI."""

from pathlib import Path
from tempfile import TemporaryDirectory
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
output = root / "public_html"
package = root / "portfolio-vps.zip"

# Stage both outputs before replacing the previous build. Never discard an
# unrelated directory or files added manually to the upload folder.
if output.is_symlink() or (output.exists() and not output.is_dir()):
    raise SystemExit(f"Expected a local directory at {output}")
if output.exists() and any(output.iterdir()):
    if not package.is_file():
        raise SystemExit("Move public_html aside before building without its previous ZIP.")
    with ZipFile(package) as previous:
        for path in output.rglob("*"):
            name = path.relative_to(output).as_posix()
            if path.is_symlink() or (
                path.is_file()
                and (name not in previous.namelist() or previous.read(name) != path.read_bytes())
            ):
                raise SystemExit(f"Move the manually added or edited file aside first: {path}")

with TemporaryDirectory(dir=root) as temp:
    stage = Path(temp) / output.name
    stage.mkdir()
    with ZipFile(Path(temp) / package.name, "w") as archive:
        for source in sorted(site.rglob("*")):
            if not source.is_file() or source.suffix not in {
                ".html",
                ".css",
                ".js",
                ".ttf",
                ".pdf",
            }:
                continue
            data = source.read_bytes()
            if source.suffix == ".js":
                data = production_js(data.decode()).encode()
            relative = source.relative_to(site)
            target = stage / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
            target.chmod(0o644)
            info = ZipInfo.from_file(target, relative.as_posix())
            archive.writestr(info, data, compress_type=ZIP_DEFLATED)
    stage.chmod(0o755)
    for folder in stage.rglob("*"):
        if folder.is_dir():
            folder.chmod(0o755)
    if output.exists():
        output.rename(Path(temp) / "previous")
    stage.rename(output)
    (Path(temp) / package.name).replace(package)

print(f"Ready to upload: {output}")
