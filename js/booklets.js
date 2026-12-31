/* ---- booklets: one PDF holding many songs. The PDF is kept once; every song is read from it on its own, so a long
   booklet never has to be in the phone's memory all at once ---- */
const BK = {
  open() {
    return (
      this.p ||
      (this.p = new Promise(y => {
        try {
          const r = indexedDB.open('brass-booklets', 1);
          r.onupgradeneeded = () => {
            for (const s of ['books', 'songs', 'files']) r.result.createObjectStore(s, { keyPath: 'id' });
          };
          r.onsuccess = () => y(r.result);
          r.onerror = () => y(null);
        } catch (e) {
          y(null);
        }
      }))
    );
  },
  async run(s, m, f) {
    const d = await this.open();
    if (!d) return null;
    return new Promise(y => {
      try {
        const t = d.transaction(s, m),
          r = f(t.objectStore(s));
        let v = null;
        r.onsuccess = () => {
          v = r.result;
          if (m === 'readonly') y(v);
        };
        t.oncomplete = () => y(v);
        t.onabort = t.onerror = () => y(null);
      } catch (e) {
        console.error(e);
        y(null);
      }
    });
  },
  all(s) {
    return this.run(s, 'readonly', o => o.getAll());
  },
  get(s, id) {
    return this.run(s, 'readonly', o => o.get(id));
  },
  /* working notes left on a scanned page cannot be stored, and are not needed again */ put(s, v) {
    if (v && v.scans) {
      v = Object.assign({}, v, { scans: Object.assign(Array.isArray(v.scans) ? [] : {}, v.scans) });
      for (const p in v.scans)
        if (v.scans[p]) {
          const q = (v.scans[p] = Object.assign({}, v.scans[p]));
          for (const k of ['prep', 'groups', 'L', 'odd']) delete q[k];
        }
    }
    return this.run(s, 'readwrite', o => o.put(v));
  },
  del(s, id) {
    return this.run(s, 'readwrite', o => o.delete(id));
  },
};
const FULL =
    'There is not enough space on this device to keep the booklet. Remove something you no longer need and try again.',
  TAGS = ['Hymn', 'March', 'Christmas', 'Parade', 'Practice'],
  nap = ms => new Promise(r => setTimeout(r, ms)),
  tidy1 = v => String(v).replace(/\s+/g, ' ').trim();
/* one copy of each booklet in use, so that the reader, the contents and the player agree */
const shelfMap = new Map();
async function getBook(id) {
  if (shelfMap.has(id)) return shelfMap.get(id);
  const b = await BK.get('books', id);
  if (!b) return null;
  if (!shelfMap.has(id)) shelfMap.set(id, b);
  return shelfMap.get(id);
}
const saveBook = b => (shelfMap.get(b.id) === b ? BK.put('books', b) : null);
let bfile = null,
  bdoc = null;
const bookFile = async id => {
  if (!bfile || bfile.id !== id) bfile = await BK.get('files', id);
  /* what an older reader saw on the scanned pages is not used for new readings */ if (
    bfile &&
    bfile.scans &&
    (bfile.rd || 1) < READER
  ) {
    bfile.was = bfile.scans;
    bfile.scans = {};
  }
  if (bfile && bfile.pdf) for (const k of ['scans', 'pics', 'maps']) bfile[k] = bfile[k] || {};
  if (!bfile) throw new Msg('The pages of this booklet are missing. Open the PDF again.');
  return bfile;
};
/* pages that had to be read as pictures are kept with the booklet */
const keepFile = async () => {
  const q = Object.assign({}, bfile);
  if (q.was) {
    q.rd = bfile.rd = READER;
    delete q.was;
    delete bfile.was;
  }
  delete q.bad;
  await BK.put('files', q);
};
async function bookDoc(id) {
  if (bdoc && bdoc.id === id) return bdoc;
  const F = await bookFile(id),
    doc = await openFile(F);
  if (bdoc && bdoc.id !== id) bdoc.doc.destroy();
  const cache = seeds.get(id) || new Map();
  seeds.clear();
  return (bdoc = { id, F, doc, cache });
}
const light1 = r =>
  Object.assign({}, r, {
    files: r.files.map(f => {
      if (!f.ref) return f;
      const q = Object.assign({}, f);
      for (const k of ['pdf', 'scans', 'pics', 'maps', 'n', 'raw']) delete q[k];
      return q;
    }),
  });
/* a song sent by itself leaves the rest of the booklet behind */
const alone = r => {
  if (!r.book) return r;
  const q = Object.assign({}, r, { files: r.files.map(f => (f.ref ? { name: f.name } : f)) });
  delete q.book;
  return q;
};
/* what the contents page says about a song */
function facts(e, r) {
  const t = r.tracks[r.cur] || r.tracks[0],
    v = Music.view(t.song, t.set),
    b = v.bars.find(b => b.notes.some(n => !n.r)) || v.bars[0];
  Object.assign(e, {
    title: r.title || t.song.title || e.title,
    key: INST[t.set.inst].kind === 'perc' ? null : b.key,
    time: b.time.join('/'),
    bars: t.song.bars.length,
    parts: r.tracks.length,
    look: Music.check(t.song).length,
    state: 'ready',
  });
  delete e.why;
  return e;
}
async function keepSong(r) {
  const b = await getBook(r.book),
    e = b && b.songs.find(s => s.id === r.id);
  if (!e) return;
  facts(e, r);
  if (r.tracks.length === 1 && !r.voices) {
    const k = r.tracks[0].set.inst;
    if (k === b.inst) delete e.inst;
    else e.inst = k;
  }
  if (!(await BK.put('songs', light1(r)))) toast(FULL, 8000);
  await saveBook(b);
  if (rec === r) bookBar();
}
async function songOf(id) {
  const r = await BK.get('songs', id);
  if (!r) return null;
  for (const f of r.files) if (f.ref) Object.assign(f, parts1(await bookFile(f.ref)));
  return r;
}

/* ---- a PDF was opened: is it one piece, or many? ---- */
/* the pages of a file that has just been looked through, so that they are not taken apart a second time */
const looked = new WeakMap(),
  seeds = new Map();
