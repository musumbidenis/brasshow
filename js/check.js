/* ---- check view ---- */
let groups = [],
  groups0 = null;
function drawCheck() {
  const nM = song.bars.reduce(
      (t, b) =>
        t +
        (b.jump ? 1 : 0) +
        (b.segno ? 1 : 0) +
        (b.coda ? 1 : 0) +
        (b.fine ? 1 : 0) +
        (b.tocoda ? 1 : 0) +
        b.notes.reduce(
          (u, n) => u + ['dyn', 'hp', 'art', 'ferm', 'ss', 'tmp', 'breath'].filter(k => n[k]).length,
          0,
        ),
      0,
    ),
    nN = song.bars.reduce((t, b) => t + b.notes.filter(n => !n.r).length, 0),
    fg = song.bars.reduce((t, b) => t + b.notes.filter(n => !n.r && n.fg === null).length, 0);
  /* a page at concert pitch: the notes here stand as printed, the fingerings are those of the player's part */
  const vv = perc() ? [] : Music.view(song, set).bars,
    vi = vv.findIndex(b => b.vD % 12 && b.notes.some(n => !n.r)),
    vb = vv[vi],
    vj = vb && vb.notes.findIndex(n => !n.r),
    pitch = vb
      ? ` This page is printed at another pitch than your part: the printed ${Music.nameOf(song.bars[vi].notes[vj])} is your ${Music.nameOf(vb.notes[vj])}. The fingerings are right for your part.`
      : '';
  $('sumT').textContent =
    `${nN} notes${nM ? ` and ${nM} markings` : ''} in ${song.bars.length} bars. ` +
    (bad.length
      ? `${bad.length === 1 ? 'One bar needs' : bad.length + ' bars need'} a look, marked in red. `
      : unsure().length
        ? ''
        : song.pages.length
          ? 'Every bar adds up. Tap any note to change it. '
          : 'Tap any note to change it. ') +
    (unsure().length
      ? `${many(unsure().length, 'note')} with a ring ${unsure().length === 1 ? 'was' : 'were'} hard to read. `
      : '') +
    (fg ? `${fg} ${fg === 1 ? 'note is' : 'notes are'} outside this instrument's range.` : '') +
    pitch;
  $('sumK').hidden = !(song.sys.length && onPaper(file()));
  $('nextBad').hidden = !toCheck().length;
  $('undo').hidden = !undo.length;
  const H = [];
  if (song.notes.includes('hidden'))
    H.push(
      'Some lines of this score have no names beside them, so bars where this part rests may be missing. Compare the bar count.',
    );
  if (!band() && song.parts > 1)
    H.push(`This file has ${song.parts} parts. <button data-h="again">Load the whole band</button>`);
  else if (file().pdf && song.v !== 4)
    H.push(
      'This score was opened with an older version of the note reader. <button data-h="again">Read it again</button> Any corrections you made to it will be lost.',
    );
  $('hint').innerHTML = H.join('<br>');
  $('hint').hidden = !H.length;
  groups = [];
  if (song.sys.length) {
    const m = {};
    song.bars.forEach((b, i) => {
      (
        m[b.sys] ||
        (groups.push((m[b.sys] = { sys: song.sys.find(s => s.id === b.sys), bars: [] })), m[b.sys])
      ).bars.push(i);
    });
  } else groups = [{ bars: song.bars.map((_, i) => i) }];
  const og = groups0,
    keep =
      og &&
      og.id === key() &&
      og.g.length === groups.length &&
      og.g.every((g, k) => g.bars.length === groups[k].bars.length);
  if (keep)
    groups.forEach((g, k) => {
      g.rows = og.g[k].rows;
      g.w = og.g[k].w;
    });
  groups0 = { id: key(), g: groups };
  if (!keep) $('systems').innerHTML = groups.map((g, k) => `<div class="sys" data-g="${k}"></div>`).join('');
  groups.forEach((g, k) => drawGroup(k));
  if (!keep) crops();
}
/* The printed line and the line that was read share one scale, and every bar and note stands in the same place in both. A row
   is one printed line; on a narrow screen it is cut between bars, never squeezed */
