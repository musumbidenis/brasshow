/* Draws bars of music. Returns simple shapes, so the same drawing goes to the screen (SVG) and to a PDF. */
(function (root) {
  'use strict';
  const M = root.Music,
    LET = 'CDEFGAB',
    Bot = { P: 30, G: 30, F: 18, C3: 24, C4: 22 };
  const SHARP = {
      G: [8, 5, 9, 6, 3, 7, 4],
      F: [6, 3, 7, 4, 1, 5, 2],
      C3: [7, 4, 8, 5, 2, 6, 3],
      C4: [2, 6, 3, 7, 4, 8, 5],
    },
    FLAT = {
      G: [4, 7, 3, 6, 2, 5, 1],
      F: [2, 5, 1, 4, 0, 3, -1],
      C3: [3, 6, 2, 5, 1, 4, 0],
      C4: [5, 8, 4, 7, 3, 6, 2],
    };
  /* view: {oct, clef(bar)} lets the player show the part in the octave of the chosen instrument */
  const pos = (n, clef, oct) =>
    n.h && clef === 'P'
      ? Math.max(...n.h.map(h => h[0]))
      : (n.o + (oct || 0)) * 7 + LET.indexOf(n.s) - Bot[clef];
  const wide = n => {
    const d = M.len(n);
    return (
      (n.gr ? n.gr.length * 1.15 + 0.3 : 0) +
      1.75 +
      1.05 * Math.log2(1 + d / 6) +
      (n.acc !== undefined ? 1 : 0) +
      (n.dots ? 0.5 * n.dots : 0)
    );
  };
  const glyphW = k => (GLYPHS[k] ? GLYPHS[k][1] : 1);
  function headW(b, first, newTime, newKey) {
    let w = 0;
    if (first) w += 3.4;
    if (first || newKey) w += Math.abs(b.key) * 0.95 + (b.key ? 0.7 : 0);
    if (newTime) w += 2.4 + (b.time[0] > 9 ? 1.2 : 0);
    return w;
  }
  /* a bar marked as the same as the one before it. The sign is drawn only while that is still true */
  const SAME =
      'r b dots t d full s o a tie h art dotted trill trem ferm breath ss se hp hpe hpt style tmp'.split(' '),
    isSame = (song, i) => {
      const b = song.bars[i],
        p = song.bars[i - 1];
      return !!(
        b.same &&
        p &&
        !p.re &&
        !b.rs &&
        !b.volta === !p.volta &&
        b.key === p.key &&
        b.clef === p.clef &&
        b.time.join() === p.time.join() &&
        b.notes.length === p.notes.length &&
        b.notes.some(n => !n.r) &&
        b.notes.every(
          (n, j) =>
            SAME.every(k => String(n[k] || '') === String(p.notes[j][k] || '')) &&
            (!n.dyn || n.dyn === p.notes[j].dyn),
        )
      );
    },
    /* the bars as they are drawn: the sign stands in place of the notes. A line starts with real notes (bar `at`), so that
       the player never has to look back for them */
    signed = (song, at) =>
      song.bars.some(b => b.same)
        ? song.bars.map((b, i) =>
            i !== at && isSame(song, i)
              ? Object.assign({}, b, { notes: [{ r: 1, full: 1, b: 1, dots: 0, sm: 1 }], all: b.notes })
              : b,
          )
        : song.bars;
  const fw = n => (n.mr ? 9 : n.sm ? 3.6 : n.full ? 4 : wide(n));
  const barW = b =>
    1.5 +
    (b.rs ? 1 : 0) +
    (b.re ? 0.8 : 0) +
    Math.max(
      3.6,
      b.notes.reduce((t, n) => t + fw(n), 0),
    );
  const chg = (song, i) => {
    const b = song.bars[i],
      p = song.bars[i - 1];
    return { t: !p || p.time.join() !== b.time.join(), k: p && p.key !== b.key };
  };
  /* pack bars into lines that fit `width` (in staff spaces) */
  /* where the notes of a bar stand on the paper: the middle of each head. A note that was added by hand goes between its neighbours */
  function places(b) {
    const N = b.notes,
      X = N.map(n => (n.x === undefined ? null : n.x)),
      S = b.S || 5;
    let a = b.x0 + S;
    for (let j = 0; j < N.length; j++) {
      if (X[j] === null || X[j] < a) {
        let k = j;
        while (k < N.length && (X[k] === null || X[k] < a)) k++;
        const z = k < N.length ? X[k] : b.x1 - S * 0.5,
          d = (z - a) / (k - j + 1);
        for (let q = j; q < k; q++) X[q] = a + d * (q - j + (j ? 0 : 0.5));
        j = k;
        if (k < N.length) a = X[k] + S * 0.3;
      } else a = X[j] + S * 0.3;
    }
    return X;
  }
  function pack(song, width, from = 0, to = song.bars.length, max = 99, plain) {
    const L = [],
      B = plain ? song.bars : signed(song);
    let c = null,
      w = 0;
    for (let i = from; i < to; i++) {
      const b = B[i],
        h = chg(song, i);
      const a = barW(b) + headW(b, false, h.t, h.k);
      if (!c || w + a > width || c.length >= max) {
        c = [];
        L.push(c);
        w = headW(b, true, h.t, h.k) + barW(song.bars[i]);
      } else w += a;
      c.push(i);
    }
    return L;
  }
  /* widths shared by all parts of a score, so that beats line up. songs: the parts as shown; lens: bar lengths in ticks */
  function grid(songs, lens) {
    const w = [],
      pts = [],
      hd = [];
    const N = lens.length,
      D = songs.map(signed);
    for (let i = 0; i < N; i++) {
      const S = new Set([0]);
      const B = songs.map(s => s.bars[i]).filter(Boolean);
      const L = lens[i];
      const ev = [];
      const Q = D.map(b => b[i]).filter(Boolean),
        sm = b => b.notes.some(n => n.sm),
        /* the sign needs little room, but only when no other part has notes here */
        small = Q.some(sm) && Q.every(b => sm(b) || b.notes.every(n => n.r));
      if (small) ev.push([0, L, 3.6]);
      else
        B.forEach(b => {
          let t = 0;
          b.notes.forEach(n => {
            const d = n.full ? L : M.len(n);
            if (t < L - 0.01) {
              const a = Math.round(t * 100) / 100;
              S.add(a);
              ev.push([a, Math.min(L, t + d), n.full ? 3.4 : n.r ? wide(n) * 0.85 : wide(n)]);
            }
            t += d;
          });
        });
      const T = [...S].sort((a, b) => a - b);
      T.push(L);
      const g = T.slice(1).map((t, k) => 1.2 + 0.45 * Math.log2(1 + (t - T[k]) / 6));
      ev.sort((a, b) => a[1] - a[0] - (b[1] - b[0]));
      for (const [a, z, need] of ev) {
        let p = T.findIndex(t => Math.abs(t - a) < 0.02),
          q = T.findIndex(t => t >= z - 0.02);
        if (q < 0) q = T.length - 1;
        let sum = 0;
        for (let k = p; k < q; k++) sum += g[k];
        if (sum < need && q > p) for (let k = p; k < q; k++) g[k] *= need / sum;
      }
      const X = [0];
      g.forEach(v => X.push(X[X.length - 1] + v));
      pts.push({ T, X });
      w.push(1.5 + (B.some(b => b.rs) ? 1 : 0) + (B.some(b => b.re) ? 0.8 : 0) + X[X.length - 1]);
      hd.push(k =>
        Math.max(
          ...songs
            .filter(s => s.bars[i])
            .map(s => {
              const h = chg(s, i);
              return headW(s.bars[i], k, h.t, h.k);
            }),
        ),
      );
    }
    const at = (i, t) => {
      const { T, X } = pts[i];
      let k = 0;
      while (k < T.length - 2 && T[k + 1] <= t + 0.02) k++;
      return X[k] + (X[k + 1] - X[k]) * Math.max(0, Math.min(1, (t - T[k]) / (T[k + 1] - T[k])));
    };
    return {
      w,
      at,
      sum: i => pts[i].X[pts[i].X.length - 1],
      hd,
      rs: i => songs.some(s => s.bars[i] && s.bars[i].rs),
      re: i => songs.some(s => s.bars[i] && s.bars[i].re),
      pack(width, max) {
        const L = [],
          W = typeof width === 'function' ? width : () => width;
        let c = null,
          x = 0;
        for (let i = 0; i < N; i++) {
          const a = w[i] + hd[i](false);
          if (!c || x + a > W(L.length - 1) || c.length >= max) {
            c = [i];
            L.push(c);
            x = w[i] + hd[i](true);
          } else {
            c.push(i);
            x += a;
          }
        }
        return L;
      },
    };
  }
  /* a colour for each letter name, C to B */
  const PITCH = ['#c62828', '#d9670a', '#b38600', '#2e8540', '#00838f', '#3558c4', '#9c27a0'];
  /* one line of music. s = pixels per staff space */
  /* o.follow={x0,k,left}: put every bar and note where it stands on the paper. x0 is the paper's left edge of this line, k pixels
   for one unit of paper, left where the staff begins */
  function line(song, idx, width, s, o = {}) {
    const FO = o.follow,
      FX = v => (v - FO.x0) * FO.k;
    const out = [],
      hits = [],
      boxes = {},
      oct = o.oct || 0;
    const cl = b => (o.clef ? o.clef(b) : b.clef);
    const B = o.plain || FO ? song.bars : signed(song, o.grid ? -1 : idx[0]);
    const W = width / s;
    const GR = o.grid,
      BW = i => (GR ? GR.w[i] : barW(B[i])),
      HW = (i, k) => {
        const h = chg(song, i);
        return GR ? GR.hd[i](k === 0) : headW(B[i], k === 0, h.t, h.k);
      };
    let nat = 0;
    idx.forEach((i, k) => {
      nat += BW(i) + HW(i, k);
    });
    const fixed = idx.reduce((t, i, k) => t + HW(i, k), 0);
    const loose = !FO && o.last && nat < W * 0.62;
    const st = FO ? 1 : loose ? Math.min(1.25, (W - fixed) / (nat - fixed)) : (W - fixed) / (nat - fixed);
    // vertical room
    let hi = 9,
      lo = -1;
    idx.forEach(i =>
      B[i].notes.forEach(n => {
        if (!n.r) {
          const p = pos(n, cl(B[i]), oct);
          const up = p < 4 || !!n.h;
          if (n.h) lo = Math.min(lo, Math.min(...n.h.map(h => h[0])) - 1.5);
          hi = Math.max(hi, p + (up ? 7.4 : 2));
          lo = Math.min(lo, p - (up ? (n.art && n.art !== 'marc' ? 4 : 1.5) : 7.4));
        }
      }),
    ); /* notes on one beam share one direction, so a low note can hang from a beam far below it */
    idx.forEach(i => {
      const b = B[i],
        beat = b.time[1] === 8 && b.time[0] % 3 === 0 ? 36 : 24;
      let t = 0,
        g = null;
      const end = () => {
        if (g && g.p.length > 1) {
          const up = g.h || g.p.reduce((q, v) => q + v - 4, 0) < 0;
          if (up) hi = Math.max(hi, Math.max(...g.p) + 7.4);
          else lo = Math.min(lo, Math.min(...g.p) - 7.4);
        }
        g = null;
      };
      b.notes.forEach(n => {
        const k = Math.floor(t / beat + 0.001);
        if (n.r || n.b < 8) end();
        else {
          if (g && g.k !== k) end();
          g = g || { k, p: [], h: !!n.h };
          g.p.push(pos(n, cl(b), oct));
        }
        t += M.noteLen(b, n);
      });
      end();
    });
    const M0 = i => B[i].notes;
    let VP = 0;
    if (idx.some(i => B[i].volta)) {
      /* above the highest note, stem or sign under any bracket on this line */ let hv = 9;
      idx.forEach(
        i =>
          B[i].volta &&
          M0(i).forEach(n => {
            if (n.r) return;
            const p = pos(n, cl(B[i]), oct);
            hv = Math.max(
              hv,
              p +
                (p < 4 || n.h ? 7.4 : 2) +
                (n.ferm || n.trill || n.art === 'marc' ? 2.6 : n.ss || n.si ? 1 : 0),
            );
          }),
      );
      VP = Math.max(12.2, hv + 3);
      hi = Math.max(hi, VP + 0.4);
    }
    const vTop = () => y0 - ((VP - 8) / 2) * s;
    if (idx.some(i => M0(i).some(n => n.mr))) hi = Math.max(hi, 14.5);
    const tall = idx.some(
      i => B[i].segno || B[i].coda || B[i].tocoda || B[i].fine || B[i].jump || M0(i).some(n => n.tmp),
    );
    const hi0 = hi;
    if (idx.some(i => M0(i).some(n => n.ferm || n.trill || n.art === 'marc'))) hi += 2.6;
    if (o.num && (o.num === 'bar' || o.num === 'line')) hi = Math.max(hi, 11.5);
    if (tall) hi += 3.4;
    else if (idx.some(i => M0(i).some(n => n.ss || n.si))) hi += 1;
    const row = idx.some(i => M0(i).some(n => n.dyn || n.hp || n.hi));
    const y0 = ((hi - 8) / 2) * s + s * 0.6,
      bot = y0 + 4 * s,
      KD =
        !o.nofing && idx.some(i => M0(i).some(n => !n.r && n.fg && n.fg.slice(0, 2) === 'k:'))
          ? idx.some(i =>
              M0(i).some(n => n.fg && /[♯♭A-F]/.test(n.fg.replace(/^k:/, '').replace(/\b[ORT]\b/g, ''))),
            )
            ? 8.6
            : 7.4
          : 0,
      NM = o.names && !song.perc ? 1.9 : 0,
      blank = !NM && !KD && !idx.some(i => M0(i).some(n => n.fg)),
      ny = bot + (-lo / 2) * s + s * 1.9,
      fy = ny + (NM && !o.nofing ? NM * s : 0),
      dy = fy + s * (blank ? 1 : 2.5 + KD - (KD ? 1.2 : 0)),
      H =
        fy +
        s * ((o.nofing && !NM) || blank ? -0.6 : o.nofing ? 0.9 : KD ? KD - 0.8 : 0.9) +
        (row ? s * 2.2 : 0);
    const Y = p => bot - (p * s) / 2;
    const G = (k, x, y, sc) => {
      if (GLYPHS[k]) out.push(['g', k, x, y, (sc || 1) * s]);
    };
    const Ln = (a, b, c, d, w) => out.push(['l', a, b, c, d, w * s]);
    let x = 0;
    const end = loose ? nat * s * 1.0 : width;
    const endX = loose ? (fixed + (nat - fixed) * st) * s : width;
    for (let k = 0; k < 5; k++) Ln(FO ? FX(FO.left) : 0, y0 + k * s, endX, y0 + k * s, 0.1);
    const at = {}; // bar:note -> geometry
    idx.forEach((i, k) => {
      if (FO) x = FX(k ? B[i].x0 : FO.left);
      const b = B[i],
        h = chg(song, i),
        c = cl(b),
        bx = x,
        HD = !FO || FO.head,
        xs = FO ? places(b) : null;
      if (!HD && k === 0) {
        h.t = false;
        h.k = false;
      }
      if (k === 0 && HD) {
        if (c === 'P') G('percClef', x + 0.8 * s, Y(4));
        else
          G(
            c === 'G' ? 'gClef' : c === 'F' ? 'fClef' : 'cClef',
            x + 0.5 * s,
            c === 'G' ? Y(2) : c === 'F' ? Y(6) : Y(c === 'C3' ? 4 : 6),
          );
        x += 3.4 * s;
      }
      if (((k === 0 && HD) || h.k) && b.key) {
        const t = b.key > 0 ? SHARP[c] : FLAT[c];
        for (let q = 0; q < Math.abs(b.key); q++) G(b.key > 0 ? 'sharp' : 'flat', x + q * 0.95 * s, Y(t[q]));
      }
      if ((k === 0 && HD) || h.k) x += (Math.abs(b.key) * 0.95 + (b.key ? 0.7 : 0)) * s;
      if (h.t) {
        const d = (v, p) => {
          const t = String(v).split(''),
            w = t.reduce((a, q) => a + glyphW('ts' + q), 0);
          let q = x + (b.time[0] > 9 ? 1.5 : 0.95) * s - (w * s) / 2;
          t.forEach(z => {
            G('ts' + z, q, Y(p));
            q += glyphW('ts' + z) * s;
          });
        };
        d(b.time[0], 6);
        d(b.time[1], 2);
        x += (2.4 + (b.time[0] > 9 ? 1.2 : 0)) * s;
      }
      if (GR) x = bx + HW(i, k) * s;
      if (FO && (k || !HD)) x = bx;
      if (b.rs) {
        Ln(x + 0.25 * s, y0, x + 0.25 * s, bot, 0.5);
        Ln(x + 0.8 * s, y0, x + 0.8 * s, bot, 0.14);
        G('dot', x + 1.1 * s, Y(5));
        G('dot', x + 1.1 * s, Y(3));
      }
      const rsG = GR ? GR.rs(i) : b.rs,
        reG = GR ? GR.re(i) : b.re;
      const bw = FO ? FX(b.x1) - x : BW(i) * s * st;
      let nx = x + (0.85 + (rsG ? 1 : 0)) * s * st,
        tk = 0;
      const nx0 = nx;
      const sum = b.notes.reduce((t, n) => t + fw(n), 0),
        room = bw - (1.5 + (rsG ? 1 : 0) + (reG ? 0.8 : 0)) * s * st;
      boxes[i] = { x0: bx, x1: x + bw, n0: nx0, nw: room, y0: y0 - s * 2, y1: fy - s * 1.1 };
      b.notes.forEach((n, j) => {
        let w = (fw(n) / sum) * room;
        if (GR) {
          const u = room / GR.sum(i),
            d = n.full ? 1e6 : M.len(n);
          nx = nx0 + GR.at(i, tk) * u;
          w = nx0 + GR.at(i, tk + d) * u - nx;
          tk += d;
        }
        if (FO && !n.full) {
          nx =
            FX(xs[j]) -
            (n.r ? 0.7 : 0.59 + (n.gr ? n.gr.length * 1.15 : 0) + (n.acc !== undefined ? 1.05 : 0)) * s;
          w = (j + 1 < xs.length ? FX(xs[j + 1]) : x + bw) - FX(xs[j]);
        }
        const g = { x0: nx, w, n, i, j };
        const ac = n.acc !== undefined && !n.r ? 1 : 0;
        if (n.sm) {
          const m = x + bw / 2;
          out.push(['p', [m - 1.25 * s, Y(2), m - 0.55 * s, Y(2), m + 1.25 * s, Y(6), m + 0.55 * s, Y(6)]]);
          G('dot', m - 1.15 * s, Y(5));
          G('dot', m + 0.75 * s, Y(3));
          g.cx = m;
          g.r = 1;
        } else if (n.mr) {
          const a = x + 1.2 * s,
            z = x + bw - 1.2 * s,
            m = (a + z) / 2,
            t = String(n.mr).split(''),
            tw = t.reduce((q, c) => q + glyphW('ts' + c), 0) * s;
          Ln(a, Y(4), z, Y(4), 0.85);
          Ln(a, Y(6), a, Y(2), 0.16);
          Ln(z, Y(6), z, Y(2), 0.16);
          let q = m - tw / 2;
          t.forEach(c => {
            G('ts' + c, q, Y(11.6));
            q += glyphW('ts' + c) * s;
          });
          g.cx = m;
          g.r = 1;
        } else if (n.r) {
          const cx = n.full ? x + bw / 2 - 0.6 * s : nx + 0.1 * s,
            k = { 1: 'restW', 2: 'restH', 4: 'restQ', 8: 'rest8', 16: 'rest16', 32: 'rest32', 64: 'rest64' }[
              n.b
            ];
          G(k, cx, k === 'restW' ? Y(6) : Y(4));
          g.cx = cx + 0.6 * s;
          for (let d = 0; d < (n.dots || 0); d++) G('dot', cx + (glyphW(k) + 0.25 + d * 0.6) * s, Y(5));
          g.r = 1;
        } else {
          const gw = n.gr ? n.gr.length * 1.15 * s : 0;
          if (gw)
            n.gr.forEach((q, z) => {
              const gp = pos(q, c, oct),
                X = nx + z * 1.15 * s;
              G('headBlack', X, Y(gp), 0.62);
              Ln(X + 0.7 * s, Y(gp) - 0.1 * s, X + 0.7 * s, Y(gp) - 2.3 * s, 0.09);
              if (n.gr.length === 1) G('flag1u', X + 0.68 * s, Y(gp) - 2.3 * s, 0.55);
              for (let l = -2; l >= gp; l -= 2) Ln(X - 0.2 * s, Y(l), X + 0.95 * s, Y(l), 0.1);
              for (let l = 10; l <= gp; l += 2) Ln(X - 0.2 * s, Y(l), X + 0.95 * s, Y(l), 0.1);
            });
          if (n.gr && n.gr.length > 1)
            Ln(
              nx + 0.7 * s,
              Y(Math.max(...n.gr.map(q => pos(q, c, oct)))) - 2.3 * s,
              nx + (n.gr.length - 1) * 1.15 * s + 0.7 * s,
              Y(Math.max(...n.gr.map(q => pos(q, c, oct)))) - 2.3 * s,
              0.3,
            );
          const p = pos(n, c, oct),
            hx = nx + gw + ac * 1.05 * s;
          g.p = p;
          g.x = hx;
          g.cx = hx + 0.59 * s;
          g.y = Y(p);
          g.up = p < 4 || !!n.h;
          if (n.h) {
            const q = Math.min(...n.h.map(h => h[0]));
            g.ys = Y(q);
            g.lo = q;
          }
          const hk = n.b === 1 ? 'headWhole' : n.b === 2 ? 'headHalf' : 'headBlack';
          const hw = glyphW(hk);
          if (ac)
            G({ 1: 'sharp', '-1': 'flat', 0: 'natural', 2: 'dsharp', '-2': 'dflat' }[n.acc], nx + gw, Y(p));
          if (n.h) for (const [q, cross] of n.h) G(cross ? 'headX' : hk, hx, Y(q));
          else out.push(['g', hk, hx, Y(p), s, o.color ? PITCH[LET.indexOf(n.s)] : '']);
          if (n.b === 1) g.cx = hx + 0.84 * s;
          for (let q = -2; q >= (g.lo ?? p); q -= 2)
            Ln(hx - 0.35 * s, Y(q), hx + (hw + 0.35) * s, Y(q), 0.13);
          for (let q = 10; q <= p; q += 2) Ln(hx - 0.35 * s, Y(q), hx + (hw + 0.35) * s, Y(q), 0.13);
          for (let d = 0; d < (n.dots || 0); d++)
            G('dot', hx + (hw + 0.3 + d * 0.6) * s, Y(p % 2 === 0 ? p + 1 : p));
        }
        at[i + ':' + j] = g;
        hits.push({ i, j, x0: n.full ? x : nx - 0.3 * s, x1: n.full ? x + bw : nx + w - 0.3 * s, cx: g.cx });
        nx += w;
      });
      /* the notes the sign stands for still have a place, for the line that moves along while they are played */
      if (b.all) {
        const L = b.all.reduce((t, n) => t + M.noteLen(b, n), 0) || 1;
        let t = 0;
        b.all.forEach((n, j) => {
          at[i + ':' + j] = { x0: x, w: bw, n: b.notes[0], i, j, r: 1, cx: nx0 + (room * t) / L };
          t += M.noteLen(b, n);
        });
      }
      // beams: notes shorter than a quarter inside the same beat
      const beat = b.time[1] === 8 && b.time[0] % 3 === 0 ? 36 : 24,
        gr = [];
      let t = 0,
        cur = null;
      b.notes.forEach((n, j) => {
        const ok = !n.r && n.b >= 8;
        if (ok && cur && Math.floor(cur.t / beat + 0.001) === Math.floor(t / beat + 0.001))
          cur.g.push(at[i + ':' + j]);
        else {
          if (cur) gr.push(cur.g);
          cur = ok ? { t, g: [at[i + ':' + j]] } : null;
        }
        t += M.noteLen(b, n);
      });
      if (cur) gr.push(cur.g);
      const beamed = new Set();
      gr.filter(g => g.length > 1).forEach(g => {
        const up = !!g[0].n.h || g.reduce((a, z) => a + z.p - 4, 0) < 0;
        g.forEach(z => {
          z.up = up;
          beamed.add(z);
        });
        const sx = z => (up ? z.x + 1.12 * s : z.x + 0.06 * s);
        const a = g[0],
          z = g[g.length - 1];
        let sl = Math.max(-0.22, Math.min(0.22, ((z.y - a.y) / (sx(z) - sx(a) || 1)) * 0.5));
        const base = g.map(q => (up ? q.y - 3.3 * s : q.y + 3.3 * s) - sl * (sx(q) - sx(a)));
        const y = up ? Math.min(...base) : Math.max(...base);
        const by = X => y + sl * (X - sx(a));
        g.forEach(q => {
          const X = sx(q);
          Ln(X, (q.ys ?? q.y) + (up ? -0.17 : 0.17) * s, X, by(X), 0.12);
          q.tip = by(X);
        });
        const dir = up ? 1 : -1;
        const bar = (xa, xb, l) => {
          const o1 = l * 0.78 * s * dir,
            h = 0.5 * s * dir;
          out.push([
            'p',
            [
              xa - 0.06 * s,
              by(xa) + o1,
              xb + 0.06 * s,
              by(xb) + o1,
              xb + 0.06 * s,
              by(xb) + o1 + h,
              xa - 0.06 * s,
              by(xa) + o1 + h,
            ],
          ]);
        };
        for (let l = 0; l < 4; l++) {
          const need = 8 << l;
          for (let q = 0; q < g.length; q++) {
            if (g[q].n.b < need) continue;
            let r = q;
            while (r + 1 < g.length && g[r + 1].n.b >= need) r++;
            if (r > q) bar(sx(g[q]), sx(g[r]), l);
            else {
              const X = sx(g[q]),
                d = q === g.length - 1 || (q > 0 && g[q - 1].n.b >= need / 2 && q % 2 === 1) ? -1 : 1;
              bar(d < 0 ? X - 1.1 * s : X, d < 0 ? X : X + 1.1 * s, l);
            }
            q = r;
          }
        }
      });
      b.notes.forEach((n, j) => {
        const g = at[i + ':' + j];
        if (n.r || n.b === 1 || beamed.has(g)) return;
        const X = g.up ? g.x + 1.12 * s : g.x + 0.06 * s;
        let e = g.y + (g.up ? -3.5 : 3.5) * s;
        if ((g.p > 11 && !n.h && !g.up) || (g.p < -3 && g.up)) e = Y(4);
        Ln(X, (g.ys ?? g.y) + (g.up ? -0.17 : 0.17) * s, X, e, 0.12);
        g.tip = e;
        if (n.b >= 8) G('flag' + { 8: 1, 16: 2, 32: 3, 64: 4 }[n.b] + (g.up ? 'u' : 'd'), X - 0.06 * s, e);
      });
      // triplet numbers
      let tr = [];
      b.notes.forEach((n, j) => {
        if (n.t) {
          tr.push(at[i + ':' + j]);
          const d = tr.reduce((a, z) => a + M.len(z.n) / M.tf(z.n), 0),
            A = n.t === 1 ? 3 : n.t[0],
            nx_ = b.notes[j + 1];
          if (
            !nx_ ||
            !nx_.t ||
            String(nx_.t) !== String(n.t) ||
            ([1.5, 3, 6, 12, 24, 48].some(v => Math.abs(v * A - d) < 0.01) &&
              tr.length > 1 &&
              (A === 3 || tr.length >= A))
          ) {
            const ys = tr.map(z => (z.r ? Y(9) : Math.min(z.y - 0.8 * s, z.tip !== undefined ? z.tip : 1e9)));
            out.push([
              't',
              String(A),
              (tr[0].cx + tr[tr.length - 1].cx) / 2,
              Math.min(...ys) - 0.45 * s,
              1.35 * s,
              'i',
            ]);
            tr = [];
          }
        } else tr = [];
      });
      if (b.volta) {
        const vy = vTop(),
          /* on a new line the bracket starts after the clef, clear of the bar number */
          vx = k ? bx : x - 0.4 * s;
        const on = B[i + 1] && B[i + 1].volta === b.volta && !b.re && idx.includes(i + 1);
        Ln(
          B[i - 1] && B[i - 1].volta === b.volta && !B[i - 1].re && k ? bx : vx + 0.2 * s,
          vy,
          x + bw - (on ? 0 : 0.3 * s),
          vy,
          0.1,
        );
        if (!B[i - 1] || B[i - 1].volta !== b.volta) {
          Ln(vx + 0.2 * s, vy, vx + 0.2 * s, vy + 1.3 * s, 0.1);
          out.push([
            't',
            M.endName(b),
            vx + (0.5 + M.endName(b).length * 0.36) * s,
            vy + 1.35 * s,
            1.4 * s,
            '',
          ]);
        }
        if (b.re) Ln(x + bw - 0.3 * s, vy, x + bw - 0.3 * s, vy + 1.3 * s, 0.1);
      }
      x += bw;
      const last = i === B.length - 1;
      if (b.re || last) {
        Ln(x - 0.25 * s, y0, x - 0.25 * s, bot, 0.5);
        Ln(x - 0.8 * s, y0, x - 0.8 * s, bot, 0.14);
        if (b.re) {
          G('dot', x - 1.5 * s, Y(5));
          G('dot', x - 1.5 * s, Y(3));
        }
      } else Ln(x, y0, x, bot, 0.14);
    });
    // expression marks
    const seq = [];
    idx.forEach(i => B[i].notes.forEach((n, j) => seq.push(at[i + ':' + j])));
    const topOf = g => (g.r ? y0 : Math.min(y0, g.y - 0.6 * s, g.tip ?? 1e9)),
      ty = y0 - ((hi - 8.4) / 2) * s + s * 1.1;
    const mid = (k, x, y, sc = 1) => G(k, x - (glyphW(k) * s * sc) / 2, y, sc);
    seq.forEach(g => {
      const n = g.n;
      if (!g.r && n.art) {
        const ab = !g.up || n.art === 'marc',
          y =
            n.art === 'marc'
              ? Math.min(topOf(g), Y(8)) - 0.45 * s
              : g.y + (ab ? -1 : 1) * (g.p % 2 === 0 && g.p >= 0 && g.p <= 8 ? 1.5 : 1.05) * s;
        if (n.art === 'stac' || n.art === 'port') G('dot', g.cx - 0.2 * s, y);
        if (n.art === 'port')
          Ln(g.cx - 0.6 * s, y + (ab ? -0.6 : 0.6) * s, g.cx + 0.6 * s, y + (ab ? -0.6 : 0.6) * s, 0.16);
        if (n.art === 'ten') Ln(g.cx - 0.65 * s, y, g.cx + 0.65 * s, y, 0.17);
        if (n.dotted) G('dot', g.cx - 0.2 * s, y);
        const y2 = y + (n.dotted ? (ab ? -1 : 1) * 0.75 * s : 0);
        if (n.art === 'acc') mid('xaccent', g.cx, y2 + (ab ? 0 : 0.9 * s));
        if (n.art === 'marc') mid('xmarc', g.cx, y2);
      }
      if (n.trem && !g.r) {
        /* across the stem, clear of the head and of any beam */
        const d = g.up ? -1 : 1,
          X = g.tip === undefined ? g.cx : g.up ? g.x + 1.12 * s : g.x + 0.06 * s,
          y1 = (g.tip === undefined ? g.y - 2.2 * s : g.y + d * 1.75 * s) - ((n.trem - 1) * 0.72 * s) / 2;
        for (let i = 0; i < n.trem; i++) {
          const y = y1 + i * 0.72 * s;
          out.push([
            'p',
            [X - 0.6 * s, y, X + 0.6 * s, y - 0.3 * s, X + 0.6 * s, y + 0.1 * s, X - 0.6 * s, y + 0.4 * s],
          ]);
        }
      }
      if (n.trill) mid('xtrill', g.cx, topOf(g) - 0.7 * s, 0.9);
      if (n.ferm) mid('xfermata', g.cx, topOf(g) - (n.art === 'marc' ? 1.7 : 0.6) * s);
      if (n.breath) G('xbreath', Math.min(endX - s, g.x0 + g.w - 0.6 * s), y0 - 0.2 * s);
      if (n.tmp)
        out.push([
          't',
          { rit: 'rit.', accel: 'accel.', atempo: 'a tempo' }[n.tmp] || '♩ = ' + n.tmp,
          g.cx + s,
          ty,
          1.6 * s,
          'i',
        ]);
      if (n.dyn) {
        const L = n.dyn.split('').filter(c => GLYPHS['x' + c]);
        const w = L.reduce((a, c) => a + glyphW('x' + c), 0) * 0.95;
        let x = g.cx - (w * s) / 2;
        L.forEach(c => {
          G('x' + c, x, dy, 0.95);
          x += glyphW('x' + c) * 0.95 * s;
        });
        g.dw = (w * s) / 2 + 0.4 * s;
      }
    });
    {
      let h = null;
      const shut = (x, open) => {
        if (!h) return;
        const a = h.x,
          z = Math.max(x, a + 2 * s),
          m = 0.75 * s,
          y = dy - 0.55 * s;
        if (h.txt) out.push(['t', h.t === '<' ? 'cresc.' : 'dim.', a + 1.6 * s, dy, 1.6 * s, 'i']);
        else {
          const u = h.t === '<' ? [h.mid ? 0.3 * m : 0, m] : [m, open ? 0.3 * m : 0];
          Ln(a, y - u[0], z, y - u[1], 0.12);
          Ln(a, y + u[0], z, y + u[1], 0.12);
        }
        h = null;
      };
      seq.forEach((g, k) => {
        const n = g.n;
        if (k === 0 && n.hi && !n.hpt) h = { t: n.hi, x: g.cx - 1.6 * s, mid: 1 };
        if (h && (n.hpe || n.hp || n.dyn) && (k || n.hpe)) shut(g.cx - (g.dw || 0.3 * s));
        if (n.hp) h = { t: n.hp, x: g.cx + (g.dw || -0.3 * s), txt: n.hpt };
      });
      if (h) shut(endX - 0.3 * s, 1);
    }
    {
      const st = [];
      for (let q = 0; q < (seq[0] ? seq[0].n.si || 0 : 0); q++) st.push(null);
      const arc = (a, b) => {
        const r = seq.filter(g => !g.r && g.x >= (a ? a.x : -1) && g.x <= (b ? b.x : 1e9));
        if (!r.length) return;
        const at1 = a || b || r[0],
          ab = at1.up ? r.some(g => !g.up) : true,
          d = ab ? -1 : 1;
        const yy = g =>
          ab
            ? (g.up && g.tip !== undefined ? g.tip : g.y) - 0.75 * s
            : (!g.up && g.tip !== undefined ? g.tip : g.y) + 0.75 * s;
        const xa = a ? a.cx : r[0].cx - 2.4 * s,
          xb = b ? b.cx : endX;
        const e = ab ? Math.min(...r.map(yy)) : Math.max(...r.map(yy));
        /* with neither end here, the slur runs over the whole line */ const ya = yy(at1),
          yb = b ? yy(b) : ya,
          y = ab ? Math.min(ya, yb) : Math.max(ya, yb);
        const hgt = Math.max(
          Math.abs(e - y) * 1.3 + 0.5 * s,
          Math.min(1.7, 0.7 + ((xb - xa) / s) * 0.05) * s,
        );
        if (xb > xa + s) out.push(['c', xa, y, xb, d * hgt, s * 0.2]);
      };
      seq.forEach(g => {
        const n = g.n;
        for (let q = 0; q < (n.se || 0) && st.length; q++) arc(st.pop(), g);
        for (let q = 0; q < (n.ss || 0); q++) st.push(g);
      });
      st.forEach(a => arc(a, null));
    }
    idx.forEach(i => {
      const b = B[i],
        q = boxes[i];
      const t = (w, x) => out.push(['t', w, x, ty, 1.6 * s, '']);
      if (b.segno) mid('xsegno', q.x0 + 1.2 * s, ty, 0.75);
      if (b.coda) mid('xcoda', q.x0 + 1.4 * s, ty - 0.4 * s, 0.8);
      const e = [
        b.tocoda && 'To Coda',
        b.fine && 'Fine',
        b.jump &&
          { DC: 'D.C.', DS: 'D.S.' }[b.jump] + (b.al ? ' al ' + (b.al === 'fine' ? 'Fine' : 'Coda') : ''),
      ]
        .filter(Boolean)
        .join(' ');
      if (e) t(e, q.x1 - Math.min((q.x1 - q.x0) / 2, e.length * 0.42 * s));
    });
    // ties
    idx.forEach((i, k) =>
      B[i].notes.forEach((n, j) => {
        if (!n.tie || n.r) return;
        const a = at[i + ':' + j];
        let q = at[i + ':' + (j + 1)] || (B[i].notes[j + 1] ? null : at[idx[k + 1] + ':0']);
        const dn = a.up ? 1 : -1;
        const x1 = a.cx + 0.75 * s,
          x2 = q && !q.r ? q.cx - 0.75 * s : Math.min(endX, a.cx + 3 * s),
          y = a.y + dn * 0.55 * s;
        if (x2 > x1)
          out.push(['c', x1, y, x2, dn * Math.min(1.1, 0.45 + ((x2 - x1) / s) * 0.08) * s, s * 0.16]);
        if (q && !q.r && !B[i].notes[j + 1]) q.tiedIn = 1;
      }),
    );
    const f0 = B[idx[0]].notes[0];
    if (f0 && f0.held) {
      const q = at[idx[0] + ':0'];
      const dn = q.up ? 1 : -1;
      out.push(['c', q.cx - 2.2 * s, q.y + dn * 0.55 * s, q.cx - 0.75 * s, dn * 0.45 * s, s * 0.16]);
    }
    const tint = n => (o.color && !n.h ? PITCH[LET.indexOf(n.s)] : '');
    if (NM)
      idx.forEach(i =>
        B[i].notes.forEach((n, j) => {
          if (!n.r && !n.held) out.push(['t', M.nameOf(n), at[i + ':' + j].cx, ny, 1.55 * s, '', tint(n)]);
        }),
      );
    if (o.num)
      idx.forEach((i, k) => {
        const v = B[i].no ?? i + 1;
        if ((o.num === 'bar' || k === 0) && v > 1)
          out.push(['t', String(v), boxes[i].x0 + (k ? 0 : 0.7 * s), y0 - 0.75 * s, 1.25 * s, 'i']);
      });
    // one fingering per note; tied notes share one, centred between them
    const F = [];
    if (!o.nofing) {
      let c = null;
      idx.forEach(i =>
        B[i].notes.forEach((n, j) => {
          if (n.r) {
            c = null;
            return;
          }
          const g = at[i + ':' + j];
          if (n.held && c) c.push(g);
          else if (n.held) {
            c = null;
          } else F.push((c = [g]));
        }),
      );
      const wd = f => (f.slice(0, 2) === 'k:' ? 1 : (f.length * 2 - 1) * 0.36 * 1.55);
      /* always written the same way, 1-2: where notes stand close the numbers get smaller,
         and only when they would become too small to read does the whole line drop its dashes */
      let tight = false;
      const small = new Map();
      for (let q = 0; q + 1 < F.length; q++) {
        const a = F[q],
          b = F[q + 1];
        const xa = (a[0].cx + a[a.length - 1].cx) / 2,
          xb = (b[0].cx + b[b.length - 1].cx) / 2,
          r = (xb - xa) / s / ((wd(a[0].n.fg || '0') + wd(b[0].n.fg || '0')) / 2 + 0.25);
        if (r < 0.7) tight = true;
        else if (r < 1) for (const c of [a, b]) small.set(c, Math.min(small.get(c) || 1, r));
      }
      F.forEach(c => {
        const g = c[0],
          f = g.n.fg;
        if (f === '') return;
        if (f && f.slice(0, 2) === 'k:') {
          const X = (g.cx + c[c.length - 1].cx) / 2,
            K = f.slice(2).split(' '),
            on = k => K.includes(k);
          let y = fy - 1.3 * s;
          if (on('O')) out.push(['t', '8', X, y + 0.35 * s, 1.15 * s, '']);
          else if (song.reed !== 'sax') out.push(['o', X - (on('R') ? 0.35 * s : 0), y, 0.3 * s, on('T')]);
          if (on('R')) out.push(['t', 'R', X + 0.55 * s, y + 0.35 * s, 1 * s, '']);
          y += 1 * s;
          for (let q = 1; q < 7; q++) {
            if (q === 4) y += 0.35 * s;
            out.push(['o', X, y, 0.41 * s, on(String(q))]);
            y += 0.98 * s;
          }
          const e = K.filter(k => k && !/^[ORT1-6]$/.test(k)).map(k => k.replace(/^[sapt](?=[A-G])/, ''));
          if (e.length)
            out.push([
              't',
              e.slice(0, 2).join(' ') + (e.length > 2 ? '+' : ''),
              X,
              y + 0.55 * s,
              (e.length > 1 ? 0.95 : 1.15) * s,
              '',
            ]);
          return;
        }
        out.push([
          'f',
          M.label(g.n.fg, tight),
          (g.cx + c[c.length - 1].cx) / 2,
          fy,
          (FO ? 1.55 : 1.75) * s * ((!tight && small.get(c)) || 1),
          g.i + ':' + g.j,
        ]);
      });
    }
    return {
      ops: out,
      h: H,
      w: width,
      at,
      hits,
      boxes,
      top: y0,
      bot,
      fy,
      /* where the fingerings begin; nothing when there are none */
      ff: o.nofing || blank ? 0 : KD ? fy - 2.4 * s : (NM ? ny : fy) - 1.35 * s,
      fb: o.nofing && !NM ? fy - s * 1.2 : KD ? fy + (KD - 1.5) * s : blank ? bot + s * 1.2 : fy + 0.55 * s,
    };
  }
  const r1 = v => Math.round(v * 100) / 100;
  function body(L) {
    let t = '';
    for (const o of L.ops) {
      switch (o[0]) {
        case 'g':
          t += `<path${o[5] ? ` fill="${o[5]}"` : ''} d="${GLYPHS[o[1]][0]}" transform="translate(${r1(o[2])} ${r1(o[3])}) scale(${r1(o[4] * 10) / 2500} ${-r1(o[4] * 10) / 2500})"/>`;
          break;
        case 'o':
          if (!o[5])
            t += `<circle class="ho${o[4] ? ' on' : ''}" cx="${r1(o[1])}" cy="${r1(o[2])}" r="${r1(o[3])}"/>`;
          break;
        case 'l':
          t += `<path d="M${r1(o[1])} ${r1(o[2])}L${r1(o[3])} ${r1(o[4])}" stroke="currentColor" stroke-width="${r1(o[5])}"/>`;
          break;
        case 'p':
          t += `<path d="M${o[1].map(r1).join(' ')}Z"/>`;
          break;
        case 'c': {
          const [, a, y, b, h, w] = o,
            m = (b - a) * 0.25;
          t += `<path d="M${r1(a)} ${r1(y)}C${r1(a + m)} ${r1(y + h)} ${r1(b - m)} ${r1(y + h)} ${r1(b)} ${r1(y)}C${r1(b - m)} ${r1(y + h + w * Math.sign(h))} ${r1(a + m)} ${r1(y + h + w * Math.sign(h))} ${r1(a)} ${r1(y)}Z"/>`;
          break;
        }
        case 't':
          t += `<text x="${r1(o[2])}" y="${r1(o[3])}" font-size="${r1(o[4])}" text-anchor="middle"${o[5] ? ' font-style="italic"' : ''}${o[6] ? ` fill="${o[6]}"` : ''}>${o[1]}</text>`;
          break;
        case 'f':
          t += `<text class="fg" data-k="${o[5]}" x="${r1(o[2])}" y="${r1(o[3])}" font-size="${r1(o[4])}" text-anchor="middle">${o[1]}</text>`;
          break;
      }
    }
    return t;
  }
  function svg(L, extra = '', over = '') {
    const t = body(L);
    return `<svg class="mus" viewBox="0 0 ${r1(L.w)} ${r1(L.h)}" width="${r1(L.w)}" height="${r1(L.h)}" fill="currentColor" aria-hidden="true">${extra}${t}${over}</svg>`;
  }
  /* two or more empty bars in a row become one long rest with a number, as in printed parts */
  const gather = song => {
    const B = song.bars,
      out = [],
      E = b =>
        b.notes.length === 1 &&
        b.notes[0].r &&
        !b.notes[0].dyn &&
        !b.notes[0].tmp &&
        !b.notes[0].ferm &&
        !b.notes[0].hp &&
        !b.notes[0].hpe &&
        (b.notes[0].full || M.noteLen(b, b.notes[0]) >= M.barLen(b) - 0.01),
      S = ['rs', 're', 'volta', 'segno', 'coda', 'tocoda', 'fine', 'jump'];
    for (let i = 0; i < B.length; i++) {
      const b = Object.assign({ no: i + 1 }, B[i]);
      let j = i;
      if (E(b) && !b.re && !b.volta && !b.tocoda && !b.fine && !b.jump)
        while (j + 1 < B.length) {
          const c = chg(song, j + 1),
            q = B[j + 1];
          if (c.t || c.k || q.clef !== b.clef || !E(q) || S.some(k => q[k])) break;
          j++;
        }
      if (j > i) {
        b.notes = [{ r: 1, full: 1, b: 1, dots: 0, mr: j - i + 1 }];
        i = j;
      }
      out.push(b);
    }
    return Object.assign({}, song, { bars: out });
  };
  /* line breaks chosen together, so that no line is crowded and no line is loose */
  const breaks = (song, W, max = 8) => {
    const N = song.bars.length,
      w = signed(song).map(barW),
      best = [0],
      from = [0];
    for (let j = 1; j <= N; j++) {
      best[j] = 1e9;
      let t = 0;
      for (let i = j - 1; i >= 0 && j - i <= max; i--) {
        const h = chg(song, i),
          h1 = i + 1 < j ? chg(song, i + 1) : null;
        t += w[i];
        if (h1) t += headW(song.bars[i + 1], false, h1.t, h1.k);
        const r = (t - w[i] + barW(song.bars[i]) + headW(song.bars[i], true, h.t, h.k)) / W;
        if (r > 1.03 && j - i > 1) break;
        const c =
          best[i] +
          0.01 +
          (j === N ? (r < 0.5 ? (0.5 - r) * 0.6 : 0) : (1 - Math.min(1, r)) ** 2 * 3) +
          (r > 1 ? (r - 1) * 4 : 0);
        if (c < best[j]) {
          best[j] = c;
          from[j] = i;
        }
      }
    }
    const L = [];
    for (let j = N; j > 0; j = from[j]) L.unshift(Array.from({ length: j - from[j] }, (_, q) => from[j] + q));
    return L;
  };
  /* one glyph, and the heads of one note, for lighting the note being played */
  const glyph = (k, x, y, s) =>
    `<path d="${GLYPHS[k][0]}" transform="translate(${r1(x)} ${r1(y)}) scale(${r1(s * 10) / 2500} ${-r1(s * 10) / 2500})"/>`;
  const heads = (L, i, j, s) => {
    const g = L.at[i + ':' + j];
    if (!g || g.r) return '';
    const k = g.n.b === 1 ? 'headWhole' : g.n.b === 2 ? 'headHalf' : 'headBlack';
    return g.n.h
      ? g.n.h.map(h => glyph(h[1] ? 'headX' : k, g.x, L.bot - (h[0] * s) / 2, s)).join('')
      : glyph(k, g.x, g.y, s);
  };
  /* the clef and key in force at bar i, alone, to stay in sight while the music slides past */
  const front = (song, i, s) => {
    const b = song.bars[i],
      L = line(song, [i], 400, s, { nofing: true }),
      n = 1 + (b.key ? Math.abs(b.key) : 0);
    const w = (3.6 + Math.abs(b.key) * 0.95 + (b.key ? 0.4 : 0)) * s;
    return {
      w,
      top: L.top,
      svg: L.ops
        .slice(5, 5 + n)
        .filter(o => o[0] === 'g')
        .map(o => glyph(o[1], o[2], o[3] - L.top, o[4]))
        .join(''),
    };
  };
  root.Engrave = { isSame, gather, breaks, pack, line, svg, body, grid, glyph, heads, front };
})(window);
