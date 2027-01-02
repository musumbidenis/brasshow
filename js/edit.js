/* ---- the tools for editing: one list, from which the rows, the panel, the search and the shortcuts are all made ---- */
const toolPic = (() => {
  const B = (d, w = 1.8) =>
      wPic(
        `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`,
      ),
    head = '<g transform="translate(0 0)">' + wGlyph('headBlack', 9, 25, 7.4) + '</g>',
    over = t => wPic(head + t),
    text = (t, i) =>
      wPic(
        `<text x="13" y="23" font-size="17" font-weight="700" ${i ? 'font-style="italic" font-family="Georgia,serif" ' : ''}text-anchor="middle">${t}</text>`,
      );
  return { B, over, text };
})();
const TABS = [
  ['basic', 'Basics'] /* the left panel, as a tab where there is no room for it */,
  ['bar', 'Bars'],
  ['note', 'Notes'],
  ['rep', 'Repeats'],
  ['loud', 'Dynamics'],
  ['sign', 'Performance'],
];
/* the left panel: lengths, sharps and flats, and the rest */
const BASIC = [
  ['b1', 'b2', 'b4', 'b8', 'b16', 'b32'],
  ['a1', 'a-1', 'a0', 'enh'],
  ['tie', 'slur', 'dot', 'trip', 'rest', 'del'],
];
const inner = s => s.replace(/^<svg[^>]*>|<\/svg>$/g, '');
const TOOLS = (() => {
  const { B, over, text } = toolPic,
    /* id, group, name, other words people use for it, picture, key */
    T = (id, tab, name, words = '', pic = '', key = '') => ({ id, tab, name, words, pic, key }),
    US = { 1: 'whole', 2: 'half', 4: 'quarter', 8: 'eighth', 16: 'sixteenth', 32: 'thirty-second' },
    len = b => T('b' + b, '', LEN.find(l => l[0] === b)[1], US[b] + ' note length', notePic(b));
  const K = { b16: '3', b8: '4', b4: '5', b2: '6', b1: '7' },
    dot = (y, r = 2) => `<circle cx="13" cy="${y}" r="${r}"/>`,
    ART = {
      stac: over(dot(12, 2.4)),
      acc: over('<path d="M6 8l14 4-14 4" fill="none" stroke="currentColor" stroke-width="2"/>'),
      ten: over('<path d="M6 13h14" stroke="currentColor" stroke-width="2.4"/>'),
      marc: over('<path d="M7 16l6-11 6 11" fill="none" stroke="currentColor" stroke-width="2"/>'),
      port: over('<path d="M6 14h14" stroke="currentColor" stroke-width="2.4"/>' + dot(8)),
    };
  return [
    len(1),
    len(2),
    len(4),
    len(8),
    len(16),
    T('dot', '', 'Dot', 'dotted', wPic('<circle cx="13" cy="20" r="3"/>'), '.'),
    T(
      'trip',
      '',
      'Triplet',
      'three',
      wPic(
        '<text x="13" y="16" font-size="14" font-weight="700" font-style="italic" text-anchor="middle">3</text><path d="M3 26v-5h20v5" fill="none" stroke="currentColor" stroke-width="1.6"/>',
      ),
    ),
    T('rest', '', 'Rest', 'silence', wPic(wGlyph('restQ', 9, 17, 7)), 'R'),
    T('a-1', '', 'Flat', 'lower', wPic(wGlyph('flat', 9, 21, 8)), '−'),
    T('a0', '', 'Natural', '', wPic(wGlyph('natural', 9.5, 17, 8)), 'N'),
    T('a1', '', 'Sharp', 'higher', wPic(wGlyph('sharp', 8.5, 17, 8)), '+'),
    T(
      'tie',
      '',
      'Tie',
      'join hold',
      wPic(
        wGlyph('headBlack', 2, 14, 5.6) +
          wGlyph('headBlack', 18, 14, 5.6) +
          '<path d="M5 19c4 6 12 6 16 0" fill="none" stroke="currentColor" stroke-width="1.7"/>',
      ),
      'T',
    ),
    T(
      'del',
      '',
      'Delete',
      'remove erase clear',
      B('M9 9h14v16H9l-7-8zM13 13.500l6 7M19 13.500l-6 7'),
      'Delete',
    ),
    T('prev', '', 'Back one place', 'previous left', B('M16 9l-8 8 8 8', 2.4), '←'),
    T('next', '', 'On one place', 'next right', B('M10 9l8 8-8 8', 2.4), '→'),
    T(
      'slur',
      '',
      'Slur',
      'smooth legato phrase',
      wPic(
        wGlyph('headBlack', 1, 26, 5.6) +
          wGlyph('headBlack', 18, 19, 5.6) +
          '<path d="M3 20C6 7 17 4 23 12" fill="none" stroke="currentColor" stroke-width="1.7"/>',
      ),
      'S',
    ),
    ...STYLES.map(([k, n]) =>
      T(
        'art-' + k,
        'sign',
        n,
        'style articulation ' + (k === 'stac' ? 'short' : ''),
        ART[k],
        k === 'stac' ? 'Shift S' : k === 'acc' ? 'Shift A' : '',
      ),
    ),
    T('trill', 'sign', 'Trill', 'ornament', text('tr', 1)),
    T(
      'trem-1',
      'sign',
      'Tremolo, 1 stroke',
      'roll repeat',
      over('<path d="M8 12l10-4" stroke="currentColor" stroke-width="2.6"/>'),
    ),
    T(
      'trem-2',
      'sign',
      'Tremolo, 2 strokes',
      'roll repeat',
      over('<path d="M8 10l10-4M8 16l10-4" stroke="currentColor" stroke-width="2.6"/>'),
    ),
    T(
      'trem-3',
      'sign',
      'Roll',
      'tremolo 3 strokes drum',
      over('<path d="M8 8l10-4M8 13l10-4M8 18l10-4" stroke="currentColor" stroke-width="2.4"/>'),
    ),
    T(
      'ferm',
      'sign',
      'Fermata',
      'pause hold',
      wPic(
        '<path d="M3 23a10 10 0 0 1 20 0" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="13" cy="21" r="2.2"/>',
      ),
    ),
    T('breath', 'sign', 'Breath', 'comma', text('’', 1)),
    ...DYNS.filter(d => d[0]).map(([k]) =>
      T(
        'dyn-' + k,
        'loud',
        'Loudness ' + k,
        'dynamic ' +
          {
            p: 'soft piano',
            f: 'loud forte',
            pp: 'very soft',
            ff: 'very loud',
            mp: 'medium soft',
            mf: 'medium loud',
          }[k],
        text(k, 1),
      ),
    ),
    T('loud', 'loud', 'Get louder', 'crescendo hairpin swell', B('M23 9L3 17l20 8'), '<'),
    T('soft', 'loud', 'Get softer', 'diminuendo decrescendo hairpin', B('M3 9l20 8-20 8'), '>'),
    ...SPEEDS.filter(x => x[0]).map(([k, n]) => T('tmp-' + k, 'loud*', n, 'speed tempo slower faster')),
    ...[50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 160].map(x =>
      T('tmp-' + x, 'loud*', 'Speed ♩ = ' + x, 'tempo bpm'),
    ),
    T('add', 'bar', 'Add a bar before', 'insert', B('M13 7v20M22 7v20M13 10h9M13 24h9M5 13v8M1 17h8')),
    T('addz', 'bar', 'Add a bar after', 'insert append', B('M4 7v20M13 7v20M4 10h9M4 24h9M21 13v8M17 17h8')),
    T('cut', 'bar', 'Remove bars', 'delete', B('M6 7v20M20 7v20M10 14l6 6M16 14l-6 6')),
    T('wipe', 'bar', 'Clear the bar', 'empty erase', B('M5 8h16M5 13h16M5 18h16M5 23h16M7 27L20 5', 1.6)),
    T('m-clef', 'bar', 'Clef', 'treble bass', wPic(wGlyph('gClef', 7, 21, 4.5))),
    T(
      'm-time',
      'bar',
      'Time signature',
      'meter',
      wPic(
        '<text x="13" y="16" font-size="15" font-weight="800" font-family="Georgia,serif" text-anchor="middle">4</text><text x="13" y="29" font-size="15" font-weight="800" font-family="Georgia,serif" text-anchor="middle">4</text>',
      ),
    ),
    T(
      'm-key',
      'bar',
      'Key signature',
      'sharps flats',
      wPic(wGlyph('sharp', 2, 14, 6.4) + wGlyph('sharp', 10, 20, 6.4) + wGlyph('sharp', 18, 12, 6.4)),
    ),
    T(
      'm-tempo',
      'bar',
      'Speed',
      'tempo bpm',
      wPic(
        wGlyph('headBlack', 1, 25, 5.2) +
          '<path d="M6.600 24V9" stroke="currentColor" stroke-width="1.200"/><text x="18" y="24" font-size="10" font-weight="700" text-anchor="middle">=90</text>',
        30,
      ),
    ),
    T(
      'm-pick',
      'bar',
      'Pick-up bar',
      'upbeat anacrusis',
      wPic(
        '<text x="17" y="15" font-size="10.500" font-weight="700" text-anchor="middle">pick-</text><text x="17" y="26" font-size="10.500" font-weight="700" text-anchor="middle">up</text>',
        34,
      ),
    ),
    T('copy', 'note', 'Copy', '', B('M9 12h12v14H9zM5 21V8h12'), 'Ctrl C'),
    T('paste', 'note', 'Paste', '', B('M5 10h16v17H5zM10 7h6v5h-6zM13 16v7M10 20l3 3 3-3'), 'Ctrl V'),
    T(
      'rs',
      'rep',
      'Repeat starts',
      'bar sign',
      wPic(
        '<path d="M5 6h3v22H5zM10.500 6h1.500v22h-1.500z"/><circle cx="17" cy="14" r="2"/><circle cx="17" cy="21" r="2"/>',
      ),
    ),
    T(
      're',
      'rep',
      'Repeat ends',
      'bar sign back',
      wPic(
        '<path d="M18 6h3v22h-3zM14 6h1.500v22H14z"/><circle cx="9" cy="14" r="2"/><circle cx="9" cy="21" r="2"/>',
      ),
    ),
    ...ENDINGS({})
      .filter(e => e[0])
      .map(([k, n]) => T('end-' + k, 'bar*', n, 'repeat volta time')),
    ...JUMPS.filter(j => j[0]).map(([k, n]) => T('jump-' + k, 'bar*', n, 'jump sign go back')),
    ...KEYS.map(k => T('key-' + k, 'key*', 'Key: ' + keyText(k), 'signature sharps flats')),
    ...TIMES.map(t => T('time-' + t, 'key*', 'Time ' + t, 'signature meter')),
    T('clef-G', 'key*', 'Treble clef', 'G clef'),
    T('clef-F', 'key*', 'Bass clef', 'F clef'),
    T('up', 'note', 'Up a step', 'higher', B('M13 26V8M6 15l7-7 7 7', 2.2), '↑'),
    T('down', 'note', 'Down a step', 'lower', B('M13 8v18M6 19l7 7 7-7', 2.2), '↓'),
    T('oup', 'note', 'Octave up', 'higher 8', B('M13 28V14M7 19l6-6 6 6M7 7h12', 2.2), 'Shift ↑'),
    T('odown', 'note', 'Octave down', 'lower 8', B('M13 6v14M7 15l6 6 6-6M7 27h12', 2.2), 'Shift ↓'),
    T(
      'enh',
      '',
      'Same note, other name',
      'enharmonic sharp flat',
      wPic(wGlyph('flat', 3, 21, 7.4) + wGlyph('sharp', 14, 17, 7.4)),
      'J',
    ),
    T(
      'bars',
      'note',
      'Select this bar',
      'choose',
      B('M3 10V7h4M19 7h4v3M23 24v3h-4M7 27H3v-3M11 7h4M11 27h4M3 15v4M23 15v4', 2),
      'Shift B',
    ),
    T(
      'm-end',
      'rep',
      'Ending',
      '1st 2nd volta',
      wPic(
        '<path d="M3 24V9h20" fill="none" stroke="currentColor" stroke-width="2"/><text x="11" y="23" font-size="12" font-weight="700" text-anchor="middle">1.</text>',
      ),
    ),
    T(
      'm-jump',
      'rep',
      'D.C., D.S., Coda, Fine',
      'jump segno',
      wPic(
        '<text x="15" y="22" font-size="12.500" font-weight="800" font-style="italic" font-family="Georgia,serif" text-anchor="middle">D.S.</text>',
        30,
      ),
    ),
    T(
      'longer',
      '*',
      'Longer',
      'length double',
      wPic(
        '<g transform="translate(-3 3) scale(.9)">' +
          inner(notePic(8)) +
          '</g><path d="M21 20h8M26 17l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.700"/><g transform="translate(28 3) scale(.9)">' +
          inner(notePic(4)) +
          '</g>',
        50,
      ),
      ']',
    ),
    T(
      'shorter',
      '*',
      'Shorter',
      'length half',
      wPic(
        '<g transform="translate(-5 3) scale(.9)">' +
          inner(notePic(4)) +
          '</g><path d="M19 20h8M24 17l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.700"/><g transform="translate(28 3) scale(.9)">' +
          inner(notePic(8)) +
          '</g>',
        50,
      ),
      '[',
    ),
    len(32),
  ].map(t => Object.assign(t, { key: t.key || K[t.id] || '' }));
})();
const toolOf = id => TOOLS.find(t => t.id === id);
/* the note the signs go to: the first of the chosen ones, the one just written, or the place itself */
const spot = () => {
  if (W.bars) {
    const S = spanOf(),
      j = Math.min(S.ja, song.bars[S.a].notes.length - 1);
    return { i: S.a, j, n: song.bars[S.a].notes[j] };
  }
  const T = target();
  return T && !T.n.r ? T : { i: W.i, j: W.j, n: wAt() };
};
/* every chosen note, without the rests */
const picks = () => {
  if (!W.bars) return [spot().n].filter(n => n && !n.r);
  const S = spanOf();
  return song.bars
    .slice(S.a, S.z + 1)
    .flatMap((b, q) => b.notes.filter((n, j) => !n.r && chosen(S.a + q, j, S)));
};
const KEEP_BARS = /^(copy|paste|add|addz|cut)$/;
function tool(id) {
  const t = toolOf(id);
  if (!t) return;
  const [k, v] = /^(art|trem|dyn|tmp|end|jump|key|time|clef)-(.+)$/.exec(id)?.slice(1) || [id];
  if (/^m-/.test(id)) return menu(id.slice(2));
  if (id === 'longer' || id === 'shorter') {
    const b = W.pen.b * (id === 'longer' ? 0.5 : 2);
    return b >= 1 && b <= 32 ? wAct('b' + b) : undefined;
  }
  if (id === 'wipe') {
    const S = W.bars ? spanOf() : { a: W.i, z: W.i };
    W.bars = { a: S.a, z: S.z };
    wBars('clear');
    W.bars = null;
    return drawWrite(true);
  }
  if (id === 'enh') {
    const T = target();
    if (!T || T.n.r || drums()) return toast('Choose a note first: tap it.');
    const v = viewBar(T.i).notes[T.j],
      S7 = [0, 2, 4, 5, 7, 9, 11],
      d = Compose.diat(v),
      at = d => 12 * Math.floor(d / 7) + S7[((d % 7) + 7) % 7],
      q = (v.a > 0 ? [1, -1] : [-1, 1])
        .map(x => [d + x, at(d) + v.a - at(d + x)])
        .find(x => Math.abs(x[1]) <= 1);
    return q ? repitch(T, q[0], q[1]) : toast('This note has no other simple name.');
  }
  if (!v && !/^(slur|trill|ferm|breath|loud|soft|rs|re)$/.test(k) && !KEEP_BARS.test(k)) return wAct(id);
  if (KEEP_BARS.test(k)) {
    /* without a choice: the bar, or for a copy the note, where we are */
    const was = W.bars;
    if (!was)
      W.bars =
        k === 'copy' || k === 'paste' ? { a: W.i, ja: W.j, z: W.i, jz: W.j, free: 1 } : { a: W.i, z: W.i };
    wBars(k);
    if (!was && W.bars && k !== 'paste') W.bars = null;
    return drawWrite();
  }
  if (k === 'end' || k === 'jump') {
    const b = song.bars[spot().i],
      now = k === 'end' ? (b.volta ? Music.passes(b).join() : '') : jumpOf(b);
    return setSign(k === 'end' ? 'wsEnd' : 'wsNav', now === v ? '' : v);
  }
  if (k === 'key') return setSign('wsKey', v);
  if (k === 'time') return setSign('wsTime', v);
  if (k === 'clef') {
    if (drums() || Music.readsIn(song, set) || set.conc)
      return toast('This instrument reads in one clef here. Change it in Instrument, clef and tempo.');
    return setSign('wsClef', v);
  }
  if (k === 'rs' || k === 're') {
    const S = W.bars ? spanOf() : { a: W.i, z: W.i },
      i = k === 'rs' ? S.a : S.z,
      on = song.bars[i][k] ? 0 : 1;
    return wTry(() => everySong().forEach(s => s.bars[i] && (s.bars[i][k] = on)), true);
  }
  if (W.bars && /^(slur|loud|soft)$/.test(k)) return wBars(k);
  const S = picks();
  if (k === 'dyn' || k === 'tmp') {
    const n = spot().n,
      x = /^\d+$/.test(v) ? +v : v;
    return wTry(() => void (n[k] === x ? delete n[k] : (n[k] = x)));
  }
  if (k === 'ferm') {
    const n = S.length ? S[S.length - 1] : spot().n;
    return wTry(() => void (n.ferm ? delete n.ferm : (n.ferm = 1)));
  }
  if (!S.length) return toast('Choose a note first: tap it.');
  if (k === 'art' || k === 'trem') {
    const x = k === 'trem' ? +v : v,
      all = S.every(n => n[k] === x);
    return wTry(() => S.forEach(n => (all ? delete n[k] : (n[k] = x))));
  }
  if (k === 'trill' || k === 'breath') {
    const all = S.every(n => n[k]);
    return wTry(() => S.forEach(n => (all ? delete n[k] : (n[k] = 1))));
  }
  /* slur and hairpins from one note: to the next one */
  const L = song.bars.flatMap(b => b.notes).filter(n => !n.r),
    n = S[0],
    q = L[L.indexOf(n) + 1];
  if (!q) return toast('There is no note after this one.');
  if (k === 'slur')
    return wTry(() => {
      if (n.ss && q.se) {
        delete n.ss;
        delete q.se;
      } else n.ss = q.se = 1;
    });
  const h = k === 'loud' ? '<' : '>';
  wTry(() => {
    if (n.hp === h) {
      const e = L.slice(L.indexOf(n)).find(x => x.hpe);
      delete n.hp;
      delete n.hpt;
      if (e) delete e.hpe;
    } else {
      n.hp = h;
      if (!q.hp && !L.slice(L.indexOf(q)).some((x, i, A) => x.hpe && !A.slice(0, i).some(y => y.hp)))
        q.hpe = 1;
    }
  });
}
/* a choice from a list: ids as in the panel */
function setSign(id, v) {
  const { i, n } = spot();
  if (id === 'wsTmp') wTry(() => void (v ? (n.tmp = /^\d+$/.test(v) ? +v : v) : delete n.tmp));
  if (id === 'wsKey') {
    const by = +v - viewBar(i).key;
    if (by)
      wTry(
        () =>
          rec.tracks.forEach(t => keyFrom(t.song, i, by)) ||
          (rec.voices || []).forEach(t => keyFrom(t.song, i, by)),
        true,
      );
  }
  if (id === 'wsClef')
    wTry(() => {
      const z = Compose.span(song, i, b => b.clef);
      reclef(song, i, z, v);
    });
  if (id === 'wsTime') {
    const t = v.split('/').map(Number);
    const r = wTry(() => {
      const z = Compose.span(song, i, b => b.time.join('/'));
      let ok = true;
      everySong().forEach(s => {
        if (!s.bars[i]) return;
        if (!Compose.steady(s, i, () => Compose.retime(s, i, t, Math.min(z, s.bars.length)), 999)) ok = false;
      });
      if (!ok) return { why: 'A triplet would be cut by a new bar line. Change that triplet first.' };
      const N = Math.max(...everySong().map(s => s.bars.length));
      everySong().forEach(s => {
        while (s.bars.length < N) Compose.more(s);
      });
    }, true);
    if (r) {
      W.bars = null;
      wPlace(Math.min(i, song.bars.length - 1));
      drawWrite(true);
    }
  }
  if (id === 'wsPick') {
    const r = wTry(() => {
      if (!everySong().every(s => Compose.pickup(s, +v)))
        return { why: 'There are notes at the start of bar 1. Move them first.' };
    }, true);
    if (r) {
      W.bars = null;
      wPlace(0);
      drawWrite(true);
    }
  }
  if (id === 'wsEnd' || id === 'wsNav')
    wTry(
      () => everySong().forEach(s => s.bars[i] && (id === 'wsEnd' ? setEnding : setJump)(s.bars[i], v)),
      true,
    );
}

