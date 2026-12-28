"""Offline checks. Set RUNWAYS38 to a cached OurAirports table for the 36-site audit."""
from pathlib import Path
import csv
import os
import json
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import stage38 as s
import detail38 as d


class StageTests(unittest.TestCase):
    def setUp(self):
        self.work = TemporaryDirectory()
        self.base = Path(self.work.name).resolve()
        self.addCleanup(self.work.cleanup)
        self.flights = [dict(date='2026-12-'+str(day),airport=code,runway=runway,draw=day)
                        for day,(code,(_,runway)) in enumerate(d.SITES.items(),29)]
        self.report = dict(status='ready for UTC rotation',action='prepare',utc='2026-12-28',flights=self.flights)

    def test_same_input_on_a_fresh_runner(self):
        raw_iter = Path.iterdir
        flight = s.flight_for(self.report,'2026-12-30')
        with patch.object(Path,'iterdir',lambda p:iter(sorted(raw_iter(p),reverse=True))):
            s.stage(flight,self.base/'first')
        with patch.object(Path,'iterdir',lambda p:iter(sorted(raw_iter(p)))):
            s.stage(flight,self.base/'second')
        a = self.base/'first'/'stage'/flight['date']
        b = self.base/'second'/'stage'/flight['date']
        self.assertEqual((a/'stage38.json').read_bytes(),(b/'stage38.json').read_bytes())
        self.assertNotIn(b'\r',(b/'stage38.json').read_bytes())
        self.assertNotIn(b'\r',(b/'detail38.json').read_bytes())

    def test_report_scope(self):
        self.assertEqual(s.flight_for(self.report,'2026-12-29')['airport'],'HYD')
        for date in ('2026-12-28','2027-01-01','../HYD'):
            with self.assertRaises(ValueError):
                s.flight_for(self.report,date)
        for key,v in [('draw',0),('draw',True),('airport','../'),('runway','8')]:
            with self.assertRaises(ValueError):
                row=dict(self.flights[0],**{key:v})
                s.flight_for(dict(self.report,flights=[row,*self.flights[1:]]),row['date'])

    def test_runner_cli_and_reuse(self):
        root=self.base/'job one'
        root.mkdir()
        (root/'next-three.json').write_text(json.dumps(self.report))
        cmd=[sys.executable,'-B',str(d.ROOT/'stage38.py'),'2026-12-29','--base-dir='+str(root)]
        env={**os.environ,'RUNNER_TEMP':str(self.base)}
        for args in ([],['--verify-only']):
            result=subprocess.run([*cmd,*args],env=env,capture_output=True,text=True)
            self.assertEqual(result.returncode,0,result.stderr)
        self.assertTrue((root/'stage'/'2026-12-29'/'stage38.json').is_file())
        self.assertTrue((root/'cache').is_dir())
        self.assertFalse((root/'public').exists())

    def test_runner_boundaries(self):
        with patch.dict(os.environ,RUNNER_TEMP=str(self.base)):
            self.assertEqual(s.scratch_base(self.base/'job'),self.base/'job')
            for path in (self.base,self.base.parent/'outside',Path('relative'),self.base/'job'/'..'/'exit',d.ROOT):
                with self.assertRaises(ValueError):
                    s.scratch_base(path)
            linked=self.base/'linked'
            try:
                linked.symlink_to(d.ROOT,target_is_directory=True)
            except OSError:
                # Developer Mode is optional on Windows.
                return
            with self.assertRaises(ValueError):
                s.scratch_base(linked/'other')
        with patch.dict(os.environ,RUNNER_TEMP=''):
            self.assertEqual(s.scratch_base(self.base),self.base)

    def test_runner_rejects_unsafe_restore(self):
        with patch.object(Path,'is_symlink',return_value=True):
            with self.assertRaises(ValueError):
                s.download(self.base/'untrusted.csv',lambda p:p.write_bytes(b'data'),lambda p:True,14)

    def test_no_network_bundles_and_tamper_protection(self):
        with patch.object(d,'get',side_effect=AssertionError('unexpected download')):
            for flight in self.flights:
                result=s.stage(flight,self.base)
                self.assertTrue(result['copiedPublished'])
                self.assertEqual('inset'in result,flight['airport'] in ('SFO','ZRH'))
                self.assertEqual(s.stage(flight,self.base,True),result)
                with self.assertRaises(ValueError):
                    s.stage(dict(flight,draw=92),self.base)
                path=self.base/'stage'/flight['date']/result['imagery']['asset']
                path.write_bytes(b'bad')
                with self.assertRaises(ValueError):
                    s.stage(flight,self.base)
                self.assertEqual(path.read_bytes(),b'bad')

    def test_no_partial_stage(self):
        with patch.object(s,'assemble',side_effect=ValueError('invalid data')):
            with self.assertRaises(ValueError):
                s.stage(self.flights[0],self.base)
        self.assertFalse(list((self.base/'stage').iterdir()))

    def test_checked_cache_and_outage(self):
        path=self.base/'sample.dat'
        valid=lambda p:p.read_bytes()==b'ok'
        loader=lambda p:p.write_bytes(b'ok')
        def outage(_):
            raise OSError('offline')
        s.download(path,loader,valid,15)
        s.download(path,outage,valid,15)
        s.download(path,outage,valid,0)
        path.write_bytes(b'corrupt')
        with self.assertRaises(OSError):
            s.download(path,outage,valid,15)
        s.download(path,loader,valid,15)
        self.assertTrue(valid(path))

    def test_bundle_promotion_keeps_image_and_record_together(self):
        path=self.base/'image.json'
        def save(temp):
            (temp.parent/'image.webp').write_bytes(b'new')
            temp.write_text('new')
        def ok(temp):
            return temp.read_bytes()==(temp.parent/'image.webp').read_bytes()
        s.download(path,save,ok,10,('image.webp',))
        self.assertTrue(ok(path))
        with patch.object(s,'read') as called:
            s.download(path,called,ok,10,('image.webp',))
            called.assert_not_called()

    def test_retry_transient_download(self):
        from io import BytesIO
        source=BytesIO(b'fresh')
        source.headers={'Content-Length':'5'}
        with patch.object(d.urllib.request,'urlopen',side_effect=[TimeoutError(),source]) as req, patch.object(d.time,'sleep'):
            self.assertEqual(d.get(d.RW),b'fresh')
            self.assertEqual(req.call_count,2)

    def test_archive_retry_after_cloudy_scene(self):
        import types
        samples=[]
        def search(url):
            archive='%3A+8' in url
            scene='S2C_43PCT_20260212_0_L2A' if archive else 'S2A_43PCT_20261212_0_L2A'
            return json.dumps({'features':[{'id':scene,'bbox':[73,15,74,16],
                             'properties':{'eo:cloud_cover':1}}]}).encode()
        def project(code,point,out,options):
            samples.append(options[0][1])
            if len(samples)==1:
                raise ValueError('Cloud over runway')
            photo=out/'aerial38-GOI.webp'
            photo.write_bytes(b'test image')
            return {**point,'asset':photo.name,'sha256':s.sha(photo),'coverage':1,
                    'clearFraction':1,'approachClearFraction':1}
        folder=self.base/'out'
        folder.mkdir()
        with patch.dict(sys.modules,aerial38=types.SimpleNamespace(project_registered=project)), patch.object(d,'get',search):
            s.sentinel('GOI',d.ref('GOI'),folder,self.base)
        self.assertEqual(samples,['S2A_43PCT_20261212_0_L2A','S2C_43PCT_20260212_0_L2A'])

    def test_runway_alignment(self):
        segment,overlap=d.compare_osm([[(31,49),(31,310)],[(31,310),(27,3585)]],3458,45,0)
        self.assertEqual(segment,(31,49))
        self.assertGreater(overlap,.98)
        with self.assertRaises(ValueError):
            d.compare_osm([('07R/25L',[(21,2626),(-87,-143)])],2755,45,0,'07L')
        pt,share=d.compare_osm([('09/27',[(88,-154),(94,3245)])],3400,45,0,'09')
        self.assertEqual(pt,(88,-154))
        self.assertGreater(share,.9)
        for wrong in [[(400,0),(400,3500)],[(0,0),(600,100)],[(1,0),(1,100)]]:
            with self.assertRaises(ValueError):
                d.compare_osm([wrong],3458,45,0)

    def test_cloud_and_granule_selection(self):
        def scene(key,cloud,box):
            return {'id':key,'bbox':box,'properties':{'eo:cloud_cover':cloud}}
        index={'features':[
            scene('S2A_43PCT_20251216_0_L2A',.001,[73,15,74,16]),
            scene('S2A_43PCT_20251217_0_L2A',90,[73,15,74,16]),
            scene('S2A_43PCT_20251218_0_L2A',.01,[73,15,74,16]),
            scene('S2A_43PDS_20251216_0_L2A',.005,[73.8,15,74,16]),
            scene('S2A_44PAF_20251216_0_L2A',.001,[78,15,79,16])]}
        self.assertEqual([c for c,_ in s.scene_options(index,d.ref('GOI'))],[.001,.005,.01])

    @unittest.skipUnless(os.environ.get('RUNWAYS38'),'Set RUNWAYS38 for a local runway table audit')
    def test_all_airport_axes(self):
        # Use the real airport catalogue and runway table. This test exercises
        # the geometry checks independently of any live Overpass responses.
        ports=json.loads(subprocess.check_output(['node','--input-type=module','-e',
            'import ports from "./public/ports.js";console.log(JSON.stringify(ports))'],cwd=d.ROOT))
        self.assertGreaterEqual(len(ports),36)
        with Path(os.environ['RUNWAYS38']).open(encoding='utf-8-sig',newline='') as source:
            data=csv.DictReader(source)
            names=data.fieldnames
            rows=[row for row in data if row['closed']=='0' and row['length_ft'] and float(row['length_ft'])>3000]
        survey=os.environ.get('OSMRUNWAYS38')
        ways=json.loads(Path(survey).read_bytes())['elements'] if survey else []
        for port in ports:
            code,rwy=port['id'],port['rwy']
            site=d.ref(code)
            with self.subTest(code=code):
                with (self.base/'runways.csv').open('w',encoding='utf8',newline='') as subset:
                    writer=csv.DictWriter(subset,fieldnames=names)
                    writer.writeheader()
                    writer.writerows(row for row in rows if rwy in (row['le_ident'],row['he_ident']))
                with patch.object(s,'runway_table',return_value=self.base/'runways.csv'):
                    icao=s.closest(self.base,site,rwy)
                xy,_=d.shape(site)
                paths=[(w['tags'].get('ref',''),[xy(n['lat'],n['lon']) for n in w['geometry']]) for w in ways]
                if not survey:
                    paths=[(rwy,[(0,0),(0,port['len'])])]
                runs,align=d.runway_data(code,self.base,site,paths,(icao,rwy))
                s.align({'source':{'alignment':align},'id':code,'runways':runs},site,rwy)


if __name__=='__main__':
    unittest.main()
