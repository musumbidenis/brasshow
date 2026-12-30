/* ---- photographs and scans. A worker finds the signs, so that the screen stays alive ---- */
const parts1 = F => {
  const o = {};
  for (const k of ['pdf', 'scans', 'pics', 'maps', 'n', 'scanned']) if (F[k] !== undefined) o[k] = F[k];
  return o;
};
/* what is kept with a score: the straightened pictures, but not the working notes */
const lighter = r =>
  Object.assign({}, r, {
    files: (r.files || []).map(f => {
      const q = Object.assign({}, f);
      delete q.scans;
      delete q.raw;
      delete q.bad;
      return q;
    }),
  });
const titleOf = F => String(F.title || F.name || '').slice(0, 80);
/* a phone with enough cores and memory reads two pages at once */
const TWO = (navigator.hardwareConcurrency || 1) >= 4 && (navigator.deviceMemory || 4) >= 3;
const scan1 = [null, null];
function scanner(L = 0) {
  if (scan1[L]) return scan1[L];
  scan1[L] = new Promise((y, n) => {
    let w = null,
      up = false,
      id = 0;
    const jobs = new Map();
    /* one picture at a time, also when a booklet and a new piece are being read together */
    let last = Promise.resolve();
    const inTurn =
      f =>
      (...a) => {
        const r = last.then(() => f(...a));
        last = r.catch(() => {});
        return r;
      };
    const plainWay = async () => {
      if (up) return;
      up = true;
      if (w) w.terminate();
      try {
        await need('scan-model.js');
        await need('scan.js');
        y(
          inTurn(async (op, m, say) => {
            const g = new Uint8Array(m.g);
            if (op === 'look') return Scan.look(g, m.w, m.h);
            const r = await Scan.readPicture(g, m.w, m.h, { no: m.no, say, rest: () => nap(0) });
            if (r.page) {
              r.picture = r.page.picture;
              delete r.page.picture;
            }
            return r;
          }),
        );
      } catch (e) {
        scan1[L] = null;
        n(e);
      }
    };
    try {
      w = new Worker('scan.js');
    } catch (e) {
      return plainWay();
    }
    const wait = setTimeout(plainWay, 12000);
    w.onmessage = e => {
      const m = e.data;
      if (m === 'ready') {
        clearTimeout(wait);
        if (up) return;
        up = true;
        return y(
          inTurn(
            (op, q, say) =>
              new Promise((yes, no) => {
                jobs.set(++id, { yes, no, say });
                w.postMessage({ id, op, g: q.g.buffer, w: q.w, h: q.h, no: q.no }, [q.g.buffer]);
              }),
          ),
        );
      }
      const j = jobs.get(m.id);
      if (!j) return;
      if (m.p !== undefined) return j.say && j.say(m.p);
      jobs.delete(m.id);
      m.error ? j.no(Error(m.error)) : j.yes(m.done);
    };
    w.onerror = e => {
      if (e.preventDefault) e.preventDefault();
      clearTimeout(wait);
      if (!up) return plainWay();
      for (const j of jobs.values()) j.no(Error('scanner: ' + (e.message || 'stopped')));
      jobs.clear();
      scan1[L] = null;
    };
  });
  return scan1[L];
}
const grey = c => {
  const { width: w, height: h } = c,
    d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data,
    g = new Uint8Array(w * h);
  for (let i = 0, k = 0; i < g.length; i++, k += 4) g[i] = (d[k] * 77 + d[k + 1] * 150 + d[k + 2] * 29) >> 8;
  return { g, w, h };
};
const board = (w, h) => {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  },
  jpeg = (c, q) =>
    new Promise(y => c.toBlob(async b => y(b ? await b.arrayBuffer() : null), 'image/jpeg', q));
