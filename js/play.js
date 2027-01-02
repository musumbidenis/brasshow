/* ---- playing ---- */
let tick = 0,
  playing = false,
  audioReady = false,
  T0 = 0,
  c0 = 0,
  ptr = 0,
  off = 0,
  ck = 0,
  ckOff = 0,
  clicks = [],
  timer = 0,
  raf = 0;
const loop = { on: false, a: 0, b: 3 };
let metro = false; /* the click while playing */
const spt = () => 60 / (((base() * set.pct) / 100) * Music.Q);
const range = () => {
  if (!loop.on) return [0, TL.total];
  const a = TL.bars[loop.a],
    b = TL.bars[loop.b];
  return [a.t, b.t + b.L];
};
const wrapW = w => {
  const [a, b] = range(),
    A = TL.W(a),
    Z = TL.W(b);
  return TL.T(loop.on && w >= Z ? A + ((w - A) % (Z - A)) : w);
};
const tempoAt = t => {
  let q = base();
  if (!set.plain)
    for (const e of (con ? con.T : TL).ev) {
      if (e.t > t + 0.02) break;
      if (typeof e.n.tmp === 'number') q = e.n.tmp;
    }
  return q;
};
const beatOf = b => (b.time[1] === 8 && b.time[0] % 3 === 0 ? 36 : 96 / b.time[1]);
const barAt = t => {
  let b = TL.bars[0];
  for (const x of TL.bars) if (x.t <= t + 0.02) b = x;
  return b.i;
};
async function start() {
  if (!song) return;
  try {
    await Sound.resume();
  } catch (e) {}
  audioReady = true;
  $('go').disabled = true;
  const lt = setTimeout(() => toast('Loading the brass sounds…'), 500);
  await Promise.race([
    Promise.all([...new Set(rec.tracks.map(smpOf))].map(k => Sound.load(k))),
    new Promise(r => setTimeout(r, 9000)),
  ]);
  clearTimeout(lt);
  $('toast').hidden = true;
  $('go').disabled = false;
  const [a, b] = range();
  if (tick >= b - 0.01 || tick < a) tick = a;
  clicks = [];
  TL.bars.forEach(x => {
    const B = clockBars()[x.i],
      u = beatOf(B),
      fl = Music.barLen(B),
      sh = x.L < fl - 0.01 && x.i === 0 ? fl - x.L : 0;
    for (let q = 0; q < fl - 0.01; q += u)
      if (q >= sh - 0.01 && q - sh < x.L - 0.01) clicks.push({ t: x.t + q - sh, s: q === 0 });
  });
  let lead = 0.12;
  if (!$('asDlg').open && view !== 'write' && V.count !== 'off') lead += countIn(Sound.now() + 0.12);
  begin(lead);
}
/* the same clicks as numbers, for a noisy room */
let cin = null;
function count(left) {
  if (!cin) return;
  if (left <= 0) cin = null;
  const el = $('cnt');
  el.hidden = !cin;
  if (cin) el.textContent = Math.max(1, cin.m + 1 - Math.ceil(left / cin.u));
}
/* one bar of clicks before the music, from time t; returns how long they last */
function countIn(t) {
  const B = clockBars()[barAt(tick)],
    u = (beatOf(B) * spt() * base()) / tempoAt(tick),
    m = Math.max(2, Math.round(Music.barLen(B) / beatOf(B)));
  for (let q = 0; q < m; q++) Sound.click(t + q * u, q === 0);
  cin = { m, u };
  return m * u;
}
function begin(lead) {
  T0 = tick;
  c0 = Sound.now() + lead;
  ckOff = 0;
  players = rec.tracks.map((t, i) => {
    const T = TLs[i];
    let ptr = T.ev.findIndex(e => e.t >= tick - 0.02);
    if (ptr < 0) ptr = T.ev.length;
    return { t, T, ptr, off: 0, first: true, k: i };
  });
  mix();
  ck = clicks.findIndex(c => c.t >= tick - 0.02);
  if (ck < 0) ck = clicks.length;
  playing = true;
  icon();
  clearInterval(timer);
  timer = setInterval(feed, 80);
  feed();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
}
let players = [];
/* the player's own tab plays that instrument alone; Band plays the parts that are turned on */
const picked = t => !t.mute,
  oneOnly = () => tab === 'my' && band(),
  heard = t => (oneOnly() ? t === tr() : picked(t));
