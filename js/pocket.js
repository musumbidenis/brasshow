/* ---- pocket booklets: chosen songs set out afresh at one size on A6 pages, to print, cut or fold, and play from.
   Each record keeps a copy of its songs, so it still opens when the scores it came from have been removed ---- */
const PK = Object.assign(Object.create(BK), {
  p: null,
  open() {
    return (
      this.p ||
      (this.p = new Promise(y => {
        try {
          const r = indexedDB.open('brass-pocket', 1);
          r.onupgradeneeded = () => {
            for (const s of ['books', 'bits']) r.result.createObjectStore(s, { keyPath: 'id' });
          };
          r.onsuccess = () => y(r.result);
          r.onerror = () => y(null);
        } catch (e) {
          y(null);
        }
      }))
    );
  },
});
const A6W = 297.64,
  A6H = 419.53,
  HH = A6H / 2,
  MW = 262.64,
  PS0 = 2.9,
  PSMIN = 2.2,
  HEAD1 = 23.5,
  HEAD2 = 21,
  UNDER = 9,
  MOST = 3;
const twin = o => (window.structuredClone ? structuredClone(o) : JSON.parse(JSON.stringify(o))),
  many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* ---- one song: its lines, and how they fall on the half pages ---- */
/* lines are shared out evenly, so that the last half is not left with a single line */
function halves(L, s) {
  const gap = s * 0.55,
    room = k => HH - UNDER - (k ? HEAD2 : HEAD1),
    size = G => G.reduce((q, l) => q + l.h + gap, -gap),
    G = [[]];
  for (const l of L) {
    const c = G[G.length - 1];
    if (c.length && size(c) + gap + l.h > room(G.length - 1)) G.push([l]);
    else c.push(l);
  }
  for (let k = 0; k < 60 && G.length > 1; k++) {
    let moved = false;
    for (let p = G.length - 1; p > 0; p--) {
      const a = G[p - 1],
        b = G[p],
        l = a[a.length - 1];
      if (
        a.length > 1 &&
        size(b) + gap + l.h <= room(p) &&
        (size(b) + gap + l.h) / room(p) <= size(a) / room(p - 1) + 0.001
      ) {
        b.unshift(a.pop());
        moved = true;
        break;
      }
    }
    if (!moved) break;
  }
  return G.map((c, k) => {
    const free = room(k) - size(c);
    return {
      L: c,
      gap: gap + Math.max(0, Math.min(c.length > 1 ? free / (c.length - 1) : 0, s * 2.2)),
      drop: c.length > 1 ? 0 : Math.min(free / 4, s * 3),
    };
  });
}
function setOut(q, inst, long) {
  const song = q.song,
    set1 = Object.assign({}, q.set, { inst, conc: 0 });
  Music.finger(song, set1);
  const v = Engrave.gather(Music.view(song, set1)),
    at = s => {
      const L = Engrave.breaks(v, MW / s, 8).map((ix, k, A) =>
        Engrave.line(v, ix, MW, s, { last: k === A.length - 1 }),
      );
      return { s, H: halves(L, s) };
    };
  let D = at(PS0);
  const n = D.H.length;
  for (const k of [0.96, 0.92])
    if (D.H.length === n && n > 1) {
      const d = at(PS0 * k);
      if (d.H.length < n) D = d;
    }
  q.long = D.H.length > MOST;
  q.over = false;
  if (q.long && long === 'small') {
    let d = D;
    for (let s = PS0 * 0.95; s >= PSMIN && d.H.length > MOST; s *= 0.95) d = at(s);
    /* tiny notes that still do not fit would help nobody */ if (d.H.length > MOST) q.over = true;
    else D = d;
  }
  const f = v.bars[0].notes[0] || {};
  /* nothing that cannot be drawn reaches the page */ for (const h of D.H)
    for (const l of h.L)
      l.ops = l.ops.filter(
        o =>
          (o[0] !== 'g' || GLYPHS[o[1]]) &&
          o.every(x => typeof x !== 'number' || isFinite(x)) &&
          (o[0] !== 'p' || o[1].every(isFinite)),
      );
  return Object.assign(D, {
    q,
    tempo: !song.tempo || song.guess || f.tmp ? '' : '♩ = ' + Math.round(song.tempo),
  });
}

