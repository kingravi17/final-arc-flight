"""Install or upgrade on an explicitly chosen, disposable Android Studio emulator.
With --installed, run just the link checks on the Play-installed build.
The script never uninstalls, clears data, signs in, submits scores or touches hardware.
"""
import argparse, hashlib, json, re, subprocess, time, xml.etree.ElementTree as ET
from pathlib import Path
from datetime import datetime, timezone

PKG='games.finalarc.flight'
TITLES={'carrier':'Catch the wire','crosswind':'Crosswind watch','storm':'Black squall',
        'wave':'Runway closed','drop':'Lifeline','turn':'Monsoon turn','scan':'Valley survey',
        'glide':'Silent final','emergency':'Emergency flights','gear':'Gear jam','engine':'Engine out','brakes':'Anti-skid loss',
        'flaps':'Half flaps','reserve':'Hydraulic loss','reject':'Touch and go','tower':'Late clearance','energy':'Daily checkride','qualify':'Carrier flights'}
HERE=Path(__file__).resolve().parent
def parse_ui(raw):
    # Do not store a whole accessibility tree, since it may contain pilot details.
    doc=ET.fromstring(raw[raw.index('<hierarchy'):raw.index('</hierarchy>')+12])
    return ' '.join(str(n.attrib.get(key,'')) for n in doc.iter('node')
        if n.attrib.get('package')==PKG for key in ('text','content-desc')).casefold()
def run(args):
    def adb(*cmd,timeout=50):
        p=subprocess.run([args.adb,'-s',args.serial,*map(str,cmd)],text=True,encoding='utf-8',errors='replace',
                         stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=timeout)
        if p.returncode: raise RuntimeError(p.stdout.strip()[:250] or 'adb failed')
        return p.stdout.strip()
    def shell(*cmd):return adb('shell',*cmd)
    def require(ok,reason):
        if not ok:raise RuntimeError(reason)
    require(re.fullmatch('emulator-[0-9]{4,5}',args.serial),'Supply an emulator-NNNN serial')
    require(shell('getprop','ro.kernel.qemu')=='1','This workflow is restricted to emulators')
    require(shell('getprop','sys.boot_completed')=='1','Wait for the emulator to finish booting')
    def version():
        info=shell('dumpsys','package',PKG)
        code=re.search(r'\bversionCode=(\d+)',info)
        return int(code[1]) if code else None
    def install(apk):
        require(apk.is_file(),'Missing APK '+str(apk))
        result=adb('install','-r',apk.resolve(),timeout=180)
        require('Success' in result,result)
        return {'file':apk.name,'sha256':hashlib.sha256(apk.read_bytes()).hexdigest(),'versionCode':version()}
    def briefing(code,cold):
        if cold:shell('am','force-stop',PKG)
        result=shell('am','start','-W','-a','android.intent.action.VIEW','-c','android.intent.category.BROWSABLE',
                     '-d','finalarcflight://mission/'+code,PKG)
        require('Status: ok' in result,'The system did not resolve '+code+' '+result[:160])
        deadline=time.monotonic()+35
        while time.monotonic()<deadline:
            time.sleep(.8)
            try:ui=parse_ui(shell('uiautomator','dump','/dev/tty'))
            except (ET.ParseError,ValueError):continue
            if TITLES[code].casefold() in ui:return
        raise RuntimeError("Missing "+code+" title in game accessibility tree. Verify the WebView version and navigation.")
    log={'time':datetime.now(timezone.utc).isoformat(),'androidApi':shell('getprop','ro.build.version.sdk'),
         'priorVersion':version(),'cold':[],'warm':[],'install':[]}
    if args.previous:
        require(log['priorVersion'] is None,'Use a clean emulator for --previous. No installed data was removed.')
        log['install'].append(install(args.previous))
        briefing('carrier',True)
    if not args.installed: log['install'].append(install(args.apk))
    else: require(not args.previous,'Use the Play testing track itself to upgrade the store build')
    log['versionCode']=version()
    number=int(ET.parse(HERE/'android/AndroidManifest.xml').getroot().get('{http://schemas.android.com/apk/res/android}versionCode'))
    require(number==log['versionCode'],'Unexpected version on the emulator')
    if args.previous:require(log['install'][0]['versionCode']<number,'Expected an older APK for the upgrade')
    for i,code in enumerate(TITLES):
        briefing(code,True)
        log['cold'].append(code)
        other=list(TITLES)[(i+1)%len(TITLES)]
        briefing(other,False)
        log['warm'].append(other)
        print(code,'→',other,'OK',flush=True)
    args.output.write_text(json.dumps(log,indent=2)+'\n',encoding='utf8')
    print(len(log['cold'])+len(log['warm']),'OS-level mission opens passed. Evidence saved to',args.output)
if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--serial',required=True,help='Dedicated Android emulator, e.g. emulator-5554')
    parser.add_argument('--adb',default='adb')
    parser.add_argument('--apk',type=Path,default=HERE/'dist'/'FinalArc-test.apk')
    group=parser.add_mutually_exclusive_group()
    group.add_argument('--previous',type=Path,help='Previous APK with matching test signature for upgrade')
    group.add_argument('--installed',action='store_true',help='Inspect the existing build, e.g. from a Play testing track')
    parser.add_argument('--output',type=Path,default=Path('play-emulator.json'))
    run(parser.parse_args())
