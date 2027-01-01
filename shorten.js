/* Making a score shorter: finds music that is written out twice and puts repeat signs, 1st and 2nd endings and same-bar signs in its place.
   No screen here. Nothing is offered unless the shorter score plays exactly what the long one plays. */
(function (root) {
  'use strict';
  const M = root.Music,
    NAV = ['rs', 're', 'volta', 'vs', 'times', 'segno', 'coda', 'tocoda', 'fine', 'jump', 'al'],
    r2 = v => Math.round(v * 100) / 100,
    copy = o => JSON.parse(JSON.stringify(o));
  /* what a note is, without where it stood on the paper or what was worked out from it */
  const RAW = ['r', 'full', 'b', 'dots', 't', 'd', 'mr', 's', 'o', 'a', 'tie', 'h'],
    MARK = [
      'art',
      'dotted',
      'trill',
      'trem',
      'ferm',
      'breath',
      'ss',
      'se',
      'hp',
      'hpe',
      'hpt',
      'style',
      'tmp',
    ];
  const pick = (n, K) => K.map(k => n[k] || 0),
    grace = n => (n.gr || []).map(g => g.s + g.o + (g.acc ?? '')),
    head = b => [b.key, b.clef, b.time.join('/')],
    notes = b => JSON.stringify([head(b), b.notes.map(n => [pick(n, RAW), n.held ? 1 : 0, grace(n)])]),
    /* a bar as the player wrote or read it, to see whether it was changed since */
    core = b =>
      JSON.stringify([head(b), b.notes.map(n => [pick(n, RAW), pick(n, MARK), n.dyn || '', grace(n)])]),
    silent = b => b.notes.every(n => n.r);
  /* the sound of the whole piece, note by note: when, how long, which, how loud, how fast and how it is played */
  function sound(songs) {
    const con = songs.length > 1 ? M.conduct(songs, false, true) : null;
    return songs.map(s => {
      const T = M.timeline(s, false, true, con);
      return T.ev.map(e =>
        JSON.stringify([
          r2(e.t),
          r2(e.d),
          e.n.r ? 0 : e.n.h || e.n.m,
          Math.round(T.W(e.t) * 10),
          e.n.r ? 0 : r2(T.level(e.t)),
          e.hit || 0,
          e.cont || 0,
          e.head.art || 0,
          e.head.leg ? 1 : 0,
          e.head.link ? 1 : 0,
          pick(e.n, ['trill', 'trem', 'breath', 'dotted']),
          grace(e.n),
        ]),
      );
    });
  }
  const alike = (a, b) =>
    a.length === b.length && a.every((x, i) => x.length === b[i].length && x.every((v, k) => v === b[i][k]));
  /* two signatures for each bar, over all parts: with every mark, and the notes alone */
  function signs(all, played) {
    const N = all[0].bars.length,
      con = played.length > 1 ? M.conduct(played, true, true) : null,
      loud = played.map(s => {
        const T = M.timeline(s, true, true, con),
          L = Array.from({ length: N }, () => []);
        T.ev.forEach(e => L[e.i] && L[e.i].push(e.n.r ? 0 : r2(T.level(e.t)), e.hit || 0, r2(e.rate)));
        return L;
      });
    const strict = [],
      loose = [];
    for (let i = 0; i < N; i++) {
      const B = all.map(s => s.bars[i]),
        q = B.map(notes).join('|');
      loose.push(q);
      strict.push(q + JSON.stringify([B.map(b => b.notes.map(n => pick(n, MARK))), loud.map(L => L[i])]));
    }
    return { strict, loose };
  }
  /* sections that stand twice in a row, chosen so that the most bars are saved and none overlap */
  function sections(sig, free) {
    const N = sig.length,
      best = [{ v: 0 }];
    /* run[k][i]: how many bars from i on are like the ones k later */
    const like = [];
    for (let n = 4; n * 2 <= N; n++) {
      const L = new Int32Array(N + 1);
      for (let i = N - n - 1; i >= 0; i--) L[i] = sig[i] === sig[i + n] ? L[i + 1] + 1 : 0;
      like[n] = L;
    }
    for (let z = 1; z <= N; z++) {
      best[z] = { v: best[z - 1].v, p: z - 1 };
      for (let n = 4; n * 2 <= z; n++) {
        const a = z - 2 * n;
        if (free[a] < z) continue;
        const L = like[n][a];
        let e = -1;
        if (L >= n) e = 0;
        else if (n - L <= 2 && L >= 3) e = n - L;
        if (e < 0) continue;
        const v = best[a].v + n - e * 1.1 - 0.4;
        if (v > best[z].v + 1e-6) best[z] = { v, p: a, s: { kind: e ? 'end' : 'rep', a, n, e } };
      }
    }
    const out = [];
    for (let z = N; z > 0; z = best[z].p) if (best[z].s) out.unshift(best[z].s);
    return out;
  }
  /* one bar three times or more in a row */
  function runs(sig, all) {
    const out = [],
      N = sig.length;
    for (let a = 0; a < N;) {
      let z = a;
      while (
        z + 1 < N &&
        sig[z + 1] === sig[a] &&
        !all.some(s => ['rs', 'volta', 'segno', 'coda'].some(k => s.bars[z + 1][k]) || s.bars[z].re)
      )
        z++;
      if (z - a >= 2 && !all.every(s => silent(s.bars[a]))) out.push({ a, z });
      a = z + 1;
    }
    return out;
  }
  /* the shorter score. L: the suggestions that are turned on. Gives new songs and, for each old bar, the bar that now stands for it */
  function apply(all, L) {
    const N = all[0].bars.length,
      gone = new Array(N).fill(-1),
      flag = {};
    const put = (i, o) => (flag[i] = Object.assign(flag[i] || {}, o));
    for (const s of L) {
      if (s.kind === 'same') {
        for (const r of s.runs) for (let i = r.a + 1; i <= r.z; i++) put(i, { same: 1 });
        continue;
      }
      const { a, n, e } = s;
      if (a) put(a, { rs: 1 });
      put(a + n - 1, { re: 1 });
      for (let q = 0; q < n - e; q++) gone[a + n + q] = a + q;
      for (let q = n - e; q < n; q++) {
        put(a + q, { volta: 1 });
        put(a + n + q, { volta: 2 });
      }
    }
    const at = [];
    let k = 0;
    for (let i = 0; i < N; i++) at[i] = gone[i] < 0 ? k++ : at[gone[i]];
    const first = [];
    for (let i = 0; i < N; i++) if (gone[i] < 0) first.push(i);
    return {
      map: at,
      first,
      songs: all.map(s =>
        Object.assign({}, s, {
          bars: first.map(i => Object.assign({}, s.bars[i], flag[i], { no: s.bars[i].no ?? i + 1 })),
        }),
      ),
    };
  }
  /* what can be made shorter. all: every part kept with the piece; played: those that sound */
  function find(all, played = all) {
    const N = all[0].bars.length;
    if (all.some(s => s.bars.length !== N)) return { why: 'parts', L: [] };
    const { strict, loose } = signs(all, played),
      has = i => all.some(s => NAV.some(k => s.bars[i][k])),
      /* free[a]: the first bar from a on that has a sign of its own; a repeat may not reach over it */
      free = new Array(N + 1).fill(N);
    for (let i = N - 1; i >= 0; i--) free[i] = has(i) ? i : i === N - 1 ? N : free[i + 1];
    const ix = played.map(s => all.indexOf(s)),
      old = sound(played),
      good = L => alike(old, sound(ix.map((q, k) => (q < 0 ? played[k] : apply(all, L).songs[q]))));
    const L = [];
    for (const s of sections(strict, free)) if (good([...L, s])) L.push(s);
    const R = runs(strict, all);
    if (R.length) L.push({ kind: 'same', runs: R });
    /* music that would repeat if its marks were the same: told, never changed */
    const taken = (a, z) => L.some(s => s.kind !== 'same' && s.a < z && s.a + 2 * s.n > a),
      near =
        sections(loose, free).find(
          s =>
            !s.e &&
            !taken(s.a, s.a + 2 * s.n) &&
            Array.from({ length: s.n }, (_, q) => s.a + q).some(i => strict[i] !== strict[i + s.n]),
        ) || null;
    return {
      L,
      near,
      notes: old.reduce(
        (t, x) =>
          t +
          x.filter(v => {
            const q = JSON.parse(v);
            return q[2] && !q[6];
          }).length,
        0,
      ),
    };
  }
  /* the long score again. A bar that was changed while the score was short stays changed, each time it stands */
  function full(s, map) {
    const K = s.long,
      B = s.bars,
      m = map || (K && K.map);
    const clean = b => {
      const c = copy(b);
      for (const k of [...NAV, 'same', 'no']) delete c[k];
      return c;
    };
    if (!K) return m && B.length === Math.max(...m) + 1 ? m.map(i => clean(B[i])) : null;
    if (B.length !== K.n) return K.bars;
    const first = [];
    m.forEach((k, i) => (first[k] ??= i));
    return m.map((k, i) => {
      const o = K.bars[i];
      if (core(B[k]) === core(K.bars[first[k]])) return o;
      const c = clean(B[k]);
      for (const q of NAV) if (o[q]) c[q] = o[q];
      return c;
    });
  }
  /* bar numbers stay those of the long score, so that the band can still say "from bar 17" */
  function number(s) {
    if (!s.long) return;
    const ok = s.bars.length === s.long.n,
      first = [];
    s.long.map.forEach((k, i) => (first[k] ??= s.long.bars[i].no ?? i + 1));
    s.bars.forEach((b, k) => {
      if (ok) b.no = first[k];
      else delete b.no;
    });
  }
  root.Shorten = { find, apply, full, number, sound, alike, copy };
})(window);
