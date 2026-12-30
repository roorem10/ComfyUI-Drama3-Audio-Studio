# Drama 3 Audio Studio for ComfyUI

**v1.1.0** · [Download the release](https://github.com/roorem10/ComfyUI-Drama3-Audio-Studio/releases/tag/v1.1.0) · [Install](#installation) · [First recording](#first-recording) · [Hardware](#hardware-and-models) · [Troubleshooting](#troubleshooting)

Write a scene, cast one or two voices and record it with **Fish Audio Drama 3** on your local ComfyUI installation. Try a different delivery on one line, or generate up to four takes and compare a pair. Open the Studio from **ComfyUI → Extensions → Open Audio Studio**.

**Built with Fish Audio.** This independent frontend uses the separate [ComfyUI-Drama3 engine](https://github.com/PedroMarinhoDev/ComfyUI-Drama3). Use only reference voices you have permission to use.

![Earlier Drama 3 Audio Studio interface showing reference upload, a dialogue script, generation controls and recent recordings](docs/images/audio-studio.png)

*This screenshot comes from the original Windows test. The v1.1.0 controls are described below. The recordings shown in the screenshot are private and excluded from the package.*

> **Check memory before downloading.** The smallest reviewed model and its codec take about 26.2 GB on disk. The engine maintainer lists approximately 32 GB of system RAM and 8 GB of NVIDIA VRAM as the starting point for W4A8 with experts in RAM. An earlier Windows test used 98% of the available system RAM on a 32 GB machine. Read [Hardware and models](#hardware-and-models) before choosing weights.

## What changed in v1.1.0

- See a reference clip’s duration and waveform, preview its transcription and edit the words.
- Name speakers, retry one line without changing the script, and compare recordings in **Compare A/B**.
- Choose **Low memory**, **Balanced** or **Quality**. Adjust expert pinning, automatic frame limits and voice guidance when the installed engine supports them.
- Save FLAC, MP3 or Opus using the audio nodes available in ComfyUI.
- Recover drafts, keep edits while reconnecting and resolve missing voices or models explicitly.
- Download a diagnostic report, try the [current canvas example](examples/Drama3-Current.workflow.json) or inspect the [release checks](RELEASE_CHECKS.md).

## Installation

You need a working local ComfyUI installation, the Drama 3 engine, the Studio, one compatible model and the codec. Transcription weights are optional if you type the words in each reference yourself. Node.js and the developer packages are only for running tests.

### 1. Locate ComfyUI

Install [ComfyUI](https://www.comfy.org/download) or start your existing installation once. Find the instance folder containing `custom_nodes`, `models`, `input` and `output`. All paths below start from this folder.

| Installation | Folder to use |
| --- | --- |
| [Comfy Desktop on Windows](https://docs.comfy.org/installation/desktop/windows) | Select your local instance in the launcher and check its storage location. |
| [Windows Portable](https://docs.comfy.org/installation/comfyui_portable_windows) | Open `ComfyUI_windows_portable` and then `ComfyUI`. |
| [Manual installation](https://docs.comfy.org/installation/manual_install) | Open the checkout containing `main.py`. |

For an upgrade, use **Save project** first and keep a backup of the existing Studio folder outside `custom_nodes`. **Stop the ComfyUI server before installing folders.** Closing its browser tab leaves the server running.

### 2. Install or update the engine

Download the [reviewed engine ZIP](https://github.com/PedroMarinhoDev/ComfyUI-Drama3/archive/cb44d7cbbe80f51611153579df58da69ee9dc01f.zip) or use the [upstream installation guide](https://github.com/PedroMarinhoDev/ComfyUI-Drama3#quick-start). Extract the folder containing `nodes.py`, `__init__.py` and `drama3`. Place it in `custom_nodes` and name it `ComfyUI-Drama3`. Keep just one copy of the node pack installed.

**Updating from the October release?** Update the engine first. Older engines may reject the October 29 weights with an unexpected `line_head.weight` error. The model filenames stayed the same. The engine author reports that the newer loader accepts the original files, the codec is unchanged and saved voices still work. See [Sources and versions](docs/SOURCES.md).

### 3. Install Audio Studio

1. Download **Drama3_Audio_Studio-v1.1.0.zip** and **SHA256SUMS.txt** from the [release page](https://github.com/roorem10/ComfyUI-Drama3-Audio-Studio/releases/tag/v1.1.0). On Windows, run `Get-FileHash .\Drama3_Audio_Studio-v1.1.0.zip -Algorithm SHA256` in PowerShell from the download folder. Compare the hash to the one in the text file. Stop if they differ.
2. Extract the ZIP. Remove the old add-on from `custom_nodes` after confirming your backup.
3. Copy the extracted **drama3_audio_studio** folder into `custom_nodes` beside the engine folder. If using GitHub’s **Code → Download ZIP**, rename the extracted folder containing `__init__.py` to `drama3_audio_studio`. GitHub’s source archive has its own hash.

Check for these files to catch accidental double nesting.

```text
custom_nodes/ComfyUI-Drama3/__init__.py
custom_nodes/drama3_audio_studio/__init__.py
custom_nodes/drama3_audio_studio/extension/audio_studio.js
custom_nodes/drama3_audio_studio/web/index.html
```

### 4. Download the converted model and codec

Choose **one** model from the [hardware table](#hardware-and-models). The following setup starts with W4A8. Keep the original filenames. Studio recognizes the converted filenames, including in subfolders. If you renamed the weights, restore the published filenames before clicking **Recheck**. Create missing model directories as needed.

| Download | Destination |
| --- | --- |
| [drama3_w4a8experts_bf16.safetensors](https://huggingface.co/PedroMarinhoDev/Drama-3-ComfyUI/blob/main/drama3_w4a8experts_bf16.safetensors) | `models/diffusion_models` |
| [drama3_codec.safetensors](https://huggingface.co/PedroMarinhoDev/Drama-3-ComfyUI/blob/main/drama3_codec.safetensors) | `models/vae` |
| Optional [qwen3_asr_0.6b_bf16.safetensors](https://huggingface.co/PedroMarinhoDev/Qwen3-ASR-ComfyUI/blob/main/qwen3_asr_0.6b_bf16.safetensors) | `models/asr` |

Use the file download control on Hugging Face and check each file’s size after downloading. A small webpage or Git LFS pointer cannot load as a model. The original Fish Audio checkpoint requires conversion for this engine. Use the [node author’s converted files](https://huggingface.co/PedroMarinhoDev/Drama-3-ComfyUI/tree/main).

### 5. Open Studio

Start ComfyUI, leave it running and refresh the normal ComfyUI tab. In the main menu choose **Extensions → Open Audio Studio**. Wait for **ComfyUI connected** and open **Models & generation settings**. You can work entirely in Studio without loading a canvas graph.

You can also append `/drama3-audio-studio` to your ComfyUI address. Common addresses include `http://127.0.0.1:8188/drama3-audio-studio` and `http://127.0.0.1:8000/drama3-audio-studio`. The included `Open_Audio_Studio.url` assumes port 8188. The menu uses your active instance. Opening `web/index.html` directly bypasses the local server and will fail.

## First recording

1. Choose **Solo**. Use **Reference audio clip** and upload a few seconds of clean speech. Cut between sentences and listen to the uploaded reference.
2. Select **Type or edit transcript**. Enter the exact words in the recording, including any repetitions. This lets you check the voice without installing a speech recognition model.
3. Replace the example in **Write your scene** with `Hello. This is a short voice test.` The script is what you want to hear in the new recording.
4. Under **Models & generation settings**, choose **Low memory**. Confirm the W4A8 model and Drama 3 codec are selected. Check that expert placement is in RAM, the cache is 1 GB and the second GPU is set to none. Leave guidance at 0 and expert pinning off when available.
5. Choose **FLAC** and **1 take**. Click **Generate audio** once. The first load can take several minutes. Check ComfyUI’s console if the job appears stalled.
6. Play the completed take and use its download link. With the default output prefix, files also remain in `output/drama3`.

If loading fails at `pin_memory=True`, see [Pinned-memory errors](#pinned-memory-errors).

## Directing a scene

### References and transcripts

A short, clear clip in the desired delivery style is a good first test. If a few seconds of speech give poor results, try a clean 15–20 second passage. The browser draws a waveform for decodable clips up to 24 MiB. The preview limit is separate from ComfyUI’s upload limit. For an unsupported format, try a WAV file.

For speech recognition, install a [Qwen3-ASR 0.6B or 1.7B model](https://huggingface.co/PedroMarinhoDev/Qwen3-ASR-ComfyUI/tree/main) and click **Recheck**. Select **Transcribe automatically** and the correct language. **Preview transcript** runs a separate ComfyUI job and puts the result into manual mode for correction. Leave the corrected text in that mode to use it. When `PreviewAny` is unavailable, you can still transcribe during generation or type the transcript. A forced aligner needs words to work from and cannot perform transcription.

To reuse a voice, enable **Save encoded voice for later** and generate a take. The engine stores the voice and its transcript in `output/drama3_voices`. Click **Recheck**, choose **Previously saved voice** and select the desired entry. In a batch, only the first take saves the encoded voice. Treat those files as private. If a saved voice is missing, restore the file or explicitly choose another voice.

### Speakers and retakes

In **Dialogue**, edit each name at the top of its voice card. The buttons insert standard speaker tags. Start every nonempty line with a tag. The first voice is speaker 0 and the second is speaker 1. Stage directions in square brackets can influence the performance.

```text
<|speaker:0|> [whispers] Did you leave the light on?
<|speaker:1|> [laughs] I thought you were still reading.
```

- Set **Voice guidance** to 0 for a retake. Use **Pick a single line** and click **Generate line**. Keep both voices available for dialogue retakes. Studio keeps the full script intact and saves a separate recording you can place in your editor.
- Choose **1–4 takes** to render variations sequentially. With **New seed for each take** disabled, each successive take increments the starting seed by one. **Stop after this take** leaves the current job running.
- Assign two entries from **Recent takes** to the A and B slots in **Compare A/B**. Listen before picking a favorite. The slots identify recordings independently of speaker labels.
- **Output format** lists the formats supported by your host. FLAC is lossless. MP3 and Opus are smaller lossy options. Studio uses `SaveAudioAdvanced` where available and falls back to compatible legacy nodes. Browser playback depends on local codec support.

### Model settings

Each preset selects the first compatible installed model in the listed order. Double-check the result before generating, especially if you only installed larger weights. Presets cannot measure free memory or install missing models.

| Preset | Model preference | VRAM cache | Expert pinning when available |
| --- | --- | --- | --- |
| Low memory | W4, W6, INT8, FP8 | 1 GB | Off |
| Balanced | W6, W4, INT8, FP8 | Automatic | Engine default |
| Quality | FP8, INT8, W6, W4 | Automatic | Engine default |

All three start with experts in RAM, one GPU, one take per line, temperature 1, Top P 0.9, Top K 0 and guidance 0. The name **Quality** indicates a preference for higher-precision weights. Voice resemblance and pronunciation depend on reference material, settings and seed.

**Maximum frames per chunk** accepts 0 for an automatic cap on newer engines. The reviewed engine budgets 150 frames plus four per UTF-8 byte. On older nodes the presets use 600. Expert cache 0 independently means the engine chooses a VRAM budget.

**Voice guidance** can help separate voices when dialogue lines hear each other. For two references, try strength 1 in **together** or **one take per line, hearing the line before**. The reviewed engine requires one GPU, pinned experts and ComfyUI newer than 0.41.2. Allow enough cache and check the console for fallback warnings. Guided takes can take about twice as long. Keep guidance off if pinning causes memory problems.

### Projects and recovery

**Save project** exports JSON containing the script, references by filename, transcripts and settings. Back up the clips and encoded voices separately. **Open project** accepts project JSON up to 4 MiB and restores those settings on an instance with the matching files. Studio checks clip availability before submission, even if a preview is cached. Use the separate canvas examples to work in the ComfyUI graph editor.

The browser draft and up to 12 recent take entries belong to the same browser profile and ComfyUI address. Use **Restore backup** when a prior draft is available. Selecting it again undoes the restore. Export a copy before clearing browser storage, changing ports or moving to another PC. Reconnecting after a failed check preserves edits made while offline.

Closing or refreshing the page leaves the submitted job running in ComfyUI. Studio can resume checking a stored prompt ID. Remaining takes in a batch stop after a refresh. If submission loses its response, inspect the queue and output folder before retrying. Use ComfyUI’s queue controls to cancel an active job.

## Troubleshooting

### Pinned-memory errors

An allocation such as `torch.empty(..., pin_memory=True)` requests page-locked system RAM. Check where the error occurs before deciding whether to change VRAM settings.

- **If the loader exposes `pin_experts`**, turn off **Pin experts in system memory** in Studio and set voice guidance to 0. Retry the short test. The current engine controls this allocation directly, independently of ComfyUI’s global flag. Unpinning can slow generation and still requires enough system RAM for the model.
- **For older loaders that honor ComfyUI’s global setting**, the original Windows tester succeeded after adding `--disable-pinned-memory` and restarting. This changes the entire ComfyUI instance. Keep existing arguments and remove only the added flag to undo the change.

For the older workaround in [Comfy Desktop](https://docs.comfy.org/installation/desktop/usage/manage#startup-args-tab), open the instance’s **Manage → Startup Args**, append the flag separated by a space and restart. In Portable, append it after `main.py` in your usual GPU launcher. For manual installations, append it to your normal startup command. See [ComfyUI startup flags](https://docs.comfy.org/development/comfyui-server/startup-flags).

### Other problems

| Symptom | What to check |
| --- | --- |
| Missing menu or 404 | Check folder nesting, instance location, startup errors and extension enablement. Restart and hard-refresh the browser. |
| Model or codec unavailable | Check the converted filename, destination and file size. Refresh ComfyUI’s lists and click **Recheck**. Choose the intended model explicitly. |
| Unexpected `line_head.weight` | Update ComfyUI-Drama3 before trying the newer weights. |
| Missing clip or voice | Restore the referenced file, upload the clip again or select the correct saved voice. |
| Transcription fails | Check the ASR selection or type the transcript for every active reference clip. |
| Silent or incomplete take | Check clip boundaries, transcript accuracy, Top K 0, model revision and seed. Try an automatic frame cap on newer engines. |
| GPU memory error during generation | Lower the VRAM cache if the engine can use a smaller cache. Check system RAM independently. |
| RAM near 100% | Close other large applications and consider smaller weights. A larger pagefile cannot create more physical RAM. |
| A take will not play | Check the server, output file and browser codec support. Try the downloaded file in another player. |

**Diagnostics** downloads a summary of supported nodes, controls, formats and connection state. Review the report before sharing it. Project exports, take details and raw logs can contain personal text, paths and filenames. See the [bug report template](.github/ISSUE_TEMPLATE/bug_report.md) for information to include.

## Hardware and models

The [reviewed engine](docs/SOURCES.md) lists ComfyUI 0.40 or newer, an NVIDIA GPU with at least 8 GB VRAM when experts are in RAM, and system RAM that scales with the chosen model. Some features require newer versions. The engine author tested on RTX 4090 and RTX 3090 cards with 188 GB system RAM and simulated smaller VRAM budgets by occupying part of a larger card.

| Converted weights | Model download | Approximate system RAM |
| --- | ---: | ---: |
| [W4A8](https://huggingface.co/PedroMarinhoDev/Drama-3-ComfyUI/blob/main/drama3_w4a8experts_bf16.safetensors) | 24.6 GB | 32 GB |
| [W6A8](https://huggingface.co/PedroMarinhoDev/Drama-3-ComfyUI/blob/main/drama3_w6a8experts_bf16.safetensors) | 32.7 GB | 40 GB |
| [FP8](https://huggingface.co/PedroMarinhoDev/Drama-3-ComfyUI/blob/main/drama3_fp8experts_bf16.safetensors) | 38.6 GB | 48 GB |
| [INT8](https://huggingface.co/PedroMarinhoDev/Drama-3-ComfyUI/blob/main/drama3_int8experts_bf16.safetensors) | 38.7 GB | 48 GB |

Add 1.6 GB for the codec. Optional ASR takes another 1.6 GB for 0.6B or 4.1 GB for 1.7B. Allow space for ComfyUI, its environment, temporary files and recordings. The engine’s 35B parameters still require substantial storage even though only some experts run at each step. This project has no confirmed CPU-only, AMD-only or Apple Silicon inference results.

### Original Windows observation

An earlier version generated a solo take on Comfy Desktop with an RTX 5080 (16 GB VRAM) and 32 GB system RAM. W4A8, experts in RAM and a 1 GB cache still hit a pinned allocation failure until the tester added the older global flag. One screenshot during generation showed 30.5 of 31.1 GB usable system RAM (98%), 12.2 of 16 GB dedicated VRAM and 0.4 GB shared GPU memory in use. The tester reported poor voice resemblance.

This single observation predates v1.1.0. The exact runtime versions and peak usage are unknown. For regular use, 64 GB of RAM is a practical planning target with more headroom for other applications. Large concurrent workloads may benefit from 96–128 GB. These are planning suggestions, and the upstream estimates above remain the baseline.

## Examples and preservation

- [Current canvas example](examples/Drama3-Current.workflow.json) targets the reviewed native Qwen3-ASR setup and advanced audio saver. Replace the two placeholder clips and check the selected W4A8, codec and Qwen3-ASR 0.6B files before queuing. The example saves FLAC. Opening the canvas is optional.
- [Historical workflow](examples/Audio_AI_TTS.workflow.json) and `web/workflow.json` preserve the supplied canvas exactly, including old Qwen widgets, a legacy transcript setting mismatch and placeholder filenames. For new work, start with Studio or the current example.

The frontend uses a small Python route module and plain HTML, JavaScript and CSS. It submits jobs through the existing ComfyUI API. ComfyUI’s generic `/upload/image` endpoint also handles the reference uploads. A remote ComfyUI address sends clips to that server. Some older ASR loaders may fetch model files remotely. Keep private work on a trusted local instance.

[Developer guide](CONTRIBUTING.md) · [Release checks](RELEASE_CHECKS.md) · [Publishing guide](PUBLISHING.md) · [Changelog](CHANGELOG.md) · [Source revisions](docs/SOURCES.md)

## Credits and licenses

**Built with Fish Audio.** [Fish Audio](https://huggingface.co/fishaudio/drama-3) provides Drama 3 and its codec. [PedroMarinhoDev](https://github.com/PedroMarinhoDev/ComfyUI-Drama3) provides the engine and conversions. [Qwen3-ASR](https://github.com/QwenLM/Qwen3-ASR) supports optional speech recognition. [ComfyUI](https://github.com/Comfy-Org/ComfyUI) hosts the interface and runs the nodes.

The [frontend license](LICENSE) is GPL-3.0-or-later. External components and outputs retain their applicable terms. Review the [third-party notices](THIRD_PARTY_NOTICES.md) and linked model licenses before redistribution or commercial use. This independent project has no official affiliation with Fish Audio or ComfyUI.
