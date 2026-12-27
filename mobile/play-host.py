"""Run host-side Android framework checks against the app's compiled APK resources."""
import argparse, hashlib, os, subprocess, tempfile, zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

base=Path(__file__).resolve().parent
sdk='android-all-16-robolectric-13921718-2.jar'
sdk_sha='ead18e465e8a4c2b93a59d7d7a68c1830f3cd8f1b6bcdfd96f45d658ba979ce3'
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--apk',type=Path,default=base/'dist'/'FinalArc-test.apk')
parser.add_argument('--bundle',type=Path,default=base/'dist'/'FinalArc-unsigned.aab')
parser.add_argument('--cache',type=Path,default=Path.home()/'.finalarc-android-tests')
parser.add_argument('--jdk',type=Path,default=os.environ.get('JAVA_HOME'))
parser.add_argument('--maven',default='mvn.cmd' if os.name=='nt' else 'mvn')
parser.add_argument('--offline',action='store_true')
args=parser.parse_args()
root=args.cache.resolve()
root.mkdir(exist_ok=True,parents=True)
deps=root/'deps'
apk=args.apk.resolve(strict=True)
manifest=apk.with_name('compiled-manifest.xml').resolve(strict=True)
compiled=ET.parse(manifest).getroot()
source=ET.parse(base/'android/AndroidManifest.xml').getroot()
for name in ['package','{http://schemas.android.com/apk/res/android}versionName','{http://schemas.android.com/apk/res/android}versionCode']:
    if source.get(name)!=compiled.get(name):
        raise SystemExit('Rebuild APK and AAB to match '+name)
with zipfile.ZipFile(args.bundle) as bundle, zipfile.ZipFile(apk) as install:
    entries=[n for n in install.namelist() if n.startswith('assets/game/')]
    if not entries or set(entries)!={n[5:] for n in bundle.namelist() if n.startswith('base/assets/game/')}:
        raise SystemExit('Bundle game entries differ from APK')
    for n in entries+['classes.dex']:
        bn='base/dex/classes.dex' if n=='classes.dex' else 'base/'+n
        if bundle.read(bn)!=install.read(n): raise SystemExit(n+' differs between APK and AAB')
    print('Matched dex and',len(entries),'game entries in AAB and APK',flush=True)
def run(*cmd):
    subprocess.run(list(map(str,cmd)),check=True,cwd=root)
def jdk(cmd):
    return args.jdk.resolve()/'bin'/cmd if args.jdk else cmd
if not args.offline:
    if not (root/sdk).exists():
        run('curl.exe' if os.name=='nt' else 'curl','-fsSL','--retry','2','-o',sdk,
            'https://repo.maven.apache.org/maven2/org/robolectric/android-all/16-robolectric-13921718-2/'+sdk)
    env=os.environ
    if args.jdk: env['JAVA_HOME']=str(args.jdk.resolve())
    run(args.maven,'-B','-ntp',f'-Dmaven.repo.local={root/"cache"}','-f',base/'android/tests/pom.xml',
        'org.apache.maven.plugins:maven-dependency-plugin:3.9.0:copy-dependencies',f'-DoutputDirectory={deps}')
with (root/sdk).open('rb') as f:
    if hashlib.file_digest(f,'sha256').hexdigest()!=sdk_sha:
        raise SystemExit('Unexpected Android test framework digest')
for a in deps.glob('*.aar'):
    with zipfile.ZipFile(a) as z:
        a.with_suffix('.jar').write_bytes(z.read('classes.jar'))
with tempfile.TemporaryDirectory(dir=root) as td:
    classes=Path(td)
    config=classes/'com/android/tools/test_config.properties'
    config.parent.mkdir(parents=True)
    config.write_text('android_resource_apk='+apk.as_uri()+'\nandroid_custom_package=games.finalarc.flight\n'
                      'android_merged_manifest='+manifest.as_uri()+'\n')
    cp=os.pathsep.join(map(str,[classes,deps/'*',root/sdk]))
    src=base/'android'
    run(jdk('javac'),'-encoding','UTF-8','--release','17','-cp',cp,'-d',classes,
        *sorted((src/'src').glob('*.java')),src/'tests'/'HostChecks.java')
    print('APK SHA-256',hashlib.sha256(apk.read_bytes()).hexdigest(),flush=True)
    run(jdk('java'),'-Xmx1g',f'-Drobolectric.dependency.dir={root}','-Drobolectric.offline=true',
        '-Drobolectric.usePreinstrumentedJars=false','-cp',cp,'org.junit.runner.JUnitCore','games.finalarc.flight.HostChecks')
