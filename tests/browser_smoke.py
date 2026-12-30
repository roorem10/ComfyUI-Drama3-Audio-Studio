"""Optional end-to-end UI checks against a simulated ComfyUI server.

Use Node.js on PATH and Python with Playwright. Install the browser with
python -m playwright install chromium or set CHROMIUM to an executable.
Run with python -B tests/browser_smoke.py. No GPU, model files, real
recordings or running server are required. Every request is intercepted.
"""

import io
import json
import os
from pathlib import Path
import subprocess
from urllib.parse import parse_qs, urlsplit
import wave

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "http://127.0.0.1:8188"
STUDIO = "/drama3-audio-studio"
ASSETS = {"app.js", "studio.js", "graph.js", "style.css", "studio.css"}
SCRIPT = "<|speaker:0|> First line.\n\n<|speaker:1|> Second line."
TRANSCRIPT = "Mock reference transcript."


def silence():
    """A 250 ms mono sample to exercise browser decoding in memory."""
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as audio:
        audio.setparams((1, 2, 16000, 0, "NONE", "not compressed"))
        audio.writeframes(bytes(4000 * 2))
    return buffer.getvalue()


class MockComfy:
    def __init__(self):
        self.schema = json.loads(subprocess.check_output(
            ["node", "-e", "console.log(JSON.stringify(require('./tests/fixtures.cjs').modern()))"],
            cwd=ROOT,
        ))
        self.wav = silence()
        self.uploads = []
        self.jobs = {}
        self.errors = []
        self.offline = False
        self.queued = False
        self.lose_response = False
        self.clip_missing = False

    def handle(self, route):
        request = route.request
        url = urlsplit(request.url)
        path = url.path
        if request.url.startswith(ORIGIN + "/"):
            if path == STUDIO:
                return route.fulfill(path=ROOT / "web/index.html")
            asset = path.removeprefix(STUDIO + "/assets/")
            if asset in ASSETS:
                return route.fulfill(path=ROOT / "web" / asset)
            if path == "/object_info":
                return route.abort() if self.offline else route.fulfill(json=self.schema)
            if path == "/upload/image" and request.method == "POST":
                self.uploads.append(request.post_data_buffer)
                return route.fulfill(json={"name": f"clip{len(self.uploads)}.wav",
                                           "subfolder": "drama3_studio/test"})
            if path == "/view":
                if parse_qs(url.query).get("type") == ["input"]:
                    if self.clip_missing:
                        return route.fulfill(status=404)
                    return route.fulfill(content_type="audio/wav", body=self.wav)
                # Only verify the output link. The mock does not synthesize audio.
                return route.fulfill(status=204)
            if path == "/prompt" and request.method == "POST":
                key = f"job{len(self.jobs) + 1}"
                self.jobs[key] = request.post_data_json["prompt"]
                return route.abort() if self.lose_response else route.fulfill(json={"prompt_id": key})
            if path == "/queue":
                pending = [[0, next(reversed(self.jobs))]] if self.queued else []
                return route.fulfill(json={"queue_pending": pending, "queue_running": []})
            key = path.removeprefix("/history/")
            if key in self.jobs:
                if self.queued:
                    return route.fulfill(json={})
                if "14" in self.jobs[key]:
                    outputs = {"14": {"text": [TRANSCRIPT]}}
                else:
                    fmt = self.jobs[key]["33"]["inputs"]["format"]
                    audio = {"filename": f"{key}.{fmt}", "type": "output", "subfolder": "drama3"}
                    outputs = {"33": {"audio": [audio]}}
                result = {"status": {"completed": True, "status_str": "success"}, "outputs": outputs}
                return route.fulfill(json={key: result})
        self.errors.append(f"Unexpected request {request.method} {request.url}")
        route.abort()


def download_json(page, button):
    with page.expect_download() as download:
        page.locator(button).click()
    return json.loads(download.value.path().read_bytes())


def open_project(page, saved):
    page.locator("#openProject").set_input_files({
        "name": "project.json", "mimeType": "application/json", "buffer": json.dumps(saved).encode()
    })
    expect(page.locator("#script")).to_have_value(saved["text"])


def check_widths(page):
    for width in (1440, 1024, 801, 800, 620, 500, 440, 390, 375, 320):
        page.set_viewport_size({"width": width, "height": 900})
        actual = page.evaluate("document.documentElement.scrollWidth")
        assert actual <= width, f"Horizontal overflow at {width}px ({actual}px)"
    page.set_viewport_size({"width": 1440, "height": 900})