async function lookThrough(F) {
  const lib = F.pdf ? await pdfjs() : { OPS: {} },
    doc = await openFile(F);
  if (doc.numPages < 1) return null;
  const cache = new Map(),
    O = await Reader.outline(doc, lib.OPS, {
      cache,
      scans: F.scans || (F.scans = {}),
      scan: (p, page) => scanPage(F, p, page, doc.numPages, q => doc.getPage(q + 1)),
      progress: (i, n) => {
        if (n > 2 && PR.F !== F) toast(`Looking through page ${i} of ${n}…`, 60000);
      },
    });
  if (O) {
    O.doc = doc;
    O.cache = cache;
  }
  if (!O || !O.booklet) looked.set(F, { doc, cache });
  return O;
}
const oneOf = k => pickInst(k) || null,
  instList = first => (first ? `<option value="">${first}</option>` : '') + $('inst').innerHTML;
let RV = null;
function review(F, O, file1) {
  const known = oneOf(O.inst),
    last = mem.get('inst'),
    low = k => INST[k] && /^(valve|trombone|euph|ebass|tuba|bari)/.test(k),
    inst = known || (O.bass ? (low(last) ? last : pickInst('anytrombone')) : last) || 'trumpet';
  RV = {
    F,
    O,
    file1,
    open: -1,
    pages: new Map(),
    songs: O.songs.map(s => ({
      no: s.no,
      title: s.title,
      by: s.by,
      p: s.p,
      y: s.y,
      sys: s.sys,
      on: true,
      inst: '',
    })),
  };
  $('rvN').value = O.name || F.name;
  $('rvI').innerHTML = instList();
  $('rvI').value = inst;
  $('rvS').innerHTML = $('src').innerHTML;
  $('rvS').value = 'auto';
  $('rvI').closest('.row').hidden = O.many;
  $('rvIn').textContent = O.many
    ? ''
    : known
      ? 'Taken from the name printed on the part.'
      : O.bass
        ? 'Suggested because the notes are in bass clef.'
        : '';
  $('rvSrow').hidden = true;
  $('rvSb').hidden = O.bass || O.many || !!known;
  $('rvCrow').hidden = !O.many;
  const P = O.scans;
  $('rvW').hidden = !P.length;
  $('rvW').textContent = P.length
    ? `${P.length === 1 ? `Page ${P[0]} is a photo or scan` : `Pages ${P.slice(0, -1).join(', ')} and ${P[P.length - 1]} are photos or scans`}. The music there can't be read, so it is not in the list.`
    : '';
  drawReview();
  for (const d of ['openDlg']) if ($(d).open) $(d).close();
  $('rvDlg').showModal();
  $('rvDlg').scrollTop = 0;
}
const ARROW =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>';
const called = (s, i) => s.title || `Song ${s.no || i + 1}`;
function drawReview() {
  const S = RV.songs,
    n = S.filter(s => s.on).length;
  $('rvT').textContent =
    `${S.length} ${S.length === 1 ? 'song' : 'songs'} found. Check that each starts in the right place. Tap a song to change it, or untick it to leave it out.`;
  $('rvGo').textContent = `Save ${n} ${n === 1 ? 'song' : 'songs'}`;
  $('rvGo').disabled = !n;
  $('rvL').innerHTML = S.map((s, i) => {
    const o = RV.open === i,
      nm = esc(called(s, i));
    return `<li data-i="${i}"${s.on ? '' : ' class="off"'}><div class="hd1"><label class="ck"><input type="checkbox" data-a="on"${s.on ? ' checked' : ''} aria-label="Keep ${nm}"></label><button class="nm1" data-a="open" aria-expanded="${o}"><span>${s.no ? esc(s.no) + '. ' : ''}${nm}</span><small>page ${s.p + 1}</small>${ARROW}</button></div>${o ? '' : `<canvas data-l="0"${roomFor(s.sys[0])} role="img" aria-label="First line of ${nm}"></canvas>`}${o ? `<div class="xt1"><div class="two"><div class="row" style="margin:0"><label for="rvNo">Number</label><input type="text" id="rvNo" data-a="no" maxlength="6" value="${esc(s.no || '')}"></div><div class="row" style="margin:0"><label for="rvTi">Title</label><input type="text" id="rvTi" data-a="title" maxlength="120" value="${esc(s.title)}" placeholder="${nm}"></div></div>${RV.O.many ? '' : `<div class="row" style="margin:0"><label for="rvOwn">Instrument for this song</label><select id="rvOwn" data-a="inst">${instList('Same as the booklet')}</select></div>`}${i ? `<div class="pre"><button data-a="join">Join with the song before</button></div>` : ''}<div class="cut">${s.sys.map((_, l) => `${l ? `<button data-a="cut" data-l="${l}">Start a new song at this line</button>` : ''}<canvas data-l="${l}" role="img" aria-label="Line ${l + 1} of ${nm}"></canvas>`).join('')}</div></div>` : ''}</li>`;
  }).join('');
  if (RV.open >= 0 && $('rvOwn')) $('rvOwn').value = S[RV.open].inst;
  pictures();
}
/* small pictures of the lines, drawn as they come into view; the last few pages are kept */
/* the picture of a line gets its room before it is drawn, so that the list does not jump */
const roomFor = y =>
  y
    ? ` width="${Math.round(y.x1 - Math.max(0, y.x0 - y.S * 3) + y.S)}" height="${Math.round(y.bot - y.top + y.S * 6.8)}"`
    : '';
let rvIO = null,
  rvQ = Promise.resolve();
