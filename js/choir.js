/* ---- a choir score: which instrument sings which voice ---- */
const CAST = {
  cornet: ['trumpet', 'B♭ cornet', 'Cornet'],
  sop: ['soprano', 'E♭ soprano cornet', 'Soprano cornet'],
  trpt: ['trumpet', 'B♭ trumpet', 'Trumpet'],
  flug: ['trumpet', 'B♭ flugelhorn', 'Flugelhorn'],
  horn: ['horn', 'E♭ tenor horn', 'Tenor horn'],
  bari: ['euph', 'B♭ baritone', 'Baritone'],
  valve: ['valve', 'B♭ valve trombone', 'Trombone'],
  slide: ['trombone', 'B♭ slide trombone', 'Trombone'],
  euph: ['euph', 'B♭ euphonium', 'Euphonium'],
  eb: ['ebass', 'E♭ bass', 'E♭ bass'],
  bb: ['tuba', 'B♭ bass', 'B♭ bass'],
  fh: ['fhorn', 'French horn in F', 'French horn'],
  fl: ['flute', 'Flute', 'Flute'],
  cl: ['clar', 'B♭ clarinet', 'Clarinet'],
  bcl: ['bclar', 'Bass clarinet', 'Bass clarinet'],
  ss: ['ssax', 'Soprano saxophone', 'Soprano sax'],
  as: ['asax', 'Alto saxophone', 'Alto sax'],
  ts: ['tsax', 'Tenor saxophone', 'Tenor sax'],
  bs: ['bsax', 'Baritone saxophone', 'Baritone sax'],
};
const tbn = () => (mem.get('tbn') === 'trombone' ? 'slide' : 'valve'),
  SETS = {
    small: () => ({ S: ['cornet'], A: ['horn'], T: [tbn()], B: ['euph'] }),
    full: () => ({ S: ['cornet'], A: ['flug', 'horn'], T: ['bari', tbn()], B: ['euph', 'eb', 'bb'] }),
    wind: () => ({ S: ['fl', 'cl', 'cornet'], A: ['as', 'horn'], T: ['ts', tbn()], B: ['bs', 'euph', 'bb'] }),
    sax: () => ({ S: ['ss'], A: ['as'], T: ['ts'], B: ['bs'] }),
    last: () => {
      try {
        return JSON.parse(mem.get('cast')) || null;
      } catch (e) {
        return null;
      }
    },
  };
const copy = o => JSON.parse(JSON.stringify(o)),
  lean = o => {
    const c = copy(o);
    c.sys.forEach(y => delete y.obs);
    return c;
  };
function castChoir(r) {
  r.ks = 0;
  r.keep = mem.get('keep') === '1' ? 1 : 0;
  r.voices = r.tracks.map((t, i) => ({
    id: i + 1,
    k: t.song.choir || null,
    name: t.name,
    file: t.file,
    song: t.song,
    set: t.song.choir ? null : t.set || defaults(t.song),
    cast: [],
    oct: 'auto',
  }));
  r.tracks = [];
  r.cur = 0;
  useSet(r, 'small');
}
/* the players read the choir's own notes: find the key in which most parts come out just as printed. The other parts
   follow in the same key, so the band still agrees */
const spelt = s =>
  s.bars
    .flatMap(b => b.notes.filter(n => !n.r).map(n => n.s + (n.a || 0)))
    .slice(0, 24)
    .join();
const asPrinted = (r, ks) =>
  r.tracks.filter(
    t =>
      t.vid &&
      t.cast &&
      spelt(Music.view(t.song, Object.assign({}, t.set, { ks, conc: 0 }))) === spelt(t.song),
  );
