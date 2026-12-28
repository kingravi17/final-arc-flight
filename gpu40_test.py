"""Run with python -B -m unittest gpu40_test from the project root."""
import json
from pathlib import Path
import shutil
import tempfile
import unittest

from PIL import Image
import numpy as np

import gpu40


class OfflineRendering(unittest.TestCase):
    def setUp(self):
        root = Path(__file__).resolve().parent/'public'
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.stage = Path(folder.name)/'stage'
        self.stage.mkdir()
        self.out = self.stage.parent/'render'
        files = {}
        for name in ('aerial38-HYD.webp', 'detail38-HYD.js'):
            source = root/name
            shutil.copyfile(source, self.stage/name)
            files[name] = gpu40.sha(source.read_bytes())
        images = json.loads((root/'aerial38.json').read_text(encoding='utf-8'))
        geo = json.loads((self.stage/'detail38-HYD.js').read_bytes()[len(b'export default '):])
        stage = dict(airport='HYD', date='2026-12-29', draw=1267313832, runway='09R',
                     alignment=geo['source']['alignment'], ready=True, files=files,
                     imagery=dict(images['sites']['HYD'], spanMetres=images['spanMetres'],
                                  legal=images['legal']))
        (self.stage/'stage38.json').write_text(json.dumps(stage), encoding='utf-8')

    def test_grid_and_repeatability(self):
        original = self.stage/'aerial38-HYD.webp'
        first = gpu40.render(self.stage, self.out, cpu=True)
        second = gpu40.render(self.stage, self.out, cpu=True)
        self.assertEqual(first['files'], second['files'])
        self.assertEqual(first['sourceSha256'], gpu40.sha(original.read_bytes()))
        self.assertFalse(first['gpu'])
        self.assertEqual(first['device'], 'cpu')
        self.assertEqual(first['grid']['spanMetres'], 15360)
        self.assertGreater(first['metrics']['peakOcclusion'], 0)
        self.assertGreater(first['preview']['wallPixels'], 0)
        self.assertGreater(first['preview']['roofPixels'], 0)
        for name, size in [('ground.webp',(1536,1536)), ('preview.webp',(1280,720))]:
            path = self.out/name
            self.assertEqual(first['files'][name], gpu40.sha(path.read_bytes()))
            with Image.open(path) as im:
                self.assertEqual(im.size,size)
        with Image.open(original) as a, Image.open(self.out/'ground.webp') as b:
            sample = np.asarray(a.convert('L'),dtype=np.float32)[::4,::4]
            result = np.asarray(b.convert('L'),dtype=np.float32)
            # No pixel shift. The original luminance fits the same pixel
            # coordinates substantially better than any one-pixel offset.
            error = np.abs(sample-result[::4,::4]).mean()
            self.assertGreater(error,0)
            self.assertLess(error,6)
            for axis in (0,1):
                for offset in (-1,1):
                    shifted = np.roll(result,offset,axis=axis)[::4,::4]
                    self.assertLess(error,np.abs(sample-shifted).mean())

    def test_reject_tamper(self):
        path = self.stage/'detail38-HYD.js'
        path.write_bytes(path.read_bytes()+b'\n')
        with self.assertRaisesRegex(ValueError, 'checksum'):
            gpu40.render(self.stage, self.out, cpu=True)
        self.assertFalse(self.out.exists())

    def test_gpu_required(self):
        if gpu40.torch.cuda.is_available():
            report = gpu40.render(self.stage, self.out, require_gpu=True)
            self.assertTrue(report['gpu'])
            self.assertGreater(report['peakCudaBytes'],0)
        else:
            with self.assertRaisesRegex(RuntimeError, 'CUDA required'):
                gpu40.render(self.stage, self.out, require_gpu=True)
            self.assertFalse(self.out.exists())

    def test_tagged_and_estimated_heights(self):
        self.assertEqual(gpu40.height([400,11.7]),11.7)
        self.assertEqual(gpu40.height([10000,0]),20)
        self.assertEqual(gpu40.height([20,0]),3.8)


if __name__ == '__main__':
    unittest.main()

