"""Package the single-player game for a subfolder or embedded HTML5 host."""
from pathlib import Path
import zipfile, re, argparse
parser=argparse.ArgumentParser()
parser.add_argument('--pages',action='store_true',help='Make a local-only public demo')
parser.add_argument('--output',type=Path,help='Destination zip file')
args=parser.parse_args()
pages=args.pages
root=Path(__file__).resolve().parent
public=root/'public'
host='https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev'
with zipfile.ZipFile(args.output or root.parent/('FinalArc-Pages.zip' if pages else 'FinalArc-HTML5.zip'),'w',zipfile.ZIP_DEFLATED,compresslevel=5) as z:
 for path in sorted(public.iterdir()):
    name=path.name
    if name in ('_headers','_redirects','_routes.json','worker.js','sw.js','app.webmanifest','refresh.html','performance.html'):continue
    if path.suffix not in ('.js','.css','.html') or name=='three.js':
        z.write(path,name)
        continue
    s=path.read_text(encoding='utf-8-sig')
    if name=='app.js':
        s=s.split("let updates\ntry { updates = navigator.serviceWorker")[0]
        s=s.replace("location.origin",repr(host))
        s=re.sub(r"\$\('#install'\)\.hidden =\s*matchMedia[^\n]*navigator\.standalone","$('#install').hidden = true",s)
        s=s.replace('<a href="refresh.html">Update game</a>',f'<a target="_blank" rel="noopener" href="{host}/refresh">Online edition</a>')
        s=s.replace('href="/refresh"','href="./"')
        s=s.replace('Leaderboard <small','Local board <small')
    if name=='recorder.js':
        s=re.sub(r"const enabled = \(\) => get\('sharingChoice25'\)[^\n]*","const enabled = () => false",s)
    if name=='logbook.js':
        s=s.replace("device = tab === 'history' && !journal.enabled()","device = true")
        s=s.replace('id="logSource"','id="logSource" hidden').replace('id="sharePaths"','id="sharePaths" disabled').replace('class="erasePanel25"','class="erasePanel25" hidden')
        s=re.sub(r"<p>This device keeps a log.*?</p>","<p>Flight logs and scores in this single-player build stay on this device.</p>",s)
    if name.endswith('.html'):s=s.replace('href="/"','href="./"')
    if name in ('privacy.html','support.html'):
        s=s.replace('<main>', '<main><aside>Single-player HTML5 edition. Scores and paths stay local. The instructions about cloud sharing and removal below apply only to the online game. Live weather can still contact Open-Meteo.</aside>',1)
    if name=='index.html':
        s=s.replace('<html lang="en">','<html lang="en" data-local>')
        if pages:
            # The public demo fetches only local files and optional simulated weather.
            policy="default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://api.open-meteo.com blob: data:; img-src 'self' data: blob:; media-src 'self' data: blob:; worker-src 'self' blob:"
            s=s.replace('<head>','<head><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="'+policy+'">',1)
            assert 'Content-Security-Policy' in s
        s=s.replace('<link rel="manifest" href="app.webmanifest" />','<script src="portable25.js"></script>')
    s=re.sub(r"""(['"\x60])/(?!/|api\b)(?=[a-zA-Z_\-]|['"]\s*\+)""",r'\1./',s)
    z.writestr(name,s.encode('utf-8'))
 z.writestr('portable25.js',"""(() => {
   const send=window.fetch.bind(window)
   window.fetch=(resource,init)=>{
     const path=new URL(resource instanceof Request?resource.url:resource,document.baseURI)
     if(path.origin===location.origin&&/^\\/api(?:\\/|$)/.test(path.pathname))
       return Promise.resolve(new Response('{}',{status:503}))
     return send(resource,init)
   }
 })()""")
print('HTML5 archive verified',len(z.namelist()))

