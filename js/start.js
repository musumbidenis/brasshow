/* The page: opening files, checking and correcting notes, playing, saving. */
/* While a new version arrives, a saved page can meet newer code. Fetch the matching page, quietly, a few times at most */
const PAGE = '30o';
if (document.documentElement.dataset.v !== PAGE || typeof Reports === 'undefined') {
  let n = 0;
  try {
    n = +sessionStorage.getItem('bpa-again') || 0;
    sessionStorage.setItem('bpa-again', n + 1);
  } catch (e) {
    n = 9;
  }
  if (n < 4) setTimeout(() => location.reload(), 700 + n * 1500);
  window.stop(); /* the scripts after this one belong to the other version */
  throw Error('net');
}
try {
  sessionStorage.removeItem('bpa-again');
} catch (e) {}
const $ = id => document.getElementById(id),
  esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'),
  INST = Music.INST;
Reader.setTemplates(SYMBOLS);
/* The PDF tools are kept with the app. Only the copy inside Claude, which cannot hold them, fetches them */
const OWN = !window.claude,
  PDFJS = OWN ? 'vendor/' : 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/',
  PDFLIB = OWN
    ? 'vendor/pdf-lib.min.js'
    : 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js';
const scripts = {};
const need = u =>
  scripts[u] ||
  (scripts[u] = new Promise((y, n) => {
    const s = document.createElement('script');
    s.src = u;
    s.onload = y;
    s.onerror = () => {
      delete scripts[u];
      n(Error('net'));
    };
    document.head.append(s);
  }));
/* the PDF is taken apart in the background, on another part of the processor, where the browser allows it */
let pdfWay = null;
const pdfjs = () =>
  pdfWay ||
  (pdfWay = (async () => {
    await need(PDFJS + 'pdf.min.js');
    const lib = window.pdfjsLib,
      back = async () => {
        if (!OWN || !window.Worker) throw 0;
        lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
        const get = lib.getDocument,
          w = new lib.PDFWorker();
        await w.promise;
        return Object.assign({}, lib, { getDocument: o => get(Object.assign({ worker: w }, o)) });
      };
    try {
      return await back();
    } catch (e) {
      await need(PDFJS + 'pdf.worker.min.js');
      return lib;
    }
  })().catch(e => {
    pdfWay = null;
    throw e;
  }));
