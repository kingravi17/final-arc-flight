"""Offline-only simulations. No API credentials or Kaggle network required."""
from contextlib import redirect_stdout
from io import StringIO
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from types import SimpleNamespace as NS
from unittest import TestCase,main
from unittest.mock import Mock,patch

from PIL import Image
import kaggle40 as k
import stage38


class Fake:
    user='arc_test'
    previous=None
    current=None
    version=0
    uploads=0
    submits=0
    result='COMPLETE'
    sabotage=None

    def dataset(self):
        return self.current

    def kernel(self):
        return self.previous

    def dataset_status(self):
        return {'status':'ready','current_version_number':self.current.current_version_number}

    def upload(self,path,first,digest):
        self.uploads+=1
        self.uploaded={p.name for p in path.iterdir()}
        d=json.loads((path/'dataset-metadata.json').read_bytes())
        self.manifest=d
        self.stage=(path/'stage38.json').read_bytes()
        self.current=NS(is_private=True,title=d['title'],ref=d['id'],subtitle=d['subtitle'],
                        current_version_number=1 if first else self.current.current_version_number+1)

    def submit(self,path):
        self.submits+=1
        self.version+=1
        self.script=(path/'gpu40.py').read_text(encoding='utf-8')
        self.options=json.loads((path/'kernel-metadata.json').read_bytes())
        meta=NS(title=self.options['title'],ref=self.options['id'],is_private=self.options['is_private'],
                enable_internet=self.options['enable_internet'],current_version_number=self.version)
        self.previous=NS(metadata=meta,blob=NS(source=self.script))
        return self.version

    def status(self,version):
        assert version==self.version
        return self.result

    def output(self,version,dest):
        assert version==self.version
        info=json.loads(self.stage)
        img=info['imagery']
        report={name:info[name] for name in ('date','airport','draw','runway')}
        licence=json.loads((stage38.PUBLIC/'detail38.json').read_bytes())['sites'][info['airport']]
        report.update(version=40,gpu=True,device='cuda:0',deviceName='Tesla T4',cuda='12',peakCudaBytes=64,
                      brokerSha256=k.identity(k.sha(self.stage),k.program()),mapLicense='https://opendatacommons.org/licenses/odbl/1-0/',
                      metrics={'buildings':licence['count']},preview={'roofPixels':20,'wallPixels':10},
                      stageSha256=k.sha(self.stage),sourceSha256=img['sha256'],sourceLegal=img['legal'],
                      grid={key:img[key] for key in ('lat','lon','ang','spanMetres','pixels')},
                      credits=[img['credit'],'© OpenStreetMap contributors','OurAirports','CDLA Permissive 2.0'],
                      files={},bytes={})
        for name,size in k.OUTPUT.items():
            Image.new('RGB',size,'#ac824a').save(dest/name,'WEBP',lossless=True)
            raw=(dest/name).read_bytes()
            report['files'][name]=k.sha(raw)
            report['bytes'][name]=len(raw)
        if self.sabotage:
            self.sabotage(report,dest)
        k.metadata(dest/k.REPORT,report)


