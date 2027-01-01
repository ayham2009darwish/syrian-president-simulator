"""Private offline export of the local test build with MIT notice."""
from pathlib import Path
import base64, json, re, subprocess
base = Path(__file__).resolve().parents[1]
dist=base/'dist'
assets=dist/'assets'
# Pin the filename to the bundled game rather than a later docs-only commit.
version = re.search(r'<meta name="commit-hash" content="([a-f0-9]+)"', (dist / 'index.html').read_text())
if not version:
    raise RuntimeError('Run npm run build from a git checkout before exporting.')
sha = version[1]
output = dist / f'Phoenix-v4-{sha}.html'
def esc(data):
    return json.dumps(data,ensure_ascii=False).replace('<','\\u003c')
def b64(path):
    return base64.b64encode(path.read_bytes()).decode('ascii')
worker=next(assets.glob('century.worker-*.js'))
pages={'main':'index.html','extras':'extras/index.html','crisis':'extras/crisis/index.html','dossier':'extras/dossier/index.html'}
head=(dist/'index.html').read_text().split('<script type="module"')[0]
head=re.sub(r'<link[^>]*>','',head)
head=head.replace('<head>',"""<head>
    <meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob: data:; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; media-src data:; worker-src blob: data:; connect-src 'none'">
    <link rel="icon" href="data:,">""")
if not (base / 'node_modules/.bin/esbuild').exists():
    raise RuntimeError('Install the locked development dependencies with npm ci.')
data=[head,'<!--\n'+(base/'LICENSE').read_text()+'-->','</head><body><div id="app"></div><script>']
css={}
layouts={}
for k,file in pages.items():
    text=(dist/file).read_text()
    entry=assets/re.search('type="module" crossorigin src="[^"]*/([^"]+)"',text)[1]
    stylefiles=re.findall('rel="stylesheet" crossorigin href="[^"]*/([^"]+)"',text)
    for name in stylefiles:
        style=(assets/name).read_text()
        style=re.sub(r'url\((\.\./fonts/[^)]+)\)',lambda m:'url(data:font/woff2;base64,'+b64(assets/m[1])+')',style)
        css[name]=style
    layouts[k]={'title':re.search(r'<title>(.*?)</title>',text)[1], 'styles':stylefiles,
        'body':re.search(r'<body class="([^"]*)"',text)[1],'app':re.search(r'<div id="app"(?: class="([^"]*)")?>',text)[1] or ''}
    js=entry.read_text()
    if k=='main':
        js,n=re.subn(r'new URL\(new URL\(`century.worker-[^`]+`,import.meta.url\).href,``\+import.meta.url\)',lambda m:"URL.createObjectURL(new Blob([atob('"+b64(worker)+"')],{type:'text/javascript'}))",js)
        if n != 1:
            raise RuntimeError('Cannot inline the century worker. Check the Vite output format.')
    compiled=subprocess.run([str(base/'node_modules/.bin/esbuild'),'--bundle','--format=iife','--minify','--target=es2020','--log-level=error','--define:import.meta.url=location.href'],input=js,cwd=assets,text=True,check=True,capture_output=True).stdout
    if '</script' in compiled.lower():
        raise RuntimeError('An unexpected script end tag would break the offline file.')
    data.append('function run_'+k+'(){'+compiled+'}')
data.append('const sheets='+esc(css)+', pages='+esc(layouts)+';')
data.append("""
const key = Object.hasOwn(pages,location.hash.slice(1)) ? location.hash.slice(1) : 'main';
const current=pages[key];
document.title=current.title;
document.body.className=current.body;
document.getElementById('app').className=current.app;
for(const id of current.styles){
  const style=document.createElement('style');style.textContent=sheets[id];document.head.append(style);
}
const paths = {'./extras/index.html':'extras','../':'main','./dossier/index.html':'dossier','./crisis/index.html':'crisis','../index.html':'extras'};
document.addEventListener('click',e=>{
  const href=e.target.closest('a')?.getAttribute('href');
  if(!Object.hasOwn(paths,href))return;
  e.preventDefault();location.hash=paths[href];
},true);
addEventListener('hashchange',()=>location.reload());
({main:run_main,crisis:run_crisis,extras:run_extras,dossier:run_dossier})[key]();
</script></body></html>""")
output.write_text('\n'.join(data))
print(output,output.stat().st_size)
