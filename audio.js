/* Recorded brass notes, metronome and the clock everything follows. */
(function (root) {
"use strict";
const SMP={trumpet:[[57,2],[60,0],[63,-2],[65,0],[67,0],[74,5],[77,3],[81,3],[84,3]],trombone:[[34,0],[41,0],[46,0],[50,0],[53,0],[60,0],[65,0]],tuba:[[34,-3],[39,1],[41,-1],[46,0],[50,4],[53,0],[58,1],[62,-2]]};
let ctx=null,out=null,wet=null; const bufs={},loading={}; let live=[];
function init(){ if(ctx) return ctx; const A=window.AudioContext||window.webkitAudioContext; ctx=new A({latencyHint:'interactive'}); const comp=ctx.createDynamicsCompressor(); comp.threshold.value=-5; comp.ratio.value=5; comp.connect(ctx.destination); out=ctx.createGain(); out.gain.value=.95; out.connect(comp);
  const n=ctx.sampleRate*1.1|0,b=ctx.createBuffer(2,n,ctx.sampleRate); for(let c=0;c<2;c++){const d=b.getChannelData(c); for(let i=0;i<n;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/n,3.2);} const cv=ctx.createConvolver(); cv.buffer=b; wet=ctx.createGain(); wet.gain.value=.16; wet.connect(cv); cv.connect(comp); return ctx; }
function load(set){ init(); if(!loading[set]) loading[set]=Promise.all(SMP[set].map(async([m])=>{ try{ const r=await fetch(`samples/${set}-${m}.mp3`); if(!r.ok) throw 0; const a=await r.arrayBuffer(); bufs[set+m]=await new Promise((y,n)=>ctx.decodeAudioData(a,y,n)); }catch(e){} })); return loading[set]; }
const chans={}; function chan(id,pan){ if(id===undefined) return null; if(!chans[id]){ const g=ctx.createGain(); let p=g; if(ctx.createStereoPanner){ p=ctx.createStereoPanner(); g.connect(p); } p.connect(out); p.connect(wet); chans[id]={g,p}; } if(pan!==undefined&&chans[id].p.pan) chans[id].p.pan.value=pan; return chans[id].g; }
/* volume (dB, or null for silent) and left-right place of one part */
function mix(id,db,pan){ if(!ctx) return; const g=chan(id,pan); g.gain.setTargetAtTime(db===null?0:amp(db),ctx.currentTime,.03); }
const keep=(n,g)=>{ live.push({n,g}); n.onended=()=>{ live=live.filter(x=>x.n!==n); }; };
const amp=db=>Math.pow(10,db/20);
/* x: lv [[seconds from the start, dB]...], hit (extra dB on the attack), leg (slurred from the last note), link (slurred into the next) */
function play(set,midi,t,d,x={}){ const vol=amp(x.gain||0), lv=x.lv||[[0,0]], hz0=440*2**((midi-69)/12); const L=SMP[set].filter(x=>bufs[set+x[0]]); const g=ctx.createGain(), v=ctx.createGain(), hitG=ctx.createGain(), f=ctx.createBiquadFilter(); g.connect(v); v.connect(hitG); hitG.connect(f); const ch=chan(x.ch,x.pan); if(ch) f.connect(ch); else { f.connect(out); f.connect(wet); } const rel=Math.min(.12,.05+d*.12), hold=x.link?d+.015:Math.max(.05,d-.035);
  // louder brass is also brighter
  const cut=db=>Math.max(900,Math.min(15000,hz0*(3+13*Math.pow(10,db/13)))); f.type='lowpass'; f.Q.value=.3; lv.forEach(([s,db],i)=>{ const m=i?'linearRampToValueAtTime':'setValueAtTime'; v.gain[m](amp(db),t+s); f.frequency[m](cut(db+(x.hit&&!i?x.hit:0)),t+s); });
  if(x.hit){ hitG.gain.setValueAtTime(amp(x.hit),t); hitG.gain.setTargetAtTime(1,t+.05,Math.min(.12,d*.25)); }
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+(x.leg?.035:.012)); g.gain.setValueAtTime(vol,t+hold); g.gain.setTargetAtTime(0,t+hold,rel/3);
  if(!L.length){ const o=ctx.createOscillator(); o.type='sawtooth'; o.frequency.value=hz0; f.disconnect(); hitG.disconnect(); if(ch) hitG.connect(ch); else { hitG.connect(out); hitG.connect(wet); } g.gain.cancelScheduledValues(0); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol*.22,t+.03); g.gain.setValueAtTime(vol*.22,t+hold); g.gain.setTargetAtTime(0,t+hold,rel/3); o.connect(g); o.start(t); o.stop(t+d+.4); keep(o,g); return; }
  const s=L.reduce((a,x)=>Math.abs(x[0]-midi)<Math.abs(a[0]-midi)?x:a), rate=2**((midi-s[0]-s[1]/100+(x.cents||0)/100)/12), buf=bufs[set+s[0]], real=(buf.duration-.5)/rate;
  const start=(at,off,fade)=>{ const n=ctx.createBufferSource(); n.buffer=buf; n.playbackRate.value=rate; const h=ctx.createGain(); if(fade){h.gain.setValueAtTime(0,at);h.gain.linearRampToValueAtTime(1,at+.3);} n.connect(h); h.connect(g); n.start(at,off); n.stop(Math.min(t+d+.5,at+buf.duration/rate)); keep(n,g); return h; };
  start(t,x.leg?.11:.004,false); let at=t+real-.4; while(at<t+d){ start(at,.9,true); at+=(buf.duration-1.5)/rate-.4; } }
function click(t,strong){ const o=ctx.createOscillator(),g=ctx.createGain(); o.type='triangle'; o.frequency.value=strong?1760:1175; g.gain.setValueAtTime(strong?.5:.3,t); g.gain.exponentialRampToValueAtTime(.001,t+.06); o.connect(g); g.connect(out); o.start(t); o.stop(t+.08); keep(o,g); }
function silence(){ if(!ctx) return; const t=ctx.currentTime; live.forEach(({n,g})=>{ try{ g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0,t,.015); n.stop(t+.08); }catch(e){ try{n.stop();}catch(_){} } }); live=[]; }
root.Sound={mix,init,load,play,click,silence,now:()=>ctx?ctx.currentTime:0,lag:()=>ctx?Math.min(.25,(ctx.outputLatency||ctx.baseLatency||0)):0,resume:()=>init().resume()};
})(window);
