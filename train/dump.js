// what the page reader saw on a clean PDF page, written down as a scene that can be drawn again in any music font
global.window=globalThis;const fs=require('fs');let src=fs.readFileSync('/home/claude/app/reader.js','utf8');
const R=(a,b)=>{ if(src.split(a).length!==2) throw Error('patch '+a.slice(0,50)); src=src.replace(a,b); };
R("small.push({c:c.c,x,x0:b.x0,x1:b.x1,y:yo,st:s,","small.push({src:b,t,b,c:c.c,x,x0:b.x0,x1:b.x1,y:yo,st:s,");
R("sym.push({c:c.c,s:c.s,x,","sym.push({src:b,t,c:c.c,s:c.s,x,");
R("if(st) small.push({c:c2.c,x:(g.b.x0+g.b.x1)/2,","if(st) small.push({src:g.b,t:c2.t,b:g.b,c:c2.c,x:(g.b.x0+g.b.x1)/2,");
R("  const parts=Math.max(...groups.map(g=>g.s.length));","  if(opt.tap){ opt.tap({pg,ST,S,sym,small,beams,curves,V:sv.V,H:sv.H,txt,rest:sv.rest}); return {staves:0,bars:[],parts:1}; }\n  const parts=Math.max(...groups.map(g=>g.s.length));");
eval(src);require('/home/claude/app/music.js');const p=require('/home/claude/dl/node_modules/pdfjs-dist/legacy/build/pdf.js');Reader.setTemplates(eval(fs.readFileSync('/home/claude/app/symbols.js','utf8')+';SYMBOLS'));
const r2=v=>Math.round(v*100)/100, P=p=>p.map(q=>q.map(r2));
function scene(o){ const {pg,ST,S,sym,small,beams,curves,V}=o, used=new Set([...sym,...small].map(q=>q.src)), K=[];
  const place=(q,sm)=>{ const h=(q.b.y1-q.b.y0),cx=(q.b.x0+q.b.x1)/2,cy=(q.b.y0+q.b.y1)/2,k=q.t&&q.t.h>.3?h/q.t.h:S; return {c:(sm?'small:':'')+q.c,ox:r2(q.t&&q.t.w!==undefined?cx+q.t.dx*k:cx),oy:r2(q.t&&q.t.w!==undefined?cy+q.t.dy*k:cy),k:r2(k),cx:r2(cx),cy:r2(cy)}; };
  const syms=sym.map(q=>place(q)).concat(small.map(q=>place(q,1)));
  const heads=sym.filter(q=>/^head/.test(q.c)), stems=[], bars=[], lines=[];
  for(const v of V){ if(v.s) used.add(v.s.b); const L=v.y1-v.y0; const hs=v.w<S*.35&&L>S*1.5?heads.filter(q=>q.c!=='headWhole'&&Math.min(Math.abs(v.x-q.b.x0),Math.abs(v.x-q.b.x1))<S*.28&&q.cy>v.y0-S*.7&&q.cy<v.y1+S*.7):[];
    if(hs.length){ const a=Math.min(...hs.map(q=>Math.abs(q.cy-v.y0))),b=Math.min(...hs.map(q=>Math.abs(q.cy-v.y1))); const up=b<a; stems.push({x:r2(v.x),y0:r2(v.y0),y1:r2(v.y1),up}); K.push([up?'tipU':'tipD',r2(v.x),r2(up?v.y0:v.y1)]);
      for(const m of beams){ if(m.x0-S*.3>v.x||m.x1+S*.3<v.x||m.x1-m.x0>S*60) continue; const y=m.y(v.x); if(y<v.y0-S*.5||y>v.y1+S*.5||hs.some(q=>Math.abs(y-q.cy)<S*.8)) continue; if(m.th<.3) continue; K.push(['beam',r2(v.x),r2(y)]); } }
    else { let hit=false; for(const s of ST) if(v.y0<=s.top+S*.2&&v.y1>=s.bot-S*.2&&v.x>s.x0+S&&v.x<s.x1+S*.5){ hit=true; K.push([v.w>S*.3?'barT':'bar',r2(v.x),r2((s.top+s.bot)/2)]); } }
    lines.push([r2(v.x),r2(v.y0),r2(v.x),r2(v.y1),r2(v.w)]); }
  for(const m of beams){ const s=ST.find(s=>Math.abs(m.y((m.x0+m.x1)/2)-(s.top+s.bot)/2)<S*.4&&m.x1>s.x0&&m.x0<s.x1); if(s&&m.x1-m.x0>S*2&&m.th>.4&&!stems.some(v=>v.x>m.x0-1&&v.x<m.x1+1)) K.push(['mrest',r2((m.x0+m.x1)/2),r2(m.y((m.x0+m.x1)/2))]); }
  for(const c of curves){ if(used.has(c.b)) continue; const w=(c.b.x1-c.b.x0)/S,h=(c.b.y1-c.b.y0)/S; if(w<1||h>9||h>w*2) continue; const p=c.polys[0]; let l=0,r=0; for(let i=0;i<p.length;i+=2){ if(p[i]<p[l])l=i; if(p[i]>p[r])r=i; } K.push(['curveL',r2(p[l]),r2(p[l+1])],['curveR',r2(p[r]),r2(p[r+1])]); }
  const T=o.txt; for(const t of T) if(t.u==='3'&&!t.music&&/ital|BI|It/i.test(t.font||'')&&!T.some(q=>q!==t&&Math.abs(q.y-t.y)<S&&Math.abs(q.x-t.x)<S*1.2)&&ST.some(s=>t.x>s.x0+S*4&&t.y>s.top-S*8&&t.y<s.bot+S*8)) K.push(['trip',r2(t.x),r2(t.y)]);
  for(const q of syms) K.push([q.c,q.cx,q.cy,q.oy]);
  const seen=new Set(), K2=K.filter(k=>{ for(const dx of [-1,0,1]) for(const dy of [-1,0,1]) if(seen.has(k[0]+(Math.round(k[1]/S/.12)+dx)+'/'+(Math.round(k[2]/S/.12)+dy))) return false; seen.add(k[0]+Math.round(k[1]/S/.12)+'/'+Math.round(k[2]/S/.12)); return true; });
  const staff=new Set(); for(const l of pg.hl) if(ST.some(s=>s.ys.some(y=>Math.abs(y-l.y)<.3)&&l.x1>s.x0-1&&l.x0<s.x1+1)) staff.add(l);
  const polys=[]; for(const g of pg.glyphs) if(g.polys&&!used.has(g.b)) polys.push(P(g.polys)); for(const s of pg.shapes) if(!used.has(s.b)){ const flat=s.b.y1-s.b.y0<1.2&&ST.some(q=>q.ys.some(y=>Math.abs(y-(s.b.y0+s.b.y1)/2)<.3)&&s.b.x1-s.b.x0>40); if(!flat) polys.push(P(s.polys)); }
  const hl=pg.hl.filter(l=>!staff.has(l)).map(l=>[r2(l.x0),r2(l.y),r2(l.x1),r2(l.y),r2(l.w)]).concat(pg.diag.map(d=>[r2(d.x0),r2(d.y0),r2(d.x1),r2(d.y1),.6]));
  return {w:pg.w,h:pg.h,S,ST:ST.map(s=>({x0:r2(s.x0),x1:r2(s.x1),ys:s.ys.map(r2)})),syms,K:K2,lines,hl,polys}; }
(async()=>{ const [,,out,...files]=process.argv; for(const f of files){ try{ const d=await p.getDocument({data:new Uint8Array(fs.readFileSync(f)),disableFontFace:true,verbosity:0}).promise; const A=[]; for(let i=1;i<=d.numPages;i++){ const pg=await Reader.extract(await d.getPage(i),p.OPS); Reader.readPage(pg,{sys:0,time:[4,4],key:0},{tap:o=>A.push(scene(o))}); } fs.writeFileSync(out+'/'+f.split('/').pop().replace('.pdf','.json'),JSON.stringify(A)); d.destroy(); }catch(e){ console.log(f,e.message); } } const n={}; })();
