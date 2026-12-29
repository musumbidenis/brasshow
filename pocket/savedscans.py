# pocket booklet from a scanned booklet and a full score; a mixed booklet: scanned pages, and PDF pages whose music signs are stored in unusual ways
import asyncio,sys
exec(open('/home/claude/dev/speed.py').read().split('async def main')[0].replace('sys.argv[1]','"8123"').replace('float(sys.argv[2])','1').replace('sys.argv[3:]','[]'))
PORT=sys.argv[1] if len(sys.argv)>1 else '8123'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); c=await b.new_context(viewport=dict(width=390,height=780),service_workers='block'); pg=await c.new_page(); pg.on('pageerror',lambda e:print('ERR',str(e)[:300])); pg.on('console',lambda m:m.type=='error' and 'ERR_FAILED' not in m.text and print('CON',m.text[:200]))
        async def r(route):
            u=route.request.url
            if 'pdf.js/3.11.174/' in u: await route.fulfill(path=D+'pdfjs-dist/build/'+u.split('/')[-1].split('?')[0],headers={'access-control-allow-origin':'*','content-type':'text/javascript'})
            elif 'pdf-lib' in u: await route.fulfill(path=D+'pdf-lib/dist/pdf-lib.min.js',headers={'access-control-allow-origin':'*'})
            elif 'cdn.jsdelivr.net/npm/' in u:
                q=u.split('/npm/')[1].split('?')[0]; import re as _r; q=_r.sub(r'(tesseract\.js(?:-core)?)@[^/]+','\\1',q); await route.fulfill(path='/tmp/oc/node_modules/'+q,headers={'access-control-allow-origin':'*','content-type':'application/wasm' if q.endswith('wasm') else 'text/javascript' if q.endswith('js') else 'application/octet-stream'})
            elif 'localhost' in u: await route.continue_()
            else: await route.abort()
        await c.route('**/*',r); await pg.goto(f'http://localhost:{PORT}/index.html'); await pg.wait_for_timeout(600); await pg.set_input_files('#file','/tmp/bw/book.pdf'); await pg.wait_for_selector('#rvDlg[open]',timeout=90000); print('songs',await pg.evaluate("[...document.querySelectorAll('#rvDlg input[type=text],#rvDlg li')].length")); await pg.screenshot(path='/tmp/t34a.png'); await pg.click('#rvGo')
        for _ in range(900):
            await asyncio.sleep(.1)
            if await pg.evaluate("bkDlg.open&&!bkL.querySelector('.wait')"): break
        await pg.wait_for_timeout(600); print(await pg.evaluate("[...bkL.querySelectorAll('li')].map(l=>l.innerText.replace(/\\s+/g,' ')).join('\\n')")); await pg.screenshot(path='/tmp/t34b.png')
        ready="()=>/^Page|Ready|could not/.test(pkN.textContent)&&pkPrev.style.opacity==='1'"
        async def save(n):
            async with pg.expect_download() as d: await pg.click('#pkSave')
            await (await d.value).save_as('/tmp/pk/'+n)
        await pg.wait_for_timeout(1500)
        print('saved pages', await pg.evaluate("""async()=>{ const d=await new Promise(y=>{const r=indexedDB.open('brass-booklets'); r.onsuccess=()=>y(r.result);}); const f=await new Promise(y=>{const r=d.transaction('files').objectStore('files').getAll(); r.onsuccess=()=>y(r.result);}); return f.map(x=>[x.id.slice(0,4),Object.keys(x.scans||{}).join(),Object.keys(x.pics||{}).join(),x.scans&&Object.values(x.scans).some(q=>q.prep||q.L)]); }"""))
        print('reports',await pg.evaluate("Reports.all().then(L=>L.map(r=>r.sig+' | '+(r.labels||[]).join()+' | '+((r.detail.signs||[])[0]?r.detail.signs.length+' signs':'')+' '+(r.detail.message||'')))"))
        await b.close()
asyncio.run(main())
