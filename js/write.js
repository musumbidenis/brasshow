/* ---- writing music: a new piece from nothing, or changes to one that is here. The rules for bars are in compose.js ---- */
const W = {
  i: 0,
  j: 0,
  typing: true /* the next note goes to i,j. When false, the note at i,j is chosen and the tools change it */,
  last: null /* the note written last */,
  pen: { b: 4, dots: 0, t: 0 },
  bars: null /* {a,z} while bars are being chosen */,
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
  loop.on = false;
  $('loop').setAttribute('aria-pressed', false);
  $('loopRow').hidden = true;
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
    b = none ? 0 : Math.min(song.bars.length - 1, TL.ev[evAt(tick)]?.i ?? 0);
  Object.assign(W, { i: b, j: 0, typing: none, last: null, bars: null, over: false });
  if (!none && wAt().r) W.typing = true;
  if (!W.typing) W.pen = lenOf(wAt());
  wL = null;
  wV = Music.view(song, set);
  retime();
  writeIcon();
  wKeys();
  drawWrite(true);
}
/* leaving: bars that were only added to write on go away again */
function closeWrite() {
  stop();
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
  tick = 0;
  loop.a = 0;
  refresh(true);
  loop.b = Math.min(3, clockBars().length - 1);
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
  retime();
  persist();
  drawWrite(true);
}
/* do f; when it gives a reason why it cannot be done, everything is as before and the reason is shown */
function wTry(f, wide) {
  stop();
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
/* put a note where the writing goes on. d: the step as the player reads it, al: its sharp or flat */
function writeNote(at, { d, al, h, r }, tied) {
  const old = wAt(at),
    over = !!old && !old.r && W.typing;
  const res = wTry(() => {
    const i = at.i,
      n = r ? { r: 1 } : h ? { s: 'B', o: 4, h } : {},
      v = viewBar(i);
    if (!r && !h) Object.assign(n, { s: 'C', o: 4 });
    const back = tied && wAt(W.last);
    const q = Compose.steady(song, i, () => {
      if (!r && !h) {
        /* the pitch is set on the bar as it is, then carried into the new note */
        const p = Compose.diat({ s: 'C', o: 0 }) + d - (v.vst || 0);
        n.s = Music.LET[((p % 7) + 7) % 7];
        n.o = Math.floor(p / 7);
      }
      const q = Compose.put(song, i, at.j, n, W.pen);
      if (q.why) return q;
      if (!r && !h) {
        const x = song.bars[q.first.i].notes[q.first.j];
        if (al !== undefined) {
          const chain = chainOf(q.first, q.last);
          Compose.pitch(song, song.bars[q.first.i], v, x, d, al);
          chain.slice(1).forEach(y => {
            y.s = x.s;
            y.o = x.o;
            delete y.acc;
          });
        }
        if (back) back.tie = 1;
      }
      return q;
    });
    if (q.why) return q;
    W.last = r ? null : q.last;
    W.i = q.next.i;
    W.j = q.next.j;
    W.typing = true;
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
  else repitch(W, d, al);
}
function goTo(i, j, typing) {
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
  if (a === 'more') return openSigns();
  if (a === 'bars') {
    W.bars = W.bars ? null : { a: W.i, z: W.i };
    wKeys();
    return drawWrite();
  }
  if (a === 'tie' && W.typing && T && !drums())
    return writeNote(W, { d: stepOf(T), al: T.n.a + altShift(T) }, true);
  if (!T || T.n.r) return toast('Choose a note first: tap it.');
  if (drums() && /^(a-?\d|up|down|tie)$/.test(a)) return;
  if (/^a-?\d$/.test(a)) return repitch(T, stepOf(T), +a.slice(1));
  if (a === 'up') return repitch(T, stepOf(T) + 1);
  if (a === 'down') return repitch(T, stepOf(T) - 1);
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
const spanOf = () => ({ a: Math.min(W.bars.a, W.bars.z), z: Math.max(W.bars.a, W.bars.z) });
function wBars(k) {
  const { a, z } = spanOf(),
    n = z - a + 1;
  /* after a tool, the next tap begins a new choice */
  delete W.bars.on;
  if (k === 'done') {
    W.bars = null;
    wKeys();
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
  if (/^(up|down|oup|odown)$/.test(k)) {
    if (drums()) return;
    const by = { up: 1, down: -1, oup: 7, odown: -7 }[k];
    wTry(() => {
      const V0 = wV;
      Compose.steady(song, z + 1, () => {
        for (let i = a; i <= z; i++) {
          const N = song.bars[i].notes.map((n, j) => [n, V0.bars[i].notes[j]]).filter(x => !x[0].r),
            A = N.map(([, v]) => [Compose.diat(v), v.a]);
          N.forEach(([n]) => delete n.acc);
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
              Math.abs(by) === 7 ? A[x][1] : Compose.keyAlt(V0.bars[i].key, d + by) + (A[x][1] - ka),
            );
          });
        }
      });
    });
    return;
  }
  const N = song.bars.slice(a, z + 1).flatMap(b => b.notes),
    S = N.filter(n => !n.r);
  if (k === 'slur' || k === 'loud' || k === 'soft') {
    if (S.length < 2) return toast('Choose bars with at least two notes.');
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
  $('wUndo').disabled = !W.un.length;
  $('wRedo').disabled = !W.re.length;
  $('wHow').textContent = whereText();
  const lit = {
    ['b' + W.pen.b]: 1,
    dot: W.pen.dots,
    trip: W.pen.t,
    tie: !W.typing && T && T.n.tie,
    bars: !!W.bars,
  };
  if (!W.typing && T && !T.n.r && !drums()) {
    const v = viewBar(W.i).notes[W.j];
    lit['a' + v.a] = 1;
  }
  document.querySelectorAll('#write [data-w]').forEach(b => {
    if (b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', !!lit[b.dataset.w]);
  });
  document.querySelectorAll('#write .one').forEach(b => (b.hidden = W.typing || !!W.bars || !T || drums()));
  $('wPaste').disabled = !clip;
  if (!W.typing && !W.bars && T && !T.n.r && !drums()) handle(T, s);
  /* messages stand just above the tools */
  document.body.style.setProperty('--wb', innerHeight - $('wInfo').getBoundingClientRect().top + 10 + 'px');
  if (see) wSee();
}
const whereText = () => {
  if (W.bars) {
    const { a, z } = spanOf();
    return a === z ? `Bar ${a + 1}` : `Bars ${a + 1} to ${z + 1}`;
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
    if (W.bars && i >= spanOf().a && i <= spanOf().z)
      t += `<rect class="wsel" x="${b.x0}" y="${y0}" width="${b.x1 - b.x0}" height="${h}"/>`;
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
$('wLines').onclick = e => {
  const el = e.target.closest('.wl');
  if (!el || e.target === pull || Date.now() - pulled < 80) return;
  const r = wL.rows[+el.dataset.k],
    D = r.D,
    s = wL.s,
    R = el.firstChild.getBoundingClientRect(),
    q = D.w / R.width,
    x = (e.clientX - R.left) * q,
    y = (e.clientY - R.top) * q;
  const i = r.ix.find(i => x < D.boxes[i].x1) ?? r.ix[r.ix.length - 1];
  if (W.bars) {
    /* the first tap chooses a bar, the next one stretches to it */
    const { a, z } = spanOf();
    W.bars = a === z && i !== a && W.bars.on ? { a, z: i } : { a: i, z: i, on: 1 };
    wPlace(Math.min(W.bars.a, W.bars.z));
    return drawWrite();
  }
  const H = D.hits.filter(h => h.i === i),
    h =
      H.find(h => x >= h.x0 && x < h.x1) ||
      H.reduce((a, b) => (Math.abs(b.cx - x) < Math.abs(a.cx - x) ? b : a)),
    n = song.bars[i].notes[h.j];
  if (!n.r) {
    goTo(i, h.j);
    return sayNote(wAt());
  }
  stop();
  const p = Math.max(-9, Math.min(17, Math.round(((D.bot - y) * 2) / s))),
    at = { i, j: h.j };
  W.typing = false;
  if (drums()) {
    const { own, list } = drumsOf(),
      L = list.map(k => headOf(k, own)),
      c = L.reduce((a, b) => (Math.abs(b[0] - p) < Math.abs(a[0] - p) ? b : a));
    return writeNote(at, { h: [c] });
  }
  writeNote(at, { d: p + { G: 30, F: 18, C3: 24, C4: 22 }[viewBar(i).clef] });
};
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
    `<g class="wn"><rect x="${g.cx - 1.2 * s}" y="${D.top - 1.6 * s}" width="${2.4 * s}" height="${D.bot - D.top + 3.2 * s}" rx="4"/>${Engrave.heads(D, e.i, e.j, s)}</g>`,
  );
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
}
$('wGo').onclick = () => {
  if (playing) return stop();
  /* from the writing place, or from the start when nothing comes after it */
  const E = TL.ev,
    from = E.find(e => e.i > W.i || (e.i === W.i && e.j >= W.j));
  tick = from && E.some(e => e.t >= from.t - 0.01 && !e.n.r) ? from.t : 0;
  wNow = null;
  start();
};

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
{
  const B = (a, inner, name, press) =>
    `<button data-w="${a}" aria-label="${name}" title="${name}"${press ? ' aria-pressed="false"' : ''}>${inner}</button>`;
  $('wBar').innerHTML =
    [1, 2, 4, 8, 16].map(b => B('b' + b, notePic(b), LEN.find(l => l[0] === b)[1], 1)).join('') +
    B('dot', wPic('<circle cx="13" cy="20" r="3"/>'), 'Dot', 1) +
    B(
      'trip',
      wPic(
        '<text x="13" y="16" font-size="14" font-weight="700" font-style="italic" text-anchor="middle">3</text><path d="M3 26v-5h20v5" fill="none" stroke="currentColor" stroke-width="1.600"/>',
      ),
      'Triplet',
      1,
    ) +
    B('rest', wPic(wGlyph('restQ', 9, 17, 7)), 'Rest') +
    B('a-1', wPic(wGlyph('flat', 9, 21, 8)), 'Flat', 1) +
    B('a0', wPic(wGlyph('natural', 9.5, 17, 8)), 'Natural', 1) +
    B('a1', wPic(wGlyph('sharp', 8.5, 17, 8)), 'Sharp', 1) +
    B(
      'tie',
      wPic(
        wGlyph('headBlack', 2, 14, 5.6) +
          wGlyph('headBlack', 18, 14, 5.6) +
          '<path d="M5 19c4 6 12 6 16 0" fill="none" stroke="currentColor" stroke-width="1.700"/>',
      ),
      'Tie',
      1,
    ) +
    B(
      'del',
      wPic(
        '<path d="M9 9h14v16H9l-7-8zM13 13.500l6 7M19 13.500l-6 7" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round" stroke-linecap="round"/>',
      ),
      'Delete',
    ) +
    B(
      'prev',
      wPic(
        '<path d="M16 9l-8 8 8 8" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"/>',
      ),
      'Go back one place',
    ) +
    B(
      'next',
      wPic(
        '<path d="M10 9l8 8-8 8" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"/>',
      ),
      'Go on one place',
    ) +
    B('more', '<span>More</span>', 'More signs');
}
/* the piano shows the notes as the player reads them, over the range of the instrument. Drums have a pad each */
function wKeys() {
  $('wBar').hidden = !!W.bars;
  $('wBarTools').hidden = !W.bars;
  const K = $('wKeys');
  K.hidden = !!W.bars;
  $('wBar')
    .querySelectorAll('[data-w^=a],[data-w=tie]')
    .forEach(b => (b.disabled = drums()));
  if (W.bars) return;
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
$('write').addEventListener('click', e => {
  const b = e.target.closest('[data-w]'),
    q = e.target.closest('[data-q]');
  if (b) wAct(b.dataset.w);
  if (q) wBars(q.dataset.q);
});
$('wUndo').onclick = () => {
  stop();
  wBack(W.un, W.re);
};
$('wRedo').onclick = () => {
  stop();
  wBack(W.re, W.un);
};
$('wBackBtn').onclick = () => show('play');
document.addEventListener('keydown', e => {
  if (
    view !== 'write' ||
    document.querySelector('dialog:modal') ||
    /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)
  )
    return;
  const k = e.key,
    c = e.ctrlKey || e.metaKey;
  const go = f => {
    e.preventDefault();
    f();
  };
  if (c && /^z$/i.test(k)) return go(() => (e.shiftKey ? $('wRedo') : $('wUndo')).click());
  if (c && /^y$/i.test(k)) return go(() => $('wRedo').click());
  if (c && /^[cv]$/i.test(k)) {
    if (!W.bars) return;
    return go(() => wBars(/c/i.test(k) ? 'copy' : 'paste'));
  }
  if (c || e.altKey) return;
  if (e.code === 'Space' && !/BUTTON/.test(e.target.tagName)) return go(() => $('wGo').click());
  if (W.bars) {
    if (k === 'Escape') go(() => wBars('done'));
    return;
  }
  if (/^[a-g]$/i.test(k) && !drums())
    return go(() => {
      /* the letter nearest to the note before */
      const T = target(),
        from = T && !T.n.r ? stepOf(T) : viewBar(W.i).clef === 'G' ? 34 : 22,
        w = Music.LET.indexOf(k.toUpperCase());
      let d = Math.floor(from / 7) * 7 + w;
      if (d - from > 3) d -= 7;
      if (from - d > 3) d += 7;
      W.typing || wAt().r ? writeNote(W, { d }) : repitch(W, d);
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
    '+': 'a1',
    '#': 'a1',
    '-': 'a-1',
    ArrowLeft: 'prev',
    ArrowRight: 'next',
    ArrowUp: 'up',
    ArrowDown: 'down',
    Delete: 'del',
    Backspace: 'del',
  }[k];
  if (a) go(() => wAct(a));
});

/* ---- signs for one note and one bar ---- */
let spotOn = null;
const keyText = k => {
  const M7 = ['C♭', 'G♭', 'D♭', 'A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯'],
    m7 = ['A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯', 'G♯', 'D♯', 'A♯'];
  return `${M7[k + 7]} major, ${m7[k + 7]} minor (${k ? Math.abs(k) + (k > 0 ? '♯' : '♭') : 'none'})`;
};
function openSigns() {
  stop();
  const T = target();
  spotOn = T && !T.n.r ? T : wAt() ? { i: W.i, j: W.j, n: wAt() } : null;
  if (!spotOn) return;
  fillSigns();
  $('wsDlg').showModal();
}
function fillSigns() {
  const { i, n } = spotOn,
    b = song.bars[i],
    v = viewBar(i),
    note = !n.r,
    chip = (k, t, on) => `<button data-s="${k}" aria-pressed="${!!on}">${t}</button>`,
    pickL = (id, lab, L, now) =>
      `<label for="${id}">${lab}<select id="${id}">${L.map(o => `<option value="${o[0]}"${String(o[0]) === String(now ?? '') ? ' selected' : ''}>${o[1]}</option>`).join('')}</select></label>`;
  $('wsN').innerHTML =
    `<h2>${note ? `The note ${drums() ? struck(n) : Music.nameOf(viewBar(i).notes[spotOn.j] || n)}` : 'This rest'}</h2><div class="pre">` +
    (note
      ? STYLES.map(([k, t]) => chip('art-' + k, t, n.art === k)).join('') +
        chip('trill', 'Trill', n.trill) +
        chip('breath', 'Breath', n.breath) +
        chip('ss', 'Slur starts', n.ss) +
        chip('se', 'Slur ends', n.se)
      : '') +
    chip('ferm', 'Fermata', n.ferm) +
    (note ? chip('l32', 'Demisemiquaver', n.b === 32) : '') +
    '</div>' +
    pickL('wsDyn', 'Loudness', DYNS, n.dyn) +
    pickL('wsHp', 'Louder or softer', HAIRS, n.hp || (n.hpe ? 'e' : '')) +
    pickL(
      'wsTmp',
      'Speed',
      [...SPEEDS, ...[50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 160].map(x => [x, '♩ = ' + x])].concat(
        typeof n.tmp === 'number' && n.tmp % 10 ? [[n.tmp, '♩ = ' + n.tmp]] : [],
      ),
      n.tmp,
    );
  const T = b.time.join('/'),
    free = !drums() && !Music.readsIn(song, set) && !set.conc,
    beat = beatOf(b),
    beats = Math.round(Music.barLen(b) / beat),
    C = Compose.cap(song, 0);
  $('wsB').innerHTML =
    `<h2>Bar ${i + 1}</h2>` +
    (drums()
      ? ''
      : pickL(
          'wsKey',
          'Key from here',
          KEYS.map(k => [k, keyText(k)]),
          v.key,
        )) +
    pickL(
      'wsTime',
      'Time from here',
      (TIMES.includes(T) ? TIMES : [T, ...TIMES]).map(t => [t, t]),
      T,
    ) +
    (free
      ? pickL(
          'wsClef',
          'Clef from here',
          [
            ['G', 'Treble'],
            ['F', 'Bass'],
          ].concat(/^C/.test(b.clef) ? [[b.clef, b.clef === 'C3' ? 'Alto' : 'Tenor']] : []),
          b.clef,
        )
      : '') +
    (i
      ? ''
      : pickL(
          'wsPick',
          'Pick-up bar',
          [
            [0, 'No, a full bar'],
            ...Array.from({ length: beats - 1 }, (_, k) => [(k + 1) * beat, many(k + 1, 'beat')]),
          ].concat(C < Music.barLen(b) - 0.01 && C % beat ? [[C, 'As it is']] : []),
          C < Music.barLen(b) - 0.01 ? C : 0,
        )) +
    `<div class="pre">${chip('rs', 'Repeat starts', b.rs)}${chip('re', 'Repeat ends', b.re)}</div>` +
    pickL('wsEnd', 'Ending', ENDINGS(b), b.volta ? Music.passes(b).join() : '') +
    pickL('wsNav', 'Jump signs', JUMPS, jumpOf(b));
}
$('wsDlg').onclick = e => {
  const c = e.target.closest('[data-s]');
  if (!c) return;
  const k = c.dataset.s,
    { i, n } = spotOn,
    flip = (o, x) => (o[x] ? delete o[x] : (o[x] = 1));
  if (k === 'l32') {
    const r = wTry(() => {
      const q = Compose.steady(song, i, () => Compose.put(song, i, spotOn.j, n, { b: 32 }));
      if (!q.why) spotOn = Object.assign({ n: wAt(q.first) }, q.first);
      return q;
    });
    if (r) goTo(spotOn.i, spotOn.j);
  } else if (k === 'rs' || k === 're')
    wTry(() => {
      const on = song.bars[i][k] ? 0 : 1;
      everySong().forEach(s => s.bars[i] && (s.bars[i][k] = on));
    }, true);
  else
    wTry(() => {
      if (/^art-/.test(k)) n.art === k.slice(4) ? delete n.art : (n.art = k.slice(4));
      else flip(n, k);
    });
  spotOn.n = wAt(spotOn);
  fillSigns();
  const o = $('wsDlg').querySelector(`[data-s="${k}"]`);
  if (o) o.focus();
};
$('wsDlg').onchange = e => {
  const id = e.target.id,
    v = e.target.value,
    { i, n } = spotOn,
    kv = (k, x) => (x ? (n[k] = x) : delete n[k]);
  if (id === 'wsDyn') wTry(() => void kv('dyn', v));
  if (id === 'wsTmp') wTry(() => void kv('tmp', /^\d+$/.test(v) ? +v : v));
  if (id === 'wsHp')
    wTry(() => {
      delete n.hp;
      delete n.hpt;
      delete n.hpe;
      if (v === 'e') n.hpe = 1;
      else if (v) n.hp = v;
    });
  if (id === 'wsKey') {
    const by = +v - viewBar(i).key;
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
      wPlace(Math.min(i, song.bars.length - 1));
      spotOn = { i: W.i, j: W.j, n: wAt() };
      drawWrite(true);
    }
  }
  if (id === 'wsPick') {
    const r = wTry(() => {
      if (!everySong().every(s => Compose.pickup(s, +v)))
        return { why: 'There are notes at the start of bar 1. Move them first.' };
    }, true);
    if (r) {
      wPlace(0);
      spotOn = { i: 0, j: 0, n: wAt() };
      drawWrite(true);
    }
  }
  if (id === 'wsEnd' || id === 'wsNav')
    wTry(
      () => everySong().forEach(s => s.bars[i] && (id === 'wsEnd' ? setEnding : setJump)(s.bars[i], v)),
      true,
    );
  spotOn.n = wAt(spotOn) || n;
  fillSigns();
  const o = $(id);
  if (o) o.focus();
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
  retime();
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
  stop();
  fillParts();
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
