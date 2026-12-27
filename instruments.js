/* Original drawings of the four instruments, and the code that moves their slide and valves. */
(function (root) {
"use strict";
const tube=(d,w,c='b')=>`<path d="${d}" class="t0" stroke-width="${w+2.4}"/><path d="${d}" class="t1 ${c}" stroke-width="${w}"/><path d="${d}" class="t2 ${c}" stroke-width="${w*.34}" transform="translate(0 ${-w*.2})"/>`;
const defs=`<defs>
<linearGradient id="gb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a5a12"/><stop offset=".22" stop-color="#ffe9a6"/><stop offset=".45" stop-color="#e5a92c"/><stop offset=".8" stop-color="#a8690f"/><stop offset="1" stop-color="#6d420a"/></linearGradient>
<linearGradient id="gv" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6f7f86"/><stop offset=".3" stop-color="#fff"/><stop offset=".6" stop-color="#b9c6cb"/><stop offset="1" stop-color="#5d6c73"/></linearGradient>
<linearGradient id="gc" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a5a12"/><stop offset=".3" stop-color="#ffe9a6"/><stop offset=".6" stop-color="#e0a32a"/><stop offset="1" stop-color="#7c4c0c"/></linearGradient>
<linearGradient id="gr" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5a360a"/><stop offset="1" stop-color="#c98d22"/></linearGradient></defs>`;
/* bell pointing right: narrow end (x,y), rim at x2 with half-height r */
const bellR=(x,y,x2,r,w)=>{ const L=x2-x; return `<path d="M${x} ${y-w}C${x+L*.55} ${y-w-2} ${x+L*.86} ${y-r*.42} ${x2} ${y-r}L${x2} ${y+r}C${x+L*.86} ${y+r*.42} ${x+L*.55} ${y+w+2} ${x} ${y+w}Z" fill="url(#gb)" stroke="#4d2f08" stroke-width="1.2"/><path d="M${x} ${y-w*.45}C${x+L*.55} ${y-w*.6} ${x+L*.84} ${y-r*.24} ${x2-6} ${y-r*.62}" fill="none" stroke="#fff6d2" stroke-width="2.2" stroke-linecap="round" opacity=".85"/><ellipse cx="${x2}" cy="${y}" rx="${r*.2}" ry="${r}" fill="url(#gr)" stroke="#ffe08a" stroke-width="2.4"/>`; };
const mouth=(x,y)=>`<path d="M${x} ${y-9}h5c2 5 7 6 13 6.500v5c-6 .5-11 1.500-13 6.500h-5z" fill="url(#gv)" stroke="#3f4d53" stroke-width="1"/>`;
const brace=(x,a,b)=>tube(`M${x} ${a}V${b}`,3.4,'s');
const ring=(x,y,h=10)=>`<rect x="${x-3.500}" y="${y-h/2}" width="7" height="${h}" rx="1.500" fill="url(#gc)" stroke="#5a360a" stroke-width=".8"/>`;
/* three pistons; x of the first, spacing, top and bottom of the casing */
const pistons=(x,dx,top,bot,w=19)=>[0,1,2].map(k=>{ const X=x+k*dx; return `<g class="pis" data-v="${k+1}"><rect x="${X-1.800}" y="${top-22}" width="3.600" height="28" fill="url(#gv)"/><rect x="${X-9}" y="${top-28}" width="18" height="7" rx="3" fill="url(#gv)" stroke="#3f4d53" stroke-width="1"/><ellipse class="pearl" cx="${X}" cy="${top-28}" rx="7.500" ry="2.300"/></g><rect x="${X-w/2}" y="${top}" width="${w}" height="${bot-top}" rx="2" fill="url(#gc)" stroke="#5a360a" stroke-width="1"/><rect x="${X-w/2-1}" y="${top-3}" width="${w+2}" height="7" rx="2" fill="url(#gv)" stroke="#3f4d53" stroke-width=".8"/><rect x="${X-w/2-1}" y="${bot-4}" width="${w+2}" height="8" rx="2" fill="url(#gv)" stroke="#3f4d53" stroke-width=".8"/>`; }).join('');
const X1=118,STEP=24;                      // hand brace in 1st position, distance between positions
const art={
 trombone(){ return `<svg viewBox="0 0 424 176" role="img" aria-label="Slide trombone">
  ${tube('M100 112V92M128 92H52A23 23 0 0 1 52 46H150',9)}${bellR(148,46,272,41,4.700)}${brace(74,46,92)}${brace(134,48,110)}${ring(100,92,14)}${ring(56,46,13)}${ring(56,92,13)}
  ${tube('M92 114H246',5.500,'s')}${tube('M34 148H246',5.500,'s')}${mouth(16,148)}${brace(96,114,148)}${ring(96,148,12)}${ring(96,114,12)}
  <g class="slide">${tube(`M${X1-6} 114H252A17 17 0 0 1 252 148H${X1-6}`,8.500)}${brace(X1,114,148)}${ring(X1,114,13)}${ring(X1,148,13)}${ring(246,114,13)}${ring(246,148,13)}<path class="ptr" d="M${X1-7} 160h14l-7 11z"/></g></svg>`; },
 trumpet(){ return `<svg viewBox="0 0 424 176" role="img" aria-label="Trumpet">
  ${tube('M176 128H118A27 27 0 0 1 118 74H300',9)}${bellR(292,74,404,43,4.700)}
  ${tube('M34 90H306A19 19 0 0 1 306 128H250',7.500)}${mouth(16,90)}${ring(60,90,12)}${ring(286,90,12)}${ring(286,128,12)}${brace(142,90,128)}
  ${tube('M176 146H162A8 8 0 0 1 162 112H176',5)}${tube('M250 144H282A8 8 0 0 0 282 112H250',5)}
  ${pistons(184,27,64,152)}<circle cx="268" cy="103" r="7" class="hook"/><path d="M168 69c-2-15-16-18-21-8" class="hook"/></svg>`; },
 valve(){ return `<svg viewBox="0 0 424 176" role="img" aria-label="Valve trombone">
  ${tube('M100 104V84M112 84H52A22 22 0 0 1 52 40H168',9)}${bellR(164,40,292,38,4.700)}${brace(78,40,84)}${ring(56,40,13)}${ring(56,84,13)}
  ${tube('M34 152H350A18 18 0 0 0 350 116H284',7.500)}${mouth(16,152)}${tube('M214 116H112A12 12 0 0 1 100 104',7.500)}${brace(130,116,152)}${ring(334,152,12)}${ring(334,116,12)}
  ${tube('M282 136H306A9 9 0 0 0 306 100H282',5)}${pistons(222,27,102,164)}${brace(180,44,116)}</svg>`; },
 tuba(){ return `<svg viewBox="0 0 424 176" role="img" aria-label="Tuba">
  <g transform="translate(-6 0)">${tube('M176 84V128A32 32 0 0 0 208 160H244A32 32 0 0 0 276 128V60A17 17 0 0 0 242 60V112',19)}
  <path d="M112 12C146 26 160 46 164.500 92L188.500 92C192 46 206 26 240 12Z" fill="url(#gc)" stroke="#4d2f08" stroke-width="1.300"/><path d="M127 17C154 31 166 52 169 96V126C169 142 180 155 200 157" fill="none" stroke="#fff6d2" stroke-width="3" stroke-linecap="round" opacity=".7"/>
  <ellipse cx="176" cy="12" rx="64" ry="8.500" fill="url(#gr)" stroke="#ffe08a" stroke-width="2.400"/>
  ${tube('M186 142H262A8 8 0 0 0 262 126H240M186 128H176A8 8 0 0 0 176 144H200',5)}${tube('M250 78C262 78 262 44 280 44H306',6,'s')}<g transform="translate(324 44) scale(-1 1)">${mouth(0,0)}</g>${pistons(200,22,74,138,17)}</g></svg>`; } };
/* one copy of the metal colours for every drawing on the page */
function shades(){ if(document.getElementById('gb')) return; const d=document.createElement('div'); d.style.cssText='position:absolute;width:0;height:0;overflow:hidden'; d.innerHTML='<svg width="0" height="0" aria-hidden="true">'+defs+'</svg>'; document.body.append(d); }
function mount(el,inst){ shades(); const I=Music.INST[inst]; el.innerHTML=art[I.art](); el.dataset.inst=I.art; const kind=I.kind, bar=document.createElement('div');
  if(kind==='slide') bar.innerHTML=`<svg class="scale" viewBox="0 0 424 46" aria-hidden="true"><path d="M${X1} 12H${X1+6*STEP}" class="rule"/>${[1,2,3,4,5,6,7].map(p=>`<g class="pos" data-p="${p}" transform="translate(${X1+(p-1)*STEP} 0)"><path d="M0 5V19" class="rule"/><circle cy="32" r="10.500"/><text y="37" text-anchor="middle">${p}</text></g>`).join('')}</svg>`;
  else bar.innerHTML=`<div class="keys">${(I.four?[1,2,3,4]:[1,2,3]).map(v=>`<span data-v="${v}"${v===4?' class="v4" hidden':''}>${v}</span>`).join('')}</div>`;
  el.append(bar.firstElementChild);
  let shown=null; return {kind,set(f,ms=90){ if(f===shown) return; shown=f; if(kind==='slide'){ const p=+f||0; const g=el.querySelector('.slide'); if(p){ g.style.transitionDuration=ms+'ms'; g.style.transform=`translateX(${(p-1)*STEP}px)`; } el.querySelectorAll('.pos').forEach(x=>x.classList.toggle('on',+x.dataset.p===p)); }
    else { const on=f===null||f===undefined?'':f; el.querySelectorAll('.pis,.keys span').forEach(x=>x.classList.toggle('on',on.includes(x.dataset.v))); const q=el.querySelector('.v4'); if(q&&on.includes('4')) q.hidden=false; el.classList.toggle('open',f==='0'); } } }; }
root.Instrument={mount};
})(window);