async function pageOf(R, p) {
  if (R.pages.has(p)) return R.pages.get(p);
  if (R.F.pics && R.F.pics[p]) {
    const c = await pictureOf(new Blob([R.F.pics[p]], { type: 'image/jpeg' }), 3000),
      m = R.F.maps[p],
      o = { c, sc: 1 / m.k, ox: m.x };
    R.pages.set(p, o);
    if (R.pages.size > 4) {
      const k = R.pages.keys().next().value;
      R.pages.get(k).c.width = 0;
      R.pages.delete(k);
    }
    return o;
  }
  const pg = await R.O.doc.getPage(p + 1),
    v0 = pg.getViewport({ scale: 1 }),
    sc = Math.min(2.4, 900 / v0.width),
    c = document.createElement('canvas'),
    v = pg.getViewport({ scale: sc });
  c.width = v.width;
  c.height = v.height;
  await pg.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
  pg.cleanup();
  const o = { c, sc };
  R.pages.set(p, o);
  if (R.pages.size > 4) {
    const k = R.pages.keys().next().value;
    R.pages.get(k).c.width = 0;
    R.pages.delete(k);
  }
  return o;
}
function pictures() {
  if (rvIO) rvIO.disconnect();
  const R = RV;
  rvIO = new IntersectionObserver(
    es =>
      es.forEach(e => {
        if (!e.isIntersecting) return;
        rvIO.unobserve(e.target);
        rvQ = rvQ
          .then(async () => {
            if (RV !== R || !e.target.isConnected) return;
            const s = R.songs[+e.target.closest('[data-i]').dataset.i],
              y = s.sys[+e.target.dataset.l],
              { c, sc, ox = 0 } = await pageOf(R, y.p);
            const x0 = Math.max(0, y.x0 - y.S * 3),
              x1 = y.x1 + y.S,
              t = Math.max(0, y.top - y.S * 3.4),
              b = y.bot + y.S * 3.4,
              T = e.target;
            T.width = (x1 - x0) * sc;
            T.height = (b - t) * sc;
            T.getContext('2d').drawImage(c, x0 * sc + ox, t * sc, T.width, T.height, 0, 0, T.width, T.height);
          })
          .catch(e => console.error(e));
      }),
    { root: $('rvDlg'), rootMargin: '300px' },
  );
  $('rvL')
    .querySelectorAll('canvas')
    .forEach(c => rvIO.observe(c));
}
$('rvL').onclick = e => {
  const a = e.target.closest('[data-a]');
  if (!a || !/^(open|join|cut)$/.test(a.dataset.a)) return;
  const i = +a.closest('[data-i]').dataset.i,
    S = RV.songs,
    s = S[i];
  let f = i;
  if (a.dataset.a === 'open') RV.open = RV.open === i ? -1 : i;
  if (a.dataset.a !== 'open') (RV.log = RV.log || []).push({ did: a.dataset.a, page: s.p + 1, song: i + 1 });
  if (a.dataset.a === 'join') {
    S[i - 1].sys = S[i - 1].sys.concat(s.sys);
    S[i - 1].on = true;
    S.splice(i, 1);
    RV.open = -1;
    f = i - 1;
  }
  if (a.dataset.a === 'cut') {
    const l = +a.dataset.l,
      y = s.sys[l],
      z = s.sys[l - 1];
    const n = {
      no: '',
      title: '',
      by: '',
      p: y.p,
      y: z.p === y.p ? (z.bot + y.top) / 2 : -1e9,
      sys: s.sys.splice(l),
      on: true,
      inst: s.inst,
    };
    S.splice(i + 1, 0, n);
    RV.open = i + 1;
    f = i + 1;
  }
  drawReview();
  const li = $('rvL').children[f];
  if (a.dataset.a !== 'open') li.scrollIntoView({ block: 'center' });
  if (a.dataset.a === 'cut') $('rvTi').focus();
  else li.querySelector('.nm1').focus({ preventScroll: true });
};
$('rvL').addEventListener('change', e => {
  const k = e.target.dataset.a;
  if (!k) return;
  const li = e.target.closest('[data-i]'),
    s = RV.songs[+li.dataset.i];
  if (k === 'on') {
    s.on = e.target.checked;
    li.classList.toggle('off', !s.on);
    const n = RV.songs.filter(s => s.on).length;
    $('rvGo').textContent = `Save ${n} ${n === 1 ? 'song' : 'songs'}`;
    $('rvGo').disabled = !n;
    return;
  }
  if (k !== 'inst')
    (RV.log = RV.log || []).push({
      did: 'rename',
      what: k,
      page: s.p + 1,
      song: +li.dataset.i + 1,
      was: s[k],
      now: tidy1(e.target.value),
    });
  s[k] = k === 'inst' ? e.target.value : tidy1(e.target.value);
  if (k !== 'inst')
    li.querySelector('.nm1 span').textContent = (s.no ? s.no + '. ' : '') + called(s, +li.dataset.i);
});
$('rvDlg').addEventListener('close', () => {
  if (rvIO) rvIO.disconnect();
  const R = RV;
  RV = null;
  $('rvL').replaceChildren();
  if (R) (R.pages.forEach(o => (o.c.width = 0)), (rvQ = rvQ.then(() => R.O.doc.destroy()).catch(() => {})));
});
$('rvSb').onclick = () => {
  $('rvSb').hidden = true;
  $('rvSrow').hidden = false;
  $('rvS').focus();
};
$('rvOne').onclick = () => {
  const f = RV.file1,
    F = RV.F;
  $('rvDlg').close();
  take(
    [
      f.made || F.scanned
        ? { name: f.name.replace(/\.[^.]+$/, ''), made: F, title: f.title, inst: f.inst }
        : f,
    ],
    false,
    true,
  );
};
$('rvGo').onclick = async () => {
  const R = RV,
    id = 'bk' + Date.now();
  $('rvGo').disabled = true;
  toast('Saving the booklet…', 60000);
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  const inst = $('rvI').value,
    kind = R.O.inst && INST[R.O.inst] ? R.O.inst : null;
  if (!R.O.many && INST[inst].kind !== 'perc') mem.set('inst', inst);
  const b = {
    id,
    title: tidy1($('rvN').value) || R.F.name || 'Booklet',
    when: Date.now(),
    inst,
    src: $('rvS').value,
    print: kind,
    cast: R.O.many ? $('rvC').value : null,
    last: null,
    paused: 0,
    scanned: R.F.scanned ? 1 : 0,
    songs: R.songs
      .map(
        (s, i) =>
          s.on && {
            id: `bs-${id}-${i}`,
            no: s.no || '',
            title: called(s, i),
            by: s.by || '',
            p: s.p,
            tags: [],
            state: 'todo',
            range: Reader.rangeOf(R.songs, i, R.O.pages - 1, R.O.skip),
            ...(s.inst ? { inst: s.inst } : {}),
          },
      )
      .filter(Boolean),
  };
  if (
    !(await BK.put('files', Object.assign({ id, rd: READER }, parts1(R.F)))) ||
    !(await BK.put('books', b))
  ) {
    await BK.del('files', id);
    $('rvGo').disabled = false;
    toast(FULL, 9000);
    return;
  }
  shelfMap.set(id, b);
  newMusic();
  if (R.O.cache) seeds.set(id, R.O.cache);
  if (R.log)
    Reports.add({
      kind: 'song',
      ref: 'song/' + id,
      sig: 'booklet: ' + [...new Set(R.log.map(l => l.did))].sort().join(', ') + ' by hand',
      title: b.title,
      detail: {
        pages: R.O.pages,
        found: R.O.songs.length,
        kept: b.songs.length,
        changes: R.log.slice(0, 60),
      },
    });
  $('toast').hidden = true;
  $('rvDlg').close();
  openBook(b);
};

/* ---- reading the songs, one at a time, resting while music plays ---- */
/* raise READER when the reader itself gets better: booklets read by an older one then offer to be read again */
const READER = 6,
  reading = {};
