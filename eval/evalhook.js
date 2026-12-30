/* The bracket in front of the staves of a band is not a sign to play, so it must not be reported as an unknown sign, whether its font names it (Leland)
   or only its shape tells (Emmentaler). A sign that really is unknown must still be reported. */
global.window=globalThis;const fs=require('fs');require('/home/claude/app/music.js');require('/home/claude/app/reader.js');const pdfjs=require('/home/claude/dl/node_modules/pdfjs-dist/legacy/build/pdf.js'),S=eval(fs.readFileSync('/home/claude/app/symbols.js','utf8')+';SYMBOLS');
const read=async f=>{const odd=[],d=await pdfjs.getDocument({data:new Uint8Array(fs.readFileSync(f)),disableFontFace:true,isEvalSupported:false,verbosity:0}).promise;await Reader.readPdf(d,pdfjs.OPS,{all:true,odd});return odd.length;};
(async()=>{Reader.setTemplates(S);const L=process.argv.slice(2);let a=0;for(const f of L){const n=await read(f);if(!n)a++;else console.log(f.split('/').pop(),n,'false signs');}console.log('brackets',a+'/'+L.length);
/* without the rests in its list of known signs, the reader does not know them any more */
Reader.setTemplates(S.filter(t=>!/^rest/.test(t[0])));console.log('unknown',(await read(L[0])>0?1:0)+'/1');})();