/* ---- what is in force where we are ---- */
function litNow(T) {
  const { i, n } = spot(),
    b = song.bars[i],
    L = {
      ['b' + W.pen.b]: !W.bars,
      dot: !W.bars && W.pen.dots,
      trip: !W.bars && W.pen.t,
      tie: !W.typing && T && T.n.tie,
      bars: !!W.bars,
      auto: W.auto,
      rs: b.rs,
      re: song.bars[W.bars ? spanOf().z : i].re,
      ['end-' + (b.volta ? Music.passes(b).join() : '')]: 1,
      ['jump-' + jumpOf(b)]: 1,
      ['time-' + b.time.join('/')]: 1,
      ['clef-' + b.clef]: 1,
    };
  if (!drums()) L['key-' + viewBar(i).key] = 1;
  if (!n) return L;
  Object.assign(L, {
    ['art-' + n.art]: 1,
    ['trem-' + n.trem]: 1,
    ['dyn-' + n.dyn]: 1,
    ['tmp-' + n.tmp]: 1,
    trill: n.trill,
    breath: n.breath,
    ferm: n.ferm,
    slur: n.ss,
    loud: n.hp === '<',
    soft: n.hp === '>',
  });
  if (!W.typing && !W.bars && T && !T.n.r && !drums()) L['a' + viewBar(W.i).notes[W.j].a] = 1;
  return L;
}
let wTab = mem.get('wTab') ?? 'basic';
if (wTab && !TABS.some(t => t[0] === wTab)) wTab = 'basic';
const toolBtn = (t, lit, cls = 'wt') =>
  `<button class="${cls}" data-w="${t.id}" aria-label="${t.name}" title="${t.name}${t.key ? ' (' + t.key + ')' : ''}"${/^(m-|(rest|del|prev|next|add|addz|cut|wipe|copy|paste|up|down|oup|odown|enh|longer|shorter)$)/.test(t.id) ? (/^m-/.test(t.id) ? ' aria-haspopup="menu"' : '') : ` aria-pressed="${!!lit[t.id]}"`}>${t.pic}</button>`;