const paperOf = g =>
  g.sys && onPaper(file()) && g.bars.every(i => song.bars[i].x0 !== undefined) ? g.sys : null;
function rowsOf(g, W) {
  const y = paperOf(g),
    S = y.S,
    full =
      Math.max(
        ...groups
          .map(q => paperOf(q))
          .filter(Boolean)
          .map(q => (q.x1 - q.x0) / q.S),
      ) + 1.2,
    px = W / full >= 7 ? Math.min(10.5, W / full) : Math.max(7.4, Math.min(8.4, W / 46)),
    R = [];
  let c = null;
  const B = i => song.bars[i],
    end = i => B(i).x1 + S * 0.6;
  for (const i of g.bars) {
    const start = c ? c.x0 : R.length ? B(i).x0 - S * 0.6 : y.x0 - S * 0.6;
    if (c && ((end(i) - c.x0) / S) * px > W + 1) c = null;
    if (!c) R.push((c = { ix: [], x0: R.length ? B(i).x0 - S * 0.6 : y.x0 - S * 0.6 }));
    c.ix.push(i);
    c.x1 = end(i);
  }
  R.forEach((r, q) => {
    r.k = Math.min(px / S, W / (r.x1 - r.x0));
    r.w = (r.x1 - r.x0) * r.k;
    r.s = S * r.k;
    r.follow = { x0: r.x0, k: r.k, left: q ? r.x0 + S * 0.6 : y.x0, head: !q };
  });
  return R;
}
function drawGroup(k) {
  const g = groups[k],
    el = $('systems').children[k];
  if (!el) return;
  const y = paperOf(g),
    w = Math.min(1120, $('scroll').clientWidth - 32) - (y ? 18 : 0),
    s = Math.max(7.2, Math.min(9.5, w / 62)),
    a = g.bars[0],
    z = g.bars[g.bars.length - 1] + 1;
  const as = perc() ? Object.assign({}, song, { perc: 1 }) : song;
  if (!g.rows || g.w !== w) {
    g.F = y ? rowsOf(g, w) : null;
    g.rows = g.F ? g.F.map(r => r.ix) : Engrave.pack(song, w / s, a, z, w < 520 ? 2 : 4, true);
    el.innerHTML = g.rows
      .map((ix, q) =>
        g.F
          ? `<div class="pair" data-q="${q}" style="--w:${Math.round(g.F[q].w)}px"><canvas aria-hidden="true"></canvas><div class="eng"></div><div class="on"></div><div class="say"></div></div>`
          : `<div data-q="${q}"><div class="eng"></div><div class="say"></div></div>`,
      )
      .join('');
    if (g.w && g.w !== w) queue = queue.then(() => crop(k, key())).catch(() => {});
    g.w = w;
  }
  g.L = g.rows.map((ix, q) =>
    g.F
      ? Engrave.line(as, ix, g.F[q].w, g.F[q].s, { follow: g.F[q].follow })
      : Engrave.line(as, ix, w, s, { last: q === g.rows.length - 1, plain: 1 }),
  );
  [...el.children].forEach((D, q) => {
    const L = g.L[q],
      ix = g.rows[q],
      S = g.F ? g.F[q].s : s,
      on = D.querySelector('.on');
    let x = '',
      over = '',
      why = '';
    ix.forEach(i => {
      const b = L.boxes[i],
        B = song.bars[i],
        r = c => {
          if (on)
            over += `<i class="${c}" style="left:${b.x0.toFixed(1)}px;width:${(b.x1 - b.x0).toFixed(1)}px"></i>`;
          else
            x += `<rect class="${c}" x="${b.x0}" y="${b.y0}" width="${b.x1 - b.x0}" height="${b.y1 - b.y0}" rx="4"/>`;
        };
      if (B.bad) {
        r('bad');
        const bt = Music.beats(B);
        why += `<p class="why">Bar ${i + 1}: ${B.bad === 1 ? `${bt[0]} beats found, ${bt[1]} expected` : 'a note length is uncertain'}</p>`;
      }
      B.notes.forEach((n, j) => {
        const t = n.un && L.at[i + ':' + j];
        if (t)
          x += `<ellipse class="uns" cx="${t.cx}" cy="${t.y ?? L.top + 2 * S}" rx="${S * 1.25}" ry="${S * 1.1}"/>`;
      });
      if (sel && sel.i === i) r('bsel');
    });
    if (sel) {
      const t = L.at[sel.i + ':' + sel.j];
      if (t) {
        x += `<rect class="sel" x="${t.cx - S * 1.4}" y="${(t.y ?? L.top + 2 * S) - S * 1.3}" width="${S * 2.8}" height="${S * 2.6}" rx="5"/>`;
        if (on)
          over += `<i class="up" style="left:${(t.cx - S * 1.3).toFixed(1)}px;width:${(S * 2.6).toFixed(1)}px"></i>`;
      }
    }
    D.querySelector('.eng').innerHTML = Engrave.svg(L, x);
    if (on) on.innerHTML = over;
    D.querySelector('.say').innerHTML =
      (g.F
        ? `<small>${ix.length > 1 ? `Bars ${ix[0] + 1} to ${ix[ix.length - 1] + 1}` : `Bar ${ix[0] + 1}`}</small>`
        : '') + why;
  });
}
const onPaper = f => !!(f && (f.pdf || f.pics));
async function openDoc(f = file()) {
  if (docFor === f.pdf && doc) return doc;
  const lib = await pdfjs();
  doc = await lib.getDocument({
    data: new Uint8Array(f.pdf.slice(0)),
    disableFontFace: true,
    isEvalSupported: false,
    verbosity: 0,
  }).promise;
  docFor = f.pdf;
  return doc;
}
/* one piece of a printed page, from the PDF or from the straightened photograph. x, y, w and h are in the reader's own measure */
let shot = null;
async function photo(f, p) {
  if (shot && shot.b === f.pics[p]) return shot;
  const im = await createImageBitmap(new Blob([f.pics[p]], { type: 'image/jpeg' }));
  if (shot && shot.im.close) shot.im.close();
  return (shot = { b: f.pics[p], im });
}
async function printedPart(f, p, x, y, w, h, c, sc) {
  c.width = Math.max(1, w * sc);
  c.height = Math.max(1, h * sc);
  const cx = c.getContext('2d');
  cx.fillStyle = '#fff';
  cx.fillRect(0, 0, c.width, c.height);
  if (f.pics && f.pics[p]) {
    const { im } = await photo(f, p),
      m = f.maps[p];
    cx.drawImage(im, x / m.k + m.x, y / m.k, w / m.k, h / m.k, 0, 0, c.width, c.height);
    return c;
  }
  const d = await openDoc(f),
    pg = await d.getPage(p + 1);
  await pg.render({
    canvasContext: cx,
    viewport: pg.getViewport({ scale: sc, offsetX: -x * sc, offsetY: -y * sc }),
  }).promise;
  return c;
}
let io = null,
  queue = Promise.resolve();
