/* ---- editing music: a new piece from nothing, or changes to one that is here, also while it plays. The rules for bars are in compose.js, the
   tools and their places on the screen in edit.js ---- */
const W = {
  i: 0,
  j: 0,
  typing: true /* the next note goes to i,j. When false, the note at i,j is chosen and the tools change it */,
  last: null /* the note written last */,
  pen: { b: 4, dots: 0, t: 0 },
  bars: null /* {a,z} while bars are chosen; with ja and jz only the notes from ja of bar a to jz of bar z */,
  auto: true /* go on to the next place after each note */,
  follow: true /* the page moves along with the music */,
  un: [],
  re: [],
  id: null,
  over: false,
};
const pull = $('wDrag'); /* it lies over the chosen note */
let pulled = 0;
let wL = null /* the lines on the screen */,
  wV = null /* the part as the player reads it */,
  clip = null;
const wAt = (p = W) => song.bars[p.i] && song.bars[p.i].notes[p.j],
  drums = () => INST[set.inst].kind === 'perc',
  written = () => (rec.tracks.length > 1 ? trackName(tr()) : INST[set.inst].short);
/* the note the signs go to: the chosen one, or while writing the one just written */
const target = () => {
  const p = W.typing ? W.last : W,
    n = p && wAt(p);
  return n && (!n.r || !W.typing) ? { i: p.i, j: p.j, n } : null;
};
function openWrite() {
  if (W.id !== rec.id) {
    W.un = [];
    W.re = [];
    W.id = rec.id;
  }
  /* written out repeats are folded up here, so bars chosen for a loop would be others */
  if (V.repeats && loop.on) {
    loop.on = false;
    $('loop').setAttribute('aria-pressed', false);
    $('loopRow').hidden = true;
  }
  const now = TL.ev[evAt(tick)],
    at = now && { i: (play().bars[now.i] || {}).no ? noAt(play().bars[now.i].no) : now.i, j: now.j };
  /* the octave stands still while notes are being written */
  rec.tracks.forEach(t => {
    t.octWas = t.set.oct;
    if (t.set.oct === 'auto' || t.set.oct === undefined) t.set.oct = t.song.oct || 0;
  });
  /* a piece written here always has room at the end */
  if (rec.made) {
    const all = everySong(),
      N = song.bars.length;
    if (all.every(s => s.bars.length === N))
      while (!all.every(s => s.bars.slice(-4).length === 4 && s.bars.slice(-4).every(Compose.empty)))
        all.forEach(s => Compose.more(s));
  }
  const none = song.bars.every(b => b.notes.every(n => n.r)),
    b = none || !at ? 0 : Math.min(song.bars.length - 1, at.i),
    j = at && song.bars[b].notes[at.j] ? at.j : 0;
  Object.assign(W, { i: b, j, typing: none, last: null, bars: null, over: false, follow: true });
  W.auto = none || mem.get('wAuto') === '1';
  if (!none && wAt().r) W.typing = true;
  if (!W.typing) W.pen = lenOf(wAt());
  wL = null;
  wV = Music.view(song, set);
  live(retime);
  place2();
  writeIcon();
  wKeys();
  drawWrite(true);
}
/* the bar with this number */
const noAt = no => {
  const k = song.bars.findIndex((b, i) => (b.no ?? i + 1) === no);
  return k < 0 ? 0 : k;
};
/* leaving: bars that were only added to write on go away again */
function closeWrite() {
  const all = everySong(),
    N = song.bars.length;
  let n = 0;
  while (
    n < N - 1 &&
    all.every(
      s => s.bars.length === N && (rec.made || s.bars[N - 1 - n].au) && Compose.empty(s.bars[N - 1 - n]),
    )
  )
    n++;
  if (n) all.forEach(s => s.bars.splice(N - n, n));
  all.forEach(s => s.bars.forEach(b => delete b.au));
  all.forEach(Shorten.number);
  rec.tracks.forEach(t => {
    if ('octWas' in t) t.set.oct = t.octWas;
    delete t.octWas;
    if (t.song !== song) Music.finger(t.song, t.set);
  });
  if (V.repeats) loop.on = false;
  $('loop').setAttribute('aria-pressed', loop.on);
  $('loopRow').hidden = !loop.on;
  W.bars = null;
  if (!playing) {
    /* the song goes on from where the editing was */
    const b = TL.bars.find(b => b.i === Math.min(W.i, song.bars.length - 1));
    tick = b ? b.t : 0;
  }
  live(() => refresh(true));
  if (!loop.on) {
    loop.a = 0;
    loop.b = Math.min(3, clockBars().length - 1);
  }
  $('loopA').value = loop.a;
  $('loopB').value = loop.b;
  persist();
}
const everySong = () => [
  ...new Set([...rec.tracks, ...(rec.voices || [])].map(t => t.song).filter(s => s && s.bars)),
];
const lenOf = n => (n.full ? { b: 1, dots: 0, t: 0 } : { b: n.b, dots: n.dots || 0, t: n.t === 1 ? 1 : 0 });

/* ---- undo ---- */
/* wide: the change touches every part, such as a bar put in or a new time signature */
const wShot = wide => ({
  wide,
  cur: rec.cur,
  n: rec.tracks.length,
  bars: JSON.stringify(wide ? everySong().map(s => s.bars) : song.bars),
  at: { i: W.i, j: W.j, typing: W.typing, last: W.last, pen: W.pen },
});
function wSnap(wide) {
  if (rec.id === 'demo') {
    rec.id = W.id = 's' + Date.now();
    rec.when = Date.now();
    rec.made = 1;
    rec.tracks.forEach(t => delete t.song.demo);
    newMusic();
  }
  /* the score as it was opened is kept, whatever is done to it here */
  if (!rec.made && !rec.orig)
    rec.orig = Compose.copy({
      tracks: rec.tracks.map(t => {
        const c = Object.assign({}, t, { set: Object.assign({}, t.set, { oct: t.octWas ?? t.set.oct }) });
        delete c.octWas;
        return c;
      }),
      voices: rec.voices,
      ks: rec.ks || 0,
      cur: rec.cur,
    });
  W.un.push(wShot(wide));
  if (W.un.length > 100) W.un.shift();
  W.re = [];
}
function wBack(from, to) {
  const s = from.pop();
  if (!s) return;
  if (s.n !== rec.tracks.length) {
    from.length = 0;
    return drawWrite();
  }
  if (s.cur !== rec.cur) wPart(s.cur);
  to.push(wShot(s.wide));
  const v = JSON.parse(s.bars);
  if (s.wide) everySong().forEach((x, k) => v[k] && (x.bars = v[k]));
  else song.bars = v;
  Object.assign(W, s.at, { bars: null });
  wDone(s.wide);
}
/* after every change: fingerings, sound, saving and the page */
function wDone(wide) {
  for (const s of wide ? everySong() : [song])
    if (s !== song && s.bars.length) {
      const t = rec.tracks.find(t => t.song === s);
      if (t) Music.finger(s, t.set);
    }
  Music.finger(song, set);
  if (tr().vid)
    for (const t of rec.tracks)
      if (t !== tr() && t.vid === tr().vid) {
        t.song.bars = Compose.copy(song.bars);
        Music.finger(t.song, t.set);
      }
  bad = Music.check(song);
  rec.when = Date.now();
  live(retime);
  persist();
  drawWrite(true);
}
/* do f; when it gives a reason why it cannot be done, everything is as before and the reason is shown */
function wTry(f, wide) {
  const w = !rec.orig && !rec.made && rec.id !== 'demo';
  wSnap(wide);
  const r = f() || {};
  if (r.why !== undefined) {
    const s = W.un.pop(),
      v = JSON.parse(s.bars);
    if (s.wide) everySong().forEach((x, k) => (x.bars = v[k]));
    else song.bars = v;
    if (w) delete rec.orig;
    Music.finger(song, set);
    if (r.why) toast(r.why);
    drawWrite();
    return null;
  }
  /* every part has as many bars as the longest */
  const all = everySong(),
    N = Math.max(...all.map(s => s.bars.length));
  if (!wide && song.bars.length === N)
    all.forEach(s => {
      while (s !== song && s.bars.length < N && s.bars.length > 0) Compose.more(s);
    });
  wDone(wide);
  return r;
}