/* loudness and place of each part. In the band the player's own part stands out a little from the rest */
function mix() {
  const n = rec.tracks.filter(heard).length,
    cut = n > 1 ? 1 - 6.5 * Math.log10(n) : 0;
  rec.tracks.forEach((t, i) =>
    Sound.mix(
      i,
      heard(t) ? (oneOnly() ? 0 : t.vol || 0) + cut + (i === rec.cur && n > 1 ? 2.5 : 0) : null,
      n > 1 ? 0.65 * Math.sin(i * 2.4) : 0,
    ),
  );
}
function feed() {
  if (!playing) return;
  const k = spt(),
    W = TL.W,
    W0 = W(T0),
    lim = W0 + (Sound.now() + 0.45 - c0) / k,
    [a, b] = range(),
    loopW = W(b) - W(a),
    met = metro;
  for (const p of players) {
    const ev = p.T.ev,
      on = heard(p.t),
      smp = smpOf(p.t);
    for (let guard = 0; guard < 400; guard++) {
      let e = ev[p.ptr];
      if (!e || e.t >= b - 0.01) {
        if (!loop.on) break;
        p.ptr = ev.findIndex(x => x.t >= a - 0.01);
        if (p.ptr < 0 || ev[p.ptr].t >= b - 0.01) {
          p.ptr = ev.length;
          break;
        }
        p.off += loopW;
        p.first = true;
        e = ev[p.ptr];
      }
      if (W(e.t) + p.off > lim) break;
      /* move on first: a note that fails is left out, it does not hold up the rest of the band */
      const first = p.first,
        at = c0 + (W(e.t) + p.off - W0) * k + (band() ? (p.k % 4) * 0.004 : 0);
      p.first = false;
      p.ptr++;
      if (e.m !== null && (!e.cont || first) && on) {
        const d = Math.min(e.cont ? e.head.sd - (e.t - e.head.t) : e.sd, b - e.t);
        voice(p, smp, e, d, at, k);
      }
    }
  }
  for (let guard = 0; guard < 400; guard++) {
    let c = clicks[ck];
    if (!c || c.t >= b - 0.01) {
      if (!loop.on || !clicks.length) break;
      ck = clicks.findIndex(x => x.t >= a - 0.01);
      ckOff += loopW;
      c = clicks[ck];
    }
    if (W(c.t) + ckOff > lim) break;
    if (met) Sound.click(Math.max(Sound.now(), c0 + (W(c.t) + ckOff - W0) * k), c.s);
    ck++;
  }
}
/* how many times a note with tremolo strokes sounds: one stroke means quavers, two semiquavers, three demisemiquavers, and the
   note's own flags count as well. Never faster than a player can go */
