"""Collect the browser game locally. Never include remote scripts or runtime code updates."""
import argparse, hashlib, json, re
from pathlib import Path
ROOT = Path(__file__).resolve().parent
SITE = ROOT.parent/'public'
HOST = 'https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev'
def stage(out):
    out.mkdir(parents=True,exist_ok=True)
    if out.resolve()==SITE.resolve(): raise ValueError("Use a separate staging directory")
    skip={'sw.js','refresh.html','app.webmanifest','_routes.json','performance.html'}
    entries={}
    def add(name,data):
        if isinstance(data,str): data=data.encode('utf-8')
        (out/name).write_bytes(data)
        entries[name]=hashlib.sha256(data).hexdigest()
    for path in sorted(SITE.iterdir()):
        if path.is_dir() or path.name in skip or path.name.startswith(('.', '_')): continue
        if path.suffix=='.html':
            src=path.read_text(encoding='utf-8-sig')
            src=src.replace('<link rel="manifest" href="app.webmanifest" />','')
            src=src.replace('<head>', '<head>\n    <script src="native.js"></script>',1)
            if 'native.js' not in src: src=src.replace('<html lang="en">','<html lang="en">\n<script src="native.js"></script>',1)
            src=src.replace('href="/refresh"','href="/"')
            add(path.name,src)
        elif path.name=='app.js':
            src=path.read_text(encoding='utf-8-sig')
            assert 'let updates' in src and 'navigator.serviceWorker' in src, "Check service-worker handling"
            src=src.split('let updates\ntry { updates = navigator.serviceWorker')[0]
            assert 'navigator.serviceWorker' not in src
            src += """
// Warm launch from a native mission link uses the same briefing as the menu.
window.arcBrief = code => {
  if (['carrier','crosswind','storm'].includes(code)) { ops.carrier(code); return true }
  if (code==='qualify') { ops.qualify('carrier'); return true }
  if (code==='energy') { exam27.brief(); return true }
  return Boolean(express.open(code))
}
"""
            src=src.replace('location.origin',json.dumps(HOST))
            src=re.sub(r"""\$\('#install'\)\.hidden =\s*matchMedia\('\(display-mode: standalone\)'\)\.matches \|\| !!navigator\.standalone""", "$('#install').hidden = true", src)
            assert "$('#install').hidden =\n    matchMedia" not in src
            src=src.replace('<a href="refresh.html">Update game</a>', '<span>Installed offline</span>')
            add(path.name,src)
        else: add(path.name,path.read_bytes())
    add('native.js',(ROOT/'native.js').read_text(encoding='utf-8').replace('__HOST__',HOST))
    assert not any(n in entries for n in skip)
    assert {'app.js','index.html','native.js','three.js','sorties26.js','sorties26.css',
            'hudson42.js','hudsonUI42.js','hudson42.css','hudson42.webp','hudsonCity42.js','hudsonJet42.js','hudsonBoats42.js','hudsonScene42.js','river42.js','riverNormals42.webp','riverNormals42-lite.webp','splash42.webp','splash42-lite.webp',
            'material42.js','clouds42.js','water42.js','shadows42.js',
            'facade42.webp','paving42.webp','facade42-lite.webp','paving42-lite.webp',
            'corridor41.js','wind41.js','facades41.js','collision41.js','impact41.js','goaround34.js','fuel34.js','diversion34.js','radio34.js','radio34.css',
            'runs34.js','ledger34.js','runView34.js','runs34.css','cover-BOM-Dusk.webp','cover-MAA-Day.webp',
            'flaps33.js','reserve33.js','traction33.js','op33-flaps.webp','op33-reserve.webp',
            'stick28.css','stick28.js','district28.js','district28.webp','district28-1.webp','checkride27.js','parcels27.webp','parcels27-1.webp','support.html','privacy.html'} <= entries.keys()
    for page in ('support.html','privacy.html'):
        assert 'href="mailto:' in (out/page).read_text(encoding='utf8'), f'Missing email link in {page}'
    extra={f.name for f in out.iterdir() if f.is_file()}-entries.keys()-{'package.json'}
    if extra: raise ValueError("Stale web assets. Build into a fresh directory. "+repr(extra))
    add('package.json',json.dumps(dict(type="module",site=HOST,files=entries),separators=(',',':')))
    print("Bundled",len(entries),"files",hashlib.sha256((out/'package.json').read_bytes()).hexdigest())
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('destination',type=Path)
    stage(parser.parse_args().destination)