/* fingerings a little larger than usual, as far as the closest two allow */
function bolder(D, font) {
  const long = o => font.widthOfTextAtSize(String(o[1]).replace(/[^\x20-\x7e]/g, '0'), o[4]);
  /* first, two that touch are made smaller */ for (const h of D.H)
    for (const l of h.L) {
      const F = l.ops.filter(o => o[0] === 'f');
      for (let i = 1; i < F.length; i++) {
        const a = F[i - 1],
          b = F[i],
          w = (long(a) + long(b)) / 2,
          q = w ? (b[2] - a[2] - 0.9) / w : 1;
        if (q < 1) for (const o of [a, b]) o[4] *= Math.max(0.72, q);
      }
    }
  let k = 1.2;
  for (const h of D.H)
    for (const l of h.L) {
      const F = l.ops.filter(o => o[0] === 'f');
      for (let i = 1; i < F.length; i++) {
        const a = F[i - 1],
          b = F[i],
          w =
            (font.widthOfTextAtSize(String(a[1]).replace(/[^\x20-\x7e]/g, '0'), a[4]) +
              font.widthOfTextAtSize(String(b[1]).replace(/[^\x20-\x7e]/g, '0'), b[4])) /
            2;
        if (w) k = Math.min(k, (b[2] - a[2] - 1) / w);
      }
    }
  if (k > 1)
    for (const h of D.H)
      for (const l of h.L)
        l.ops = l.ops.map(o =>
          o[0] === 'f' ? [...o.slice(0, 3), o[3] + o[4] * (k - 1) * 0.35, o[4] * k, ...o.slice(5)] : o,
        );
}