let job = null;
const readSong = (b, s) =>
  reading[s.id] ||
  (reading[s.id] = (async () => {
    let again = 0;
    try {
      const D = await bookDoc(b.id),
        had = Object.keys(D.F.pics || {}).length,
        f = Object.assign({ ref: b.id, name: b.title, range: s.range }, parts1(D.F)),
        A = await (async () => {
          try {
            return await readFile(f, '', D);
          } catch (e) {
            if (e.message === 'net' || e.message === 'Stopped.' || !f.pdf) throw e;
            /* once more, from a freshly opened file */ again = 1;
            return await readFile(f, '');
          }
        })();
      const r = {
        id: s.id,
        book: b.id,
        title: s.title,
        when: Date.now(),
        files: [f],
        tracks: A.tracks.map(t => Object.assign(t, { file: 0 })),
      };
      if (A.choir) {
        castChoir(r);
        if (b.cast) useSet(r, b.cast);
      }
      settle(r);
      const own = ((A.tracks[0] && A.tracks[0].song.title) || '').trim();
      if (
        /^Song \d+$/.test(s.title) &&
        f.scanned &&
        own &&
        !/^(Untitled|Song \d+)$/.test(own) &&
        own !== b.title &&
        !Reader.isPart(own)
      )
        r.title = s.title = own.slice(0, 120);
      for (const x of [...r.tracks, ...(r.voices || [])]) x.song.title = s.title;
      const was = await BK.get('songs', s.id).catch(() => null);
      if (r.tracks.length === 1 && !r.voices) {
        const t = r.tracks[0];
        if (!t.song.src && b.print && typeof t.song.srcTr !== 'number') t.song.src = b.print;
        t.set.inst = s.inst || b.inst;
        t.set.src = b.src || 'auto';
        t.name = '';
      }
      if (was && was.tracks && was.tracks.length === r.tracks.length && !r.voices && !was.voices)
        r.tracks.forEach((t, i) => {
          const o = was.tracks[i];
          t.set = Object.assign({}, o.set);
          if (o.name) t.name = o.name;
          if (o.vol !== undefined) t.vol = o.vol;
        });
      r.tracks.forEach(t => {
        t.set.ks = r.ks || 0;
        t.set.conc = V.conc;
        Music.finger(t.song, t.set);
      });
      if (shelfMap.get(b.id) !== b || !b.songs.includes(s)) return null;
      facts(s, r);
      if (f.scanned) b.scanned = 1;
      if (!(await BK.put('songs', light1(r)))) throw new Msg(FULL);
      if (D.F === bfile && Object.keys(D.F.pics || {}).length > had) await keepFile();
    } catch (e) {
      if (e.message === 'net') throw e;
      console.error(e);
      s.state = 'check';
      Reports.add(
        {
          kind: 'song',
          ref: 'song/' + s.id,
          sig: 'booklet: a song could not be read',
          title: s.title,
          detail: {
            page: s.p + 1,
            again,
            range: s.range,
            by: READER,
            why: String(e.stack || e.message).slice(0, 500),
          },
        },
        async () => {
          const q = await BK.get('files', b.id);
          return q && q.pdf ? [['The printed page', await jpeg(await wholePage(q, s.p), 0.6)]] : [];
        },
      );
      s.why =
        e instanceof Msg
          ? /No music could/.test(e.message)
            ? 'No notes could be read in the picture.'
            : /No music/.test(e.message)
              ? 'No notes were found here.'
              : e.message
          : 'The notes could not be read.';
    } finally {
      delete reading[s.id];
    }
    s.rd = READER;
    await saveBook(b);
    /* the drawing commands of these pages are not needed any more */ if (
      bdoc &&
      bdoc.id === b.id &&
      bdoc.F.pdf &&
      s.range
    )
      for (const { p } of s.range)
        bdoc.doc
          .getPage(p + 1)
          .then(g => g && g.cleanup())
          .catch(() => {});
    return s;
  })());
const older = b => b.songs.filter(s => s.state !== 'todo' && (s.rd || 1) < READER);
/* read the older songs again, all but those with notes put right by hand. The player's settings stay */
async function readAnew(b) {
  const mine = new Set(
    (await Reports.all()).filter(o => o.kind === 'fix').map(o => String(o.ref).split('/')[1]),
  );
  let kept = 0;
  for (const s of older(b)) {
    if (mine.has(s.id)) {
      s.rd = READER;
      kept++;
      continue;
    }
    s.state = 'todo';
    delete s.why;
    s.look = 0;
  }
  if (b.songs.some(s => s.id === rec.id && s.state === 'todo')) {
    forget();
    use(demoRec(), 'home');
  }
  await saveBook(b);
  drawSongs();
  if (kept) toast(`${kept === 1 ? 'One song keeps' : kept + ' songs keep'} the notes you put right.`, 6000);
  runBook(b);
}
const D2 = () => bdoc && !Object.keys(reading).length;
async function runBook(b) {
  if (job && job.b === b && !job.off) return;
  if (job) job.off = true;
  const j = (job = { b, off: false });
  awakeNow();
  tell(b);
  b.paused = 0;
  for (;;) {
    while ((playing || PR.F) && !j.off) await nap(500);
    const s = !j.off && b.songs.find(s => s.state === 'todo');
    if (!s) break;
    tell(b);
    try {
      await readSong(b, s);
    } catch (e) {
      j.off = true;
      b.paused = 1;
      toast('Connect to the internet once to load the PDF reader, then tap Continue.', 7000);
    }
    tell(b, s);
    await nap(document.hidden ? 0 : 20);
  }
  if (job === j) {
    job = null;
    awakeNow();
    if (bfile && bfile.id === b.id && bfile.was && !b.songs.some(s => s.state === 'todo')) await keepFile();
    /* everything is read: let the file go. It is opened again when it is needed */ if (D2()) {
      const d = bdoc;
      bdoc = null;
      d.cache.clear();
      d.doc.destroy();
    }
  }
  tell(b);
}
const pause = b => {
  if (job && job.b === b) job.off = true;
  awakeNow();
  b.paused = 1;
  saveBook(b);
  tell(b);
};

/* ---- the contents page ---- */
let shownBook = null,
  bkTags = new Set();
