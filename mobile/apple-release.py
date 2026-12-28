"""Verify the Apple app, run isolated Mac simulator sessions or create a local signed archive.

Usage in mobile: python3 -B apple-release.py check | smoke | archive
No command uploads an app, touches an existing simulator or submits a store listing.
"""
import argparse
import contextlib
import hashlib
import json
import os
import platform
import plistlib
import re
import subprocess
import sys
import tempfile
import time
import uuid
import xml.etree.ElementTree as ET
from pathlib import Path
from prepare import ROOT, SITE, stage

PROJ = ROOT / 'ios/FinalArc.xcodeproj'
SOURCE = ROOT / 'ios/FinalArc'
ROUTES = dict(wave='Runway closed', drop='Lifeline', turn='Monsoon turn', scan='Valley survey',
              glide='Silent final', carrier='Catch the wire', crosswind='Crosswind watch',
              storm='Black squall', emergency='Emergency flights', gear='Gear jam', engine='Engine out', brakes='Anti-skid loss',
              flaps='Half flaps', reserve='Hydraulic loss', reject='Touch and go', tower='Late clearance', energy='Daily checkride', qualify='Carrier flights')
HISTORY = ['#startMission', '#pause', '#resume', '#pause', '#quit']


def require(value, message):
    if not value:
        raise RuntimeError(message)


def run(*args, log=None):
    out = subprocess.run([str(s) for s in args], cwd=ROOT, stdout=subprocess.PIPE,
                         stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='replace')
    if log:
        Path(log).write_text(out.stdout, encoding='utf8')
    require(out.returncode == 0, f"{args[0]} failed. {out.stdout[-2800:]}")
    return out.stdout.strip()


def plist(file):
    return plistlib.loads(file.read_bytes())


def payload(folder):
    # Rebuild from this checkout. Trusting only the enclosed manifest
    # would allow a valid but outdated build to pass as current.
    manifest = folder / 'package.json'
    inventory = json.loads(manifest.read_bytes())['files']
    require(set(p.name for p in folder.iterdir()) == set(inventory) | {'package.json'}, 'Unexpected asset list')
    for name, digest in inventory.items():
        f = folder / name
        require(f.is_file() and not f.is_symlink() and hashlib.sha256(f.read_bytes()).hexdigest() == digest,
                f'Asset verification failed for {name}')
    with tempfile.TemporaryDirectory() as temp:
        stage(Path(temp))
        require(json.loads((Path(temp) / 'package.json').read_bytes()) == json.loads(manifest.read_bytes()),
                'Built assets differ from this game')
    return len(inventory)


def project():
    spec = (PROJ / 'project.pbxproj').read_text(encoding='utf-8')
    info = plist(SOURCE / 'Info.plist')
    scheme = ET.parse(PROJ / 'xcshareddata/xcschemes/FinalArc.xcscheme')
    require(scheme.find('ArchiveAction').get('buildConfiguration') == 'Release', 'Unexpected archive configuration')
    require('finalarcflight' in info['CFBundleURLTypes'][0]['CFBundleURLSchemes'], 'Mission scheme missing')
    require(plist(SOURCE/'PrivacyInfo.xcprivacy')['NSPrivacyTracking'] is False, 'Review tracking declaration')
    require('FLIGHT_SMOKE' not in spec, 'Test probe must never be enabled by default')
    swift = (SOURCE / 'Game.swift').read_text(encoding='utf8')
    require(all('"'+s+'"' in swift for s in ROUTES), 'Swift route inventory incomplete')
    icon = (SOURCE / 'Assets.xcassets/AppIcon.appiconset/AppIcon.png').read_bytes()
    require(icon[16:24] == bytes.fromhex('0000040000000400') and icon[25] == 2, 'Expected opaque 1024x1024 RGB icon')
    def setting(key):
        values = re.findall(r'^\s*' + key + r' = ([\w.-]+);', spec, re.M)
        require(len(values) == 2 and len(set(values)) == 1, 'Inconsistent ' + key)
        return values[0]
    version = setting('MARKETING_VERSION')
    build = setting('CURRENT_PROJECT_VERSION')
    major, minor, patch = map(int, version.split('.'))
    require(int(build) == major*10000 + minor*100 + patch, 'Unexpected native build number')
    require('final-arc-v'+version in (SITE/'sw.js').read_text(encoding='utf8')
            and 'V'+version in (SITE/'app.js').read_text(encoding='utf8'), 'Web and Apple versions differ')
    return dict(version=version, build=build, identifier=setting('PRODUCT_BUNDLE_IDENTIFIER'))