/* ---- notes ---- */
const viewBar = i => (wV || Music.view(song, set)).bars[i] || song.bars[i],
  stepOf = p => {
    const n = viewBar(p.i).notes[p.j];
    return Compose.diat(n);
  };
/* a short sound of the note just written */
let wSay = 0;
function sayNote(n) {
  if (!n || n.r) return;
  const me = ++wSay,
    from = Date.now(),
    smp = smpOf(tr()) || 'perc';
  Sound.resume()
    .then(() => Sound.load(smp))
    .then(() => {
      if (me !== wSay || Date.now() - from > 900 || playing) return;
      if (drums()) n.k.forEach(k => Sound.hit(k, Sound.now(), {}));
      else if (Number.isFinite(n.snd))
        Sound.play(smp === 'kettle' ? 'tuba' : smp, n.snd, Sound.now() + 0.01, 0.42, {});
    })
    .catch(() => {});
}
/* one note into the song at a place. d: the step as the player reads it, al: its sharp or flat */
function putNote(at, { d, al, h, r }, pen) {
  const i = at.i,
    v = viewBar(i) || viewBar(song.bars.length - 1),
    n = r ? { r: 1 } : h ? { s: 'B', o: 4, h } : {};
  if (!r && !h) {
    /* the pitch is set on the bar as it is, then carried into the new note */
    const p = d - (v.vst || 0);
    n.s = Music.LET[((p % 7) + 7) % 7];
    n.o = Math.floor(p / 7);
  }
  const q = Compose.put(song, i, at.j, n, pen);
  if (!q.why && !r && !h && al !== undefined) {
    const x = song.bars[q.first.i].notes[q.first.j],
      chain = chainOf(q.first, q.last);
    Compose.pitch(song, song.bars[q.first.i], v, x, d, al);
    chain.slice(1).forEach(y => {
      y.s = x.s;
      y.o = x.o;
      delete y.acc;
    });
  }
  return q;
}
/* put a note where the writing goes on. tied: the note it is tied to */
function writeNote(at, { d, al, h, r }, tied) {
  const old = wAt(at),
    over = !!old && !old.r && W.typing;
  const res = wTry(() => {
    const q = Compose.steady(song, at.i, () => {
      const q = putNote(at, { d, al, h, r }, W.pen);
      if (!q.why && tied) tied.tie = 1;
      return q;
    });
    if (q.why) return q;
    if (W.auto || r) {
      W.last = r ? null : q.last;
      W.i = q.next.i;
      W.j = q.next.j;
      W.typing = true;
    } else {
      W.last = null;
      W.i = q.first.i;
      W.j = q.first.j;
      W.typing = false;
    }
    return q;
  });
  if (!res) return;
  if (res.gone && !over) toast('The notes after it were written over. Undo brings them back.');
  else if (over && !W.over) {
    W.over = true;
    toast('You are writing over the notes that were here. Undo brings them back.');
  }
  if (!r) sayNote(wAt(res.first));
}
/* the notes from p to q, which are one tied note */
function chainOf(p, q) {
  const out = [];
  for (let i = p.i; i <= q.i; i++)
    song.bars[i].notes.forEach((n, j) => {
      if ((i > p.i || j >= p.j) && (i < q.i || j <= q.j)) out.push(n);
    });
  return out;
}
/* a note and the notes tied to it change pitch together */
function repitch(p, d, al) {
  const r = wTry(() => {
    const v = viewBar(p.i);
    Compose.steady(song, p.i, () => {
      let { i, j } = p;
      const N = [];
      for (;;) {
        const n = song.bars[i] && song.bars[i].notes[j];
        if (!n || n.r) break;
        N.push(n);
        delete n.was;
        if (!n.tie) break;
        j++;
        if (j >= song.bars[i].notes.length) {
          i++;
          j = 0;
        }
      }
      Compose.pitch(song, song.bars[p.i], v, N[0], d, al);
      N.slice(1).forEach(n => {
        n.s = N[0].s;
        n.o = N[0].o;
        delete n.acc;
        delete n.f;
      });
    });
  });
  if (r) sayNote(wAt(p));
}
/* a tap on a piano key or a drum */
function wPlay(k) {
  if (drums()) {
    const { own } = drumsOf(),
      H = headOf(k, own);
    if (W.typing || wAt().r) return writeNote(W, { h: [H] });
    const r = wTry(() => {
      const n = wAt(),
        G = n.h.map((h, i) => [h[0], h[1], n.k[i]]).filter(h => h[2] !== k);
      if (G.length === n.h.length) G.push(H);
      if (!G.length) return { why: 'To silence it, tap the rest.' };
      setDrums(n, G);
    });
    if (r) sayNote(wAt());
    return;
  }
  const { d, al } = Compose.spell(viewBar(W.i).key, k);
  if (W.typing || wAt().r) writeNote(W, { d, al });
  else change(d, al);
}
/* another pitch for the chosen note, and on to the next one when that is asked for */
function change(d, al) {
  repitch(W, d, al);
  if (!W.auto) return;
  const L = song.bars.flatMap((b, i) => b.notes.map((n, j) => ({ n, i, j }))),
    k = L.findIndex(x => x.i === W.i && x.j === W.j),
    q = L.slice(k + 1).find(x => !x.n.held);
  if (!q) return;
  Object.assign(W, { i: q.i, j: q.j, last: null, typing: !!q.n.r });
  if (!q.n.r) W.pen = lenOf(q.n);
  drawWrite(true);
}
function goTo(i, j, typing) {
  W.bars = null;
  W.i = i;
  W.j = j;
  W.last = null;
  W.typing = typing || wAt().r === 1;
  if (!W.typing) {
    W.pen = lenOf(wAt());
    W.over = false;
  }
  drawWrite(true);
}
function wStep(d) {
  let { i, j } = W;
  j += d;
  if (j < 0) {
    if (!i) return;
    i--;
    j = song.bars[i].notes.length - 1;
  } else if (j >= song.bars[i].notes.length) {
    if (i + 1 >= song.bars.length) {
      if (Compose.empty(song.bars[i])) return;
      wTry(() => everySong().forEach(s => Compose.more(s)), true);
    }
    i++;
    j = 0;
  }
  goTo(i, j);
}
/* the tools */
function wAct(a) {
  if (a === 'auto') {
    W.auto = !W.auto;
    mem.set('wAuto', W.auto ? 1 : 0);
    return drawWrite();
  }
  if (W.bars && a !== 'bars') {
    if (/^(up|down)$/.test(a)) return wBars(a);
    if (a === 'del' || a === 'rest') return wBars('clear');
    if (/^a-?\d$/.test(a)) return wBars('acc', +a.slice(1));
    if (a === 'prev' || a === 'next') {
      const { a: A, z, ja, jz } = spanOf();
      return a === 'prev' ? goTo(A, ja) : goTo(z, Math.min(jz, song.bars[z].notes.length - 1));
    }
    return toast(a === 'tie' ? 'Choose one note for a tie.' : 'Choose one note to change its length.');
  }
  const T = target();
  if (/^b\d/.test(a) || a === 'dot' || a === 'trip') {
    const p = Object.assign({}, W.pen);
    if (a === 'dot') {
      p.dots = p.dots ? 0 : 1;
      if (p.dots) p.t = 0;
    } else if (a === 'trip') {
      p.t = p.t ? 0 : 1;
      if (p.t) p.dots = 0;
      if (p.t && (p.b < 2 || p.b > 16)) p.b = 8;
    } else p.b = +a.slice(1);
    if (W.typing) {
      W.pen = p;
      return drawWrite();
    }
    const n = wAt(),
      r = wTry(() => {
        const q = Compose.steady(song, W.i, () => Compose.put(song, W.i, W.j, n, p));
        if (!q.why) {
          W.i = q.first.i;
          W.j = q.first.j;
        }
        return q;
      });
    if (!r) return;
    W.pen = p;
    if (r.gone) toast('The notes after it were written over. Undo brings them back.');
    drawWrite();
    return sayNote(wAt());
  }
  if (a === 'prev') return wStep(-1);
  if (a === 'next') return wStep(1);
  if (a === 'rest') {
    if (W.typing) return writeNote(W, { r: 1 });
    a = 'del';
  }
  if (a === 'del') {
    if (W.typing) {
      /* back over what was written last */
      let { i, j } = W;
      if (j > 0) j--;
      else if (i > 0) {
        i--;
        j = song.bars[i].notes.length - 1;
      } else return;
      if (song.bars[i].notes[j].r) return goTo(i, j);
      W.i = i;
      W.j = j;
    }
    wTry(() => {
      const p = Compose.steady(song, W.i, () => Compose.clear(song, W.i, W.j));
      W.i = p.i;
      W.j = p.j;
      W.typing = true;
      W.last = null;
    });
    return;
  }
  if (a === 'bars') {
    W.bars = W.bars ? null : { a: W.i, z: W.i };
    return drawWrite();
  }
  if (a === 'tie' && W.typing && T && !drums())
    return writeNote(W, { d: stepOf(T), al: T.n.a + altShift(T) }, T.n);
  if (!T || T.n.r) return toast('Choose a note first: tap it.');
  if (drums() && /^(a-?\d|up|down|oup|odown|tie)$/.test(a)) return;
  if (/^a-?\d$/.test(a)) return repitch(T, stepOf(T), +a.slice(1));
  if (a === 'up') return repitch(T, stepOf(T) + 1);
  if (a === 'down') return repitch(T, stepOf(T) - 1);
  /* an octave keeps the sharp or flat */
  if (a === 'oup' || a === 'odown')
    return repitch(T, stepOf(T) + (a === 'oup' ? 7 : -7), viewBar(T.i).notes[T.j].a);
  if (a === 'tie') {
    const L = song.bars.flatMap((b, i) => b.notes.map((n, j) => ({ n, i, j }))),
      q = L[L.findIndex(x => x.n === T.n) + 1];
    if (!T.n.tie && !(q && !q.n.r && q.n.s === T.n.s && q.n.o === T.n.o))
      return toast('A tie needs the same note straight after it.');
    wTry(() => Compose.steady(song, T.i, () => (T.n.tie ? delete T.n.tie : (T.n.tie = 1), {})));
  }
}
/* the sharp or flat as the player reads it, against the one that is kept */
const altShift = p => {
  const v = viewBar(p.i).notes[p.j];
  return (v.a ?? 0) - (wAt(p).a ?? 0);
};