function again(n, e, d, k, TL) {
  if (!n.trem || set.plain) return 1;
  const fl = n.b >= 8 ? Math.round(Math.log2(n.b / 4)) : 0,
    sec = (TL.W(e.t + d) - TL.W(e.t)) * k;
  return Math.max(1, Math.round(Math.min((d * 2 ** (n.trem + fl)) / 24, sec / 0.06)));
}
/* one sounding note, with its volume shape and style */
const SHORT = { stac: 0.5, marc: 0.8, port: 0.8, acc: 0.93 };
function voice(p, smp, e, d, at, k) {
  const TL = p.T,
    song = PS[p.k],
    ch = { ch: p.k, cents: band() ? [0, 3, -3, 5, -5, 2, -2][p.k % 7] : 0 };
  const n0 = e.n,
    ins = INST[p.t.set.inst];
  if (ins.kind === 'perc' || smp === 'kettle') {
    if (e.cont) return;
    const db = TL.level(e.t + 1e-4) + (e.hit || 0) * 0.7 + (n0.art === 'acc' || n0.art === 'marc' ? 4 : 0);
    /* a roll: struck again and again for the length of the note, a little softer after the first */
    const N = again(n0, e, d, k, TL);
    for (let i = 0; i < N; i++) {
      const w = Math.max(Sound.now(), at + ((TL.W(e.t + d) - TL.W(e.t)) * k * i) / N),
        g = i ? TL.level(e.t + (d * i) / N + 1e-4) - 2 : db;
      if (smp === 'kettle') Sound.kettle(e.m, w, { ...ch, gain: g });
      else for (const q of n0.k) Sound.hit(q, w, { ...ch, gain: g });
    }
    return;
  }
  if (smp === 'xylo') d = Math.min(d, 0.55 / k);
  if (smp === 'piano') d = Math.min(d, 3.4 / k);
  const N1 = e.cont || n0.r || n0.gr || n0.trill ? 1 : again(n0, e, d, k, TL);
  if (N1 > 1) {
    const g = ((TL.W(e.t + d) - TL.W(e.t)) * k) / N1;
    for (let i = 0; i < N1; i++)
      Sound.play(smp, e.m, Math.max(Sound.now(), at + i * g), g * 0.9, {
        ...ch,
        lv: [[0, TL.level(e.t + (d * i) / N1 + 1e-4)]],
      });
    return;
  }
  if (!set.plain && !e.cont && (n0.gr || n0.trill) && !n0.r) {
    const lvl = TL.level(e.t + 1e-4),
      sec = (TL.W(e.t + d) - TL.W(e.t)) * k,
      off = n0.snd - n0.m;
    let used = 0;
    const ka = Music.keyAlt(song.bars[e.i].key),
      S7 = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    if (n0.gr) {
      const g = Math.min(0.09, (sec * 0.3) / n0.gr.length);
      n0.gr.forEach((q, i) =>
        Sound.play(
          smp,
          12 * (q.o + 1) + S7[q.s] + (q.acc ?? ka[q.s]) + off,
          Math.max(Sound.now(), at + i * g),
          g,
          { ...ch, lv: [[0, lvl - 1]], leg: i > 0, link: true },
        ),
      );
      used = g * n0.gr.length;
    }
    if (n0.trill && sec - used > 0.3) {
      const L = 'CDEFGAB',
        x = L.indexOf(n0.s) + 1,
        us = L[x % 7],
        up = 12 * (n0.o + (x > 6 ? 1 : 0) + 1) + S7[us] + ka[us] + off;
      const N = Math.max(4, Math.round((sec - used) / 0.085) & ~1),
        g = (sec - used) / N;
      for (let i = 0; i < N; i++)
        Sound.play(smp, i % 2 ? up : e.m, Math.max(Sound.now(), at + used + i * g), g, {
          ...ch,
          lv: [[0, TL.level(e.t + (d * i) / N + 1e-4)]],
          leg: i > 0 || used > 0,
          link: i < N - 1,
        });
      return;
    }
    if (used) {
      const w1 = TL.T(TL.W(e.t) + used / k);
      d -= w1 - e.t;
      at += used;
      e = Object.assign({}, e, { t: w1, n: Object.assign({}, n0, { gr: null }) });
      e.head = e;
      e.leg = true;
      e.art = e.art || '';
      e.after = true;
    }
  }
  const W = TL.W,
    w0 = W(e.t),
    full = (W(e.t + d) - w0) * k,
    h = e.head || e;
  const len = h.br
    ? full * 0.72
    : h.link && !(h.art === 'stac' || h.art === 'port')
      ? full
      : Math.max(Math.min(full, 0.09), full * (SHORT[h.art] || 1) * (h.dotted ? 0.6 : 1));
  const lv = [[0, TL.level(e.t + 1e-4)]],
    N = d > 24 ? 6 : 2;
  for (let i = 1; i <= N; i++) lv.push([(full * i) / N, TL.level(e.t + (d * i) / N - 1e-4)]);
  const hit = (e.hit || 0) + ({ acc: 3.5, marc: 5 }[h.art] || 0);
  Sound.play(smp, e.m, Math.max(Sound.now(), at), len, {
    ...ch,
    lv,
    hit,
    leg: h.leg && !e.cont,
    link: h.link && len >= full - 0.001,
  });
}
function frame() {
  if (!playing) return;
  const at = Sound.now() - Sound.lag() - c0,
    w = TL.W(T0) + Math.max(0, at) / spt();
  count(-at);
  if (!loop.on && w >= TL.W(TL.total)) {
    stop();
    tick = 0;
    paint();
    return;
  }
  tick = wrapW(w);
  paint();
  raf = requestAnimationFrame(frame);
}
function stop() {
  if (WAIT.on) listenEnd();
  if (!playing) return;
  playing = false;
  count(0);
  clearInterval(timer);
  cancelAnimationFrame(raf);
  Sound.silence();
  icon();
}
function rejoin(f) {
  const was = playing;
  if (was) stop();
  f();
  if (was) {
    rebuildClicks();
    begin(0.06);
  } else paint(true);
}
/* f changes the notes. Nothing stops: what is already on its way sounds to its end, and the new notes are heard from the next one on.
   Only when the bars themselves change (another time, a bar put in) does the band begin again, from the same bar */