def inspect_app(app, expected, simulator):
    info = plist(app / 'Info.plist')
    for key, field in [('identifier','CFBundleIdentifier'),('version','CFBundleShortVersionString'),('build','CFBundleVersion')]:
        require(expected[key] == info[field], 'Incorrect '+field)
    require(set(info['UIDeviceFamily']) == {1,2}, 'iPhone and iPad device families required')
    require('finalarcflight' in info['CFBundleURLTypes'][0]['CFBundleURLSchemes'], 'URL scheme not packaged')
    require(plist(app / 'PrivacyInfo.xcprivacy') == plist(SOURCE / 'PrivacyInfo.xcprivacy'), 'Privacy manifest mismatch')
    require((app / 'Assets.car').is_file(), 'Compiled icon catalog missing')
    probe = b'arc-smoke-marker' in (app / info['CFBundleExecutable']).read_bytes()
    require(probe == simulator, 'Instrumentation found in archive or absent from smoke build')
    return payload(app / 'FlightAssets')


def sim(*args):
    return run('xcrun','simctl',*args)


def choose(data, family):
    versions = sorted([r for r in data['runtimes'] if r.get('isAvailable') and '.iOS-' in r['identifier']],
                      key=lambda r:tuple(map(int,r['version'].split('.'))), reverse=True)
    preferred = 'Pro-Max' if family == 'iPhone' else 'Pro-13'
    for runtime in versions:
        kinds = runtime.get('supportedDeviceTypes') or data['devicetypes']
        candidates = [k['identifier'] for k in kinds if k['name'].startswith(family)]
        if candidates:
            return next((s for s in candidates if preferred in s), candidates[0]), runtime['identifier']
    raise RuntimeError('Install an iOS simulator runtime for '+family+' in Xcode Settings → Components.')


@contextlib.contextmanager
def temporary_device(family):
    model, runtime = choose(json.loads(sim('list','-j')), family)
    name = 'FinalArc-'+uuid.uuid4().hex[:12]
    # Only ever dispose of the device created for this invocation.
    udid = str(uuid.UUID(sim('create', name, model, runtime))).upper()
    try:
        sim('boot',udid)
        sim('bootstatus',udid,'-b')
        yield udid, model, runtime
    finally:
        devices = json.loads(sim('list','devices','-j'))['devices']
        if any(d['udid'].upper() == udid and d['name'] == name for group in devices.values() for d in group):
            try:
                sim('shutdown',udid)
            finally:
                sim('delete',udid)


def wait_for(file, expected, *, heading=None, flight=False, marker=None, timeout=55):
    until = time.monotonic()+timeout
    data = {}
    while time.monotonic() < until:
        if file.is_file():
            data = json.loads(file.read_bytes())
            require(not data.get('errors'), 'WebKit error '+repr(data['errors']))
            if data.get('ready') and (data.get('heading') == heading if heading else data.get('home')):
                require('V'+expected['version'] in (data.get('version') or ''), 'Wrong simulator app version')
                require(data.get('marker') and (marker is None or marker == data['marker']), 'Storage marker lost')
                if not flight or data.get('history') == HISTORY:
                    return data['marker']
        time.sleep(.25)
    raise RuntimeError(f"Timed out waiting for {heading or 'home'}. Last report {data!r}")


def exercise(app, expected, family, out):
    identifier = expected['identifier']
    with temporary_device(family) as (device, model, runtime):
        def install():
            sim('install',device,app)
            return Path(sim('get_app_container',device,identifier,'data')) / 'tmp/arc-smoke.json'
        def launch(*args):
            sim('launch',device,identifier,*args)
        def open_link(key):
            sim('openurl',device,'finalarcflight://mission/'+key)
        def capture(label):
            sim('io',device,'screenshot',out / (family+'-'+label+'.png'))
        report = install()
        launch()
        marker = wait_for(report,expected)
        capture('home')
        for key, title in ROUTES.items():
            open_link(key)
            wait_for(report,expected,heading=title,marker=marker)
        for key, title in ROUTES.items():
            sim('terminate',device,identifier)
            report.unlink(missing_ok=True)
            open_link(key)
            wait_for(report,expected,heading=title,marker=marker)
            if key in ('storm','qualify'):
                capture(key)
        sim('terminate',device,identifier)
        report = install()
        report.unlink(missing_ok=True)
        launch('-ArcSmokeFlight')
        wait_for(report,expected,marker=marker)
        open_link('storm')
        wait_for(report,expected,marker=marker,flight=True)
        return dict(model=model, runtime=runtime, cold=list(ROUTES), warm=list(ROUTES),
                    sameBuildReinstall=True, storm=HISTORY)


