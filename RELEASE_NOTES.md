# Drama 3 Audio Studio v1.1.0

Generate a full scene or retry a single line, make up to four takes and compare two of them. Name the speakers, check the clip duration and waveform, and edit a Qwen3-ASR transcript before recording.

This version adds Low memory, Balanced and Quality presets, per-model expert pinning, automatic frame limits and dialogue voice guidance on supported engines. Output formats include FLAC, MP3 and Opus where ComfyUI supports them. Older audio saver nodes remain supported.

The Studio protects offline edits during reconnection, offers draft recovery and checks for missing voices and models before generation. It also includes downloadable diagnostics and a current canvas example alongside the original workflow.

## Install or upgrade

1. Download **Drama3_Audio_Studio-v1.1.0.zip** and **SHA256SUMS.txt**. Verify the archive hash, then extract the ZIP.
2. Stop ComfyUI. Back up any existing Studio folder outside `custom_nodes`. Place the extracted `drama3_audio_studio` folder directly inside `custom_nodes`.
3. Install or update [ComfyUI-Drama3](https://github.com/PedroMarinhoDev/ComfyUI-Drama3) before loading the newer weights. Follow the [installation and hardware guide](https://github.com/roorem10/ComfyUI-Drama3-Audio-Studio/blob/v1.1.0/README.md) for the model and codec.
4. Restart ComfyUI, refresh the browser and choose **Open Audio Studio** from the **Extensions** menu.

The current engine controls expert memory pinning with `pin_experts`. On a memory-constrained machine, start with the W4 model, a single short take and a typed transcript. The original 32 GB Windows test predates this release. The package includes no weights or reference recordings.

Built with Fish Audio. Frontend license GPL-3.0-or-later. External engine and model terms apply separately.