function live(f) {
  if (!playing) return f();
  const O = TL,
    sig = T => T.bars.map(b => [b.i, b.t, b.L, T.W(b.t), T.W(b.t + b.L)].map(x => Math.round(x * 20)).join()),
    at = O.bars.filter(b => b.t <= tick + 0.02).pop() || O.bars[0],
    no = noOf(at.i),
    into = Math.max(0, tick - at.t),
    was = sig(O),
    due = players.map(p => (p.T.ev[p.ptr] ? p.T.ev[p.ptr].t : O.total)),
    click = clicks[ck] ? clicks[ck].t : O.total;
  f();
  const now = sig(TL),
    n = Math.min(was.length, now.length),
    next = (L, t) => {
      const k = L.findIndex(x => x.t >= t - 0.01);
      return k < 0 ? L.length : k;
    };
  rebuildClicks();
  if (players.length === rec.tracks.length && was.slice(0, n).join() === now.slice(0, n).join()) {
    players.forEach((p, k) => {
      p.t = rec.tracks[k];
      p.T = TLs[k];
      p.ptr = next(p.T.ev, due[k]);
    });
    ck = next(clicks, click);
    hornEv = null;
    return mix();
  }
  const last = clockBars().length - 1;
  loop.b = Math.min(loop.b, last);
  loop.a = Math.min(loop.a, loop.b);
  const b = TL.bars.find(b => noOf(b.i) === no) || TL.bars[Math.min(at.i, TL.bars.length - 1)];
  Sound.silence();
  tick = b.t + Math.min(into, Math.max(0, b.L - 1));
  begin(0.05);
}
function rebuildClicks() {
  clicks = [];
  TL.bars.forEach(x => {
    const B = clockBars()[x.i],
      u = beatOf(B);
    for (let q = 0; q < x.L - 0.01; q += u) clicks.push({ t: x.t + q, s: q === 0 });
  });
}
function icon() {
  awake(playing || WAIT.on);
  document.body.classList.toggle('playing', playing);
  if (view === 'write') writeIcon();
  $('go').innerHTML =
    playing || WAIT.on
      ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 3h5v18H5zM14 3h5v18h-5z"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 3l15 9-15 9z"/></svg>';
  $('go').setAttribute('aria-label', playing || WAIT.on ? 'Pause' : WAIT.want ? 'Listen to me' : 'Play');
}
$('go').onclick = () => (WAIT.on ? listenEnd() : playing ? stop() : WAIT.want ? listen() : start());
const setPct = v => {
  rejoin(() => {
    set.pct = Math.max(30, Math.min(150, v));
    tempoText();
  });
  persist();
};
$('slower').onclick = () => setPct(Math.ceil(set.pct / 5) * 5 - 5);
$('faster').onclick = () => setPct(Math.floor(set.pct / 5) * 5 + 5);
$('pct').onclick = () => setPct(100);
/* "from bar 17": a tap on the bar number, and type it */
const noOf = i => (play().bars[i] || {}).no ?? i + 1,
  lastNo = () => noOf(clockBars().length - 1);
