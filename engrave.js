/* Draws bars of music. Returns simple shapes, so the same drawing goes to the screen (SVG) and to a PDF. */
(function (root) {
"use strict";
const M=root.Music, LET='CDEFGAB', Bot={G:30,F:18,C3:24,C4:22};
const SHARP={G:[8,5,9,6,3,7,4],F:[6,3,7,4,1,5,2],C3:[7,4,8,5,2,6,3],C4:[2,6,3,7,4,8,5]}, FLAT={G:[4,7,3,6,2,5,1],F:[2,5,1,4,0,3,-1],C3:[3,6,2,5,1,4,0],C4:[5,8,4,7,3,6,2]};
/* view: {oct, clef(bar)} lets the player show the part in the octave of the chosen instrument */
const pos=(n,clef,oct)=>(n.o+(oct||0))*7+LET.indexOf(n.s)-Bot[clef];
const wide=n=>{ const d=M.len(n); return 1.75+1.05*Math.log2(1+d/6)+(n.acc!==undefined?1:0)+(n.dots?.5*n.dots:0); };
const glyphW=k=>GLYPHS[k]?GLYPHS[k][1]:1;
function headW(b,first,newTime,newKey){ let w=0; if(first) w+=3.4; if(first||newKey) w+=Math.abs(b.key)*.95+(b.key?.7:0); if(newTime) w+=2.4+(b.time[0]>9?1.2:0); return w; }
const barW=b=>1.5+(b.rs?1:0)+(b.re?.8:0)+Math.max(3.6,b.notes.reduce((t,n)=>t+(n.full?4:wide(n)),0));
const chg=(song,i)=>{ const b=song.bars[i],p=song.bars[i-1]; return {t:!p||p.time.join()!==b.time.join(),k:p&&p.key!==b.key}; };
/* pack bars into lines that fit `width` (in staff spaces) */
function pack(song,width,from=0,to=song.bars.length,max=99){ const L=[]; let c=null,w=0; for(let i=from;i<to;i++){ const b=song.bars[i],h=chg(song,i); const a=barW(b)+headW(b,false,h.t,h.k); if(!c||w+a>width||c.length>=max){ c=[];L.push(c);w=headW(b,true,h.t,h.k); if(1) w+=barW(b); } else w+=a; c.push(i); } return L; }
/* one line of music. s = pixels per staff space */
function line(song,idx,width,s,o={}){ const out=[],hits=[],boxes={},oct=o.oct||0; const cl=b=>o.clef?o.clef(b):b.clef; const B=song.bars; const W=width/s;
  let nat=0; idx.forEach((i,k)=>{const h=chg(song,i);nat+=barW(B[i])+headW(B[i],k===0,h.t,h.k);}); const fixed=idx.reduce((t,i,k)=>{const h=chg(song,i);return t+headW(B[i],k===0,h.t,h.k);},0); const loose=o.last&&nat<W*.62; const st=loose?Math.min(1.25,(W-fixed)/(nat-fixed)):(W-fixed)/(nat-fixed);
  // vertical room
  let hi=9,lo=-1; idx.forEach(i=>B[i].notes.forEach(n=>{ if(!n.r){const p=pos(n,cl(B[i]),oct); const up=p<4; hi=Math.max(hi,p+(up?7.4:2)); lo=Math.min(lo,p-(up?1.5:7.4));} })); if(idx.some(i=>B[i].volta)) hi=Math.max(hi,12.5);
  const y0=(hi-8)/2*s+s*.6, bot=y0+4*s, fy=bot+(-lo/2)*s+s*1.9, H=fy+s*(o.nofing?-.6:.9); const Y=p=>bot-p*s/2; const G=(k,x,y,sc)=>out.push(['g',k,x,y,(sc||1)*s]);
  const Ln=(a,b,c,d,w)=>out.push(['l',a,b,c,d,w*s]);
  let x=0; const end=loose?nat*s*1.0:width; const endX=loose?(fixed+(nat-fixed)*st)*s:width; for(let k=0;k<5;k++) Ln(0,y0+k*s,endX,y0+k*s,.1);
  const at={}; // bar:note -> geometry
  idx.forEach((i,k)=>{ const b=B[i],h=chg(song,i),c=cl(b),bx=x; 
    if(k===0){ G(c==='G'?'gClef':c==='F'?'fClef':'cClef',x+.5*s,c==='G'?Y(2):c==='F'?Y(6):Y(c==='C3'?4:6)); x+=3.4*s; }
    if((k===0||h.k)&&b.key){ const t=b.key>0?SHARP[c]:FLAT[c]; for(let q=0;q<Math.abs(b.key);q++) G(b.key>0?'sharp':'flat',x+(q*.95)*s,Y(t[q])); }
    if(k===0||h.k) x+=(Math.abs(b.key)*.95+(b.key?.7:0))*s;
    if(h.t){ const d=(v,p)=>{ const t=String(v).split(''),w=t.reduce((a,q)=>a+glyphW('ts'+q),0); let q=x+(b.time[0]>9?1.5:.95)*s-w*s/2; t.forEach(z=>{G('ts'+z,q,Y(p));q+=glyphW('ts'+z)*s;}); }; d(b.time[0],6); d(b.time[1],2); x+=(2.4+(b.time[0]>9?1.2:0))*s; }
    if(b.rs){ Ln(x+.25*s,y0,x+.25*s,bot,.5); Ln(x+.8*s,y0,x+.8*s,bot,.14); G('dot',x+1.1*s,Y(5)); G('dot',x+1.1*s,Y(3)); }
    const bw=barW(b)*s*st; let nx=x+(.85+(b.rs?1:0))*s*st; const sum=b.notes.reduce((t,n)=>t+(n.full?4:wide(n)),0), room=bw-(1.5+(b.rs?1:0)+(b.re?.8:0))*s*st;
    boxes[i]={x0:bx,x1:x+bw,y0:y0-s*2,y1:fy-s*1.1};
    b.notes.forEach((n,j)=>{ const w=(n.full?4:wide(n))/sum*room; const g={x0:nx,w,n,i,j}; const ac=n.acc!==undefined&&!n.r?1:0;
      if(n.r){ const cx=n.full?x+bw/2-.6*s:nx+.1*s, k={1:'restW',2:'restH',4:'restQ',8:'rest8',16:'rest16',32:'rest32'}[n.b]; G(k,cx,k==='restW'?Y(6):Y(4)); g.cx=cx+.6*s; for(let d=0;d<(n.dots||0);d++) G('dot',cx+(glyphW(k)+.25+d*.6)*s,Y(5)); g.r=1; }
      else { const p=pos(n,c,oct),hx=nx+ac*1.05*s; g.p=p; g.x=hx; g.cx=hx+.59*s; g.y=Y(p); g.up=p<4; const hk=n.b===1?'headWhole':n.b===2?'headHalf':'headBlack'; const hw=glyphW(hk);
        if(ac) G({1:'sharp','-1':'flat',0:'natural',2:'dsharp','-2':'dflat'}[n.acc],nx,Y(p)); out.push(['g',hk,hx,Y(p),s]); if(n.b===1) g.cx=hx+.84*s;
        for(let q=-2;q>=p;q-=2) Ln(hx-.35*s,Y(q),hx+(hw+.35)*s,Y(q),.13); for(let q=10;q<=p;q+=2) Ln(hx-.35*s,Y(q),hx+(hw+.35)*s,Y(q),.13);
        for(let d=0;d<(n.dots||0);d++) G('dot',hx+(hw+.3+d*.6)*s,Y(p%2===0?p+1:p)); }
      at[i+':'+j]=g; hits.push({i,j,x0:n.full?x:nx-.3*s,x1:n.full?x+bw:nx+w-.3*s,cx:g.cx}); nx+=w; });
    // beams: notes shorter than a quarter inside the same beat
    const beat=b.time[1]===8&&b.time[0]%3===0?36:24, gr=[]; let t=0,cur=null; b.notes.forEach((n,j)=>{ const ok=!n.r&&n.b>=8; if(ok&&cur&&Math.floor(cur.t/beat+.001)===Math.floor(t/beat+.001)) cur.g.push(at[i+':'+j]); else { if(cur) gr.push(cur.g); cur=ok?{t,g:[at[i+':'+j]]}:null; } t+=M.noteLen(b,n); }); if(cur) gr.push(cur.g);
    const beamed=new Set(); gr.filter(g=>g.length>1).forEach(g=>{ const up=g.reduce((a,z)=>a+z.p-4,0)<0; g.forEach(z=>{z.up=up;beamed.add(z);}); const sx=z=>up?z.x+1.12*s:z.x+.06*s; const a=g[0],z=g[g.length-1]; let sl=Math.max(-.22,Math.min(.22,(z.y-a.y)/((sx(z)-sx(a))||1)*.5)); const base=g.map(q=>(up?q.y-3.3*s:q.y+3.3*s)-sl*(sx(q)-sx(a))); const y=up?Math.min(...base):Math.max(...base); const by=X=>y+sl*(X-sx(a));
      g.forEach(q=>{ const X=sx(q); Ln(X,q.y+(up?-.17:.17)*s,X,by(X),.12); q.tip=by(X); }); const dir=up?1:-1; const bar=(xa,xb,l)=>{ const o1=l*.78*s*dir,h=.5*s*dir; out.push(['p',[xa-.06*s,by(xa)+o1,xb+.06*s,by(xb)+o1,xb+.06*s,by(xb)+o1+h,xa-.06*s,by(xa)+o1+h]]); };
      for(let l=0;l<3;l++){ const need=8<<l; for(let q=0;q<g.length;q++){ if(g[q].n.b<need) continue; let r=q; while(r+1<g.length&&g[r+1].n.b>=need) r++; if(r>q) bar(sx(g[q]),sx(g[r]),l); else { const X=sx(g[q]),d=q===g.length-1||(q>0&&g[q-1].n.b>=need/2&&q%2===1)?-1:1; bar(d<0?X-1.1*s:X,d<0?X:X+1.1*s,l); } q=r; } } });
    b.notes.forEach((n,j)=>{ const g=at[i+':'+j]; if(n.r||n.b===1||beamed.has(g)) return; const X=g.up?g.x+1.12*s:g.x+.06*s; let e=g.y+(g.up?-3.5:3.5)*s; if(g.p>11&&!g.up||g.p<-3&&g.up) e=Y(4); Ln(X,g.y+(g.up?-.17:.17)*s,X,e,.12); g.tip=e; if(n.b>=8) G('flag'+({8:1,16:2,32:3}[n.b])+(g.up?'u':'d'),X-.06*s,e); });
    // triplet numbers
    let tr=[]; b.notes.forEach((n,j)=>{ if(n.t){ tr.push(at[i+':'+j]); const d=tr.reduce((a,z)=>a+M.len(z.n),0); if([12,24,48,96].some(v=>Math.abs(v-d)<.01)&&tr.length>1){ const ys=tr.map(z=>z.r?Y(9):Math.min(z.y-.8*s,z.tip!==undefined?z.tip:1e9)); out.push(['t','3',(tr[0].cx+tr[tr.length-1].cx)/2,Math.min(...ys)-.45*s,1.35*s,'i']); tr=[]; } } else tr=[]; });
    if(b.volta){ const vy=y0-2.1*s; Ln(bx+.2*s,vy,x+bw-.3*s,vy,.1); if(!B[i-1]||B[i-1].volta!==b.volta){ Ln(bx+.2*s,vy,bx+.2*s,vy+1.3*s,.1); out.push(['t',b.volta+'.',bx+1.2*s,vy+1.35*s,1.4*s,'']); } }
    x+=bw; const last=i===B.length-1; if(b.re||last){ Ln(x-.25*s,y0,x-.25*s,bot,.5); Ln(x-.8*s,y0,x-.8*s,bot,.14); if(b.re){ G('dot',x-1.5*s,Y(5)); G('dot',x-1.5*s,Y(3)); } } else Ln(x,y0,x,bot,.14); });
  // ties
  idx.forEach((i,k)=>B[i].notes.forEach((n,j)=>{ if(!n.tie||n.r) return; const a=at[i+':'+j]; let q=at[i+':'+(j+1)]||(B[i].notes[j+1]?null:at[idx[k+1]+':0']); const dn=a.up?1:-1; const x1=a.cx+.75*s,x2=q&&!q.r?q.cx-.75*s:Math.min(endX,a.cx+3*s),y=a.y+dn*.55*s; if(x2>x1) out.push(['c',x1,y,x2,dn*Math.min(1.1,.45+(x2-x1)/s*.08)*s,s*.16]); if(q&&!q.r&&!B[i].notes[j+1]) q.tiedIn=1; }));
  const f0=B[idx[0]].notes[0]; if(f0&&f0.held){ const q=at[idx[0]+':0']; const dn=q.up?1:-1; out.push(['c',q.cx-2.2*s,q.y+dn*.55*s,q.cx-.75*s,dn*.45*s,s*.16]); }
  // one fingering per note; tied notes share one, centred between them
  const F=[]; if(!o.nofing){ let c=null; idx.forEach(i=>B[i].notes.forEach((n,j)=>{ if(n.r){c=null;return;} const g=at[i+':'+j]; if(n.held&&c) c.push(g); else if(n.held){ c=null; } else F.push(c=[g]); }));
    const wd=f=>(f.length*2-1)*.36*1.55; let tight=false; for(let q=0;q+1<F.length;q++){ const a=F[q],b=F[q+1]; const xa=(a[0].cx+a[a.length-1].cx)/2,xb=(b[0].cx+b[b.length-1].cx)/2; if((wd(a[0].n.fg||'0')+wd(b[0].n.fg||'0'))/2+.25>(xb-xa)/s) tight=true; }
    F.forEach(c=>{ const g=c[0]; out.push(['f',M.label(g.n.fg,tight),(g.cx+c[c.length-1].cx)/2,fy,1.75*s,g.i+':'+g.j]); }); }
  return {ops:out,h:H,w:width,at,hits,boxes,top:y0,bot,fy}; }
const r1=v=>Math.round(v*100)/100;
function svg(L,extra=''){ let t=''; for(const o of L.ops){ switch(o[0]){
    case 'g': t+=`<path d="${GLYPHS[o[1]][0]}" transform="translate(${r1(o[2])} ${r1(o[3])}) scale(${r1(o[4]*10)/2500} ${-r1(o[4]*10)/2500})"/>`; break;
    case 'l': t+=`<path d="M${r1(o[1])} ${r1(o[2])}L${r1(o[3])} ${r1(o[4])}" stroke="currentColor" stroke-width="${r1(o[5])}"/>`; break;
    case 'p': t+=`<path d="M${o[1].map(r1).join(' ')}Z"/>`; break;
    case 'c': { const[,a,y,b,h,w]=o,m=(b-a)*.25; t+=`<path d="M${r1(a)} ${r1(y)}C${r1(a+m)} ${r1(y+h)} ${r1(b-m)} ${r1(y+h)} ${r1(b)} ${r1(y)}C${r1(b-m)} ${r1(y+h+w*Math.sign(h))} ${r1(a+m)} ${r1(y+h+w*Math.sign(h))} ${r1(a)} ${r1(y)}Z"/>`; break; }
    case 't': t+=`<text x="${r1(o[2])}" y="${r1(o[3])}" font-size="${r1(o[4])}" text-anchor="middle"${o[5]?' font-style="italic"':''}>${o[1]}</text>`; break;
    case 'f': t+=`<text class="fg" data-k="${o[5]}" x="${r1(o[2])}" y="${r1(o[3])}" font-size="${r1(o[4])}" text-anchor="middle">${o[1]}</text>`; break; } }
  return `<svg class="mus" viewBox="0 0 ${r1(L.w)} ${r1(L.h)}" width="${r1(L.w)}" height="${r1(L.h)}" fill="currentColor" aria-hidden="true">${extra}${t}</svg>`; }
root.Engrave={pack,line,svg};
})(window);