/* ---- bars ---- */
const spanOf = () => {
  const { a, z, ja, jz } = W.bars,
    part = ja !== undefined,
    turned = z < a || (part && z === a && jz < ja);
  return {
    a: Math.min(a, z),
    z: Math.max(a, z),
    ja: part ? (turned ? jz : ja) : 0,
    jz: part ? (turned ? ja : jz) : Infinity,
    part,
  };
};
/* is note j of bar i among the chosen ones */
const chosen = (i, j, S = spanOf()) =>
  (i > S.a || (i === S.a && j >= S.ja)) && (i < S.z || (i === S.z && j <= S.jz));
function wBars(k, al) {
  const S0 = spanOf(),
    { a, z } = S0,
    n = z - a + 1,
    inIt = (i, j) => chosen(i, j, S0);
  /* after a tool, the next tap begins a new choice */
  delete W.bars.on;
  if (k === 'done') {
    W.bars = null;
    return drawWrite();
  }
  if (k === 'copy' && S0.part) {
    const seq = [];
    for (let i = a; i <= z; i++)
      song.bars[i].notes.forEach((n, j) => {
        if (!inIt(i, j)) return;
        const v = viewBar(i).notes[j];
        seq.push({
          full: n.full,
          tie: n.tie,
          pen: lenOf(n),
          x: n.r ? { r: 1 } : drums() ? { h: Compose.copy(n.h) } : { d: Compose.diat(v), al: v.a },
        });
      });
    clip = { seq, drums: drums() };
    toast(`${many(seq.filter(q => !q.x.r).length, 'note')} copied. Tap where they should go, then Paste.`);
    return drawWrite();
  }
  if (k === 'copy') {
    clip = {
      bars: Compose.copy(song.bars.slice(a, z + 1)).map((b, q) => ({
        time: b.time,
        view: Compose.copy(viewBar(a + q).notes),
      })),
      drums: drums(),
    };
    toast(`${many(n, 'bar')} copied. Tap where they should go, then Paste.`);
    return drawWrite();
  }
  if (k === 'paste') {
    if (!clip) return;
    if (clip.drums !== drums()) return toast('Drum notes and pitched notes cannot be mixed.');
    if (clip.seq) {
      let at = { i: a, j: S0.ja },
        first = null,
        last = null;
      const r = wTry(() => {
        for (const c of clip.seq) {
          while (at.i >= song.bars.length) Compose.more(song);
          if (c.full) {
            at = { i: at.i + 1, j: 0 };
            continue;
          }
          const q = Compose.steady(song, at.i, () => putNote(at, c.x, c.pen));
          if (q.why) return q;
          if (c.tie && !c.x.r) wAt(q.last).tie = 1;
          first = first || q.first;
          last = q.last;
          at = q.next;
        }
        Compose.steady(song, a, () => ({}));
      });
      if (r && first) {
        W.bars = { a: first.i, ja: first.j, z: last.i, jz: last.j, free: 1 };
        drawWrite(true);
      }
      return;
    }
    const r = wTry(
      () => {
        const need = a + clip.bars.length - song.bars.length;
        for (let q = 0; q < need; q++) everySong().forEach(s => Compose.more(s));
        wV = Music.view(Music.finger(song, set), set);
        for (let q = 0; q < clip.bars.length; q++)
          if (
            Math.abs(Music.barLen(song.bars[a + q]) - (clip.bars[q].time[0] * 96) / clip.bars[q].time[1]) >
            0.01
          )
            return { why: `The copied bars are in ${clip.bars[q].time.join('/')}, so they do not fit here.` };
        Compose.steady(
          song,
          a + clip.bars.length,
          () => {
            clip.bars.forEach((c, q) => {
              const b = song.bars[a + q],
                v = viewBar(a + q);
              b.notes = Compose.copy(c.view).map(n => {
                for (const s of ['x', 'y', 'sy0', 'sy1', 'want', 'held', 'un', 'warn', 'snd', 'm', 'fg'])
                  delete n[s];
                return n;
              });
              if (!drums()) {
                const N = b.notes.filter(n => !n.r),
                  A = N.map(n => [Compose.diat(n), n.a]);
                N.forEach(n => delete n.acc);
                N.forEach((n, x) => Compose.pitch(song, b, v, n, A[x][0], A[x][1]));
              }
            });
          },
          2,
        );
      },
      song.bars.length < a + clip.bars.length,
    );
    if (r) {
      W.bars = { a, z: a + clip.bars.length - 1 };
      drawWrite(true);
    }
    return;
  }
  if (k === 'addz')
    return void (
      wTry(
        () => everySong().forEach(s => (z + 1 < s.bars.length ? Compose.insert(s, z + 1) : Compose.more(s))),
        true,
      ) && ((W.bars = { a: z + 1, z: z + 1 }), wPlace(z + 1), drawWrite(true))
    );
  if (k === 'add')
    return void (
      wTry(() => everySong().forEach(s => Compose.insert(s, a)), true) &&
      ((W.bars = { a, z: a }), wPlace(a), drawWrite(true))
    );
  if (k === 'cut') {
    if (!wTry(() => everySong().forEach(s => Compose.remove(s, a, z)), true)) return;
    const i = Math.min(a, song.bars.length - 1);
    W.bars = { a: i, z: i };
    wPlace(i);
    toast(
      `${many(n, 'bar')} removed${band() ? ' from every part' : ''}. Undo brings ${n === 1 ? 'it' : 'them'} back.`,
    );
    return drawWrite(true);
  }
  if (k === 'clear' && S0.part) {
    wTry(() => {
      Compose.steady(song, a, () => {
        for (let i = z; i >= a; i--)
          for (let j = song.bars[i].notes.length - 1; j >= 0; j--)
            if (inIt(i, j) && !song.bars[i].notes[j].r) Compose.clear(song, i, j);
      });
    });
    return goTo(a, Math.min(S0.ja, song.bars[a].notes.length - 1));
  }
  if (k === 'clear')
    return void (
      wTry(() => {
        Compose.steady(song, z + 1, () => {
          for (let i = a; i <= z; i++) {
            const C = Compose.cap(song, i),
              b = song.bars[i];
            b.notes = Compose.rests(b, 0, C);
          }
        });
      }) && wPlace(a)
    );
  if (/^(up|down|oup|odown|acc)$/.test(k)) {
    if (drums()) return;
    const by = { up: 1, down: -1, oup: 7, odown: -7, acc: 0 }[k];
    wTry(() => {
      const V0 = wV;
      /* notes beside the chosen ones keep their sound */
      Compose.steady(
        song,
        a,
        () => {
          for (let i = a; i <= z; i++) {
            const N = song.bars[i].notes
                .map((n, j) => [n, V0.bars[i].notes[j], j])
                .filter(x => !x[0].r && inIt(i, x[2])),
              A = N.map(([, v]) => [Compose.diat(v), v.a]);
            N.forEach(([n]) => {
              delete n.acc;
              delete n.was;
            });
            N.forEach(([n], x) => {
              /* an octave keeps the sharps and flats; a step stays in the key */
              const d = A[x][0],
                ka = Compose.keyAlt(V0.bars[i].key, d);
              Compose.pitch(
                song,
                song.bars[i],
                V0.bars[i],
                n,
                d + by,
                k === 'acc'
                  ? al
                  : Math.abs(by) === 7
                    ? A[x][1]
                    : Compose.keyAlt(V0.bars[i].key, d + by) + (A[x][1] - ka),
              );
            });
          }
        },
        z - a + 6,
      );
    });
    return;
  }
  const N = song.bars.slice(a, z + 1).flatMap((b, q) => b.notes.filter((n, j) => inIt(a + q, j))),
    S = N.filter(n => !n.r);
  if (k === 'slur' || k === 'loud' || k === 'soft') {
    if (S.length < 2) return toast('Choose at least two notes.');
    const f = S[0],
      l = S[S.length - 1];
    wTry(() => {
      if (k === 'slur') {
        const has = f.ss && l.se;
        S.forEach(n => {
          delete n.ss;
          delete n.se;
        });
        if (!has) f.ss = l.se = 1;
      } else {
        const h = k === 'loud' ? '<' : '>',
          has = f.hp === h;
        S.forEach(n => {
          delete n.hp;
          delete n.hpe;
        });
        if (!has) {
          f.hp = h;
          l.hpe = 1;
        }
      }
    });
    return;
  }
  if (k === 'rep') {
    wTry(() => {
      const has = song.bars[a].rs && song.bars[z].re;
      everySong().forEach(s => {
        if (!s.bars[z]) return;
        s.bars[a].rs = has ? 0 : 1;
        s.bars[z].re = has ? 0 : 1;
      });
    }, true);
  }
}
/* the writing place moves to the start of bar i */
function wPlace(i) {
  W.i = i;
  W.j = 0;
  W.last = null;
  W.typing = !wAt() || wAt().r === 1;
  if (!W.typing) W.pen = lenOf(wAt());
}

