"""Run one private, pinned Final Arc T4 job or fail closed. Python 3.11, kaggle==2.2.6."""
import argparse
from contextlib import redirect_stdout, redirect_stderr
import hashlib
import io
import json
import logging
import os
from pathlib import Path
import re
import signal
import sys
from tempfile import TemporaryDirectory
import time

import stage38

ROOT = Path(__file__).resolve().parent
DATA = 'final-arc-daily-scenery-input-v40'
KERNEL = 'final-arc-daily-scenery-cuda-v40'
DATA_TITLE = 'Final Arc Daily Scenery Input V40'
TITLE = 'Final Arc Daily Scenery CUDA V40'
MARKER = '# final-arc-private-scenery-v40 '
SUBTITLE = 'Private staging data for Final Arc GPU worker v40'
TERMS = 'CDLA-Permissive-2.0.txt'
OUTPUT = {'ground.webp': (1536,1536), 'preview.webp': (1280,720)}
REPORT = 'gpu40.json'
PATTERN = r'\A(?:ground\.webp|preview\.webp|gpu40\.json)\Z'
SESSION_SECONDS = 600
BROKER_SECONDS = 2700
RECHECK_SECONDS = 7500


class Rejected(Exception):
    """Only constant messages can be passed back to the orchestration log."""


class Deadline(BaseException):
    """Do not let broad SDK exception handlers absorb the broker deadline."""


def check(ok, text):
    if not ok:
        raise Rejected(text)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def read(path, limit):
    check(not path.is_symlink() and path.is_file() and 0 < path.stat().st_size <= limit, 'Missing or unsafe file')
    return path.read_bytes()


def metadata(path, value):
    path.write_text(json.dumps(value,ensure_ascii=False,allow_nan=False,indent=2),encoding='utf-8')


def snapshot(stage, folder):
    # Never upload the original directory. It can contain QA logs or local files.
    raw = read(stage/'stage38.json',131072)
    record = json.loads(raw)
    check(set(record)<={'airport','alignment','copiedPublished','date','draw','files','icao',
                        'imagery','inset','ready','runway','status','year'},'Unexpected stage fields')
    check(stage38.validate(stage,record)==record, 'Stage changed during verification')
    code = record['airport']
    names = {'detail38.json':262144, f'detail38-{code}.js':4194304, f'aerial38-{code}.webp':8388608}
    if TERMS in record['files']:
        names[TERMS] = 65536
    folder.mkdir(mode=0o700)
    (folder/'stage38.json').write_bytes(raw)
    for name,limit in names.items():
        buf=read(stage/name,limit)
        check(sha(buf)==record['files'][name], 'Input checksum mismatch')
        (folder/name).write_bytes(buf)
    for file in folder.iterdir():
        check(not re.search(rb'KG[AR]T_|-----BEGIN [^-]*PRIVATE KEY-----|github_pat_|gh[pousr]_[A-Za-z0-9]{24}',file.read_bytes()),
              'Refusing sensitive input')
    geometry=json.loads((folder/f'detail38-{code}.js').read_bytes()[len(b'export default '):])
    check(any(row[5] for row in geometry['buildings'])==(TERMS in names),'Incomplete source terms')
    return record,sha(raw),len(geometry['buildings'])


def identity(stage_hash,code):
    return sha(('broker-1|'+stage_hash+'|'+code).encode())


def program():
    return read(ROOT/'gpu40.py',262144).decode('utf-8').replace('\r\n','\n')


def worker(stage_hash):
    code=program()
    # Only this local program is executable. The input .js file is parsed as JSON.
    guard='if __name__ == \'__main__\':'
    check(code.count(guard)==1,'Unsupported worker entry point')
    identifier=identity(stage_hash,code)
    entry=f"""
    import sys
    _matches = list(Path('/kaggle/input').rglob('stage38.json'))
    if len(_matches) != 1 or sha(_matches[0].read_bytes()) != '{stage_hash}':
        raise RuntimeError('Wrong dataset version')
    sys.argv = ['gpu40.py','--stage='+str(_matches[0].parent),'--out=/kaggle/working','--require-gpu']
"""
    receipt=f"""
    _receipt = Path('/kaggle/working/gpu40.json')
    _info = json.loads(_receipt.read_bytes())
    _info['brokerSha256'] = '{identifier}'
    _info['mapLicense'] = 'https://opendatacommons.org/licenses/odbl/1-0/'
    _receipt.write_text(json.dumps(_info,allow_nan=False,ensure_ascii=False),encoding='utf-8')
"""
    source=MARKER+identifier+'\n'+code.replace(guard,guard+entry)+receipt
    compile(source,'gpu40.py','exec')
    return source


