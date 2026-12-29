# the pocket booklet: choose, order, cover, both styles, long songs, reopen, remove
import asyncio,sys
from playwright.async_api import async_playwright
D='/home/claude/dl/node_modules/'; O='/tmp/pk/'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); c=await b.new_context(viewport=dict(width=390,height=780),device_scale_factor=2,service_workers='block',accept_downloads=True); pg=await c.new_page(); pg.on('pageerror',lambda e:print('ERR',str(e)[:400])); pg.on('console',lambda m:m.type=='error' and 'ERR_FAILED' not in m.text and print('CON',m.text[:300]))
        async def r(route):
            u=route.request.url
            if 'pdf.js/3.11.174/' in u: await route.fulfill(path=D+'pdfjs-dist/build/'+u.split('/')[-1].split('?')[0],headers={'access-control-allow-origin':'*','content-type':'text/javascript'})
            elif 'pdf-lib' in u: await route.fulfill(path=D+'pdf-lib/dist/pdf-lib.min.js',headers={'access-control-allow-origin':'*'})
            elif 'localhost' in u: await route.continue_()
            else: await route.abort()
        await c.route('**/*',r); await pg.goto('http://localhost:8123/index.html'); await pg.wait_for_timeout(700)
        for i in range(8):
            await pg.set_input_files('#file',f'{O}s{i}.musicxml'); await pg.wait_for_timeout(700)
        await pg.evaluate("view==='home'||show('home')"); await pg.wait_for_timeout(400); await pg.screenshot(path=O+'1.png')
        await pg.click('#homeMenu'); await pg.click('#pkNew'); await pg.wait_for_timeout(400); await pg.click('#psL [data-all]'); await pg.wait_for_timeout(200); await pg.screenshot(path=O+'2.png')
        await pg.select_option('#psI','trumpet')
        ready="()=>/^Page|Ready|could not/.test(pkN.textContent)&&pkPrev.style.opacity==='1'"
        await pg.click('#psGo'); await pg.wait_for_function(ready,timeout=60000); await pg.screenshot(path=O+'3.png'); print(await pg.inner_text('#pkI'),'|',await pg.inner_text('#pkLong'))
        async def save(n,btn='#pkSave'):
            async with pg.expect_download() as d: await pg.click(btn)
            f=await d.value; await f.save_as(O+n); print('saved',f.suggested_filename)
        await save('cards.pdf')
        await pg.click('#pkC'); await pg.set_input_files('#pcF',O+'logo.png'); await pg.wait_for_timeout(600); await pg.fill('#pcW','1st CORNET'); await pg.fill('#pcN','Morning Band'); await pg.screenshot(path=O+'4.png'); await pg.click('#pcDlg [data-close]'); await pg.wait_for_timeout(300); await pg.wait_for_function(ready,timeout=60000); await pg.screenshot(path=O+'5.png')
        await pg.locator('#pkF').click(); await pg.wait_for_timeout(600); await pg.screenshot(path=O+'6.png')
        await pg.evaluate("document.querySelector('[name=pg][value=small]').click()"); await pg.wait_for_timeout(300); await pg.wait_for_function(ready,timeout=60000); print(await pg.inner_text('#pkLong')); print(await pg.inner_text('#pkI')); await save('small.pdf')
        await pg.click('#pkO'); await pg.wait_for_timeout(300); await pg.screenshot(path=O+'7.png'); await pg.fill('#poL li:nth-child(8) input','1'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(200); await pg.click('#poL li:nth-child(3) [data-d="1"]'); print([await e.inner_text() for e in await pg.query_selector_all('#poL span')]); await pg.click('#poDlg [data-close]'); await pg.wait_for_timeout(300); await pg.wait_for_function(ready,timeout=60000); print(await pg.inner_text('#pkI')); await save('moved.pdf')
        await pg.evaluate("document.querySelector('[name=pz][value=fold]').click()"); await pg.wait_for_timeout(300); await pg.wait_for_function(ready,timeout=60000); print(await pg.inner_text('#pkI')); await save('fold.pdf'); await save('test.pdf','#pkTest'); await pg.screenshot(path=O+'8.png')
        await pg.evaluate("document.querySelector('[name=pz][value=cards]').click()"); await pg.select_option('#pkP','a6'); await pg.wait_for_timeout(300); await pg.wait_for_function(ready,timeout=60000); print(await pg.inner_text('#pkI')); await save('a6.pdf')
        await pg.evaluate("pkDlg.scrollTop=9999"); await pg.wait_for_timeout(200); await pg.screenshot(path=O+'9.png'); await pg.click('#pkDlg [data-close]')
        await pg.reload(); await pg.wait_for_timeout(700); await pg.evaluate("view==='home'||show('home')"); await pg.wait_for_timeout(400); await pg.screenshot(path=O+'10.png'); await pg.click('[data-kind=pocket]'); await pg.wait_for_timeout(300); await pg.wait_for_function(ready,timeout=60000); print('again',await pg.inner_text('#pkT'),await pg.inner_text('#pkI'))
        print('overflow',await pg.evaluate("[pkDlg.scrollWidth-pkDlg.clientWidth,document.documentElement.scrollWidth-innerWidth]"))
        await pg.add_script_tag(path=D+'axe-core/axe.min.js')
        for d,cl in (('#pkDlg',''),('#poDlg','#pkO'),('#pcDlg','#pkC'),('#psDlg','#pkQ')):
            if cl: await pg.click(cl); await pg.wait_for_timeout(300)
            print('axe',d,await pg.evaluate("d=>axe.run(d).then(r=>r.violations.map(v=>v.id+' '+v.nodes.length+' '+v.nodes[0].html.slice(0,90)))",d))
            if cl: await pg.click(d+' [data-close]'); await pg.wait_for_timeout(200)
        await pg.wait_for_function(ready,timeout=60000); await pg.click('#pkDlg [data-close]'); await pg.wait_for_timeout(500)
        n=await pg.locator('#lib [data-kind=song]').count()
        for k in range(n): await pg.locator('#lib li:has([data-kind=song]) [data-more]').first.click(); await pg.click('#itDel'); await pg.click('#itDel'); await pg.wait_for_timeout(300)
        await pg.click('[data-kind=pocket]'); await pg.wait_for_timeout(300); await pg.wait_for_function(ready,timeout=60000); print('scores gone',await pg.inner_text('#pkI')); await pg.click('#pkDlg [data-close]'); await pg.wait_for_timeout(500); await pg.locator('#lib li:has([data-kind=pocket]) [data-more]').first.click(); await pg.click('#itDel'); await pg.click('#itDel'); await pg.wait_for_timeout(300); print('left',await pg.inner_text('#lib'))
        await b.close()
asyncio.run(main())
