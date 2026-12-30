"""HTTP integration checks for our real add-on with only ComfyUI's registry stubbed."""
import importlib.util
import re
import sys
import types
import unittest
from pathlib import Path
from aiohttp import web
from aiohttp.test_utils import TestClient, TestServer

ROOT = Path(__file__).resolve().parents[1]
PAGE = '/drama3-audio-studio'
ASSETS = PAGE + '/assets/'
PUBLIC = {'style.css', 'studio.css', 'studio.js', 'app.js', 'graph.js', 'workflow.json'}


class RoutesTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.original = sys.modules.get('server')
        self.routes = web.RouteTableDef()
        stub = types.ModuleType('server')
        stub.PromptServer = types.SimpleNamespace(instance=types.SimpleNamespace(routes=self.routes))
        sys.modules['server'] = stub
        self.addCleanup(self.restore_server)
        spec = importlib.util.spec_from_file_location('test_studio', ROOT / '__init__.py')
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        app = web.Application()
        app.add_routes(self.routes)
        self.client = TestClient(TestServer(app))
        self.addAsyncCleanup(self.client.close)
        await self.client.start_server()

    def restore_server(self):
        if self.original is None:
            sys.modules.pop('server', None)
        else:
            sys.modules['server'] = self.original

    async def test_page_and_slash_alias(self):
        for path in (PAGE, PAGE + '/'):
            response = await self.client.get(path)
            self.assertEqual(response.status, 200)
            self.assertIn('Give your story a voice', await response.text())
            self.assertEqual(response.headers['Cache-Control'], 'no-cache')

    async def test_page_references_every_script_and_stylesheet(self):
        page = await self.client.get(PAGE + '/')
        links = re.findall(r'''(?:src|href)=["']([^"']+)''', await page.text())
        assets = {url.split('?', 1)[0] for url in links if url.startswith(ASSETS)}
        self.assertEqual(assets, {ASSETS + name for name in PUBLIC if name.endswith(('.js', '.css'))})

    async def test_every_shipped_asset(self):
        for name in sorted(PUBLIC):
            with self.subTest(name=name):
                response = await self.client.get(ASSETS + name + '?v=1.1.0')
                self.assertEqual(response.status, 200)
                self.assertEqual(response.headers['Cache-Control'], 'no-cache')
                data = await response.read()
                self.assertGreater(len(data), 100)
                self.assertEqual(data, (ROOT / 'web' / name).read_bytes())

    async def test_arbitrary_files_cannot_be_read(self):
        for name in ['__init__.py', 'secret.txt', '..%2f__init__.py', 'index.html',
                     'studio.js.bak', 'RELEASE_MANIFEST.json', '..%5cREADME.md']:
            with self.subTest(name=name):
                response = await self.client.get(ASSETS + name)
                self.assertEqual(response.status, 404)

    async def test_no_upload_or_generation_endpoint_added(self):
        for path in (PAGE, ASSETS + 'studio.js'):
            response = await self.client.post(path)
            self.assertEqual(response.status, 405)

    async def test_historical_workflow_remains_available(self):
        response = await self.client.get(ASSETS + 'workflow.json')
        self.assertEqual(await response.read(), (ROOT / 'examples/Audio_AI_TTS.workflow.json').read_bytes())


if __name__ == '__main__':
    unittest.main()