$('barNo').onclick = () => {
  stop();
  $('goN').value = '';
  $('goT').textContent = `This song has bars ${noOf(0)} to ${lastNo()}.`;
  $('goDlg').showModal();
  $('goN').focus();
};
$('goForm').onsubmit = e => {
  e.preventDefault();
  const n = parseInt($('goN').value, 10);
  if (!(n >= noOf(0) && n <= lastNo())) {
    $('goT').textContent = `Type a number from ${noOf(0)} to ${lastNo()}.`;
    return $('goN').select();
  }
  /* bars taken out of a shorter score keep their numbers: the nearest one before will do */
  let i = 0;
  for (let k = 0; k < clockBars().length; k++) if (noOf(k) <= n && noOf(k) > noOf(i)) i = k;
  $('goDlg').close();
  if (loop.on && (i < loop.a || i > loop.b)) setLoop(false);
  const b = TL.bars.find(b => b.i === i);
  if (b) tick = b.t;
  paint(true);
};
$('prog').addEventListener('input', () => {
  const p = +$('prog').value / Math.max(1, TL.total);
  $('bub').hidden = false;
  $('bub').textContent = `Bar ${barAt(+$('prog').value) + 1} of ${clockBars().length}`;
  $('bub').style.left = `clamp(64px,${p * 100}%,calc(100% - 64px))`;
  clearTimeout(bubT);
  bubT = setTimeout(() => ($('bub').hidden = true), 900);
});
let bubT = 0;
$('prog').oninput = () => {
  const [a, b] = range();
  let v = Math.max(a, Math.min(b - 1, +$('prog').value));
  const e = TL.ev[evAt(v)];
  rejoin(() => {
    tick = e.t;
  });
};
const home = () =>
  rejoin(() => {
    tick = range()[0];
  });
const setLoop = v =>
  rejoin(() => {
    $('mixDlg').close();
    const bar = barAt(tick);
    loop.on = v;
    $('loop').setAttribute('aria-pressed', v);
    $('loopRow').hidden = !v;
    if (!v && !$('toast').dataset.tap) $('toast').hidden = true;
    retime();
    lay = null;
    if (v && (bar < loop.a || bar > loop.b)) tick = range()[0];
    else tick = (TL.bars.find(b => b.i === bar) || TL.bars[0]).t;
  });
