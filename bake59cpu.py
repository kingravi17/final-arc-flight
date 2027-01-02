"""One bounded, standalone Kaggle T4 material bake with no game data."""
from pathlib import Path
from tempfile import TemporaryDirectory
from contextlib import redirect_stderr,redirect_stdout
import hashlib,json,sys,time,os,logging
import kaggle40 as k
k.SESSION_SECONDS=5000
from PIL import Image

k.KERNEL='final-arc-biome-cpu-59-20270102'
k.TITLE='Final Arc Biome CPU 59 20270102'
k.PATTERN=r'\A(?:(?:(?:biome)(?:paint|data|lit))59\.webp|receipt59\.json)\Z'

def main():
    if not __debug__:raise RuntimeError('Validation must be enabled')
    source=Path('surface59cpu.py').read_text(encoding='utf8')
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
            (code/'surface59cpu.py').write_text(source,encoding='utf8')
            k.metadata(code/'kernel-metadata.json',dict(id=ref,title=k.TITLE,code_file='surface59cpu.py',language='python',kernel_type='script',is_private=True,enable_gpu=False,enable_internet=True,dataset_sources=[]))
            result=remote.api.kernels_push(str(code),timeout='3600',no_run=False)
            assert result and not result.error and not result.invalid_dataset_sources
            version=result.version_number
        assert isinstance(version,int) and version>0
        say('Pinned private material session version '+str(version))
        last=None
        for _ in range(320):
            status=k.lookup(lambda:remote.status(version),missing=True)
            if status!=last or _%4==0:
                assert status in ('NEW_SCRIPT','QUEUED','RUNNING','COMPLETE','ERROR','CANCEL_ACKNOWLEDGED',None)
                say('CPU worker '+str(status))
                last=status
            if status=='COMPLETE':break
            assert status in ('NEW_SCRIPT','QUEUED','RUNNING',None)
            time.sleep(15)
        else:
            say('Queue timeout. Resume existing version, never duplicate.')
            return
        files={region+layer+'59.webp' for region in ('biome',) for layer in ('paint','data','lit')}
        for i in range(3):
            out=root/str(i)
            out.mkdir()
            k.lookup(lambda:remote.output(version,out))
            if {p.name for p in out.iterdir()}==files|{'receipt59.json'}:break
            time.sleep(6)
        else:raise ValueError()
        receipt=json.loads((out/'receipt59.json').read_text())
        assert receipt['gpu'] is False and receipt['device']=='cpu' and receipt['source_size']==2048
        assert receipt['cycles']=='4.5.6 Cycles CPU / 1 x 4352 / 665856 quads / 6 samples'
        assert set(receipt['files'])==files and receipt['version']=='59.1'
        dst=Path('textures59')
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
        (dst/'receipt59.json').write_text(json.dumps(receipt,indent=2))
        say('Verified CPU output: '+str(receipt['cycles']))

if __name__=='__main__':
    try:main()
    except BaseException as e:
        import traceback
        lines=[str(t.lineno) for t in traceback.extract_tb(e.__traceback__) if t.filename.endswith(('bake59.py','kaggle40.py'))]
        print('Material bake unavailable',type(e).__name__,','.join(lines),flush=True)
        sys.exit(1)
