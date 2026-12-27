"""Validate store submission inputs and compare packaged hash inventory with current game files."""
from pathlib import Path
import hashlib, json, plistlib, zipfile, tempfile, struct, xml.etree.ElementTree as ET, argparse
from prepare import ROOT, stage
from build import package_check, sha
DIST=ROOT/'dist'
listing=ROOT/'listing'
def png(path):
    data=path.read_bytes()
    assert data.startswith(b'\x89PNG\r\n\x1a\n')
    w,h,depth,color=struct.unpack('>IIBB',data[16:26])
    assert depth==8
    return w,h,color
def project():
    app=ROOT/'ios/FinalArc'
    for file in [app/'Info.plist', app/'PrivacyInfo.xcprivacy']:
        data=plistlib.loads(file.read_bytes())
        assert data
    for cfg in (app/'Assets.xcassets').rglob('Contents.json'):
        assert json.loads(cfg.read_text())['info']['version']==1
    assert png(app/'Assets.xcassets/AppIcon.appiconset/AppIcon.png')==(1024,1024,2)
    scheme=ROOT/'ios/FinalArc.xcodeproj/xcshareddata/xcschemes/FinalArc.xcscheme'
    target=ET.parse(scheme).find('.//BuildableReference').attrib['BlueprintIdentifier']
    pbx=(ROOT/'ios/FinalArc.xcodeproj/project.pbxproj').read_text()
    assert target+' /* FinalArc */ = {' in pbx
    assert all(item in pbx for item in ('Game.swift','PrivacyInfo.xcprivacy','AppIcon','prepare.py'))
    attrs=ET.parse(DIST/'compiled-manifest.xml').getroot().attrib
    key='{http://schemas.android.com/apk/res/android}'
    version=json.loads((ROOT/'package.json').read_text())['version']
    build=attrs[key+'versionCode']
    assert attrs[key+'versionName']==version and pbx.count('MARKETING_VERSION = '+version+';')==2
    assert pbx.count('CURRENT_PROJECT_VERSION = '+build+';')==2
    assert 'V'+version in (ROOT.parent/'public/app.js').read_text(encoding='utf8')
    assert png(listing/'Play-icon.png')==(512,512,6)
    assert png(listing/'Play-feature.png')==(1024,500,2)
    for pattern,size in [('Android*flight.png',(1920,1080)),('iPhone*flight.png',(2868,1320)),('iPad*flight.png',(2752,2064))]:
        matches=list(listing.glob(pattern))
        assert len(matches)>=(3 if pattern.startswith('Android') else 2)
        for capture in matches: assert png(capture)[:2]==size
    print('PASS · Xcode references, property lists, formats, artwork and seven flight screenshots')
def validate(folder=None):
    bundle=DIST/'FinalArc-unsigned.aab'
    apk=DIST/'FinalArc-test.apk'
    assert package_check(apk,'')==package_check(bundle,'base/')
    for row in (DIST/'SHA256SUMS.txt').read_text().splitlines():
        digest,name=row.split()
        assert sha(DIST/name)==digest
    with tempfile.TemporaryDirectory() as d:
        stage(Path(d))
        current=json.loads((Path(d)/'package.json').read_text())['files']
        for file,prefix in [(bundle,'base/'),(apk,'')]:
            with zipfile.ZipFile(file) as archive:
                packaged=json.loads(archive.read(prefix+'assets/game/package.json'))['files']
                diff=set(current.items()) ^ set(packaged.items())
                if diff:raise ValueError('Rebuild required. New or changed assets: '+repr(sorted({n for n,h in diff})))
                if folder and file==apk:
                    folder.mkdir(parents=True,exist_ok=True)
                    for name in [*current,'package.json']:
                        assert Path(name).name==name
                        (folder/name).write_bytes(archive.read('assets/game/'+name))
    print('PASS · AAB and APK integrity, staged app and public source match')
if __name__=='__main__':
    arg=argparse.ArgumentParser()
    arg.add_argument('--extract',type=Path)
    opts=arg.parse_args()
    project()
    validate(opts.extract)