class Offline(TestCase):
    def setUp(self):
        tmp=TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name).resolve()
        self.stage=self.prepare('HYD','09R','2026-12-29')
        self.output=self.root/'render'
        self.remote=Fake()
        p=patch.object(k.time,'sleep')
        p.start()
        self.addCleanup(p.stop)
        # Do not change platform paths. Remote adapters below are always fakes.
        p=patch.object(k,'Kaggle',side_effect=AssertionError('Unexpected live SDK call'))
        self.adapter=p.start()
        self.addCleanup(p.stop)

    def prepare(self,code,runway,date):
        with redirect_stdout(StringIO()):
            stage38.stage(dict(airport=code,runway=runway,date=date,draw=123),self.root)
        return self.root/'stage'/date

    def test_wrapped_not_found_does_not_hide_permission_failures(self):
        def missing():
            error=RuntimeError('test')
            error.response=NS(status_code=status,json=lambda:{'code':404})
            raise error
        status=200
        self.assertIsNone(k.lookup(missing,missing=True))
        for status in (401,403):
            with self.assertRaises(RuntimeError):
                k.lookup(missing,missing=True)

    def test_upload_allowlist_and_versioned_reuse(self):
        (self.stage/'private.log').write_text('should not be sent')
        first=k.run(self.stage,self.output,self.remote)
        self.assertEqual(first['airport'],'HYD')
        self.assertEqual(self.remote.uploaded,{'stage38.json','detail38.json','detail38-HYD.js',
                         'aerial38-HYD.webp','dataset-metadata.json',k.TERMS})
        self.assertIn('ODbL 1.0',self.remote.manifest['description'])
        self.assertTrue(self.remote.options['is_private'])
        self.assertFalse(self.remote.options['enable_internet'])
        self.assertEqual(self.remote.options['machine_shape'],'NvidiaTeslaT4')
        self.assertEqual(self.remote.options['dataset_sources'],[f'arc_test/{k.DATA}'])
        self.assertEqual(self.remote.current.current_version_number,1)
        self.assertIn('--require-gpu',self.remote.script)
        self.assertIn('--out=/kaggle/working',self.remote.script)
        self.assertNotIn('KAGGLE_API_TOKEN',self.remote.script)
        self.assertIn(first['stageSha256'],self.remote.script)
        self.assertEqual(set(p.name for p in self.output.iterdir()),{k.REPORT,*k.OUTPUT})
        k.run(self.stage,self.output,self.remote)
        k.run(self.stage,self.root/'reuse',self.remote)
        self.assertEqual((self.remote.uploads,self.remote.submits),(1,1))
        second=self.prepare('ZRH','16','2026-12-31')
        k.run(second,self.root/'new',self.remote)
        self.assertNotIn('detail38-ZRH.webp',self.remote.uploaded)
        self.assertNotIn(k.TERMS,self.remote.uploaded)
        self.assertEqual(self.remote.options['dataset_sources'],[f'arc_test/{k.DATA}'])
        self.assertEqual(self.remote.current.current_version_number,2)
        self.assertEqual((self.remote.uploads,self.remote.submits),(2,2))

    def test_stale_cpu_tampered_or_unexpected_outputs(self):
        for key,update in [('digest',lambda r,p:r.update(stageSha256='0'*64)),
                           ('oldworker',lambda r,p:r.update(brokerSha256='0'*64)),
                           ('cpu',lambda r,p:r.update(gpu=False)),
                           ('script',lambda r,p:(p/'bad.py').write_text('no')),
                           ('bytes',lambda r,p:(p/'ground.webp').write_bytes(b'wrong')),
                           ('credits',lambda r,p:r.update(credits=[]))]:
            with self.subTest(key=key):
                self.remote.sabotage=update
                with self.assertRaises(k.Rejected):
                    k.run(self.stage,self.output,self.remote)
                self.assertFalse(self.output.exists())
        self.assertEqual(self.remote.submits,1)

    def test_busy_or_error_does_not_resubmit(self):
        self.remote.result='RUNNING'
        with self.assertRaises(k.Rejected):
            k.run(self.stage,self.output,self.remote)
        self.remote.result='ERROR'
        with self.assertRaises(k.Rejected):
            k.run(self.stage,self.output,self.remote)
        self.assertEqual((self.remote.submits,self.remote.uploads),(1,1))

    def test_public_or_foreign_objects_refused(self):
        self.remote.current=NS(is_private=False)
        with self.assertRaises(k.Rejected):
            k.run(self.stage,self.output,self.remote)
        self.remote.previous=NS(metadata=NS(is_private=False),blob=NS(source=''))
        with self.assertRaises(k.Rejected):
            k.run(self.stage,self.output,self.remote)
        self.assertEqual((self.remote.submits,self.remote.uploads),(0,0))

    def test_corrupt_input_not_sent(self):
        (self.stage/'detail38.json').write_text('{}')
        with self.assertRaises(ValueError):
            k.run(self.stage,self.output,self.remote)
        self.assertEqual(self.remote.uploads,0)

    def test_missing_token_stops_before_import(self):
        with patch.dict(k.os.environ,{},clear=True),patch.object(k.sys,'argv',['kaggle40.py','--stage=a','--out=b']):
            with self.assertRaises(SystemExit):
                k.main()
        self.adapter.assert_not_called()

    def test_owned_inventory_before_read(self):
        live=object.__new__(RealAdapter)
        live.api=Mock()
        live.user='testuser'
        live.api.kernels_list.return_value=NS(kernels=[NS(ref='other/'+k.KERNEL)])
        live.api.dataset_list.return_value=[]
        self.assertIsNone(live.kernel())
        self.assertIsNone(live.dataset())
        live.api.kernels_list.assert_called_with(mine=True,page=1,page_size=20)
        live.api.kernels_list.side_effect=[NS(kernels=[NS(ref='testuser/a')]*20),
                                         NS(kernels=[NS(ref='testuser/'+k.KERNEL)])]
        self.assertTrue(live._exists(k.KERNEL))
        live.api.dataset_list.side_effect=PermissionError()
        with self.assertRaises(PermissionError):
            live.dataset()

    def test_explicit_resume_cannot_submit_or_accept_a_different_stage(self):
        k.run(self.stage,self.output,self.remote)
        report=k.run(self.stage,self.root/'resume',self.remote,resume=1)
        self.assertTrue(report['gpu'])
        self.assertEqual(self.remote.submits,1)
        self.assertEqual(self.remote.uploads,1)
        with self.assertRaises(k.Rejected):
            k.run(self.stage,self.root/'bad',self.remote,resume=0)
        self.assertEqual(self.remote.submits,1)

    def test_cli_adapter_pins_and_output_filter(self):
        with patch.object(k,'Kaggle',RealAdapter):
            live=object.__new__(k.Kaggle)
            live.api=Mock()
            live.user='arc_test'
            live.api.kernels_output.return_value=([],None)
            live.output(4,self.output)
            args,kwargs=live.api.kernels_output.call_args
            self.assertEqual(args[0],f'arc_test/{k.KERNEL}/4')
            self.assertEqual(kwargs['page_token'],'')
            for filename in ['../ground.webp','ab/preview.webp','gpu40.json.bad','worker.py','output.log']:
                self.assertIsNone(re.search(kwargs['file_pattern'],filename))
            for filename in [*k.OUTPUT,k.REPORT]:
                self.assertIsNotNone(re.search(kwargs['file_pattern'],filename))
            live.api.kernels_push.return_value=NS(error=None,invalid_dataset_sources=[],version_number=5)
            self.assertEqual(live.submit(self.root),5)
            self.assertEqual(live.api.kernels_push.call_args.kwargs['acc'],'NvidiaTeslaT4')
            self.assertEqual(live.api.kernels_push.call_args.kwargs['timeout'],'600')
            live.api.dataset_create_new.return_value=NS(error=None,status='ok')
            live.upload(self.root,True,'abc')
            self.assertFalse(live.api.dataset_create_new.call_args.kwargs['public'])
            self.assertFalse(live.api.dataset_create_new.call_args.kwargs['convert_to_csv'])


RealAdapter=k.Kaggle

if __name__=='__main__':
    main()
