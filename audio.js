/* Recorded brass notes, metronome and the clock everything follows. */
(function (root) {
  'use strict';
  const SMP = {
    trumpet: [
      [57, 2],
      [60, 0],
      [63, -2],
      [65, 0],
      [67, 0],
      [74, 5],
      [77, 3],
      [81, 3],
      [84, 3],
    ],
    trombone: [
      [34, 0],
      [41, 0],
      [46, 0],
      [50, 0],
      [53, 0],
      [60, 0],
      [65, 0],
    ],
    tuba: [
      [34, -3],
      [39, 1],
      [41, -1],
      [46, 0],
      [50, 4],
      [53, 0],
      [58, 1],
      [62, -2],
    ],
    sax: [
      [50, 0],
      [54, 0],
      [58, 0],
      [62, 0],
      [66, 1],
      [70, 1],
      [74, 2],
      [78, 0],
      [81, 3],
    ],
    clar: [
      [50, 1],
      [53, 0],
      [58, 1],
      [62, 0],
      [65, 4],
      [70, 1],
      [74, 3],
      [77, 3],
      [82, 5],
      [86, 5],
    ],
    flute: [
      [60, 1],
      [64, 0],
      [69, -1],
      [72, 1],
      [76, 2],
      [81, 5],
      [84, -1],
      [88, 6],
      [93, 2],
    ],
    fhorn: [
      [43, 0],
      [50, 0],
      [53, 0],
      [57, 0],
      [60, 0],
      [74, 1],
      [77, 1],
    ],
    xylo: [
      [67, -1],
      [72, 5],
      [79, 18],
      [84, 19],
      [91, 14],
      [96, 21],
    ],
    piano: [
      [36, 0],
      [45, 1],
      [54, 0],
      [60, 1],
      [66, 0],
      [72, 2],
      [81, 7],
    ],
  };
  let mas = null,
    masV = 1,
    clickV = 1,
    delay = null,
    ctx = null,
    out = null,
    wet = null;
  const bufs = {},
    loading = {};
  let live = [],
    room = null;
  const hall = c => {
    const n = (c.sampleRate * 1.1) | 0;
    if (room && room.sampleRate === c.sampleRate) return room;
    const b = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const d = b.getChannelData(k);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2);
    }
    return (room = b);
  };
  function init() {
    if (ctx) return ctx;
    const A = window.AudioContext || window.webkitAudioContext;
    ctx = new A({ latencyHint: 'interactive' });
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -5;
    comp.ratio.value = 5;
    mas = ctx.createGain();
    mas.gain.value = masV;
    comp.connect(mas);
    mas.connect(ctx.destination);
    out = ctx.createGain();
    out.gain.value = 0.95;
    out.connect(comp);
    const cv = ctx.createConvolver();
    cv.buffer = hall(ctx);
    wet = ctx.createGain();
    wet.gain.value = 0.16;
    wet.connect(cv);
    cv.connect(comp);
    return ctx;
  }
  function load(set) {
    init();
    if (!SMP[set]) return Promise.resolve();
    if (!loading[set])
      loading[set] = Promise.all(
        SMP[set].map(async ([m]) => {
          try {
            const r = await fetch(`samples/${set}-${m}.mp3`);
            if (!r.ok) throw 0;
            const a = await r.arrayBuffer();
            bufs[set + m] = await new Promise((y, n) => ctx.decodeAudioData(a, y, n));
          } catch (e) {}
        }),
      );
    return loading[set];
  }
  let chans = {};
  function chan(id, pan) {
    if (id === undefined) return null;
    if (!chans[id]) {
      const g = ctx.createGain();
      let p = g;
      if (ctx.createStereoPanner) {
        p = ctx.createStereoPanner();
        g.connect(p);
      }
      p.connect(out);
      p.connect(wet);
      chans[id] = { g, p };
    }
    if (pan !== undefined && chans[id].p.pan) chans[id].p.pan.value = pan;
    return chans[id].g;
  }
  /* volume (dB, or null for silent) and left-right place of one part */
  function mix(id, db, pan) {
    if (!ctx) return;
    const g = chan(id, pan);
    g.gain.setTargetAtTime(db === null ? 0 : amp(db), ctx.currentTime, 0.03);
  }
  const keep = (n, g) => {
    if (ctx.startRendering) return;
    live.push({ n, g });
    n.onended = () => {
      live = live.filter(x => x.n !== n);
    };
  };
  const amp = db => Math.pow(10, db / 20);
  /* x: lv [[seconds from the start, dB]...], hit (extra dB on the attack), leg (slurred from the last note), link (slurred into the next) */
  function play(set, midi, t, d, x = {}) {
    const vol = amp(x.gain || 0),
      lv = x.lv || [[0, 0]],
      hz0 = 440 * 2 ** ((midi - 69) / 12);
    const L = SMP[set].filter(x => bufs[set + x[0]]);
    const g = ctx.createGain(),
      v = ctx.createGain(),
      hitG = ctx.createGain(),
      f = ctx.createBiquadFilter();
    g.connect(v);
    v.connect(hitG);
    hitG.connect(f);
    const ch = chan(x.ch, x.pan);
    if (ch) f.connect(ch);
    else {
      f.connect(out);
      f.connect(wet);
    }
    const rel = Math.min(0.12, 0.05 + d * 0.12),
      hold = x.link ? d + 0.015 : Math.max(0.05, d - 0.035);
    // louder brass is also brighter
    const cut = db => Math.max(900, Math.min(15000, hz0 * (3 + 13 * Math.pow(10, db / 13))));
    f.type = 'lowpass';
    f.Q.value = 0.3;
    lv.forEach(([s, db], i) => {
      const m = i ? 'linearRampToValueAtTime' : 'setValueAtTime';
      v.gain[m](amp(db), t + s);
      f.frequency[m](cut(db + (x.hit && !i ? x.hit : 0)), t + s);
    });
    if (x.hit) {
      hitG.gain.setValueAtTime(amp(x.hit), t);
      hitG.gain.setTargetAtTime(1, t + 0.05, Math.min(0.12, d * 0.25));
    }
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + (x.leg ? 0.035 : 0.012));
    g.gain.setValueAtTime(vol, t + hold);
    g.gain.setTargetAtTime(0, t + hold, rel / 3);
    if (!L.length) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz0;
      f.disconnect();
      hitG.disconnect();
      if (ch) hitG.connect(ch);
      else {
        hitG.connect(out);
        hitG.connect(wet);
      }
      g.gain.cancelScheduledValues(0);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol * 0.22, t + 0.03);
      g.gain.setValueAtTime(vol * 0.22, t + hold);
      g.gain.setTargetAtTime(0, t + hold, rel / 3);
      o.connect(g);
      o.start(t);
      o.stop(t + d + 0.4);
      keep(o, g);
      return;
    }
    const s = L.reduce((a, x) => (Math.abs(x[0] - midi) < Math.abs(a[0] - midi) ? x : a)),
      rate = 2 ** ((midi - s[0] - s[1] / 100 + (x.cents || 0) / 100) / 12),
      buf = bufs[set + s[0]],
      real = (buf.duration - 0.5) / rate,
      /* a long note goes round the held middle of the recording. Each round overlaps the last, but never by more than half of it:
         the higher a note is above its recording, the sooner each round is over. A struck sound has no held middle and rings out */
      round = (buf.duration - 1.5) / rate,
      lap = Math.min(0.4, round / 2);
    const start = (at, off, fade) => {
      const n = ctx.createBufferSource();
      n.buffer = buf;
      n.playbackRate.value = rate;
      const h = ctx.createGain();
      if (fade) {
        h.gain.setValueAtTime(0, at);
        h.gain.linearRampToValueAtTime(1, at + lap * 0.75);
      }
      n.connect(h);
      h.connect(g);
      n.start(at, off);
      n.stop(Math.min(t + d + 0.5, at + buf.duration / rate));
      keep(n, g);
      return h;
    };
    start(t, x.leg ? 0.11 : 0.004, false);
    if (round < 0.02) return;
    for (let at = t + real - lap; at < t + d; at += round - lap) start(at, 0.9, true);
  }
  /* percussion is made here rather than recorded: noise and tuned tones shaped like each instrument */
  let hiss = null;
  const KIT = {
    bd: { v: 1, tone: [[118, 44, 0.32]], n: [300, 'lowpass', 0.03, 0.5] },
    ft: { v: 0.8, tone: [[128, 82, 0.42]], n: [900, 'lowpass', 0.04, 0.3] },
    mt: { v: 0.75, tone: [[190, 128, 0.34]], n: [1300, 'lowpass', 0.04, 0.3] },
    ht: { v: 0.7, tone: [[262, 182, 0.27]], n: [1600, 'lowpass', 0.04, 0.3] },
    sn: { v: 0.62, tone: [[232, 176, 0.09]], n: [1500, 'highpass', 0.17, 0.75] },
    rim: {
      v: 0.5,
      tone: [
        [820, 780, 0.03],
        [1720, 1650, 0.02],
      ],
      n: [2500, 'highpass', 0.02, 0.5],
    },
    hh: { v: 0.34, n: [7800, 'highpass', 0.055, 1] },
    ho: { v: 0.32, n: [7000, 'highpass', 0.38, 1] },
    hp: { v: 0.26, n: [6200, 'highpass', 0.045, 1] },
    cr: {
      v: 0.42,
      n: [4200, 'highpass', 1.5, 1],
      tone: [
        [3170, 3150, 0.9, 0.05],
        [4710, 4690, 0.7, 0.04],
      ],
    },
    rd: {
      v: 0.3,
      n: [6500, 'highpass', 0.55, 0.6],
      tone: [
        [5230, 5230, 0.35, 0.12],
        [3390, 3390, 0.3, 0.1],
      ],
    },
    tb: { v: 0.34, n: [8200, 'highpass', 0.16, 1] },
    tr: {
      v: 0.24,
      tone: [
        [4120, 4120, 1.3, 0.7],
        [6710, 6710, 1, 0.35],
      ],
    },
    cb: {
      v: 0.3,
      tone: [
        [562, 560, 0.16],
        [845, 842, 0.14],
      ],
    },
    cl: { v: 0.4, n: [1700, 'bandpass', 0.12, 1] },
  };
  function hit(k, t, x = {}) {
    init();
    const K = KIT[k] || KIT.sn,
      g = ctx.createGain();
    g.gain.value = K.v * 0.5 * amp((x.gain || 0) * 0.9);
    const ch = chan(x.ch, x.pan);
    if (ch) g.connect(ch);
    else {
      g.connect(out);
      g.connect(wet);
    }
    for (const [a, b, d, v = 1] of K.tone || []) {
      const o = ctx.createOscillator(),
        e = ctx.createGain();
      o.frequency.setValueAtTime(a, t);
      o.frequency.exponentialRampToValueAtTime(b, t + d * 0.45);
      e.gain.setValueAtTime(v, t);
      e.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(e);
      e.connect(g);
      o.start(t);
      o.stop(t + d + 0.02);
      keep(o, e);
    }
    if (K.n) {
      if (!hiss) {
        hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const d = hiss.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const [f, ty, d, v] = K.n,
        n = ctx.createBufferSource(),
        q = ctx.createBiquadFilter(),
        e = ctx.createGain();
      n.buffer = hiss;
      n.loop = true;
      q.type = ty;
      q.frequency.value = f;
      e.gain.setValueAtTime(v, t);
      e.gain.exponentialRampToValueAtTime(0.001, t + d);
      n.connect(q);
      q.connect(e);
      e.connect(g);
      n.start(t, Math.random());
      n.stop(t + d + 0.02);
      keep(n, e);
    }
  }
  function kettle(m, t, x = {}) {
    init();
    const g = ctx.createGain(),
      f = 440 * 2 ** ((m - 69) / 12);
    g.gain.value = 0.4 * amp(x.gain || 0);
    const ch = chan(x.ch, x.pan);
    if (ch) g.connect(ch);
    else {
      g.connect(out);
      g.connect(wet);
    }
    for (const [r, d, v] of [
      [1, 1.5, 1],
      [1.5, 0.9, 0.45],
      [1.99, 0.6, 0.3],
      [2.44, 0.4, 0.15],
    ]) {
      const o = ctx.createOscillator(),
        e = ctx.createGain();
      o.frequency.setValueAtTime(f * r * 1.02, t);
      o.frequency.exponentialRampToValueAtTime(f * r, t + 0.06);
      e.gain.setValueAtTime(v, t);
      e.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(e);
      e.connect(g);
      o.start(t);
      o.stop(t + d + 0.02);
      keep(o, e);
    }
  }
  function click(t, strong) {
    if (clickV <= 0) return;
    const o = ctx.createOscillator(),
      g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = strong ? 1760 : 1175;
    g.gain.setValueAtTime((strong ? 0.5 : 0.3) * clickV, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    o.connect(g);
    g.connect(out);
    o.start(t);
    o.stop(t + 0.08);
    keep(o, g);
  }
  function silence() {
    if (!ctx) return;
    const t = ctx.currentTime;
    live.forEach(({ n, g }) => {
      try {
        g.gain.cancelScheduledValues(t);
        g.gain.setTargetAtTime(0, t, 0.015);
        n.stop(t + 0.08);
      } catch (e) {
        try {
          n.stop();
        } catch (_) {}
      }
    });
    live = [];
  }
  /* play a stretch of music into memory instead of the speaker. parts: [[id, dB, place]...]; fill(): makes the notes, times from 0 */
  function render(sec, rate, parts, fill) {
    const O = window.OfflineAudioContext || window.webkitOfflineAudioContext,
      off = new O(2, Math.ceil(sec * rate), rate),
      was = [ctx, out, wet, live, chans, hiss];
    ctx = off;
    live = [];
    chans = {};
    hiss = hiss && hiss.sampleRate === rate ? hiss : null;
    try {
      out = off.createGain();
      out.gain.value = 0.95;
      out.connect(off.destination);
      const cv = off.createConvolver();
      cv.buffer = hall(off);
      wet = off.createGain();
      wet.gain.value = 0.16;
      wet.connect(cv);
      cv.connect(off.destination);
      for (const [id, db, pan] of parts) chan(id, pan).gain.value = amp(db);
      fill();
    } finally {
      [ctx, out, wet, live, chans, hiss] = was;
    }
    return new Promise((y, n) => {
      off.oncomplete = e => y(e.renderedBuffer);
      const p = off.startRendering();
      if (p && p.catch) p.catch(n);
    });
  }
  root.Sound = {
    render,
    files: () => Object.keys(SMP).flatMap(s => SMP[s].map(q => `samples/${s}-${q[0]}.mp3`)),
    options(o) {
      if ('master' in o) {
        masV = o.master;
        if (mas) mas.gain.setTargetAtTime(masV, ctx.currentTime, 0.03);
      }
      if ('click' in o) clickV = o.click;
      if ('delay' in o) delay = o.delay;
    },
    hit,
    kettle,
    mix,
    init,
    load,
    play,
    click,
    silence,
    now: () => (ctx ? ctx.currentTime : 0),
    lag: () => (delay !== null ? delay : ctx ? Math.min(0.25, ctx.outputLatency || ctx.baseLatency || 0) : 0),
    resume: () => init().resume(),
  };
})(window);