function openBook(b) {
  if (!b) return toast('This booklet is no longer here.');
  stop();
  shownBook = b;
  bkTags = new Set();
  $('bkQ').value = '';
  b.when = Date.now();
  saveBook(b);
  $('bkT').textContent = b.title;
  drawChips();
  drawSongs();
  if (!$('bkDlg').open) $('bkDlg').showModal();
  tell(b);
  $('bkDlg').scrollTop = 0;
  const n = $('bkL').querySelector('.now');
  if (n) n.scrollIntoView({ block: 'center' });
  if (!b.paused && b.songs.some(s => s.state === 'todo')) runBook(b);
}
const rowFor = (b, s) => {
  const now = (rec && rec.id === s.id) || (!rec.book && b.last === s.id),
    bits =
      s.state === 'ready'
        ? [
            s.key === null || s.key === undefined ? '' : signs(s.key),
            s.time,
            `${s.bars} ${s.bars === 1 ? 'bar' : 'bars'}`,
            s.parts > 1 ? s.parts + ' parts' : '',
          ]
            .filter(Boolean)
            .join(' · ')
        : '';
  return `<li data-s="${esc(s.id)}" class="${now ? 'now' : ''}${s.state === 'todo' ? ' wait' : ''}"><button class="op1" data-a="play"${now ? ' aria-current="true"' : ''}><i>${esc(s.no || '')}</i><span>${esc(s.title)}</span>${s.state === 'todo' ? `<small>${reading[s.id] ? 'Reading now…' : 'Not read yet'}</small>` : s.state === 'check' ? `<small class="bad">Needs checking. ${esc(s.why || '')}</small>` : `<small>${esc(bits)}</small>`}${s.look ? `<small class="bad">${s.look} ${s.look === 1 ? 'bar' : 'bars'} to check</small>` : ''}${s.tags.length ? `<small class="tg">${s.tags.map(esc).join(', ')}</small>` : ''}</button><button class="ix" data-a="edit" aria-label="Edit ${esc(s.title)}"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16.500 4.500a2 2 0 0 1 3 3L8 19z"/></svg></button></li>`;
};
const plainly = s =>
    String(s)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, ''),
  fits = s => {
    const q = plainly($('bkQ').value).split(/\s+/).filter(Boolean),
      t = plainly(
        [
          s.no,
          s.title,
          s.by,
          s.tags.join(' '),
          s.time || '',
          s.key === undefined || s.key === null ? '' : signs(s.key),
        ].join(' '),
      );
    return q.every(w => t.includes(w)) && [...bkTags].every(k => s.tags.includes(k) || s.time === k);
  };
function drawSongs() {
  const b = shownBook,
    L = b.songs.filter(fits);
  $('bkL').innerHTML = L.map(s => rowFor(b, s)).join('');
  $('bkE').hidden = !!L.length;
}
/* the user's own tags first, then the time signatures if the songs differ */
function drawChips() {
  const b = shownBook,
    T = [...new Set(b.songs.flatMap(s => s.tags))].sort(),
    M = [...new Set(b.songs.map(s => s.time).filter(Boolean))].sort();
  const L = [...T, ...(M.length > 1 ? M : [])];
  for (const k of bkTags) if (!L.includes(k)) bkTags.delete(k);
  const h = L.map(k => `<button data-k="${esc(k)}" aria-pressed="${bkTags.has(k)}">${esc(k)}</button>`).join(
    '',
  );
  if ($('bkF').innerHTML !== h) $('bkF').innerHTML = h;
}
$('bkF').onclick = e => {
  const k = e.target.dataset.k;
  if (!k) return;
  bkTags.has(k) ? bkTags.delete(k) : bkTags.add(k);
  e.target.setAttribute('aria-pressed', bkTags.has(k));
  drawSongs();
};
$('bkQ').oninput = drawSongs;
/* one song's news, without disturbing the rest of the list */
function tell(b, s) {
  if (rec && rec.book === b.id) bookBar();
  if (shownBook !== b || !$('bkDlg').open) return;
  const left = b.songs.filter(s => s.state === 'todo').length,
    n = b.songs.length,
    on = job && job.b === b && !job.off;
  const stale = !left && older(b).length;
  $('bkP').hidden = !left && !stale;
  $('bkBarP').hidden = !!stale;
  $('bkPt').textContent = stale
    ? 'The app reads better now than when these songs were read.'
    : on
      ? PR.F
        ? `${titleOf(PR.F)} is being read first.`
        : `Reading song ${n - left + 1} of ${n}. You can open the ones that are ready.`
      : `${n - left} of ${n} songs read.`;
  $('bkStop').textContent = stale ? 'Read again' : on ? 'Stop' : 'Continue';
  $('bkBarP').value = (n - left) / n;
  const put = s => {
    const li = [...$('bkL').children].find(l => l.dataset.s === s.id);
    if (li && !li.contains(document.activeElement)) li.outerHTML = rowFor(b, s);
    else if (li) {
      const a = document.activeElement.dataset.a;
      li.outerHTML = rowFor(b, s);
      const q = [...$('bkL').children].find(l => l.dataset.s === s.id);
      if (q) q.querySelector(`[data-a=${a}]`).focus({ preventScroll: true });
    }
  };
  if (s) {
    put(s);
    drawChips();
  }
  const w = b.songs.find(s => s.state === 'todo');
  if (w && on) put(w);
}
$('bkStop').onclick = () => {
  const b = shownBook;
  if (!b.songs.some(s => s.state === 'todo')) readAnew(b);
  else if (job && job.b === b && !job.off) pause(b);
  else runBook(b);
};
$('bkL').onclick = e => {
  const a = e.target.closest('[data-a]');
  if (!a) return;
  const b = shownBook,
    s = b.songs.find(s => s.id === a.closest('[data-s]').dataset.s);
  if (a.dataset.a === 'edit') return editSong(s);
  playSong(b, s);
};
let tapped = 0;
async function playSong(b, s) {
  const me = ++tapped,
    at = rec.id,
    list = $('bkDlg').open;
  if (s.state === 'check') {
    toast(`${s.title}: ${s.why || 'the notes could not be read.'}`, 7000);
    return false;
  }
  if (s.state === 'todo') {
    toast(`Reading ${s.title}…`, 60000);
    tell(b, s);
    try {
      await readSong(b, s);
    } catch (e) {
      toast('Connect to the internet once to load the PDF reader.', 7000);
      return false;
    }
    tell(b, s);
    /* someone who went on to another song meanwhile is left in peace */
    if (me !== tapped || at !== rec.id || list !== $('bkDlg').open || playing) {
      if (me === tapped && s.state === 'ready') toast(`${s.title} is ready.`);
      return false;
    }
    $('toast').hidden = true;
    if (s.state !== 'ready') return playSong(b, s);
  }
  if (rec.id !== s.id) {
    if (saveR) {
      const r = saveR;
      forget();
      r.title = r.tracks[0].song.title;
      if (r.book) await keepSong(r);
      else await DB.put(lighter(r));
    }
    let r = null;
    try {
      r = await songOf(s.id);
    } catch (e) {
      console.error(e);
    }
    if (!r) {
      s.state = 'todo';
      saveBook(b);
      tell(b, s);
      toast('This song has to be read again. Tap it once more.');
      return false;
    }
    b.last = s.id;
    saveBook(b);
    use(r, 'play');
  }
  if ($('bkDlg').open) $('bkDlg').close();
  return true;
}

