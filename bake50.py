"""One bounded, standalone Kaggle T4 material bake with no game data."""
from pathlib import Path
from tempfile import TemporaryDirectory
from contextlib import redirect_stderr,redirect_stdout
import hashlib,json,sys,time,os,logging
import kaggle40 as k
k.SESSION_SECONDS=1000
from PIL import Image

k.KERNEL='final-arc-material-study-50-20261229'
k.TITLE='Final Arc Material Study 50 20261229'
k.PATTERN=r'\A(?:(?:fields|relief|basin)50\.webp|receipt50\.json)\Z'

def main():
    if not __debug__:raise RuntimeError('Validation must be enabled')
    source=Path('surface50.py').read_text(encoding='utf8')
    digest=hashlib.sha256(source.encode('utf8')).hexdigest()
    log=sys.stdout
    def say(msg):print(msg,file=log,flush=True)
    with TemporaryDirectory() as work,open(os.devnull,'w') as sink,redirect_stderr(sink),redirect_stdout(sink):
        logging.disable(100)
        root=Path(work)
        remote=k.Kaggle(root/'config')
        ref=remote.user+'/'+k.KERNEL
        say('Private renderer authentication accepted')
        prior=k.lookup(remote.kernel,missing=True)
        if prior:
            meta=prior.metadata
            assert meta.is_private is True and meta.ref==ref and meta.enable_internet
            assert meta.title==k.TITLE and prior.blob.source.strip()==source.strip()
            version=meta.current_version_number
        else:
            code=root/'code'
            code.mkdir(mode=0o700)
            (code/'surface50.py').write_text(source,encoding='utf8')
            k.metadata(code/'kernel-metadata.json',dict(id=ref,title=k.TITLE,code_file='surface50.py',language='python',kernel_type='script',is_private=True,enable_gpu=True,enable_internet=True,machine_shape='NvidiaTeslaT4',dataset_sources=[]))
            version=remote.submit(code)
        assert isinstance(version,int) and version>0
        say('Pinned private material session version '+str(version))
        last=None
        for _ in range(320):
            status=k.lookup(lambda:remote.status(version),missing=True)
            if status!=last or _%4==0:
                assert status in ('NEW_SCRIPT','QUEUED','RUNNING','COMPLETE','ERROR','CANCEL_ACKNOWLEDGED',None)
                say('GPU worker '+str(status))
                last=status
            if status=='COMPLETE':break
            assert status in ('NEW_SCRIPT','QUEUED','RUNNING',None)
            time.sleep(15)
        else:
            say('Queue timeout. Resume existing version, never duplicate.')
            return
        files={'fields50.webp','relief50.webp','basin50.webp'}
        for i in range(3):
            out=root/str(i)
            out.mkdir()
            k.lookup(lambda:remote.output(version,out))
            if {p.name for p in out.iterdir()}==files|{'receipt50.json'}:break
            time.sleep(6)
        else:raise ValueError()
        receipt=json.loads((out/'receipt50.json').read_text())
        assert receipt['gpu'] is True and receipt['device']=='cuda:0' and receipt['source_size']==2048
        assert set(receipt['files'])==files and receipt['version']=='50.1'
        dst=Path('textures50')
        dst.mkdir()
        for name in files:
            f=out/name
            assert f.is_file() and not f.is_symlink() and 2000<f.stat().st_size<20_000_000
            assert hashlib.sha256(f.read_bytes()).hexdigest()==receipt['files'][name]
            with Image.open(f) as im:
                assert im.format=='WEBP' and not im.is_animated
                size=4096
                assert im.size==(size,size)
                im.load()
            (dst/name).write_bytes(f.read_bytes())
        receipt['source_sha256']=digest
        receipt['kernel_version']=version
        (dst/'receipt50.json').write_text(json.dumps(receipt,indent=2))
        say('Verified GPU output: '+str(receipt['cycles']))

if __name__=='__main__':
    try:main()
    except BaseException as e:
        import traceback
        lines=[str(t.lineno) for t in traceback.extract_tb(e.__traceback__) if t.filename.endswith(('bake50.py','kaggle40.py'))]
        print('Material bake unavailable',type(e).__name__,','.join(lines),flush=True)
        sys.exit(1)