function printedKey(r) {
  let best = 0,
    top = -1;
  for (const ks of [0, -2, 3, -1, 1, 2, -3, 4, -4, 5, -5, 6]) {
    const m = asPrinted(r, ks),
      v = m.length + (m.includes(r.tracks[0]) ? 0.5 : 0);
    if (v > top) {
      top = v;
      best = ks;
    }
  }
  return best;
}
function useSet(r, name) {
  const S = SETS[name]();
  if (!S) return;
  r.pre = name;
  for (const v of r.voices) if (v.k) v.cast = v.k === 'P' ? [] : (S[v.k] || []).slice();
  if (!r.voices.some(v => v.cast.length)) for (const v of r.voices) if (v.k) v.cast = ['cornet'];
  build(r);
}
/* make the players' parts from the cast; parts that stay keep their corrections and mixer settings */
function build(r) {
  const old = r.tracks,
    seen = old[r.cur],
    T = [];
  for (const v of r.voices) {
    if (!v.k) {
      const o = old.find(t => t.vid === v.id);
      T.push(o || { vid: v.id, song: v.song, set: v.set, file: v.file, vol: 0, name: v.name });
      continue;
    }
    v.cast.forEach((c, n) => {
      const [inst, , nm] = CAST[c];
      const o = old.find(t => t.vid === v.id && t.cast === c),
        any = old.find(t => t.vid === v.id);
      const t = o || { vid: v.id, cast: c, song: lean(any ? any.song : v.song), file: v.file, vol: 0 };
      if (!t.own) t.name = `${nm} (${v.name.toLowerCase()})`;
      t.set = Object.assign(
        { src: 'auto', read: INST[inst].kind === 'slide' ? 'auto' : 'G', pct: 100 },
        t.set,
        { inst, oct: v.oct, ks: r.ks },
      );
      T.push(t);
    });
  }
  if (!T.length) return false;
  r.tracks = T;
  if (r.keep) {
    T.forEach(t => {
      t.set.ks = 0;
      Music.finger(t.song, t.set);
    });
    r.ks = printedKey(r);
  }
  T.forEach(t => {
    t.set.ks = r.ks;
  });
  r.cur = Math.max(0, T.indexOf(seen));
  return true;
}
const outOf = t => t.song.bars.reduce((a, b) => a + b.notes.filter(n => !n.r && n.fg === null).length, 0),
  keyOf = t => {
    const v = Music.view(t.song, t.set);
    return (v.bars.find(b => b.notes.some(n => !n.r)) || v.bars[0]).key;
  };
const signs = k =>
  k ? `${Math.abs(k)} ${k > 0 ? 'sharp' : 'flat'}${Math.abs(k) > 1 ? 's' : ''}` : 'no sharps or flats';