async function pictureOf(src, most) {
  let im;
  try {
    im = await createImageBitmap(src, { imageOrientation: 'from-image' });
  } catch (e) {
    throw new Msg('This picture could not be opened. Save it as a JPG or PNG and try again.');
  }
  const f = Math.min(1, most / Math.max(im.width, im.height)),
    c = board(im.width * f, im.height * f),
    x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingQuality = 'high';
  x.drawImage(im, 0, 0, c.width, c.height);
  if (im.close) im.close();
  return c;
}
const blank = p => ({
  w: 600,
  h: 800,
  no: p,
  shapes: [],
  hl: [],
  vl: [],
  glyphs: [],
  diag: [],
  images: 1,
  sv: { staves: [], H: [], V: [], rest: [] },
  seen: { sym: [], beams: [], curves: [], txt: [] },
  map: { k: 1, x: 0 },
});
/* the signs on one page. Nothing is noted in F yet: the page may turn out not to be needed */
async function scanOne(F, p, page, say, L) {
  const read = await scanner(L);
  const go = async W => {
    let c;
    if (page) {
      const v0 = page.getViewport({ scale: 1 }),
        v = page.getViewport({ scale: Math.min(6, W / v0.width) });
      c = board(v.width, v.height);
      await page.render({ canvasContext: c.getContext('2d', { willReadFrequently: true }), viewport: v })
        .promise;
    } else c = await pictureOf((F.raw && F.raw[p]) || new Blob([F.pics[p]], { type: 'image/jpeg' }), 3200);
    const q = grey(c);
    c.width = 0;
    const r = await read('read', Object.assign(q, { no: p }), say);
    if (halted.has(F)) throw new Msg('Stopped.');
    return r;
  };
  let r = await go(1900);
  if (page && (r.fail || r.S < 10)) {
    const r2 = await go(r.S ? Math.min(4200, (1900 * 14) / r.S) : 3200);
    if (!r2.fail) r = r2;
  }
  return r;
}
/* ---- the words on a scanned page: titles, hymn numbers, tempo. Without internet the first time, songs simply have no title ---- */
const WORDS = OWN
  ? 'vendor/words/tesseract.min.js'
  : 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
let wordy = null,
  wordyEnd = 0;
const reads = () =>
  wordy ||
  (wordy = (async () => {
    await need(WORDS);
    const at = new URL('vendor/words', location.href).href,
      w = await Tesseract.createWorker(
        ['eng', 'swa'],
        1,
        OWN ? { workerPath: at + '/worker.min.js', corePath: at, langPath: at, workerBlobURL: false } : {},
      );
    await w.setParameters({ tessedit_pageseg_mode: '11' });
    return w;
  })());
const within = (p, ms) => Promise.race([p, new Promise((y, n) => setTimeout(() => n(Error('late')), ms))]);
const tidyWords = t =>
  t
    .replace(/[|_~^{}\[\]<>\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\d♩]+|[^\p{L}\d.)!?]+$/gu, '')
    .trim();
