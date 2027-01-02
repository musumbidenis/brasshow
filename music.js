/* Notes, fingerings, MusicXML and playback order. No page code here, so it can also run on a server. */
(function (root) {
  'use strict';
  const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 },
    LET = 'CDEFGAB',
    Q = 24;
  /* base: sounding pitch of the open pedal note. tc: how far a treble clef part sounds from what is printed.
   home: the clef the instrument normally reads ('' = either). four: may use a 4th valve below the 3-valve range. */
  const INST = {
    trumpet: {
      name: 'Trumpet / cornet / flugel (B♭)',
      short: 'B♭ trumpet or cornet',
      kind: 'valve',
      base: 46,
      lo: 52,
      hi: 84,
      tc: -2,
      home: 'G',
      smp: 'trumpet',
      art: 'trumpet',
    },
    soprano: {
      name: 'Soprano cornet (E♭)',
      short: 'E♭ soprano cornet',
      kind: 'valve',
      base: 51,
      lo: 57,
      hi: 89,
      tc: 3,
      home: 'G',
      smp: 'trumpet',
      art: 'trumpet',
    },
    horn: {
      name: 'Tenor horn (E♭)',
      short: 'E♭ tenor horn',
      kind: 'valve',
      base: 39,
      lo: 45,
      hi: 77,
      tc: -9,
      home: 'G',
      smp: 'trombone',
      art: 'tuba',
    },
    euph: {
      name: 'Euphonium / baritone (B♭)',
      short: 'B♭ euphonium or baritone',
      kind: 'valve',
      base: 34,
      lo: 35,
      hi: 72,
      tc: -14,
      home: '',
      smp: 'trombone',
      art: 'tuba',
      four: 1,
    },
    valve: {
      name: 'Valve trombone (B♭)',
      short: 'B♭ valve trombone',
      kind: 'valve',
      base: 34,
      lo: 40,
      hi: 72,
      tc: -14,
      home: '',
      smp: 'trombone',
      art: 'valve',
    },
    trombone: {
      name: 'Slide trombone (B♭)',
      short: 'B♭ slide trombone',
      kind: 'slide',
      base: 34,
      lo: 40,
      hi: 74,
      tc: -14,
      home: '',
      smp: 'trombone',
      art: 'trombone',
    },
    ebass: {
      name: 'E♭ bass / tuba',
      short: 'E♭ bass',
      kind: 'valve',
      base: 27,
      lo: 28,
      hi: 65,
      tc: -21,
      home: '',
      smp: 'tuba',
      art: 'tuba',
      four: 1,
    },
    tuba: {
      name: 'B♭ bass / tuba (BB♭)',
      short: 'B♭ bass',
      kind: 'valve',
      base: 22,
      lo: 23,
      hi: 60,
      tc: -26,
      home: '',
      smp: 'tuba',
      art: 'tuba',
      four: 1,
    },
    fhorn: {
      name: 'French horn (F)',
      short: 'French horn in F',
      kind: 'valve',
      base: 29,
      lo: 35,
      hi: 77,
      tc: -7,
      home: 'G',
      smp: 'fhorn',
      art: 'fhorn',
    },
    piccolo: {
      name: 'Piccolo',
      short: 'Piccolo',
      kind: 'keys',
      sys: 'flute',
      base: 0,
      lo: 74,
      hi: 108,
      tc: 12,
      home: 'G',
      smp: 'flute',
      art: 'flute',
    },
    flute: {
      name: 'Flute',
      short: 'Flute',
      kind: 'keys',
      sys: 'flute',
      base: 0,
      lo: 60,
      hi: 96,
      tc: 0,
      home: 'G',
      smp: 'flute',
      art: 'flute',
    },
    eclar: {
      name: 'Clarinet in E♭',
      short: 'E♭ clarinet',
      kind: 'keys',
      sys: 'clar',
      base: 0,
      lo: 55,
      hi: 94,
      tc: 3,
      home: 'G',
      smp: 'clar',
      art: 'clar',
    },
    clar: {
      name: 'Clarinet in B♭',
      short: 'B♭ clarinet',
      kind: 'keys',
      sys: 'clar',
      base: 0,
      lo: 50,
      hi: 89,
      tc: -2,
      home: 'G',
      smp: 'clar',
      art: 'clar',
    },
    bclar: {
      name: 'Bass clarinet (B♭)',
      short: 'Bass clarinet',
      kind: 'keys',
      sys: 'clar',
      base: 0,
      lo: 38,
      hi: 74,
      tc: -14,
      home: 'G',
      smp: 'clar',
      art: 'clar',
    },
    ssax: {
      name: 'Soprano saxophone (B♭)',
      short: 'Soprano saxophone',
      kind: 'keys',
      sys: 'sax',
      base: 0,
      lo: 56,
      hi: 88,
      tc: -2,
      home: 'G',
      smp: 'sax',
      art: 'sax',
    },
    asax: {
      name: 'Alto saxophone (E♭)',
      short: 'Alto saxophone',
      kind: 'keys',
      sys: 'sax',
      base: 0,
      lo: 49,
      hi: 81,
      tc: -9,
      home: 'G',
      smp: 'sax',
      art: 'sax',
    },
    tsax: {
      name: 'Tenor saxophone (B♭)',
      short: 'Tenor saxophone',
      kind: 'keys',
      sys: 'sax',
      base: 0,
      lo: 44,
      hi: 76,
      tc: -14,
      home: 'G',
      smp: 'sax',
      art: 'sax',
    },
    bsax: {
      name: 'Baritone saxophone (E♭)',
      short: 'Baritone saxophone',
      kind: 'keys',
      sys: 'sax',
      base: 0,
      lo: 37,
      hi: 69,
      tc: -21,
      home: 'G',
      smp: 'sax',
      art: 'sax',
    },
    other: {
      name: 'Other instrument (notes only)',
      short: 'Notes only',
      kind: 'none',
      base: 0,
      lo: 21,
      hi: 108,
      tc: 0,
      home: '',
      smp: 'clar',
      art: 'other',
    },
    mallets: {
      name: 'Glockenspiel / xylophone',
      short: 'Glockenspiel or xylophone',
      kind: 'none',
      base: 0,
      lo: 53,
      hi: 108,
      tc: 12,
      home: 'G',
      smp: 'xylo',
      art: 'mallets',
    },
    timpani: {
      name: 'Timpani',
      short: 'Timpani',
      kind: 'none',
      base: 0,
      lo: 36,
      hi: 62,
      tc: 0,
      home: '',
      smp: 'kettle',
      art: 'timpani',
    },
    kit: {
      name: 'Drum kit / percussion',
      short: 'Drum kit',
      kind: 'perc',
      base: 0,
      lo: 0,
      hi: 127,
      tc: 0,
      home: '',
      smp: 'perc',
      art: 'kit',
    },
    snare: {
      name: 'Snare / side drum',
      short: 'Side drum',
      kind: 'perc',
      base: 0,
      lo: 0,
      hi: 127,
      tc: 0,
      home: '',
      smp: 'perc',
      art: 'snare',
      one: 'sn',
    },
    bassdrum: {
      name: 'Bass drum (and cymbals)',
      short: 'Bass drum',
      kind: 'perc',
      base: 0,
      lo: 0,
      hi: 127,
      tc: 0,
      home: '',
      smp: 'perc',
      art: 'bassdrum',
      one: 'bd',
    },
    cymbals: {
      name: 'Cymbals',
      short: 'Cymbals',
      kind: 'perc',
      base: 0,
      lo: 0,
      hi: 127,
      tc: 0,
      home: '',
      smp: 'perc',
      art: 'cymbals',
      one: 'cr',
    },
  };
  /* woodwind fingerings by written note (MIDI number), after the Woodwind Fingering Guide's basic charts. 1-3 left hand, 4-6 right hand */
  const span = (a, l) => Object.fromEntries(l.split('/').map((f, i) => [a + i, f.trim()])),
    W3 = '1 2 3',
    W6 = '1 2 3 4 5 6';
  const REED = {
    sax: (() => {
      const lo = `${W6} C B♭/${W6} C B/${W6} C/${W6} C C♯/${W6}/${W6} E♭/1 2 3 4 5/1 2 3 4/1 2 3 5/${W3}/${W3} G♯/1 2/1 2 sB♭/1/2/-`;
      const f = span(58, lo);
      for (let m = 62; m <= 73; m++) f[m + 12] = f[m] === '-' ? 'O' : 'O ' + f[m];
      return Object.assign(f, span(86, 'O pD/O pD pE♭/O pD pE♭ sE/O pD pE♭ pF sE/O pD pE♭ pF sE F♯'));
    })(),
    clar: (() => {
      const f = span(
        52,
        `T ${W6} E/T ${W6} F/T ${W6} F♯/T ${W6}/T ${W6} G♯/T 1 2 3 4 5/T 1 2 3 4/T 1 2 3 5/T ${W3}/T ${W3} C♯/T 1 2/T 1 2 sE♭/T 1/T/1/-/aG♯/aA/R aA`,
      );
      for (let m = 52; m <= 65; m++) f[m + 19] = 'R ' + f[m];
      return Object.assign(
        f,
        span(85, 'R T 2 3 4 5/R T 2 3 4 G♯/R T 2 3 4 sB G♯/R T 2 3 G♯/R T 2 3 C♯ G♯/R T 2 G♯/R T 2 5 G♯'),
      );
    })(),
    flute: (() => {
      const E = ' E♭',
        lo = `T 1 2 3 4 5${E}/T 1 2 3 4${E}/T 1 2 3 6${E}/T 1 2 3${E}/T 1 2 3 G♯${E}/T 1 2${E}/T 1 4${E}/T 1${E}/1${E}/E♭`;
      const f = Object.assign(
        span(60, `T ${W6} C♯ C/T ${W6} C♯/T ${W6}/T ${W6} E♭`),
        span(64, lo),
        span(74, `T 2 3 4 5 6/T 2 3 4 5 6 E♭`),
      );
      for (let m = 64; m <= 73; m++) f[m + 12] = f[m];
      return Object.assign(
        f,
        span(
          86,
          `T 2 3 E♭/T 1 2 3 G♯ 4 5 6 E♭/T 1 2 4 5 E♭/T 1 3 4 E♭/T 1 3 6 E♭/1 2 3 E♭/2 3 G♯ E♭/T 2 4 E♭/T 4 tD/T 1 3 tD♯/1 2 3 G♯ 4`,
        ),
      );
    })(),
  };
  /* a fingering is kept as "k:" and the keys held down */
  const reed = (m, I) => {
    const f = REED[I.sys][m - I.tc];
    return f === undefined ? null : 'k:' + (f === '-' ? '' : f);
  };
  const PNAME = {
    bd: 'Bass drum',
    ft: 'Floor tom',
    mt: 'Middle tom',
    ht: 'High tom',
    sn: 'Side drum',
    rim: 'Rim',
    hh: 'Hi-hat',
    ho: 'Open hi-hat',
    hp: 'Hi-hat pedal',
    cr: 'Cymbal',
    rd: 'Ride cymbal',
    tb: 'Tambourine',
    tr: 'Triangle',
    cb: 'Cowbell',
    cl: 'Clap',
  };
  /* what a mark on a drum staff stands for: p counts lines and spaces up from the bottom line, x is a cross-shaped head */
  function drum(p, x, inst) {
    if (inst === 'snare') return x ? 'rim' : 'sn';
    if (inst === 'cymbals') return 'cr';
    if (inst === 'bassdrum') return x || p >= 5 ? 'cr' : 'bd';
    if (x)
      return p <= 0
        ? 'hp'
        : p === 9
          ? 'hh'
          : p >= 10
            ? 'cr'
            : p === 8
              ? 'rd'
              : p === 5
                ? 'rim'
                : p >= 6
                  ? 'cb'
                  : 'hh';
    return p <= 1
      ? 'bd'
      : p <= 3
        ? 'ft'
        : p === 4
          ? 'mt'
          : p === 5
            ? 'sn'
            : p === 6
              ? 'mt'
              : p <= 8
                ? 'ht'
                : 'tb';
  }
  /* the simplest note for a length, and what is left over */
  const LENS = [
    [96, 1, 0],
    [72, 2, 1],
    [48, 2, 0],
    [36, 4, 1],
    [24, 4, 0],
    [18, 8, 1],
    [16, 4, 0, 1],
    [12, 8, 0],
    [9, 16, 1],
    [8, 8, 0, 1],
    [6, 16, 0],
    [4, 16, 0, 1],
    [3, 32, 0],
    [2, 32, 0, 1],
    [1.5, 64, 0],
  ];
  /* strokes from any number of voices -> one line of notes. ev: [{t,h:[[p,x,kind]],...}] */
  function strokes(ev, L) {
    const at = new Map();
    for (const e of ev) {
      const k = Math.round(e.t * 100) / 100;
      if (k >= L - 0.01) continue;
      const o = at.get(k);
      if (!o) at.set(k, { ...e, t: k, h: (e.h || []).slice() });
      else {
        o.h.push(...(e.h || []).filter(h => !o.h.some(q => q[0] === h[0] && q[1] === h[1])));
        for (const q in e) if (!(q in o)) o[q] = e[q];
      }
    }
    const l = [...at.values()].sort((a, b) => a.t - b.t).filter((e, i) => e.h.length || i === 0);
    if (!l.some(e => e.h.length)) return [{ r: 1, full: 1, b: 1, dots: 0 }];
    if (l[0].t > 0.01) l.unshift({ t: 0, h: [] });
    const out = [];
    l.forEach((e, i) => {
      let d = (l[i + 1] ? l[i + 1].t : L) - e.t,
        first = true;
      while (d > 1) {
        const q = LENS.find(q => q[0] <= d + 0.05);
        if (!q) break;
        const n = { b: q[1], dots: q[2] };
        if (q[3]) n.t = 1;
        if (first && e.h.length) {
          Object.assign(n, { s: 'B', o: 4, h: e.h.sort((a, b) => a[0] - b[0]) });
          for (const k of ['x', 'y', 'x0', 'x1', 'dyn', 'art', 'ferm', 'tmp', 'hp', 'hpe', 'gr'])
            if (e[k] !== undefined) n[k] = e[k];
        } else n.r = 1;
        out.push(n);
        d -= q[0];
        first = false;
      }
    });
    return out;
  }
  /* which instrument a part name means */
  function instOf(t) {
    t = (t || '').replace(/♭/g, 'b').replace(/[- ]?flat/gi, 'b');
    const eb = /\be ?b\b/i.test(t);
    if (/sax/i.test(t))
      return /sop/i.test(t)
        ? 'ssax'
        : /ten/i.test(t)
          ? 'tsax'
          : /bari|\bbar\b|\bbs\b/i.test(t)
            ? 'bsax'
            : 'asax';
    if (/clari|klar|\bcl\.?( |$|\d)|\bclar/i.test(t) && !/clef/i.test(t))
      return /bass|\bb\. ?cl/i.test(t) ? 'bclar' : eb ? 'eclar' : 'clar';
    if (/piccolo|\bpicc/i.test(t) && !/trump/i.test(t)) return 'piccolo';
    if (/flute|\bfl\.?( |$|\d)/i.test(t)) return 'flute';
    if (/f horn|horn (in )?f\b|horns? in f|french|corno/i.test(t)) return 'fhorn';
    if (/timp|kettle/i.test(t)) return 'timpani';
    if (/glock|xylo|vibra|marimba|bells\b|mallet|orchestra bells/i.test(t)) return 'mallets';
    if (/bass drum|\bb\. ?d\b|gran cassa/i.test(t)) return 'bassdrum';
    if (/snare|side ?drum|\bs\. ?d\b|tenor drum|field drum/i.test(t)) return 'snare';
    if (/drum|percus|\bperc\b|\bkit\b|tambour|triangle|traps/i.test(t)) return 'kit';
    if (/cymbal|\bcym/i.test(t)) return 'cymbals';
    if (/oboe|bassoon|fagott|cor anglais/i.test(t)) return 'other';
    if (/valve/i.test(t) && /tromb/i.test(t)) return 'valve';
    if (/tromb|posaune/i.test(t)) return 'anytrombone';
    if (/sop(rano)?\.? ?(cornet|cor|ct)/i.test(t) || (eb && /cornet|trumpet/i.test(t))) return 'soprano';
    if (/cornet|trumpet|flugel|flügel|\btpt|\bcor\b|repiano|\bcnt?\b/i.test(t)) return 'trumpet';
    if (/euph|bariton|\bbar\.|\btenor tuba/i.test(t)) return 'euph';
    if (/horn|\balto\b(?! sax| cl| fl)|\bhn\b/i.test(t) && !/f horn|horn in f|french/i.test(t)) return 'horn';
    if (
      /tuba|sousa|\bbass(es)?\b|\btba\b/i.test(t) &&
      !/bass (drum|clef|clar|guitar|gtr)|double bass|string/i.test(t)
    )
      return eb ? 'ebass' : 'tuba';
    return null;
  }
  /* parts printed at the pitch that sounds, even in treble clef */
  const CONCERT =
    /piano|keyboard|organ|voice|vocal|choir|\bsatb\b|sopranos?\b(?! ?cor)|\baltos?\b$|^tenors?$|flute|oboe|violin|guitar|melody|lead sheet|glock|xylo|concert/i;

  /* n.t: 1 = triplet, [a,b] = a notes in the time of b */
  const tf = n => (!n.t ? 1 : n.t === 1 ? 2 / 3 : n.t[1] / n.t[0]);
  const len = n => (n.d !== undefined ? n.d : (96 / n.b) * (2 - Math.pow(0.5, n.dots || 0)) * tf(n));
  const barLen = b => (b.time[0] * 96) / b.time[1];
  const noteLen = (b, n) => (n.full ? barLen(b) : len(n));
  const barSum = b => b.notes.reduce((t, n) => t + noteLen(b, n), 0);
  function keyAlt(k) {
    const a = {};
    for (const l of LET) a[l] = 0;
    for (const s of k > 0 ? 'FCGDAEB'.slice(0, k) : 'BEADGCF'.slice(0, -k)) a[s] = k > 0 ? 1 : -1;
    return a;
  }

  /* work out the real pitch of every note from key, accidentals and ties */
  function derive(song) {
    let tie = null;
    song.bars.forEach(b => {
      const st = {},
        ka = keyAlt(b.key);
      for (const n of b.notes) {
        if (n.r) {
          tie = null;
          n.held = 0;
          continue;
        }
        const k = n.s + n.o;
        let a;
        n.held = 0;
        if (tie && tie.s === n.s && tie.o === n.o && (n.acc === undefined || n.acc === tie.a)) {
          a = tie.a;
          n.held = 1;
        } else if (n.acc !== undefined) {
          a = n.acc;
          st[k] = a;
        } else a = k in st ? st[k] : ka[n.s];
        n.a = a;
        n.m = 12 * (n.o + 1) + SEMI[n.s] + a;
        tie = n.tie ? n : null;
      }
    });
    return song;
  }

  /* bars whose beats do not add up; pick-up bars and bars split by a repeat are fine */
  /* a bar at the end of a piece, or at the end of a line, may be printed short. It is believed when nothing is missing on the
   paper: no note in it has more room after it than the same kind of note has elsewhere */
  function shortEnd(song, b) {
    const N = b.notes,
      z = N[N.length - 1];
    if (!z || z.r || N.some(n => n.warn)) return false;
    if (z.x === undefined || b.x1 === undefined) return true;
    const S = b.S || 8,
      after = (q, j) =>
        ((q.notes[j + 1] && q.notes[j + 1].x !== undefined ? q.notes[j + 1].x : q.x1) - q.notes[j].x) /
        (q.S || 8);
    const lead = song.bars
        .filter(
          (q, i) =>
            i &&
            q !== b &&
            q.sys === song.bars[i - 1].sys &&
            q.notes[0] &&
            !q.notes[0].full &&
            q.notes[0].x !== undefined,
        )
        .map(q => (q.notes[0].x - q.x0) / (q.S || 8))
        .sort((a, b) => a - b),
      i = song.bars.indexOf(b),
      own = i > 0 && song.bars[i - 1].sys === b.sys,
      most = own && lead.length > 2 ? lead[Math.floor(lead.length * 0.9)] * 1.15 : 8;
    return (
      (N[0].x - b.x0) / S <= most &&
      N.every((z, k) => {
        const room = [];
        for (const q of song.bars)
          if (q !== b)
            q.notes.forEach((n, j) => {
              if (!n.r === !z.r && !n.full && n.b === z.b && n.dots === z.dots && n.x !== undefined) {
                const g = after(q, j);
                if (g > 0) room.push(g);
              }
            });
        if (room.length < 3) return k < N.length - 1;
        room.sort((a, b) => a - b);
        return after(b, k) <= Math.max(room[Math.floor(room.length * 0.9)] * 1.1, z.b <= 4 ? 6 : 0);
      })
    );
  }
  function check(song) {
    const B = song.bars,
      out = [];
    B.forEach((b, i) => {
      b.bad = 0;
      const s = barSum(b),
        L = barLen(b);
      if (Math.abs(s - L) < 0.01) {
        if (b.notes.some(n => n.warn)) {
          b.bad = 2;
          out.push(i);
        }
        return;
      }
      if (s < L) {
        if (i === 0) return;
        if (i === B.length - 1 && Math.abs(barSum(B[0]) + s - L) < 0.01) return;
        const nx = B[i + 1],
          pv = B[i - 1];
        if (nx && (b.re || nx.rs) && Math.abs(s + barSum(nx) - L) < 0.01) return;
        if (pv && (pv.re || b.rs) && Math.abs(s + barSum(pv) - L) < 0.01) return;
        if ((!nx || (s <= L / 2 && nx.sys !== undefined && nx.sys !== b.sys)) && shortEnd(song, b)) return;
        if (
          (b.re || i === B.length - 1) &&
          barSum(B[0]) < barLen(B[0]) &&
          Math.abs(barSum(B[0]) + s - L) < 0.01
        )
          return;
      }
      if (s < L && [B[i - 1], B[i + 1]].some(q => q && barSum(q) < L && Math.abs(barSum(q) + s - L) < 0.01))
        return;
      b.bad = 1;
      out.push(i);
    });
    return out;
  }
  const beats = b => {
    const u = 96 / b.time[1],
      f = x => {
        const w = Math.floor(x / u + 0.001),
          r = x / u - w;
        return (
          (w || !r ? w : '') +
          (Math.abs(r - 0.5) < 0.02
            ? '½'
            : Math.abs(r - 0.25) < 0.02
              ? '¼'
              : Math.abs(r - 0.75) < 0.02
                ? '¾'
                : r > 0.02
                  ? '+'
                  : '')
        );
      };
    return [f(barSum(b)), b.time[0]];
  };

  /* ---- fingerings, always worked out from the sounding pitch ----
   This is the British band standard (ABRSM, brass bands, Kneller Hall): in treble clef a printed C is open on every
   valved instrument, B♭ or E♭ alike; in bass clef parts are at concert pitch, so B♭ is open on B♭ instruments and E♭ on the E♭ bass. */
  const OPEN = [12, 19, 24, 28, 31, 36, 40, 43, 48],
    V = ['0', '2', '1', '12', '23', '13', '123'],
    V4 = { 7: '14', 8: '124', 9: '234', 10: '134', 11: '1234' };
  function valves(m, I) {
    const n = m - I.base;
    if (n === 0) return '0';
    if (n < 0 || n > 48) return null;
    if (n < 6) return I.four ? V4[12 - n] || null : null;
    for (const o of OPEN) if (o >= n) return V[o - n] || null;
    return null;
  }
  const PART = [0, 12, 19, 24, 28, 31, 34, 36, 38, 40, 43];
  function slides(m, base) {
    const r = [];
    for (const p of PART) {
      const pos = base + p - m + 1;
      if (pos < 1 || pos > 7 || (p === 34 && pos < 2)) continue;
      r.push(pos);
    }
    return r.sort((a, b) => a - b);
  }

  /* Fingering system. 'C': printed C = open (F = 1), the usual way Bb instruments read; it sounds a tone lower than printed.
   'con': concert pitch, concert Bb = open (concert F = open). Slide positions in bass clef are always concert. */
  const system = set => {
    const k = INST[set.inst].kind;
    return (set.sys && set.sys[k]) || (k === 'valve' ? 'C' : 'con');
  };
  /* semitones from the printed note to the sound */
  function source(song, set) {
    if (typeof song.srcTr === 'number' && (set.src === 'auto' || !set.src)) return () => song.srcTr;
    let k = set.src || 'auto';
    if (k === 'auto') k = song.concert ? 'concert' : song.src && INST[song.src] ? song.src : set.inst;
    const t = k === 'concert' ? 0 : INST[k].tc;
    return b => (b.clef === 'G' ? t - (song.low8 ? 12 : 0) : 0);
  }
  function shift(song, set) {
    const I = INST[set.inst],
      tr = source(song, set);
    let oct = set.oct;
    if (oct === 'auto' || oct === undefined) {
      let best = null;
      for (const o of [0, 1, -1, 2, -2, 3, -3]) {
        let c = 0,
          n = 0;
        for (const b of song.bars)
          for (const x of b.notes)
            if (!x.r) {
              n++;
              const m = x.m + tr(b) + 12 * o + (set.ks || 0);
              if (m < I.lo || m > I.hi) c++;
            }
        const s = c + Math.abs(o) * Math.max(0.5, n * 0.03);
        if (!best || s < best.s - 1e-9) best = { s, o };
      }
      oct = best ? best.o : 0;
    }
    return { oct, tr };
  }

  /* put n.snd (sounding pitch) and n.fg (fingering) on every note */
  function finger(song, set) {
    if (INST[set.inst].kind === 'perc') {
      song.oct = 0;
      spans(song);
      for (const b of song.bars)
        for (const n of b.notes) {
          n.held = 0;
          if (!n.r) {
            n.snd = n.m = 60;
            n.a = 0;
            n.fg = '';
            if (!n.h) n.h = [[n.o * 7 + LET.indexOf(n.s) - (b.clef === 'F' ? 18 : 30), 0]];
            n.k = n.h.map(h => h[2] || drum(h[0], h[1], set.inst));
          }
        }
      return song;
    }
    derive(song);
    spans(song);
    song.reed = INST[set.inst].sys || '';
    const I = INST[set.inst],
      { oct, tr } = shift(song, set);
    song.oct = oct;
    const run = [];
    song.bars.forEach(b =>
      b.notes.forEach(n => {
        if (n.r) return;
        n.snd = n.m + tr(b) + 12 * oct + (set.ks || 0);
        n.fg = null;
        run.push(n);
      }),
    );
    const own = n => n.f && n.f[I.kind];
    let last = null;
    run.forEach(n => {
      if (n.held && last !== undefined && n.held) n.fg = last;
      else if (own(n)) n.fg = own(n);
      else if (I.kind === 'valve') n.fg = valves(n.snd, I);
      else if (I.kind === 'keys') n.fg = reed(n.snd, I);
      else if (I.kind !== 'slide') n.fg = '';
      else {
        const P = slides(n.snd, I.base);
        n.fg = P.length ? String(P[0]) : null;
      }
      last = n.fg;
    });
    /* a slide trombone can be read with valve fingerings too: the same notes, other numbers. The slide itself still goes by position */
    if (I.kind === 'slide') {
      let was = null;
      run.forEach(n => {
        n.sl = n.fg;
        if (slideAs !== 'valve') return;
        const P = slides(n.snd, I.base);
        n.fg = n.held ? was : (n.f && n.f.valve) || valves(n.snd, I) || (P.length ? V[P[0] - 1] : null);
        was = n.fg;
        /* the slide goes to the place that has this name, where the note is found as well */
        if (V.includes(n.fg)) n.sl = String(V.indexOf(n.fg) + 1);
      });
    }
    return song;
  }
  let slideAs = 'pos';
  /* what the numbers under the notes mean for this instrument: slide positions or valves */
  const numbers = inst => (INST[inst].kind === 'slide' && slideAs === 'valve' ? 'valve' : INST[inst].kind);
  const choices = (n, inst) => {
    const k = numbers(inst);
    return k === 'slide' ? ['1', '2', '3', '4', '5', '6', '7'] : k === 'valve' ? V.slice() : [];
  };
  /* ---- the part as the chosen instrument reads it: clef, key and note names ---- */
  const STEPS = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6],
    FIFTHS = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5];
  function readsIn(song, set) {
    if (INST[set.inst].kind === 'perc') return '';
    const I = INST[set.inst];
    return set.read && set.read !== 'auto' && !I.home ? set.read : I.home || '';
  }
  function view(song, set) {
    if (INST[set.inst].kind === 'perc') return Object.assign({}, song, { perc: 1 });
    const I = INST[set.inst],
      want = readsIn(song, set),
      { tr } = shift(song, set),
      oct = song.oct || 0;
    let same = true;
    const bars = song.bars.map(b => {
      const cl = set.conc ? (I.tc < -9 ? 'F' : I.home || b.clef) : want || (b.clef === 'G' ? 'G' : b.clef),
        D = tr(b) + 12 * oct + (set.ks || 0) - (cl === 'G' && !set.conc ? I.tc : 0);
      if (D === 0 && cl === b.clef) return b;
      same = false;
      const pc = ((D % 12) + 12) % 12,
        ov = Math.floor(D / 12);
      let st = STEPS[pc] + 7 * ov,
        k = b.key + FIFTHS[pc];
      if (k > 6) {
        k -= 12;
        st += 1;
      } else if (k < -6) {
        k += 12;
        st -= 1;
      }
      return Object.assign({}, b, {
        clef: cl,
        key: k,
        /* how far the player's page is from the notes as kept: in semitones and in steps */
        vD: D,
        vst: st,
        notes: b.notes.map(n => {
          if (n.r) return n;
          const mv = (s, o) => {
            const d = o * 7 + LET.indexOf(s) + st;
            return { s: LET[((d % 7) + 7) % 7], o: Math.floor(d / 7) };
          };
          let p = mv(n.s, n.o),
            al = n.m + D - (12 * (p.o + 1) + SEMI[p.s]);
          /* three sharps or flats on one note do not exist: take the plain name of the same key */ if (
            Math.abs(al) > 2
          ) {
            const m = n.m + D,
              up = k >= 0;
            for (const s of LET) {
              const o = Math.floor(m / 12) - 1,
                a = m - (12 * (o + 1) + SEMI[s]);
              if (a === 0 || a === (up ? 1 : -1)) {
                p = { s, o };
                al = a;
                if (!a) break;
              }
            }
          }
          const q = Object.assign({}, n, p, { want: al });
          if (n.acc !== undefined) q.acc = al;
          if (n.gr) q.gr = n.gr.map(g => Object.assign({}, g, mv(g.s, g.o), { acc: undefined }));
          return q;
        }),
      });
    });
    if (same) return song;
    const v = Object.assign({}, song, { bars });
    derive(v);
    let fix = false;
    for (const b of bars)
      for (const n of b.notes)
        if (!n.r && n.want !== undefined && n.a !== n.want) {
          n.acc = n.want;
          fix = true;
        }
    if (fix) derive(v);
    return v;
  }
  /* one line that tells the player what they are reading */
  function describe(song, set) {
    const I = INST[set.inst];
    if (I.kind === 'slide')
      return slideAs === 'valve' ? 'Valve fingerings on the slide trombone' : 'Standard slide positions';
    if (I.kind === 'keys')
      return {
        sax: 'Standard saxophone fingerings',
        clar: 'Boehm clarinet fingerings',
        flute: 'Standard flute fingerings',
      }[I.sys];
    if (I.kind === 'none') return 'Note names only';
    if (I.kind === 'perc') return 'Each drum lights as it is struck';
    if (set.inst === 'fhorn') return 'Treble clef for F instrument: C open, F 1';
    const v = view(song, set).bars.find(b => b.notes.some(n => !n.r)) || song.bars[0];
    const eb = I.base % 12 === 3;
    return v.clef === 'G'
      ? 'Treble clef for ' + (eb ? 'E♭' : 'B♭') + ' instrument: C open, F 1'
      : eb
        ? 'Bass clef, concert pitch: E♭ and B♭ open'
        : 'Bass clef, concert pitch: B♭ and F open';
  }
  /* groups of tied notes share one printed fingering */
  function chains(song) {
    const out = [];
    let c = null;
    song.bars.forEach((b, i) =>
      b.notes.forEach((n, j) => {
        if (n.r) {
          c = null;
          return;
        }
        if (n.held && c) c.push([i, j]);
        else out.push((c = [[i, j]]));
      }),
    );
    return out;
  }
  const label = (f, tight) =>
    f === null || f === undefined
      ? '–'
      : f.slice(0, 2) === 'k:'
        ? f.length < 3
          ? 'Open'
          : f
              .slice(2)
              .replace(/\b[sap](?=[A-G])/g, '')
              .replace('O', 'Octave')
              .replace('T', 'Thumb')
              .replace('R ', 'Register ')
        : f.length > 1 && !tight
          ? f.split('').join('-')
          : f;

  /* ---- playing order: repeats, endings, D.C., D.S., Fine and Coda ---- */
  /* the times an ending is played, and how it is written */
  const passes = b => (b.vs && b.vs.length ? b.vs : [b.volta]),
    endName = b => {
      const L = passes(b);
      return L.length > 2 && L[L.length - 1] - L[0] === L.length - 1
        ? `${L[0]}.–${L[L.length - 1]}.`
        : L.map(v => v + '.').join(' ');
    };
  function order(song) {
    const B = song.bars,
      out = [],
      done = new Set();
    let start = 0,
      pass = 1,
      inV = false,
      guard = 0;
    /* all the endings that stand side by side with this bar */
    const group = i => {
      let a = i,
        z = i;
      while (a > 0 && B[a - 1].volta) a--;
      while (B[z + 1] && B[z + 1].volta) z++;
      const s = new Set();
      for (let q = a; q <= z; q++) passes(B[q]).forEach(v => s.add(v));
      return [...s].sort((a, b) => a - b);
    };
    /* which time round comes next at this repeat sign; 0 when the music goes on */
    const again = i => {
      const b = B[i];
      if (!b.volta) return pass < (b.times || 2) ? pass + 1 : 0;
      const G = group(i),
        nx = G.find(v => v > pass);
      if (nx) return nx;
      return G.length === passes(b).length && pass === G[G.length - 1] ? pass + 1 : 0;
    };
    for (let i = 0; i < B.length && guard++ < 4000;) {
      const b = B[i];
      /* after a repeat, the next one goes back to here when it has no sign of its own */ if (
        i &&
        B[i - 1].re &&
        done.has(i - 1) &&
        pass > 1 &&
        !b.volta &&
        start < i
      ) {
        start = i;
        pass = 1;
      }
      if (b.rs && start !== i) {
        start = i;
        pass = 1;
      }
      if (inV && !b.volta && pass > 1) {
        start = i;
        pass = 1;
      }
      inV = !!b.volta;
      if (b.volta && !passes(b).includes(pass)) {
        i++;
        continue;
      }
      out.push(i);
      if (b.re && !done.has(i)) {
        const nx = again(i);
        if (nx) {
          if ((!b.volta && nx >= (b.times || 2)) || (b.volta && !passes(b).some(v => v >= nx))) done.add(i);
          pass = nx;
          i = start;
          inV = false;
          continue;
        }
        done.add(i);
      }
      if (b.jump) {
        let j = 0;
        if (b.jump === 'DS')
          for (let q = i; q >= 0; q--)
            if (B[q].segno) {
              j = q;
              break;
            }
        let coda = -1;
        for (let q = B.length - 1; q > 0; q--)
          if (B[q].coda) {
            coda = q;
            break;
          }
        const last = v => {
          let q = v;
          while (B[q] && B[q].volta) q++;
          return !(B[q - 1] && Math.max(...passes(B[q - 1])) > Math.max(...passes(B[v])));
        };
        let gone = false;
        for (; j < B.length && guard++ < 4000;) {
          const c = B[j];
          if (!gone && c.volta && !last(j)) {
            j++;
            continue;
          }
          out.push(j);
          if (!gone && c.fine && b.al !== 'coda') break;
          if (!gone && coda > 0 && b.al !== 'fine' && (c.tocoda || j === i)) {
            gone = true;
            j = coda;
            continue;
          }
          if (!gone && j === i) break;
          j++;
        }
        break;
      }
      i++;
    }
    return out;
  }

  /* ---- expression ---- */
  const LEVEL = {
      pppppp: -24,
      ppppp: -23,
      pppp: -22,
      ppp: -20,
      pp: -16,
      p: -12,
      mp: -8.5,
      mf: -5.5,
      f: -2.5,
      ff: 0,
      fff: 1.5,
      ffff: 2,
      fffff: 2,
      ffffff: 2,
      pf: -4,
    },
    HIT = { sf: 5, fz: 5, rf: 4, rfz: 4, sfz: 6, sffz: 7, sfp: 6, sfpp: 6, sfzp: 6, fp: 6 };
  const hasDyn = song => song.bars.some(b => b.notes.some(n => n.dyn || n.hp));
  /* which slurs and hairpins are still open when a note starts: used for drawing across lines */
  function spans(song) {
    let sl = 0,
      hp = '';
    /* a slur belongs to the nearest end after it. One whose end was never read stops on its own line instead of running through the rest of the song */ const open =
        [],
      lone = new Map();
    for (const b of song.bars)
      for (const n of b.notes) {
        for (let q = 0; q < (n.se || 0); q++) open.pop();
        for (let q = 0; q < (n.ss || 0); q++) open.push(n);
      }
    for (const n of open) lone.set(n, (lone.get(n) || 0) + 1);
    for (const b of song.bars)
      for (const n of b.notes) {
        n.si = sl;
        if (n.hpe || n.hp || (n.dyn && hp)) {
          n.hi = hp;
          hp = n.hp || '';
        } else n.hi = hp;
        n.ho = hp;
        sl = Math.max(0, sl - (n.se || 0)) + (n.ss || 0) - (lone.get(n) || 0);
        n.so = sl;
      }
    return song;
  }
  /* volume, speed and note style along the timeline */
  function express(song, T, on, any) {
    const E = T.ev,
      bar = k => barLen(song.bars[E[k].i]);
    let cur = on && (any || hasDyn(song)) ? LEVEL.mf : 0,
      name = '';
    const pts = [[0, cur]];
    const add = (t, v) => pts.push([t, v]);
    let hp = null;
    const step = (t, v) => {
      add(t, cur);
      cur = v;
      add(t, v);
    };
    if (on)
      for (let k = 0; k < E.length; k++) {
        const e = E[k],
          n = e.n;
        if (hp && k === hp.end) {
          cur = hp.to;
          add(e.t, cur);
          hp = null;
        }
        if (n.dyn) {
          if (hp) {
            cur = hp.from + ((hp.to - hp.from) * (e.t - hp.t)) / Math.max(1, hp.t1 - hp.t);
            hp = null;
          }
          if (HIT[n.dyn]) {
            e.hit = HIT[n.dyn];
            if (/p$/.test(n.dyn)) step(e.t, n.dyn === 'sfpp' ? LEVEL.pp : LEVEL.p);
          } else step(e.t, LEVEL[n.dyn]);
          name = /^s?f+z?p+$/.test(n.dyn) ? 'p' : HIT[n.dyn] ? name : n.dyn;
        }
        if (n.hp) {
          if (hp) {
            cur = hp.from + ((hp.to - hp.from) * (e.t - hp.t)) / Math.max(1, hp.t1 - hp.t);
          }
          const max = e.t + (n.hpt ? 4 : 3) * bar(k);
          let z = k + 1;
          while (z < E.length && !E[z].n.hpe && !E[z].n.dyn && !E[z].n.hp && (n.hpt || true) && E[z].t < max)
            z++;
          const up = n.hp === '<';
          let to = cur + (up ? 6 : -6);
          for (let q = z; q < Math.min(E.length, z + 2); q++)
            if (E[q].n.dyn && LEVEL[E[q].n.dyn] !== undefined) {
              const v = LEVEL[E[q].n.dyn];
              if (up ? v > cur : v < cur) to = v;
              break;
            }
          to = Math.max(-20, Math.min(1.5, to));
          add(e.t, cur);
          hp = { t: e.t, t1: z < E.length ? E[z].t : T.total, from: cur, to, end: z, up };
          add(hp.t1, to);
        }
        e.dn = name;
        e.dg = hp ? (hp.up ? 'getting louder' : 'getting softer') : '';
      }
    pts.sort((a, b) => a[0] - b[0]);
    T.level = t => {
      let a = 0,
        b = pts.length - 1;
      while (a < b) {
        const m = (a + b + 1) >> 1;
        if (pts[m][0] <= t + 1e-6) a = m;
        else b = m - 1;
      }
      const p = pts[a],
        q = pts[a + 1];
      return !q || q[0] - p[0] < 1e-6 ? p[1] : p[1] + (q[1] - p[1]) * Math.min(1, (t - p[0]) / (q[0] - p[0]));
    };
    // speed: W turns ticks into even-tempo ticks
    let q = song.tempo || 100,
      base = q,
      sp = 1,
      rm = null;
    const w = [0];
    E.forEach((e, k) => {
      const n = e.n;
      if (on) {
        if (rm && e.t >= rm.t1 - 0.01) {
          sp = rm.back ? 1 : rm.to;
          rm = null;
        }
        if (typeof n.tmp === 'number') {
          q = n.tmp;
          sp = 1;
          rm = null;
        } else if (n.tmp === 'atempo') {
          sp = 1;
          rm = null;
        } else if (n.tmp === 'rit' || n.tmp === 'accel') {
          const L = bar(k);
          let t1 = e.t + 2 * L,
            nx = null;
          for (let z = k + 1; z < E.length; z++)
            if (E[z].n.tmp) {
              nx = E[z].t;
              break;
            }
          if (nx !== null && nx <= e.t + 8 * L) t1 = Math.min(nx, e.t + 3 * L);
          t1 = Math.min(t1, T.total);
          rm = {
            t: e.t,
            t1,
            from: sp,
            to: sp * (n.tmp === 'rit' ? 0.7 : 1.28),
            back: !(nx !== null && nx <= e.t + 8 * L) && t1 < T.total - 0.01,
          };
        }
      }
      let s = rm
        ? rm.from + (rm.to - rm.from) * Math.min(1, (e.t + e.d / 2 - rm.t) / Math.max(1, rm.t1 - rm.t))
        : sp;
      let r = base / (q * s);
      if (on && n.ferm) r *= 1.9;
      e.rate = r;
      w.push(w[k] + e.d * r);
    });
    const at = (arr, v) => {
      let a = 0,
        b = arr.length - 1;
      while (a < b) {
        const m = (a + b + 1) >> 1;
        if (arr[m] <= v) a = m;
        else b = m - 1;
      }
      return a;
    };
    const ts = E.map(e => e.t);
    ts.push(T.total);
    T.W = t => {
      const k = Math.min(E.length - 1, at(ts, t));
      return w[k] + (t - ts[k]) * E[k].rate;
    };
    T.T = v => {
      const k = Math.min(E.length - 1, at(w, v));
      return ts[k] + (v - w[k]) / E[k].rate;
    };
    // style: length, joined to the next note, joined from the last one
    let open = 0,
      style = '';
    if (on)
      for (const e of E) {
        const n = e.n;
        if (n.style) style = n.style;
        const was = open;
        open = Math.max(0, open - (n.se || 0)) + (n.ss || 0);
        const h = e.head;
        if (!e.cont) {
          h.dotted = n.dotted;
          h.art = n.art || (style === 'stacc' ? 'stac' : '');
          h.leg = (was > 0 || style === 'legato') && !!h.after;
        }
        h.link = open > 0 || style === 'legato';
        h.br = n.breath;
        const nx = E[E.indexOf(e) + 1];
        if (nx) nx.head.after = !n.r && !n.breath;
      }
    return T;
  }
  /* con: the shared bar order, bar lengths and clock when several parts play together */
  function timeline(song, flat, follow = true, con) {
    const ev = [],
      bars = [];
    let t = 0;
    const seq = con ? con.seq : flat ? song.bars.map((_, i) => i) : order(song);
    let prev = null;
    seq.forEach((i, k) => {
      const b = song.bars[i],
        L = con ? con.lens[i] : barSum(b);
      bars.push({ t, i, L });
      const end = t + L;
      let p = t;
      if (b)
        b.notes.forEach((n, j) => {
          let d = n.full ? L : noteLen(b, n);
          if (p >= end - 0.01) return;
          if (p + d > end + 0.01) d = end - p;
          const e = { t: p, d, i, j, n, k, m: n.r ? null : n.snd };
          if (n.held && prev && prev.n.tie && prev.m === e.m && Math.abs(prev.t + prev.d - p) < 0.02) {
            prev.head.sd += d;
            e.head = prev.head;
            e.cont = 1;
          } else {
            e.head = e;
            e.sd = d;
          }
          ev.push(e);
          prev = n.r ? null : e;
          p += d;
        });
      t = end;
    });
    if (!ev.length)
      ev.push({ t: 0, d: t || 96, i: 0, j: 0, n: { r: 1, b: 1, full: 1 }, k: 0, m: null, sd: t || 96 });
    ev.forEach(e => {
      if (!e.head) e.head = e;
    });
    const T = express(song, { ev, bars, total: t }, follow, con && con.dyn);
    if (con) {
      T.W = con.T.W;
      T.T = con.T.T;
    }
    return T;
  }
  /* ---- several parts together ---- */
  const mode = l => {
    const c = new Map();
    l.forEach(v => c.set(v, (c.get(v) || 0) + 1));
    return [...c].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
  };
  /* a bar line in mid bar, as hymns have at the end of a line: the parts agree, or two short bars make a whole one */
  const agree = (ref, i, L, full) => {
    const on = ref.filter(s => !s.bars[i].notes.every(n => n.r) && !s.bars[i].notes.some(n => n.warn)),
      hit = on.filter(s => Math.abs(barSum(s.bars[i]) - L) < 0.01);
    return (
      (on.length > 1 && hit.length === on.length) ||
      hit.some(s => [i - 1, i + 1].some(k => s.bars[k] && Math.abs(barSum(s.bars[k]) + L - full) < 0.01))
    );
  };
  /* one part to lead the others: repeats, jumps, tempo marks and pauses from any part count for all */
  function conduct(songs, flat, follow) {
    const N = mode(songs.map(s => s.bars.length)),
      ref = songs.filter(s => s.bars.length === N),
      bars = [],
      lens = [];
    const FL = ['rs', 're', 'volta', 'vs', 'times', 'segno', 'coda', 'tocoda', 'fine', 'jump', 'al'];
    for (let i = 0; i < N; i++) {
      const B = ref.map(s => s.bars[i]),
        full = barLen(B[0]);
      let L = mode(B.map(b => (b.notes.some(n => n.full) ? full : Math.round(barSum(b) * 100) / 100)));
      if (
        L > full * 1.01 ||
        (L < full * 0.99 &&
          i > 0 &&
          i < N - 1 &&
          !B.some(b => b.re || b.rs || b.volta) &&
          !agree(ref, i, L, full))
      )
        L = full;
      if (L <= 0) L = full;
      lens.push(L);
      const c = {
        time: mode(B.map(b => b.time.join('/')))
          .split('/')
          .map(Number),
        key: B[0].key,
        clef: 'G',
        notes: [],
      };
      for (const f of FL) {
        const b = B.find(b => b[f]);
        if (b) c[f] = b[f];
      }
      const at = new Map([[0, {}]]);
      for (const b of B) {
        let t = 0;
        for (const n of b.notes) {
          const k = Math.round(t * 100) / 100;
          if (k < L - 0.01) {
            const o = at.get(k) || {};
            if (n.tmp && !o.tmp) o.tmp = n.tmp;
            if (n.ferm) o.ferm = 1;
            at.set(k, o);
          }
          t += n.full ? L : len(n);
        }
      }
      const T = [...at.keys()].sort((a, b) => a - b);
      T.forEach((t, q) =>
        c.notes.push(Object.assign({ r: 1, b: 4, dots: 0, d: (T[q + 1] ?? L) - t }, at.get(t))),
      );
      bars.push(c);
    }
    const tempo = (songs.find(s => s.tempo) || {}).tempo || 100,
      cond = { bars, tempo };
    const T = timeline(cond, flat, follow);
    return { cond, lens, seq: T.bars.map(b => b.i), T, N, dyn: songs.some(hasDyn), tempo };
  }
  /* a full score may be written at concert pitch throughout: the reading where the parts share one key wins */
  function settleKeys(songs) {
    const k = s => {
      const b = s.bars.find(b => b.notes.some(n => !n.r)) || s.bars[0];
      return b;
    };
    songs = songs.filter(s => !s.perc && !(s.inst && INST[s.inst] && INST[s.inst].kind === 'perc'));
    const G = songs.filter(
      s =>
        typeof s.srcTr !== 'number' && k(s).clef === 'G' && INST[s.src === 'anytrombone' ? 'valve' : s.src],
    );
    if (!G.length || songs.length < 2) return;
    const wrap = v => ((((v + 6) % 12) + 12) % 12) - 6;
    const fixed = songs
      .filter(s => !G.includes(s))
      .map(s => {
        const b = k(s);
        return typeof s.srcTr === 'number' ? wrap(b.key + FIFTHS[((s.srcTr % 12) + 12) % 12]) : b.key;
      });
    const agree = l => Math.max(...l.map(v => l.filter(x => x === v).length));
    const tr = agree(fixed.concat(G.map(s => wrap(k(s).key + FIFTHS[((INST[s.src].tc % 12) + 12) % 12])))),
      co = agree(fixed.concat(G.map(s => wrap(k(s).key))));
    if (co > tr) G.forEach(s => (s.concert = 1));
    return co > tr;
  }

  /* ---- MusicXML ---- */
  async function unzip(buf) {
    const d = new DataView(buf),
      u = new Uint8Array(buf),
      files = {};
    let e = buf.byteLength - 22;
    while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw Error('zip');
    let p = d.getUint32(e + 16, true);
    const n = d.getUint16(e + 10, true);
    for (let i = 0; i < n; i++) {
      const m = d.getUint16(p + 10, true),
        cs = d.getUint32(p + 20, true),
        nl = d.getUint16(p + 28, true),
        xl = d.getUint16(p + 30, true),
        cl = d.getUint16(p + 32, true),
        o = d.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl));
      const s = o + 30 + d.getUint16(o + 26, true) + d.getUint16(o + 28, true);
      const raw = u.slice(s, s + cs);
      if (/\.(xml|musicxml)$/i.test(name))
        files[name] =
          m === 0
            ? raw
            : new Uint8Array(
                await new Response(
                  new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')),
                ).arrayBuffer(),
              );
      p += 46 + nl + xl + cl;
    }
    return files;
  }
  const dec = u =>
    new TextDecoder(
      u[0] === 0xff && u[1] === 0xfe ? 'utf-16le' : u[0] === 0xfe && u[1] === 0xff ? 'utf-16be' : 'utf-8',
    ).decode(u);
  const xmlSeen = new WeakMap();
  /* a drum part: every voice and chord is gathered into strokes. GM: the usual drum numbers */
  const GM = {
    35: 'bd',
    36: 'bd',
    37: 'rim',
    38: 'sn',
    39: 'cl',
    40: 'sn',
    41: 'ft',
    43: 'ft',
    45: 'mt',
    47: 'mt',
    48: 'ht',
    50: 'ht',
    42: 'hh',
    44: 'hp',
    46: 'ho',
    49: 'cr',
    52: 'cr',
    55: 'cr',
    57: 'cr',
    51: 'rd',
    53: 'rd',
    59: 'rd',
    54: 'tb',
    80: 'tr',
    81: 'tr',
    56: 'cb',
  };
  function xmlDrums(P, doc, song, inst) {
    const T = (e, s) => {
      const x = e && e.querySelector(s);
      return x ? x.textContent.trim() : '';
    };
    const gm = {};
    for (const m of doc.querySelectorAll('midi-instrument'))
      gm[m.getAttribute('id')] = GM[+T(m, 'midi-unpitched') - 1];
    let div = 1,
      k = 0;
    for (const M of [...P.children].filter(x => x.tagName === 'measure')) {
      const b = song.bars[k++];
      if (!b) break;
      let pos = 0,
        last = 0;
      const ev = [];
      const L = barLen(b);
      let pend = {};
      for (const e of M.children) {
        if (e.tagName === 'attributes') {
          const d = T(e, 'divisions');
          if (d) div = +d;
        } else if (e.tagName === 'backup') pos -= (+T(e, 'duration') / div) * Q;
        else if (e.tagName === 'forward') pos += (+T(e, 'duration') / div) * Q;
        else if (e.tagName === 'direction') {
          const d = e.querySelector('dynamics');
          if (d && d.firstElementChild) pend.dyn = d.firstElementChild.tagName;
        } else if (e.tagName === 'note') {
          if (e.querySelector('grace')) continue;
          const ch = !!e.querySelector('chord'),
            d = (+T(e, 'duration') / div) * Q,
            t = ch ? last : pos;
          if (!ch) {
            last = pos;
            pos += d;
          }
          if (e.querySelector('rest')) {
            ev.push({ t, h: [] });
            continue;
          }
          const st = T(e, 'display-step') || T(e, 'step') || 'B',
            oc = +(T(e, 'display-octave') || T(e, 'octave') || 4),
            id = e.querySelector('instrument'),
            x = /x|cross|circle/.test(T(e, 'notehead')) ? 1 : 0,
            p = oc * 7 + LET.indexOf(st) - 30;
          ev.push(
            Object.assign(
              { t, h: [[p, x, (id && gm[id.getAttribute('id')]) || undefined]] },
              e.querySelector('accent') ? { art: 'acc' } : {},
              pend,
            ),
          );
          pend = {};
        }
      }
      const keep = b.notes.find(n => n.tmp || n.ferm);
      b.notes = strokes(
        ev,
        Math.max(...ev.map(e => e.t), 0) < L - 0.01
          ? Math.min(L, Math.max(pos, 1) > L - 0.5 ? L : pos || L)
          : L,
      );
      b.clef = 'P';
      b.key = 0;
      if (keep && keep.tmp) b.notes[0].tmp = keep.tmp;
    }
    song.perc = 1;
    song.concert = 1;
    delete song.srcTr;
    return song;
  }
  async function readXml(buf, part = 0, sel = {}) {
    const ST = sel.staff || '1',
      W = sel.v === 'v1' ? 0 : sel.v === 'v2' ? 1 : -1;
    let u = new Uint8Array(buf),
      txt;
    if (u[0] === 0x50 && u[1] === 0x4b) {
      const f = await unzip(buf);
      const c = f['META-INF/container.xml'];
      const nm = c && (dec(c).match(/full-path="([^"]+\.(?:xml|musicxml))"/i) || [])[1];
      txt = dec(f[nm] || f[Object.keys(f).find(k => !/META-INF/.test(k))]);
    } else txt = dec(u);
    const doc = xmlSeen.get(buf) || new DOMParser().parseFromString(txt, 'application/xml');
    xmlSeen.set(buf, doc);
    if (doc.querySelector('parsererror') || !doc.querySelector('score-partwise'))
      throw Error('This file is not a MusicXML score.');
    const T = (e, s) => {
      const x = e && e.querySelector(s);
      return x ? x.textContent.trim() : '';
    };
    const parts = [...doc.querySelectorAll('score-partwise > part')],
      P = parts[Math.min(part, parts.length - 1)];
    const names = [...doc.querySelectorAll('score-part')].map(p => T(p, 'part-name') || 'Part');
    const nm = names[part] || '';
    const codas = [];
    const song = {
      v: 4,
      part,
      title:
        T(doc, 'work-title') ||
        T(doc, 'movement-title') ||
        (doc.querySelector('credit-words') || {}).textContent ||
        'Untitled',
      tempo: null,
      bars: [],
      sys: [],
      pages: [],
      parts: parts.length,
      partNames: names,
      notes: [],
    };
    let grace = [],
      pend = {},
      segno = 0,
      coda = 0;
    const dynName = d => {
      const x = d && d.firstElementChild;
      return x ? (x.tagName === 'other-dynamics' ? x.textContent.trim() : x.tagName) : '';
    };
    let div = 1,
      time = [4, 4],
      key = 0,
      clef = 'G',
      tieA = null,
      chrom = 0,
      octs = 0,
      volta = 0,
      vlist = null;
    const stavesIn = new Set(['1']);
    let nb = 0,
      tb = 0;
    for (const M of P.children) {
      if (M.tagName !== 'measure') continue;
      const b = { time, key, clef, notes: [] };
      let voice = null,
        pos = 0,
        end = 0;
      const st = {};
      const vs = {};
      let ch = 0,
        ev = 0;
      for (const e of M.children)
        if (e.tagName === 'note' && !e.querySelector('grace')) {
          const f = T(e, 'staff') || '1';
          stavesIn.add(f);
          if (f !== ST || (e.querySelector('rest') && e.getAttribute('print-object') === 'no')) continue;
          const v = T(e, 'voice') || '1';
          vs[v] = (vs[v] || 0) + (e.querySelector('rest') ? 0 : 1);
          if (e.querySelector('chord')) ch++;
          else ev++;
        }
      const VS = Object.keys(vs).sort((a, b) => a - b),
        own = VS.filter(v => vs[v]);
      if (ev && own.length) {
        nb++;
        if (own.length > 1 || ch >= ev * 0.45) tb++;
      }
      if (VS.length)
        voice =
          W >= 0 && VS.length > 1 ? VS[Math.min(W, VS.length - 1)] : own.length && W < 0 ? own[0] : VS[0];
      if (volta) {
        b.volta = volta;
        if (vlist) b.vs = vlist;
      }
      for (const e of M.children) {
        if (e.tagName === 'attributes') {
          const d = T(e, 'divisions');
          if (d) div = +d;
          const f = T(e, 'fifths');
          if (f !== '') key = +f;
          const q = e.querySelector('time');
          if (q)
            time = [
              +T(q, 'beats')
                .split('+')
                .reduce((a, x) => a + +x, 0),
              +T(q, 'beat-type'),
            ];
          const c = [...e.querySelectorAll('clef')].find(c => (c.getAttribute('number') || '1') === ST);
          if (c) {
            const s = T(c, 'sign'),
              l = T(c, 'line');
            clef = s === 'F' ? 'F' : s === 'C' ? (l === '3' ? 'C3' : 'C4') : 'G';
          }
          const tr = e.querySelector('transpose');
          if (tr) {
            chrom = +T(tr, 'chromatic') || 0;
            octs = +T(tr, 'octave-change') || 0;
          }
          if (!b.notes.length) {
            b.time = time;
            b.key = key;
            b.clef = clef;
          }
        } else if (e.tagName === 'barline') {
          const r = e.querySelector('repeat'),
            v = e.querySelector('ending');
          if (r) {
            if (r.getAttribute('direction') === 'forward') b.rs = 1;
            else {
              b.re = 1;
              const n = +r.getAttribute('times');
              if (n > 2 && n < 20) b.times = n;
            }
          }
          if (v) {
            if (v.getAttribute('type') === 'start') {
              const L = [
                ...new Set(
                  (v.getAttribute('number') || '1')
                    .split(/[^0-9]+/)
                    .map(Number)
                    .filter(Boolean),
                ),
              ].sort((a, b) => a - b);
              volta = L[0] || 1;
              vlist = L.length > 1 ? L : null;
              b.volta = volta;
              if (vlist) b.vs = vlist;
            } else volta = 0;
          }
        } else if (e.tagName === 'direction' || e.tagName === 'sound') {
          const sf = T(e, 'staff');
          if (sf && sf !== ST && e.querySelector('dynamics,wedge')) continue;
          const snd = e.tagName === 'sound' ? e : e.querySelector('sound');
          let t = +((snd && snd.getAttribute('tempo')) || 0);
          if (!t && T(e, 'per-minute')) {
            t =
              parseFloat(T(e, 'per-minute')) *
              ({ half: 2, eighth: 0.5, whole: 4 }[T(e, 'beat-unit')] || 1) *
              (e.querySelector('beat-unit-dot') ? 1.5 : 1);
          }
          if (t) {
            if (!song.tempo && !song.bars.length && !b.notes.length) song.tempo = Math.round(t);
            else if (Math.round(t) !== (b.lastT || 0)) pend.tmp = Math.round(t);
          }
          const d = dynName(e.querySelector('dynamics'));
          if (d) pend.dyn = d;
          for (const w of e.querySelectorAll('wedge')) {
            const y = w.getAttribute('type');
            if (y === 'stop') pend.hpe = 1;
            else if (y !== 'continue') pend.hp = y === 'crescendo' ? '<' : '>';
          }
          if (e.querySelector('segno')) b.segno = 1;
          if (e.querySelector('coda')) {
            codas.push(song.bars.length + (b.notes.length ? 1 : 0));
          }
          for (const x of e.querySelectorAll('words')) {
            const w = x.textContent;
            if (/\bD\.? ?[CS]\.?|da capo|dal segno/i.test(w)) {
              b.jump = /D\.? ?S|dal segno/i.test(w) ? 'DS' : 'DC';
              b.al = /al fine/i.test(w) ? 'fine' : /coda/i.test(w) ? 'coda' : null;
            } else if (/to coda/i.test(w)) b.tocoda = 1;
            else if (/^\s*fine/i.test(w)) b.fine = 1;
            else if (/^\s*coda/i.test(w)) b.coda = 1;
            else if (/\bdecresc|\bdim/i.test(w)) {
              pend.hp = '>';
              pend.hpt = 1;
            } else if (/\bcresc/i.test(w)) {
              pend.hp = '<';
              pend.hpt = 1;
            } else if (/\brit|\brall/i.test(w)) pend.tmp = 'rit';
            else if (/\baccel/i.test(w)) pend.tmp = 'accel';
            else if (/a tempo/i.test(w)) pend.tmp = 'atempo';
            else if (/\blegato/i.test(w)) pend.style = 'legato';
            else if (/\bstacc/i.test(w)) pend.style = 'stacc';
          }
        } else if (e.tagName === 'backup') pos -= (+T(e, 'duration') / div) * Q;
        else if (e.tagName === 'forward') pos += (+T(e, 'duration') / div) * Q;
        else if (e.tagName === 'note') {
          if (e.querySelector('grace')) {
            if ((T(e, 'staff') || '1') !== ST) continue;
            if (e.querySelector('pitch') && !e.querySelector('chord'))
              grace.push({ s: T(e, 'step'), o: +T(e, 'octave'), acc: Math.round(+T(e, 'alter') || 0) });
            continue;
          }
          const v = T(e, 'voice') || '1',
            sf = T(e, 'staff') || '1',
            at = pos;
          if (!e.querySelector('chord')) pos += (+T(e, 'duration') / div) * Q;
          if (v !== voice || sf !== ST) continue;
          if (!e.querySelector('chord')) {
            for (let g = at - end; g > 0.9;) {
              const k = [96, 48, 24, 12, 6, 3].find(k => k <= g + 0.01) || g;
              b.notes.push({ r: 1, b: 96 / k, dots: 0 });
              g -= k;
            }
            end = pos;
          }
          const chord = !!e.querySelector('chord'),
            dur = (+T(e, 'duration') / div) * Q;
          const ty = { whole: 1, half: 2, quarter: 4, eighth: 8, '16th': 16, '32nd': 32, '64th': 64 }[
            T(e, 'type')
          ];
          const n = { dots: e.querySelectorAll('dot').length };
          const rest = e.querySelector('rest') || e.querySelector('unpitched');
          if (e.querySelector('unpitched')) song.perc = 1;
          if (ty) n.b = ty;
          else {
            n.b = 1;
            let r = 96;
            while (r > dur + 0.01 && n.b < 32) {
              n.b *= 2;
              r /= 2;
            }
            if (Math.abs(dur - r * 1.5) < 0.01) n.dots = 1;
          }
          if (rest && (rest.getAttribute('measure') === 'yes' || (!ty && Math.abs(dur - barLen(b)) < 0.01))) {
            n.r = 1;
            n.full = 1;
            n.b = 1;
            n.dots = 0;
          } else if (rest) n.r = 1;
          if (e.querySelector('time-modification')) {
            const a = +T(e, 'actual-notes'),
              z = +T(e, 'normal-notes');
            if (a && z && a !== z) n.t = a === 3 && z === 2 ? 1 : [a, z];
          }
          if (e.querySelector('trill-mark') && !rest) n.trill = 1;
          const tr = e.querySelector('tremolo');
          if (tr && !rest && !/start|stop|unmeasured/.test(tr.getAttribute('type') || ''))
            n.trem = Math.min(5, Math.max(0, Math.round(+tr.textContent || 0))) || undefined;
          if (!chord && !rest && grace.length) {
            n.gr = grace;
          }
          if (!chord) grace = [];
          if (!n.r) {
            n.s = T(e, 'step');
            n.o = +T(e, 'octave');
            n.al = Math.round(+T(e, 'alter') || 0);
            if ([...e.children].some(x => x.tagName === 'tie' && x.getAttribute('type') === 'start'))
              n.tie = 1;
          }
          if (!chord) {
            Object.assign(n, pend);
            pend = {};
          }
          const q = x => e.querySelector('notations ' + x);
          if (!n.r && !chord) {
            if (q('strong-accent')) n.art = 'marc';
            else if (q('accent')) n.art = 'acc';
            else if (q('detached-legato') || (q('tenuto') && q('staccato'))) n.art = 'port';
            else if (q('tenuto')) n.art = 'ten';
            else if (q('staccato') || q('staccatissimo')) n.art = 'stac';
            if (q('breath-mark') || q('caesura')) n.breath = 1;
            const c = y =>
              [...e.querySelectorAll('notations slur')].filter(x => x.getAttribute('type') === y).length;
            if (c('start')) n.ss = c('start');
            if (c('stop')) n.se = c('stop');
            const nd = dynName(q('dynamics'));
            if (nd) n.dyn = nd;
          }
          if (q('fermata')) n.ferm = 1;
          if (chord) {
            const l = b.notes[b.notes.length - 1];
            if (
              l &&
              !l.r &&
              !n.r &&
              (W === 1 ? -1 : 1) * (n.o * 12 + SEMI[n.s] + n.al - (l.o * 12 + SEMI[l.s] + l.al)) > 0
            ) {
              l.s = n.s;
              l.o = n.o;
              l.al = n.al;
              if (n.tie) l.tie = 1;
            }
            continue;
          }
          b.notes.push(n);
        }
      }
      if (!b.notes.length) b.notes.push({ r: 1, full: 1, b: 1, dots: 0 });
      song.bars.push(b);
    }
    if (Object.keys(pend).length && song.bars.length && pend.hpe) {
      const l = song.bars[song.bars.length - 1].notes;
      l[l.length - 1].hpe = 1;
    }
    if (codas.length) {
      const z = codas[codas.length - 1];
      if (!song.bars.some(b => b.coda) && (codas.length > 1 || song.bars.some(b => b.tocoda)) && song.bars[z])
        song.bars[z].coda = 1;
      if (!song.bars.some(b => b.tocoda) && codas.length > 1 && codas[0] > 0)
        song.bars[codas[0] - 1].tocoda = 1;
    }
    // absolute alterations -> accidentals
    let tie = null;
    for (const b of song.bars) {
      const st = {},
        ka = keyAlt(b.key);
      for (const n of b.notes) {
        if (n.r) {
          tie = null;
          continue;
        }
        const k = n.s + n.o;
        if (!(tie && tie.s === n.s && tie.o === n.o && tie.a === n.al)) {
          const cur = k in st ? st[k] : ka[n.s];
          if (cur !== n.al) {
            n.acc = n.al;
            st[k] = n.al;
          }
        }
        tie = n.tie ? { s: n.s, o: n.o, a: n.al } : null;
        delete n.al;
      }
    }
    song.staves = [...stavesIn].sort();
    song.two = nb ? tb / nb : 0;
    if (sel.staff || sel.v) song.pick = sel;
    const k = instOf(nm) || instOf(song.title);
    song.inst = k;
    song.src = k === 'anytrombone' ? 'valve' : k;
    song.name = nm === 'Part' ? '' : nm;
    if (P.querySelector('transpose')) {
      song.srcTr = chrom + 12 * octs;
    } else if (k && parts.length > 0) song.concert = 1;
    if ((k && INST[k] && INST[k].kind === 'perc') || P.querySelector('unpitched')) {
      if (!k || !INST[k] || INST[k].kind !== 'perc') song.inst = song.src = 'kit';
      xmlDrums(P, doc, song);
    }
    return song;
  }

  /* ---- built-in tune ---- */
  /* the example tune, in the clef the instrument reads; treble clef as a player of a B♭ instrument sees it */
  function demo(inst = 'trombone') {
    const low = /^(trombone|valve|euph|ebass|tuba|timpani)$/.test(inst),
      down = /^(ebass|tuba)$/.test(inst) ? -1 : 0,
      k = low ? -3 : -1,
      P = s =>
        s.split('|').map(b => ({
          time: [4, 4],
          key: k,
          clef: low ? 'F' : 'G',
          notes: b
            .trim()
            .split(' ')
            .map(w => {
              const [p, d] = w.split('/'),
                n = { b: parseInt(d), dots: d.includes('.') ? 1 : 0 };
              if (p === 'r') n.r = 1;
              else {
                n.s = low ? p[0] : 'CDEFGABC'['CDEFGAB'.indexOf(p[0]) + 1];
                n.o = +p[1] + (low ? down : p[0] === 'B' ? 2 : 1);
              }
              return n;
            }),
        }));
    return {
      title: 'Jingle Bells',
      tempo: 110,
      inst,
      sys: [],
      pages: [],
      parts: 1,
      notes: [],
      demo: 1,
      bars: P(
        'G3/4 G3/4 G3/2|G3/4 G3/4 G3/2|G3/4 B3/4 E3/4. F3/8|G3/2 r/2|A3/4 A3/4 A3/4. A3/8|A3/4 G3/4 G3/4 G3/8 G3/8|G3/4 F3/4 F3/4 G3/4|F3/2 B3/2|G3/4 G3/4 G3/2|G3/4 G3/4 G3/2|G3/4 B3/4 E3/4. F3/8|G3/2 r/2|A3/4 A3/4 A3/4. A3/8|A3/4 G3/4 G3/4 G3/8 G3/8|B3/4 B3/4 A3/4 F3/4|E3/2 r/2',
      ),
    };
  }
  const nameOf = n => n.s + ({ 1: '♯', '-1': '♭', 2: '𝄪', '-2': '♭♭' }[n.a] || '');
  root.Music = {
    PNAME,
    drum,
    strokes,
    REED,
    KEYNAME: k => ['C♭', 'G♭', 'D♭', 'A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯'][k + 7],
    FIFTHS,
    conduct,
    settleKeys,
    LEVEL,
    HIT,
    instOf,
    CONCERT,
    view,
    describe,
    readsIn,
    tf,
    INST,
    LET,
    Q,
    len,
    barLen,
    noteLen,
    barSum,
    derive,
    check,
    beats,
    valves,
    slides,
    numbers,
    setSlide: v => (slideAs = v),
    finger,
    choices,
    chains,
    label,
    order,
    passes,
    endName,
    timeline,
    readXml,
    demo,
    nameOf,
    keyAlt,
  };
})(typeof window !== 'undefined' ? window : globalThis);
