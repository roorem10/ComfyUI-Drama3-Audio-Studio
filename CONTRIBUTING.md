# Development and preservation

The repository root doubles as the ComfyUI add-on. The release builder wraps that root in a single `drama3_audio_studio` folder.

| Path | Purpose |
| --- | --- |
| `__init__.py` | Registers the Studio page and allowed web assets |
| `extension/audio_studio.js` | Launches the Studio through the ComfyUI Extensions menu |
| `web/` | Browser UI, project state and prompt compiler |
| `examples/Drama3-Current.workflow.json` | Canvas example for the reviewed engine |
| `examples/Audio_AI_TTS.workflow.json` and `web/workflow.json` | Historical workflow, preserved byte for byte |
| `tests/` | Graph and route tests |
| `scripts/` | Release validation and deterministic packaging |
| `.github/workflows/checks.yml` | GitHub Actions checks |

## Run tests

Use a separate development environment with Python 3.12 and Node.js 24 to match CI. ComfyUI already provides `aiohttp` at runtime. No developer packages need to be installed into a running ComfyUI instance.

```sh
python -m pip install -r requirements-dev.txt
node --test tests/*.test.cjs
python -B tests/routes.test.py -v
python -B scripts/check_release.py
python -B scripts/build_release.py
```

The Studio checks workflow also checks JavaScript syntax and validates the extracted distribution. See [RELEASE_CHECKS.md](RELEASE_CHECKS.md) for the manual test plan.

## Optional browser test

Use Node.js on your PATH and install Playwright in the same separate development environment.

```sh
python -m pip install playwright
python -m playwright install chromium
python -B tests/browser_smoke.py
```

If Chromium is already available, set the `CHROMIUM` environment variable to the executable path and skip the browser installation. The test intercepts ComfyUI requests and uses an in-memory audio fixture. It runs without a GPU, live server or model weights.

## Review source changes

Keep the page route `/drama3-audio-studio`, command `Drama3AudioStudio.Open` and manual transcript path available. Handle missing dependencies explicitly. Verify references before submission, preserve pending job IDs and leave other clients’ ComfyUI jobs alone. Remove private scripts, user paths and credentials from regression reports. Use synthetic test inputs and keep voice samples out of the repository.

If a file joins or leaves the distribution, review the path list in `scripts/check_release.py`. Check version fields, credits, links and the source record. Once those changes are intentional, refresh the manifest and review the resulting diff.

```sh
python -B scripts/build_release.py --update-manifest
python -B scripts/check_release.py
python -B scripts/build_release.py
```

Keep `RELEASE_MANIFEST.json` under version control. It records the SHA-256 digest of each packaged source file except itself. The separate `dist/SHA256SUMS.txt` covers the whole installable ZIP, including the manifest. The builder uses fixed ZIP metadata, sorted paths and uncompressed entries for reproducibility. For release steps see [PUBLISHING.md](PUBLISHING.md).