def check_reconnect(page, server):
    """Rechecking a stopped server used to replace offline edits with an older draft."""
    locate = page.locator
    locate("#script").fill("Older text")
    server.offline = True
    locate("#check").click()
    expect(locate("#connection")).to_have_text("ComfyUI unavailable")
    locate("#script").fill(SCRIPT)
    server.offline = False
    locate("#check").click()
    expect(locate("#connection")).to_have_text("ComfyUI connected")
    expect(locate("#script")).to_have_value(SCRIPT)
    page.reload()
    expect(locate("#connection")).to_have_text("ComfyUI connected")
    expect(locate("#script")).to_have_value(SCRIPT)


def check_settings(page, server):
    locate = page.locator
    locate("details.settings summary").click()
    for preset, precision in [("quality", "fp8"), ("balanced", "w6a8"), ("low", "w4a8")]:
        locate(f'[data-preset="{preset}"]').click()
        expect(page.get_by_label("Drama 3 model")).to_have_value(f"drama3_{precision}experts_bf16.safetensors")
    expect(page.get_by_label("Pin experts")).not_to_be_checked()
    expect(page.get_by_label("Transcription model")).to_have_value("qwen3_asr_0.6b_bf16.safetensors")
    expect(locate("#audioFormat option")).to_have_text(["FLAC", "MP3", "OPUS"])
    locate("#randomSeed").uncheck()
    locate("#seed").fill("170")
    check_widths(page)

    # Even populated folders may have no compatible model or codec.
    for node, key, label in [("Drama3Loader", "model_name", "model"),
                             ("Drama3CodecLoader", "codec_name", "codec")]:
        fields = server.schema[node]["input"]["required"]
        original = fields[key]
        fields[key] = [["unrelated.safetensors"]]
        locate("#check").click()
        expect(locate("#notice")).to_contain_text("compatible Drama 3 " + label)
        expect(locate("#generate")).to_be_disabled()
        expect(locate("#generateLine")).to_be_disabled()
        fields[key] = original
        locate("#check").click()
        expect(locate("#generate")).to_be_enabled()
    assert not server.jobs


def check_references(page, server):
    locate = page.locator
    page.get_by_label("Speaker name A").fill("Reader")
    page.get_by_label("Speaker name B").fill("Host")
    expect(locate("#insertB")).to_contain_text("Host")
    for index, letter in enumerate(("A", "B")):
        page.get_by_label(f"Upload Voice {letter} sample").set_input_files({
            "name": f"silent-{letter}.wav", "mimeType": "audio/wav", "buffer": server.wav
        })
        card = locate(f"#voice{index}")
        expect(card.locator(".wave-note")).to_have_text("0.25 seconds · Reference")
        expect(card.locator("canvas")).to_be_visible()
        upload = server.uploads[index]
        assert b'name="image"' in upload and b"drama3_studio/" in upload and server.wav in upload
    first = locate("#voice0")
    # A waveform might be cached even after the file disappears from input/.
    server.clip_missing = True
    locate("#generate").click()
    expect(locate("#status")).to_contain_text("Cannot read the reference")
    assert not server.jobs
    server.clip_missing = False
    first.get_by_role("button", name="Preview transcript").click()
    expect(first.locator("textarea")).to_have_value(TRANSCRIPT)
    assert set(server.jobs["job1"]) == {"4", "10", "11", "14"}
    assert server.jobs["job1"]["14"]["inputs"]["source"] == ["11", 0]
    first.locator("textarea").fill("Edited transcript.")
    first.get_by_label("Save encoded voice").check()
    check_widths(page)


def check_takes(page, server):
    locate = page.locator
    locate("#line").select_option("2")  # The blank line still contributes to the line number.
    expect(locate("#line option:checked")).to_contain_text("Host")
    locate("#generateLine").click()
    expect(locate("#players a")).to_contain_text("job2.flac")
    expect(locate("#outputTitle")).to_contain_text("Line 3")
    expect(locate("#script")).to_have_value(SCRIPT)
    graph = server.jobs["job2"]
    assert graph["30"]["inputs"]["text"] == SCRIPT.splitlines()[-1]
    assert graph["12"]["inputs"]["transcript"] == "Edited transcript."
    assert graph["22"]["inputs"]["transcript"] == ["21", 0]

    locate("#audioFormat").select_option("mp3")
    locate("#batch").select_option("2")
    locate("#generate").click()
    expect(locate("#players a")).to_contain_text("job4.mp3")
    expect(locate("#takes .take")).to_have_count(3)
    for i, key in enumerate(("job3", "job4")):
        graph = server.jobs[key]
        assert graph["30"]["inputs"]["text"] == SCRIPT
        assert graph["30"]["inputs"]["seed"] == 170 + i
        assert ("13" in graph) == (i == 0)
        assert graph["33"]["inputs"]["format.quality"] == "V0"
    rows = locate("#takes .take")
    for i, letter in enumerate(("A", "B")):
        rows.nth(i).get_by_role("button", name=letter, exact=True).click()
    expect(locate("#pair audio")).to_have_count(2)
    for i, name in enumerate(("job4.mp3", "job3.mp3")):
        assert name in locate("#pair audio").nth(i).get_attribute("src")
    check_widths(page)
    locate("#clearPair").click()
    expect(locate("#pair audio")).to_have_count(0)
    report = download_json(page, "#diagnostics")
    assert report["connected"] and report["nodes"]["Drama3Loader"]
    for private_text in ("First line.", "Reader", "Edited transcript.", "clip1.wav", "job4", "safetensors"):
        assert private_text not in json.dumps(report)


