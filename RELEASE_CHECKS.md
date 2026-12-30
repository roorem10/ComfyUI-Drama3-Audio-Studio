# Verification guide for v1.1.0

## Automated checks

Follow the [developer commands](CONTRIBUTING.md#run-tests) on a clean copy. The [Studio checks workflow](.github/workflows/checks.yml) covers pushes to `main`, version tags beginning with `v`, pull requests and manual runs.

| Check | What it exercises |
| --- | --- |
| JavaScript syntax and graph tests | Frontend parsing and graph construction against fixture node definitions |
| Python route tests | HTTP responses, page aliases, asset allowlist and rejected paths, using a substitute ComfyUI route registry |
| Source and manifest validation | Required files, relative links, workflow copies, version metadata and SHA-256 digests |
| Packaging | ZIP member contents and CRCs, checksum of the ZIP and verification of the extracted copy |

Check both GitHub Actions results on the exact release commit. A local test result cannot establish a hosted run’s outcome.

The separate [Chromium test](CONTRIBUTING.md#optional-browser-test) exercises the UI with a simulated ComfyUI server. It runs independently of the GitHub Actions jobs.

## Manual checks with the engine installed

1. Install the release in a clean add-on folder. Start ComfyUI, open **Extensions → Open Audio Studio** and generate a single short FLAC file using a typed transcript. Check the downloaded file in a player.
2. With Qwen3-ASR available, preview a transcript, edit it and confirm the correction reaches the generated take. Try a saved voice and two named speakers. Test one line, then the full dialogue.
3. Generate two takes with different seeds. Compare A and B, then test each output format offered by the host. Check that reference duration and waveform appear for a supported WAV file.
4. Export a project and reopen it. Remove a reference from a disposable test setup and verify that another voice cannot be silently substituted. Repeat with a missing model and codec.
5. Disconnect the server, recheck, edit the script and reconnect. Verify the draft survives. Test backup restoration and recovery of a submitted job after a refresh. Confirm that remaining takes are not automatically submitted after refreshing.
6. Review the exported diagnostics for private information. Test the presets within your hardware limits and confirm the current and legacy pinned-memory instructions match the installed loader.

## Scope

The original Windows session confirmed a menu launch and one solo generation on an earlier build. Its screenshot and memory reading are historical. The automated suite does not establish GPU compatibility, output quality, transcription accuracy, correct playback in every browser or voice resemblance. Record actual runtime versions and hardware with any new live test results.