/* ---- the page ---- */
const wSize = () => {
  const w = Math.min(1100, $('wScroll').clientWidth - 28 || 340);
  return { w, s: (land() ? 7.6 : w < 520 ? 8.8 : 10) * Math.max(0.8, Math.min(1.4, V.zoom / 100)) };
};
function drawWrite(see) {
  if (view !== 'write') return;
  wV = Music.view(song, set);
  if (drums()) wV = Object.assign({}, song, { perc: 1 });
  const { w, s } = wSize(),
    L = Engrave.pack(wV, w / s, 0, wV.bars.length, w < 520 ? 3 : 6, true),
    look = Object.assign(LOOK(), { color: 0, plain: 1 }),
    old = wL && wL.w === w && wL.s === s ? wL.rows : [],
    box = $('wLines');
  pull.hidden = true;
  $('wScroll').append(pull);
  const rows = L.map((ix, k) => {
    const p = wV.bars[ix[0] - 1],
      last = k === L.length - 1,
      id = JSON.stringify([ix, ix.map(i => wV.bars[i]), p && p.time, p && p.key, last, look, set.inst]);
    if (old[k] && old[k].id === id) return old[k];
    const D = Engrave.line(wV, ix, w, s, Object.assign({ last }, look));
    return { id, ix, D };
  });
  while (box.children.length > rows.length) box.lastChild.remove();
  rows.forEach((r, k) => {
    let el = box.children[k];
    if (!el) {
      el = document.createElement('div');
      el.className = 'wl';
      box.append(el);
    }
    el.dataset.k = k;
    if (el.dataset.id !== r.id.length + ':' + k || old[k] !== r) {
      el.innerHTML = Engrave.svg(r.D) + '<svg class="wo" aria-hidden="true"></svg>';
      el.dataset.id = r.id.length + ':' + k;
    }
    const o = el.lastChild;
    o.setAttribute('viewBox', `0 0 ${r.D.w} ${r.D.h}`);
    o.innerHTML = marksOn(r, s);
  });
  wL = { w, s, rows };
  const T = target();
  $('wTitle').textContent = rec.tracks[0].song.title || 'Untitled';
  $('wPart').textContent = written();
  $('wPart').hidden = !written();
  $('wUndo').disabled = !W.un.length;
  $('wRedo').disabled = !W.re.length;
  $('wHow').textContent = whereText();
  drawTools(T);
  ends();
  if (!W.typing && !W.bars && T && !T.n.r && !drums()) handle(T, s);
  /* messages stand just above the tools */
  $('wMain').style.setProperty(
    '--wf',
    $('wMain').getBoundingClientRect().bottom - $('wScroll').getBoundingClientRect().bottom + 'px',
  );
  document.body.style.setProperty(
    '--wb',
    innerHeight - $('wScroll').getBoundingClientRect().bottom + 10 + 'px',
  );
  if (see) wSee();
}
const whereText = () => {
  if (W.bars) {
    const { a, z, part } = spanOf();
    if (part) {
      const k = song.bars
        .slice(a, z + 1)
        .reduce((t, b, q) => t + b.notes.filter((n, j) => !n.r && chosen(a + q, j)).length, 0);
      return `${many(k, 'note')} chosen`;
    }
    return a === z ? `Bar ${a + 1} chosen` : `Bars ${a + 1} to ${z + 1} chosen`;
  }
  const b = song.bars[W.i],
    n = wAt();
  if (!n) return '';
  if (W.typing) {
    const t = Compose.startsOf(b)[W.j] / beatOf(b),
      q = Math.floor(t + 0.001);
    return `Bar ${W.i + 1}, beat ${q + 1}${t - q > 0.01 ? '+' : ''}`;
  }
  const l = LEN.find(l => l[0] === n.b);
  return `Bar ${W.i + 1}: ${drums() ? struck(n) : Music.nameOf(viewBar(W.i).notes[W.j])}, ${n.dots ? 'dotted ' : ''}${l ? l[1].toLowerCase() : ''}`;
};
/* the left or right side of a note */
const edgeX = (D, i, j, right, s) => {
  const g = D.at[i + ':' + j];
  return g ? g.cx + (right ? 1.3 : -1.3) * s : right ? D.boxes[i].x1 : D.boxes[i].x0;
};
/* where the next note goes, the chosen note, or the chosen bars */
function marksOn(r, s) {
  let t = '';
  const D = r.D,
    y0 = D.top - 1.6 * s,
    h = D.bot - D.top + 3.2 * s;
  for (const i of r.ix) {
    const b = D.boxes[i];
    if (song.bars[i].bad)
      t += `<rect class="wbad" x="${b.x0}" y="${y0}" width="${b.x1 - b.x0}" height="${h}"/>`;
    if (W.bars && i >= spanOf().a && i <= spanOf().z) {
      const S = spanOf(),
        x = S.part && i === S.a ? edgeX(D, i, S.ja, 0, s) : b.x0,
        x1 = S.part && i === S.z ? edgeX(D, i, S.jz, 1, s) : b.x1;
      t += `<rect class="wsel" x="${x}" y="${y0}" width="${Math.max(0, x1 - x)}" height="${h}"/>`;
    }
  }
  if (W.bars || !r.ix.includes(W.i)) return t;
  const g = D.at[W.i + ':' + W.j],
    H = D.hits.find(q => q.i === W.i && q.j === W.j);
  if (!g || !H) return t;
  if (W.typing) {
    const n = wAt(),
      x = n.full ? D.boxes[W.i].n0 : H.x0;
    t += `<rect class="wcur" x="${x - 0.2 * s}" y="${y0}" width="${2.2 * s}" height="${h}" rx="3"/><path class="wcl" d="M${x - 0.2 * s} ${y0}V${y0 + h}"/>`;
  } else
    t += `<rect class="wsel" x="${g.cx - 1.3 * s}" y="${y0}" width="${2.6 * s}" height="${h}" rx="4"/><g class="wlit">${Engrave.heads(D, W.i, W.j, s)}</g>`;
  return t;
}
/* the chosen note can be pulled up and down */
function handle(T, s) {
  const k = wL.rows.findIndex(r => r.ix.includes(T.i)),
    el = $('wLines').children[k],
    g = wL.rows[k].D.at[T.i + ':' + T.j];
  if (!el || !g || g.y === undefined) return;
  const R = el.firstChild.getBoundingClientRect(),
    E = el.getBoundingClientRect(),
    q = R.width / wL.rows[k].D.w || 1,
    d = pull;
  el.append(d);
  d.hidden = false;
  d.style.left = R.left - E.left + g.cx * q - 22 + 'px';
  d.style.top = R.top - E.top + g.y * q - 22 + 'px';
}
{
  const d = pull;
  let y = 0,
    d0 = 0,
    now = 0;
  d.onpointerdown = e => {
    d.setPointerCapture(e.pointerId);
    y = e.clientY;
    d0 = now = stepOf(W);
    d.classList.add('on');
  };
  d.onpointermove = e => {
    if (!d.classList.contains('on')) return;
    now = d0 + Math.round((y - e.clientY) / (wL.s / 2));
    d.style.transform = `translateY(${((d0 - now) * wL.s) / 2}px)`;
    d.textContent = now === d0 ? '' : Music.LET[((now % 7) + 7) % 7];
  };
  d.onpointerup = d.onpointercancel = e => {
    if (!d.classList.contains('on')) return;
    d.classList.remove('on');
    d.style.transform = '';
    d.textContent = '';
    pulled = Date.now();
    if (e.type === 'pointerup' && now !== d0) repitch(W, now);
  };
}
/* keep the place where the writing goes on in sight */
function wSee() {
  const k = wL.rows.findIndex(r => r.ix.includes(W.bars ? W.bars.z : W.i)),
    el = $('wLines').children[k],
    S = $('wScroll');
  if (!el) return;
  const a = el.offsetTop - S.offsetTop,
    z = a + el.offsetHeight;
  if (a < S.scrollTop + 4) S.scrollTop = Math.max(0, a - 6);
  else if (z > S.scrollTop + S.clientHeight - 4) S.scrollTop = z - S.clientHeight + 6;
}
/* the note nearest to a point on the screen, and how high on the staff the point is */
function noteUnder(cx, cy) {
  const L = [...$('wLines').children];
  if (!L.length) return null;
  const el = L.reduce((a, b) => {
      const d = q => {
        const R = q.getBoundingClientRect();
        return cy < R.top ? R.top - cy : cy > R.bottom ? cy - R.bottom : 0;
      };
      return d(b) < d(a) ? b : a;
    }),
    r = wL.rows[+el.dataset.k],
    D = r.D,
    R = el.firstChild.getBoundingClientRect(),
    q = D.w / R.width,
    x = (cx - R.left) * q,
    i = r.ix.find(i => x < D.boxes[i].x1) ?? r.ix[r.ix.length - 1],
    H = D.hits.filter(h => h.i === i),
    h =
      H.find(h => x >= h.x0 && x < h.x1) ||
      H.reduce((a, b) => (Math.abs(b.cx - x) < Math.abs(a.cx - x) ? b : a));
  return { i, j: h.j, p: Math.max(-9, Math.min(17, Math.round(((D.bot - (cy - R.top) * q) * 2) / wL.s))) };
}
$('wLines').onclick = e => {
  const el = e.target.closest('.wl');
  if (!el || e.target === pull || Date.now() - pulled < 80) return;
  const { i, j, p } = noteUnder(e.clientX, e.clientY),
    n = song.bars[i].notes[j];
  /* the page stays with the note that is being put right */
  if (playing) W.follow = false;
  if (e.shiftKey) {
    const S = W.bars && W.bars.free ? W.bars : { a: W.i, ja: W.j };
    W.bars = { a: S.a, ja: S.ja, z: i, jz: j, free: 1 };
    return drawWrite();
  }
  if (W.bars && !W.bars.free) {
    /* the first tap chooses a bar, the next one stretches to it */
    const { a, z } = spanOf();
    W.bars = a === z && i !== a && W.bars.on ? { a, z: i } : { a: i, z: i, on: 1 };
    wPlace(Math.min(W.bars.a, W.bars.z));
    return drawWrite();
  }
  const here = !W.bars && W.typing && W.i === i && W.j === j;
  if (!n.r) {
    goTo(i, j);
    return sayNote(wAt());
  }
  /* a tap chooses a rest. Another tap writes a note there, as high as the tap */
  if (!here) {
    goTo(i, j);
    if (!mem.get('tipRest')) {
      mem.set('tipRest', 1);
      toast('Tap a key to write a note here, or tap the staff again.', 5000);
    }
    return;
  }
  W.typing = false;
  const at = { i, j };
  if (drums()) {
    const { own, list } = drumsOf(),
      L = list.map(k => headOf(k, own)),
      c = L.reduce((a, b) => (Math.abs(b[0] - p) < Math.abs(a[0] - p) ? b : a));
    return writeNote(at, { h: [c] });
  }
  writeNote(at, { d: p + { G: 30, F: 18, C3: 24, C4: 22 }[viewBar(i).clef] });
};
/* only the marks: while a choice is being stretched */
function drawMarks() {
  wL.rows.forEach((r, k) => {
    const o = $('wLines').children[k].querySelector('.wo'),
      w = o.querySelector('.wn');
    o.innerHTML = marksOn(r, wL.s);
    if (w) o.append(w);
  });
  $('wHow').textContent = whereText();
  ends();
}
/* a handle at each end of what is chosen */
function ends() {
  for (const [id, right] of [
    ['wA', 0],
    ['wZ', 1],
  ]) {
    const d = $(id);
    if (!W.bars) {
      d.hidden = true;
      continue;
    }
    const S = spanOf(),
      i = right ? S.z : S.a,
      k = wL.rows.findIndex(r => r.ix.includes(i)),
      el = $('wLines').children[k];
    if (!el) continue;
    const D = wL.rows[k].D,
      R = el.firstChild.getBoundingClientRect(),
      E = $('wScroll').getBoundingClientRect(),
      q = R.width / D.w || 1,
      x = S.part ? edgeX(D, i, right ? S.jz : S.ja, right, wL.s) : right ? D.boxes[i].x1 : D.boxes[i].x0;
    d.hidden = false;
    d.style.left = R.left - E.left + x * q - 22 + 'px';
    d.style.top = R.top - E.top + $('wScroll').scrollTop + (D.top - 1.6 * wL.s) * q + 'px';
    d.style.height = (D.bot - D.top + 3.2 * wL.s) * q + 'px';
  }
}
for (const id of ['wA', 'wZ']) {
  const d = $(id);
  let fix = null;
  d.onpointerdown = e => {
    d.setPointerCapture(e.pointerId);
    e.preventDefault();
    const S = spanOf(),
      n = song.bars[S.z].notes.length - 1;
    W.follow = false;
    fix = id === 'wA' ? { i: S.z, j: Math.min(S.jz, n) } : { i: S.a, j: S.ja };
  };
  d.onpointermove = e => {
    if (!fix) return;
    const h = noteUnder(e.clientX, e.clientY);
    W.bars = { a: fix.i, ja: fix.j, z: h.i, jz: h.j, free: 1 };
    drawMarks();
  };
  d.onpointerup = d.onpointercancel = () => {
    if (!fix) return;
    fix = null;
    pulled = Date.now();
    drawWrite();
  };
}
/* with a mouse: press and draw over the notes */
{
  let from = null;
  $('wLines').addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button === 0 && !e.shiftKey)
      from = { x: e.clientX, y: e.clientY, on: false };
  });
  addEventListener('pointermove', e => {
    if (!from) return;
    if (!from.on) {
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < 12) return;
      from.on = true;
      from.at = noteUnder(from.x, from.y);
      W.follow = false;
    }
    const h = noteUnder(e.clientX, e.clientY);
    W.bars = { a: from.at.i, ja: from.at.j, z: h.i, jz: h.j, free: 1 };
    drawMarks();
  });
  for (const t of ['pointerup', 'pointercancel'])
    addEventListener(t, () => {
      if (from && from.on) {
        pulled = Date.now();
        drawWrite();
      }
      from = null;
    });
}
/* the sounding note while it plays */
let wNow = null;
function paintWrite() {
  if (view !== 'write' || !wL) return;
  const e = playing && TL.ev[evAt(tick + 0.05 / spt())],
    id = e ? e.i + ':' + e.j : '';
  if (id === wNow) return;
  wNow = id;
  document.querySelectorAll('#wLines .wn').forEach(x => x.remove());
  if (!e) return;
  const k = wL.rows.findIndex(r => r.ix.includes(e.i));
  if (k < 0) return;
  const D = wL.rows[k].D,
    g = D.at[id],
    el = $('wLines').children[k],
    s = wL.s;
  if (!g) return;
  el.querySelector('.wo').insertAdjacentHTML(
    'beforeend',
    `<g class="wn"><rect x="${g.cx - 1}" y="${D.top - 1.6 * s}" width="2.2" height="${D.bot - D.top + 3.2 * s}"/></g>`,
  );
  if (!W.follow) return;
  const S = $('wScroll'),
    a = el.offsetTop - S.offsetTop;
  if (a < S.scrollTop || a + el.offsetHeight > S.scrollTop + S.clientHeight) S.scrollTop = a - 6;
}
function writeIcon() {
  $('wGo').innerHTML = playing
    ? '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M5 3h5v18H5zM14 3h5v18h-5z"/></svg>'
    : '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M6 3l15 9-15 9z"/></svg>';
  $('wGo').setAttribute('aria-label', playing ? 'Stop' : 'Play from here');
  if (!playing) paintWrite();
  followBtn();
}
$('wGo').onclick = () => {
  if (playing) return stop();
  /* from the writing place, or from the start when nothing comes after it */
  const E = TL.ev,
    from = E.find(e => e.i > W.i || (e.i === W.i && e.j >= W.j));
  tick = from && E.some(e => e.t >= from.t - 0.01 && !e.n.r) ? from.t : 0;
  wNow = null;
  W.follow = true;
  start();
};
/* the page waits at the note that was tapped, until it is asked to go along again */
const followBtn = () => ($('wFollow').hidden = !playing || W.follow);
$('wFollow').onclick = () => {
  W.follow = true;
  wNow = null;
  followBtn();
};
for (const t of ['wheel', 'touchmove'])
  $('wScroll').addEventListener(
    t,
    () => {
      if (!playing || !W.follow) return;
      W.follow = false;
      followBtn();
    },
    { passive: true },
  );