/* ---- the pages ---- */
async function makePocket(b, step) {
  await need(PDFLIB);
  const P = window.PDFLib,
    col = P.rgb(0.72, 0.1, 0.08),
    { out, font, ink, write, wide, paint } = await pen(P, col),
    grey = P.rgb(0.45, 0.45, 0.45),
    white = P.rgb(1, 1, 1),
    fold = b.style === 'fold';
  out.setTitle(b.title);
  let D = [];
  const lost = [];
  for (let i = 0; i < b.songs.length; i++) {
    if (step(i + 1, b.songs.length) === false) return null;
    /* one song that cannot be set out must not cost the whole booklet */ try {
      const d = setOut(b.songs[i], b.inst, b.long);
      d.q.n = d.H.length;
      bolder(d, font.f);
      D.push(d);
    } catch (e) {
      console.warn(e);
      const q = b.songs[i];
      lost.push(q);
      q.n = 0;
      Reports.add({
        kind: 'song',
        ref: 'pocket/' + q.src,
        sig: 'pocket booklet: a song could not be set out',
        title: q.title,
        detail: {
          why: String(e.stack || e.message).slice(0, 500),
          inst: b.inst,
          set: q.set,
          bars: JSON.stringify(q.song.bars).slice(0, 30000),
        },
      });
    }
    if (i % 3 === 2) await nap(0);
  }
  if (!b.manual) {
    D = D.map((d, i) => [d, i])
      .sort((a, c) => a[0].H.length - c[0].H.length || a[1] - c[1])
      .map(x => x[0]);
    b.songs = [...D.map(d => d.q), ...lost];
  }
  if (!D.length) throw Error('no song could be set out');
  /* the half pages in reading order. A folded page keeps two halves of one song together where it can */
  const S = fold ? [] : [{ cover: 1 }];
  D.forEach((d, i) => {
    if (fold && d.H.length > 1 && S.length % 2 && d.H.length % 2 === 0) S.push(null);
    d.H.forEach((h, k) => S.push({ d, h, k, no: i + 1 }));
  });
  const pages = [];
  if (fold) pages.push({ cover: 1 });
  for (let i = 0; i < S.length; i += 2) pages.push({ top: S[i], low: S[i + 1] });
  if (fold) while (pages.length % 4) pages.push({});
  let logo = null;
  if (b.logo)
    try {
      logo = b.lt === 'image/png' ? await out.embedPng(b.logo) : await out.embedJpg(b.logo);
    } catch (e) {
      console.error(e);
    }
  const fitted = (t, f, z, w, low) => {
    while (z > low && wide(t, f, z) > w) z -= 0.25;
    if (wide(t, f, z) > w) {
      while (t.length > 4 && wide(t + '...', f, z) > w) t = t.slice(0, -1);
      t = t.trim() + '...';
    }
    return [t, z];
  };
  /* x, y: the top left corner. h: the height the cover may fill */
  const cover = (pg, x, y, h) => {
    const cx = x + A6W / 2;
    if (logo) {
      const wd = tidy1(b.words || '');
      let k = Math.min((h * 0.66) / logo.height, (A6W - 60) / logo.width),
        lh = logo.height * k,
        z = Math.max(11, Math.min(24, lh * 0.125));
      let t = '';
      if (wd) [t, z] = fitted(wd, font.t, z, A6W - 50, 8);
      const all = lh + (t ? lh * 0.15 + z * 0.7 : 0),
        top = y - (h - all) / 2;
      pg.drawImage(logo, { x: cx - (logo.width * k) / 2, y: top - lh, width: logo.width * k, height: lh });
      if (t) write(pg, t, cx, top - all, z, font.t, ink, 0.5);
      return;
    }
    let z = 30,
      R = [];
    for (; z >= 12; z--) {
      R = [''];
      for (const w of b.title.split(' ')) {
        const t = R[R.length - 1];
        if (t && wide(t + ' ' + w, font.t, z) > A6W - 60) R.push(w);
        else R[R.length - 1] = t ? t + ' ' + w : w;
      }
      if (R.length <= 3 && R.every(t => wide(t, font.t, z) <= A6W - 60)) break;
    }
    R.forEach((t, i) =>
      write(
        pg,
        fitted(t, font.t, z, A6W - 40, 6)[0],
        cx,
        y - h / 2 + (R.length * z * 1.2) / 2 - z * 0.95 - i * z * 1.2,
        z,
        font.t,
        ink,
        0.5,
      ),
    );
  };
  const half = (pg, x, y, o) => {
    if (!o) return;
    const ml = fold ? 17.5 : 22;
    x += ml;
    const { d, h, k, no } = o,
      bx = x + MW - 7.5,
      num = String(no),
      nz = num.length > 2 ? 6.5 : 8;
    pg.drawCircle({ x: bx, y: y - 13.5, size: 7.5, color: ink });
    write(pg, num, bx, y - 13.5 - nz * 0.35, nz, font.f, white, 0.5);
    if (!k) {
      const tw = d.tempo ? wide(d.tempo, font.t, 6.5) : 0;
      if (tw) write(pg, d.tempo, x, y - 16, 6.5, font.t);
      const [t, z] = fitted(d.q.title, font.t, 10.5, MW - 2 * Math.max(20, tw + 6), 7);
      write(pg, t, x + MW / 2, y - 17, z, font.t, ink, 0.5);
    } else {
      const [t, z] = fitted(d.q.title, font.t, 7.5, MW - 80, 6.5);
      write(pg, t + ' (cont.)', x + MW / 2, y - 15, z, font.t, grey, 0.5);
    }
    let yy = y - (k ? HEAD2 : HEAD1) - h.drop;
    for (const l of h.L) {
      paint(pg, l, x, yy, d.s);
      yy -= l.h + h.gap;
    }
  };
  const thin = (pg, x0, y0, x1, y1, dash) =>
    pg.drawLine({
      start: { x: x0, y: y0 },
      end: { x: x1, y: y1 },
      thickness: 0.4,
      color: grey,
      ...(dash ? { dashArray: [4, 3] } : {}),
    });
  const draw = (pg, x, y, p, i) => {
    if (fold) {
      if (p.cover) return cover(pg, x, y, A6H);
      half(pg, x, y, p.top);
      half(pg, x, y - HH, p.low);
      return;
    }
    [p.top, p.low].forEach((o, k) => {
      const yy = y - k * HH;
      if (!o) return;
      if (o.cover) cover(pg, x, yy, HH);
      else {
        half(pg, x, yy, o);
        write(pg, String(i * 2 + k + 1), x + 22 + MW, yy - HH + 4.5, 4.5, font.r, grey, 1);
      }
    });
    write(pg, 'cut', x + 5, y - HH - 1.4, 5, font.r, grey);
    thin(pg, x + 15, y - HH, x + A6W, y - HH, true);
  };
  /* where each reading page is found in the file, for the preview */
  const spot = [],
    W4 = 595.28,
    H4 = 841.89,
    put = (pg, k, cx, cy, i) => {
      const x = cx ? W4 / 2 : 0,
        y = cy ? H4 / 2 : H4,
        w = (H4 / 2 - A6H) / 2;
      spot[i] = { k, x, y: y - w };
      draw(pg, x, y - w, pages[i], i);
    };
  let sheets = 0;
  if (fold) {
    const N = pages.length;
    for (let i = 0; i * 4 < N; i += 2) {
      const a = out.addPage([W4, H4]),
        c = out.addPage([W4, H4]),
        k = sheets * 2;
      sheets++;
      for (const j of [0, 1]) {
        const o = 2 * (i + j);
        if ((i + j) * 4 >= N) break;
        put(a, k, 0, j, N - 1 - o);
        put(a, k, 1, j, o);
        put(c, k + 1, 0, j, o + 1);
        put(c, k + 1, 1, j, N - 2 - o);
      }
      if ((i + 1) * 4 < N)
        for (const g of [a, c]) {
          write(g, 'cut', 5, H4 / 2 - 1.4, 5, font.r, grey);
          thin(g, 15, H4 / 2, W4, H4 / 2, true);
        }
    }
  } else if (b.paper === 'a6')
    pages.forEach((p, i) => {
      const pg = out.addPage([A6W, A6H]);
      spot[i] = { k: i, x: 0, y: A6H };
      draw(pg, 0, A6H, p, i);
      sheets++;
    });
  else
    for (let i = 0; i < pages.length; i += 4) {
      const pg = out.addPage([W4, H4]),
        n = Math.min(4, pages.length - i);
      for (let j = 0; j < n; j++) put(pg, sheets, j % 2, j >> 1, i + j);
      thin(pg, W4 / 2, 0, W4 / 2, H4);
      thin(pg, 0, H4 / 2, W4, H4 / 2);
      sheets++;
    }
  return {
    bytes: await out.save(),
    spot,
    sheets,
    cards: S.length,
    pages: pages.length,
    long: D.filter(d => d.q.long),
    over: D.filter(d => d.q.over),
    lost,
  };
}
/* one sheet with only page numbers, to see that the printer turns the paper over the right way */
async function testSheet() {
  await need(PDFLIB);
  const P = window.PDFLib,
    { out, font, ink, write } = await pen(P, P.rgb(0, 0, 0)),
    W = 595.28,
    H = 841.89,
    grey = P.rgb(0.45, 0.45, 0.45);
  for (const side of [
    [
      [8, 1],
      [6, 3],
    ],
    [
      [2, 7],
      [4, 5],
    ],
  ]) {
    const pg = out.addPage([W, H]);
    side.forEach((r, j) =>
      r.forEach((n, i) => {
        const x = W / 4 + (i * W) / 2,
          y = H * 0.75 - (j * H) / 2;
        write(pg, String(n), x, y - 30, 90, font.t, ink, 0.5);
        write(pg, 'page ' + n, x, y - 60, 12, font.r, ink, 0.5);
      }),
    );
    write(pg, 'cut', 5, H / 2 - 1.4, 5, font.r, grey);
    pg.drawLine({
      start: { x: 15, y: H / 2 },
      end: { x: W, y: H / 2 },
      thickness: 0.4,
      color: grey,
      dashArray: [4, 3],
    });
  }
  return out.save();
}

