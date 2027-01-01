"""Opens the app as a phone would and uses the main things.   python3 smoke.py <app folder>"""
import asyncio,sys,os,functools,threading,http.server
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__)); N=H+'/node_modules/'; app=os.path.abspath(sys.argv[1]); bad=[]
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=app)); threading.Thread(target=srv.serve_forever,daemon=True).start(); U='http://127.0.0.1:%d/index.html'%srv.server_port
def ok(what,x): print('ok  ' if x else 'BAD ',what); bad.extend([] if x else [what])
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); c=await b.new_context(viewport=dict(width=390,height=780),service_workers='block'); await c.add_init_script("localStorage.setItem('bpa-asked',1)"); pg=await c.new_page(); pg.on('pageerror',lambda e:ok('page error: '+str(e)[:200],False))
        async def r(route):
            u=route.request.url
            if 'pdf.js/3.11.174/' in u: await route.fulfill(path=N+'pdfjs-dist/build/'+u.split('/')[-1].split('?')[0],headers={'access-control-allow-origin':'*','content-type':'text/javascript'})
            elif 'pdf-lib' in u: await route.fulfill(path=N+'pdf-lib/dist/pdf-lib.min.js')
            elif u.startswith(U[:16]): await route.continue_()
            else: await route.abort()
        await c.route('**/*',r); await pg.goto(U); await pg.wait_for_timeout(1200); ok('starts with the example tune',await pg.evaluate("title.textContent")=='Jingle Bells'); await pg.click('[data-open=demo]'); await pg.wait_for_timeout(400); ok('note name alone',await pg.evaluate("nn.textContent==='A'&&nf.textContent===''"))
        async def opened(f,name,secs=60):
            await pg.set_input_files('#file',f)
            for _ in range(secs*10):
                await pg.wait_for_timeout(100)
                if await pg.evaluate("title.textContent")==name and not await pg.evaluate("prDlg.open"): return True
            return False
        ok('opens a PDF',await opened(H+'/data/ms_rnd1.pdf','Random 1')); await pg.wait_for_timeout(600); await pg.click('#go'); await pg.wait_for_timeout(5000); ok('plays',await pg.evaluate('BrassApp.tick')>0); await pg.click('#go')
        await pg.click('#menuBtn'); await pg.click('#repBtn'); await pg.click('#sayBtn'); await pg.wait_for_timeout(3500); ok('report has pictures',await pg.locator('#saL li').count()==2); await pg.fill('#saT','x'); await pg.click('#saForm .main'); await pg.wait_for_timeout(1200); ok('report saved',await pg.evaluate("Reports.all().then(L=>L.some(o=>o.kind==='said'&&o.pics.length===2))"))
        await pg.click('#menuBtn'); await pg.click('#checkBtn'); await pg.wait_for_timeout(1200); ok('check the notes',await pg.locator('#systems .eng').count()>0)
        ok('opens a full score',await opened(H+'/data/band1.pdf',await pg.evaluate("''") or 'Band Test 1',2) or await pg.evaluate("BrassApp.rec.tracks.length>5")); await b.close()
asyncio.run(main()); print('OK' if not bad else 'FAILED: '+'; '.join(bad)); sys.exit(1 if bad else 0)
