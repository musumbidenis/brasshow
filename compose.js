/* Writing music: putting notes, rests and signs into bars so that every bar keeps its length. No screen here, only the notes. */
(function (root) {
  'use strict';
  const M = root.Music,
    LET = 'CDEFGAB',
    SEMI = [0, 2, 4, 5, 7, 9, 11],
    near = (a, b) => Math.abs(a - b) < 0.01,
    /* times that only triplets reach */
    odd = t => !near(t / 1.5, Math.round(t / 1.5)),
    copy = o => JSON.parse(JSON.stringify(o));
  const VAL = [
      [96, 1, 0],
      [72, 2, 1],
      [48, 2, 0],
      [36, 4, 1],
      [24, 4, 0],
      [18, 8, 1],
      [12, 8, 0],
      [9, 16, 1],
      [6, 16, 0],
      [4.5, 32, 1],
      [3, 32, 0],
      [1.5, 64, 0],
    ],
    TRI = [
      [16, 4],
      [8, 8],
      [4, 16],
      [2, 32],
    ];
  const whole = () => ({ r: 1, full: 1, b: 1, dots: 0 }),
    bar = (time, key, clef) => ({ time: time.slice(), key, clef, notes: [whole()] }),
    compound = b => b.time[1] === 8 && b.time[0] % 3 === 0;
  /* a time in ticks written as note lengths, for notes tied together */
  function parts(d) {
    const out = [];
    while (d > 0.01) {
      const v = VAL.find(v => v[0] <= d + 0.01);
      if (!v) {
        const z = TRI.find(v => v[0] <= d + 0.01);
        if (!z) break;
        out.push({ b: z[1], dots: 0, t: 1 });
        d -= z[0];
        continue;
      }
      out.push({ b: v[1], dots: v[2] });
      d -= v[0];
    }
    return out;
  }
  /* rests from tick t0 on, d ticks long, placed the way a printed part places them */
  function rests(b, t0, d) {
    const out = [],
      L = M.barLen(b),
      dotted = compound(b);
    if (near(t0, 0) && near(d, L)) return [whole()];
    while (d > 0.01) {
      const from = Math.floor(t0 / 24 + 0.001) * 24,
        e = Math.min(t0 + d, from + 24);
      if (odd(t0) || odd(e)) {
        const v = TRI.find(v => v[0] <= e - t0 + 0.01 && near(((t0 - from) / v[0]) % 1, 0));
        if (!v) {
          out.push({ r: 1, b: 64, dots: 0, d });
          break;
        }
        out.push({ r: 1, b: v[1], dots: 0, t: 1 });
        t0 += v[0];
        d -= v[0];
        continue;
      }
      let room = d;
      if (odd(t0 + d)) room = Math.floor((t0 + d) / 24) * 24 - t0;
      const v =
        VAL.find(
          v =>
            v[0] <= room + 0.01 &&
            (v[2] ? dotted && v[0] === 36 : !(dotted && v[0] === 24 && t0 % 36 > 12.01)) &&
            near((t0 / v[0]) % 1, 0),
        ) || VAL.filter(v => !v[2]).find(v => v[0] <= room + 0.01);
      out.push({ r: 1, b: v[1], dots: v[2] });
      t0 += v[0];
      d -= v[0];
    }
    return out;
  }
  const startsOf = b => {
    let t = 0;
    return b.notes.map(n => {
      const a = t;
      t += M.noteLen(b, n);
      return a;
    });
  };
  /* how long a bar is: as its time signature says, or shorter when it is a pick-up bar or the bar that completes one */
  function cap(song, i) {
    const b = song.bars[i],
      L = M.barLen(b),
      s = M.barSum(b);
    return s < L - 0.01 && !M.check(song).includes(i) ? s : L;
  }
  /* bare: a rest that carries no sign of its own */
  const SIGNS = ['dyn', 'hp', 'hpe', 'ferm', 'tmp', 'breath', 'ss', 'se'],
    bare = n => n.r && !SIGNS.some(k => n[k]);
  /* rests that stand side by side become the fewest rests */
  function tidy(b, C) {
    const N = b.notes;
    if (N.every(bare)) {
      b.notes = near(C, M.barLen(b)) ? [whole()] : rests(b, 0, C);
      return;
    }
    const out = [];
    let t = 0,
      run = [],
      t0 = 0;
    const end = () => {
      if (!run.length) return;
      const d = t - t0;
      if (run.length > 1 && !odd(t0) && !odd(t)) out.push(...rests(b, t0, d));
      else out.push(...run);
      run = [];
    };
    for (const n of N) {
      if (bare(n)) {
        if (!run.length) t0 = t;
        run.push(n);
        t += M.noteLen(b, n);
      } else {
        end();
        out.push(n);
        t += M.noteLen(b, n);
      }
    }
    end();
    b.notes = out;
  }
  /* a whole rest that stands for the bar, written out, so that part of it can be used */
  const open = (b, C) => {
    if (b.notes.length === 1 && b.notes[0].full && b.notes[0].r) {
      const o = b.notes[0],
        R = near(C, 96) ? [{ r: 1, b: 1, dots: 0 }] : C > 0 ? [{ r: 1, b: 1, dots: 0, d: C }] : [];
      for (const k of SIGNS) if (o[k]) R[0][k] = o[k];
      b.notes = R;
    }
  };
  /* put `items` into bar b from tick t; what stood there makes room. Returns how many real notes went, apart from the first one */
  function lay(b, C, t, items) {
    open(b, C);
    const D = items.reduce((s, n) => s + M.len(n), 0),
      E = t + D,
      S = startsOf(b),
      N = b.notes;
    let k = N.findIndex((n, j) => S[j] + M.noteLen(b, n) > t + 0.01);
    if (k < 0) k = N.length;
    let z = k,
      e = k < N.length ? S[k] : t,
      gone = 0;
    const before = [];
    if (k < N.length && S[k] < t - 0.01) {
      /* the place is inside a longer rest: its first part stays */
      before.push(...rests(b, S[k], t - S[k]));
    }
    while (z < N.length && (e < E - 0.01 || (e > E - 0.01 && odd(e)) || (z > k && odd(e)))) {
      if (e > E - 0.01 && !odd(e)) break;
      if (!N[z].r && z > k) gone++;
      e += M.noteLen(b, N[z]);
      z++;
    }
    const after = e > E + 0.01 ? rests(b, E, e - E) : [];
    N.splice(k, z - k, ...before, ...items, ...after);
    /* a bar that was too short is filled up */
    const sum = M.barSum(b);
    if (sum < C - 0.01) N.push(...rests(b, sum, C - sum));
    return gone;
  }
  const more = song => {
    const p = song.bars[song.bars.length - 1],
      b = bar(p.time, p.key, p.clef);
    b.au = 1;
    if (p.sys !== undefined) b.sys = p.sys;
    song.bars.push(b);
  };
  /* ties only join a note to the same note right after it */
  function mend(song) {
    const all = song.bars.flatMap(b => b.notes);
    all.forEach((n, k) => {
      const q = all[k + 1];
      if (n.tie && !(q && !q.r && !n.r && q.s === n.s && q.o === n.o)) delete n.tie;
    });
  }
  /* a change in one place must not change how later notes sound: each keeps its pitch, with an accidental where it needs one */
  function steady(song, i, f, span = 6) {
    if (song.perc) return f();
    M.derive(song);
    for (let q = Math.max(0, i); q <= i + span && q < song.bars.length; q++)
      for (const n of song.bars[q].notes) if (!n.r) n.was = n.s + n.o + '/' + n.a;
    const r = f();
    mend(song);
    M.derive(song);
    for (const b of song.bars)
      for (const n of b.notes) {
        const w = n.was;
        if (!w) continue;
        delete n.was;
        const [p, a] = w.split('/');
        if (p === n.s + n.o && n.a !== +a) {
          n.acc = +a;
          M.derive(song);
        }
      }
    return r;
  }
  const LENS = ['b', 'dots', 't', 'd', 'full'];
  const clone = (n, l) => {
    const c = Object.assign({}, n);
    for (const k of LENS) delete c[k];
    return Object.assign(c, l);
  };
  /* write note n with length pen {b,dots,t} at note j of bar i. It may run into the next bars, tied.
     Returns {first:{i,j}, next:{i,j}, gone} or a reason why not */
  function put(song, i, j, n, pen) {
    let b = song.bars[i];
    const C = cap(song, i);
    open(b, C);
    let t = startsOf(b)[j] ?? 0;
    pen = { b: pen.b, dots: pen.dots || 0, t: pen.t || undefined };
    if (!pen.t) delete pen.t;
    if (odd(t)) {
      /* inside a triplet: the note takes one of its places, or all that is left */
      const S = startsOf(b),
        z = S.find(a => a > t + 0.01 && !odd(a)) ?? C,
        v = TRI.find(
          v => v[0] <= Math.min(z - t, pen.t ? 16 : M.len(pen)) + 0.01 && v[1] >= Math.min(pen.b, 16),
        );
      if (!v) return { why: 'A triplet does not fit here.' };
      pen = { b: v[1], dots: 0, t: 1 };
    } else if (pen.t) {
      if (pen.b < 2 || pen.b > 16) return { why: 'A triplet does not fit here.' };
      pen.dots = 0;
      if (!near((t / Math.min(24, (96 / pen.b) * 2)) % 1, 0)) return { why: 'A triplet starts on the beat.' };
    }
    let D = M.len(pen);
    const clean = o => {
      const c = clone(o, {});
      delete c.x;
      delete c.y;
      delete c.sy0;
      delete c.sy1;
      delete c.un;
      delete c.warn;
      return c;
    };
    n = clean(n);
    if (t + D <= C + 0.01) {
      const one = clone(n, pen);
      let items = [one];
      if (pen.t && !odd(t)) {
        /* the first note of a triplet brings the other two places with it */
        const u = Math.min(D, 48);
        for (const G of [3 * D, 1.5 * D]) {
          if (G <= D + 0.01 || t + G > C + 0.01 || odd(t + G)) continue;
          const S = startsOf(b);
          let ok = true;
          b.notes.forEach((q, k) => {
            const a = S[k],
              z = a + M.noteLen(b, q);
            if (!q.r && z > t + D + 0.01 && a < t + G - 0.01 && a > t - 0.01 && k !== j) ok = false;
            if (!q.r && k === j && z > t + G + 0.01) ok = false;
          });
          if (!ok) continue;
          const k = Math.round((G - D) / u);
          items =
            G === 3 * D
              ? [one, ...Array.from({ length: k }, () => ({ r: 1, b: pen.b, dots: 0, t: 1 }))]
              : [one, { r: 1, b: pen.b * 2, dots: 0, t: 1 }];
          break;
        }
        if (items.length === 1 && t + D < C - 0.01) {
          const S = startsOf(b),
            k = b.notes.findIndex((q, k) => S[k] > t + 0.01 && odd(S[k]));
          if (k < 0 && odd(t + D)) {
            /* no room for a whole triplet group before the next note */
            const nx = b.notes.findIndex((q, k) => !q.r && S[k] > t + 0.01),
              e = nx < 0 ? C : S[nx];
            if (e - t < 1.5 * D - 0.01) return { why: 'A triplet does not fit here.' };
          }
        }
      } else if (pen.t && t + D > C + 0.01) return { why: 'A triplet does not fit here.' };
      const gone = lay(b, C, t, items),
        S = startsOf(b),
        f = b.notes.indexOf(one);
      /* the caller puts the bars back as they were */
      if (b.notes.some(q => q.d !== undefined)) return { why: 'A triplet does not fit here.' };
      const e = t + D;
      let nx = S.findIndex(a => a > e - 0.01);
      let next = { i, j: nx };
      if (nx < 0) {
        if (i + 1 >= song.bars.length) more(song);
        next = { i: i + 1, j: 0 };
      }
      return { first: { i, j: f }, last: { i, j: f }, next, gone };
    }
    if (pen.t) return { why: 'A triplet cannot run into the next bar.' };
    /* over the bar line: the note is written in pieces, tied */
    let left = D,
      first = null,
      last = null,
      gone = 0,
      q = i,
      made = [];
    while (left > 0.01) {
      if (q >= song.bars.length) more(song);
      b = song.bars[q];
      const c = cap(song, q),
        d = Math.min(left, c - t),
        L = near(t, 0) && near(d, M.barLen(b)) && n.r ? [whole()] : parts(d).map(l => clone(n, l));
      if (L.length === 1 && L[0].full) b.notes = L;
      else gone += lay(b, c, t, L);
      if (q > i) gone += 0;
      L.forEach(x => {
        x.at = q;
        made.push(x);
      });
      left -= d;
      if (left > 0.01) {
        q++;
        t = 0;
      } else t += d;
    }
    made.forEach((x, k) => {
      if (k) for (const s of ['ss', 'dyn', 'hp', 'tmp', 'art', 'gr', 'trill', 'acc', 'f']) delete x[s];
      if (k < made.length - 1) {
        for (const s of ['se', 'hpe', 'ferm', 'breath', 'tie']) delete x[s];
        if (!n.r) x.tie = 1;
      }
    });
    const spot = x => ({ i: x.at, j: song.bars[x.at].notes.indexOf(x) });
    first = spot(made[0]);
    last = spot(made[made.length - 1]);
    made.forEach(x => delete x.at);
    const S = startsOf(song.bars[q]);
    let nx = S.findIndex(a => a > t - 0.01),
      next = { i: q, j: nx };
    if (nx < 0) {
      if (q + 1 >= song.bars.length) more(song);
      next = { i: q + 1, j: 0 };
    }
    return { first, last, next, gone };
  }
  /* a note becomes a rest of the same length */
  function clear(song, i, j) {
    const b = song.bars[i],
      n = b.notes[j],
      C = cap(song, i),
      at = startsOf(b)[j];
    if (!n || n.full) return { i, j };
    const r = { r: 1, b: n.b, dots: n.dots || 0 };
    if (n.t) r.t = n.t;
    if (n.d !== undefined) r.d = n.d;
    b.notes[j] = r;
    /* a triplet with nothing left in it is an ordinary rest again */
    const S = startsOf(b);
    for (let a = 0; a < b.notes.length; a++) {
      if (!b.notes[a].t || odd(S[a])) continue;
      let z = a,
        e = S[a];
      do {
        e += M.noteLen(b, b.notes[z]);
        z++;
      } while (z < b.notes.length && b.notes[z].t && odd(e));
      if (!odd(e) && b.notes.slice(a, z).every(bare)) {
        b.notes.splice(a, z - a, ...rests(b, S[a], e - S[a]));
        break;
      }
    }
    if (M.barSum(b) <= C + 0.01) tidy(b, C);
    mend(song);
    const T = startsOf(b);
    let k = 0;
    T.forEach((a, q) => {
      if (a <= at + 0.01) k = q;
    });
    return { i, j: k };
  }
  /* ---- written pitch and the notes as kept: v is the bar as the player sees it ---- */
  const diat = n => n.o * 7 + LET.indexOf(n.s),
    fromDiat = d => ({ s: LET[((d % 7) + 7) % 7], o: Math.floor(d / 7) });
  const keyAlt = (key, d) => M.keyAlt(key)[LET[((d % 7) + 7) % 7]];
  /* set the pitch of note n in bar b: d is the step the player sees, al its sharp or flat, nothing for the one in force */
  function pitch(song, b, v, n, d, al) {
    const st = v.vst || 0,
      D = v.vD || 0,
      p = fromDiat(d - st);
    n.s = p.s;
    n.o = p.o;
    delete n.acc;
    delete n.f;
    delete n.was;
    M.derive(song);
    if (al === undefined) return;
    const o = Math.floor(d / 7),
      m = 12 * (o + 1) + SEMI[((d % 7) + 7) % 7] + al - D;
    let want = m - (12 * (n.o + 1) + SEMI[LET.indexOf(n.s)]);
    if (Math.abs(want) > 2) {
      const dn = diat(n);
      for (const k of [dn - 1, dn + 1]) {
        const q = fromDiat(k),
          a = m - (12 * (q.o + 1) + SEMI[LET.indexOf(q.s)]);
        if (Math.abs(a) < 2) {
          n.s = q.s;
          n.o = q.o;
          want = a;
          break;
        }
      }
      M.derive(song);
    }
    if (n.a !== want) {
      n.acc = want;
      M.derive(song);
    }
  }
  /* a piano key as the player reads it: the spelling that belongs to the key */
  function spell(key, midi) {
    const pc = ((midi % 12) + 12) % 12,
      o = Math.floor(midi / 12) - 1,
      ka = M.keyAlt(key),
      T = [];
    for (let k = 0; k < 7; k++)
      for (const a of [-1, 0, 1]) {
        const v = SEMI[k] + a;
        if (((v % 12) + 12) % 12 !== pc) continue;
        const w = v < 0 ? 1 : v > 11 ? -1 : 0;
        T.push({
          d: (o + w) * 7 + k,
          al: a,
          c: (ka[LET[k]] === a ? 0 : 2) + (a === 0 ? 0 : key >= 0 ? (a > 0 ? 0.5 : 1) : a < 0 ? 0.5 : 1),
        });
      }
    T.sort((a, b) => a.c - b.c);
    return T[0];
  }
  /* ---- bars ---- */
  const SPAN = (song, i, same) => {
    const v = same(song.bars[i]);
    let z = i;
    while (z < song.bars.length && same(song.bars[z]) === v) z++;
    return z;
  };
  const HEAD = ['rs', 'volta', 'vs', 'segno', 'coda'],
    TAIL = ['re', 'times', 'jump', 'al', 'fine', 'tocoda'];
  /* a new time signature from bar i to the next one: the music flows into the new bars, and nothing is lost */
  function retime(song, i, time, till) {
    const z = till ?? SPAN(song, i, b => b.time.join('/')),
      old = song.bars.slice(i, z),
      clefs = old.map(b => ({ key: b.key, clef: b.clef, sys: b.sys })),
      L = (time[0] * 96) / time[1];
    const pick = i === 0 && cap(song, 0) < M.barLen(song.bars[0]) - 0.01 && old.length > 1;
    const keep = pick ? [old.shift()] : [];
    if (pick) {
      keep[0].time = time.slice();
      clefs.shift();
      if (M.barSum(keep[0]) >= L - 0.01 && !near(M.barSum(keep[0]), L)) {
        old.unshift(keep.pop());
        clefs.unshift(clefs[0]);
      }
    }
    if (old.every(b => b.notes.every(bare))) {
      old.forEach(b => {
        b.time = time.slice();
        b.notes = [whole()];
        delete b.x0;
      });
      song.bars.splice(i, z - i, ...keep, ...old);
      return keep.length + old.length;
    }
    /* one long stream of notes, with the signs of the bars standing at their moments */
    let t = 0;
    const flow = [],
      marks = [];
    old.forEach((b, k) => {
      const C = near(M.barSum(b), 0) ? M.barLen(b) : M.barSum(b);
      open(b, C);
      const h = {},
        e = {};
      HEAD.forEach(s => b[s] && (h[s] = b[s]));
      TAIL.forEach(s => b[s] && (e[s] = b[s]));
      marks.push({ t, h, c: clefs[k] });
      b.notes.forEach(n => {
        flow.push({ t, n, d: M.noteLen(b, n) });
        t += M.noteLen(b, n);
      });
      marks.push({ t, e });
    });
    for (const f of flow)
      if (f.n.t && Math.floor(f.t / L + 0.001) !== Math.floor((f.t + f.d) / L - 0.001)) return 0;
    const N = Math.max(1, Math.ceil(t / L - 0.001)),
      out = Array.from({ length: N }, () => {
        const b = bar(time, clefs[0].key, clefs[0].clef);
        if (clefs[0].sys !== undefined) b.sys = clefs[0].sys;
        return b;
      });
    const T = { bars: out };
    out.forEach(b => (b.notes = []));
    for (const { t: a, n, d } of flow) {
      let left = d,
        p = a,
        made = [];
      while (left > 0.01) {
        const q = Math.min(N - 1, Math.floor(p / L + 0.001)),
          room = Math.min(left, (q + 1) * L - p);
        const L1 =
          near(room, d) && n.d === undefined && !n.full
            ? [n]
            : n.r
              ? rests(out[q], p - q * L, room).map(r => {
                  if (r.full) return { r: 1, b: 1, dots: 0, d: L };
                  return r;
                })
              : parts(room).map(l => clone(n, l));
        L1.forEach(x => {
          out[q].notes.push(x);
          made.push(x);
        });
        p += room;
        left -= room;
      }
      if (made.length > 1 && !n.r)
        made.forEach((x, k) => {
          if (k) for (const s of ['ss', 'dyn', 'hp', 'tmp', 'art', 'gr', 'trill', 'acc']) delete x[s];
          if (k < made.length - 1) {
            for (const s of ['se', 'hpe', 'ferm', 'breath']) delete x[s];
            x.tie = 1;
          }
        });
      else if (made.length > 1) for (const s of SIGNS) if (n[s]) made[0][s] = n[s];
    }
    const sum = M.barSum(out[N - 1]);
    if (sum < L - 0.01) out[N - 1].notes.push(...rests(out[N - 1], sum, L - sum));
    marks.forEach(m => {
      const q = Math.min(N - 1, Math.floor(m.t / L + 0.001) - (m.e && near((m.t / L) % 1, 0) ? 1 : 0));
      if (m.h) Object.assign(out[Math.max(0, q)], m.h);
      if (m.e) Object.assign(out[Math.max(0, q)], m.e);
      if (m.c)
        for (let k = Math.max(0, near((m.t / L) % 1, 0) ? q : q + 1); k < N; k++) {
          out[k].key = m.c.key;
          out[k].clef = m.c.clef;
          if (m.c.sys !== undefined) out[k].sys = m.c.sys;
        }
    });
    out.forEach(b => tidy(b, L));
    song.bars.splice(i, z - i, ...keep, ...out);
    return keep.length + out.length;
  }
  /* a new key from bar i to the next change; the notes keep their sound */
  function rekey(song, i, by) {
    M.derive(song);
    const z = SPAN(song, i, b => b.key),
      was = song.bars.map(b => b.notes.map(n => n.a));
    for (let q = i; q < z; q++) {
      let k = song.bars[q].key + by;
      if (k > 7) k -= 12;
      if (k < -7) k += 12;
      song.bars[q].key = k;
      for (const n of song.bars[q].notes) if (!n.r) delete n.acc;
    }
    M.derive(song);
    for (let q = i; q < song.bars.length; q++) {
      if (q >= z + 1) break;
      song.bars[q].notes.forEach((n, j) => {
        if (n.r) return;
        const w = was[q][j];
        if (n.a !== w) {
          n.acc = w;
          M.derive(song);
        }
      });
    }
  }
  function insert(song, i, n = 1) {
    /* a bar before the pick-up makes the pick-up an ordinary bar */
    if (i === 0) pickup(song, 0);
    const p = song.bars[Math.min(i, song.bars.length - 1)];
    for (let k = 0; k < n; k++) {
      const b = bar(p.time, p.key, p.clef);
      if (p.sys !== undefined) b.sys = p.sys;
      song.bars.splice(i, 0, b);
    }
  }
  function remove(song, a, z) {
    if (z - a + 1 >= song.bars.length) {
      const p = song.bars[a];
      song.bars = [bar(p.time, p.key, p.clef)];
      return;
    }
    steady(song, z + 1, () => song.bars.splice(a, z - a + 1), 1);
  }
  /* the pick-up: bar 1 holds d ticks, 0 for a full bar. Only rests may go */
  function pickup(song, d) {
    const b = song.bars[0],
      L = M.barLen(b),
      C = cap(song, 0);
    open(b, C);
    const want = d || L;
    if (near(want, C)) {
      tidy(b, C);
      return true;
    }
    if (want > C) {
      b.notes.unshift(...rests(b, 0, want - C));
      tidy(b, want);
      return true;
    }
    if (b.notes.every(bare)) {
      b.notes = rests(b, 0, want);
      return true;
    }
    let cut = C - want;
    const N = b.notes.slice();
    while (cut > 0.01 && N.length && bare(N[0]) && M.len(N[0]) <= cut + 0.01) cut -= M.len(N.shift());
    if (cut > 0.01 && N.length && bare(N[0])) {
      const l = M.len(N.shift()) - cut;
      N.unshift(...rests(b, 0, l));
      cut = 0;
    }
    if (cut > 0.01) return false;
    b.notes = N;
    return true;
  }
  const empty = b => b.notes.every(bare) && ![...HEAD, ...TAIL].some(k => b[k]);
  root.Compose = {
    copy,
    whole,
    bar,
    parts,
    rests,
    startsOf,
    cap,
    tidy,
    open,
    put,
    clear,
    mend,
    steady,
    pitch,
    spell,
    diat,
    keyAlt,
    retime,
    rekey,
    insert,
    remove,
    pickup,
    empty,
    more,
    odd,
    span: SPAN,
  };
})(typeof window !== 'undefined' ? window : globalThis);