def check_results(folder,record,digest,count):
    from PIL import Image
    check({p.name for p in folder.iterdir()}==set(OUTPUT)|{REPORT},'Missing or unexpected result')
    report=json.loads(read(folder/REPORT,131072))
    info=record['imagery']
    check(report['version']==40 and all(report[k]==record[k] for k in ('airport','runway','date','draw')),
          'Mismatched GPU mission or renderer version')
    check(report['stageSha256']==digest, 'Mismatched GPU stage manifest')
    check(report['sourceSha256']==info['sha256'], 'Mismatched GPU source imagery')
    check(report.get('brokerSha256')==identity(digest,program()), 'Mismatched GPU worker receipt')
    check(report['gpu'] is True and report['device']=='cuda:0' and report['cuda']
          and report['peakCudaBytes']>0 and re.search(r'\bT4\b',report['deviceName'])
          and report['metrics']['buildings']==count and report['preview']['wallPixels']>0
          and report['preview']['roofPixels']>0,'Missing T4 compute evidence')
    check(report['grid']=={k:info[k] for k in ('lat','lon','ang','spanMetres','pixels')}
          and report['sourceLegal']==info['legal'] and report.get('mapLicense')=='https://opendatacommons.org/licenses/odbl/1-0/' and
          {info['credit'],'© OpenStreetMap contributors','OurAirports'}<=set(report['credits'])
          and (TERMS not in record['files'] or any('CDLA Permissive 2.0' in s for s in report['credits'])),
          'Image grid or source credits changed')
    check(set(report['files'])==set(OUTPUT)==set(report['bytes']),'Unexpected GPU artifact')
    for name,dimensions in OUTPUT.items():
        raw=read(folder/name,8388608)
        check(len(raw)==report['bytes'][name] and sha(raw)==report['files'][name]
              and raw[:4]==b'RIFF' and raw[8:12]==b'WEBP' and int.from_bytes(raw[4:8],'little')+8==len(raw),
              'GPU image checksum mismatch')
        with Image.open(io.BytesIO(raw),formats=['WEBP']) as im:
            check(im.size==dimensions and not im.is_animated,'Invalid GPU image')
            im.load()
    return report


def http_status(exc):
    # The SDK can raise on an API error embedded in a successful transport.
    # Real HTTP authorization failures must always retain their status.
    response=getattr(exc,'response',None)
    status=getattr(response,'status_code',None)
    if isinstance(status,int) and 200<=status<300:
        try:
            code=response.json().get('code')
            if type(code) is int and 400<=code<600:
                return code
        except (ValueError,AttributeError,TypeError):
            pass
    return status


def lookup(call, missing=False):
    # Repeat only idempotent reads. Never resubmit a possibly accepted job.
    for delay in (2,5,None):
        try:
            return call()
        except Exception as exc:
            status=http_status(exc)
            if missing and status==404:
                return None
            if delay is None or (status not in (408,429,500,502,503,504) and not (status is None and isinstance(exc,OSError))):
                raise
            time.sleep(delay)


