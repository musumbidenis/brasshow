/* ---- a shorter score: the preview, keeping it, and the way back. What may repeat is worked out in shorten.js ---- */
const SH = { f: null, on: [], see: 's', id: null };
const isShort = () => !!rec && everySong().some(s => s.long);
const shBars = (a, z) => {
    const n = i => song.bars[i].no ?? i + 1;
    return `Bars ${n(a)}–${n(z)}`;
  },
  shTimes = n => ['', '', 'twice', 'three times', 'four times'][n] || n + ' times';
/* what each suggestion is, in words */
function shSay(s) {
  if (s.kind === 'same') {
    const r = s.runs[0];
    return [
      s.runs.length === 1
        ? `${shBars(r.a, r.z)}: one bar, ${shTimes(r.z - r.a + 1)}`
        : `${s.runs.length} places where one bar comes again and again`,
      'Same-bar signs',
    ];
  }
  const z = s.a + 2 * s.n - 1;
  return s.kind === 'rep'
    ? [`${shBars(s.a, z)}: ${s.n} bars, played twice`, 'Repeat signs']
    : [`${shBars(s.a, z)}: twice, new last ${s.e > 1 ? s.e + ' bars' : 'bar'}`, '1st and 2nd endings'];
}
const shPick = () => SH.f.L.filter((_, i) => SH.on[i]);
/* the player's own part, long or short, with every suggestion in its colour */
function shDraw(short) {
  const r = Shorten.apply(everySong(), short ? shPick() : []),
    k = everySong().indexOf(song),
    v = Music.view(perc() ? Object.assign({}, r.songs[k], { perc: 1 }) : r.songs[k], set),
    w = Math.max(260, $('shM').clientWidth - 32),
    s = Math.max(6.2, Math.min(8.4, w / 46)),
    L = Engrave.pack(v, w / s, 0, v.bars.length, w < 520 ? 3 : 5),
    own = {};
  SH.f.L.forEach((q, i) => {
    if (short && !SH.on[i]) return;
    const paint = (a, z) => {
      for (let b = a; b <= z; b++)
        if (r.map[b] !== undefined && (own[r.map[b]] ?? -1) < 0) own[r.map[b]] = i % 3;
    };
    if (q.kind === 'same') q.runs.forEach(u => paint(u.a, u.z));
    else paint(q.a, q.a + 2 * q.n - 1);
  });
  return {
    n: L.length,
    draw: () =>
      L.map((ix, q) => {
        const D = Engrave.line(
          v,
          ix,
          w,
          s,
          Object.assign({}, LOOK(), { last: q === L.length - 1, color: 0, num: 'line' }),
        );
        let t = '';
        ix.forEach(i => {
          const b = D.boxes[i];
          if (own[i] !== undefined)
            t += `<rect class="t${own[i]}" x="${b.x0}" y="${D.top - s * 0.7}" width="${b.x1 - b.x0}" height="${D.fb - D.top + s * 1.1}"/>`;
        });
        return Engrave.svg(D, t);
      }).join(''),
  };
}
function shPaint() {
  const A = shDraw(false),
    B = shDraw(true),
    any = SH.on.some(Boolean),
    P = rec.tracks.length;
  $('shO').setAttribute('aria-pressed', SH.see === 'o');
  $('shS').setAttribute('aria-pressed', SH.see === 's');
  $('shN').firstChild.textContent = !any
    ? 'Nothing is shortened'
    : B.n < A.n
      ? `${A.n} lines become ${B.n}`
      : `${A.n} ${A.n === 1 ? 'line' : 'lines'}, as before`;
  $('shN').lastChild.textContent =
    `All ${SH.f.notes.toLocaleString('en')} notes play in the same order${P > 1 ? `, in all ${P} parts` : ''}`;
  $('shM').innerHTML = (SH.see === 's' ? B : A).draw();
  $('shOk').disabled = !any;
}
$('shBtn').onclick = () => {
  $('menuDlg').close();
  stop();
  if (isShort()) return shLong();
  const all = everySong(),
    f = (SH.f = Shorten.find(
      all,
      rec.tracks.map(t => t.song),
    ));
  const near =
    f.near &&
    `${shBars(f.near.a + f.near.n, f.near.a + 2 * f.near.n - 1)} have the same notes as the ${f.near.n} bars before, but the marks differ, so they stay written out.`;
  if (!f.L.length)
    return toast(
      f.why
        ? 'The parts do not all have the same number of bars, so they cannot be shortened together.'
        : near || 'Nothing to shorten here. No section comes twice in a row.',
      7000,
    );
  SH.on = f.L.map(() => true);
  SH.see = 's';
  $('shL').innerHTML = f.L.map((s, i) => {
    const [a, b] = shSay(s);
    return `<label><input type="checkbox" data-i="${i}" checked><i style="background:${['#fbbcbc', '#ffd878', '#a9d1f0'][i % 3]}"></i><span><b>${esc(a)}</b><small>${b}</small></span></label>`;
  }).join('');
  $('shW').hidden = !near;
  $('shW').textContent = near || '';
  $('shDlg').showModal();
  $('shM').scrollTop = 0;
  shPaint();
};
$('shL').onchange = e => {
  SH.on[+e.target.dataset.i] = e.target.checked;
  SH.see = 's';
  shPaint();
};
$('shO').onclick = $('shS').onclick = e => {
  SH.see = e.currentTarget.id === 'shO' ? 'o' : 's';
  shPaint();
};
/* everything that counts bars starts again */
function shDone() {
  rec.tracks.forEach(t => t.song !== song && Music.finger(t.song, t.set));
  tick = 0;
  loop.on = false;
  loop.a = 0;
  $('loop').setAttribute('aria-pressed', false);
  $('loopRow').hidden = true;
  undo = [];
  W.id = null;
  rec.when = Date.now();
  refresh(true);
  loop.b = Math.min(3, clockBars().length - 1);
  $('loopB').value = loop.b;
  persist();
}
/* a way back from the last step, for as long as the message stands */
function shUndo(text) {
  const all = everySong(),
    was = all.map(s => ({ bars: s.bars, long: s.long })),
    id = rec.id;
  return () =>
    toast(
      text,
      9000,
      () => {
        $('toast').hidden = true;
        if (rec.id !== id) return;
        stop();
        all.forEach((s, i) => {
          s.bars = was[i].bars;
          if (was[i].long) s.long = was[i].long;
          else delete s.long;
        });
        shDone();
      },
      'Undo',
    );
}
$('shOk').onclick = () => {
  const all = everySong(),
    say = shUndo('Shorter score kept. The original is safe.'),
    r = Shorten.apply(all, shPick());
  all.forEach((s, i) => {
    s.long = { bars: s.bars, map: r.map, n: r.first.length };
    s.bars = Shorten.copy(r.songs[i].bars);
  });
  /* written-out repeats would hide what was just made */
  if (V.repeats) {
    V.repeats = 0;
    keepV();
  }
  $('shDlg').close();
  shDone();
  say();
};
function shLong() {
  const all = everySong(),
    say = shUndo('This is the original again.'),
    map = all.find(s => s.long).long.map;
  all.forEach(s => {
    const b = Shorten.full(s, map);
    if (b) s.bars = b;
    delete s.long;
  });
  shDone();
  say();
}
