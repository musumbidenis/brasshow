"""The way from one version to the next, with the saved copy in use:  python3 update.py <app folder>"""
import sys, os, shutil, tempfile, threading, functools, http.server, asyncio
from playwright.async_api import async_playwright
H = os.path.dirname(os.path.abspath(__file__)); D = tempfile.mkdtemp() + '/app'
shutil.copytree(sys.argv[1], D, ignore=shutil.ignore_patterns('.git', 'node_modules')); bad = []
def ok(t, v, x=''):
    print('ok  ' if v else 'BAD ', t, x if not v else ''); v or bad.append(t)
def version(v):
    import re
    for f, a in (('index.html', r'data-v="[^"]+"'), ('js/start.js', r"const PAGE = '[^']+'")):
        s = open(f'{D}/{f}').read(); open(f'{D}/{f}', 'w').write(re.sub(a, f'data-v="{v}"' if f[0] == 'i' else f"const PAGE = '{v}'", s, count=1))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s, *a): pass
S = http.server.ThreadingHTTPServer(('localhost', 0), functools.partial(Q, directory=D)); threading.Thread(target=S.serve_forever, daemon=True).start(); U = f'http://localhost:{S.server_port}/'
async def main():
    async with async_playwright() as p:
        exe = '/usr/bin/google-chrome'; b = await p.chromium.launch(executable_path=exe if os.path.exists(exe) else None); c = await b.new_context(viewport=dict(width=390, height=780))
        await c.add_init_script("localStorage.setItem('bpa-asked',1);")
        async def until(g, x, t=25):
            for _ in range(t * 5):
                try:
                    if await g.evaluate(f'(async()=>({x}))()'): return True
                except Exception: pass
                await asyncio.sleep(.2)
            return False
        version('v1'); g = await c.new_page(); await g.goto(U)
        ok('the app is saved for use without internet', await until(g, "navigator.serviceWorker.controller&&(await caches.keys()).length>0&&!!(await caches.match(location.origin+'/js/home.js'))", 60))
        # open, in use, and the news comes while music is on the screen
        await g.click('[data-open=demo]'); await until(g, "view==='play'"); version('v2')
        await g.evaluate("dispatchEvent(new Event('online'))")
        ok('the player is told of a new version', await until(g, "/new version/.test(document.getElementById('toast').textContent)&&!document.getElementById('toast').hidden"))
        await asyncio.sleep(6); ok('music on the screen is not taken away', await g.evaluate("PAGE+view") == 'v1play')
        await g.evaluate("toast('Something else',300)"); await g.evaluate("show('home')")
        ok('back in My music the new version comes by itself', await until(g, "PAGE==='v2'", 15), await g.evaluate('PAGE'))
        # a window that missed the news
        await asyncio.sleep(2); await g.mouse.click(200, 5); version('v3'); await g.click('[data-open=demo]'); await until(g, "view==='play'")
        h = await c.new_page(); await h.goto(U); ok('another window fetches the next version', await until(h, "PAGE==='v3'", 30))
        await g.bring_to_front(); await g.evaluate("document.getElementById('toast').hidden=true"); await g.evaluate("show('home')"); await g.evaluate("dispatchEvent(new Event('online'))")
        ok('a window that missed the news catches up', await until(g, "PAGE==='v3'", 20), await g.evaluate('PAGE'))
        await asyncio.sleep(7); t = await g.evaluate('performance.timeOrigin'); await asyncio.sleep(7); ok('and then stays as it is', t == await g.evaluate('performance.timeOrigin'))
        await b.close()
asyncio.run(main()); print('FAILED: ' + '; '.join(bad) if bad else 'OK'); sys.exit(bool(bad))
