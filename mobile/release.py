"""Rebuild local release artifacts and verify the exact installed web payload. No production data writes."""
import argparse, datetime, json, os, plistlib, re, subprocess, sys, tempfile
from pathlib import Path
if hasattr(sys.stdout,'reconfigure'):sys.stdout.reconfigure(encoding='utf-8')
from prepare import ROOT, SITE
from build import sha
from verify import DIST, project, validate

WORK=ROOT.parents[2]/'work'
CACHE=WORK/'native25'
LIST=ROOT/'listing'
ROUTES={'carrier','crosswind','storm','drop','glide','wave','turn','scan','energy','qualify','emergency','gear','engine','brakes','flaps','reserve','reject','tower'}
def check(condition,message):
    if not condition:
        raise RuntimeError(message)

def execute(*argv, cwd=ROOT, code=None, env=None):
    result=subprocess.run(list(map(str,argv)),cwd=cwd,input=code.encode('utf-8') if code is not None else None,
                          env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
    output=result.stdout.decode('utf8',errors='replace')
    if result.returncode:
        print(output[-3500:])
        result.check_returncode()
    return output

def change(path,pattern,replacement,count):
    content=path.read_text(encoding='utf-8')
    updated,n=re.subn(pattern,replacement,content)
    check(n==count,f"Review version field in {path}, found {n} matches")
    if content!=updated:path.write_text(updated,encoding='utf-8')

def versions():
    version=re.search(r"final-arc-v(\d+\.\d+\.\d+)",(SITE/'sw.js').read_text(encoding='utf-8'))[1]
    major,minor,patch=map(int,version.split('.'))
    check(major>=26 and minor<100 and patch<100,'Review versionCode packing')
    number=major*10000+minor*100+patch
    check('V'+version in (SITE/'app.js').read_text(encoding='utf-8'),'Web cache and version banner differ')
    change(ROOT/'README.md',r'^# Final Arc mobile game · V\d+\.\d+\.\d+','# Final Arc mobile game · V'+version,1)
    change(ROOT/'package.json',r'"version": "\d+\.\d+\.\d+"','"version": "'+version+'"',1)
    change(ROOT/'android/AndroidManifest.xml',r'android:versionCode="\d+" android:versionName="[\d.]+"',
           f'android:versionCode="{number}" android:versionName="{version}"',1)
    pbx=ROOT/'ios/FinalArc.xcodeproj/project.pbxproj'
    change(pbx,r'CURRENT_PROJECT_VERSION = \d+;',f'CURRENT_PROJECT_VERSION = {number};',2)
    change(pbx,r'MARKETING_VERSION = [\d.]+;',f'MARKETING_VERSION = {version};',2)
    print("Native targets match",version,number,flush=True)
    return version,number

def native_source_checks(jsroot):
    import xml.etree.ElementTree as ET
    if (CACHE/'parse').exists():sys.path.insert(0,str(CACHE/'parse'))
    import tree_sitter as ts,tree_sitter_swift as swift
    syntax=ts.Parser(ts.Language(swift.language())).parse((ROOT/'ios/FinalArc/Game.swift').read_bytes())
    check(not syntax.root_node.has_error,'Swift parse failed')
    execute('node','-e',"""const x=require('xcode').project(process.argv[1]);x.parseSync();
    if(x.getFirstTarget().firstTarget.name!=='FinalArc')throw Error('Wrong target')""",
            ROOT/'ios/FinalArc.xcodeproj/project.pbxproj',cwd=jsroot)
    for script in ['capture.mjs','apple-probe.mjs','webkit.mjs','native.js','verify-drills.mjs']:
        execute('node','--check',ROOT/script)
    for path in ['Info.plist','PrivacyInfo.xcprivacy']:
        check(bool(plistlib.loads((ROOT/'ios/FinalArc'/path).read_bytes())),path)
    info=plistlib.loads((ROOT/'ios/FinalArc/Info.plist').read_bytes())
    check('finalarcflight' in info['CFBundleURLTypes'][0]['CFBundleURLSchemes'],'Apple scheme missing')
    manifest=ET.parse(ROOT/'android/AndroidManifest.xml')
    paths={e.get('{http://schemas.android.com/apk/res/android}path','').lstrip('/') for e in manifest.findall('.//intent-filter/data')}
    check(paths-{''}==ROUTES,'Android route inventory differs')
    for path in [ROOT/'android/src/GameActivity.java',ROOT/'ios/FinalArc/Game.swift',ROOT/'native.js',SITE/'refresh.html']:
        text=path.read_text(encoding='utf-8')
        check(all(key in text for key in ROUTES),'Unexpected route inventory in '+path.name)
    print('Swift, Xcode metadata, JS, app-link and privacy manifest checks passed',flush=True)

def nodebrowser(name,folder,jsroot,browsers):
    env=os.environ.copy()
    if browsers.exists():env['PLAYWRIGHT_BROWSERS_PATH']=str(browsers)
    text=execute('node','--input-type=module','-',folder,LIST,cwd=jsroot,env=env,
                 code=(ROOT/name).read_text(encoding='utf-8'))
    print(text,flush=True)
    return text

def tests(folder):
    record=[]
    district=json.loads((ROOT.parent/'graphics/render28.json').read_text(encoding='utf-8-sig'))['files']
    for file in ('district28.webp','district28-1.webp'):
        check(sha(folder/file)==district[file]['sha256'],'District texture mismatch in '+file)
    for name in ('flight25-test.js','sorties26-test.js','v27-test.js','debrief27-test.js',
                 'v28-stick-test.js','v28-carrier-test.js','v28-test.js','storm29-test.js',
                 'fighter30-test.js','calibration30-test.js','control301-test.js',
                 'fleet32-test.js','emergency32-test.js','route32-test.js','surprise32-test.js',
                 'instruments33-test.js','traction33-test.js','flaps33-test.js',
                 'reserve33-test.js','mixed33-test.js','goaround34-test.js'):
        source=(ROOT.parent/name).read_text(encoding='utf-8-sig')
        # Extracted assets are already at the root. Only rewrite the import prefix.
        source=source.replace("'./public/","'./").replace("readFileSync('public/","readFileSync('")
        if name in ('v27-test.js','v28-carrier-test.js','v28-test.js'):
            # Keep the external test harness out of the APK. All game imports
            # resolve to the extracted files, including those in the timing rig.
            with tempfile.TemporaryDirectory(dir=folder,prefix='test-') as tmp:
                harness=Path(tmp)
                for file in ('timing27.mjs','render27.json','Carrier28.mjs','Handling28.mjs','render28.json'):
                    script=(ROOT.parent/'graphics'/file).read_text(encoding='utf-8-sig')
                    (harness/file).write_text(script.replace("'../public/","'../"),encoding='utf8')
                source=source.replace('graphics/',harness.name+'/')
                result=execute('node','--input-type=module','-',cwd=folder,code=source)
        else:
            result=execute('node','--input-type=module','-',cwd=folder,code=source)
        passed=re.search(r'\bpass (\d+)',result)
        check(passed and int(passed[1])>0 and re.search(r'\bfail 0\b',result),'Expected passing tests for '+name)
        record.append((name,int(passed[1]),result))
    (DIST/'packaged-drill-checks.txt').write_text('\n'.join(test[2] for test in record),encoding='utf8')
    results=execute('node','verify-drills.mjs',folder)
    check(len(json.loads(results))==6,'Six drill results expected')
    (DIST/'drill-results.json').write_text(results,encoding='utf8')
    n=sum(test[1] for test in record)
    print('Packaged flight tests passed',n,flush=True)
    return n

def evidence(version,number,total,folder,webkit):
    log=json.loads((LIST/'packaged-checks.json').read_text(encoding='utf8'))
    check('V'+version in log['version'] and len(log['shallowButtons'])==2 and all(b['reachable'] for b in log['shallowButtons']),'Briefing regression')
    check(len(log['views'])==7 and not log['issues'] and not log['unexpected'],'Offline browser smoke test')
    check(set(log['warmLinks'])==ROUTES and set(log['coldLinks'])==ROUTES,'Deep link coverage')
    check(log['bridge']==['haptic','text','card','log'],'Native bridge mock coverage')
    check('WebKit flight + pause + resume + quit passed' in webkit and 'V'+version in webkit,'WebKit flight not confirmed')
    check('Checkride, qualification and bolter touch selection passed' in webkit,'WebKit qualification navigation')
    check(len(json.loads((folder/'package.json').read_text())['files'])==log['hashes'],'Wrong hashed asset count')
    check('APK signing certificate verified for local installation only' in (DIST/'build-checks.txt').read_text(encoding='utf8'),'Missing signature proof')
    lines=[]
    for n in ['FinalArc-test.apk','FinalArc-unsigned.aab']:
        file=DIST/n
        lines.append('| '+n+' | '+format(file.stat().st_size,',')+' | '+chr(96)+sha(file)+chr(96)+' |')
    text=(ROOT/'ReportTemplate.md').read_text(encoding='utf8').format(
        version=version,number=number,date=datetime.date.today().strftime('%d %B %Y'),files='\n'.join(lines),
        total=total,count=log['hashes'],links=len(ROUTES))
    (ROOT/'Artifacts.md').write_text(text,encoding='utf8')
    print('Release checks passed',*lines,sep='\n')

def main():
    if not __debug__:raise RuntimeError('Launch Python without -O for all verification checks')
    args=argparse.ArgumentParser()
    args.add_argument('--tools',type=Path,default=CACHE if (CACHE/'jdk.zip').exists() else Path.home()/'.finalarc-build')
    args.add_argument('--metadata-only',action='store_true',help='Update release fields and parse source only')
    args.add_argument('--recheck',action='store_true',help='Reuse previously built Android packages and check their content against the latest source')
    options=args.parse_args()
    version,number=versions()
    jsroot=ROOT if (ROOT/'node_modules/xcode').exists() else CACHE
    native_source_checks(jsroot)
    if options.metadata_only:return
    if not options.recheck:
        print("Building unsigned release bundle and test APK",flush=True)
        result=execute(sys.executable,'-B',ROOT/'build.py','--tools',options.tools.resolve())
        summary='\n'.join(result.splitlines()[-4:])+'\n'
        (DIST/'build-checks.txt').write_text(summary,encoding='utf8')
        print(summary,flush=True)
    with tempfile.TemporaryDirectory(prefix='FinalArc-release-') as name:
        folder=Path(name)
        validate(folder)
        total=tests(folder)
        print('Beginning sequential offline graphics checks',flush=True)
        nodebrowser('capture.mjs',folder,jsroot,WORK/'chromium21')
        webkit=nodebrowser('webkit.mjs',folder,jsroot,CACHE/'wk')
        (DIST/'wk-checks.txt').write_text(webkit,encoding='utf8')
        project()
        validate()
        evidence(version,number,total,folder,webkit)
if __name__=='__main__':main()
