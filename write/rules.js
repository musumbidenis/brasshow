global.window=global;require(''+(process.argv[3]||'/home/claude/app')+'/music.js');require(''+(process.argv[3]||'/home/claude/app')+'/compose.js');
const M=Music,C=Compose;let seed=+process.argv[2]||1;const R=()=>(seed=(seed*16807)%2147483647)/2147483647,ri=n=>Math.floor(R()*n),pickR=a=>a[ri(a.length)];
let bad=0,cnt={};
const show=b=>b.notes.map(n=>(n.r?'r':n.s+n.o)+'/'+(n.full?'full':n.b+'.'.repeat(n.dots||0)+(n.t?'t':'')+(n.d!==undefined?'d'+n.d:''))+(n.tie?'~':'')).join(' ');
for(let k=0;k<1500&&bad<6;k++){
  const time=pickR([[4,4],[3,4],[2,4],[6,8],[9,8],[5,4],[2,2],[3,8]]);
  const s={bars:Array.from({length:4},()=>C.bar(time,ri(9)-4,'G'))}; let log=[];
  if(R()<.3) C.pickup(s,96/time[1]);
  const caps=()=>s.bars.map((_,i)=>C.cap(s,i));
  for(let q=0;q<40;q++){
    const i=ri(s.bars.length),j=ri(s.bars[i].notes.length),was=s.bars.map(show),c0=caps();
    const op=pickR(['put','put','put','put','put','clear','len','ins','del','time','key','pitch']);
    let r;
    const others=new Map(); M.derive(s); s.bars.forEach(b=>b.notes.forEach(n=>n.r||others.set(n,n.m)));
    let touched=new Set();
    if(op==='put'){const pen={b:pickR([1,2,4,8,16,32]),dots:R()<.2?1:0,t:0}; if(R()<.25&&!pen.dots&&pen.b>=4&&pen.b<=16)pen.t=1;
      const n=R()<.15?{r:1}:{s:pickR([...'CDEFGAB']),o:4+ri(2)}; const kp=JSON.stringify(s.bars); r=C.steady(s,i,()=>C.put(s,i,j,n,pen)); if(r.why) s.bars=JSON.parse(kp); log.push([op,i,j,JSON.stringify(n),JSON.stringify(pen)]); cnt[r.why||'ok']=(cnt[r.why||'ok']||0)+1;
      if(!r.why){ const f=s.bars[r.first.i].notes[r.first.j]; if(!f||(!n.r&&f.s!==n.s)) r.err='first'; if(!s.bars[r.next.i]||!s.bars[r.next.i].notes[r.next.j]) r.err='next';
        // sounding length
        if(!n.r){let l=0,a=r.first.i,z=r.first.j; for(;;){const x=s.bars[a].notes[z]; l+=M.noteLen(s.bars[a],x); if(!x.tie||(a===r.last.i&&z===r.last.j))break; z++; if(z>=s.bars[a].notes.length){a++;z=0;}} const w=M.len(pen); if(Math.abs(l-w)>.01&&!C.odd(l)) r.err='length '+l+' not '+w;}
      } }
    else if(op==='clear'){ r=C.steady(s,i,()=>C.clear(s,i,j)); log.push([op,i,j]); }
    else if(op==='len'){ const n=s.bars[i].notes[j]; if(n.r) continue; const pen={b:pickR([2,4,8,16]),dots:0}; const kp=JSON.stringify(s.bars); r=C.steady(s,i,()=>C.put(s,i,j,n,pen)); if(r.why) s.bars=JSON.parse(kp); log.push([op,i,j,JSON.stringify(pen)]);}
    else if(op==='ins'){ if(s.bars.length>9)continue; C.insert(s,i); log.push([op,i]); }
    else if(op==='del'){ if(s.bars.length<4||R()<.6)continue; C.remove(s,i,i); log.push([op,i]); }
    else if(op==='time'){ if(R()<.6)continue; const before=s.bars.flatMap(b=>b.notes).filter(n=>!n.r); const seq=a=>{const o=[];let t=false;M.derive(s);for(const n of s.bars.flatMap(b=>b.notes)){if(n.r){t=false;continue;} if(!(t&&n.held))o.push(n.m); t=n.tie;}return o.filter((v,x)=>v!==o[x-1]).join();}; const a=seq(); {const keep=JSON.stringify(s.bars);if(!C.steady(s,i,()=>C.retime(s,i,pickR([[4,4],[3,4],[2,4],[6,8],[5,4]])),99)){s.bars=JSON.parse(keep);cnt.noflow=(cnt.noflow||0)+1;}} const z=seq(); log.push([op,i]); if(a!==z){r={err:'retime lost\n'+a+'\n'+z};} }
    else if(op==='key'){ const a=JSON.stringify((M.derive(s),s.bars.flatMap(b=>b.notes.map(n=>n.m)))); C.rekey(s,i,ri(5)-2); M.derive(s); const z=JSON.stringify(s.bars.flatMap(b=>b.notes.map(n=>n.m))); log.push([op,i]); if(a!==z) r={err:'key moved notes'}; }
    else if(op==='pitch'){ const n=s.bars[i].notes[j]; if(n.r)continue; const d=28+ri(12),al=ri(3)-1; C.steady(s,i,()=>C.pitch(s,s.bars[i],{},n,d,al)); touched.add(n); M.derive(s); log.push([op,i,j,d,al]); if(C.diat(n)!==d||n.a!==al) r={err:'pitch '+n.s+n.o+n.a}; }
    M.derive(s);
    if(op==='put'||op==='clear'||op==='len'||op==='pitch') s.bars.forEach(b=>b.notes.forEach(n=>{ if(!n.r&&others.has(n)&&!touched.has(n)&&others.get(n)!==n.m&&!(op==='len')) r={err:'another note moved '+n.s+n.o}; }));
    s.bars.forEach((b,x)=>{const S=M.barSum(b),L=M.barLen(b); if(Math.abs(S-L)>.01&&!(S<L&&(x===0||Math.abs(S-(c0[x]||L))<.01))) r={err:'bar '+x+' holds '+S+' of '+L}; if(b.notes.some(n=>n.d!==undefined||n.was)) r={err:'odd rest '+show(b)};});
    if(r&&r.err){bad++;console.log(k,q,time.join('/'),r.err,'\n ',log.slice(-1)[0].join(' '),'\n  was',was.join(' | '),'\n  now',s.bars.map(show).join(' | '));break;}
  }
}
console.log(bad?'BAD':'OK','writing rules',JSON.stringify(cnt)); process.exit(bad?1:0);
