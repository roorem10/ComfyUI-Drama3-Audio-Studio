# Reviewed sources and versions

The v1.1.0 source review dates to December 30, 2026. [UPSTREAM_VERSIONS.json](UPSTREAM_VERSIONS.json) records the revisions. The records identify the code and model listings used to write this guide. The original Windows installation's exact engine, ComfyUI and PyTorch versions remain unknown.

## Engine

- [ComfyUI-Drama3 source ZIP for cb44d7c](https://github.com/PedroMarinhoDev/ComfyUI-Drama3/archive/cb44d7cbbe80f51611153579df58da69ee9dc01f.zip) contains the engine reviewed for v1.1.0.
- The [engine README](https://github.com/PedroMarinhoDev/ComfyUI-Drama3/blob/cb44d7cbbe80f51611153579df58da69ee9dc01f/README.md) describes model updates, file sizes, sample workflows and troubleshooting. Update the engine before switching to the weights dated October 29, 2026.
- The [reference](https://github.com/PedroMarinhoDev/ComfyUI-Drama3/blob/cb44d7cbbe80f51611153579df58da69ee9dc01f/docs/REFERENCE.md) documents measured hardware, simulated VRAM limits, expert caching, guidance and frame budgets. The benchmarks belong to the engine maintainer.
- The [loader](https://github.com/PedroMarinhoDev/ComfyUI-Drama3/blob/cb44d7cbbe80f51611153579df58da69ee9dc01f/nodes.py#L74-L113) uses its own `pin_experts` setting even when ComfyUI starts with `--disable-pinned-memory`. The [generator](https://github.com/PedroMarinhoDev/ComfyUI-Drama3/blob/cb44d7cbbe80f51611153579df58da69ee9dc01f/nodes.py#L260-L324) defines the automatic frame cap and dialogue guidance controls.
- The [transcription implementation](https://github.com/PedroMarinhoDev/ComfyUI-Drama3/blob/cb44d7cbbe80f51611153579df58da69ee9dc01f/qwen3_asr/asr.py#L175-L182) rejects the forced aligner as a transcription model.

### Earlier engine

The October 21 guide reviewed [67a733a](https://github.com/PedroMarinhoDev/ComfyUI-Drama3/archive/67a733a96890637dc27b1914974ad00c569405fb.zip). Its [offload code](https://github.com/PedroMarinhoDev/ComfyUI-Drama3/blob/67a733a96890637dc27b1914974ad00c569405fb/drama3/offload.py) consulted ComfyUI's global pinned-memory setting. The original tester reported that changing that setting allowed a solo take on Windows, with poor voice resemblance. The screenshot in the README and the single memory reading come from this older session. They describe one run, with no peak memory measurement or listening comparison for v1.1.0.

## Host application

The [ComfyUI revision b123640](https://github.com/Comfy-Org/ComfyUI/tree/b1236404b5548be324833da7504bf4152eface82) supplies the reference definitions for [SaveAudioAdvanced and the older audio savers](https://github.com/Comfy-Org/ComfyUI/blob/b1236404b5548be324833da7504bf4152eface82/comfy_extras/nodes_audio.py#L198-L333) and [PreviewAny](https://github.com/Comfy-Org/ComfyUI/blob/b1236404b5548be324833da7504bf4152eface82/comfy_extras/nodes_preview_any.py). Studio checks the nodes each installation actually exposes.

- [Windows Desktop installation](https://docs.comfy.org/installation/desktop/windows)
- [Windows Portable installation](https://docs.comfy.org/installation/comfyui_portable_windows)
- [Manual installation](https://docs.comfy.org/installation/manual_install)
- [Desktop Startup Args](https://docs.comfy.org/installation/desktop/usage/manage#startup-args-tab)
- [ComfyUI startup flags](https://docs.comfy.org/development/comfyui-server/startup-flags)
- [Extension menu registration](https://docs.comfy.org/custom-nodes/js/javascript_topbar_menu)
- [PyTorch on pinned host memory](https://docs.pytorch.org/docs/stable/notes/cuda.html#use-pinned-memory-buffers)

## Models

The node author's [converted model listing at 28eee7f](https://huggingface.co/PedroMarinhoDev/Drama-3-ComfyUI/tree/28eee7f3ef71d7104de710ef956ecbaf793819f6) includes the October 29 weights, the codec and a separate `v1` directory for older models. The [earlier listing](https://huggingface.co/PedroMarinhoDev/Drama-3-ComfyUI/tree/681e2fae64af1f12e64b9c19c82930a5f3bba1a4) is preserved for comparison. Record the revision along with the filename when reproducing a run, since different weights can share a filename.

The October inventory also records [converted Qwen3-ASR](https://huggingface.co/PedroMarinhoDev/Qwen3-ASR-ComfyUI/tree/6ad8c9be026925839479a8d97749068a4202fbe9) and [Fish Audio's original model](https://huggingface.co/fishaudio/drama-3/tree/b2b5ee998034b2975720906c815e7fb0e9f007bd). Use the converted weights with this engine. See [third-party notices](../THIRD_PARTY_NOTICES.md) for attribution and licenses.

The model inventory describes filenames and upstream revisions only. The Studio ZIP and its checksums cover the frontend package. External model weights, recordings and engine code remain separate.