class Kaggle:
    def __init__(self,config):
        # Importing kaggle triggers authentication. Use a clean, short-lived
        # config and never copy the credential into a command, kernel or log.
        check('KAGGLE_API_TOKEN' in os.environ,'Kaggle API token unavailable')
        for key in list(os.environ):
            if key.startswith('KAGGLE_') and key!='KAGGLE_API_TOKEN':
                os.environ.pop(key)
        os.environ.update(HOME=str(config),USERPROFILE=str(config),KAGGLE_CONFIG_DIR=str(config),
                          PYTHON_DOTENV_DISABLED='1')
        import kaggle
        check(kaggle.__version__=='2.2.6','Unsupported Kaggle CLI version')
        api=kaggle.api
        check(api.get_config_value(api.CONFIG_NAME_AUTH_METHOD)=='ACCESS_TOKEN','Kaggle token authentication failed')
        self.user=api.get_config_value(api.CONFIG_NAME_USER)
        check(isinstance(self.user,str) and re.fullmatch('[a-zA-Z0-9_-]{2,64}',self.user),'Unknown Kaggle account')
        self.api=api

    def _exists(self,slug):
        # Direct reads for an uncreated private slug may return a permission
        # error. Discover objects via the authenticated user's inventory, then
        # read and check the exact object's private flag and ownership marker.
        ref=(self.user+'/'+slug).lower()
        for page in range(1,21):
            if slug==KERNEL:
                result=self.api.kernels_list(mine=True,page=page,page_size=20)
                rows=getattr(result,'kernels',result)
            else:
                rows=self.api.dataset_list(mine=True,page=page)
            if not rows:
                return False
            check(all(getattr(x,'ref',None) for x in rows),'Invalid Kaggle inventory')
            for item in rows:
                if item.ref.lower()==ref:
                    return item
            if len(rows)<20:
                return False
        raise Rejected('Could not verify all Kaggle inventory pages')

    def dataset(self):
        return self._exists(DATA) or None

    def kernel(self):
        if not self._exists(KERNEL):
            return None
        from kagglesdk.kernels.types.kernels_api_service import ApiGetKernelRequest
        request=ApiGetKernelRequest()
        request.user_name=self.user
        request.kernel_slug=KERNEL
        with self.api.build_kaggle_client() as client:
            return client.kernels.kernels_api_client.get_kernel(request)

    def upload(self,folder,first,digest):
        opts=dict(quiet=True,convert_to_csv=False,dir_mode='skip')
        if first:
            reply=self.api.dataset_create_new(str(folder),public=False,**opts)
        else:
            reply=self.api.dataset_create_version(str(folder),'Final Arc input '+digest,delete_old_versions=False,**opts)
        check(reply and not reply.error and str(reply.status).lower() not in ('error','failed'),'Private dataset upload failed')

    def dataset_status(self):
        # Inspect the authenticated listing. A new upload can be invisible to
        # the status API (403) before its private version finishes processing.
        item=self.dataset()
        if not item or not item.current_version_number or not item.total_bytes:
            return None
        version=owned_dataset(item,self.user+'/'+DATA)
        entry=next((v for v in (item.versions or []) if v.version_number==version),None)
        state=(entry.status or '').lower() if entry else ''
        if not state:
            state=self.api.dataset_status(self.user+'/'+DATA).lower()
        return {'status':state,'current_version_number':version}

    def submit(self,folder):
        result=self.api.kernels_push(str(folder),timeout=str(SESSION_SECONDS),acc='NvidiaTeslaT4',no_run=False)
        check(result and not result.error and not result.invalid_dataset_sources
              and result.version_number>0,'Kaggle rejected the GPU request')
        return result.version_number

    def status(self,version):
        return self.api.kernels_status(f'{self.user}/{KERNEL}/{version}').status.name

    def output(self,version,dest):
        # CLI 2.2.6 appends a log when page_token is None. Explicitly page
        # through only the three allowed names from the pinned kernel version.
        token=''
        for _ in range(4):
            _,token=self.api.kernels_output(f'{self.user}/{KERNEL}/{version}',str(dest),
                file_pattern=PATTERN,force=True,quiet=True,page_token=token,page_size=50)
            if not token:
                return
        raise Rejected('Unexpected number of kernel results')


def owned_dataset(item,ref):
    check(item.is_private is True and item.ref==ref and item.title==DATA_TITLE
          and item.subtitle==SUBTITLE and item.current_version_number>0,
          'Refusing an unrelated or public dataset')
    return item.current_version_number


def ready_data(remote,folder,digest,ref):
    item=lookup(remote.dataset,missing=True)
    old=owned_dataset(item,ref) if item else 0
    if item:
        current=lookup(remote.dataset_status)
        check(current and current['status']=='ready' and current['current_version_number']==old,'Prior dataset version is busy')
        if any(v.version_number==old and v.version_notes=='Final Arc input '+digest for v in (getattr(item,'versions',None) or [])):
            return old
    metadata(folder/'dataset-metadata.json',dict(id=ref,title=DATA_TITLE,subtitle=SUBTITLE,
        licenses=[{'name':'other'}],description=(
            'Final Arc private processing input. © OpenStreetMap contributors, adapted database under ODbL 1.0 '
            '(https://opendatacommons.org/licenses/odbl/1-0/). OurAirports runway data are public domain. '
            'Sentinel imagery and dates are credited in stage38.json with the original Copernicus notice. '
            'See detail38.json for source terms. Microsoft rows, where present, retain the included CDLA Permissive 2.0 terms.')))
    remote.upload(folder,not item,digest)
    for _ in range(30):
        current=lookup(remote.dataset_status,missing=True)
        if current:
            check(current['status'] not in ('failed','deleted'),'Dataset processing failed')
            if current['status']=='ready' and current['current_version_number']==old+1:
                latest=lookup(remote.dataset)
                check(owned_dataset(latest,ref)==old+1,'Unexpected concurrent dataset change')
                return old+1
        time.sleep(5)
    raise Rejected('Dataset not ready in time')