def build(args, expected):
    require(platform.system() == 'Darwin','The smoke and archive commands require macOS and Xcode.')
    toolchain = run('xcodebuild','-version')
    sdk = run('xcrun','--sdk','iphoneos','--show-sdk-version')
    require(int(sdk.split('.')[0]) >= 26 and int(re.search(r'Xcode (\d+)', toolchain)[1])>=26,
            'Select Xcode 26 or later and the iOS 26 or later SDK.')
    out = Path(args.out).expanduser().resolve() if args.out else Path(tempfile.mkdtemp(
        prefix='FinalArc-'+args.command+'-',dir=Path.home()))
    out.mkdir(parents=True, exist_ok=True)
    require(not any(out.iterdir()), 'Use an empty output directory')
    print('Evidence folder:',out,flush=True)
    job = ['xcodebuild','-project',PROJ,'-scheme','FinalArc','-derivedDataPath',out/'Build']
    result = dict(expected, xcode=toolchain, sdk=sdk, mode=args.command)
    if args.command == 'smoke':
        job.extend(['-configuration','Debug','-destination','generic/platform=iOS Simulator',
                    'SWIFT_ACTIVE_COMPILATION_CONDITIONS=DEBUG FLIGHT_SMOKE','build'])
        run(*job,log=out/'xcodebuild.log')
        app = out/'Build/Build/Products/Debug-iphonesimulator/FinalArc.app'
        result['assetCount'] = inspect_app(app,expected,True)
        for family in ['iPhone','iPad']:
            result[family] = exercise(app,expected,family,out)
            print(family,'passed',flush=True)
    else:
        team = os.environ.get('APPLE_TEAM_ID','')
        require(re.fullmatch('[A-Z0-9]{10}',team),'Set APPLE_TEAM_ID to your Apple developer team ID')
        bundle = args.identifier or expected['identifier']
        require(re.fullmatch(r'[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+',bundle),'Invalid bundle ID')
        expected['identifier']=result['identifier']=bundle
        archive = out/'FinalArc.xcarchive'
        job.extend(['-configuration','Release','-destination','generic/platform=iOS','-archivePath',archive,
                   'DEVELOPMENT_TEAM='+team,'PRODUCT_BUNDLE_IDENTIFIER='+bundle,
                   'CODE_SIGN_STYLE=Automatic','CODE_SIGNING_ALLOWED=YES'])
        if args.provision:
            job.append('-allowProvisioningUpdates')
        run(*job,'archive',log=out/'xcodebuild.log')
        app = archive/'Products/Applications/FinalArc.app'
        result['assetCount'] = inspect_app(app,expected,False)
        run('codesign','--verify','--strict','--deep',app)
        signature = run('codesign','-dv','--verbose=4',app)
        require('TeamIdentifier='+team in signature, 'Archive signed by a different team')
        result['verifiedTeamSignature']=True
        print('Open in Organizer:', archive)
    (out/'report.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf8')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command',choices=['check','smoke','archive'])
    parser.add_argument('--identifier',help='Use a confirmed bundle ID when archiving')
    parser.add_argument('--out',help='Empty output directory for smoke or archive')
    parser.add_argument('--provision',action='store_true',help='Allow Xcode to request provisioning updates when archiving')
    args = parser.parse_args()
    require(args.command == 'archive' or not (args.identifier or args.provision), 'Signing options require archive')
    expected = project()
    print(expected,flush=True)
    if args.command == 'check':
        with tempfile.TemporaryDirectory() as temp:
            stage(Path(temp))
            print('Validated',payload(Path(temp)),'game assets against the manifest')
    else:
        build(args,expected)


if __name__=='__main__':
    try:
        main()
    except RuntimeError as exc:
        sys.exit(str(exc))