/* ---- the tools and the keys ---- */
const wGlyph = (k, x, y, s) => Engrave.glyph(k, x, y, s),
  wPic = (body, w = 26) =>
    `<svg width="${w}" height="34" viewBox="0 0 ${w} 34" fill="currentColor" stroke="none" aria-hidden="true">${body}</svg>`,
  notePic = b => {
    const s = 7.4,
      x = b >= 8 ? 5 : 8;
    if (b === 1) return wPic(wGlyph('headWhole', 6, 20, s));
    return wPic(
      wGlyph(b === 2 ? 'headHalf' : 'headBlack', x, 27, s) +
        `<path d="M${x + 1.1 * s} 26V4" stroke="currentColor" stroke-width="1.300"/>` +
        (b > 4
          ? wGlyph(b === 8 ? 'flag1u' : b === 16 ? 'flag2u' : 'flag3u', x + 1.02 * s, 4.5, s * 0.86)
          : ''),
    );
  };
/* the piano shows the notes as the player reads them, over the range of the instrument. Drums have a pad each */
function wKeys() {
  const K = $('wKeys');
  if (drums()) {
    K.className = 'pads';
    K.innerHTML = drumsOf()
      .list.map(k => `<button data-n="${k}">${Music.PNAME[k]}</button>`)
      .join('');
    return;
  }
  K.className = '';
  const v = viewBar(0),
    I = INST[set.inst],
    shift = v.clef === 'G' && !set.conc ? I.tc : 0,
    lo = Math.max(24, I.lo - shift - 2),
    hi = Math.min(108, I.hi - shift + 2),
    WHITE = [0, 2, 4, 5, 7, 9, 11];
  let t = '',
    n = 0,
    a = lo,
    z = hi;
  while (!WHITE.includes(a % 12)) a--;
  while (!WHITE.includes(z % 12)) z++;
  for (let m = a; m <= z; m++) {
    const w = WHITE.indexOf(m % 12);
    if (w >= 0) {
      t += `<button class="wk" data-n="${m}" style="left:${n * 44}px" aria-label="${Music.LET[w]}${Math.floor(m / 12) - 1}"><i>${Music.LET[w]}</i></button>`;
      n++;
    } else
      t += `<button class="bk" data-n="${m}" style="left:${n * 44 - 15}px" aria-label="${Music.LET[WHITE.indexOf((m % 12) - 1)]} sharp ${Math.floor(m / 12) - 1}"></button>`;
  }
  K.innerHTML = `<div style="width:${n * 44}px">${t}</div>`;
  const mid = K.querySelector(`[data-n="${v.clef === 'G' ? 67 : 53}"]`);
  if (mid) K.scrollLeft = mid.offsetLeft - K.clientWidth / 2 + 22;
}
$('wKeys').onclick = e => {
  const b = e.target.closest('[data-n]');
  if (b) wPlay(drums() ? b.dataset.n : +b.dataset.n);
};
$('wUndo').onclick = () => wBack(W.un, W.re);
$('wRedo').onclick = () => wBack(W.re, W.un);
$('wBackBtn').onclick = () => show('play');
/* ---- signs for one note and one bar ---- */
const keyText = k => {
  const M7 = ['C♭', 'G♭', 'D♭', 'A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯'],
    m7 = ['A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯', 'G♯', 'D♯', 'A♯'];
  return `${M7[k + 7]} major, ${m7[k + 7]} minor (${k ? Math.abs(k) + (k > 0 ? '♯' : '♭') : 'none'})`;
};
function keyFrom(s, i, by) {
  if (s && s.bars[i] && s.bars[i].clef !== 'P') Compose.rekey(s, i, by);
}
/* another clef for the same sounds. In the treble clef a brass part is written in the instrument's own key */
function reclef(s, i, z, clef) {
  const tc = b =>
    b.clef === 'G' && !s.concert ? (typeof s.srcTr === 'number' ? s.srcTr : INST[s.src || set.inst].tc) : 0;
  Music.derive(s);
  for (let q = i; q < z; q++) {
    const b = s.bars[q],
      a = tc(b);
    b.clef = clef;
    const by = a - tc(b);
    if (!by) continue;
    const pc = ((by % 12) + 12) % 12;
    let k = b.key + Music.FIFTHS[pc];
    if (k > 6) k -= 12;
    if (k < -6) k += 12;
    b.key = k;
    b.notes.forEach(n => {
      if (n.r) return;
      const p = Compose.spell(k, n.m + by);
      n.s = Music.LET[((p.d % 7) + 7) % 7];
      n.o = Math.floor(p.d / 7);
      delete n.acc;
      n.to = p.al;
    });
  }
  Music.derive(s);
  s.bars.forEach(b =>
    b.notes.forEach(n => {
      if (n.to === undefined) return;
      if (n.a !== n.to) {
        n.acc = n.to;
        Music.derive(s);
      }
      delete n.to;
    }),
  );
}