function crops() {
  if (io) io.disconnect();
  if (!onPaper(file()) || !song.sys.length) return;
  const id = key();
  io = new IntersectionObserver(
    es =>
      es.forEach(e => {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        queue = queue.then(() => crop(+e.target.dataset.g, id)).catch(() => {});
      }),
    { root: $('scroll'), rootMargin: '400px' },
  );
  [...$('systems').children].forEach(c => io.observe(c));
}
async function crop(k, id) {
  if (key() !== id) return;
  const g = groups[k],
    y = g.sys;
  if (!g.F) return;
  const S = y.S,
    C = [...$('systems').children[k].querySelectorAll('canvas')];
  for (let q = 0; q < C.length; q++) {
    const r = g.F[q],
      B = r.ix.map(i => song.bars[i]),
      ys = B.flatMap(b => b.notes.flatMap(n => (n.y === undefined ? [] : [n.y, n.sy0 ?? n.y, n.sy1 ?? n.y]))),
      mk = (...L) => B.some(b => L.some(z => b[z]) || b.notes.some(n => L.some(z => n[z]))),
      t =
        Math.min(y.top - S, ...ys) -
        S *
          (mk('tmp', 'ferm', 'segno', 'coda', 'jump', 'fine', 'tocoda', 'volta', 'ss', 'se')
            ? 4.8
            : mk('art')
              ? 3
              : 1.8),
      h = Math.max(y.bot + S, ...ys) + S * (mk('dyn', 'hp', 'hpe') ? 5 : 2.6) - t;
    C[q].style.width = r.w + 'px';
    C[q].style.height = h * r.k + 'px';
    await printedPart(
      file(),
      y.page,
      r.x0,
      t,
      r.x1 - r.x0,
      h,
      C[q],
      Math.min(file().pics ? 6 : 5, r.k * Math.min(3, Math.max(1.5, devicePixelRatio || 1))),
    );
  }
}
$('systems').onclick = ev => {
  const q = ev.target.closest('[data-q]');
  if (!q) return;
  const k = +q.closest('[data-g]').dataset.g,
    h = hitAt(ev, q, groups[k].L[+q.dataset.q]);
  pick({ i: h.i, j: h.j });
};
const groupOf = i => groups.findIndex(g => g.bars.includes(i));
function pick(s, scroll) {
  const old = sel;
  sel = s;
  if (old) drawGroup(groupOf(old.i));
  if (s) drawGroup(groupOf(s.i));
  editor();
  if (s) reveal();
}
function reveal() {
  const r = $('systems').querySelector('.sel');
  if (r) r.closest('[data-q]').scrollIntoView({ block: 'nearest' });
}
/* notes on a photo or scan that the reader was not sure of, until the player has looked at them */
const unsure = () => song.bars.flatMap((b, i) => b.notes.flatMap((n, j) => (n.un ? [{ i, j }] : []))),
  toCheck = () => [...bad.map(i => ({ i, j: 0 })), ...unsure()].sort((p, q) => p.i - q.i || p.j - q.j);