/* ---- choosing the songs ---- */
let pk = null,
  ps = null;
const songKey = q => q.src;
async function recordOf(src, book) {
  if (rec && rec.id === src) return rec;
  const r = book ? await BK.get('songs', src) : await DB.get(src);
  return r && (book ? r : upgrade(r));
}
const partFor = (r, inst) => {
  if (r.tracks.length < 2) return 0;
  const i = r.tracks.findIndex(t => t.set.inst === inst);
  return i >= 0 ? i : Math.min(r.cur || 0, r.tracks.length - 1);
};
function copyIn(q, r, inst) {
  if (r.tracks.length > 1) {
    q.parts = r.tracks.map(trackName);
    if (q.part === undefined || !r.tracks[q.part]) q.part = partFor(r, inst);
  } else {
    delete q.parts;
    q.part = 0;
  }
  const t = r.tracks[q.part];
  q.song = twin(t.song);
  delete q.song.sys;
  q.set = Object.assign(twin(t.set), { ks: r.ks || 0, conc: 0 });
  q.name = t.name || t.song.name || '';
  q.title = tidy1(r.title || t.song.title || q.title || 'Untitled');
  return q;
}
async function pickSongs(from, book, only) {
  const B = ((await BK.all('books')) || [])
      .sort((a, b) => b.when - a.when)
      .map(b => ({
        id: b.id,
        name: b.title,
        inst: b.inst,
        left: b.songs.filter(s => s.state !== 'ready').length,
        L: b.songs
          .filter(s => s.state === 'ready')
          .map(s => ({ src: s.id, book: b.id, title: s.title, no: s.no })),
      }))
      .filter(g => g.L.length),
    one = ((await DB.all()) || []).filter(r => r.id !== 'demo').sort((a, b) => b.when - a.when);
  if (one.length)
    B.push({
      id: 'one',
      name: B.length ? 'Other songs' : 'Your songs',
      L: one.map(r => ({ src: r.id, book: null, title: r.title || 'Untitled' })),
    });
  const all = new Set(B.flatMap(g => g.L.map(songKey))),
    old = from ? from.songs.filter(q => !all.has(songKey(q))) : [];
  if (old.length)
    B.unshift({
      id: 'old',
      name: 'Only in this booklet',
      L: old.map(q => ({ src: q.src, book: q.book, title: q.title })),
    });
  if (!B.length)
    return toast('Open some music first. The songs you save can then go into a pocket booklet.', 6000);
  const on = new Set(
    from
      ? from.songs.map(songKey)
      : only
        ? [only].filter(k => all.has(k))
        : book
          ? (B.find(g => g.id === book.id) || { L: [] }).L.map(songKey)
          : [],
  );
  ps = {
    B,
    on,
    from,
    open: new Set(
      from
        ? B.filter(g => g.L.some(q => on.has(q.src))).map(g => g.id)
        : [book ? book.id : only ? 'one' : B[0].id],
    ),
  };
  $('psI').innerHTML = instList();
  $('psI').value = from ? from.inst : book ? book.inst : mem.get('inst') || 'trumpet';
  if (!$('psI').value) $('psI').value = 'trumpet';
  drawPick();
  $('psDlg').showModal();
  $('psDlg').scrollTop = 0;
}
function drawPick() {
  $('psL').innerHTML = ps.B.map(g => {
    const n = g.L.filter(q => ps.on.has(q.src)).length,
      o = ps.open.has(g.id);
    return `<li data-g="${esc(g.id)}"><div class="gh"><label class="ck"><input type="checkbox" data-all${n === g.L.length ? ' checked' : ''} aria-label="All of ${esc(g.name)}"></label><button aria-expanded="${o}"><span>${esc(g.name)}</span><small>${n ? n + ' of ' : ''}${many(g.L.length, 'song')}${g.left ? `, ${g.left} not ready` : ''}</small>${ARROW}</button></div>${o ? `<ul>${g.L.map(q => `<li><label><input type="checkbox" data-q="${esc(q.src)}"${ps.on.has(q.src) ? ' checked' : ''}><span>${q.no ? esc(q.no) + '. ' : ''}${esc(q.title)}</span></label></li>`).join('')}</ul>` : ''}</li>`;
  }).join('');
  ps.B.forEach((g, i) => {
    const n = g.L.filter(q => ps.on.has(q.src)).length;
    $('psL').children[i].querySelector('[data-all]').indeterminate = n > 0 && n < g.L.length;
  });
  const n = ps.on.size;
  $('psGo').disabled = !n;
  $('psGo').textContent = n ? `${ps.from ? 'Use' : 'Make it with'} ${many(n, 'song')}` : 'Tick some songs';
}
$('psL').onchange = e => {
  const c = e.target,
    g = ps.B.find(g => g.id === c.closest('[data-g]').dataset.g);
  if (c.dataset.q) c.checked ? ps.on.add(c.dataset.q) : ps.on.delete(c.dataset.q);
  else for (const q of g.L) c.checked ? ps.on.add(q.src) : ps.on.delete(q.src);
  const f = c.dataset.q
    ? `[data-q="${CSS.escape(c.dataset.q)}"]`
    : `[data-g="${CSS.escape(g.id)}"] [data-all]`;
  drawPick();
  const x = $('psL').querySelector(f);
  if (x) x.focus({ preventScroll: true });
};
$('psL').onclick = e => {
  const a = e.target.closest('button');
  if (!a) return;
  const id = a.closest('[data-g]').dataset.g;
  ps.open.has(id) ? ps.open.delete(id) : ps.open.add(id);
  drawPick();
  $('psL')
    .querySelector(`[data-g="${CSS.escape(id)}"] button`)
    .focus({ preventScroll: true });
};
$('psGo').onclick = async () => {
  const inst = $('psI').value,
    from = ps.from,
    want = ps.B.flatMap(g => g.L).filter(q => ps.on.has(q.src)),
    had = new Map((from ? from.songs : []).map(q => [q.src, q]));
  $('psGo').disabled = true;
  $('psGo').textContent = 'Getting the songs…';
  try {
    const list = [
        ...(from ? from.songs.filter(q => ps.on.has(q.src)) : []),
        ...want.filter(q => !had.has(q.src)).map(q => ({ src: q.src, book: q.book, title: q.title })),
      ],
      S = [];
    for (const q of list) {
      const r = await recordOf(q.src, q.book);
      if (r)
        S.push(copyIn(from && from.inst !== inst ? Object.assign({}, q, { part: undefined }) : q, r, inst));
      else if (q.song) S.push(q);
    }
    if (!S.length) throw 0;
    const src = ps.B.find(g => g.L.some(q => ps.on.has(q.src))),
      b = from || {
        id: 'pk' + Date.now(),
        title: src && src.id !== 'one' && src.id !== 'old' ? src.name : 'My songs',
        style: 'cards',
        paper: 'a4',
        long: 'more',
        manual: 0,
        ...(await lastLogo()),
      };
    const w0 = b.auto;
    b.songs = S;
    const named = !from || b.inst !== inst;
    b.inst = inst;
    if (named && (!b.words || b.words === w0)) b.words = b.auto = partWords(b);
    if (INST[inst].kind !== 'perc') mem.set('inst', inst);
    if (!from) newMusic();
    $('psDlg').close();
    for (const d of ['openDlg', 'boDlg', 'bkDlg']) if ($(d).open) $(d).close();
    await openPocket(b, true);
  } catch (e) {
    console.error(e);
    toast('These songs could not be opened.');
    drawPick();
  }
};
/* the name printed on the parts, when most of them agree on it; otherwise the instrument */
function partWords(b) {
  const c = {};
  for (const q of b.songs) if (q.name && !q.parts) c[tidy1(q.name)] = (c[tidy1(q.name)] || 0) + 1;
  const [n, k] = Object.entries(c).sort((a, b) => b[1] - a[1])[0] || [];
  return n && k > b.songs.length / 2 && n.length < 28 ? n : INST[b.inst].name;
}
const lastLogo = async () => {
  const l = await PK.get('bits', 'logo').catch(() => null);
  return l && l.logo ? { logo: l.logo, lt: l.lt } : {};
};