/* ---- the strip above the player: the booklet, the place in it, and the songs on either side ---- */
const sides = (b, id) => {
  const i = b.songs.findIndex(s => s.id === id),
    ok = s => s.state !== 'check';
  return {
    i,
    prev: b.songs.slice(0, Math.max(0, i)).reverse().find(ok),
    next: b.songs.slice(i + 1).find(ok),
  };
};
async function bookBar() {
  const r = rec,
    b = r.book ? await getBook(r.book) : null;
  if (rec !== r) return;
  const was = $('bkBar').hidden;
  $('bkBar').hidden = !b;
  if (b) {
    const { i, prev, next } = sides(b, r.id);
    $('bkName').textContent = b.title;
    $('bkAt').textContent = `${i + 1} of ${b.songs.length}`;
    $('bkPrev').disabled = !prev;
    $('bkNext').disabled = !next;
    $('bkPrev').title = prev ? prev.title : '';
    $('bkNext').title = next ? next.title : '';
    if (!b.paused && !job && b.songs.some(s => s.state === 'todo')) runBook(b);
  }
  if (was !== !b) {
    lay = null;
    if (view === 'play') paint(true);
  }
}
for (const [id, k] of [
  ['bkPrev', 'prev'],
  ['bkNext', 'next'],
])
  $(id).onclick = async () => {
    const b = await getBook(rec.book),
      s = b && sides(b, rec.id)[k];
    if (s) {
      stop();
      await playSong(b, s);
    }
  };
$('bkGo').onclick = async () => openBook(await getBook(rec.book));

/* ---- one song: its name, tags, instrument and place ---- */
let sg = null;
function editSong(s) {
  const b = shownBook;
  sg = { s, tags: new Set(s.tags), list: [...new Set([...b.songs.flatMap(q => q.tags), ...TAGS])] };
  $('sgN').value = s.no || '';
  $('sgT').value = s.title;
  $('sgNew').value = '';
  $('sgIrow').hidden = s.parts > 1 || !!(b.cast && s.state !== 'ready');
  $('sgI').innerHTML = instList(`Same as the booklet (${INST[b.inst].short})`);
  $('sgI').value = s.inst || '';
  $('sgDel').textContent = 'Remove';
  delete $('sgDel').dataset.sure;
  $('sgAgain').hidden = s.state === 'todo';
  chips();
  moves();
  $('sgDlg').showModal();
}
const chips = () => {
    $('sgTags').innerHTML = sg.list
      .map(
        k => `<button type="button" data-k="${esc(k)}" aria-pressed="${sg.tags.has(k)}">${esc(k)}</button>`,
      )
      .join('');
  },
  moves = () => {
    const b = shownBook,
      i = b.songs.indexOf(sg.s);
    $('sgUp').disabled = i < 1;
    $('sgDn').disabled = i >= b.songs.length - 1;
  };
$('sgTags').onclick = e => {
  const k = e.target.dataset.k;
  if (!k) return;
  sg.tags.has(k) ? sg.tags.delete(k) : sg.tags.add(k);
  e.target.setAttribute('aria-pressed', sg.tags.has(k));
};
const addTag = () => {
  const v = tidy1($('sgNew').value).replace(/[<>"]/g, '');
  if (!v) return;
  const k = sg.list.find(t => plainly(t) === plainly(v)) || v;
  if (!sg.list.includes(k)) sg.list.unshift(k);
  sg.tags.add(k);
  $('sgNew').value = '';
  chips();
};
$('sgAdd').onclick = addTag;
$('sgNew').onkeydown = e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    addTag();
  }
};
for (const [id, d] of [
  ['sgUp', -1],
  ['sgDn', 1],
])
  $(id).onclick = () => {
    const L = shownBook.songs,
      i = L.indexOf(sg.s),
      k = i + d;
    if (k < 0 || k >= L.length) return;
    [L[i], L[k]] = [L[k], L[i]];
    saveBook(shownBook);
    drawSongs();
    bookBar();
    moves();
    toast(`Now number ${k + 1} of ${L.length} in the list.`, 1800);
  };
$('sgForm').onsubmit = async e => {
  e.preventDefault();
  addTag();
  const b = shownBook,
    s = sg.s,
    was = s.inst || b.inst,
    t = tidy1($('sgT').value) || s.title;
  s.no = tidy1($('sgN').value);
  s.tags = [...sg.tags];
  const inst = $('sgIrow').hidden ? null : $('sgI').value;
  if (inst !== null) {
    if (inst) s.inst = inst;
    else delete s.inst;
  }
  const named = t !== s.title;
  s.title = t;
  if (s.state === 'ready' && (named || (inst !== null && (s.inst || b.inst) !== was)))
    await alter(b, s, r => {
      for (const x of [...r.tracks, ...(r.voices || [])]) x.song.title = t;
      r.title = t;
      if (inst !== null) retune(r, s.inst || b.inst);
    });
  await saveBook(b);
  $('sgDlg').close();
  drawChips();
  drawSongs();
  bookBar();
};
/* change a saved song, whether or not it is the one on the screen */
async function alter(b, s, f) {
  if (rec.id === s.id) {
    f(rec);
    refresh(true);
    persist();
    facts(s, rec);
    return;
  }
  const r = await BK.get('songs', s.id);
  if (!r) return;
  f(r);
  r.tracks.forEach(t => Music.finger(t.song, t.set));
  facts(s, r);
  await BK.put('songs', light1(r));
}
const retune = (r, k) => {
  if (r.tracks.length === 1 && !r.voices) r.tracks[0].set.inst = k;
};
$('sgAgain').onclick = async () => {
  const b = shownBook,
    s = sg.s;
  if (!$('sgAgain').dataset.sure && s.state === 'ready') {
    $('sgAgain').dataset.sure = 1;
    $('sgAgain').textContent = 'Lose corrections?';
    return;
  }
  s.state = 'todo';
  delete s.why;
  s.look = 0;
  $('sgDlg').close();
  if (rec.id === s.id) {
    forget();
    use(demoRec(), 'home');
  }
  await saveBook(b);
  drawSongs();
  runBook(b);
};
$('sgDlg').addEventListener('close', () => {
  $('sgAgain').textContent = 'Read again';
  delete $('sgAgain').dataset.sure;
});
$('sgDel').onclick = async () => {
  if (!$('sgDel').dataset.sure) {
    $('sgDel').dataset.sure = 1;
    $('sgDel').textContent = 'Remove it?';
    return;
  }
  const b = shownBook,
    s = sg.s;
  b.songs = b.songs.filter(q => q !== s);
  if (rec.id === s.id) {
    forget();
    use(demoRec(), 'home');
  }
  await BK.del('songs', s.id);
  await saveBook(b);
  $('sgDlg').close();
  drawChips();
  drawSongs();
  tell(b);
};