let lastC = null;
$('nextBad').onclick = () => {
  const L = toCheck(),
    n = (lastC && L.find(q => q.i > lastC.i || (q.i === lastC.i && q.j > lastC.j))) || L[0];
  lastC = n;
  pick({ i: n.i, j: n.j }, true);
};
$('toPlay').onclick = () => show('play');
$('hint').onclick = async e => {
  if (e.target.dataset.h !== 'again') return;
  if (PR.F) return toast(`${titleOf(PR.F)} is still being read. Try again when it is done.`);
  const o = rec,
    f = file(),
    was = song;
  toast('Reading it again…', 60000);
  try {
    const A = await readFile(f, '');
    if (halted.has(f)) throw new Msg('Stopped.');
    const r = {
      id: o.id,
      book: o.book,
      title: o.title,
      when: Date.now(),
      files: o.files,
      tracks: A.tracks.map(t => Object.assign(t, { file: 0 })),
    };
    if (A.choir) castChoir(r);
    r.tracks.forEach(t => {
      t.song.title = was.title;
      if (!t.song.tempo) t.song.tempo = was.tempo;
    });
    $('toast').hidden = true;
    groups0 = null;
    settle(r);
    if (r.tracks.length === o.tracks.length)
      o.tracks.forEach((t, i) => {
        if (t.own) {
          r.tracks[i].name = t.name;
          r.tracks[i].own = 1;
        }
      });
    if (PR.F === f) PR.done();
    $('toast').hidden = true;
    if (rec.id !== o.id) return store(r);
    use(r, view);
    notice(A.skipped);
  } catch (x) {
    if (PR.F === f) PR.done();
    halted.delete(f);
    $('toast').hidden = true;
    if (x.message === 'Stopped.') return;
    console.error(x);
    toast('The score could not be read again. Check your connection.');
  }
};
const DRUMS = {
    bd: [1, 0],
    ft: [3, 0],
    mt: [4, 0],
    ht: [7, 0],
    sn: [5, 0],
    rim: [5, 1],
    hh: [9, 1],
    ho: [10, 1],
    hp: [-1, 1],
    cr: [11, 1],
    rd: [8, 1],
    tb: [9, 0],
    tr: [11, 0],
    cb: [6, 1],
    cl: [6, 0],
  },
  perc = () => INST[set.inst].kind === 'perc';
