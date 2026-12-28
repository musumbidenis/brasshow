/* Replays problem reports as tests: node tests/reports.js play-along-test-cases.json
   Every "note corrected" report holds a picture of the bar, what was read and what is right. The bar is read again from its
   picture and compared with what is right, so a fault that was put right stays right. Keep the files of reports out of this
   repository: they hold players' music. Needs python3 with OpenCV, only to open the pictures. */
const fs=require('fs'),path=require('path'),cp=require('child_process'),os=require('os'),root=path.join(__dirname,'..'); global.window=globalThis;
for(const f of ['scan-model.js']) require(path.join(root,f)); globalThis.SYMBOLS=eval(fs.readFileSync(path.join(root,'symbols.js'),'utf8')+';SYMBOLS'); for(const f of ['reader.js','music.js','scan.js']) require(path.join(root,f)); Reader.setTemplates(SYMBOLS);
const picture=b=>{ const f=path.join(os.tmpdir(),'bar.jpg'); fs.writeFileSync(f,Buffer.from(b,'base64')); const o=cp.execFileSync('python3',['-c',"import cv2,sys\ng=cv2.imread(sys.argv[1],0)\nsys.stdout.buffer.write(b'%d %d\\n'%(g.shape[1],g.shape[0])+g.tobytes())",f],{maxBuffer:1e9}), i=o.indexOf(10), [w,h]=o.slice(0,i).toString().split(' ').map(Number); return {g:new Uint8Array(o.subarray(i+1)),w,h}; };
const say=n=>n.rest?'rest '+n.rest+'.'.repeat(n.dots||0):(n.note||'')+' '+n.len+'.'.repeat(n.dots||0)+(n.tuplet?'/'+n.tuplet:'');
const acc=a=>({1:'#','-1':'b',2:'##','-2':'bb'}[a]||'');
(async()=>{ let ok=0,n=0; for(const file of process.argv.slice(2)) for(const r of JSON.parse(fs.readFileSync(file)).reports){ if(r.kind!=='fix'||!r.pics.length||!r.detail.right.notes.length||r.detail.right.notes.some(q=>q.drums)) continue; n++; const want=r.detail.right.notes.map(say).join(', '); let got='nothing'; const {g,w,h}=picture(r.pics[0]), s=await Scan.readPicture(g,w,h);
  if(s.page){ const c=r.detail.right.clef, key=r.detail.right.key, song=await Reader.readPdf({numPages:1,getPage:async()=>null},{},{scans:{0:s.page}}); for(const b of song.bars){ b.clef=b.clef||c; }
    /* a bar cut out of its line has no clef or key of its own: put the reported ones back */
    const seen=s.page.seen.sym.some(q=>/Clef/.test(q.c)), base={G:30,F:18}[c]; const bars=song.bars.map(b=>b.notes.map(q=>{ if(q.r) return say({rest:q.full?'bar':q.b,dots:q.dots}); let st=q.s,o=q.o; if(!seen&&base&&q.p!==undefined){ const d=base+q.p; st='CDEFGAB'[d%7]; o=Math.floor(d/7); } const k='FCGDAEB', inKey=key>0?k.slice(0,key).includes(st)?1:0:key<0&&k.slice(7+key).includes(st)?-1:0; return say({note:st+acc(q.acc!==undefined?q.acc:inKey)+o,len:q.b,dots:q.dots,tuplet:q.t?(q.t===1?'3':q.t.join(':')):0}); }).join(', ')); got=bars.sort((a,b)=>Math.abs(a.length-want.length)-Math.abs(b.length-want.length))[0]||'nothing'; }
  const good=got===want; if(good) ok++; console.log(good?'right':'WRONG',r.title,'bar',r.bar,good?'':`\n   want ${want}\n   got  ${got}`); }
  console.log(`${ok} of ${n} corrected bars are read rightly now`); if(ok<n) process.exitCode=1; })();