/* ---- the finished booklet: look through it, change it, print it ---- */
let pkRun = 0,
  pkOut = null,
  pkDoc = null,
  pkAt = 0,
  pkDraw = 0;
const keepPocket = async b => {
  b.when = Date.now();
  if (!(await PK.put('books', b))) toast(FULL, 8000);
};
async function openPocket(b, fresh) {
  if (!b) return toast('This booklet is no longer here.');
  stop();
  pk = b;
  if (!fresh)
    for (const q of b.songs) {
      const r = await recordOf(q.src, q.book).catch(() => null);
      if (r) copyIn(q, r, b.inst);
    }
  $('pkT').textContent = b.title;
  for (const i of document.querySelectorAll('#pkDlg [name=pz]')) i.checked = i.value === b.style;
  for (const i of document.querySelectorAll('#pkDlg [name=pg]')) i.checked = i.value === b.long;
  $('pkP').value = b.paper;
  const f = new File(['x'], 'x.pdf', { type: 'application/pdf' });
  $('pkSend').hidden = !(navigator.canShare && navigator.canShare({ files: [f] }));
  if (!$('pkDlg').open) $('pkDlg').showModal();
  $('pkDlg').scrollTop = 0;
  pkAt = 0;
  $('pkPrev').replaceChildren();
  /* the choice of songs is kept even if something goes wrong below */ if (fresh) await keepPocket(b);
  await buildPocket();
}
const STEPS = {
  a4: [
    'Print on one side of the paper. In the print settings choose A4 and "Actual size" or 100%, not "Fit".',
    'Cut along the plain lines, then along the dashed line.',
    'Put the cards in order. The small number in the corner helps.',
    'Staple or bind them along the left edge.',
  ],
  a6: [
    'Print on one side of A6 paper, at "Actual size" or 100%.',
    'Cut along the dashed line.',
    'Put the cards in order. The small number in the corner helps.',
    'Staple or bind them along the left edge.',
  ],
  fold: [
    'Save and print the test sheet first. Cut it in two, put the half with page 1 outside, and fold. The pages should run from 1 to 8.',
    'Print the booklet the same way: A4, both sides, "Flip on long edge", "Actual size" or 100%.',
    'Cut every sheet in two along the dashed line.',
    'Stack the halves: sheet 1 top, sheet 1 bottom, sheet 2 top, and so on, with the cover outside.',
    'Fold in the middle and staple along the fold.',
  ],
};
async function buildPocket() {
  const b = pk,
    run = ++pkRun,
    fold = b.style === 'fold';
  pkOut = null;
  $('pkSave').disabled = $('pkSend').disabled = $('pkB').disabled = $('pkF').disabled = true;
  $('pkPrev').style.opacity = 0.4;
  $('pkLost').hidden = true;
  $('pkN').textContent = 'Setting out the music…';
  $('pkI').textContent = '';
  $('pkProw').hidden = fold;
  $('pkTest').hidden = !fold;
  $('pkMo').textContent = fold ? 'More pages' : 'More cards';
  $('pkH').innerHTML = STEPS[fold ? 'fold' : b.paper].map(t => `<li>${t}</li>`).join('');
  try {
    const o = await makePocket(b, (i, n) => {
      if (run !== pkRun) return false;
      $('pkN').textContent = `Setting out song ${i} of ${n}…`;
    });
    if (run !== pkRun || !o) return;
    pkOut = {
      blob: new Blob([o.bytes], { type: 'application/pdf' }),
      name: `${plain(b.title)} - ${fold ? 'pocket booklet' : 'pocket cards'}.pdf`,
      o,
    };
    $('pkSave').disabled = $('pkSend').disabled = false;
    await keepPocket(b);
    const names = L =>
      L.slice(0, 2)
        .map(d => d.q.title)
        .join(', ') + (L.length > 2 ? ` and ${L.length - 2} more` : '');
    $('pkLost').hidden = !o.lost.length;
    $('pkLost').textContent = o.lost.length
      ? `Left out, because ${o.lost.length === 1 ? 'it' : 'they'} could not be set out: ${o.lost.map(q => q.title).join(', ')}. Send the problem report from the More menu.`
      : '';
    $('pkLong').hidden = !o.long.length;
    if (o.long.length) {
      const L = o.long,
        V = o.over,
        it = q => q.length === 1,
        unit = fold ? 'pages' : 'cards';
      $('pkLt').textContent =
        b.long === 'small'
          ? (V.length < L.length ? `Smaller notes used for ${names(L.filter(d => !d.q.over))}. ` : '') +
            (V.length
              ? `${names(V)} ${it(V) ? 'is' : 'are'} too long even with the smallest notes, so ${it(V) ? 'it keeps' : 'they keep'} the normal size on more ${unit}.`
              : '')
          : `${names(L)} ${it(L) ? 'needs' : 'need'} more than 3 ${fold ? 'half pages' : 'cards'}. Use smaller notes for ${it(L) ? 'it' : 'them'}?`;
    }
    const lib = await pdfjs(),
      d = await lib.getDocument({ data: o.bytes.slice(0), isEvalSupported: false, verbosity: 0 }).promise;
    if (run !== pkRun) return d.destroy();
    if (pkDoc) pkDoc.destroy();
    pkDoc = d;
    pkAt = Math.min(pkAt, o.pages - 1);
    $('pkI').textContent =
      `${many(b.songs.length, 'song')}, ${fold ? many(o.pages, 'page') : many(o.cards, 'card')}, ${o.sheets} ${o.sheets === 1 ? 'sheet' : 'sheets'} of ${b.paper === 'a6' && !fold ? 'A6' : 'A4'}${fold ? ', both sides' : ''}`;
    await leaf(0);
  } catch (e) {
    console.error(e);
    if (run !== pkRun) return;
    $('pkPrev').replaceChildren();
    $('pkN').textContent = pkOut
      ? 'Ready to save.'
      : e.message === 'net'
        ? 'Connect to the internet once, so the PDF tools can load.'
        : 'The booklet could not be made.';
  }
}
/* the preview turns the pages in the order they are read, wherever they sit on the printed sheet */
async function leaf(k) {
  if (!pkOut || !pkDoc) return;
  const o = pkOut.o,
    run = ++pkDraw,
    r1 = pkRun;
  pkAt = Math.max(0, Math.min(o.pages - 1, pkAt + k));
  $('pkB').disabled = !pkAt;
  $('pkF').disabled = pkAt >= o.pages - 1;
  $('pkN').textContent = `Page ${pkAt + 1} of ${o.pages}`;
  const s = o.spot[pkAt],
    p = await pkDoc.getPage(s.k + 1),
    z = 3,
    H = p.getViewport({ scale: 1 }).height,
    v = p.getViewport({ scale: z, offsetX: -s.x * z, offsetY: -(H - s.y) * z }),
    c = document.createElement('canvas');
  c.width = A6W * z;
  c.height = A6H * z;
  await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
  if (run !== pkDraw || r1 !== pkRun) return;
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', `Page ${pkAt + 1}`);
  $('pkPrev').replaceChildren(c);
  $('pkPrev').style.opacity = 1;
}
$('pkB').onclick = () => leaf(-1);
$('pkF').onclick = () => leaf(1);
{
  let x0 = null;
  const el = $('pkPrev');
  el.addEventListener('pointerdown', e => (x0 = e.clientX));
  el.addEventListener('pointerup', e => {
    if (x0 !== null && Math.abs(e.clientX - x0) > 40) leaf(e.clientX < x0 ? 1 : -1);
    x0 = null;
  });
  el.addEventListener('pointercancel', () => (x0 = null));
}
$('pkDlg').addEventListener('change', e => {
  const t = e.target;
  if (t.name === 'pz') {
    pk.style = t.value;
    pkAt = 0;
  } else if (t.name === 'pg') pk.long = t.value;
  else if (t.id === 'pkP') {
    pk.paper = t.value;
  } else return;
  buildPocket();
});
$('pkDlg').addEventListener('close', () => {
  pkRun++;
  pkOut = null;
  if (pkDoc) {
    pkDoc.destroy();
    pkDoc = null;
  }
  $('pkPrev').replaceChildren();
});
for (const [id, share] of [
  ['pkSave', false],
  ['pkSend', true],
])
  $(id).onclick = async () => {
    if (!pkOut) return;
    try {
      await deliver(pkOut.blob, pkOut.name, share);
    } catch (e) {
      console.error(e);
      if (!/declin|cancel|denied/i.test(e.code + e.message)) toast('The PDF could not be saved.');
    }
  };