/* the drums a part can hold; a drum the part already uses keeps its own place on the staff */
const drumsOf = () => {
  const own = {};
  song.bars.forEach(b =>
    b.notes.forEach(n => {
      if (!n.r && n.h)
        n.h.forEach((h, i) => {
          const k = n.k && n.k[i];
          if (k && !own[k]) own[k] = [h[0], h[1]];
        });
    }),
  );
  const base =
    { snare: ['sn', 'rim'], bassdrum: ['bd', 'cr'], cymbals: ['cr', 'rd'] }[set.inst] || Object.keys(DRUMS);
  return { own, list: [...new Set([...base, ...Object.keys(own)])].filter(k => Music.PNAME[k]) };
};
const headOf = (k, own) => {
  const p = own[k] || (set.inst === 'snare' || set.inst === 'bassdrum' ? [4, DRUMS[k][1]] : DRUMS[k]);
  return [p[0], p[1], k];
};
const setDrums = (n, H) => {
  n.h = H.sort((a, b) => a[0] - b[0]);
  n.s = 'B';
  n.o = 4;
};
const LEN = [
  [1, 'Semibreve'],
  [2, 'Minim'],
  [4, 'Crotchet'],
  [8, 'Quaver'],
  [16, 'Semiquaver'],
  [32, 'Demisemiquaver'],
  [64, 'Hemidemisemiquaver'],
];
const KEYS = [-7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7],
  TIMES = ['2/4', '3/4', '4/4', '5/4', '2/2', '3/8', '6/8', '9/8', '12/8'];
/* the signs a note or a bar can have, here and where music is written */
const DYNS = [['', 'No dynamic'], ...'ppp pp p mp mf f ff fff fp sfz'.split(' ').map(d => [d, d])],
  HAIRS = [
    ['', 'No hairpin'],
    ['<', 'Louder from here'],
    ['>', 'Softer from here'],
    ['e', 'Ends here'],
  ],
  STYLES = [
    ['stac', 'Staccato'],
    ['acc', 'Accent'],
    ['ten', 'Tenuto'],
    ['marc', 'Marcato'],
    ['port', 'Portato'],
  ],
  SPEEDS = [
    ['', 'No tempo change'],
    ['rit', 'rit.'],
    ['accel', 'accel.'],
    ['atempo', 'a tempo'],
  ],
  JUMPS = [
    ['', 'No jump sign'],
    ['segno', 'Segno'],
    ['tocoda', 'To Coda'],
    ['coda', 'Coda starts'],
    ['fine', 'Fine'],
    ['DC', 'D.C.'],
    ['DCfine', 'D.C. al Fine'],
    ['DCcoda', 'D.C. al Coda'],
    ['DS', 'D.S.'],
    ['DSfine', 'D.S. al Fine'],
    ['DScoda', 'D.S. al Coda'],
  ],
  ENDINGS = b => {
    const v = b.volta ? Music.passes(b).join() : '',
      L = [
        ['', 'No ending'],
        ...['1', '2', '3', '4', '5', '6', '1,2', '2,3', '3,4', '1,3', '2,4', '1,2,3', '1,2,3,4'].map(v => [
          v,
          'Ending ' + Music.endName({ vs: v.split(',').map(Number) }),
        ]),
      ];
    return L.some(q => q[0] === v) ? L : L.concat([[v, 'Ending ' + Music.endName(b)]]);
  },
  jumpOf = b => (b.jump ? b.jump + (b.al || '') : ['segno', 'tocoda', 'coda', 'fine'].find(k => b[k]) || ''),
  setEnding = (b, v) => {
    const L = v ? v.split(',').map(Number) : [];
    delete b.vs;
    if (L.length) {
      b.volta = L[0];
      if (L.length > 1) b.vs = L;
    } else delete b.volta;
  },
  setJump = (b, v) => {
    for (const k of ['segno', 'tocoda', 'coda', 'fine', 'jump', 'al']) delete b[k];
    if (/^D/.test(v)) {
      b.jump = v.slice(0, 2);
      if (v.length > 2) b.al = v.slice(2);
    } else if (v) b[v] = 1;
  };