async function wordsOn(r, page) {
  const m = r.page.map,
    { g, w, h } = r.picture,
    ST = r.page.sv.staves,
    S = ST.length ? ST[0].S : 5,
    out = [],
    add = (t, x0, x1, y, size) =>
      out.push({ s: t, x: (x0 - m.x) * m.k, x1: (x1 - m.x) * m.k, y: y * m.k, size: size * m.k });
  /* a scan can carry its words with it, unseen */
  if (page && !r.quarter)
    try {
      const T = await page.getTextContent(),
        v = page.getViewport({ scale: w / page.getViewport({ scale: 1 }).width }),
        L = [];
      for (const i of T.items) {
        if (!i.str || !i.str.trim()) continue;
        const [x, y] = v.convertToViewportPoint(i.transform[4], i.transform[5]),
          z = Math.hypot(i.transform[2], i.transform[3]) * v.scale,
          x1 = x + i.width * v.scale,
          q = L.find(l => Math.abs(l.y - y) < z * 0.4 && x - l.x1 < z * 1.5 && x >= l.x1 - z * 0.5);
        if (q) {
          q.s += (x - q.x1 > z * 0.15 && !/\s$/.test(q.s) ? ' ' : '') + i.str;
          q.x1 = x1;
          q.z = Math.max(q.z, z);
        } else L.push({ s: i.str, x, x1, y, z });
      }
      const G = L.filter(l => /\p{L}{3}/u.test(l.s));
      if (G.length) {
        L.forEach(l => add(l.s.replace(/\s+/g, ' ').trim(), l.x, l.x1, l.y, l.z));
        return out;
      }
    } catch (e) {}
  /* otherwise look at the white strips over, between and under the lines of music */
  const px = ST.map(s => [(s.top - S * 1.2) / m.k, (s.bot + S * 4) / m.k]),
    strips = [];
  let from = 0;
  for (const [a, b] of px) {
    if (a - from > (S * 3) / m.k) strips.push([from, a]);
    from = Math.max(from, b);
  }
  if (ST.length && h - from > (S * 8) / m.k) strips.push([from, Math.min(h, from + (S * 30) / m.k)]);
  const Tw = await within(reads(), 45000);
  for (const [a, z] of strips) {
    if (a > 0 && z - a < (S * 5.5) / m.k) continue;
    const y0 = Math.max(0, Math.round(a)),
      y1 = Math.min(h, Math.round(z)),
      H = y1 - y0;
    if (H < 12) continue;
    const c = board(w, H),
      x = c.getContext('2d'),
      id = x.createImageData(w, H);
    for (let i = 0, k = 0; i < w * H; i++, k += 4) {
      id.data[k] = id.data[k + 1] = id.data[k + 2] = g[y0 * w + i];
      id.data[k + 3] = 255;
    }
    x.putImageData(id, 0, 0);
    const { data } = await within(Tw.recognize(c), 20000);
    c.width = 0;
    for (const l of data.lines || []) {
      const W = (l.words || []).filter(
        q =>
          (q.confidence > 35 || (q.confidence > 20 && /=\d{2,3}$/.test(q.text))) &&
          /[\p{L}\d=♩]/u.test(q.text),
      );
      if (!W.length || l.confidence < 55) continue;
      const t = tidyWords(W.map(q => q.text).join(' ')),
        L = (t.match(/\p{L}/gu) || []).length;
      if (!t) continue;
      const num = /^\d{1,4}[.)]?$/.test(t),
        tempo = /[=\-–]\s*\d{2,3}$/.test(t);
      if (
        !num &&
        !tempo &&
        (L < 3 || L < t.replace(/\s/g, '').length * 0.6 || !/\p{L}{3}/u.test(t) || !/[aeiouy]/i.test(t))
      )
        continue;
      const B = W.map(q => q.bbox),
        hh = B.map(b => b.y1 - b.y0).sort((p, q) => p - q)[B.length >> 1],
        deep = /[gjpqy]/.test(t);
      add(
        t,
        Math.min(...B.map(b => b.x0)),
        Math.max(...B.map(b => b.x1)),
        y0 + Math.max(...B.map(b => b.y1)) - (deep ? hh * 0.22 : 0),
        hh / (deep ? 0.95 : /[A-Z\dbdfhklt]/.test(t) ? 0.72 : 0.52),
      );
    }
  }
  /* a lone number close over a staff is a bar number or an ending, unless it stands beside the title */
  return out.filter(
    l =>
      !/^\d{1,4}[.)]?$/.test(l.s) ||
      !ST.some(s => s.top > l.y && s.top - l.y < S * 6) ||
      out.some(q => q !== l && /\p{L}{3}/u.test(q.s) && Math.abs(q.y - l.y) < q.size * 0.5),
  );
}
const wordsDone = () => {
  clearTimeout(wordyEnd);
  wordyEnd = setTimeout(() => {
    if (wordy) wordy.then(w => w.terminate()).catch(() => {});
    wordy = null;
  }, 60000);
};
const early = new WeakMap();
async function scanPage(F, p, page, n, next) {
  if (F.scans && F.scans[p]) return F.scans[p];
  F.scans = F.scans || {};
  F.pics = F.pics || {};
  F.maps = F.maps || {};
  PR.show(F, p + 1, n);
  /* the music comes first: the next page waits until it is over */
  for (let said = 0; playing && !halted.has(F); said = 1) {
    if (!said && PR.F === F) $('prT').textContent = 'Reading goes on when the music stops';
    await nap(400);
  }
  if (halted.has(F)) throw new Msg('Stopped.');
  PR.show(F, p + 1, n);
  let E = early.get(F.scans);
  if (!E) early.set(F.scans, (E = new Map()));
  const begin = (q, page, L) => {
    const o = {
      L,
      f: 0,
      say: f => {
        o.f = f;
        if (o.on) PR.step(F, q, n, f);
      },
    };
    o.r = scanOne(F, q, page, f => o.say(f), L);
    o.r.catch(() => {});
    return o;
  };
  let me = E.get(p);
  E.delete(p);
  if (!me) me = begin(p, page, 0);
  me.on = 1;
  PR.step(F, p, n, me.f);
  if (TWO && next && p + 1 < n && !E.has(p + 1) && !F.scans[p + 1])
    next(p + 1)
      .then(g => {
        if (!halted.has(F) && !E.has(p + 1) && !F.scans[p + 1]) E.set(p + 1, begin(p + 1, g, 1 - me.L));
      })
      .catch(() => {});
  let r;
  try {
    r = await me.r;
  } catch (e) {
    E.clear();
    throw e;
  }
  F.scanned = 1;
  if (r.fail) {
    if (F.was && F.was[p]) return (F.scans[p] = F.was[p]);
    (F.bad = F.bad || []).push(p + 1);
    return (F.scans[p] = blank(p));
  }
  try {
    r.page.words = await wordsOn(r, page);
  } catch (e) {
    console.warn('words', e);
    wordy = null;
  }
  wordsDone();
  const { g, w, h } = r.picture,
    c = board(w, h),
    id = new ImageData(w, h);
  for (let i = 0, k = 0; i < g.length; i++, k += 4) {
    id.data[k] = id.data[k + 1] = id.data[k + 2] = g[i];
    id.data[k + 3] = 255;
  }
  c.getContext('2d').putImageData(id, 0, 0);
  F.pics[p] = await jpeg(c, 0.72);
  c.width = 0;
  F.maps[p] = r.page.map;
  return (F.scans[p] = r.page);
}
/* photographs have no PDF around them; they are read as they are opened */
async function openFile(F) {
  if (F.pdf) {
    const lib = await pdfjs();
    return lib.getDocument({
      data: new Uint8Array(F.pdf.slice(0)),
      disableFontFace: true,
      isEvalSupported: false,
      verbosity: 0,
    }).promise;
  }
  for (let p = 0; p < F.n; p++) await scanPage(F, p, null, F.n, async () => null);
  return { numPages: F.n, getPage: async () => null, destroy() {}, cleanup() {} };
}
/* a strip at the top tells how a new piece is coming along. Nothing else has to wait for it */
const halted = new WeakSet(),
  quietly = F => !!(F.ref || F.id);