$('pkTest').onclick = async () => {
  try {
    await deliver(
      new Blob([await testSheet()], { type: 'application/pdf' }),
      'Test sheet.pdf',
      !$('pkSend').hidden,
    );
  } catch (e) {
    console.error(e);
    if (!/declin|cancel|denied/i.test(e.code + e.message)) toast('The test sheet could not be saved.');
  }
};
$('pkQ').onclick = () => pickSongs(pk);

/* ---- the order of the songs ---- */
let poWas = '';
const sig = () => JSON.stringify([pk.manual, pk.songs.map(q => [q.src, q.part])]);
const ARR = d =>
  `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d < 0 ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'}"/></svg>`;
function drawOrder() {
  const L = pk.songs,
    w = pk.style === 'fold' ? 'half page' : 'card';
  $('poL').innerHTML = L.map(
    (q, i) =>
      `<li data-i="${i}"><input type="text" inputmode="numeric" maxlength="3" value="${i + 1}" aria-label="Number of ${esc(q.title)}"><div><span>${esc(q.title)}</span><small>${q.n ? many(q.n, w) : ''}</small>${q.parts ? `<select aria-label="Part for ${esc(q.title)}">${q.parts.map((p, k) => `<option value="${k}"${k === q.part ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select>` : ''}</div><button class="ix" data-d="-1" aria-label="Move ${esc(q.title)} up"${i ? '' : ' disabled'}>${ARR(-1)}</button><button class="ix" data-d="1" aria-label="Move ${esc(q.title)} down"${i < L.length - 1 ? '' : ' disabled'}>${ARR(1)}</button></li>`,
  ).join('');
  $('poS').hidden = !pk.manual;
}
const shift1 = (i, k) => {
  const L = pk.songs;
  k = Math.max(0, Math.min(L.length - 1, k));
  if (i === k) return i;
  L.splice(k, 0, L.splice(i, 1)[0]);
  pk.manual = 1;
  return k;
};
$('pkO').onclick = () => {
  poWas = sig();
  drawOrder();
  $('poDlg').showModal();
  $('poDlg').scrollTop = 0;
};
$('poL').onclick = e => {
  const a = e.target.closest('[data-d]');
  if (!a) return;
  const i = +a.closest('li').dataset.i,
    k = shift1(i, i + +a.dataset.d);
  drawOrder();
  const li = $('poL').children[k];
  (
    li.querySelector(`[data-d="${a.dataset.d}"]:not(:disabled)`) ||
    li.querySelector('[data-d]:not(:disabled)') ||
    li
  ).focus();
};
$('poL').onchange = async e => {
  const i = +e.target.closest('li').dataset.i,
    q = pk.songs[i];
  if (e.target.tagName === 'SELECT') {
    q.part = +e.target.value;
    const r = await recordOf(q.src, q.book);
    if (r) copyIn(q, r, pk.inst);
    else toast('The score this came from is no longer here, so its other parts are gone.');
    return;
  }
  const n = parseInt(e.target.value, 10),
    k = n ? shift1(i, n - 1) : i;
  drawOrder();
  $('poL').children[k].scrollIntoView({ block: 'nearest' });
};
$('poS').onclick = () => {
  pk.manual = 0;
  pk.songs.sort((a, b) => (a.n || 0) - (b.n || 0));
  drawOrder();
};
$('poDlg').addEventListener('close', () => {
  if (sig() !== poWas) buildPocket();
});

/* ---- the cover ---- */
let pcWas = '';
const pcSig = () => [pk.title, pk.words, pk.logo ? pk.logo.byteLength : 0].join('|');
function drawCover() {
  $('pcRow').hidden = !pk.logo;
  $('pcDel').hidden = !pk.logo;
  $('pcPick').textContent = pk.logo ? 'Change the logo' : 'Add a logo';
  $('pcImg').hidden = !pk.logo;
  if ($('pcImg').src) URL.revokeObjectURL($('pcImg').src);
  if (pk.logo) $('pcImg').src = URL.createObjectURL(new Blob([pk.logo], { type: pk.lt }));
  else $('pcImg').removeAttribute('src');
}
$('pkC').onclick = () => {
  pcWas = pcSig();
  $('pcN').value = pk.title;
  $('pcW').value = pk.words || '';
  drawCover();
  $('pcDlg').showModal();
};
$('pcF').onchange = async () => {
  const f = $('pcF').files[0];
  $('pcF').value = '';
  if (!f) return;
  const u = URL.createObjectURL(f);
  try {
    const im = new Image();
    im.src = u;
    await im.decode();
    const k = Math.min(1, 1200 / Math.max(im.naturalWidth, im.naturalHeight)),
      c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * k));
    c.height = Math.max(1, Math.round(im.naturalHeight * k));
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    let o = await new Promise(y => c.toBlob(y, 'image/png'));
    /* a photograph is far smaller as a JPEG */ if (o.size > 900000) {
      const x = c.getContext('2d');
      x.globalCompositeOperation = 'destination-over';
      x.fillStyle = '#fff';
      x.fillRect(0, 0, c.width, c.height);
      o = await new Promise(y => c.toBlob(y, 'image/jpeg', 0.88));
    }
    pk.logo = await o.arrayBuffer();
    pk.lt = o.type;
    await PK.put('bits', { id: 'logo', logo: pk.logo, lt: pk.lt });
    drawCover();
  } catch (e) {
    console.error(e);
    toast('This picture could not be opened. Try a JPG or PNG.');
  }
  URL.revokeObjectURL(u);
};
$('pcDel').onclick = async () => {
  delete pk.logo;
  delete pk.lt;
  await PK.del('bits', 'logo');
  drawCover();
};
$('pcDlg').addEventListener('close', () => {
  pk.title = tidy1($('pcN').value) || pk.title;
  pk.words = tidy1($('pcW').value);
  $('pkT').textContent = pk.title;
  if (pcSig() !== pcWas) {
    pkAt = 0;
    buildPocket();
  }
});

/* a pocket booklet from a backup: only what the app itself would have written */
function soundPocket(b) {
  if (!b || !/^pk\d+$/.test(b.id) || !Array.isArray(b.songs) || !b.songs.length || !INST[b.inst]) throw 0;
  for (const q of b.songs) {
    if (!q || !q.song || !Array.isArray(q.song.bars) || !q.song.bars.length || !q.set) throw 0;
    if (!INST[q.set.inst]) q.set.inst = b.inst;
    q.title = tidy1(q.title || 'Untitled').slice(0, 120);
  }
  b.title = tidy1(b.title || 'My songs').slice(0, 80);
  if (b.logo && !(b.logo instanceof ArrayBuffer)) delete b.logo;
  return b;
}

/* ---- the ways in ---- */
$('pkNew').onclick = () => {
  $('menuDlg').close();
  pickSongs();
};
$('boPocket').onclick = () => {
  const b = shownBook;
  if (!b.songs.some(s => s.state === 'ready')) return toast('Wait until a song has been read.');
  pickSongs(null, b);
};