def check_projects(page, server):
    locate = page.locator
    locate("#one").click()
    locate("#script").fill("Solo text")
    locate("#audioFormat").select_option("flac")
    voice = locate("#voice0")
    voice.get_by_label("Voice source").select_option("saved")
    saved = voice.get_by_role("combobox", name="Saved voice", exact=True)
    expect(saved).to_have_value("")
    names = server.schema["Drama3LoadVoice"]["input"]["required"]["voice"][0]
    selected = names[1]
    saved.select_option(selected)
    project = download_json(page, "#saveProject")
    assert project["voices"][0]["saved"] == selected
    locate("#script").fill("Keep this draft")
    open_project(page, project)
    expect(saved).to_have_value(selected)
    locate("#restore").click()
    expect(locate("#script")).to_have_value("Keep this draft")
    locate("#restore").click()
    expect(locate("#script")).to_have_value("Solo text")

    # Simulate moving the project to an instance with a single, different voice.
    names.remove(selected)
    page.reload()
    expect(locate("#connection")).to_have_text("ComfyUI connected")
    expect(saved).to_have_value(selected)
    locate("#script").fill("Another draft")
    open_project(page, project)
    expect(voice.locator("p.warn")).to_contain_text("saved voice is missing")
    expect(saved).to_have_value(selected)
    before = len(server.jobs)
    locate("#generate").click()
    expect(locate("#status")).to_contain_text("Choose a saved voice")
    assert len(server.jobs) == before
    saved.select_option(names[0])
    expect(voice.locator("p.warn")).to_have_count(0)


def check_recovery(page, server):
    locate = page.locator
    page.set_viewport_size({"width": 375, "height": 812})
    server.queued = True
    locate("#batch").select_option("2")
    locate("#generate").click()
    expect(locate("#takeStatus")).to_have_text("QUEUED")
    expect(locate("#generate")).to_be_disabled()
    assert server.jobs["job5"]["12"]["inputs"]["voice"] == "voice_a_00001.safetensors"
    server.queued = False
    page.reload()
    expect(locate("#players a")).to_contain_text("job5.flac")
    expect(locate("#generate")).to_be_enabled()
    assert len(server.jobs) == 5, "Refreshing must not submit the rest of the batch"

    server.lose_response = True
    locate("#generate").click()
    expect(locate("#status")).to_contain_text("response was lost")
    expect(locate("#generate")).to_be_disabled()
    server.queued = True
    locate("#resume").click()
    expect(locate("#status")).to_contain_text("active jobs")
    expect(locate("#generate")).to_be_disabled()
    server.queued = False
    locate("#resume").click()
    expect(locate("#generate")).to_be_enabled()
    assert len(server.jobs) == 6, "An ambiguous submission must not be repeated"

    # Stop after this take must not interrupt the running job or submit job8.
    server.lose_response = False
    server.queued = True
    locate("#audioFormat").select_option("opus")
    locate("#batch").select_option("3")
    locate("#generate").click()
    expect(locate("#takeStatus")).to_have_text("QUEUED")
    locate("#stop").click()
    server.queued = False
    expect(locate("#players a")).to_contain_text("job7.opus", timeout=8000)
    expect(locate("#generate")).to_be_enabled()
    assert server.jobs["job7"]["33"]["inputs"]["format.quality"] == "128k"
    assert len(server.jobs) == 7, "The rest of a stopped batch must be discarded"


def main():
    server = MockComfy()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM"))
        page = browser.new_page(viewport={"width": 1440, "height": 900}, service_workers="block")
        page.on("pageerror", lambda err: server.errors.append(str(err)))
        page.route("**/*", server.handle)
        page.set_default_timeout(8000)
        page.goto(ORIGIN + STUDIO)
        expect(page.locator("#connection")).to_have_text("ComfyUI connected")
        for check in (check_reconnect, check_settings, check_references, check_takes,
                      check_projects, check_recovery):
            check(page, server)
            assert not server.errors, server.errors
            print(f"Passed {check.__name__}")
        browser.close()


if __name__ == "__main__":
    main()
