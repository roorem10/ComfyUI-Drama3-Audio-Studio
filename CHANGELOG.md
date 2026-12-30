# Changelog

## 1.1.0 — 2026-12-30

### Recording

- Add editable Qwen3-ASR previews, speaker names, reference duration and waveform display.
- Generate a single line, render up to four takes sequentially and compare two recent takes.
- Save FLAC, MP3 or Opus through available ComfyUI audio savers.
- Add Low memory, Balanced and Quality presets, optional expert pinning, automatic frame limits and dialogue guidance.

### Recovery and compatibility

- Preserve draft edits through connection failures and support backup restoration.
- Require explicit resolution of missing saved voices and incompatible models. Exclude forced aligners from transcription choices.
- Export a diagnostic report for troubleshooting.
- Include a current native ASR workflow alongside the historical canvas. Document the newer engine’s memory controls and model update order.

### Distribution

- Align version fields, supply the missing Git metadata files and bug report template, and add regression tests and GitHub Actions checks.
- Package the installable folder with a source manifest and a separate SHA-256 checksum for the ZIP.

## 0.1.0 — 2026-10-21

The initial public preservation package supplied the ComfyUI add-on, Studio UI, graph compiler, project and take storage, menu launcher, original screenshot, installation instructions, source references, tests and packaging scripts. The GitHub upload commit used the title “ComfyUI Drama3 Audio Studio V1.0”. The Python module, package metadata and release guide all identified the underlying code as 0.1.0.

An early Windows test demonstrated solo generation after disabling pinned memory at startup. The tester reported poor voice resemblance. See [the hardware observations](README.md#original-windows-observation) for context.
