"""Build and verify Android AAB and local test APK. Uses pinned Maven and upstream JDK artifacts."""
import argparse, json, hashlib, os, shutil, subprocess, tempfile, zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from prepare import ROOT, stage
G="https://dl.google.com/dl/android/maven2/com/android/tools/"
files={
 "aapt.zip": (G+"build/aapt2/9.1.0-14792394/aapt2-9.1.0-14792394-windows.jar","e27e3c895bfb9698c956d5e35c514570a0f084874c081d95a690181a606dbe10"),
 "r8.jar": (G+"r8/9.6.3/r8-9.6.3.jar","1b6a1ae2e088c7821256c71e1e5df7b0d0b1e4ed397bede779bfe116754895ac"),
 "apksig.jar":(G+"build/apksig/9.1.0/apksig-9.1.0.jar","562cd0a88890960d2ece48e116c61f12872222f1dcc306890799382bc019b201"),
 "bundle.jar":("https://github.com/google/bundletool/releases/download/1.18.3/bundletool-all-1.18.3.jar","a099cfa1543f55593bc2ed16a70a7c67fe54b1747bb7301f37fdfd6d91028e29"),
 "jdk.zip":("https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.13.1%2B2/OpenJDK21U-jdk_x64_windows_hotspot_21.0.13.1_2.zip","bbebea1469996b276683c9299c227b294f85c847039c82633218186a4ad4fbf2"),
 "android.jar":("https://repo.maven.apache.org/maven2/org/robolectric/android-all/16-robolectric-13921718/android-all-16-robolectric-13921718.jar","8b74a0a137330658d2f33f0dc715d42734f74ba8b2d7014fc2e95aa40d3f682d")
}
def sha(file):
    with file.open('rb') as src: return hashlib.file_digest(src, 'sha256').hexdigest()
def run(*args,cwd=None):
    subprocess.run([str(a) for a in args],check=True,cwd=cwd)
def unpack(tools):
    tools.mkdir(parents=True,exist_ok=True)
    def get(name):
        url,digest=files[name]
        out=tools/name
        if not out.exists():
            run('curl.exe','-fsSL','--retry','3','-o',str(out)+'.part',url)
            Path(str(out)+'.part').replace(out)
        if sha(out)!=digest: raise ValueError("Unexpected checksum for "+str(out))
    with ThreadPoolExecutor(3) as pool: list(pool.map(get,files))
    # The verifier or a test can be using this JVM on Windows. Reuse
    # matching files and avoid replacing loaded DLLs. Compare against the
    # pinned archive, not an unauthenticated local completion marker.
    for name in ('aapt.zip','jdk.zip'):
        with zipfile.ZipFile(tools/name) as archive:
            for entry in archive.infolist():
                if entry.is_dir(): continue
                path=tools/entry.filename
                if path.is_file() and path.stat().st_size==entry.file_size:
                    with archive.open(entry) as stream:
                        if sha(path)==hashlib.file_digest(stream,'sha256').hexdigest(): continue
                archive.extract(entry,tools)
def package_check(file,prefix):
    with zipfile.ZipFile(file) as z:
        hashes=json.loads(z.read(prefix+'assets/game/package.json'))['files']
        for path,digest in hashes.items():
            if hashlib.sha256(z.read(prefix+'assets/game/'+path)).hexdigest()!=digest:raise ValueError(path)
        for path in ['index.html','native.js','app.js','three.js','carrier.js','carrierView.js']:
            if path not in hashes: raise ValueError(path)
        assert not set(['sw.js','refresh.html']) & hashes.keys()
        assert all(not s.endswith(('.keystore','.jks','.p12')) for s in z.namelist())
        assert z.testzip() is None
        return len(hashes)
def build(tools,d):
    unpack(tools)
    binpath=tools/'jdk-21.0.13.1+2/bin'
    j=binpath/'java.exe'
    javac=binpath/'javac.exe'
    keytool=binpath/'keytool.exe'
    aapt=tools/'aapt2.exe'
    framework=tools/'android.jar'
    bundletool=[j,'-jar',tools/'bundle.jar']
    source=ROOT/'android'
    game=d/'game'
    stage(game)
    classes=d/'classes'
    classes.mkdir()
    run(javac,'-encoding','UTF-8','--release','11','-classpath',framework,'-d',classes,*sorted((source/'src').glob('*.java')))
    dex=d/'dex'
    dex.mkdir()
    run(j,'-cp',tools/'r8.jar','com.android.tools.r8.D8','--release','--min-api','28','--lib',binpath.parent,'--lib',framework,'--output',dex,*classes.rglob('*.class'))
    run(aapt,'compile','--dir',source/'res','-o',d/'res.zip')
    run(aapt,'link','--proto-format','--manifest',source/'AndroidManifest.xml','-I',framework,'-o',d/'proto.apk',d/'res.zip')
    with zipfile.ZipFile(d/'base.zip','w',zipfile.ZIP_DEFLATED,compresslevel=1) as out:
        with zipfile.ZipFile(d/'proto.apk') as src:
            for f in src.namelist():
                out.writestr('manifest/'+f if f=='AndroidManifest.xml' else f,src.read(f))
        for f in dex.glob('*.dex'):out.write(f,'dex/'+f.name)
        for f in game.iterdir():out.write(f,'assets/game/'+f.name)
    bundle=d/'FinalArc-unsigned.aab'
    run(*bundletool,'build-bundle','--modules='+str(d/'base.zip'),'--output='+str(bundle))
    run(*bundletool,'validate','--bundle='+str(bundle))
    manifest=subprocess.check_output([*bundletool,'dump','manifest','--bundle='+str(bundle)],text=True)
    for elem in ['android:targetSdkVersion="36"','android:debuggable="false"','android:usesCleartextTraffic="false"','android:exported="false"']:
        if elem not in manifest:raise ValueError('Missing manifest value '+elem)
    # Reusable local test key is outside the source and distribution trees.
    # This intentionally published password is for sideloaded test APKs only.
    key=tools/'local-test.p12'
    if not key.exists():
        run(keytool,'-genkeypair','-keyalg','RSA','-keysize','2048','-keystore',key,'-storetype','PKCS12',
            '-alias','test','-storepass','android','-validity','1200','-dname','CN=Local Game Test')
    run(*bundletool,'build-apks','--bundle='+str(bundle),'--output='+str(d/'test.apks'),'--mode=universal',
        '--ks='+str(key),'--ks-key-alias=test','--ks-pass=pass:android','--key-pass=pass:android')
    apk=d/'FinalArc-test.apk'
    with zipfile.ZipFile(d/'test.apks') as f:apk.write_bytes(f.read('universal.apk'))
    run(javac,'-classpath',tools/'apksig.jar','-d',d,ROOT/'Verify.java')
    run(j,'-cp',str(d)+os.pathsep+str(tools/'apksig.jar'),'Verify',apk)
    assert package_check(apk,'')==package_check(bundle,'base/')
    dist=ROOT/'dist'
    dist.mkdir(exist_ok=True)
    (dist/'compiled-manifest.xml').write_text(manifest,encoding='utf8')
    (dist/'SHA256SUMS.txt').write_text(''.join(sha(file)+'  '+file.name+'\n' for file in [bundle,apk]))
    for file in (bundle,apk):
        shutil.copyfile(file,dist/file.name)
        print(file.name,file.stat().st_size,sha(file))
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--tools',type=Path,default=Path.home()/'.finalarc-build')
    tools=parser.parse_args().tools.resolve()
    with tempfile.TemporaryDirectory(prefix="arc-") as scratch:
        build(tools,Path(scratch))