/* what a menu offers: [value, words, in force] */
function offers(k) {
  const { i, n } = spot(),
    b = song.bars[i],
    L = (A, now) => A.map(([v, t]) => [v, t, String(v) === String(now ?? '')]);
  if (k === 'key')
    return [
      'Key from here',
      'wsKey',
      drums()
        ? []
        : L(
            KEYS.map(k => [k, keyText(k)]),
            viewBar(i).key,
          ),
    ];
  if (k === 'time')
    return [
      'Time from here',
      'wsTime',
      L(
        TIMES.map(t => [t, t]),
        b.time.join('/'),
      ),
    ];
  if (k === 'clef')
    return [
      'Clef from here',
      'clef',
      L(
        [
          ['G', 'Treble clef'],
          ['F', 'Bass clef'],
        ],
        b.clef,
      ),
    ];
  if (k === 'tempo')
    return [
      'Speed from here',
      'wsTmp',
      L([...SPEEDS, ...[50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 160].map(x => [x, '♩ = ' + x])], n.tmp),
    ];
  if (k === 'pick') {
    const B = song.bars[0],
      beat = beatOf(B),
      C = Compose.cap(song, 0);
    return [
      'Pick-up bar',
      'wsPick',
      L(
        [
          [0, 'No, a full bar'],
          ...Array.from({ length: Math.round(Music.barLen(B) / beat) - 1 }, (_, k) => [
            (k + 1) * beat,
            many(k + 1, 'beat'),
          ]),
        ],
        C < Music.barLen(B) - 0.01 ? C : 0,
      ),
    ];
  }
  if (k === 'end') return ['Ending', 'wsEnd', L(ENDINGS(b), b.volta ? Music.passes(b).join() : '')];
  return ['Jump signs', 'wsNav', L(JUMPS, jumpOf(b))];
}
/* a small menu beside the button that opened it */
let popBy = null;
function pop(html, by) {
  const d = $('wPop');
  popBy = by;
  d.firstChild.innerHTML = html;
  d.style.left = d.style.top = '0';
  d.showModal();
  const R = (by || $('wPanel')).getBoundingClientRect(),
    q = d.getBoundingClientRect();
  d.style.left = Math.max(8, Math.min(innerWidth - q.width - 8, R.left + R.width / 2 - q.width / 2)) + 'px';
  d.style.top =
    (R.bottom + q.height + 12 < innerHeight ? R.bottom + 6 : Math.max(8, R.top - q.height - 6)) + 'px';
  const on = d.querySelector('[aria-checked=true]');
  if (on) {
    on.scrollIntoView({ block: 'nearest' });
    on.focus({ preventScroll: true });
  }
}
function menu(k) {
  const [name, id, L] = offers(k);
  if (!L.length) return toast('Drums have no key.');
  pop(
    `<p>${name}</p>` +
      L.map(
        ([v, t, on]) =>
          `<button role="menuitemradio" aria-checked="${on}" data-set="${id}" data-v="${v}">${t}</button>`,
      ).join(''),
    document.querySelector(`#write [data-w="m-${k}"]`),
  );
}
$('wPop').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return e.target === $('wPop') && $('wPop').close();
  const { set: id, v, w } = b.dataset;
  $('wPop').close();
  if (id === 'clef') tool('clef-' + v);
  else if (id) setSign(id, v);
  else if (w === 'undo' || w === 'redo') $(w === 'undo' ? 'wUndo' : 'wRedo').click();
  else if (w === 'auto') wAct('auto');
  else if (w) tool(w);
};
$('wPop').addEventListener('close', () => popBy && popBy.isConnected && popBy.focus({ preventScroll: true }));
/* after every step: which tools are on, and what the chosen note carries */
function drawTools(T) {
  const lit = litNow(T),
    wide = roomy(),
    open = wide && wTab === 'basic' ? 'bar' : wTab;
  $('wCat').innerHTML = TABS.filter(t => !wide || t[0] !== 'basic')
    .map(
      ([k, n]) =>
        `<button role="tab" id="wt-${k}" data-tab="${k}" aria-selected="${k === open}" aria-controls="wPane">${n}</button>`,
    )
    .join('');
  const group = L => L.map(id => toolBtn(toolOf(id), lit)).join(''),
    at = document.activeElement,
    back = at && at.closest('#wBasic,#wPane') ? at.dataset.w : '',
    P = $('wPane'),
    off = P.scrollLeft;
  if (wide) $('wBasic').innerHTML = BASIC.map(L => `<div class="wG">${group(L)}</div>`).join('');
  $('wRow').hidden = !open;
  P.innerHTML =
    open === 'basic'
      ? group(BASIC.flat())
      : TOOLS.filter(t => t.tab === open)
          .map(t => toolBtn(t, lit))
          .join('');
  P.scrollLeft = P.dataset.at === open ? off : 0;
  P.dataset.at = open;
  P.setAttribute('aria-labelledby', 'wt-' + open);
  if (back) document.querySelector(`#write [data-w="${back}"]`)?.focus({ preventScroll: true });
  document.querySelectorAll('#write .wt').forEach(b => {
    const k = b.dataset.w;
    if (drums() && /^(a-?\d|enh|tie|up|down|oup|odown|trill|m-key|m-clef)$/.test(k)) b.disabled = true;
    if (k === 'paste') b.disabled = !clip;
  });
  /* what is in force here */
  const on = TOOLS.filter(
    t =>
      lit[t.id] &&
      /^(art-|trem-|dyn-|tmp-|end-|jump-|trill|breath|ferm|slur|loud|soft|rs|re$|tie)/.test(t.id),
  );
  $('wNow').hidden = !on.length;
  $('wNow').innerHTML = on
    .map(
      t =>
        `<button class="wt" data-w="${t.id}" aria-label="Take away: ${t.name}" title="${t.name}. Click to take it away">${t.pic || `<small>${t.name.replace('Speed ', '')}</small>`}</button>`,
    )
    .join('');
  /* the piano and its quick tools */
  $('wTouch').hidden = !keysOn();
  const q = (id, cls) => toolBtn(toolOf(id), lit, 'ws');
  $('wS1').innerHTML = ['longer', 'shorter', 'dot', 'rest', 'enh'].map(id => q(id)).join('');
  $('wS2').innerHTML = ['prev', 'next'].map(id => q(id)).join('');
  $('wS3').innerHTML =
    q('bars') +
    `<button class="ws" id="wDots" aria-label="More quick tools" aria-haspopup="menu">${wPic('<g fill="var(--accent)"><circle cx="5" cy="17" r="2.600"/><circle cx="13" cy="17" r="2.600"/><circle cx="21" cy="17" r="2.600"/></g>')}</button>`;
  const v = T && !T.n.r && !drums() && !W.bars && viewBar(T.i).notes[T.j],
    m = v ? 12 * (v.o + 1) + [0, 2, 4, 5, 7, 9, 11][Music.LET.indexOf(v.s)] + v.a : -1;
  $('wKeys')
    .querySelectorAll('[data-n]')
    .forEach(k => k.classList.toggle('now', +k.dataset.n === m));
  /* the player and the strip under it */
  sayWhere();
  $('wNam').textContent = rec.tracks[0].song.title || 'Untitled';
  $('wInst').lastChild.textContent = band() ? written() : 'Instruments';
  $('wLoop').setAttribute('aria-pressed', loop.on);
  $('wMet').setAttribute('aria-pressed', metro);
  $('wHear').hidden = !band();
  $('wHear').innerHTML =
    wPic(
      '<path d="M3 13v8h5l7 6V7l-7 6zM19 12c3 3 3 7 0 10M22.500 8.500c5 5 5 12 0 17" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>',
      29,
    ).replace('height="34"', 'height="23"') + '<span>Band</span>';
  $('wHear').setAttribute('aria-pressed', tab !== 'my');
  $('wHear').setAttribute('aria-label', tab === 'my' ? 'Hear the whole band' : 'Hear this part alone');
  $('wConc').hidden = drums() || !INST[set.inst].tc;
  $('wConc').setAttribute('aria-pressed', !!V.conc);
  $('wTouchB').setAttribute('aria-pressed', keysOn());
  wClock(true);
  followBtn();
}
/* in words: the chosen note, or the chosen bars. A phone shows only which bar */
function sayWhere() {
  const say = whereText();
  $('wHow2').textContent = say;
  $('wHow').textContent = say.split(/[:,]/)[0].replace(' to ', '–').replace(' chosen', '');
}
/* time gone by, and the whole time */
let wClk = 0;
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function wClock(now) {
  if (!now && Date.now() - wClk < 200) return;
  wClk = Date.now();
  const k = spt();
  $('wTime').innerHTML = `${mmss(TL.W(tick) * k)}<span> / ${mmss(TL.W(TL.total) * k)}</span>`;
  const p = $('wProg');
  p.max = TL.total;
  if (document.activeElement !== p || playing) p.value = tick;
  p.style.setProperty('--p', (100 * tick) / Math.max(1, TL.total) + '%');
}
$('wProg').oninput = () => {
  const [a, b] = range(),
    v = Math.max(a, Math.min(b - 1, +$('wProg').value));
  rejoin(() => (tick = TL.ev[evAt(v)].t));
  W.follow = true;
  if (!playing) {
    const e = TL.ev[evAt(tick)];
    goTo(e.i, e.j);
  }
  wClock(true);
};
function place2() {
  document.body.classList.toggle('roomy', roomy());
  /* sideways on a phone there is one row for everything at the top */
  if (land()) $('wUndo').before($('wPlay'));
  else $('wTouch').after($('wPlay'));
}
addEventListener('resize', () => {
  if (view !== 'write') return;
  place2();
  drawWrite();
});
const keysOn = () => {
  const k = mem.get('wPiano');
  return k ? k === '1' : !roomy() || matchMedia('(pointer:coarse)').matches || !!rec.made;
};
$('wTouchB').onclick = $('wTX').onclick = () => {
  mem.set('wPiano', keysOn() ? 0 : 1);
  drawWrite(true);
};
$('wPX').onclick = () => {
  const k = wTab;
  wTab = '';
  mem.set('wTab', '');
  drawWrite();
  $('wt-' + k)?.focus({ preventScroll: true });
};
$('wConc').onclick = () => {
  V.conc = V.conc ? 0 : 1;
  mem.set('view', JSON.stringify(V));
  rekey(rec.ks || 0);
  wKeys();
  drawWrite();
};
/* the name of a picture that was tapped, for those who cannot point at it first */
let tipT = 0;
function tip(t) {
  if (!matchMedia('(hover:none)').matches) return;
  $('wTip').textContent = t;
  $('wTip').hidden = false;
  clearTimeout(tipT);
  tipT = setTimeout(() => ($('wTip').hidden = true), 1100);
}
$('write').addEventListener('click', e => {
  const b = e.target.closest('[data-w]'),
    c = e.target.closest('[data-tab]');
  if (b) {
    const t = toolOf(b.dataset.w);
    if (t && !/^(m-|b\d|a-?\d|prev|next|bars)/.test(t.id)) tip(t.name);
    tool(b.dataset.w);
  }
  if (c) {
    const k = c.dataset.tab;
    wTab = k === wTab ? '' : k;
    mem.set('wTab', wTab);
    drawWrite(true);
    $('wt-' + k).focus({ preventScroll: true });
  }
  if (e.target.closest('#wDots')) {
    const row = (w, t, off, on) =>
      `<button role="menuitem" data-w="${w}"${off ? ' disabled' : ''}${on === undefined ? '' : ` aria-checked="${!!on}"`}>${(toolOf(w) || {}).pic || ''}${t}</button>`;
    pop(
      row('auto', 'Auto-advance', false, W.auto) +
        row('undo', 'Undo', !W.un.length) +
        row('redo', 'Redo', !W.re.length) +
        row('copy', 'Copy') +
        row('paste', 'Paste', !clip) +
        row('del', 'Delete'),
      $('wDots'),
    );
  }
});
$('wFindB').onclick = $('wFind2').onclick = () => {
  found(true);
  $('wqDlg').showModal();
  $('wq').focus();
};
$('wqDlg').onclick = e => {
  const b = e.target.closest('[data-w]');
  if (b) {
    $('wqDlg').close();
    tool(b.dataset.w);
  } else if (e.target === $('wqDlg')) $('wqDlg').close();
};
$('wInst').onclick = () => $('wMore').click();
$('wHome').onclick = () => show('home');
$('wHear').onclick = () => {
  tab = tab === 'my' ? (V.tiles ? 'stage' : 'score') : 'my';
  setMode();
  drawWrite();
};
$('wMet').onclick = () => {
  metro = !metro;
  drawWrite();
};
/* ---- find a tool ---- */
const plainWord = s => s.toLowerCase().replace(/[^a-z0-9♯♭/ ]/g, ' ');
function found(clear) {
  const q = $('wq'),
    L = $('wqL');
  if (clear === true) q.value = '';
  const w = plainWord(q.value).split(' ').filter(Boolean),
    hit = t => {
      const n = plainWord(t.name),
        all = n + ' ' + plainWord(t.words);
      if (!w.every(x => (' ' + all).includes(' ' + x))) return -1;
      return (n.startsWith(w[0]) ? 0 : 2) + (t.tab.endsWith('*') ? 1 : 0);
    },
    F = w.length
      ? TOOLS.map(t => [hit(t), t])
          .filter(x => x[0] >= 0)
          .sort((a, b) => a[0] - b[0])
          .slice(0, 8)
      : [];
  L.hidden = !w.length;
  q.setAttribute('aria-expanded', !!w.length);
  L.innerHTML = F.length
    ? F.map(
        ([, t]) =>
          `<li><button data-w="${t.id}">${t.pic || wPic('')}<span>${t.name}</span>${t.key ? `<kbd>${esc(t.key)}</kbd>` : ''}</button></li>`,
      ).join('')
    : '<p>No tool with that name.</p>';
}
$('wq').oninput = found;
$('wq').onkeydown = e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    const b = $('wqL').querySelector('button');
    if (b) b.click();
  }
};
/* ---- the player, in reach while editing ---- */
$('wSlow').onclick = () => $('slower').onclick();
$('wFast').onclick = () => $('faster').onclick();
$('wPct').onclick = () => setPct(100);
$('wLoop').onclick = () => {
  if (!loop.on) {
    const S = W.bars ? spanOf() : { a: W.i, z: W.i };
    loop.a = S.a;
    loop.b = S.z;
  }
  setLoop(!loop.on);
  drawWrite();
  toast(
    loop.on
      ? `Repeating ${loop.a === loop.b ? 'bar ' + (loop.a + 1) : `bars ${loop.a + 1} to ${loop.b + 1}`}.`
      : 'The music goes on.',
    2200,
  );
};
$('edit1').onclick = () => show('write');
$('print2').onclick = () => {
  $('menuDlg').close();
  $('printBtn').click();
};
/* in a band: only this part is heard, or all of them */
const hearNow = () => {
  $('wpHear').hidden = !band();
  document.querySelectorAll('[name=hear]').forEach(x => (x.checked = (x.value === 'my') === (tab === 'my')));
};
$('wpHear').onchange = e => {
  tab = e.target.value === 'my' ? 'my' : V.tiles ? 'stage' : 'score';
  setMode();
};
/* ---- the keyboard ---- */
const MORE_KEYS = [
  ['A – G', 'Write a note'],
  ['Space', 'Play or stop'],
  ['Shift ← →', 'Choose more notes'],
  ['L', 'Repeat the chosen bars'],
  ['/', 'Find a tool'],
  ['Ctrl Z', 'Undo'],
  ['Ctrl Y', 'Redo'],
  ['Esc', 'Let go of the choice'],
];
$('wShort').onclick = () => {
  $('wkL').innerHTML = [...MORE_KEYS, ...TOOLS.filter(t => t.key).map(t => [t.key, t.name])]
    .map(([k, n]) => `<dt><kbd>${esc(k)}</kbd></dt><dd>${n}</dd>`)
    .join('');
  $('wkDlg').showModal();
};
function stretch(d) {
  const S = W.bars && W.bars.free ? W.bars : { a: W.i, ja: W.j, z: W.i, jz: W.j };
  let { z: i, jz: j } = S;
  j += d;
  if (j < 0) {
    if (!i) return;
    i--;
    j = song.bars[i].notes.length - 1;
  } else if (j >= song.bars[i].notes.length) {
    if (i + 1 >= song.bars.length) return;
    i++;
    j = 0;
  }
  W.bars = { a: S.a, ja: S.ja, z: i, jz: j, free: 1 };
  W.follow = false;
  drawWrite(true);
}
document.addEventListener('keydown', e => {
  if (
    view !== 'write' ||
    document.querySelector('dialog:modal') ||
    /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)
  )
    return;
  const k = e.key,
    c = e.ctrlKey || e.metaKey,
    go = f => {
      e.preventDefault();
      f();
    };
  if (c && /^z$/i.test(k)) return go(() => (e.shiftKey ? $('wRedo') : $('wUndo')).click());
  if (c && /^y$/i.test(k)) return go(() => $('wRedo').click());
  if (c && /^k$/i.test(k)) return go(() => $('wFindB').click());
  if (c && /^[cv]$/i.test(k)) return go(() => tool(/c/i.test(k) ? 'copy' : 'paste'));
  if (c || e.altKey) return;
  if (e.code === 'Space' && !/BUTTON/.test(e.target.tagName)) return go(() => $('wGo').click());
  if (k === '/') return go(() => $('wFindB').click());
  if (k === 'Escape') return go(() => W.bars && wBars('done'));
  if (e.shiftKey) {
    if (k === 'ArrowLeft' || k === 'ArrowRight') return go(() => stretch(k === 'ArrowLeft' ? -1 : 1));
    if (k === 'ArrowUp' || k === 'ArrowDown') return go(() => octave(k === 'ArrowUp'));
    if (/^[sa]$/i.test(k)) return go(() => tool(/s/i.test(k) ? 'art-stac' : 'art-acc'));
  }
  if (/^[a-g]$/i.test(k) && k !== 'B' && !drums() && !W.bars)
    return go(() => {
      /* the letter nearest to the note before */
      const T = target(),
        from = T && !T.n.r ? stepOf(T) : viewBar(W.i).clef === 'G' ? 34 : 22,
        w = Music.LET.indexOf(k.toUpperCase());
      let d = Math.floor(from / 7) * 7 + w;
      if (d - from > 3) d -= 7;
      if (from - d > 3) d += 7;
      W.typing || wAt().r ? writeNote(W, { d }) : change(d);
    });
  const a = {
    3: 'b16',
    4: 'b8',
    5: 'b4',
    6: 'b2',
    7: 'b1',
    '.': 'dot',
    0: 'rest',
    r: 'rest',
    t: 'tie',
    s: 'slur',
    n: 'a0',
    j: 'enh',
    '[': 'shorter',
    ']': 'longer',
    '+': 'a1',
    '#': 'a1',
    '=': 'a1',
    '-': 'a-1',
    '<': 'loud',
    '>': 'soft',
    B: 'bars',
    ArrowLeft: 'prev',
    ArrowRight: 'next',
    ArrowUp: 'up',
    ArrowDown: 'down',
    Delete: 'del',
    Backspace: 'del',
  }[k];
  if (a) return go(() => (a === 'bars' ? wAct('bars') : tool(a)));
  if (/^l$/i.test(k)) go(() => $('wLoop').click());
});
const octave = up => (W.bars ? wBars(up ? 'oup' : 'odown') : wAct(up ? 'oup' : 'odown'));