/* ---- the whole booklet ---- */
$('bkMore').onclick = () => {
  const b = shownBook;
  $('boN').value = b.title;
  $('boI').innerHTML = instList();
  $('boI').value = b.inst;
  $('boIn').textContent = b.songs.every(s => s.parts > 1)
    ? 'Songs with several parts keep their own instruments.'
    : b.songs.some(s => s.inst)
      ? 'Songs given their own instrument keep it.'
      : '';
  $('boDel').textContent = 'Remove this booklet';
  delete $('boDel').dataset.sure;
  $('boDlg').showModal();
};
$('boN').onchange = () => {
  const b = shownBook;
  b.title = tidy1($('boN').value) || b.title;
  $('bkT').textContent = b.title;
  saveBook(b);
  bookBar();
};
$('boI').onchange = async () => {
  const b = shownBook;
  b.inst = $('boI').value;
  if (INST[b.inst].kind !== 'perc') mem.set('inst', b.inst);
  $('boI').disabled = true;
  let k = 0;
  const L = b.songs.filter(s => s.state === 'ready' && !s.inst && !(s.parts > 1));
  for (const s of L) {
    $('boIn').textContent = `Changing song ${++k} of ${L.length}…`;
    await alter(b, s, r => retune(r, b.inst));
    if (k % 4 === 0) await nap(0);
  }
  $('boI').disabled = false;
  $('boIn').textContent = `The fingerings are now for ${INST[b.inst].name}.`;
  await saveBook(b);
  drawSongs();
};
async function dropBook(b) {
  if (!b) return;
  if (job && job.b === b) job.off = true;
  shelfMap.delete(b.id);
  if (rec.book === b.id) {
    forget();
    use(demoRec(), 'home');
  }
  await BK.del('books', b.id);
  for (const s of b.songs) await BK.del('songs', s.id);
  await BK.del('files', b.id);
  if (bfile && bfile.id === b.id) bfile = null;
  if (bdoc && bdoc.id === b.id && D2()) {
    bdoc.doc.destroy();
    bdoc = null;
  }
}
$('boDel').onclick = async () => {
  if (!$('boDel').dataset.sure) {
    $('boDel').dataset.sure = 1;
    $('boDel').textContent = 'Remove it and all its songs?';
    return;
  }
  const b = shownBook;
  await dropBook(b);
  $('boDlg').close();
  $('bkDlg').close();
  toast(`${b.title} was removed.`);
};
/* to another phone, or back to this one */
const boxed = async b => {
  const songs = [];
  for (const s of b.songs)
    if (s.state === 'ready') {
      const r = await BK.get('songs', s.id);
      if (r) songs.push(r);
    }
  return {
    book: b,
    songs,
    file: await bookFile(b.id)
      .then(parts1)
      .catch(() => null),
  };
};
$('boSend').onclick = async () => {
  const b = shownBook;
  $('boSend').disabled = true;
  $('boIn').textContent = 'Getting the booklet ready…';
  try {
    await deliver(await pack([], [await boxed(b)]), plain(b.title) + ' - booklet.txt', true);
    $('boIn').textContent = '';
  } catch (e) {
    console.error(e);
    $('boIn').textContent = '';
    if (!/declin|cancel|denied/i.test(e.code + e.message)) toast('The booklet could not be sent.');
  }
  $('boSend').disabled = false;
};
function soundBook(k, sound) {
  const b = k && k.book,
    S = v => (typeof v === 'string' ? v.slice(0, 200) : '');
  if (
    !b ||
    !/^bk\w+$/.test(b.id) ||
    !Array.isArray(b.songs) ||
    !Array.isArray(k.songs) ||
    !(k.pdf instanceof ArrayBuffer || (k.file && (k.file.pdf instanceof ArrayBuffer || k.file.pics)))
  )
    throw 0;
  const ids = new Set();
  const songs = b.songs.map((s, i) => {
    if (!/^bs-[\w-]+$/.test(s.id) || ids.has(s.id) || !Array.isArray(s.range)) throw 0;
    ids.add(s.id);
    return {
      id: s.id,
      no: S(s.no),
      title: S(s.title) || `Song ${i + 1}`,
      by: S(s.by),
      p: +s.p || 0,
      tags: (Array.isArray(s.tags) ? s.tags : []).map(S).filter(Boolean).slice(0, 20),
      state: 'todo',
      range: s.range.map(r => {
        const o = { p: Math.max(0, r.p | 0) };
        for (const y of ['y0', 'y1']) if (typeof r[y] === 'number') o[y] = r[y];
        return o;
      }),
      ...(INST[s.inst] ? { inst: s.inst } : {}),
    };
  });
  const recs = k.songs.map(sound).filter(r => ids.has(r.id));
  for (const r of recs)
    facts(
      songs.find(s => s.id === r.id),
      r,
    );
  return {
    book: {
      id: b.id,
      title: S(b.title) || 'Booklet',
      when: Date.now(),
      inst: INST[b.inst] ? b.inst : 'trumpet',
      src: S(b.src) || 'auto',
      print: INST[b.print] ? b.print : null,
      cast: SETS[b.cast] ? b.cast : null,
      last: null,
      paused: 0,
      songs,
    },
    songs: recs,
    file: k.file ? parts1(k.file) : { pdf: k.pdf },
  };
}
/* put a received booklet on this device. A second copy of one that is already here gets names of its own */
async function shelve(k, again) {
  const b = k.book;
  if (again && (await BK.get('books', b.id))) {
    const id = 'bk' + Date.now(),
      m = {};
    b.songs.forEach((s, i) => {
      m[s.id] = `bs-${id}-${i}`;
      s.id = m[s.id];
    });
    k.songs.forEach(r => (r.id = m[r.id]));
    b.id = id;
    b.title = b.title.slice(0, 70) + ' (copy)';
  }
  if (!(await BK.put('files', Object.assign({ id: b.id }, k.file)))) return null;
  for (const r of k.songs) {
    r.book = b.id;
    r.files.forEach(f => {
      if (f.ref) f.ref = b.id;
    });
    if (!(await BK.put('songs', light1(r)))) return null;
  }
  if (!(await BK.put('books', b))) return null;
  shelfMap.set(b.id, b);
  return b;
}