def launch(remote,data,script,digest,source):
    ref=remote.user+'/'+KERNEL
    dataset=remote.user+'/'+DATA
    previous=lookup(remote.kernel,missing=True)
    if previous:
        meta=previous.metadata
        old=previous.blob.source
        check(meta.is_private is True and meta.ref==ref and meta.title==TITLE and not meta.enable_internet
              and old.startswith(MARKER) and meta.current_version_number>0,'Refusing an unrelated or public kernel')
        version=meta.current_version_number
        if old.strip()==source.strip():
            return version
        state=lookup(lambda:remote.status(version))
        check(state in ('COMPLETE','ERROR','CANCEL_ACKNOWLEDGED'),'Private GPU worker already busy')
    # Kernel metadata takes owner/slug. Check the newly uploaded version
    # above, and bind the mounted bytes inside the worker before processing.
    ready_data(remote,data,digest,dataset)
    script.mkdir(mode=0o700)
    (script/'gpu40.py').write_text(source,encoding='utf-8',newline='\n')
    metadata(script/'kernel-metadata.json',dict(id=ref,title=TITLE,code_file='gpu40.py',
        language='python',kernel_type='script',is_private=True,enable_gpu=True,enable_internet=False,
        machine_shape='NvidiaTeslaT4',dataset_sources=[dataset]))
    version=remote.submit(script)
    check(not previous or version>previous.metadata.current_version_number,'Stale kernel version')
    return version


def run(stage,out,remote=None,resume=None,extended=False):
    check(stage.is_dir() and not stage.is_symlink() and not out.is_symlink()
          and out.resolve()!=stage.resolve() and stage.resolve() not in out.resolve().parents,
          'A separate output folder is required')
    with TemporaryDirectory(prefix='arc40-') as scratch:
        work=Path(scratch)
        data=work/'data'
        key=snapshot(stage,data)
        if out.exists() and any(out.iterdir()):
            return check_results(out,*key)
        if remote is None:
            remote=Kaggle(work/'config')
        # Queue time on the free tier does not need more accelerator time.
        # Resume never pushes a script or dataset. The downloaded record must
        # still match the exact source code, date, draw and staged files.
        if resume is not None:
            check(type(resume) is int and 0<resume<=999999,'Invalid GPU version')
            version=resume
        else:
            version=launch(remote,data,work/'script',key[1],worker(key[1]))
        # Manual reconnection checks an existing version only. Poll less often
        # on long queues and never charge the accelerator for time waiting.
        for cycle in range(131 if resume or extended else 47):
            state=lookup(lambda:remote.status(version),missing=True)
            if state=='COMPLETE':
                break
            check(state in (None,'QUEUED','RUNNING','NEW_SCRIPT'),'GPU job failed or unavailable')
            time.sleep(15 if cycle<12 else (55 if resume else 56))
        else:
            raise Rejected('GPU job timeout')
        out.parent.mkdir(parents=True,exist_ok=True)
        with TemporaryDirectory(dir=out.parent) as temp:
            pending=Path(temp)/'verified'
            for attempt in range(3):
                dest=Path(temp)/str(attempt)
                dest.mkdir()
                lookup(lambda:remote.output(version,dest))
                if all((dest/n).is_file() for n in (*OUTPUT,REPORT)):
                    result=check_results(dest,*key)
                    dest.rename(pending)
                    break
                time.sleep(4)
            else:
                raise Rejected('Incomplete GPU results')
            if out.exists():
                out.rmdir()
            pending.rename(out)
    return result


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--extended',action='store_true')
    parser.add_argument('--resume',type=int)
    parser.add_argument('--stage',required=True,type=Path)
    parser.add_argument('--out',required=True,type=Path)
    args=parser.parse_args()
    if 'KAGGLE_API_TOKEN' not in os.environ:
        sys.exit('Kaggle API token unavailable')
    logging.disable(logging.CRITICAL)
    if hasattr(signal,'SIGALRM'):
        def expired(*_):
            raise Deadline
        signal.signal(signal.SIGALRM,expired)
        signal.alarm(RECHECK_SECONDS if args.resume or args.extended else BROKER_SECONDS)
    try:
        with open(os.devnull,'w') as sink,redirect_stdout(sink),redirect_stderr(sink):
            run(args.stage,args.out,resume=args.resume,extended=args.extended)
    except Deadline:
        sys.exit('Kaggle broker deadline expired')
    except Rejected as exc:
        sys.exit(str(exc))
    except (Exception,SystemExit) as error:
        # Restrict diagnostics to operation, exception class and numeric status.
        # SDK errors can include request headers and upload URLs.
        import traceback
        frames=[x.name for x in traceback.extract_tb(error.__traceback__)
                if Path(x.filename).name=='kaggle40.py' and x.name not in ('main','lookup','<lambda>')]
        stage=frames[-1] if frames else 'setup'
        code=http_status(error)
        code=code if type(code) is int else 0
        sys.exit(f'Private Kaggle worker failed at {stage}: {type(error).__name__} ({code}). No automatic resubmission.')
    finally:
        if hasattr(signal,'SIGALRM'):
            signal.alarm(0)
    print('Verified GPU artifacts for the requested stage.')


if __name__=='__main__':
    main()
