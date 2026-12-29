import asyncio,sys,glob,json
from playwright.async_api import async_playwright
D='/home/claude/dl/node_modules/'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); c=await b.new_context(viewport=dict(width=900,height=780),service_workers='block'); pg=await c.new_page(); pg.on('pageerror',lambda e:print('ERR',str(e)[:300]))
        async def r(route):
            u=route.request.url
            if 'pdf.js/3.11.174/' in u: await route.fulfill(path=D+'pdfjs-dist/build/'+u.split('/')[-1].split('?')[0],headers={'access-control-allow-origin':'*','content-type':'text/javascript'})
            elif 'pdf-lib' in u: await route.fulfill(path=D+'pdf-lib/dist/pdf-lib.min.js',headers={'access-control-allow-origin':'*'})
            elif u.endswith('/app.js'): await route.fulfill(body=open('/home/claude/app/app.js').read().replace('window.BrassApp={','window.BrassApp={makePocket,copyIn,INST,readFile,'),content_type='text/javascript')
            elif u.endswith('/engrave.js'): await route.fulfill(body=open('/home/claude/app/engrave.js').read().replace("const G=(k,x,y,sc)=>out.push(","const G=(k,x,y,sc)=>((window.MISS=window.MISS||{}),GLYPHS[k]||(MISS[k]=1),0)||out.push("),content_type='text/javascript')
            elif 'localhost' in u: await route.continue_()
            else: await route.abort()
        await c.route('**/*',r); await pg.goto('http://localhost:8123/index.html'); await pg.wait_for_timeout(700)
        import base64
        f='/home/claude/checks/data/ms_rnd2.pdf'
        print(await pg.evaluate("""async b=>{ const pdf=Uint8Array.from(atob(b),c=>c.charCodeAt(0)).buffer, A=await BrassApp.readFile({pdf,name:'x'},''), base=A.tracks[0]; const C=o=>structuredClone(o), R={};
          const M={plain:s=>{},emptyFirst:s=>s.bars[0].notes=[],emptyAll:s=>s.bars.forEach(b=>b.notes=[]),emptyMid:s=>s.bars[5].notes=[],emptyLast:s=>s.bars.at(-1).notes=[],oneBar:s=>s.bars.length=1,b128:s=>s.bars[1].notes.forEach(n=>n.b=128),r128:s=>s.bars[1].notes.forEach(n=>{n.r=1;n.b=128}),b0:s=>s.bars[1].notes.forEach(n=>n.b=0),acc3:s=>s.bars[1].notes.forEach(n=>n.acc=3),key9:s=>s.bars.forEach(b=>b.key=9),time0:s=>s.bars[0].time=[0,4],time22:s=>s.bars.forEach(b=>b.time=[2,2]),time128:s=>s.bars.forEach(b=>b.time=[12,8]),high:s=>s.bars[2].notes.forEach(n=>{ if(!n.r){n.o=8;n.m+=36;} }),low:s=>s.bars[2].notes.forEach(n=>{ if(!n.r){n.o=1;n.m-=36;} }),hugeBar:s=>{ s.bars[2].notes=Array.from({length:90},()=>C(s.bars[2].notes[0])); },manyRests:s=>{ for(let i=0;i<140;i++) s.bars.splice(1,0,Object.assign(C(s.bars[1]),{notes:[{r:1,full:1,b:1,dots:0}]})); },volta:s=>{ s.bars[2].volta=1; s.bars[3].volta=2; s.bars[3].vs=[2,3]; },hp:s=>{ s.bars[1].notes[0].hp=1; },sl:s=>{ s.bars.at(-1).notes[0].sl=1; s.bars.at(-1).notes[0].ss=1; },tieEnd:s=>{ const n=s.bars.at(-1).notes.at(-1); n.tie=1; n.ss=1; },noTempo:s=>{ delete s.tempo; },badTempo:s=>{ s.tempo='70'; },title0:s=>{},nan:s=>{ const n=s.bars[1].notes.find(n=>!n.r); if(n) n.m=NaN; }};
          for(const [k,f] of Object.entries(M)) for(const style of ['cards','fold']) for(const inst of ['trumpet','horn','tuba','trombone','alto','drums','flute'].filter(i=>BrassApp.INST[i])){ const t={song:C(base.song),set:C(base.set||{inst}),name:''}; f(t.song); const r={title:k==='title0'?'':'A\u00adb\u0080 “x” – ♭ 😀 Ĩ',tracks:[t],cur:0}; let where='copy'; try{ const q=BrassApp.copyIn({src:'x'},r,inst); where='make'; const o=await BrassApp.makePocket({title:'T',songs:[q],inst,style,paper:'a4',long:'small'},()=>true); if(o.lost.length) throw Error('lost'); }catch(e){ (R[k]=R[k]||[]).push(inst+' '+where+' '+e.message.slice(0,90)+' '+(e.stack||'').split('\\n').slice(1,3).join('|').replace(/http[^ ]*\\//g,'').slice(0,160)); } } return JSON.stringify(Object.fromEntries(Object.entries(R).map(([k,v])=>[k,v.slice(0,2)])),null,1); }""",base64.b64encode(open(f,'rb').read()).decode())); await b.close()
asyncio.run(main())