function editor() {
  const E = $('ed');
  if (!sel) {
    E.hidden = true;
    return;
  }
  const b = song.bars[sel.i],
    n = b.notes[sel.j];
  if (!n) {
    sel = null;
    E.hidden = true;
    return;
  }
  E.hidden = false;
  const B = (a, t, on, lab) =>
    `<button data-a="${a}"${on === undefined ? '' : ` aria-pressed="${!!on}"`}${lab ? ` aria-label="${lab}"` : ''}>${t}</button>`;
  const S = (id, lab, L, v) =>
    `<select id="${id}" aria-label="${lab}">${L.map(o => `<option value="${o[0]}"${String(o[0]) === String(v) ? ' selected' : ''}>${o[1]}</option>`).join('')}</select>`;
  const nav = jumpOf(b);
  const T = b.time.join('/');
  const kd = Music.numbers(set.inst);
  const slid = {};
  E.querySelectorAll('div').forEach(d => {
    const s = d.querySelector('span');
    if (s) slid[s.textContent] = d.scrollLeft;
  });
  E.innerHTML = `<div><strong>Bar ${sel.i + 1}: ${n.r ? 'rest' : perc() ? struck(n) : Music.nameOf(n) + n.o}</strong>${B('prev', '◀', undefined, 'Previous note')}${B('next', '▶', undefined, 'Next note')}${n.un ? B('sure', 'It is right') : ''}${B('close', 'Done')}</div>
  ${
    n.r
      ? ''
      : perc()
        ? `<div><span>Drums</span>${drumsOf()
            .list.map(k => B('k-' + k, Music.PNAME[k], n.k.includes(k)))
            .join('')}</div>`
        : `<div><span>Pitch</span>${B('up', 'Up')}${B('down', 'Down')}${B('a-1', '♭', n.a === -1, 'Flat')}${B('a0', '♮', n.a === 0, 'Natural')}${B('a1', '♯', n.a === 1, 'Sharp')}${B('tie', 'Tie to next', n.tie)}</div>`
  }
  <div><span>Length</span>${LEN.map(l => B('l' + l[0], l[1], !n.full && n.b === l[0])).join('')}${B('dot', 'Dot', n.dots)}${B('trip', 'Triplet', n.t)}</div>
  <div><span>Note</span>${B('rest', n.r ? 'Make a note' : 'Make a rest')}${B('add', 'Add after')}${B('del', 'Delete')}</div>
  ${
    n.r || !/valve|slide/.test(kd)
      ? ''
      : `<div><span>${kd === 'slide' ? 'Position' : 'Valves'}</span>${Music.choices(n, set.inst)
          .map(f => B('f' + f, f === '0' ? 'Open' : Music.label(f), n.fg === f))
          .join('')}${n.f && n.f[kd] ? B('fx', 'Automatic') : ''}</div>`
  }
  <div><span>Marks</span>${S('eDyn', 'Dynamic', DYNS, n.dyn || '')}${S(
    'eHp',
    'Louder or softer',
    HAIRS,
    n.hp || (n.hpe ? 'e' : ''),
  )}${
    n.r ? '' : S('eArt', 'Style', [['', 'No accent'], ...STYLES], n.art || '')
  }${B('ferm', 'Fermata', n.ferm)}${n.r ? '' : B('ss', 'Slur from', n.ss) + B('se', 'Slur to', n.se)}${S('eTmp', 'Tempo change', [...SPEEDS, ...(typeof n.tmp === 'number' ? [[n.tmp, '♩ = ' + n.tmp]] : [])], n.tmp || '')}</div>
  <div><span>Bar on</span><select id="eKey" aria-label="Key from this bar">${KEYS.map(k => `<option value="${k}"${k === b.key ? ' selected' : ''}>${k === 0 ? 'No sharps or flats' : Math.abs(k) + (k > 0 ? ' sharp' : ' flat') + (Math.abs(k) > 1 ? 's' : '')}</option>`).join('')}</select><select id="eTime" aria-label="Time from this bar">${(TIMES.includes(T) ? TIMES : [T, ...TIMES]).map(t => `<option${t === T ? ' selected' : ''}>${t}</option>`).join('')}</select>${B('rs', 'Repeat from here', b.rs)}${B('re', 'Repeat back', b.re)}${S(
    'eEnd',
    'Ending',
    ENDINGS(b),
    b.volta ? Music.passes(b).join() : '',
  )}${S('eNav', 'Jump signs', JUMPS, nav)}</div>`;
  /* each row stays where it was slid to, and the choice in force is always in sight */
  E.querySelectorAll('div').forEach(d => {
    const s = d.querySelector('span'),
      p = d.querySelector('[aria-pressed=true]');
    if (!s) return;
    d.scrollLeft = slid[s.textContent] || 0;
    if (p) {
      const l = p.offsetLeft - d.offsetLeft,
        w = d.clientWidth;
      if (l < d.scrollLeft + 72 || l + p.offsetWidth > d.scrollLeft + w - 40) d.scrollLeft = l - 80;
    }
  });
  const put = (id, f) => {
    const x = $(id);
    if (x)
      x.onchange = () => {
        snap();
        f(x.value);
        changed();
      };
  };
  const kv = (k, v) => {
    if (v) n[k] = v;
    else delete n[k];
  };
  put('eDyn', v => kv('dyn', v));
  put('eArt', v => kv('art', v));
  put('eTmp', v => kv('tmp', /^\d+$/.test(v) ? +v : v));
  put('eHp', v => {
    delete n.hp;
    delete n.hpt;
    delete n.hpe;
    if (v === 'e') n.hpe = 1;
    else if (v) n.hp = v;
  });
  put('eEnd', v => setEnding(b, v));
  put('eNav', v => setJump(b, v));
  const span = (f, same) => {
    snap();
    const old = JSON.stringify(same(b));
    for (let i = sel.i; i < song.bars.length && JSON.stringify(same(song.bars[i])) === old; i++)
      f(song.bars[i]);
    changed();
  };
  $('eKey').onchange = e => {
    const v = +e.target.value;
    span(
      x => (x.key = v),
      x => x.key,
    );
  };
  $('eTime').onchange = e => {
    const v = e.target.value.split('/').map(Number);
    span(
      x => (x.time = v.slice()),
      x => x.time,
    );
  };
}
const snap = () => {
  firstRead();
  undo.push(JSON.stringify(song.bars));
  if (undo.length > 60) undo.shift();
};
function changed() {
  corrected();
  if (tr().vid)
    for (const t of rec.tracks)
      if (t !== tr() && t.vid === tr().vid) {
        t.song.bars = copy(song.bars);
        Music.finger(t.song, t.set);
      }
  refresh();
  editor();
  reveal();
  persist();
}
$('undo').onclick = () => {
  if (!undo.length) return;
  song.bars = JSON.parse(undo.pop());
  sel = null;
  $('ed').hidden = true;
  changed();
};
$('ed').onclick = e => {
  const a = e.target.closest('[data-a]');
  if (a) act(a.dataset.a);
};
function act(a) {
  const b = song.bars[sel.i],
    n = b.notes[sel.j];
  const step = d => {
    let { i, j } = sel;
    j += d;
    while (j < 0 || j >= song.bars[i].notes.length) {
      i += d;
      if (i < 0 || i >= song.bars.length) return;
      j = d > 0 ? 0 : song.bars[i].notes.length - 1;
    }
    const g = groupOf(sel.i) !== groupOf(i);
    pick({ i, j }, g);
  };
  if (a === 'close') return pick(null);
  if (a === 'prev') return step(-1);
  if (a === 'next') return step(1);
  if (a === 'sure') {
    delete n.un;
    persist();
    refresh();
    const L = toCheck();
    return L.length ? $('nextBad').click() : pick(null);
  }
  if (perc() && /^(up|down|tie|a-?\d)$/.test(a)) return;
  snap();
  delete n.warn;
  delete n.un;
  if ((a === 'up' || a === 'down') && !n.r) {
    const d = n.o * 7 + Music.LET.indexOf(n.s) + (a === 'up' ? 1 : -1);
    n.s = Music.LET[d % 7];
    n.o = Math.floor(d / 7);
    delete n.acc;
  } else if (/^a-?\d/.test(a)) {
    const v = +a.slice(1);
    delete n.acc;
    Music.derive(song);
    if (n.a !== v) n.acc = v;
  } else if (a === 'tie') {
    n.tie = n.tie ? 0 : 1;
    const q = b.notes[sel.j + 1] || (song.bars[sel.i + 1] || { notes: [] }).notes[0];
    if (n.tie && !(q && !q.r && q.s === n.s && q.o === n.o)) {
      n.tie = 0;
      undo.pop();
      toast('A tie needs the same note straight after it.');
      return;
    }
  } else if (/^l\d/.test(a)) {
    n.b = +a.slice(1);
    delete n.full;
  } else if (a === 'dot') {
    n.dots = n.dots ? 0 : 1;
    delete n.full;
  } else if (a === 'trip') {
    n.t = n.t ? 0 : 1;
    delete n.full;
  } else if (a.startsWith('k-')) {
    const k = a.slice(2),
      { own } = drumsOf(),
      H = n.h.map((h, i) => [h[0], h[1], n.k[i]]),
      G = H.filter(h => h[2] !== k);
    if (G.length === H.length) G.push(headOf(k, own));
    if (!G.length) {
      undo.pop();
      toast('To silence it, tap Make a rest.');
      return;
    }
    setDrums(n, G);
  } else if (a === 'rest' && n.r && perc()) {
    const { own, list } = drumsOf();
    delete n.r;
    delete n.full;
    setDrums(n, [headOf(list[0] === 'bd' && list.includes('sn') ? 'sn' : list[0], own)]);
  } else if (a === 'rest') {
    if (n.r) {
      delete n.r;
      delete n.full;
      let q = null;
      song.bars.slice(0, sel.i + 1).forEach((x, i) =>
        x.notes.forEach((y, j) => {
          if (!y.r && (i < sel.i || j < sel.j)) q = y;
        }),
      );
      n.s = q ? q.s : b.clef === 'G' ? 'B' : 'D';
      n.o = q ? q.o : b.clef === 'G' ? 4 : 3;
    } else {
      n.r = 1;
      for (const k of ['s', 'o', 'h', 'k', 'acc', 'tie', 'f', 'fg', 'art', 'ss', 'se', 'breath']) delete n[k];
    }
  } else if (a === 'add') {
    const c = { b: n.full ? 4 : n.b, dots: 0, t: n.t };
    if (n.r) c.r = 1;
    else {
      c.s = n.s;
      c.o = n.o;
      if (n.h) c.h = n.h.map((h, i) => [h[0], h[1], n.k[i]]);
    }
    if (n.x !== undefined) {
      const q = b.notes[sel.j + 1];
      c.x = q && q.x !== undefined ? (n.x + q.x) / 2 : n.x + (b.S || 5) * 2.5;
      c.y = n.y;
    }
    b.notes.splice(sel.j + 1, 0, c);
    sel = { i: sel.i, j: sel.j + 1 };
  } else if (a === 'del') {
    b.notes.splice(sel.j, 1);
    if (!b.notes.length) b.notes.push({ r: 1, full: 1, b: 1, dots: 0 });
    sel = { i: sel.i, j: Math.max(0, sel.j - 1) };
  } else if (a === 'fx') {
    if (n.f) delete n.f[Music.numbers(set.inst)];
  } else if (/^f\d/.test(a)) {
    n.f = Object.assign({}, n.f, { [Music.numbers(set.inst)]: a.slice(1) });
  } else if (a === 'ferm' || a === 'ss' || a === 'se') {
    if (n[a]) delete n[a];
    else n[a] = 1;
  } else if (a === 'rs') b.rs = b.rs ? 0 : 1;
  else if (a === 're') b.re = b.re ? 0 : 1;
  changed();
}