const PR = {
  F: null,
  tap: null,
  hold: '',
  put(name, text, stopB, okB) {
    const was = $('prDlg').hidden;
    $('prN').textContent = name;
    $('prT').textContent = text;
    for (const [id, t] of [
      ['prX', stopB],
      ['prOk', okB],
    ]) {
      $(id).hidden = !t;
      $(id).textContent = t || '';
    }
    $('prB').hidden = !this.F;
    $('prDlg').hidden = false;
    if (was) this.fit();
  },
  /* the music makes room for the strip, or takes it back */
  fit() {
    lay = null;
    if (view === 'play') paint(true);
  },
  show(F, i, n) {
    if (quietly(F)) return awakeNow();
    if (this.F !== F) {
      this.F = F;
      this.tap = null;
      this.id = null;
      $('prB').value = 0;
      $('toast').hidden = true;
      for (const d of ['openDlg', 'mixDlg']) if ($(d).open) $(d).close();
      awakeNow();
    }
    this.put(titleOf(F), n > 1 ? `Reading page ${i} of ${n}` : 'Reading the picture', 'Stop');
  },
  step(F, p, n, f) {
    if (this.F === F) $('prB').value = (p + f) / n;
  },
  /* what came of it, for a player who is busy with something else by now */
  say(name, text, okB, tap, id) {
    this.F = null;
    this.tap = tap || null;
    this.id = id || null;
    this.put(name, text, okB && !tap ? okB : tap && id ? 'Later' : '', tap ? okB : '');
    awakeNow();
    if (document.querySelector('dialog[open]')) toast(`${name}: ${text}`, 5000);
  },
  done() {
    this.F = this.tap = this.id = null;
    this.hold = '';
    if (!$('prDlg').hidden) {
      $('prDlg').hidden = true;
      this.fit();
    }
    awakeNow();
  },
};
$('prX').onclick = () => {
  if (!PR.F) return PR.done();
  halted.add(PR.F);
  $('prT').textContent = 'Stopping…';
};
$('prOk').onclick = () => {
  const f = PR.tap;
  PR.done();
  if (f) f();
};