/* ---- a new piece ---- */
const CLEFS = k => {
    const I = INST[k];
    return I.kind === 'perc'
      ? ['P']
      : I.home
        ? [I.home]
        : I.tc && /valve|slide/.test(I.kind)
          ? ['G', 'F']
          : ['G', 'F'];
  },
  clefFor = k =>
    CLEFS(k).length === 1 ? CLEFS(k)[0] : k === 'trombone' || k === 'tuba' || k === 'timpani' ? 'F' : 'G';
/* a part with empty bars. like: the bars it has to match, as they sound */
function emptyPart(k, clef, like) {
  const I = INST[k],
    tc = clef === 'G' ? I.tc : 0,
    up = Music.FIFTHS[((-tc % 12) + 12) % 12];
  const s = {
    title: like.title,
    tempo: like.tempo,
    inst: k,
    src: k,
    sys: [],
    pages: [],
    notes: [],
    parts: 1,
    v: 4,
    bars: like.bars.map(b => {
      let key = b.key + (clef === 'P' ? 0 : up);
      if (key > 7) key -= 12;
      if (key < -7) key += 12;
      const c = Compose.bar(b.time, clef === 'P' ? 0 : key, clef);
      if (b.short) c.notes = Compose.rests(c, 0, b.short);
      for (const x of [
        'rs',
        're',
        'volta',
        'vs',
        'times',
        'segno',
        'coda',
        'tocoda',
        'fine',
        'jump',
        'al',
        'au',
      ])
        if (b[x]) c[x] = b[x];
      return c;
    }),
  };
  return s;
}
$('nwInst').innerHTML = $('waInst').innerHTML = $('inst').innerHTML;
$('nwKey').innerHTML = KEYS.map(k => `<option value="${k}">${keyText(k)}</option>`).join('');
$('nwTime').innerHTML = TIMES.map(t => `<option>${t}</option>`).join('');
$('nwBpm').innerHTML = $('bpm').innerHTML;
const nwFill = () => {
  const k = $('nwInst').value,
    C = CLEFS(k);
  $('nwClefRow').hidden = C.length < 2;
  $('nwClef').value = clefFor(k);
  $('nwKeyRow').hidden = C[0] === 'P';
};
$('nwInst').onchange = nwFill;
$('newBtn').onclick = () => {
  $('openDlg').close();
  $('nwForm').reset();
  $('nwInst').value = pickInst(mem.get('inst')) || 'trumpet';
  $('nwKey').value = 0;
  $('nwTime').value = '4/4';
  $('nwBpm').value = 100;
  nwFill();
  $('nwDlg').showModal();
};
$('nwForm').onsubmit = e => {
  e.preventDefault();
  const k = $('nwInst').value,
    clef = $('nwClefRow').hidden ? clefFor(k) : $('nwClef').value,
    time = $('nwTime').value.split('/').map(Number),
    title = $('nwTitle').value.replace(/\s+/g, ' ').trim() || 'New song',
    tc = clef === 'G' ? INST[k].tc : 0;
  let key = clef === 'P' ? 0 : +$('nwKey').value + Music.FIFTHS[((tc % 12) + 12) % 12];
  const s = emptyPart(k, clef, {
    title,
    tempo: +$('nwBpm').value,
    bars: Array.from({ length: 8 }, (_, i) => ({ time, key, au: i > 0 })),
  });
  if (clef !== 'P') s.bars.forEach(b => (b.key = +$('nwKey').value));
  const r = {
    id: 's' + Date.now(),
    when: Date.now(),
    made: 1,
    title,
    files: [{}],
    cur: 0,
    tracks: [{ song: s, set: Object.assign(defaults(s), { inst: k }), file: 0, vol: 0, name: '' }],
  };
  mem.set('inst', INST[k].kind === 'perc' ? mem.get('inst') || 'trumpet' : k);
  newMusic();
  $('nwDlg').close();
  use(r, 'write');
};
$('editBtn').onclick = () => {
  $('menuDlg').close();
  show('write');
};