const homeKey = r => {
  const v = r.voices.find(v => v.k) || r.voices[0],
    b = v.song.bars.find(b => b.notes.some(n => !n.r)) || v.song.bars[0];
  return typeof v.song.srcTr === 'number' ? b.key + Music.FIFTHS[((v.song.srcTr % 12) + 12) % 12] : b.key;
};
const shiftKey = (k, ks) => {
  let q = k + Music.FIFTHS[((ks % 12) + 12) % 12];
  while (q > 6) q -= 12;
  while (q < -6) q += 12;
  return q;
};
const steps = n => {
  const a = Math.abs(n);
  return a === 1
    ? 'half a tone'
    : a === 2
      ? 'one tone'
      : a % 2
        ? `${a > 3 ? Math.floor(a / 2) + ' and a half tones' : 'a tone and a half'}`
        : `${a / 2} tones`;
};
/* a key that is kinder to the fingers, if there is one close by */
function easier(r) {
  const c = ks => {
    let t = Math.abs(ks) * 0.4;
    for (const q of r.tracks)
      if (q.vid) {
        const I = INST[q.set.inst];
        const k = shiftKey(homeKey(r), ks + (I.tc % 12 ? -I.tc : 0));
        t += Math.max(0, Math.abs(k) - 1) * (k > 0 ? 1.15 : 1);
        for (const b of q.song.bars)
          for (const n of b.notes)
            if (!n.r) {
              const m = n.snd - (q.set.ks || 0) + ks;
              if (m < I.lo || m > I.hi) t += 0.6;
            }
      }
    return t;
  };
  let best = 0,
    cb = c(0);
  const now = cb;
  for (const ks of [-1, 1, -2, 2, -3, 3, -4]) {
    const v = c(ks);
    if (v < cb - 1e-6) {
      cb = v;
      best = ks;
    }
  }
  return best && cb < now - Math.max(1.5, now * 0.3) ? best : 0;
}
function assign(first) {
  const r = rec;
  $('asT').textContent =
    `${r.title || rec.tracks[0].song.title || 'This piece'} is written for voices. Choose the key, then give each voice to an instrument.`;
  drawAssign();
  if (!$('asDlg').open) $('asDlg').showModal();
  $('asDlg').scrollTop = 0;
}
function drawAssign() {
  const r = rec,
    opts = c =>
      Object.entries(CAST)
        .map(([k, v]) => `<option value="${k}"${k === c ? ' selected' : ''}>${v[1]}</option>`)
        .join('');
  document.querySelectorAll('#asDlg [data-set]').forEach(b => {
    b.setAttribute('aria-pressed', b.dataset.set === r.pre);
    if (b.dataset.set === 'last') b.hidden = !SETS.last();
  });
  const mine = r.keep ? asPrinted(r, r.ks) : [];
  $('asL').innerHTML = r.voices
    .filter(v => v.k)
    .map(v => {
      const rows = (v.cast.length ? v.cast : [''])
        .map((c, n) => {
          const t = c && r.tracks.find(t => t.vid === v.id && t.cast === c),
            o = t ? outOf(t) : 0;
          return `<select data-n="${n}" aria-label="${n ? 'Another instrument for ' : 'Instrument for '}${esc(v.name)}">${opts(c)}<option value=""${c ? '' : ' selected'}>${n ? 'Remove' : 'Leave out'}</option></select>${t ? `<small${o ? ' class="warn"' : ''}>Reads ${signs(keyOf(t))}${r.keep && mine.includes(t) ? ', as printed' : ''}. ${o ? `${o} ${o === 1 ? 'note is' : 'notes are'} out of range.` : 'Every note fits.'}</small>` : ''}`;
        })
        .join('');
      return `<li data-id="${v.id}"><strong>${esc(v.name)}</strong><div>${rows}${v.cast.length ? `<span><button data-a="look">Compare</button>${v.cast.length < 4 ? '<button data-a="more">Add another</button>' : ''}</span>` : ''}</div></li>`;
    })
    .join('');
  const hk = homeKey(r),
    e = easier(r);
  $('asK').textContent = `Sounds in ${Music.KEYNAME(shiftKey(hk, r.ks))}`;
  document
    .querySelectorAll('#asMode input')
    .forEach(x => (x.checked = x.value === (r.keep ? 'keep' : r.ks ? '' : 'match')));
  const own = r.keep ? asPrinted(r, r.ks) : [],
    all = r.tracks.filter(t => t.cast),
    far = r.ks ? `${steps(r.ks)} ${r.ks < 0 ? 'lower' : 'higher'} than the choir` : '';
  $('asM').textContent = !r.keep
    ? r.ks
      ? `Your own choice of key: ${far}.`
      : 'Sounds in the same key as the singers. Each part is transposed for its instrument, so its key signature may change.'
    : `${own.length === all.length ? (all.length > 1 ? 'Every part reads' : 'The player reads') : `${own.length} of ${all.length} parts read`} the choir's own notes and key signature. ${far ? `The music sounds ${far}.` : "The music sounds in the choir's key."}${own.length < all.length ? ' The other parts are moved so that the band stays in harmony.' : ''}`;
  $('asN').textContent = r.ks
    ? `The choir's key is ${Music.KEYNAME(hk)}. This is ${steps(r.ks)} ${r.ks < 0 ? 'lower' : 'higher'}.`
    : 'The same key as the choir.';
  $('asE').hidden = r.keep || !e || e === r.ks;
  $('asE').textContent = e ? `Use ${Music.KEYNAME(shiftKey(hk, e))}, easier to finger` : '';
  $('asE').dataset.k = e;
  $('asPlay').textContent = playing ? 'Stop' : 'Listen';
}
function recast() {
  const was = playing;
  stop();
  if (!build(rec)) return toast('At least one voice needs an instrument.');
  const at = tick;
  use(rec, 'play');
  tick = Math.min(at, TL.total - 1);
  paint(true);
  drawAssign();
  if (was) start().then(drawAssign);
}
$('asL').onchange = e => {
  const v = rec.voices.find(v => v.id === +e.target.closest('[data-id]').dataset.id),
    n = +e.target.dataset.n,
    c = e.target.value,
    keep = v.cast.slice();
  if (!c) v.cast.splice(n, 1);
  else if (v.cast.includes(c) && v.cast[n] !== c) {
    toast('That instrument already has this voice.');
    drawAssign();
    return;
  } else v.cast[n] = c;
  if (!rec.voices.some(v => !v.k || v.cast.length)) {
    v.cast = keep;
    toast('At least one voice needs an instrument.');
    drawAssign();
    return;
  }
  rec.pre = '';
  recast();
};
$('asL').onclick = e => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  const v = rec.voices.find(v => v.id === +b.closest('[data-id]').dataset.id);
  if (b.dataset.a === 'look') return compare(v);
  const pref =
    {
      S: ['flug', 'sop', 'trpt'],
      A: ['cornet', 'flug', 'horn'],
      T: ['bari', 'euph', 'valve'],
      B: ['eb', 'bb', 'bari'],
    }[v.k] || [];
  const c = pref.concat(Object.keys(CAST)).find(c => !v.cast.includes(c));
  v.cast.push(c);
  rec.pre = '';
  recast();
};
document.querySelectorAll('#asDlg [data-set]').forEach(
  b =>
    (b.onclick = () => {
      useSet(rec, b.dataset.set);
      recast();
    }),
);
$('asDown').onclick = () => {
  if (rec.ks > -7) {
    rec.keep = 0;
    rec.ks--;
    recast();
  }
};
$('asUp').onclick = () => {
  if (rec.ks < 7) {
    rec.keep = 0;
    rec.ks++;
    recast();
  }
};
$('asE').onclick = () => {
  rec.keep = 0;
  rec.ks = +$('asE').dataset.k;
  recast();
};
$('asMode').onchange = e => {
  rec.keep = e.target.value === 'keep' ? 1 : 0;
  mem.set('keep', rec.keep);
  if (!rec.keep) rec.ks = 0;
  recast();
};
$('asPlay').onclick = () => {
  if (playing) stop();
  else start().then(drawAssign);
  drawAssign();
};
$('asDlg').addEventListener('close', () => {
  const m = {};
  for (const v of rec.voices || []) if (v.k && !m[v.k]) m[v.k] = v.cast;
  if (rec.voices) mem.set('cast', JSON.stringify(m));
  stop();
  paint(true);
});
/* the choir's line beside what the player will read */
let cmp = null;
function compare(v) {
  cmp = v;
  const t = rec.tracks.find(t => t.vid === v.id),
    I = INST[t.set.inst],
    w = Math.min(460, innerWidth - 84),
    s = 8;
  const a = Math.max(
      0,
      t.song.bars.findIndex(b => b.notes.some(n => !n.r)),
    ),
    ix = Engrave.pack(t.song, w / s, a, Math.min(t.song.bars.length, a + 3), 3)[0];
  $('cmT').textContent = `${v.name} on ${CAST[t.cast][1]}`;
  $('cmA').innerHTML = Engrave.svg(Engrave.line(t.song, ix, w, s, { nofing: true }));
  $('cmB').innerHTML = Engrave.svg(Engrave.line(Music.view(t.song, t.set), ix, w, s, {}));
  const N = t.song.bars.flatMap(b => b.notes.filter(n => !n.r).map(n => n.snd)),
    lo = Math.min(...N),
    hi = Math.max(...N),
    f = m => Math.max(0, Math.min(100, ((m - I.lo) / (I.hi - I.lo)) * 100));
  $('cmR').style.left = f(lo) + '%';
  $('cmR').style.width = Math.max(4, f(hi) - f(lo)) + '%';
  const o = outOf(t);
  $('cmN').textContent = o
    ? `${o} ${o === 1 ? 'note is' : 'notes are'} outside this instrument's range. Try another octave.`
    : f(hi) > 80
      ? 'High for this instrument, and tiring.'
      : f(lo) < 8
        ? 'Very low for this instrument.'
        : 'Comfortable for this instrument.';
  const oc = t.song.oct || 0;
  document
    .querySelectorAll('#cmDlg [data-o]')
    .forEach(b => b.setAttribute('aria-pressed', +b.dataset.o === oc));
  if (!$('cmDlg').open) $('cmDlg').showModal();
}
document.querySelectorAll('#cmDlg [data-o]').forEach(
  b =>
    (b.onclick = () => {
      cmp.oct = +b.dataset.o;
      recast();
      compare(cmp);
    }),
);
