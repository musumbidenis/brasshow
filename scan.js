/* Reads a photograph or scan of printed music. The page is evened out and straightened, every staff is traced and laid
   flat, and a small detector finds the signs on it. What it finds goes to the same reader that reads PDFs.
   Runs in a worker where there is one, so that the screen stays alive. */
(function (root) {
  'use strict';
  if (typeof importScripts === 'function' && !root.SCAN_MODEL)
    importScripts('symbols.js', 'scan-model.js', 'reader.js');
  const PX = 8,
    HALF = 10,
    H = 2 * HALF * PX; // the detector looks at 8 dots to a staff space, 10 spaces either side of the middle line
  const M = root.SCAN_MODEL,
    CL = M.classes,
    NC = CL.length,
    C = M.width;
  /* ---------- the detector ---------- */
  let W = null;
  /* the same sums in plain JavaScript, for browsers without the faster way */
  function slow() {
    let mem = { buffer: new ArrayBuffer(1 << 25) },
      top = 16;
    const f = (p, n) => new Float32Array(mem.buffer, p, n);
    const mul = (x, o, M, b, n, I, O, relu) => {
      for (let p = 0; p < n; p++)
        for (let c = 0; c < O; c++) {
          let a = b[c];
          for (let k = 0, q = c, y = p * I; k < I; k++, q += O, y++) a += x[y] * M[q];
          o[p * O + c] = relu && a < 0 ? 0 : a;
        }
    };
    return {
      memory: mem,
      plain: 1,
      alloc: n => {
        const p = (top + 15) & ~15;
        top = p + n;
        if (top > mem.buffer.byteLength) {
          const b = new ArrayBuffer(top * 2);
          new Uint8Array(b).set(new Uint8Array(mem.buffer));
          mem.buffer = b;
        }
        return p;
      },
      mark: () => top,
      release: t => {
        top = t;
      },
      first(a, x, M, b, h, w, C) {
        const A = f(a, h * w * 16),
          o = f(x, h * w * C),
          m = f(M, 144 * C),
          B = f(b, C),
          t = new Float32Array(144),
          r = new Float32Array(C);
        for (let y = 0; y < h; y++)
          for (let q = 0; q < w; q++) {
            let k = 0;
            for (let c = 0; c < 16; c++)
              for (let j = -1; j < 2; j++)
                for (let i = -1; i < 2; i++)
                  t[k++] =
                    y + j < 0 || y + j >= h || q + i < 0 || q + i >= w
                      ? 0
                      : A[((y + j) * w + q + i) * 16 + c];
            mul(t, r, m, B, 1, 144, C, true);
            o.set(r, (y * w + q) * C);
          }
      },
      layer(x, t, D, M, b, h, w, C, d, u) {
        const n = h * w * C,
          X = f(x, n),
          T = f(t, n),
          V = f(u, n),
          K = f(D, 9 * C);
        T.fill(0);
        for (let y = 0; y < h; y++)
          for (let j = 0; j < 3; j++) {
            const yy = y + (j - 1) * d;
            if (yy < 0 || yy >= h) continue;
            for (let q = 0; q < w; q++)
              for (let i = 0; i < 3; i++) {
                const xx = q + (i - 1) * d;
                if (xx < 0 || xx >= w) continue;
                const o = (y * w + q) * C,
                  s = (yy * w + xx) * C,
                  k = (j * 3 + i) * C;
                for (let c = 0; c < C; c++) T[o + c] += X[s + c] * K[k + c];
              }
          }
        mul(T, V, f(M, C * C), f(b, C), h * w, C, C, true);
        for (let i = 0; i < n; i++) X[i] += V[i];
      },
      last(x, o, M, b, n, C, O) {
        mul(f(x, n * C), f(o, n * O), f(M, C * O), f(b, O), n, C, O, false);
      },
    };
  }
  const b64 = s => {
    if (typeof atob === 'function') {
      const t = atob(s),
        u = new Uint8Array(t.length);
      for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i);
      return u;
    }
    return new Uint8Array(Buffer.from(s, 'base64'));
  };
  async function engine() {
    if (W) return W;
    let X;
    try {
      if (root.SCAN_PLAIN) throw 0;
      X = (await WebAssembly.instantiate(b64(M.wasm), {})).instance.exports;
    } catch (e) {
      X = slow();
    }
    const raw = b64(M.data),
      sc = new Float32Array(b64(M.scale).buffer),
      bi = new Float32Array(b64(M.bias).buffer);
    let at = 0,
      sa = 0,
      ba = 0;
    const F = (p, n) => new Float32Array(X.memory.buffer, p, n);
    /* weights travel as whole numbers from -127 to 127, one scale for each output */
    const take = (I, O) => {
        const p = X.alloc(I * O * 4),
          f = F(p, I * O);
        for (let o = 0; o < O; o++) {
          const s = sc[sa++];
          for (let i = 0; i < I; i++) f[i * O + o] = ((raw[at++] << 24) >> 24) * s;
        }
        return p;
      },
      bias = O => {
        const p = X.alloc(O * 4);
        F(p, O).set(bi.subarray(ba, (ba += O)));
        return p;
      };
    const pad = NCO => Math.ceil(NCO / 4) * 4;
    const inM = take(144, C),
      inB = bias(C),
      L = M.dil.map(d => ({ d, D: take(9, C), M: take(C, C), B: bias(C) })),
      O = 2 * (NC + 2),
      OP = pad(O);
    const p = X.alloc(C * OP * 4),
      f = F(p, C * OP);
    f.fill(0);
    for (let o = 0; o < O; o++) {
      const s = sc[sa++];
      for (let i = 0; i < C; i++) f[i * OP + o] = ((raw[at++] << 24) >> 24) * s;
    }
    const pb = X.alloc(OP * 4);
    F(pb, OP).fill(0);
    F(pb, O).set(bi.subarray(ba, ba + O));
    return (W = { X, F, inM, inB, L, O, OP, outM: p, outB: pb, base: X.mark() });
  }
  /* strip: H rows of n dots, ink 0..1 -> the signs on it, [class, sureness, x, y] in staff spaces, y measured down from the middle line */
  async function detect(strip, n, thr = 0.3) {
    const E = await engine(),
      { X, F } = E,
      w = n >> 2,
      h = H >> 2,
      N = w * h;
    X.release(E.base);
    const a = X.alloc(N * 64),
      x = X.alloc(N * C * 4),
      t = X.alloc(N * C * 4),
      u = X.alloc(N * C * 4),
      o = X.alloc(N * E.OP * 4);
    const A = F(a, N * 16);
    for (let y = 0; y < h; y++)
      for (let q = 0; q < w; q++)
        for (let j = 0; j < 4; j++)
          for (let i = 0; i < 4; i++) A[(y * w + q) * 16 + j * 4 + i] = strip[(y * 4 + j) * n + q * 4 + i];
    X.first(a, x, E.inM, E.inB, h, w, C);
    for (const l of E.L) X.layer(x, t, l.D, l.M, l.B, h, w, C, l.d, u);
    X.last(x, o, E.outM, E.outB, N, C, E.OP);
    const R = F(o, N * E.OP),
      K = NC + 2,
      lt = Math.log(thr / (1 - thr)),
      out = [],
      at = (r, q, c) =>
        r < 0 || q < 0 || r >= 2 * h || q >= w ? -1e9 : R[((r >> 1) * w + q) * E.OP + (r & 1) * K + c];
    for (let r = 0; r < 2 * h; r++)
      for (let q = 0; q < w; q++)
        for (let c = 0; c < NC; c++) {
          const v = at(r, q, c);
          if (v < lt) continue;
          let top = true;
          for (let j = -1; j < 2 && top; j++)
            for (let i = -1; i < 2; i++)
              if (
                (i || j) &&
                (at(r + j, q + i, c) > v || (at(r + j, q + i, c) === v && (j < 0 || (!j && i < 0))))
              ) {
                top = false;
                break;
              }
          if (top)
            out.push([
              CL[c],
              1 / (1 + Math.exp(-v)),
              (q + at(r, q, NC) + 0.5) / 2,
              (r + 2 * at(r, q, NC + 1) + 0.5) / 4 - HALF,
            ]);
        }
    return out;
  }

  /* ---------- the page ---------- */
  /* paper to 0, ink to 1, whatever the light. The same steps were used when the detector was taught */
  function even(g, w, h, S) {
    const b = Math.max(2, Math.round(S * 0.5)),
      W = Math.floor(w / b),
      Hh = Math.floor(h / b);
    let m = new Float32Array(W * Hh);
    for (let y = 0; y < Hh * b; y++) {
      const r = ((y / b) | 0) * W;
      for (let x = 0; x < W * b; x++) {
        const k = r + ((x / b) | 0),
          v = g[y * w + x];
        if (v > m[k]) m[k] = v;
      }
    }
    const pass = (src, rad, f) => {
      const t = new Float32Array(W * Hh),
        o = new Float32Array(W * Hh);
      for (let y = 0; y < Hh; y++)
        for (let x = 0; x < W; x++) {
          let a = f ? -1 : 0,
            n = 0;
          for (let i = -rad; i <= rad; i++) {
            const q = Math.min(W - 1, Math.max(0, x + i)),
              v = src[y * W + q];
            if (f) {
              if (v > a) a = v;
            } else {
              a += v;
              n++;
            }
          }
          t[y * W + x] = f ? a : a / n;
        }
      for (let y = 0; y < Hh; y++)
        for (let x = 0; x < W; x++) {
          let a = f ? -1 : 0,
            n = 0;
          for (let i = -rad; i <= rad; i++) {
            const q = Math.min(Hh - 1, Math.max(0, y + i)),
              v = t[q * W + x];
            if (f) {
              if (v > a) a = v;
            } else {
              a += v;
              n++;
            }
          }
          o[y * W + x] = f ? a : a / n;
        }
      return o;
    };
    m = pass(pass(m, 1, true), 2, false);
    const order = Float32Array.from(m).sort(),
      light = order[(order.length * 0.85) | 0],
      floor = Math.max(12.75, light * 0.36);
    const o = new Float32Array(w * h),
      hist = new Uint32Array(1001),
      dim = light * 0.3,
      XI = new Int32Array(w),
      XT = new Float64Array(w);
    for (let x = 0; x < w; x++) {
      const fx = Math.max(0, Math.min(W - 1.001, (x + 0.5) / b - 0.5));
      XI[x] = fx | 0;
      XT[x] = fx - XI[x];
    }
    for (let y = 0; y < h; y++) {
      const fy = Math.max(0, Math.min(Hh - 1.001, (y + 0.5) / b - 0.5)),
        y0 = fy | 0,
        ty = fy - y0;
      const r0 = y0 * W,
        r1 = y0 + 1 < Hh ? r0 + W : r0,
        uy = 1 - ty,
        at = y * w,
        right = W > 1 ? 1 : 0;
      for (let x = 0; x < w; x++) {
        const i = XI[x],
          tx = XT[x],
          ux = 1 - tx,
          bg =
            (m[r0 + i] * ux + m[r0 + i + right] * tx) * uy + (m[r1 + i] * ux + m[r1 + i + right] * tx) * ty;
        let v = 1 - g[at + x] / (bg > floor ? bg : floor);
        if (v < 0 || bg < dim) v = 0;
        o[at + x] = v;
        hist[(v * 1000) | 0]++;
      }
    }
    let n = w * h * 0.01,
      k = 1000;
    while (k > 0 && (n -= hist[k]) > 0) k--;
    const s = 1 / Math.max((k / 1000) * 0.92, 0.08);
    for (let i = 0; i < o.length; i++) {
      const v = o[i] * s;
      o[i] = v < 1 ? v : 1;
    }
    return o;
  }
  /* the commonest height of "a line and the gap after it" is the staff space */
  function spacing(e, w, h, down) {
    const n = new Float64Array(200),
      lines = new Float64Array(60);
    if (down) {
      const C = (w + 1) >> 1,
        run = new Int32Array(C),
        prev = new Int32Array(C),
        ink = new Uint8Array(C);
      for (let y = 0; y < h; y++)
        for (let c = 0, k = y * w; c < C; c++, k += 2) {
          const v = e[k] > 0.42 ? 1 : 0;
          if (v === ink[c]) run[c]++;
          else {
            if (ink[c]) prev[c] = run[c];
            else {
              const p = prev[c],
                q = run[c];
              if (p && p < q && p + q < 200) {
                n[p + q]++;
                if (p < 60) lines[p]++;
              }
            }
            ink[c] = v;
            run[c] = 1;
          }
        }
    } else
      for (let x = 0; x < h; x += 2) {
        let run = 0,
          ink = false,
          prev = 0;
        for (let y = x * w, z = y + w; y < z; y++) {
          const v = e[y] > 0.42;
          if (v === ink) run++;
          else {
            if (ink) prev = run;
            else if (prev && prev < run && prev + run < 200) {
              n[prev + run]++;
              if (prev < 60) lines[prev]++;
            }
            ink = v;
            run = 1;
          }
        }
      }
    let best = 0,
      b = 0,
      tot = 0;
    for (let i = 5; i < 199; i++) {
      const v = n[i - 1] * 0.7 + n[i] + n[i + 1] * 0.7;
      tot += n[i];
      if (v > b) {
        b = v;
        best = i;
      }
    }
    let a = 0,
      c = 0;
    for (let i = best - 2; i <= best + 2; i++) {
      a += n[i] * i;
      c += n[i];
    }
    const S = c ? a / c : 0,
      sure = tot ? b / tot : 0;
    if (sure < 0.4 && down) {
      const q = beat(e, w, h, Math.max(6, S * 0.5));
      if (q && Math.abs(q - S) > S * 0.06) return { S: q, sure, votes: b };
    }
    return { S, sure, votes: b };
  }
  /* in a grainy picture the dots drown the lines: ask instead at what distance the rows of the page repeat, three times over */
  function beat(e, w, h, lo) {
    const PR = [],
      B = 22;
    for (let k = 0; k < 14; k++) {
      const x0 = Math.floor(w * (0.16 + 0.05 * k));
      let b = null,
        bs = -1;
      for (const t of [-0.08, -0.04, 0, 0.04, 0.08]) {
        const p = new Float32Array(h);
        for (let q = 0; q < B; q++) {
          const d = (q - B / 2) * t;
          for (let y = 2; y < h - 2; y++) p[y] += e[Math.round(y + d) * w + x0 + q];
        }
        let v = 0;
        for (let y = 1; y < h; y++) {
          p[y - 1] /= B;
        }
        for (let y = 1; y < h - 1; y++) {
          const a = p[y] - p[y - 1];
          v += a * a;
        }
        if (v > bs) {
          bs = v;
          b = p;
        }
      }
      PR.push(b);
    }
    let best = 0,
      bv = 0;
    for (let S = lo; S < 44; S *= 1.025) {
      let tot = 0;
      for (const p of PR) {
        const top = [];
        for (let y = Math.ceil(S * 3.2); y < h - S * 3.2; y++) {
          if (p[y] < 0.14) continue;
          const a = k => {
            const f = y + k * S,
              i = f | 0,
              t = f - i;
            return p[i] * (1 - t) + p[i + 1] * t;
          };
          const L = [a(-2), a(-1), a(0), a(1), a(2)],
            g = (a(-1.5) + a(-0.5) + a(0.5) + a(1.5)) / 4,
            m = Math.min(...L),
            v = m * 0.6 + (L[0] + L[1] + L[2] + L[3] + L[4]) * 0.08 - g * 0.85 - (a(-3) + a(3)) * 0.12;
          if (v > 0.05) {
            const z = top[top.length - 1];
            if (z && y - z.y < S * 4) {
              if (v > z.v) {
                z.v = v;
                z.y = y;
              }
            } else top.push({ y, v });
          }
        }
        top.sort((a, b) => b.v - a.v);
        for (let i = 0; i < Math.min(6, top.length); i++) tot += top[i].v;
      }
      if (tot > bv) {
        bv = tot;
        best = S;
      }
    }
    return best;
  }
  function turn(g, w, h, q) {
    if (!q) return { g, w, h };
    const o = new Uint8Array(w * h),
      W = q % 2 ? h : w,
      Hh = q % 2 ? w : h;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const X = q === 1 ? h - 1 - y : q === 2 ? w - 1 - x : y,
          Y = q === 1 ? x : q === 2 ? h - 1 - y : w - 1 - x;
        o[Y * W + X] = g[y * w + x];
      }
    return { g: o, w: W, h: Hh };
  }
  /* how far the lines lean: the lean that makes the rows of dots sharpest */
  function lean(e, w, h, S) {
    const st = Math.max(1, Math.round(S / 5)),
      xs = [],
      rows = Math.floor(h / st);
    for (let x = Math.floor(w * 0.12); x < w * 0.88; x += st * 4) xs.push(x);
    const N = xs.length,
      col = new Float32Array(N * h);
    for (let y = 0; y < h; y++) for (let i = 0, k = y * w; i < N; i++) col[i * h + y] = e[k + xs[i]];
    const prof = t => {
      const p = new Float32Array(rows),
        c = new Int32Array(rows);
      for (let i = 0; i < N; i++) {
        const d = Math.round((xs[i] - w / 2) * t),
          a = d < 0 ? Math.ceil(-d / st) : 0,
          z = Math.min(rows, Math.ceil((h - d) / st));
        for (let r = a, k = i * h + a * st + d; r < z; r++, k += st) {
          p[r] += col[k];
          c[r]++;
        }
      }
      let s = 0;
      for (let r = 1; r < rows; r++)
        if (c[r] && c[r - 1]) {
          const a = p[r] / c[r] - p[r - 1] / c[r - 1];
          s += a * a;
        }
      return s;
    };
    let b = 0,
      bs = -1;
    for (let i = -26; i <= 26; i++) {
      const s = prof(i * 0.01);
      if (s > bs) {
        bs = s;
        b = i * 0.01;
      }
    }
    for (const k of [0.005, 0.0025, 0.00125])
      for (const d of [-k, k]) {
        const s = prof(b + d);
        if (s > bs) {
          bs = s;
          b += d;
        }
      }
    return b;
  }
  function rotate(g, w, h, t) {
    if (Math.abs(t) < 0.002) return { g, w, h };
    const c = Math.cos(Math.atan(t)),
      s = Math.sin(Math.atan(t)),
      W = Math.ceil(w * c + h * Math.abs(s)),
      Hh = Math.ceil(h * c + w * Math.abs(s)),
      o = new Uint8Array(W * Hh),
      q = (a, b) => g[Math.max(0, Math.min(h - 1, b)) * w + Math.max(0, Math.min(w - 1, a))];
    for (let y = 0; y < Hh; y++)
      for (let x = 0; x < W; x++) {
        const X = (x - W / 2) * c - (y - Hh / 2) * s + w / 2,
          Y = (x - W / 2) * s + (y - Hh / 2) * c + h / 2,
          x0 = Math.floor(X),
          y0 = Math.floor(Y);
        const fx = X - x0,
          fy = Y - y0;
        if (x0 >= 0 && y0 >= 0 && x0 < w - 1 && y0 < h - 1) {
          const k = y0 * w + x0;
          o[y * W + x] =
            (g[k] * (1 - fx) + g[k + 1] * fx) * (1 - fy) +
            (g[k + w] * (1 - fx) + g[k + w + 1] * fx) * fy +
            0.5;
          continue;
        }
        o[y * W + x] =
          X < 0 || Y < 0 || X > w - 1 || Y > h - 1
            ? 230
            : (q(x0, y0) * (1 - fx) + q(x0 + 1, y0) * fx) * (1 - fy) +
              (q(x0, y0 + 1) * (1 - fx) + q(x0 + 1, y0 + 1) * fx) * fy +
              0.5;
      }
    return { g: o, w: W, h: Hh };
  }
  /* how much the rows of a strip look like five lines S apart around y. When the lines alone cannot beat `min`, it stops there */
  function lay(p, h, y, S, min) {
    const at = q => {
      const f = Math.floor(q);
      if (f < 1 || f >= h - 2) return 0;
      const t = q - f,
        a = p[f],
        b = p[f + 1],
        m = 0.85 * (a > b ? a : b),
        v = a * (1 - t) + b * t;
      return v > m ? v : m;
    };
    let a = at(y - 2 * S),
      b = at(y - S),
      c = at(y + 0 * S),
      d = at(y + S),
      e = at(y + 2 * S),
      t;
    const s = 0 + a + b + c + d + e;
    if (a > b) {
      t = a;
      a = b;
      b = t;
    }
    if (d > e) {
      t = d;
      d = e;
      e = t;
    }
    if (c > e) {
      t = c;
      c = e;
      e = t;
    }
    if (c > d) {
      t = c;
      c = d;
      d = t;
    }
    if (a > d) {
      t = a;
      a = d;
      d = t;
    }
    if (a > c) {
      t = a;
      a = c;
      c = t;
    }
    if (b > e) {
      t = b;
      b = e;
      e = t;
    }
    if (b > d) {
      t = b;
      b = d;
      d = t;
    }
    if (b > c) {
      t = b;
      b = c;
      c = t;
    }
    const most = ((a + b + c) / 3) * 0.6 + (s / 5) * 0.4;
    if (most < min) return -9;
    const g =
        0 + gap(p, h, y - 1.5 * S) + gap(p, h, y - 0.5 * S) + gap(p, h, y + 0.5 * S) + gap(p, h, y + 1.5 * S),
      out = (at(y - 3 * S) + at(y + 3 * S)) / 2;
    return most - (g / 4) * 0.75 - out * 0.25;
  }
  const gap = (p, h, q) => {
    const r = Math.round(q);
    return p[r < 0 ? 0 : r > h - 1 ? h - 1 : r];
  };
  /* staves: five even lines, followed across the page piece by piece so that a curled page can be laid flat */
  function trace(e, w, h, S0) {
    const B = Math.max(6, Math.round(S0 * 3)),
      nb = Math.floor(w / B),
      cand = [];
    const scales = [];
    for (let k = -6; k <= 6; k++) scales.push(1 + k * 0.03);
    const prof = (x0, x1, tilt) => {
      const p = new Float32Array(h),
        cx = (x0 + x1) / 2,
        n = x1 - x0;
      const D = new Int32Array(n);
      let m = 0;
      for (let i = 0; i < n; i++) {
        D[i] = Math.round((x0 + i - cx) * tilt) * w;
        m = Math.max(m, Math.abs(D[i] / w));
      }
      for (let y = 0; y < h; y++) {
        const k = y * w + x0;
        let s = 0;
        if (!tilt) for (let i = 0; i < n; i++) s = Math.fround(s + e[k + i]);
        else if (y >= m && y < h - m) for (let i = 0; i < n; i++) s = Math.fround(s + e[k + i + D[i]]);
        else
          for (let i = 0; i < n; i++) {
            const Y = y + D[i] / w;
            if (Y >= 0 && Y < h) s = Math.fround(s + e[Y * w + x0 + i]);
          }
        p[y] = s;
      }
      for (let y = 0; y < h; y++) p[y] /= n;
      return p;
    };
    for (let b = 0; b < nb; b++) {
      const R = new Float32Array(h).fill(-1),
        Q = new Float32Array(h).fill(1);
      for (const tl of [0, -0.055, 0.055, -0.11, 0.11]) {
        const p = prof(b * B, (b + 1) * B, tl);
        for (let y = Math.ceil(S0 * 2.2); y < h - S0 * 2.2; y++) {
          if (p[y] < 0.12 && p[y + 1] < 0.12 && p[y - 1] < 0.12) continue;
          const off = Math.abs(tl) * 0.2;
          for (const k of scales) {
            const v = lay(p, h, y, S0 * k, Math.max(R[y], 0.09) + off - 1e-6) - off;
            if (v > R[y]) {
              R[y] = v;
              Q[y] = k;
            }
          }
        }
      }
      /* the clearest first; each keeps weaker ones near it away, but one that was itself turned away does not */
      const L = [];
      for (let y = 1; y < h - 1; y++)
        if (R[y] > 0.095 && R[y] >= R[y - 1] && R[y] > R[y + 1]) L.push({ y, r: R[y], S: S0 * Q[y], b });
      const K = [];
      for (const c of L.sort((p, q) => q.r - p.r || p.y - q.y))
        if (!K.some(k => Math.abs(k.y - c.y) < S0 * 2.2)) K.push(c);
      cand.push(K);
    }
    const tr = [];
    for (let b = 0; b < nb; b++)
      for (const c of cand[b].slice().sort((a, b) => b.r - a.r)) {
        let best = null,
          bd = 1e9;
        for (const t of tr) {
          const z = t.p[t.p.length - 1];
          if (z.b === b || b - z.b > 7) continue;
          const k = t.p.length > 5 ? t.p.length - 6 : 0,
            sl = t.p.length > 1 ? (z.y - t.p[k].y) / (z.b - t.p[k].b) : 0,
            y = z.y + Math.max(-0.7 * S0, Math.min(0.7 * S0, sl)) * (b - z.b),
            d = Math.abs(c.y - y);
          if (d < S0 * (0.55 + 0.12 * (b - z.b)) && d < bd && Math.abs(c.S - z.S) < S0 * 0.16) {
            bd = d;
            best = t;
          }
        }
        if (best) best.p.push(c);
        else tr.push({ p: [c] });
      }
    /* how clear a line must be depends on the picture: compare with the clearest long lines on the page */
    const mean = t => t.p.reduce((a, c) => a + c.r, 0) / t.p.length,
      lng = tr
        .filter(t => t.p.length > nb * 0.4)
        .map(mean)
        .sort((a, b) => b - a),
      top = lng.length ? lng[Math.min(lng.length - 1, lng.length >> 2)] : 0.4,
      need = Math.max(0.1, Math.min(0.2, top * 0.62));
    let T = tr.filter(
      t => t.p.length >= 4 && mean(t) > need && t.p[t.p.length - 1].b - t.p[0].b + 1 <= t.p.length * 2.2,
    );
    /* two traces of the same staff, or a trace that slipped by a line: keep the stronger */
    T.sort((a, b) => b.p.reduce((q, c) => q + c.r, 0) - a.p.reduce((q, c) => q + c.r, 0));
    const keep = [];
    for (const t of T) {
      const clash = keep.some(k => {
        let n = 0;
        for (const c of t.p) {
          const q = k.p.reduce((a, z) => (Math.abs(z.b - c.b) < Math.abs(a.b - c.b) ? z : a));
          if (Math.abs(q.b - c.b) < 14 && Math.abs(q.y - c.y) < S0 * 5.3) n++;
        }
        return n > t.p.length * 0.3;
      });
      if (!clash) keep.push(t);
    }
    /* pieces of one staff that were followed one line apart do not join by themselves. Go on from both ends while five lines
       are there, on the same line or one off; a line off is put right below */
    for (const t of keep)
      for (const dir of [-1, 1]) {
        const P = t.p,
          e0 = dir < 0 ? P[0] : P[P.length - 1];
        let y = e0.y,
          got = 0;
        const add = [];
        for (let b = e0.b + dir, miss = 0; b >= 0 && b < nb && miss < 5; b += dir) {
          let best = null,
            bd = 1e9;
          for (const c of cand[b])
            for (const o of [0, -1, 1]) {
              const d = Math.abs(c.y + o * c.S - y) / S0 + Math.abs(o) * 0.12;
              if (d < 0.32 && d < bd && c.r > need && Math.abs(c.S - e0.S) < S0 * 0.12) {
                bd = d;
                best = { y: c.y + o * c.S, r: c.r, S: c.S, b };
              }
            }
          if (best) {
            miss = 0;
            y = best.y;
            got++;
            add.push(best);
          } else miss++;
        }
        if (got < 3) continue;
        if (dir < 0) P.unshift(...add.reverse());
        else P.push(...add);
      }
    const out = [];
    for (const t of keep) {
      /* finer: every space and a half, close to the rough line */
      const st = S0 * 1.5,
        X = [],
        Y = [],
        Z = [],
        V = [];
      const P = t.p,
        yo = (x, k) => {
          const f = x / B - 0.5;
          let i = 0;
          while (i < P.length - 1 && P[i + 1].b < f) i++;
          const a = P[i],
            z = P[Math.min(P.length - 1, i + 1)];
          if (a === z || f <= a.b) return a[k];
          return a[k] + (z[k] - a[k]) * Math.min(1, (f - a.b) / (z.b - a.b));
        };
      const xa = Math.max(0, P[0].b * B - S0 * 6),
        xz = Math.min(w - 1, (P[P.length - 1].b + 1) * B + S0 * 6);
      const strip = x => {
        const y0 = yo(x, 'y'),
          s0 = yo(x, 'S'),
          tl = (yo(x + S0 * 4, 'y') - yo(x - S0 * 4, 'y')) / (S0 * 8),
          a = Math.max(0, Math.round(x - S0 * 1.6)),
          z = Math.min(w, Math.round(x + S0 * 1.6));
        const lo = Math.max(0, Math.floor(y0 - S0 * 5)),
          hi = Math.min(h, Math.ceil(y0 + S0 * 5)),
          p = new Float32Array(h);
        for (let q = a; q < z; q++) {
          const d = (q - x) * tl;
          for (let y = lo; y < hi; y++) {
            const F = y + d,
              f = Math.floor(F),
              u = F - f;
            if (f >= 0 && f < h - 1) p[y] += e[f * w + q] * (1 - u) + e[(f + 1) * w + q] * u;
          }
        }
        for (let y = lo; y < hi; y++) p[y] /= z - a;
        return { x, y0, s0, p };
      };
      const Q = [];
      for (let x = xa + st / 2; x < xz; x += st) Q.push(strip(x));
      /* the rough line may have started one line too high or too low and slid into place later.
         Follow the staff once more, allowing up to a line and a bit either way, and correct such stretches */
      {
        const K = 25,
          dy = k => (k - 12) / 10,
          C = [],
          from = [];
        Q.forEach((q, i) => {
          const c = new Float32Array(K),
            f = new Int8Array(K);
          for (let k = 0; k < K; k++) {
            /* a real line is there all the way; ledger lines and notes only here and there. So the weakest of the five decides */
            let v = 1;
            for (let l = -2; l <= 2; l++) {
              const y = q.y0 + (dy(k) + l) * q.s0,
                r = Math.max(1, q.s0 * 0.14);
              let m = 0;
              for (let t = Math.max(0, Math.floor(y - r)); t <= Math.min(h - 1, Math.ceil(y + r)); t++)
                m = Math.max(m, q.p[t]);
              v = Math.min(v, m);
            }
            v = Math.min(v, 0.36) - 0.015 * Math.abs(dy(k));
            let b = -1e9;
            if (!i) b = 0;
            else
              for (let m = Math.max(0, k - 4); m <= Math.min(K - 1, k + 4); m++) {
                const t = C[i - 1][m] - 0.06 * Math.abs(m - k);
                if (t > b) {
                  b = t;
                  f[k] = m;
                }
              }
            c[k] = b + v;
          }
          C.push(c);
          from.push(f);
        });
        let k = 12;
        for (let q = 0; q < K; q++) if (C[Q.length - 1][q] > C[Q.length - 1][k]) k = q;
        const D = [];
        for (let i = Q.length - 1; i >= 0; i--) {
          D[i] = dy(k);
          k = from[i][k];
        }
        for (let i = 0; i < D.length; i++) {
          if (Math.abs(D[i]) < 0.65) continue;
          let a = i,
            z = i;
          while (a && Math.abs(D[a - 1]) > 0.12) a--;
          while (z < D.length - 1 && Math.abs(D[z + 1]) > 0.12) z++;
          if (z - a >= 4) for (let q = a; q <= z; q++) Q[q].y0 += D[q] * Q[q].s0;
          i = z;
        }
      }
      for (const { x, y0, s0, p } of Q) {
        let b = -9,
          by = y0,
          bs = s0;
        for (let dy = -0.45; dy <= 0.4501; dy += 0.05)
          for (let k = -0.06; k <= 0.0601; k += 0.02) {
            const v =
              lay(p, h, y0 + dy * S0, s0 * (1 + k), b + Math.abs(dy) * 0.04 - 1e-6) - Math.abs(dy) * 0.04;
            if (v > b) {
              b = v;
              by = y0 + dy * S0;
              bs = s0 * (1 + k);
            }
          }
        X.push(x);
        Y.push(by);
        Z.push(bs);
        V.push(b);
      }
      let a = 0,
        z = X.length - 1;
      const ok = i => V[i] > Math.min(0.16, need * 0.8);
      while (a < z && !(ok(a) && (ok(a + 1) || ok(a + 2)))) a++;
      while (z > a && !(ok(z) && (ok(z - 1) || ok(z - 2)))) z--;
      if (z - a < 6) continue;
      const med = (L, i, r) => {
        const q = [];
        for (let k = Math.max(a, i - r); k <= Math.min(z, i + r); k++) if (ok(k)) q.push(L[k]);
        q.sort((a, b) => a - b);
        return q.length ? q[q.length >> 1] : L[i];
      };
      /* a straight piece fitted around every point keeps bumps out */
      const fit = (L, r) => {
        const M1 = [];
        for (let i = a; i <= z; i++) M1.push(med(L, i, 1));
        return M1.map((_, i) => {
          let n = 0,
            sx = 0,
            sy = 0,
            xx = 0,
            xy = 0;
          for (let k = Math.max(0, i - r); k <= Math.min(M1.length - 1, i + r); k++) {
            const u = ok(a + k) ? 1 : 0.05,
              d = k - i;
            n += u;
            sx += u * d;
            sy += u * M1[k];
            xx += u * d * d;
            xy += u * d * M1[k];
          }
          const D = n * xx - sx * sx;
          return D > 1e-6 ? (sy * xx - sx * xy) / D : sy / n;
        });
      };
      const ys = fit(Y, 3),
        zs = fit(Z, 8),
        xs = X.slice(a, z + 1),
        S = zs.slice().sort((a, b) => a - b)[zs.length >> 1];
      /* the ends, to a dot */
      const row = (x, i) => {
          let s = 0;
          for (let k = -2; k <= 2; k++) {
            const y = ys[i] + k * zs[i] + (x - xs[i]) * sl(i);
            let m = 0;
            for (let d = -1; d <= 1; d++) {
              const q = Math.round(y) + d;
              if (q >= 0 && q < h) m = Math.max(m, e[q * w + x]);
            }
            s += m > 0.3 ? 1 : 0;
          }
          return s;
        },
        sl = i =>
          (ys[Math.min(ys.length - 1, i + 2)] - ys[Math.max(0, i - 2)]) /
          (xs[Math.min(ys.length - 1, i + 2)] - xs[Math.max(0, i - 2)]);
      let x0 = Math.round(xs[0]),
        miss = 0;
      for (let x = x0; x >= 0 && miss < S * 0.5; x--)
        if (row(x, 0) >= 4) {
          x0 = x;
          miss = 0;
        } else miss++;
      let x1 = Math.round(xs[xs.length - 1]);
      miss = 0;
      for (let x = x1; x < w && miss < S * 0.5; x++)
        if (row(x, xs.length - 1) >= 4) {
          x1 = x;
          miss = 0;
        } else miss++;
      out.push({ xs, ys, zs, x0, x1, S, r: V.slice(a, z + 1).reduce((p, c) => p + c, 0) / (z - a + 1) });
    }
    const Sm = out.map(s => s.S).sort((a, b) => a - b)[out.length >> 1] || S0;
    const Rm = out.map(s => s.r).sort((a, b) => a - b)[out.length >> 1] || 0,
      Lm = out.map(s => s.x1 - s.x0).sort((a, b) => a - b)[out.length >> 1] || 0;
    return out
      .filter(
        s =>
          s.x1 - s.x0 > s.S * 8 &&
          Math.abs(s.S - Sm) < Sm * 0.3 &&
          !(s.r < Rm * 0.7 && s.x1 - s.x0 < Lm * 0.55),
      )
      .sort((a, b) => a.ys[a.ys.length >> 1] - b.ys[b.ys.length >> 1]);
  }
  const along = (s, x, k) => {
    const X = s.xs,
      Y = s[k],
      n = X.length;
    if (x <= X[0])
      return (
        Y[0] +
        (k === 'ys' ? ((Y[Math.min(3, n - 1)] - Y[0]) / (X[Math.min(3, n - 1)] - X[0])) * (x - X[0]) : 0)
      );
    if (x >= X[n - 1])
      return (
        Y[n - 1] +
        (k === 'ys'
          ? ((Y[n - 1] - Y[Math.max(0, n - 4)]) / (X[n - 1] - X[Math.max(0, n - 4)])) * (x - X[n - 1])
          : 0)
      );
    const f = (x - X[0]) / (X[1] - X[0]),
      i = Math.min(n - 2, f | 0);
    return Y[i] + (Y[i + 1] - Y[i]) * (f - i);
  };
  /* one staff laid flat */
  function flatten(e, w, h, s) {
    const PXX = [],
      a = s.x0 - 2 * s.S,
      z = s.x1 + 2 * s.S;
    let x = a;
    while (x < z) {
      PXX.push(x);
      x += along(s, x, 'zs') / PX;
    }
    while (PXX.length % 4) PXX.push((x += s.S / PX));
    const n = PXX.length,
      o = new Float32Array(H * n);
    for (let i = 0; i < n; i++) {
      const x = PXX[i],
        y = along(s, x, 'ys'),
        S = along(s, x, 'zs'),
        d = s.S * 2,
        t = (along(s, x + d, 'ys') - along(s, x - d, 'ys')) / (2 * d),
        c = 1 / Math.sqrt(1 + t * t);
      for (let r = 0; r < H; r++) {
        const v = ((r + 0.5) / PX - HALF) * S,
          X = x - v * t * c,
          Y = y + v * c,
          x0 = Math.floor(X),
          y0 = Math.floor(Y);
        if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) continue;
        const fx = X - x0,
          fy = Y - y0,
          k = y0 * w + x0;
        o[r * n + i] =
          (e[k] * (1 - fx) + e[k + 1] * fx) * (1 - fy) + (e[k + w] * (1 - fx) + e[k + w + 1] * fx) * fy;
      }
    }
    return { o, n, X: PXX };
  }
  /* are two staves joined by a line at the left? */
  function joined(e, w, h, a, b) {
    const S = a.S;
    if (Math.abs(a.x0 - b.x0) > S * 3) return false;
    const ya = along(a, a.x0, 'ys') + 2 * along(a, a.x0, 'zs') + S * 0.4,
      yb = along(b, b.x0, 'ys') - 2 * along(b, b.x0, 'zs') - S * 0.4;
    if (yb <= ya) return true;
    const lo = Math.min(a.x0, b.x0) - S * 1.2,
      hi = Math.max(a.x0, b.x0) + S * 1.2;
    for (let t = -0.08; t <= 0.0801; t += 0.02)
      for (let x0 = lo; x0 <= hi; x0 += 1) {
        let n = 0,
          k = 0,
          miss = 0;
        for (let y = ya; y < yb; y++) {
          const x = Math.round(x0 + t * (y - ya));
          let m = 0;
          for (let q = -1; q <= 1; q++)
            if (x + q >= 0 && x + q < w) m = Math.max(m, e[Math.round(y) * w + x + q]);
          k++;
          if (m > 0.27) n++;
          else if (++miss > k * 0.4 + 12) break;
        }
        if (n > (yb - ya) * 0.88) return true;
      }
    return false;
  }

  /* ---------- signs -> the drawing that the PDF reader expects ---------- */
  const U = 5,
    SIZE = {};
  (typeof SYMBOLS !== 'undefined' ? SYMBOLS : root.SYMBOLS || []).forEach(t => {
    if (!SIZE[t[0]]) SIZE[t[0]] = [t[1], t[2]];
  });
  SIZE.restRect = [1.13, 0.5];
  const KIND = c =>
    /^head/.test(c)
      ? 1
      : /^(ts|time)/.test(c)
        ? 2
        : /^(sharp|flat|natural|dsharp|dflat)$/.test(c)
          ? 3
          : /Clef/.test(c)
            ? 4
            : /^rest/.test(c)
              ? 5
              : /^flag/.test(c)
                ? 6
                : /^x[pmfszr]$/.test(c)
                  ? 7
                  : /^bar/.test(c)
                    ? 8
                    : /^x/.test(c)
                      ? 9
                      : /^tip/.test(c)
                        ? 10
                        : 0;
  function pageFrom(staves, no, size) {
    const Sm = staves.reduce((a, s) => a + s.S, 0) / (staves.length || 1),
      k = U / Sm,
      x00 = Math.min(...staves.map(s => s.x0)) - Sm * 4,
      pg = {
        w: size[0] * k,
        h: size[1] * k,
        shapes: [],
        hl: [],
        vl: [],
        glyphs: [],
        diag: [],
        images: 0,
        no,
        from: 'scan',
      },
      ST = [],
      V = [],
      HL = [],
      sym = [],
      beams = [],
      curves = [],
      txt = [];
    let unsure = 0,
      seen = 0,
      went = 0;
    staves.forEach((s, i) => {
      const mid = s.ys[s.ys.length >> 1] * k,
        x0 = (s.x0 - x00) * k;
      const w = (s.n / PX - 4) * U;
      ST.push({
        x0,
        x1: x0 + w,
        ys: [-2, -1, 0, 1, 2].map(q => mid + q * U),
        S: U,
        top: mid - 2 * U,
        bot: mid + 2 * U,
        img: s,
      });
    });
    staves.forEach((s, i) => {
      const st = ST[i],
        mid = (st.top + st.bot) / 2,
        up = i ? (st.top - ST[i - 1].bot) / U : 99,
        dn = i < ST.length - 1 ? (ST[i + 1].top - st.bot) / U : 99;
      const X = x => st.x0 + (x - 2) * U,
        Y = y => mid + y * U;
      /* a sign between two staves belongs to the nearer one */
      const mine = y => (y < -2 ? -2 - y <= up / 2 + 0.3 : y > 2 ? y - 2 <= dn / 2 + 0.3 : true);
      let D = s.found.map(d => ({ c: d[0], s: d[1], x: d[2], y: d[3] })).sort((a, b) => b.s - a.s),
        K = [];
      /* endings */
      const RF = s.roofs || (s.roofs = roofs(s, up)),
        ALL = [];
      for (const { l, k } of RF.flatMap(l => l.K.map(k => ({ l, k }))).sort((a, b) => a.k.c - b.k.c))
        if (!ALL.some(q => Math.abs(q.k.c - k.c) < 3 && Math.abs(q.l.r - l.r) < PX))
          ALL.push({ l, k, t: inside(s, l, k) });
      /* a number belongs to the nearest stroke on its left */
      ALL.forEach(q => {
        q.t = q.t.filter(
          d => !ALL.some(o => o !== q && o.k.c > q.k.c && o.k.c / PX < d.x0 && Math.abs(o.l.r - q.l.r) < PX),
        );
      });
      /* endings that stand side by side share the numbers 1, 2, 3 and so on between them, each number once. The most likely way to do that is taken */
      {
        const E = ALL.filter(q => q.t.length);
        if (!E.length) went = 0;
        const end = q => {
          const n = ALL.find(o => o.k.c > q.k.c + PX * 2 && !o.t.length && Math.abs(o.l.r - q.l.r) < PX);
          return Math.min(n ? n.k.c : 1e9, q.l.z);
        };
        let g = [];
        const solve = () => {
          if (!g.length) return;
          const D = g.map(q => q.t),
            n = D.reduce((a, t) => a + t.length, 0);
          /* the line above ended inside an ending: this one goes on counting */ const goes =
            went && g[0].k.c / PX < 22 ? went : 0;
          went = 0;
          let best = null,
            sum = -1e9;
          if (n < 9) {
            const lp = (q, v) => Math.log(Math.max(q.all[v], 0.004));
            for (let m = 1; m <= (goes ? 1 : 7); m++) {
              const dash = D.map(t => t.length === 2 && t[0].dash);
              const go = (a, free, acc, pt) => {
                if (pt < sum) return;
                if (a === D.length) {
                  const p2 = pt - (free.length ? 1.8 * free.length : 0);
                  if (p2 > sum) {
                    sum = p2;
                    best = acc;
                  }
                  return;
                }
                const t = D[a];
                if (dash[a]) {
                  for (let len = 2; len <= free.length; len++) {
                    const run = free.slice(0, len);
                    if (run[len - 1] - run[0] !== len - 1) break;
                    go(
                      a + 1,
                      free.slice(len),
                      acc.concat([[run[0], run[len - 1]]]),
                      pt + lp(t[0], run[0]) + lp(t[1], run[len - 1]),
                    );
                  }
                  return;
                }
                const pick = (b, from, L, p2, left) => {
                  if (b === t.length)
                    return a && L[0] < acc[a - 1][0] ? 0 : go(a + 1, left, acc.concat([L]), p2);
                  for (const v of left)
                    if (v > from)
                      pick(
                        b + 1,
                        v,
                        L.concat(v),
                        p2 + lp(t[b], v),
                        left.filter(w => w !== v),
                      );
                };
                pick(0, 0, [], pt, free);
              };
              for (let N = n; N <= (dash.some(Boolean) ? 9 - m + 1 : n + 2); N++) {
                const pool = [];
                for (let v = m; pool.length < N && v < 10; v++) if (!goes || !goes.includes(v)) pool.push(v);
                if (pool.length === N)
                  go(
                    0,
                    pool,
                    [],
                    (m > 1 ? -1.2 - (g[0].k.c / PX < 40 ? 0 : 1) : 0) -
                      (dash.some(Boolean) ? (N - n) * 0.9 : 0),
                  );
              }
            }
          }
          if (best) {
            g.forEach((q, a) => q.t.forEach((d, b) => (d.v = best[a][b])));
            if (end(g[g.length - 1]) > s.n - PX * 5)
              went = (goes || []).concat(
                ...best.map((L, a) =>
                  g[a].t[0].dash && L.length === 2
                    ? Array.from({ length: L[1] - L[0] + 1 }, (_, i) => L[0] + i)
                    : L,
                ),
              );
          } else
            g.forEach(q => {
              if (q.t.some(d => d.no > 0.5 || d.v > 9 || d.v < 1)) q.t = [];
            });
          g = [];
        };
        E.forEach(q => {
          if (g.length && q.k.c - end(g[g.length - 1]) > PX * 2.2) solve();
          g.push(q);
        });
        solve();
      }
      for (const l of RF) {
        const y = Y(l.r / PX - HALF),
          S0 = ALL.filter(q => q.l === l);
        if (!S0.some(q => q.t.length) && !l.K.length && !(l.a / PX < 14)) continue;
        HL.push({ x0: X(l.a / PX), x1: X(l.z / PX), y, w: 0.6 });
        for (const { k, t } of S0) {
          V.push({ x: X(k.c / PX), y0: y, y1: y + k.d * U, w: 0.6 });
          t.forEach((q, j) => {
            const g = t[j + 1];
            txt.push({
              u: String(q.v),
              x: X((q.x0 + q.x1) / 2),
              y: Y((q.y0 + q.y1) / 2),
              x0: X(q.x0),
              x1: X(q.x1),
              base: Y(q.y1),
              size: U * 2,
            });
            if (g)
              txt.push({
                u: q.dash ? '–' : ',',
                x: X((q.x1 + g.x0) / 2),
                y: Y(q.y1),
                x0: X(q.x1 + 0.05),
                x1: X(g.x0 - 0.05),
                base: Y(q.y1),
                size: U * 2,
              });
          });
          if (t.length)
            D = D.filter(
              d =>
                !(
                  d.x > k.c / PX &&
                  d.x < t[t.length - 1].x1 + 0.9 &&
                  d.y > l.r / PX - HALF - 0.3 &&
                  d.y < t[0].y1 + 0.4 &&
                  d.s < 0.97
                ),
            );
        }
      }
      /* fingerings and other printed numbers over and under the notes are not accents, trills or notes */
      {
        const N = numbers(s).filter(q => q.no < 0.45),
          HD = D.filter(d => /^head/.test(d.c) && d.s > 0.5),
          near = N.filter(q => q.no < 0.2 && HD.some(h => Math.abs((q.x0 + q.x1) / 2 - h.x) < 1.1)).length,
          many = near >= 5 && near > HD.length * 0.2;
        D = D.filter(d => {
          const out = /^x/.test(d.c),
            odd = /^head|^ts|^dot$/.test(d.c);
          if (
            (!out && !odd && d.c !== 'trip') ||
            d.s >=
              (d.c === 'headBlack' || d.c === 'xaccent'
                ? 0.6
                : d.c === 'xfermata' || d.c === 'xten'
                  ? 0.5
                  : /^x[pmfsrz]$/.test(d.c)
                    ? 0.7
                    : 0.85)
          )
            return true;
          const q = N.find(q => d.x > q.x0 - 0.2 && d.x < q.x1 + 0.2 && d.y > q.y0 - 0.2 && d.y < q.y1 + 0.2);
          if (!q)
            return !(
              many &&
              out &&
              d.s < 0.45 &&
              Math.abs(d.y) > 2.4 &&
              !numbers(s).some(
                q =>
                  q.no > 0.8 && d.x > q.x0 - 0.1 && d.x < q.x1 + 0.1 && d.y > q.y0 - 0.1 && d.y < q.y1 + 0.1,
              )
            );
          if (/^head/.test(d.c) && !(d.c === 'headBlack' && d.s < 0.45)) return true;
          if (d.c === 'trip')
            return (
              q.v === 3 &&
              !N.some(
                o =>
                  o !== q &&
                  Math.abs(o.y0 + o.y1 - (q.y0 + q.y1)) < 0.8 &&
                  Math.max(o.x0 - q.x1, q.x0 - o.x1) < 0.7,
              )
            );
          return false;
        });
      }
      for (const d of D) {
        const g = KIND(d.c);
        if (
          g &&
          g !== 9 &&
          K.some(
            q =>
              KIND(q.c) === g &&
              Math.abs(q.x - d.x) < (g === 1 ? 0.55 : g === 8 ? 0.3 : g === 10 ? 0.3 : 0.6) &&
              Math.abs(q.y - d.y) < (g === 1 ? 0.3 : g === 10 ? 0.5 : g === 2 ? 0.9 : 0.6),
          )
        )
          continue;
        /* a faint sign inside the outline of a surer one is only a piece of it */ if (
          g &&
          g !== 8 &&
          g !== 10 &&
          d.s < 0.6 &&
          K.some(q => {
            const z = SIZE[q.c],
              k = KIND(q.c);
            return (
              z &&
              k &&
              k !== 6 &&
              k !== 8 &&
              k !== 10 &&
              q.s > d.s + 0.12 &&
              Math.abs(q.x - d.x) < z[0] * 0.55 + 0.1 &&
              Math.abs(q.y - d.y) < z[1] * 0.5
            );
          })
        )
          continue;
        K.push(d);
      }
      const S1 = (d, o = {}) => {
        const [w, h] = SIZE[d.c] || [0.8, 0.8],
          x = X(d.x),
          y = Y(d.y);
        const q = Object.assign(
          {
            c: d.c,
            s: d.s,
            x,
            y,
            cy: y,
            b: { x0: x - (w * U) / 2, x1: x + (w * U) / 2, y0: y - (h * U) / 2, y1: y + (h * U) / 2 },
            st: i,
            p: (st.bot - y) / (U / 2),
          },
          o,
        );
        if (!o.quiet) {
          seen++;
          if (d.s < 0.5) unsure++;
        }
        return q;
      };
      const heads = K.filter(
        d => /^head(Black|Half|Whole|X)$/.test(d.c) && d.s > 0.38 && mine(d.y) && d.x > 3,
      ).map(d => Object.assign(S1(d), { d }));
      /* heads sit on a line or in a space: settle them there, unless they float in between */
      for (const q of heads) {
        const p = Math.round(q.p);
        q.off = Math.abs(q.p - p);
        if (q.off <= 0.5) {
          const y = st.bot - (p * U) / 2,
            t = y - q.y;
          q.y = q.cy = y;
          q.b.y0 += t;
          q.b.y1 += t;
          q.p = p;
        }
      }
      const tips = K.filter(d => /^tip/.test(d.c) && d.s > 0.3).map(d => ({
          up: d.c === 'tipU',
          x: X(d.x),
          y: Y(d.y),
          s: d.s,
          h: [],
        })),
        ink = (x, y) => {
          const c = Math.round(((x - st.x0) / U) * PX + 2 * PX),
            r = Math.round(((y - mid) / U + HALF) * PX);
          let m = 0;
          for (let q = -1; q <= 1; q++)
            if (c + q >= 0 && c + q < s.n && r >= 0 && r < H) m = Math.max(m, s.strip[r * s.n + c + q]);
          return m;
        },
        solid = (x, y0, y1) => {
          let n = 0,
            k = 0;
          for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += U / PX) {
            k++;
            if (ink(x, y) > 0.3) n++;
          }
          return k ? n / k : 1;
        };
      const edge = (q, x) => Math.min(Math.abs(q.b.x0 - x), Math.abs(q.b.x1 - x));
      for (const t of tips) {
        const L = heads
          .filter(
            q =>
              q.c !== 'headWhole' &&
              edge(q, t.x) < U * 0.42 &&
              (t.up ? q.cy > t.y + U * 0.9 : q.cy < t.y - U * 0.9),
          )
          .sort((a, b) => Math.abs(a.cy - t.y) - Math.abs(b.cy - t.y));
        let last = t.y;
        for (const q of L) {
          if (t.h.length && Math.abs(q.cy - last) > U * 6) break;
          if (
            solid(t.x, last + (q.cy > last ? 1 : -1) * U * 0.3, q.cy - (q.cy > last ? 1 : -1) * U * 0.5) <
            0.72
          )
            break;
          t.h.push(q);
          last = q.cy;
        }
      }
      /* a clear stem with no head on it: look for a head that was too faint to count by itself */
      for (const t of tips)
        if (!t.h.length && t.s > 0.5) {
          const c = (s.faint || [])
            .filter(d => /^head(Black|Half)$/.test(d[0]))
            .map(d => ({ c: d[0], s: d[1], x: d[2], y: d[3] }))
            .filter(d => {
              const y = Y(d.y),
                L = t.up ? y - t.y : t.y - y;
              return (
                Math.abs(Math.abs(X(d.x) - t.x) - U * 0.56) < U * 0.35 &&
                L > U * 2 &&
                L < U * 6 &&
                solid(t.x, t.y, y + (t.up ? -1 : 1) * U * 0.5) > 0.8 &&
                !heads.some(q => Math.abs(q.x - X(d.x)) < U * 0.9 && Math.abs(q.cy - y) < U * 0.8)
              );
            })
            .sort((a, b) => b.s - a.s)[0];
          if (c) {
            const q = Object.assign(S1(c), { d: c }),
              p = Math.round(q.p),
              y = st.bot - (p * U) / 2,
              m = y - q.y;
            q.y = q.cy = y;
            q.b.y0 += m;
            q.b.y1 += m;
            q.p = p;
            heads.push(q);
            t.h.push(q);
          }
        }
      /* a black or white head that no stem reached: look for the ink of one */
      for (const q of heads) {
        if (q.c === 'headWhole' || tips.some(t => t.h.includes(q))) continue;
        let b = null;
        for (const [e, up] of [
          [q.b.x1, true],
          [q.b.x0, false],
        ])
          for (let d = -0.2; d <= 0.2; d += 0.1) {
            const x = e + d * U;
            let y = q.cy + (up ? -1 : 1) * U * 0.55,
              gap = 0,
              end = y;
            while (gap < 2 && Math.abs(y - q.cy) < U * 9) {
              if (ink(x, y) > 0.33) {
                end = y;
                gap = 0;
              } else gap++;
              y += ((up ? -1 : 1) * U) / PX;
            }
            const L = Math.abs(end - q.cy);
            if (L > U * 2.1 && (!b || L > b.L + 0.1 * U)) b = { x, y: end, L, up };
          }
        if (b) tips.push({ up: b.up, x: b.x, y: b.y, s: 0.3, h: [q], found: 1 });
      }
      const stems = [];
      for (const t of tips) {
        if (!t.h.length) continue;
        const far = t.h[t.h.length - 1].cy,
          v = {
            x: t.x,
            y0: Math.min(t.y, far),
            y1: Math.max(t.y, far),
            w: 0.5,
            up: t.up,
            tip: t.y,
            heads: t.h,
          };
        for (const q of t.h) {
          const l = Math.abs(q.b.x0 - t.x) < Math.abs(q.b.x1 - t.x),
            d = l ? t.x - q.b.x0 : t.x - q.b.x1;
          if (!q.held) {
            q.b.x0 += d;
            q.b.x1 += d;
            q.x += d;
            q.held = 1;
          }
        }
        stems.push(v);
        V.push(v);
      }
      /* beams: one mark where each beam meets each stem */
      for (const d of K)
        if (d.c === 'beam' && d.s > 0.3) {
          const x = X(d.x),
            y = Y(d.y);
          const v = stems
            .filter(
              v =>
                Math.abs(v.x - x) < U * 0.5 &&
                y > v.y0 - U * 0.6 &&
                y < v.y1 + U * 0.6 &&
                !v.heads.some(q => Math.abs(q.cy - y) < U * 0.8),
            )
            .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
          if (!v || (v.bm || []).some(b => Math.abs(b.y - y) < U * 0.45)) continue;
          (v.bm = v.bm || []).push({ y, s: d.s });
        }
      /* which stems hang on the same beam: there is ink all the way between them */
      {
        const bs = stems.filter(v => v.bm && v.bm.length).sort((a, b) => a.x - b.x),
          out = v =>
            v.bm.reduce((a, b) => (Math.abs(b.y - v.tip) < Math.abs(a - v.tip) ? b.y : a), v.bm[0].y);
        let g = i * 1000;
        bs.forEach((v, q) => {
          const u = bs[q - 1];
          if (u && v.x - u.x < U * 14) {
            let n = 0,
              k = 0;
            const y0 = out(u),
              y1 = out(v);
            for (let x = u.x + U * 0.2; x < v.x - U * 0.1; x += U / PX) {
              k++;
              const y = y0 + ((y1 - y0) * (x - u.x)) / (v.x - u.x),
                r = ((y - st.top) / U) % 1,
                onLine =
                  y > st.top - U * 0.3 &&
                  y < st.bot + U * 0.3 &&
                  Math.min(Math.abs(r), 1 - Math.abs(r)) < 0.3;
              if (!onLine) {
                if (ink(x, y) > 0.35) n++;
                continue;
              }
              /* along a staff line there is always ink: a beam is thicker than that */
              let t = 0;
              for (let q = -4; q <= 4; q++) if (ink(x, y + (q * U) / PX) > 0.35) t++;
              if (t >= 3) n++;
            }
            if (k && n / k > 0.85) {
              v.g = u.g;
              return;
            }
          }
          v.g = ++g;
        });
        /* a beam joins at least two stems. A faint one on a single stem is something else, such as a number printed under the note */
        for (const v of bs) if (!bs.some(u => u !== v && u.g === v.g)) v.bm = v.bm.filter(b => b.s >= 0.6);
      }
      for (const v of stems)
        for (const b of v.bm || [])
          beams.push({ x0: v.x - U * 0.12, x1: v.x + U * 0.12, y: b.y, th: 0.5, g: v.g });
      /* the last note of a bar can stand so close to the bar line that its stem and the line look like one stroke. A stem that
         goes up ends at its note: where the ink goes on to the bottom line of the staff, and stops there, a bar line stands */
      for (const v of stems) {
        const low = Math.max(...v.heads.map(q => q.cy));
        if (!v.up || st.bot - low < U * 0.9 || v.y0 > st.top + U * 0.3) continue;
        const down = k => solid(v.x + k * U, low + U * 0.6, st.bot - U * 0.15) > 0.95;
        if (!down(0.1) || !down(0.2) || solid(v.x + 0.1 * U, st.bot + U * 0.3, st.bot + U * 0.9) > 0.3)
          continue;
        /* next to nothing but the line itself: other ink there would be a note or a sign */
        if (solid(v.x + U * 0.75, low + U * 0.6, st.bot - U * 0.15) > 0.6) continue;
        const near = K.some(d => {
          const g = Math.abs(X(d.x) - v.x);
          return /^bar/.test(d.c) && d.s >= 0.32 && g >= U * 0.3 && g < U;
        });
        if (!near) V.push({ x: v.x + U * 0.25, y0: st.top, y1: st.bot, w: 0.6 });
      }
      for (const d of K) {
        const c = d.c;
        if (d.s < 0.32 || (!mine(d.y) && !/^flag|^curve/.test(c)) || (/^x[pmfsrz]$/.test(c) && d.y < -8))
          continue;
        const x = X(d.x),
          y = Y(d.y);
        if (/^head|^tip|^beam|^headSmall|^percClef/.test(c)) continue;
        if (c === 'bar' || c === 'barT') {
          if (
            Math.abs(d.y) < 1.2 &&
            !stems.some(v => Math.abs(v.x - x) < U * 0.3 && v.y0 < st.bot && v.y1 > st.top)
          )
            V.push({ x, y0: st.top, y1: st.bot, w: c === 'barT' ? U * 0.5 : 0.6 });
          continue;
        }
        if (c === 'mrest') {
          if (Math.abs(d.y) < 1 && !stems.some(v => Math.abs(v.x - x) < U * 2))
            beams.push({ x0: x - U * 2.2, x1: x + U * 2.2, y: mid, th: 0.7 });
          continue;
        }
        if (c === 'trip') {
          txt.push({
            u: '3',
            x,
            y,
            x0: x - U * 0.4,
            x1: x + U * 0.4,
            base: y + U * 0.5,
            size: U * 1.8,
            font: 'italic',
          });
          continue;
        }
        if (/^curve/.test(c)) continue;
        if (/^flag/.test(c)) {
          const v = stems
            .filter(
              v =>
                (c[5] === 'u') === v.up &&
                !(v.bm && v.bm.length) &&
                x - v.x > -U * 0.4 &&
                x - v.x < U * 1.2 &&
                Math.abs(y - v.tip) < U * 3.2,
            )
            .sort((a, b) => Math.abs(x - U * 0.5 - a.x) - Math.abs(x - U * 0.5 - b.x))[0];
          if (v && !v.fl) {
            v.fl = 1;
            const q = S1(d);
            const w = q.b.x1 - q.b.x0;
            q.b.x0 = v.x;
            q.b.x1 = v.x + w;
            q.cy = q.y = Math.max(v.y0, Math.min(v.y1, y));
            sym.push(q);
          }
          continue;
        }
        if (/^ts/.test(c)) {
          const q = S1(d);
          sym.push(q);
          txt.push({ u: c.slice(2), x: q.x, y: q.cy, x0: q.b.x0, x1: q.b.x1, size: U * 4, music: true });
          continue;
        }
        if (c === 'dot' && d.s < 0.4) continue;
        sym.push(S1(d));
      }
      /* two dots beside a barline are a repeat sign, also when its thick line was not seen as one */
      {
        const d2 = K.filter(d => d.c === 'dot' && d.s > 0.4 && Math.abs(Math.abs(d.y) - 0.5) < 0.3),
          B = K.filter(d => d.c === 'bar' && d.s > 0.4 && Math.abs(d.y) < 1.2),
          TK = K.filter(d => d.c === 'barT' && d.s >= 0.32);
        for (const a of d2)
          if (a.y < 0) {
            const b = d2.find(b => b.y > 0 && Math.abs(b.x - a.x) < 0.3);
            if (
              !b ||
              (heads.some(q => Math.abs(q.d.x - a.x + 1.2) < 1.1 && Math.abs(q.d.y - a.y) < 1) &&
                heads.some(q => Math.abs(q.d.x - a.x + 1.2) < 1.1 && Math.abs(q.d.y - b.y) < 1))
            )
              continue;
            const e = B.filter(q => Math.abs(q.x - a.x) < 1.7 && Math.abs(q.x - a.x) > 0.3).sort(
              (p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x),
            )[0];
            if (!e || TK.some(q => Math.abs(q.x - e.x) < 1.4)) continue;
            const x = X(e.x + (e.x > a.x ? 0.55 : -0.55));
            V.push({ x, y0: st.top, y1: st.bot, w: U * 0.5 });
          }
      }
      /* rest of many bars: a thick bar lying on the middle line, with nothing between the lines around it */
      if (!K.some(d => d.c === 'mrest' && d.s > 0.3)) {
        const at = (c, y) => {
            const r = Math.round((y + HALF) * PX);
            return s.strip[r * s.n + c];
          },
          thick = c => {
            let n = 0,
              m = 0;
            for (let y = -0.5; y <= 0.5; y += 1 / PX) {
              n = at(c, y) > 0.5 ? n + 1 : 0;
              m = Math.max(m, n);
            }
            return m >= 3;
          },
          clear = c => at(c, -0.7) < 0.45 && at(c, 0.7) < 0.45;
        let run = 0,
          gap = 0,
          air = 0;
        for (let c = 0; c <= s.n; c++) {
          if (c < s.n && thick(c)) {
            run += 1 + gap;
            gap = 0;
            if (clear(c)) air++;
          } else if (run && c < s.n && gap < 2) gap++;
          else {
            if (run > PX * 3 && air > run * 0.75) {
              const z = c - gap - 1,
                a = z - run + 1,
                x0 = st.x0 + (a / PX - 2) * U,
                x1 = st.x0 + (z / PX - 2) * U;
              if (!heads.some(q => q.x > x0 && q.x < x1)) beams.push({ x0, x1, y: mid, th: 0.6 });
            }
            run = gap = air = 0;
          }
        }
      }
      for (const q of heads) {
        if (!stems.some(v => v.heads.includes(q)) && q.c === 'headHalf' && q.s < 0.45) continue;
        /* a number under or over a note can look like a semibreve */ if (
          q.c === 'headWhole' &&
          q.s < 0.65 &&
          (q.p <= -2 || q.p >= 10) &&
          heads.some(h => h !== q && h.c !== 'headWhole' && Math.abs(h.x - q.x) < U * 1.3 && h.s > q.s)
        )
          continue;
        sym.push(q);
      }
      /* ties and slurs: join each beginning to the nearest fitting end */
      const cl = K.filter(d => d.c === 'curveL' && d.s > 0.3 && mine(d.y)).sort((a, b) => a.x - b.x),
        cr = K.filter(d => d.c === 'curveR' && d.s > 0.3 && mine(d.y)).sort((a, b) => a.x - b.x),
        pair = (a, b) => {
          const x0 = X(a.x),
            y0 = Y(a.y),
            x1 = X(b.x),
            y1 = Y(b.y);
          curves.push({
            polys: [[x0, y0, (x0 + x1) / 2, (y0 + y1) / 2 - U, x1, y1]],
            b: { x0, x1, y0: Math.min(y0, y1), y1: Math.max(y0, y1) },
            stroke: true,
            curved: true,
          });
        };
      for (const r of cr) {
        let b = null,
          bc = 1e9;
        for (const l of cl) {
          if (l.used || l.x > r.x - 0.8) continue;
          const c = r.x - l.x + Math.abs(r.y - l.y) * 3;
          if (c < bc && Math.abs(r.y - l.y) < Math.max(1.6, (r.x - l.x) * 0.7)) {
            bc = c;
            b = l;
          }
        }
        if (b) {
          b.used = 1;
          pair(b, r);
        } else {
          const f = Math.min(...heads.map(q => q.x));
          if (X(r.x) < f + U * 2.5) pair({ x: r.x - 3, y: r.y }, r);
        }
      }
      for (const l of cl)
        if (!l.used) {
          const z = Math.max(...heads.map(q => q.x));
          if (X(l.x) > z - U * 1.2) pair(l, { x: (st.x1 - st.x0) / U + 2 + 0.5, y: l.y });
        }
      for (const q of heads)
        for (const [a, dir] of [
          [st.bot, 1],
          [st.top, -1],
        ])
          for (let y = a + dir * U; dir > 0 ? y <= q.cy + U * 0.3 : y >= q.cy - U * 0.3; y += dir * U) {
            /* a short line of its own must really be there: the note in "crotchet = 100" has none */ let n = 0,
              k = 0;
            for (let x = q.x - U * 0.85; x <= q.x + U * 0.85; x += U / PX) {
              k++;
              if (Math.max(ink(x, y), ink(x, y - U * 0.13), ink(x, y + U * 0.13)) > 0.3) n++;
            }
            if (n >= k * 0.8) HL.push({ x0: q.b.x0 - U * 0.3, x1: q.b.x1 + U * 0.3, y, w: 0.6 });
            else if (Math.abs(y - a) < U * 1.1 && q.c !== 'headWhole') q.float = 1;
          }
      for (const y of st.ys) HL.push({ x0: st.x0, x1: st.x1, y, w: 0.6 });
    });
    for (let i = 0; i + 1 < staves.length; i++)
      if (staves[i].join)
        V.push({ x: Math.min(ST[i].x0, ST[i + 1].x0), y0: ST[i].top, y1: ST[i + 1].bot, w: 0.8 });
    for (let i = 0; i + 1 < ST.length; i++) if (staves[i].join) ST[i + 1].x0 = ST[i].x0;
    const r2 = v => Math.round(v * 100) / 100,
      tidy = o => {
        if (Array.isArray(o)) return o.map(tidy);
        if (typeof o === 'number') return r2(o);
        if (o && typeof o === 'object') {
          const q = {};
          for (const k in o) if (!/^(d|held|quiet|img|heads|up|tip|bm|fl|float)$/.test(k)) q[k] = tidy(o[k]);
          return q;
        }
        return o;
      };
    pg.map = { k, x: x00 - 2 * 0 };
    pg.sv = tidy({ staves: ST, H: HL, V, rest: [] });
    pg.seen = tidy({ sym, beams, curves, txt });
    pg.sure = seen ? 1 - unsure / seen : 0;
    return pg;
  }

  /* separate pieces of ink above and below a staff, no larger than a printed number */
  const DW = 10,
    DH = 14;
  function specks(s) {
    const n = s.n,
      G = s.strip,
      T = 0.4,
      seen = new Uint8Array(n * H),
      out = [],
      a = Math.round((HALF - 2.25) * PX),
      z = Math.round((HALF + 2.25) * PX);
    for (const [r0, r1] of [
      [0, a],
      [z, H],
    ])
      for (let r = r0; r < r1; r++)
        for (let c = 0; c < n; c++) {
          if (seen[r * n + c] || G[r * n + c] < T) continue;
          const S = [r * n + c];
          seen[S[0]] = 1;
          let x0 = c,
            x1 = c,
            y0 = r,
            y1 = r,
            k = 0;
          while (S.length) {
            const q = S.pop(),
              qc = q % n,
              qr = (q - qc) / n;
            k++;
            if (qc < x0) x0 = qc;
            if (qc > x1) x1 = qc;
            if (qr < y0) y0 = qr;
            if (qr > y1) y1 = qr;
            for (let dr = -1; dr <= 1; dr++)
              for (let dc = -1; dc <= 1; dc++) {
                const R = qr + dr,
                  Q = qc + dc;
                if (R < r0 || R >= r1 || Q < 0 || Q >= n) continue;
                const t = R * n + Q;
                if (!seen[t] && G[t] >= T) {
                  seen[t] = 1;
                  S.push(t);
                }
              }
          }
          /* "–3": a dash that touches the number after it is cut off */
          let lead = 0;
          if (x1 - x0 > PX * 1.5 && y1 - y0 > PX) {
            let c = x0;
            for (; c < x1; c++) {
              let a = -1,
                z = -1;
              for (let q = y0; q <= y1; q++)
                if (G[q * n + c] >= T) {
                  if (a < 0) a = q;
                  z = q;
                }
              if (a >= 0 && z - a + 1 > (y1 - y0 + 1) * 0.42) break;
            }
            if (c - x0 >= 3 && x1 - c > PX * 0.4) {
              x0 = c;
              lead = 1;
            }
          }
          /* and so is a full stop or a comma after it */
          if (x1 - x0 > PX * 1.3 && y1 - y0 > PX) {
            let c = x1;
            for (; c > x0; c--) {
              let a = -1;
              for (let q = y0; q <= y1; q++)
                if (G[q * n + c] >= T) {
                  a = q;
                  break;
                }
              if (a >= 0 && a < y0 + Math.min(y1 - y0, PX * 1.7) * 0.6) break;
            }
            if (x1 - c >= 4 && c - x0 > PX * 0.4) {
              x1 = c;
              let b = y1;
              for (; b > y0; b--) {
                let k = 0;
                for (let q = x0; q <= x1; q++) if (G[b * n + q] >= T) k++;
                if (k) break;
              }
              y1 = b;
            }
          }
          const w = (x1 - x0 + 1) / PX,
            h = (y1 - y0 + 1) / PX;
          if (h < 0.5 || h > 2.6 || w < 0.2 || w > 3 || (y0 === r0 && r0 > 0) || (y1 === r1 - 1 && r1 < H))
            continue;
          const m = new Float32Array(DW * DH + 3);
          for (let i = 0; i < DH; i++)
            for (let j = 0; j < DW; j++) {
              const fx = x0 - 0.5 + ((j + 0.5) / DW) * (x1 - x0 + 1),
                fy = y0 - 0.5 + ((i + 0.5) / DH) * (y1 - y0 + 1),
                ix = Math.floor(fx),
                iy = Math.floor(fy),
                u = fx - ix,
                v = fy - iy,
                at = (R, Q) => (R < 0 || R >= H || Q < 0 || Q >= n ? 0 : G[R * n + Q]);
              m[i * DW + j] =
                (at(iy, ix) * (1 - u) + at(iy, ix + 1) * u) * (1 - v) +
                (at(iy + 1, ix) * (1 - u) + at(iy + 1, ix + 1) * u) * v;
            }
          m[DW * DH] = w / h;
          m[DW * DH + 1] = h;
          m[DW * DH + 2] = k / ((x1 - x0 + 1) * (y1 - y0 + 1));
          out.push({ x0: x0 / PX, x1: (x1 + 1) / PX, y0: y0 / PX - HALF, y1: (y1 + 1) / PX - HALF, m, lead });
        }
    return out;
  }

  /* which of them are printed numbers: 0 to 9, 10 for two numbers that touch, 11 for anything else */
  const DIGITS = [
    [
      0.0219767,
      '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',
    ],
    [
      0.00989825,
      'xQg8Li7+KfE9Dfn5MX1F+kvXBF++THQB+zcd88ZV2uspHOPl+/v2usuO+gxM4GEeO/z8NCyBEKv8Oh4BNkaxCk0A+C0gOT/o',
    ],
    [
      0.013242,
      'Nwfbvg/6KAHl3bT1FDAJrtPW5yXs/BkCCiv+AQLx8uoH3M/+/vxhvs7n+hM9CvbOGQH/+QMKxeD9EeD6OfksISblA/skuTYJCjLEC1MH5hQL4Aj12PUM7RT0Hezx7NYCIeL+9RP76bkRGhAXAgPDNhU7/PZH09/I/fwFEaQAFAX+9QsD2Q4d+CkGCN/dFfH5/NI69drxKuweAukgDgcjA9gG8xUX29r5AgsE+fzJ89e89SQGAf38HGH2/RTr5eb54/7+5z0o3Pz8/b7/1Qg18RgdAS4E6sP31eY9EsAOxPohygsZ8wPxMQoLG+kZ+Vz6CBwb+hEA7+7j/w37AP0gGfQTBgfTHe/92f/6DOwE3gn97Bf9GtU/Dh6cA+7+//AB+yzwyRcWAe8aGtL4wwfs4vokF+Hb87/79ufmCQ4QzOQxBxgFAPsxFQPrAR3//coPBfoGytAfFff7NQYCCeYoHu4IByjw/gj/CgHaBhP39QK55hIjCgzZJfAF7xD/6iv6P83d8wQDBubo8B37AgT14/8nAwbOAA0BywP5ABALIQX62hP8BjEd9Rz++vIaI7cDOxEN4PDOO/sPAwIV697uNerEBRzRB9YGH/PeAP/ACgDr6tIF+voD088W/BPuAwUkFwH8yP8WEwv44AsBEswbOQ/2+yoABQn95PQODC8TJwgX8Nu3DMP99Abx/uI5ycQG+fzy8u0CF9AX9e4HBPwO+AI0AvT36O4WAwcGEMMc2iII8xz6+xkg8xAQ+/oeIAMLJg4t8e4D8QYA8zojAu8GU+O+zAj8DfYC+vr0/frqPgDv1NQPBAYH7M8fBRzeD98O9gb+Vg4o+AcGAN4H9uMYEQvn/u/Vx88CGtoA+QUYFvP2KCHp7xIMB7ke5RbtFhv5Iu0sD0QVOQH+vwLx/QHizNTa/wYE7sT12wYE6BQi3wX+B/j/AucMB/DT+ucy+PX0Jdvx4AP24/vSCv73HKIEFNQ7Dx/pxBQFyQW2+/7jABgy9vMsA/8R2PED/8kBHfbu5Pz4C+BDDzgFG9j68MAjNg72/A/u5/wE9fj/LQkE3gLsKv7zGhP50zwFEu8LKfj/u/4e/9IeAD4KIvPy+f3A0/zrAuPxAz8lJ/v4Dxa2GOgAExH95RaBz8UZ//fRLyL7',
    ],
    [0.00935805, 'f/Ik+8XP5AvA6vL6'],
  ]; /*DIGITS*/
  let DN = null;
  function numbers(s) {
    if (s.num) return s.num;
    if (!DN)
      DN = DIGITS.map(([k, b]) => {
        const t = atob(b),
          o = new Float32Array(t.length);
        for (let i = 0; i < t.length; i++) o[i] = ((t.charCodeAt(i) << 24) >> 24) * k;
        return o;
      });
    const I = DW * DH + 3,
      [A, a, B, b] = DN,
      N = a.length;
    return (s.num = specks(s).map(q => {
      const h = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        let t = a[i];
        for (let j = 0; j < I; j++) t += A[i * I + j] * q.m[j];
        h[i] = t > 0 ? t : 0;
      }
      const o = [];
      for (let c = 0; c < 12; c++) {
        let t = b[c];
        for (let i = 0; i < N; i++) t += B[c * N + i] * h[i];
        o.push(t);
      }
      const m = Math.max(...o),
        e = o.map(v => Math.exp(v - m)),
        z = e.reduce((x, y) => x + y, 0),
        v = o.indexOf(m);
      return {
        x0: q.x0,
        x1: q.x1,
        y0: q.y0,
        y1: q.y1,
        lead: q.lead,
        v,
        p: 1 / z,
        no: e[11] / z,
        all: e.map(v => v / z),
      };
    }));
  }

  /* brackets over the staff for first, second and further endings: a thin level line with a short stroke down at an end.
   Gives the lines, the strokes, and the number standing inside each start */
  function roofs(s, up) {
    const n = s.n,
      G = s.strip,
      at = (r, c) => (r < 0 || r >= H || c < 0 || c >= n ? 0 : G[r * n + c]),
      T = 0.38,
      L = [],
      hi = Math.max(1, Math.round((HALF - 2 - up + 0.45) * PX)),
      lo = Math.round((HALF - 2.6) * PX),
      dark = (r, c) => Math.max(at(r - 1, c), at(r, c), at(r + 1, c)) > T;
    for (let r = hi; r < lo; r++) {
      let a = -1,
        gap = 0,
        on = 0;
      for (let c = 0; c <= n; c++) {
        if (c < n && dark(r, c)) {
          if (a < 0) {
            a = c;
            on = 0;
          }
          on++;
          gap = 0;
        } else if (a >= 0 && (++gap > 5 || c === n)) {
          const z = c - gap;
          if (z - a > PX * 3.2 && on > (z - a) * 0.93) L.push({ r, a, z });
          a = -1;
          gap = 0;
        }
      }
    }
    /* the rows that belong to one line; the darkest is the line itself */
    const R = [];
    for (const l of L) {
      let d = 0;
      for (let c = l.a; c <= l.z; c++) d += at(l.r, c);
      l.d = d / (l.z - l.a + 1);
      const q = R.find(
        q =>
          Math.abs(q.r - l.r) <= 4 &&
          Math.min(q.z, l.z) - Math.max(q.a, l.a) > Math.min(q.z - q.a, l.z - l.a) * 0.6,
      );
      if (!q) R.push(Object.assign({}, l));
      else if (l.d > q.d) Object.assign(q, l, { a: Math.min(q.a, l.a), z: Math.max(q.z, l.z) });
      else {
        q.a = Math.min(q.a, l.a);
        q.z = Math.max(q.z, l.z);
      }
    }
    const out = [];
    for (const l of R) {
      let air = 0,
        k = 0;
      for (let c = l.a + 3; c <= l.z - 3; c++) {
        k++;
        if (at(l.r - 4, c) < T && at(l.r + 5, c) < T) air++;
      }
      if (!k || air < k * 0.6) continue;
      const down = c => {
        let e = l.r + 1,
          m = 0;
        for (let r = l.r + 1; r < l.r + PX * 3.6; r++) {
          if (Math.max(at(r, c - 1), at(r, c), at(r, c + 1)) > T) {
            e = r;
            m = 0;
          } else if (++m > 2) break;
        }
        return (e - l.r) / PX;
      };
      /* a stroke is thin: there is paper on both sides of it */
      const K = [];
      for (let c = l.a - 1; c <= l.z + 1; c++) {
        const d = down(c);
        if (d < 0.6 || d > 3.3) continue;
        const w = q => {
          let k = 0;
          for (let r = l.r + 3; r < l.r + d * PX - 1; r++) if (at(r, c + q) > T) k++;
          return k / Math.max(1, d * PX - 4);
        };
        if (w(-4) > 0.35 && w(4) > 0.35) continue;
        const p = K[K.length - 1];
        if (p && c - p.c <= 3) {
          if (d > p.d) {
            p.c = c;
            p.d = d;
          }
        } else K.push({ c, d });
      }
      out.push({ r: l.r, a: l.a, z: l.z, K });
    }
    return out;
  }
  /* const guess= */
  /* the number in a bracket: what is printed just right of the stroke, under the line */
  function inside(s, l, k) {
    const x = (k ? k.c : l.a) / PX,
      y = l.r / PX - HALF,
      N = numbers(s)
        .filter(q => q.x0 > x + 0.1 && q.x0 < x + 9 && q.y0 > y + 0.05 && q.y0 < y + 2.4 && q.y1 < y + 3.6)
        .sort((a, b) => a.x0 - b.x0),
      out = [];
    let e = x + 1.9;
    for (const q of N) {
      if (q.x0 > e) break;
      if (q.y1 - q.y0 < 0.75 || (out.length && q.y0 - out[0].y0 > 0.4 && q.y1 - out[0].y1 < 0.6)) continue;
      if (
        q.x1 - q.x0 > 2 ||
        q.no > 0.93 ||
        (out.length && (Math.abs(q.y1 - out[0].y1) > 0.4 || Math.abs(q.y0 - out[0].y0) > 0.45))
      )
        break;
      out.push(Object.assign({}, q));
      e = q.x1 + 3;
    }
    /* "1.–3.": is there a short stroke halfway up between two numbers? */
    out.forEach((q, i) => {
      const g = out[i + 1];
      if (!g) return;
      const a = Math.round(q.x1 * PX) + 1,
        z = Math.round(g.x0 * PX) - 1;
      q.dash = !!g.lead;
      for (
        let r = Math.round((q.y0 + 0.35 * (q.y1 - q.y0) + HALF) * PX);
        r <= (q.y0 + 0.64 * (q.y1 - q.y0) + HALF) * PX;
        r++
      ) {
        let run = 0,
          m = 0;
        for (let c = a; c <= z; c++) {
          run = s.strip[r * s.n + c] > 0.4 ? run + 1 : 0;
          m = Math.max(m, run);
        }
        if (m >= 4) q.dash = true;
      }
    });
    return out;
  }

  /* the bars of a page whose notes do not fill them: which staff, and from where to where */
  function oddBars(pg) {
    const R = root.Reader,
      out = [];
    if (!R || !R.readPage) return out;
    const rows = Math.max(1, ...pg.sv.staves.map((s, i) => i)),
      len = n =>
        n.full
          ? 0
          : (96 / n.b) * (2 - Math.pow(0.5, n.dots)) * (n.t ? (n.t === 1 ? 2 / 3 : n.t[1] / n.t[0]) : 1);
    for (let k = 0; k < rows; k++) {
      let any = false;
      const r = R.readPage(
        pg,
        { clef: null, key: 0, time: [4, 4], sys: 0, open: null },
        { choose: g => (k < g.s.length ? ((any = true), k) : null) },
      );
      if (!any) break;
      const B = r.bars
        .filter(b => !b.notes.some(n => n.full) && b.notes.length)
        .map(b => ({
          b,
          sum: Math.round(b.notes.reduce((t, n) => t + len(n), 0) * 100) / 100,
          L: (b.time[0] * 96) / b.time[1],
        }));
      const n = {};
      for (const q of B) n[q.sum] = (n[q.sum] || 0) + 1;
      const most = +Object.keys(n).sort((a, b) => n[b] - n[a])[0];
      const fit = B.filter(q => q.sum === q.L).length,
        use = n[most] > fit && n[most] >= 3 ? most : 0;
      for (const q of B) {
        const L = use || q.L;
        if (Math.abs(q.sum - L) > 0.02 || q.b.notes.some(n => n.warn))
          out.push({
            i: pg.sv.staves.findIndex(s => Math.abs(s.top - q.b.y0) < 0.1),
            x0: q.b.x0,
            x1: q.b.x1,
            off: Math.abs(q.sum - L),
          });
      }
    }
    delete pg.prep;
    return out.filter(q => q.i >= 0);
  }
  /* look again at the bars that do not add up, a little larger and a little smaller. A second reading is taken only when it makes the bar right */
  async function again(T, pg, e, w, h, make, rest) {
    let odd = oddBars(pg);
    const tried = new Set(),
      key = q => q.i + '/' + Math.round(q.x0 / U);
    if (!odd.length || odd.length > 40) return pg;
    for (const k of [1.07, 0.93, 1.13]) {
      for (const i of [...new Set(odd.map(q => q.i))]) {
        const s = T[i],
          v = Object.assign({}, s, { S: s.S * k, zs: s.zs.map(z => z * k) }),
          f = flatten(e, w, h, v),
          back = x => {
            const c = x * PX,
              a = Math.max(0, Math.min(f.n - 2, c | 0)),
              X = f.X[a] + (f.X[a + 1] - f.X[a]) * (c - a);
            let lo = 0,
              hi = s.n - 1;
            while (hi - lo > 1) {
              const m = (lo + hi) >> 1;
              if (s.X[m] <= X) lo = m;
              else hi = m;
            }
            return (lo + (X - s.X[lo]) / (s.X[hi] - s.X[lo] || 1)) / PX;
          };
        const D = (await detect(f.o, f.n, 0.1)).map(d => [d[0], d[1], back(d[2]), d[3] * k]);
        if (rest) await rest();
        for (const q of odd.filter(q => q.i === i)) {
          const st = pg.sv.staves[i],
            a = (q.x0 - st.x0) / U + 2 - 0.35,
            z = (q.x1 - st.x0) / U + 2 + 0.35,
            inside = d => d[2] > a && d[2] < z,
            was = [s.found, s.faint];
          const N = D.filter(inside);
          s.found = was[0].filter(d => !inside(d)).concat(N.filter(d => d[1] >= 0.3));
          s.faint = was[1].filter(d => !inside(d)).concat(N.filter(d => d[1] < 0.3));
          const p2 = make(),
            o2 = oddBars(p2);
          if (
            o2.length < odd.length &&
            !o2.some(o => o.i === i && Math.min(o.x1, q.x1) - Math.max(o.x0, q.x0) > U)
          ) {
            pg = p2;
            odd = o2;
          } else [s.found, s.faint] = was;
        }
        if (!odd.length) return pg;
      }
    }
    return pg;
  }

  /* grey dots, 0 dark .. 255 light -> a page for the reader. say(part) reports how far it is, 0..1 */
  async function readPicture(g, w, h, opt = {}) {
    const say = opt.say || (() => {}),
      note = [];
    let e = even(g, w, h, Math.max(w, h) / 110);
    let a = spacing(e, w, h, true),
      b = spacing(e, w, h, false),
      quarter = 0;
    if (b.votes > a.votes * 1.25) {
      quarter = 1;
      ({ g, w, h } = turn(g, w, h, 1));
      e = even(g, w, h, b.S);
      a = spacing(e, w, h, true);
    }
    if (!a.S || a.votes < 40) return { fail: 'none' };
    let S = a.S;
    const big = S > 21 ? 20 / S : 1;
    if (big < 1) {
      const W2 = Math.round(w * big),
        H2 = Math.round(h * big);
      g = shrink(g, w, h, W2, H2);
      w = W2;
      h = H2;
      S *= big;
    }
    say(0.08);
    e = even(g, w, h, S);
    const g0 = g;
    let t = lean(e, w, h, S);
    if (t) {
      ({ g, w, h } = rotate(g, w, h, t));
    }
    if (g !== g0) e = even(g, w, h, S);
    {
      const c = spacing(e, w, h, true);
      if (c.S && Math.abs(c.S - S) < S * 0.2) S = c.S;
    }
    say(0.15);
    let T = trace(e, w, h, S);
    {
      const m = T.map(s => s.S).sort((a, b) => a - b)[T.length >> 1];
      if (m && Math.abs(m - S) > S * 0.045) {
        const T2 = trace(e, w, h, m);
        if (T2.length >= T.length) {
          T = T2;
          S = m;
        }
      }
    }
    if (!T.length) return { fail: 'none', S };
    say(0.25);
    const run = async T => {
      let k = 0;
      for (const s of T) {
        const f = flatten(e, w, h, s);
        s.strip = f.o;
        s.n = f.n;
        s.X = f.X;
        s.found = [];
        s.faint = [];
        for (const d of await detect(f.o, f.n, 0.1)) (d[1] >= 0.3 ? s.found : s.faint).push(d);
        say(0.25 + 0.7 * (++k / T.length));
        if (opt.rest) await opt.rest();
      }
      return T;
    };
    await run(T);
    const clefs = T =>
      T.reduce((a, s) => a + (s.found.some(d => /Clef/.test(d[0]) && d[1] > 0.45 && d[2] < 7) ? 1 : 0), 0);
    /* upside down? then there are no clefs at the left */
    if (clefs(T) < T.length * 0.34) {
      const g2 = turn(g, w, h, 2).g,
        e2 = even(g2, w, h, S),
        keep = [g, e, T];
      e = e2;
      const T2 = trace(e2, w, h, S);
      if (T2.length) {
        await run(T2);
        if (clefs(T2) > clefs(T)) {
          T = T2;
          g = g2;
          quarter += 2;
        } else [g, e, T] = keep;
      } else [g, e, T] = keep;
    }
    for (let i = 0; i + 1 < T.length; i++) T[i].join = joined(e, w, h, T[i], T[i + 1]);
    const make = () => pageFrom(T, opt.no || 0, [w, h]);
    let pg = make();
    try {
      pg = await again(T, pg, e, w, h, make, opt.rest);
    } catch (x) {
      if (root.SCAN_LOUD) throw x;
    }
    pg.S0 = S;
    pg.picture = { g, w, h };
    return { page: pg, S, quarter, lean: t, staves: T.length, clefs: clefs(T) };
  }
  function shrink(g, w, h, W2, H2) {
    const o = new Uint8Array(W2 * H2),
      fx = w / W2,
      fy = h / H2;
    for (let y = 0; y < H2; y++) {
      const y0 = (y * fy) | 0,
        y1 = Math.max(y0 + 1, Math.min(h, ((y + 1) * fy) | 0));
      for (let x = 0; x < W2; x++) {
        const x0 = (x * fx) | 0,
          x1 = Math.max(x0 + 1, Math.min(w, ((x + 1) * fx) | 0));
        let s = 0;
        for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) s += g[j * w + i];
        o[y * W2 + x] = s / ((y1 - y0) * (x1 - x0));
      }
    }
    return o;
  }
  /* a first look, while the pages are being chosen: is this picture good enough? */
  function look(g, w, h) {
    const f = Math.min(1, 2200 / Math.max(w, h));
    if (f < 1) {
      const W2 = Math.round(w * f),
        H2 = Math.round(h * f);
      g = shrink(g, w, h, W2, H2);
      w = W2;
      h = H2;
    }
    let light = 0;
    for (let i = 0; i < g.length; i += 97) light += g[i];
    light /= g.length / 97;
    const e = even(g, w, h, Math.max(w, h) / 110),
      a = spacing(e, w, h, true),
      b = spacing(e, w, h, false),
      q = b.votes > a.votes * 1.25 ? b : a;
    let mid = 0,
      full = 0;
    for (let i = 0; i < e.length; i += 3) {
      if (e[i] > 0.7) full++;
      else if (e[i] > 0.25) mid++;
    }
    return { S: q.S / f, votes: q.votes, sure: q.sure, light, soft: mid / Math.max(1, full) };
  }
  if (typeof importScripts === 'function')
    onmessage = async m => {
      const { id, op, g, w, h, no } = m.data;
      try {
        if (op === 'look') return postMessage({ id, done: look(new Uint8Array(g), w, h) });
        const r = await readPicture(new Uint8Array(g), w, h, { no, say: p => postMessage({ id, p }) });
        if (r.page) {
          const c = r.page.picture;
          delete r.page.picture;
          r.picture = c;
          postMessage({ id, done: r }, [c.g.buffer]);
        } else postMessage({ id, done: r });
      } catch (e) {
        postMessage({ id, error: String((e && e.stack) || e) });
      }
    };
  root.Scan = {
    look,
    readPicture,
    even,
    spacing,
    lean,
    rotate,
    trace,
    flatten,
    detect,
    pageFrom,
    shrink,
    turn,
    along,
  };
  if (typeof importScripts === 'function') postMessage('ready');
})(typeof self !== 'undefined' ? self : globalThis);