/* ---- the parts of the piece, its title and the way back to the original ---- */
function wPart(k) {
  const o = 'octWas' in tr();
  rec.cur = k;
  song = tr().song;
  set = tr().set;
  if (!song.tempo) song.tempo = base();
  if (!o) set.oct = song.oct || 0;
  Music.finger(song, set);
  bad = Music.check(song);
  wL = null;
  wV = Music.view(song, set);
  wPlace(Math.min(W.i, song.bars.length - 1));
  W.bars = null;
  live(retime);
  mix();
  wKeys();
}
function fillParts() {
  $('wpL').innerHTML = rec.tracks
    .map(
      (t, i) =>
        `<li><button data-i="${i}" aria-pressed="${i === rec.cur}">${esc(trackName(t) || INST[t.set.inst].short)}</button>${rec.tracks.length > 1 ? `<button class="ix" data-x="${i}" aria-label="Remove ${esc(trackName(t))}">${ICO('M6 6l12 12M18 6L6 18')}</button>` : ''}</li>`,
    )
    .join('');
  $('wpOld').hidden = !rec.orig;
  $('wpOld').textContent = 'Go back to the original';
  delete $('wpOld').dataset.sure;
}
$('wMore').onclick = $('wName').onclick = () => {
  fillParts();
  hearNow();
  $('wpDlg').showModal();
};
$('wpL').onclick = e => {
  const b = e.target.closest('[data-i]'),
    x = e.target.closest('[data-x]');
  if (b) {
    if (+b.dataset.i !== rec.cur) {
      wPart(+b.dataset.i);
      persist();
      drawWrite(true);
    }
    return $('wpDlg').close();
  }
  if (!x) return;
  if (!x.dataset.sure) {
    x.dataset.sure = 1;
    x.textContent = 'Remove?';
    return;
  }
  const k = +x.dataset.x;
  wSnap(true);
  rec.tracks.splice(k, 1);
  W.un = [];
  W.re = [];
  rec.cur = Math.max(0, rec.cur - (k <= rec.cur ? 1 : 0));
  delete rec.near;
  wPart(rec.cur);
  wDone(true);
  fillParts();
};
$('wpAdd').onclick = () => {
  $('wpDlg').close();
  $('waInst').value = 'trumpet';
  waFill();
  $('waDlg').showModal();
};
const waFill = () => {
  const k = $('waInst').value;
  $('waClefRow').hidden = CLEFS(k).length < 2;
  $('waClef').value = clefFor(k);
};
$('waInst').onchange = waFill;
$('waForm').onsubmit = e => {
  e.preventDefault();
  const k = $('waInst').value,
    clef = $('waClefRow').hidden ? clefFor(k) : $('waClef').value,
    /* the key as it sounds, from a part that has one */
    t0 = drums() ? rec.tracks.find(t => INST[t.set.inst].kind !== 'perc') || tr() : tr(),
    v = Music.view(t0.song, Object.assign({}, t0.set, { conc: 0 })),
    I = INST[t0.set.inst];
  wSnap(true);
  const s = emptyPart(k, clef, {
    title: rec.tracks[0].song.title,
    tempo: base(),
    bars: t0.song.bars.map((b, i) => {
      const q = v.bars[i],
        tc = q.clef === 'G' ? I.tc : 0,
        C = Compose.cap(t0.song, i);
      let key = q.key + (q.clef === 'P' ? 0 : Music.FIFTHS[((tc % 12) + 12) % 12]);
      return Object.assign({}, b, { key, short: C < Music.barLen(b) - 0.01 ? C : 0 });
    }),
  });
  rec.tracks.forEach(t => (t.name = trackName(t)));
  rec.files.push({});
  rec.tracks.push({
    song: s,
    set: Object.assign(defaults(s), { inst: k, oct: 0 }),
    octWas: 'auto',
    file: rec.files.length - 1,
    vol: 0,
    name: '',
  });
  settle(rec);
  W.un = [];
  W.re = [];
  $('waDlg').close();
  wPart(rec.tracks.length - 1);
  wPlace(0);
  wDone(true);
  toast(`${trackName(tr())} is ready to write.`);
};
$('wpName').onclick = () => {
  $('wpDlg').close();
  names();
};
$('wpOld').onclick = () => {
  const b = $('wpOld');
  if (!b.dataset.sure) {
    b.dataset.sure = 1;
    b.textContent = 'Lose the changes and go back?';
    return;
  }
  const o = rec.orig;
  rec.tracks = o.tracks;
  if (o.voices) rec.voices = o.voices;
  rec.ks = o.ks;
  rec.cur = Math.min(o.cur || 0, o.tracks.length - 1);
  delete rec.orig;
  delete rec.near;
  W.id = null;
  $('wpDlg').close();
  use(rec, 'write');
  toast('The score is as it was when you opened it.');
};
