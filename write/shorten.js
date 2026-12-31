/* made-up pieces with music written out twice: the shorter score must play the same and must turn back into the long one */
global.window=globalThis;const app=process.argv[3]||'/home/claude/app';for(const f of ['music','compose','shorten'])require(app+'/'+f+'.js');
const M=Music,S=Shorten;let seed=+process.argv[2]||1;const R=()=>(seed=(seed*16807)%2147483647)/2147483647,ri=n=>Math.floor(R()*n),pk=a=>a[ri(a.length)],cp=S.copy;
let bad=0,saved=0,offered={rep:0,end:0,same:0},near=0;const fail=(k,w)=>{bad++;if(bad<8)console.log('piece',k,w);};
const note=(b,x={})=>Object.assign({s:pk([...'CDEFGAB']),o:4+ri(2),b,dots:0},x);
const bar=()=>{const n=[];for(let q=0;q<4;q++)R()<.2?n.push({r:1,b:4,dots:0}):R()<.4?n.push(note(8),note(8)):n.push(note(4));const h=n.filter(x=>!x.r);if(h.length&&R()<.15)pk(h).dyn=pk(['p','mf','f','sfz']);if(h.length&&R()<.1)pk(h).art=pk(['stac','acc','ten']);if(h.length&&R()<.05)pk(h).hp='<';if(h.length&&R()<.05)pk(h).ferm=1;if(h.length>1&&R()<.1){h[0].ss=1;h[1].se=1;}if(R()<.08)n[n.length-1].r||(n[n.length-1].tie=1);return {time:[4,4],key:-1,clef:'G',notes:n};};
const strip=s=>JSON.stringify(s.bars.map(b=>[b.key,b.time,b.rs||0,b.re||0,b.volta||0,b.notes.map(n=>[n.r||0,n.s,n.o,n.b,n.dots,n.m,n.dyn||'',n.art||'',n.tie||0])]));
for(let k=0;k<700;k++){
  const P=pk([1,1,2,4]),plan=[];while(plan.length<30){const t=R(),a=Array.from({length:4+ri(6)},(_,q)=>({id:R(),f:0}));
    if(t<.35)plan.push(...a,...a);else if(t<.6){const z=a.slice(0,-1);plan.push(...a,...z,{id:R()});}else if(t<.8){const o={id:R()};plan.push(...Array(3+ri(4)).fill(o));}else if(t<.88){plan.push(...a);a.length&&(plan.push(...a.map((x,q)=>q?x:Object.assign({},x,{twist:1}))));}else plan.push(...a.slice(0,3));}
  const all=Array.from({length:P},()=>{const m=new Map();const s={tempo:100,bars:plan.map(p=>{if(!m.has(p.id))m.set(p.id,bar());const b=cp(m.get(p.id));if(p.twist&&b.notes.some(n=>!n.r))b.notes.find(n=>!n.r).dyn='ff';return b;})};return s;});
  if(R()<.25){const i=ri(plan.length-3)+1;all[0].bars[i].re=1;}
  if(R()<.1)all[0].bars[plan.length-1].jump='DC';
  all.forEach(s=>{M.derive(s);s.bars.forEach(b=>b.notes.forEach(n=>{if(!n.r)n.snd=n.m;}));});
  const was=all.map(strip),f=S.find(all);if(f.near)near++;
  if(all.map(strip).join()!==was.join())fail(k,'find changed the score');
  for(let T=0;T<3;T++){const L=T?f.L.filter(()=>R()<.6):f.L;if(!L.length)continue;
    const r=S.apply(all,L);if(!S.alike(S.sound(all),S.sound(r.songs)))fail(k,'plays differently '+JSON.stringify(L));
    if(!T){L.forEach(s=>offered[s.kind]++);saved+=all[0].bars.length-r.songs[0].bars.length;}
    const sh=r.songs.map((s,q)=>Object.assign(cp(s),{long:{bars:all[q].bars,map:r.map,n:s.bars.length}}));
    const back=sh.map(s=>({bars:S.full(s)}));if(back.map(strip).join()!==was.join())fail(k,'does not turn back');
    /* a change made in the short score is there each time the bar stands */
    const j=ri(sh[0].bars.length),n=sh[0].bars[j].notes.find(n=>!n.r);if(n){n.s=n.s==='C'?'D':'C';const B=S.full(sh[0]);r.map.forEach((q,i)=>{const same=B[i].notes.some(x=>!x.r&&x.s===n.s);if(q===j&&!same)fail(k,'lost a change');if(q!==j&&B[i]!==all[0].bars[i])fail(k,'changed another bar');});B.forEach((b,i)=>{for(const z of ['same','no'])if(b[z]&&!all[0].bars[i][z])fail(k,'left a sign behind');});}
    S.number(sh[0]);if(sh[0].bars.some((b,q)=>b.no!==r.first[q]+1))fail(k,'bar numbers');
  }
}
if(offered.rep<100||offered.end<50||offered.same<100)fail(-1,'too few found '+JSON.stringify(offered));
console.log(bad?'BAD '+bad:'shorter scores ok',JSON.stringify(offered),'bars saved',saved,'near',near);process.exit(bad?1:0);
