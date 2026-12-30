"""Check the public package without ComfyUI, models or a Git checkout."""
from __future__ import annotations

import ast
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
VERSION = '1.1.0'
MANIFEST = 'RELEASE_MANIFEST.json'
# Include files by exact name so a stray recording, project or backup never ships.
REQUIRED = (
    '.gitattributes', '.gitignore', '.github/ISSUE_TEMPLATE/bug_report.md',
    '.github/workflows/checks.yml', 'CHANGELOG.md', 'CONTRIBUTING.md', 'LICENSE',
    'NOTICE', 'Open_Audio_Studio.url', 'PUBLISHING.md', 'README.md', 'RELEASE_CHECKS.md',
    'RELEASE_NOTES.md', 'START_HERE.html', 'THIRD_PARTY_NOTICES.md', '__init__.py',
    'package.json', 'requirements-dev.txt',
    'docs/SOURCES.md', 'docs/UPSTREAM_VERSIONS.json', 'docs/images/audio-studio.png',
    'examples/Audio_AI_TTS.workflow.json', 'examples/Drama3-Current.workflow.json',
    'extension/audio_studio.js', 'scripts/check_release.py', 'scripts/build_release.py',
    'tests/fixtures.cjs', 'tests/graph.test.cjs', 'tests/routes.test.py',
    'tests/studio.test.cjs', 'tests/browser_smoke.py',
    'web/app.js', 'web/graph.js', 'web/index.html', 'web/style.css',
    'web/studio.js', 'web/studio.css', 'web/workflow.json',
)
EXCLUDED = {'.git', 'dist', 'build', '__pycache__', '.venv', 'node_modules'}
MEDIA = {'.wav', '.flac', '.mp3', '.ogg', '.opus', '.m4a', '.safetensors', '.ckpt', '.pt', '.pth'}


def read_sources() -> dict[str, bytes]:
    files = {}
    problems = []
    for name in sorted(REQUIRED):
        path = ROOT / name
        if path.resolve() != path:
            problems.append(f'Linked paths cannot be packaged: {name}')
        elif path.is_file():
            files[name] = path.read_bytes()
        else:
            problems.append(f'Missing release file: {name}')
    if problems:
        raise SystemExit('\n'.join(problems))
    return files


def manifest_bytes(files: dict[str, bytes]) -> bytes:
    digests = {name: hashlib.sha256(data).hexdigest() for name, data in sorted(files.items())}
    manifest = {'version': VERSION, 'hash_algorithm': 'SHA-256', 'files': digests}
    return (json.dumps(manifest, indent=2) + '\n').encode('utf-8')


def validate(files: dict[str, bytes]) -> list[str]:
    errors = []
    metadata = {}
    for name, data in files.items():
        if name.endswith('.png'):
            if not data.startswith(b'\x89PNG\r\n\x1a\n'):
                errors.append(f'Invalid PNG: {name}')
            continue
        text = data.decode('utf-8')
        if name.endswith('.json'):
            metadata[name] = json.loads(text)
        if name.endswith('.py'):
            ast.parse(text, filename=name)
        if not name.endswith('.md'):
            continue
        for target in re.findall(r'!?\[[^\]]*\]\(([^)]+)\)', text):
            parsed = urlsplit(target)
            if parsed.scheme or not parsed.path:
                continue
            destination = (ROOT / name).parent / unquote(parsed.path)
            resolved = destination.resolve()
            if (not resolved.is_relative_to(ROOT)
                    or resolved.relative_to(ROOT).as_posix() not in {*files, MANIFEST}):
                errors.append(f'{name}: missing relative link {target}')
        for marker in ['C:\\Users\\', '/workspace/scratch/', 'libfile_', 'file_000000', 'sandbox:']:
            if marker in text:
                errors.append(f'{name}: contains private working-context marker {marker!r}')

    tree = ast.parse(files['__init__.py'], filename='__init__.py')
    declarations = {node.targets[0].id: node.value.value for node in tree.body
                    if isinstance(node, ast.Assign) and len(node.targets) == 1
                    and isinstance(node.targets[0], ast.Name) and isinstance(node.value, ast.Constant)}
    if declarations.get('WEB_DIRECTORY') != './extension':
        errors.append('Incorrect ComfyUI extension directory')
    if (declarations.get('__version__') != VERSION
            or metadata['package.json'].get('version') != VERSION
            or metadata['docs/UPSTREAM_VERSIONS.json'].get('frontend_version') != VERSION):
        errors.append(f'Expected version {VERSION} in the add-on, package and upstream record')
    if files['web/workflow.json'] != files['examples/Audio_AI_TTS.workflow.json']:
        errors.append('Historical workflow copies differ')
    current = metadata['examples/Drama3-Current.workflow.json']
    if not current.get('nodes') or not current.get('links'):
        errors.append('The current canvas example needs nodes and links')
    if b'docs/images/audio-studio.png' not in files['README.md']:
        errors.append('README lacks the Studio screenshot')

    for path in ROOT.rglob('*'):
        relative = path.relative_to(ROOT)
        if EXCLUDED.intersection(relative.parts):
            continue
        if path.suffix.lower() in MEDIA and path.is_file():
            errors.append(f'Unexpected audio/model artifact in source: {relative}')
    return errors


def checked_files(*, update_manifest: bool = False) -> dict[str, bytes]:
    files = read_sources()
    problems = validate(files)
    if problems:
        raise SystemExit('\n'.join(problems))
    path = ROOT / MANIFEST
    if path.resolve() != path:
        raise SystemExit(f'Linked path: {MANIFEST}')
    contents = manifest_bytes(files)
    if update_manifest:
        path.write_bytes(contents)
    if not path.is_file() or path.read_bytes() != contents:
        raise SystemExit(f'{MANIFEST} is missing or stale. Review changes, then run '
                         'python -B scripts/build_release.py --update-manifest')
    files[MANIFEST] = contents
    return files


if __name__ == '__main__':
    package = checked_files()
    print(f'Verified {len(package)} files for v{VERSION}, including links, metadata and SHA-256 manifest.')