$('loop').onclick = () => {
  if (!loop.on) {
    const i = barAt(tick);
    loop.a = i;
    loop.b = Math.min(clockBars().length - 1, i + 3);
    $('loopA').value = loop.a;
    $('loopB').value = loop.b;
    if (!mem.get('tipLoop')) {
      mem.set('tipLoop', 1);
      toast('Quicker: press and hold a bar on the music, then drag to the last one.', 6000);
    }
  }
  setLoop(!loop.on);
};
$('loopA').onchange = () => {
  loop.a = +$('loopA').value;
  if (loop.b < loop.a) {
    loop.b = loop.a;
    $('loopB').value = loop.b;
  }
  setLoop(true);
};
$('loopB').onchange = () => {
  loop.b = +$('loopB').value;
  if (loop.a > loop.b) {
    loop.a = loop.b;
    $('loopA').value = loop.a;
  }
  setLoop(true);
};
/* hold a bar and drag (or just drag with a mouse) to choose the loop; two fingers zoom */
{
  const S = $('sheet'),
    LN = $('lines');
  let P = null,
    hold = 0,
    pin = null,
    edge = 0;
  const barFrom = (x, y) => {
    const e = document.elementFromPoint(x, y);
    if (!e || !LN.contains(e)) return -1;
    const f = e.closest(tab !== 'my' ? '.fs' : '[data-l]'),
      m = f && f.querySelector('.mus');
    if (!m) return -1;
    const r = m.getBoundingClientRect(),
      k = +(tab !== 'my' ? f.dataset.k : f.dataset.l),
      L = tab !== 'my' ? flay.sys(k) : lineOf(k),
      ix = (tab !== 'my' ? flay : lay).L[k],
      q = ((x - r.left) * L.w) / r.width;
    return ix.find(i => q < L.boxes[i].x1) ?? ix[ix.length - 1];
  };
  const show = () => {
    LN.classList.toggle('sizing', !!(P && P.on));
    LN.querySelectorAll('.lpv').forEach(x => x.remove());
    if (!P || !P.on) return;
    const a = Math.min(P.a, P.b),
      b = Math.max(P.a, P.b);
    const put = (m, L, ix, y0, y1) =>
      ix.forEach(i => {
        if (i < a || i > b) return;
        const q = L.boxes[i],
          c = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        c.setAttribute('class', 'lpv');
        c.setAttribute('x', q.x0);
        c.setAttribute('y', y0);
        c.setAttribute('width', q.x1 - q.x0);
        c.setAttribute('height', y1 - y0);
        m.prepend(c);
      });
    if (tab !== 'my')
      LN.querySelectorAll('.fs').forEach(f => {
        const m = f.querySelector('.mus'),
          S = m && flay.sys(+f.dataset.k);
        if (m) put(m, S, flay.L[+f.dataset.k], Math.max(0, S.top - 1.5 * flay.s), S.end);
      });
    else
      LN.querySelectorAll('[data-l]').forEach(d => {
        const L = lineOf(+d.dataset.l);
        put(d.querySelector('.mus'), L, lay.L[+d.dataset.l], Math.max(0, L.top - lay.s * 1.5), L.fb);
      });
    $('bub').hidden = false;
    $('bub').style.left = '50%';
    $('bub').textContent = a === b ? `Loop bar ${a + 1}` : `Loop bars ${a + 1} to ${b + 1}`;
  };
  const drop = () => {
    clearTimeout(hold);
    clearInterval(edge);
    if (P && P.on) {
      P.on = false;
      show();
      $('bub').hidden = true;
    }
    P = null;
    document.body.classList.remove('picking');
  };
  const pick = () => {
    clearTimeout(hold);
    if (!P || P.on || pin) return;
    const i = barFrom(P.x0, P.y0);
    if (i < 0) return drop();
    if (playing) stop();
    P.on = true;
    P.a = P.b = i;
    document.body.classList.add('picking');
    if (P.touch && navigator.vibrate) navigator.vibrate(15);
    show();
    watch();
  };
  const watch = () => {
    edge = setInterval(() => {
      const r = S.getBoundingClientRect(),
        d = P.y > r.bottom - 36 ? 9 : P.y < r.top + 28 ? -9 : 0,
        x = side() ? (P.x > r.right - 36 ? 9 : P.x < r.left + 28 ? -9 : 0) : 0;
      if (d || x) {
        S.scrollBy(x, d);
        to(P.x, Math.max(r.top + 4, Math.min(r.bottom - 4, P.y)));
      }
    }, 30);
  };
  const to = (x, y) => {
    const i = barFrom(x, y);
    if (i >= 0 && i !== P.b) {
      P.b = i;
      show();
    }
  };
  S.addEventListener('pointerdown', e => {
    if (view !== 'play' || !e.isPrimary || e.button || e.target.closest('button')) return;
    drop();
    P = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse' };
    const hd = e.target.closest && e.target.closest('.hd');
    if (hd && loop.on) {
      if (playing) stop();
      const at = hd.dataset.h === 'a';
      P.on = true;
      P.a = at ? loop.b : loop.a;
      P.b = at ? loop.a : loop.b;
      document.body.classList.add('picking');
      show();
      watch();
      return;
    }
    if (P.touch) hold = setTimeout(pick, 400);
  });
  addEventListener('pointermove', e => {
    if (!P || !e.isPrimary) return;
    P.x = e.clientX;
    P.y = e.clientY;
    if (P.on) return to(P.x, P.y);
    if (Math.hypot(P.x - P.x0, P.y - P.y0) > 9) P.touch ? drop() : pick();
  });
  addEventListener('pointerup', e => {
    if (!P || !e.isPrimary) return;
    const q = P.on && P;
    drop();
    if (!q) return;
    const eat = x => {
      x.stopPropagation();
      x.preventDefault();
    };
    addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', eat, true), 80);
    loop.a = Math.min(q.a, q.b);
    loop.b = Math.max(q.a, q.b);
    $('loopA').value = loop.a;
    $('loopB').value = loop.b;
    tick = (TL.bars.find(b => b.i === loop.a) || TL.bars[0]).t;
    setLoop(true);
  });
  addEventListener('pointercancel', drop);
  S.addEventListener('contextmenu', e => {
    if (P && P.touch) e.preventDefault();
  });
  const far = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY),
    zoomTo = z => {
      z = Math.max(60, Math.min(180, Math.round(z / 5) * 5));
      if (z !== V.zoom) {
        V.zoom = z;
        mem.set('view', JSON.stringify(V));
        redraw();
        if ($('mixDlg').open) panel();
      }
    };
  S.addEventListener(
    'touchstart',
    e => {
      if (e.touches.length === 2) {
        drop();
        const r = LN.getBoundingClientRect();
        pin = { d: far(e.touches), z: V.zoom, k: 1 };
        LN.style.transformOrigin = `${(e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left}px ${(e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top}px`;
      }
    },
    { passive: true },
  );
  S.addEventListener(
    'touchmove',
    e => {
      if (pin && e.touches.length === 2) {
        e.preventDefault();
        pin.k = Math.max(60, Math.min(180, (pin.z * far(e.touches)) / pin.d)) / pin.z;
        LN.style.transform = `scale(${pin.k})`;
        $('bub').hidden = false;
        $('bub').style.left = '50%';
        $('bub').textContent = `Zoom ${Math.round((pin.z * pin.k) / 5) * 5}%`;
      } else if (P && P.on) e.preventDefault();
    },
    { passive: false },
  );
  const lift = e => {
    if (pin && e.touches.length < 2) {
      const z = pin.z * pin.k;
      pin = null;
      LN.style.transform = '';
      $('bub').hidden = true;
      zoomTo(z);
    }
  };
  addEventListener('touchend', lift);
  addEventListener('touchcancel', lift);
  let wz = 0,
    wt = 0;
  S.addEventListener(
    'wheel',
    e => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      wz -= e.deltaY;
      clearTimeout(wt);
      wt = setTimeout(() => {
        const d = wz;
        wz = 0;
        zoomTo(V.zoom * Math.exp(d / 300));
      }, 60);
    },
    { passive: false },
  );
}
const hitAt = (ev, box, L) => {
  const r = box.querySelector('svg').getBoundingClientRect(),
    x = ((ev.clientX - r.left) * L.w) / r.width;
  return (
    L.hits.find(h => x >= h.x0 && x < h.x1) ||
    L.hits.reduce((a, h) => (Math.abs(h.cx - x) < Math.abs(a.cx - x) ? h : a))
  );
};
$('lines').onclick = ev => {
  if (tab !== 'my') {
    const p = ev.target.closest('[data-p]'),
      f = ev.target.closest('[data-k]');
    if (p) {
      tab = 'my';
      if (+p.dataset.p === rec.cur) refresh(true);
      else setCur(+p.dataset.p);
      return;
    }
    if (!f) return;
    const el = f.querySelector('.mus').getBoundingClientRect(),
      S = flay.sys(+f.dataset.k),
      x = ((ev.clientX - el.left) * S.w) / el.width,
      bx = S.boxes;
    let i = flay.L[+f.dataset.k].find(i => x < bx[i].x1);
    if (i === undefined) i = flay.L[+f.dataset.k].slice(-1)[0];
    if (loop.on && (i < loop.a || i > loop.b)) return;
    const c = TL.bars.filter(q => q.i === i);
    if (c.length)
      rejoin(() => {
        tick = c.reduce((a, q) => (Math.abs(q.t - tick) < Math.abs(a.t - tick) ? q : a)).t;
      });
    return;
  }
  const d = ev.target.closest('[data-l]');
  if (!d) return;
  const h = hitAt(ev, d, lineOf(+d.dataset.l));
  const from = evAt(tick);
  const c = TL.ev.filter(e => e.i === h.i && e.j === h.j);
  if (!c.length) return;
  const e = c.reduce((a, q) => (Math.abs(q.t - TL.ev[from].t) < Math.abs(a.t - TL.ev[from].t) ? q : a));
  if (loop.on && (e.i < loop.a || e.i > loop.b)) return;
  rejoin(() => {
    tick = e.t;
  });
};
document.addEventListener('keydown', e => {
  if (
    /INPUT|SELECT|BUTTON/.test(e.target.tagName) ||
    document.querySelector('dialog:modal') ||
    e.ctrlKey ||
    e.metaKey
  )
    return;
  if (view === 'play') {
    if (e.code === 'Space') {
      e.preventDefault();
      $('go').click();
    }
    if (e.key === 'Home') {
      home();
    }
  } else if (sel) {
    const k = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'prev', ArrowRight: 'next', Delete: 'del' }[
      e.key
    ];
    if (k) {
      e.preventDefault();
      act(k);
    }
  }
});
