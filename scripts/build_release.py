"""Build the installable source ZIP and its SHA-256 checksum."""
from __future__ import annotations

import argparse
import hashlib
import io
import zipfile

from check_release import ROOT, VERSION, checked_files

PREFIX = 'drama3_audio_studio/'
ARCHIVE = f'Drama3_Audio_Studio-v{VERSION}.zip'


def build(files: dict[str, bytes]) -> bytes:
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, 'w') as bundle:
        for name, data in sorted(files.items()):
            # Use a fixed time, Unix mode and no compression to avoid platform/zlib drift.
            info = zipfile.ZipInfo(PREFIX + name, date_time=(2026, 12, 30, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            info.compress_type = zipfile.ZIP_STORED
            bundle.writestr(info, data)
    with zipfile.ZipFile(stream) as bundle:
        if bundle.testzip() is not None or bundle.namelist() != [PREFIX + k for k in sorted(files)]:
            raise SystemExit('Archive integrity failure')
        for name, data in files.items():
            if bundle.read(PREFIX + name) != data:
                raise SystemExit(f'Archive member mismatch: {name}')
    return stream.getvalue()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--update-manifest', action='store_true',
                        help='Refresh RELEASE_MANIFEST.json after reviewing source changes')
    args = parser.parse_args()
    files = checked_files(update_manifest=args.update_manifest)
    archive = build(files)
    digest = hashlib.sha256(archive).hexdigest()
    output = ROOT / 'dist'
    output.mkdir(exist_ok=True)
    for name, data in ((ARCHIVE, archive), ('SHA256SUMS.txt', f'{digest}  {ARCHIVE}\n'.encode('ascii'))):
        path = output / name
        if path.resolve() != path:
            raise SystemExit(f'Linked output path: {name}')
        path.write_bytes(data)
    print(f'Created {ARCHIVE} with {len(files)} files and {len(archive)} bytes')
    print(f'SHA256 {digest}')


if __name__ == '__main__':
    main()