/* ---- the booklet as one PDF: a contents page, then the songs, several to a page where they fit ---- */
$('boPdf').onclick = () => {
  const b = shownBook,
    R = b.songs.filter(s => s.state === 'ready');
  if (!R.length) return toast('Wait until a song has been read.');
  $('boDlg').close();
  pdfOpen({
    b,
    n: R.length,
    left: b.songs.length - R.length,
    multi: R.some(s => s.parts > 1),
    own:
      !b.cast &&
      !b.scanned &&
      R.every(s => s.parts === 1) &&
      R.some(s => /valve|slide/.test(INST[s.inst || b.inst].kind)),
  });
};
async function makeBook({ b }, look, big, step) {
  await need(PDFLIB);
  const P = window.PDFLib,
    col = P.rgb(0.72, 0.1, 0.08),
    K = await pen(P, col),
    { out, font, ink, W, H, mx, top, foot, w, write, wide, paint } = K,
    R = b.songs.filter(s => s.state === 'ready'),
    at = [];
  out.setTitle(b.title);
  const per = Math.floor((H - top - foot - 64) / 19.5),
    more = Math.floor((H - top - foot - 10) / 19.5),
    nC = 1 + Math.max(0, Math.ceil((R.length - per) / more)),
    front = [];
  const orig = look === 'orig';
  if (!orig) for (let i = 0; i < nC; i++) front.push(out.addPage([W, H]));
  if (orig) {
    const T = [];
    for (let i = 0; i < R.length; i++) {
      if (step(i + 1, R.length) === false) return null;
      const r = rec.id === R[i].id ? rec : await BK.get('songs', R[i].id);
      T.push(r.tracks[0]);
      await nap(0);
    }
    const f = { pdf: (await bookFile(b.id)).pdf },
      d = await P.PDFDocument.load(await printed(T, f, P, col)),
      pages = await out.copyPages(d, d.getPageIndices()),
      keep = [...new Set(T.flatMap(t => t.song.sys.map(y => y.page)))].sort((a, b) => a - b);
    for (let i = 0; i < nC; i++) front.push(out.addPage([W, H]));
    pages.forEach(p => out.addPage(p));
    T.forEach(t => at.push(nC + 1 + keep.indexOf(Math.min(...t.song.sys.map(y => y.page)))));
  } else {
    let pg = null,
      y = 0;
    const fresh = () => {
      pg = out.addPage([W, H]);
      y = H - top;
      write(pg, b.title, mx, H - 26, 9, font.r);
      write(pg, String(out.getPageCount()), W - mx, H - 26, 9, font.r, ink, 1);
    };
    for (let i = 0; i < R.length; i++) {
      if (step(i + 1, R.length) === false) return null;
      const e = R[i],
        r = rec.id === e.id ? rec : await BK.get('songs', e.id),
        t = r.tracks[r.cur] || r.tracks[0];
      Music.finger(t.song, t.set);
      const v = Engrave.gather(Music.view(t.song, t.set)),
        s = big ? 6.6 : 5.4,
        gap = s * 1.3,
        L = Engrave.breaks(v, w / s, 8).map((ix, k, A) =>
          Engrave.line(v, ix, w, s, { last: k === A.length - 1, num: 'line' }),
        );
      const name = (e.no ? e.no + '. ' : '') + e.title,
        own = r.tracks.length > 1 ? trackName(t) : e.inst && e.inst !== b.inst ? INST[e.inst].short : '',
        head = own || e.by ? 48 : 34,
        all = head + L.reduce((q, l) => q + l.h + gap, 0),
        room = H - top - foot;
      /* a song that fits on one page stays on one page */
      if (!pg || (all > y - foot && (all <= room || head + L[0].h + (L[1] ? L[1].h + gap : 0) > y - foot)))
        fresh();
      at.push(out.getPageCount());
      let z = 17;
      while (z > 10 && wide(name, font.t, z) > w) z--;
      write(pg, name, W / 2, y - 18, z, font.t, ink, 0.5);
      if (own) write(pg, own, mx, y - 34, 11, font.t);
      if (e.by) write(pg, e.by, W - mx, y - 34, 10, font.r, ink, 1);
      y -= head;
      for (const l of L) {
        if (l.h > y - foot) {
          fresh();
          y -= 12;
        }
        paint(pg, l, mx, y, s);
        y -= l.h + gap;
      }
      y -= 22;
      await nap(0);
    }
  }
  let k = 0;
  front.forEach((pg, p) => {
    let y = H - top - (p ? 8 : 58);
    if (!p) {
      let z = 24;
      while (z > 12 && wide(b.title, font.t, z) > w) z--;
      write(pg, b.title, W / 2, H - top - 18, z, font.t, ink, 0.5);
      write(pg, b.cast ? '' : INST[b.inst].name, W / 2, H - top - 38, 12, font.r, ink, 0.5);
    }
    for (let n = p ? more : per; n > 0 && k < R.length; n--, k++) {
      const e = R[k],
        pn = String(at[k]);
      write(pg, e.no || '', mx + 22, y, 11.5, font.r, ink, 1);
      let t = e.title;
      while (t.length > 4 && wide(t, font.r, 11.5) > w - 190) t = t.slice(0, -2);
      if (t !== e.title) t += '...';
      write(pg, t, mx + 32, y, 11.5, font.r);
      const by = e.by && wide(e.by, font.r, 9) < 130 ? e.by : '';
      if (by) write(pg, by, W - mx - 34, y, 9, font.r, ink, 1);
      write(pg, pn, W - mx, y, 11.5, font.r, ink, 1);
      const a = mx + 38 + wide(t, font.r, 11.5),
        z = W - mx - (by ? 40 + wide(by, font.r, 9) : wide(pn, font.r, 11.5) + 6);
      if (z > a)
        pg.drawLine({
          start: { x: a, y: y + 2 },
          end: { x: z, y: y + 2 },
          thickness: 0.6,
          color: ink,
          dashArray: [0.6, 3],
        });
      y -= 19.5;
    }
  });
  return out.save();
}
