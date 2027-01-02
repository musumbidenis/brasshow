/* Brass Play-Along: reads notes out of a PDF made by notation software.
   Works on the drawing itself (staff lines, stems, beams, symbol outlines), so it
   does not depend on which program or music font made the page. */
(function (root) {
  'use strict';
  const G = 24; // symbol masks are G x G cells
  const Q = 24; // ticks per quarter note

  /* ---------- geometry ---------- */
  const mul = (m, n) => [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
  const app = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  function bez(out, m, x0, y0, a, b, c, d, x, y) {
    for (let i = 1; i <= 6; i++) {
      const t = i / 6,
        u = 1 - t;
      const p = app(
        m,
        u * u * u * x0 + 3 * u * u * t * a + 3 * u * t * t * c + t * t * t * x,
        u * u * u * y0 + 3 * u * u * t * b + 3 * u * t * t * d + t * t * t * y,
      );
      out.push(p[0], p[1]);
    }
  }
  function boxOf(polys) {
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1e9,
      y1 = -1e9;
    for (const p of polys)
      for (let i = 0; i < p.length; i += 2) {
        const x = p[i],
          y = p[i + 1];
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    return { x0, y0, x1, y1 };
  }
  /* fill a mask over the shape's own box, non-zero winding */
  function mask(polys, b) {
    const out = new Uint8Array(G * G),
      w = b.x1 - b.x0 || 1e-6,
      h = b.y1 - b.y0 || 1e-6;
    for (let r = 0; r < G; r++) {
      const y = b.y0 + ((r + 0.5) * h) / G,
        c = [];
      for (const p of polys) {
        const n = p.length;
        for (let i = 0; i < n; i += 2) {
          const j = (i + 2) % n,
            ya = p[i + 1],
            yb = p[j + 1];
          if (ya <= y !== yb <= y) c.push([p[i] + ((y - ya) / (yb - ya)) * (p[j] - p[i]), ya < yb ? 1 : -1]);
        }
      }
      c.sort((a, b) => a[0] - b[0]);
      let k = 0,
        wd = 0;
      for (let q = 0; q < G; q++) {
        const x = b.x0 + ((q + 0.5) * w) / G;
        while (k < c.length && c[k][0] <= x) {
          wd += c[k][1];
          k++;
        }
        out[r * G + q] = wd ? 1 : 0;
      }
    }
    return out;
  }
  const hex = m => {
    let s = '';
    for (let i = 0; i < m.length; i += 4)
      s += (m[i] * 8 + m[i + 1] * 4 + m[i + 2] * 2 + m[i + 3]).toString(16);
    return s;
  };
  const unhex = s => {
    const m = new Uint8Array(s.length * 4);
    for (let i = 0; i < s.length; i++) {
      const v = parseInt(s[i], 16);
      m[i * 4] = v >> 3;
      m[i * 4 + 1] = (v >> 2) & 1;
      m[i * 4 + 2] = (v >> 1) & 1;
      m[i * 4 + 3] = v & 1;
    }
    return m;
  };

  /* a letter or sign on the page. All that look alike share one outline */
  class Glyph {
    constructor(g, z, x, y) {
      this.u = g.u;
      this.font = g.font;
      this.fk = g.fk;
      this.t3 = g.t3;
      this.ck = g.ck;
      this.x = g.x;
      this.y = g.y;
      this.x1 = g.x1;
      this.size = g.size;
      this.z = z;
      this.dx = x;
      this.dy = y;
      const b = z.b;
      this.b = { x0: b.x0 + x, y0: b.y0 + y, x1: b.x1 + x, y1: b.y1 + y };
    }
    get polys() {
      const { dx, dy } = this;
      return this.z.P.map(p => {
        const q = new Array(p.length);
        for (let i = 0; i < p.length; i += 2) {
          q[i] = p[i] + dx;
          q[i + 1] = p[i + 1] + dy;
        }
        return q;
      });
    }
  }
  /* ---------- 1. drawing commands -> shapes ---------- */
  async function extract(page, OPS) {
    const vp = page.getViewport({ scale: 1 }),
      ops = await page.getOperatorList();
    /* the letters can arrive a moment after the page when the PDF is taken apart in the background */
    const wait = new Set();
    ops.fnArray.forEach((f, i) => {
      if (f === OPS.dependency) for (const d of ops.argsArray[i]) wait.add(d);
    });
    for (const d of wait)
      if (/^g_/.test(d) && !page.commonObjs.has(d)) await new Promise(y => page.commonObjs.get(d, y));
    const shapes = [],
      h = [],
      v = [],
      glyphs = [],
      diag = [];
    let st = {
      ctm: vp.transform.slice(),
      lw: 1,
      font: null,
      size: 1,
      tm: [1, 0, 0, 1, 0, 0],
      x: 0,
      y: 0,
      lx: 0,
      ly: 0,
      lead: 0,
      cs: 0,
      ws: 0,
      hs: 1,
      rise: 0,
    };
    const stack = [];
    let path = [];
    const save = () => stack.push(Object.assign({}, st)),
      restore = () => {
        if (stack.length) st = stack.pop();
      };
    const addBox = (polys, extra) => {
      const b = boxOf(polys);
      if (b.x1 < b.x0) return;
      if (b.x1 - b.x0 > vp.width * 0.9 && b.y1 - b.y0 > vp.height * 0.5) return;
      shapes.push(Object.assign({ polys, b }, extra));
    };
    let cx = 0,
      cy = 0,
      sx = 0,
      sy = 0,
      cur = null; // kept between calls: a path can arrive in several pieces
    function build(o, a) {
      let i = 0;
      const m = st.ctm;
      if (!path.length) cur = null;
      for (const op of o) {
        if (op === OPS.moveTo) {
          cx = sx = a[i++];
          cy = sy = a[i++];
          cur = { p: app(m, cx, cy), curved: false, closed: false };
          path.push(cur);
        } else if (op === OPS.lineTo) {
          cx = a[i++];
          cy = a[i++];
          if (cur) {
            const p = app(m, cx, cy);
            cur.p.push(p[0], p[1]);
          }
        } else if (op === OPS.curveTo) {
          if (cur) {
            bez(cur.p, m, cx, cy, a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5]);
            cur.curved = true;
          }
          cx = a[i + 4];
          cy = a[i + 5];
          i += 6;
        } else if (op === OPS.curveTo2) {
          if (cur) {
            bez(cur.p, m, cx, cy, cx, cy, a[i], a[i + 1], a[i + 2], a[i + 3]);
            cur.curved = true;
          }
          cx = a[i + 2];
          cy = a[i + 3];
          i += 4;
        } else if (op === OPS.curveTo3) {
          if (cur) {
            bez(cur.p, m, cx, cy, a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 2], a[i + 3]);
            cur.curved = true;
          }
          cx = a[i + 2];
          cy = a[i + 3];
          i += 4;
        } else if (op === OPS.rectangle) {
          const x = a[i],
            y = a[i + 1],
            w = a[i + 2],
            hh = a[i + 3];
          i += 4;
          path.push(
            (cur = {
              p: [...app(m, x, y), ...app(m, x + w, y), ...app(m, x + w, y + hh), ...app(m, x, y + hh)],
              curved: false,
              closed: true,
            }),
          );
          cx = sx = x;
          cy = sy = y;
        } else if (op === OPS.closePath) {
          if (cur) {
            cur.closed = true;
          }
          cx = sx;
          cy = sy;
        }
      }
    }
    const lwPage = () =>
      Math.max(0.05, st.lw * Math.sqrt(Math.abs(st.ctm[0] * st.ctm[3] - st.ctm[1] * st.ctm[2])));
    function stroke() {
      const w = lwPage();
      for (const s of path) {
        const p = s.p.slice();
        if (s.closed) p.push(p[0], p[1]);
        if (s.curved) {
          if (p.length > 4) addBox([p], { stroke: true, curved: true });
          continue;
        }
        for (let i = 0; i + 3 < p.length; i += 2) {
          const x0 = p[i],
            y0 = p[i + 1],
            x1 = p[i + 2],
            y1 = p[i + 3];
          const dx = Math.abs(x1 - x0),
            dy = Math.abs(y1 - y0);
          if (dx < 0.01 && dy < 0.01) continue;
          if (dx > 8 && dy > 0.12 && dy < dx * 0.6 && w < 1.6)
            diag.push(x0 < x1 ? { x0, y0, x1, y1 } : { x0: x1, y0: y1, x1: x0, y1: y0 });
          else if (dy <= 0.02 * dx + 0.05)
            h.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), y: (y0 + y1) / 2, w });
          else if (dx <= 0.02 * dy + 0.05)
            v.push({ y0: Math.min(y0, y1), y1: Math.max(y0, y1), x: (x0 + x1) / 2, w });
          else if (dx > dy && w > 0.8) {
            addBox([[x0, y0 - w / 2, x1, y1 - w / 2, x1, y1 + w / 2, x0, y0 + w / 2]], { path: true });
          }
        }
      }
    }
    function fill() {
      // split into separate pieces, keep holes with their outline
      const items = path
        .filter(s => s.p.length >= 6)
        .map(s => ({ s, b: boxOf([s.p]) }))
        .sort((a, b) => (b.b.x1 - b.b.x0) * (b.b.y1 - b.b.y0) - (a.b.x1 - a.b.x0) * (a.b.y1 - a.b.y0));
      const gs = [];
      for (const it of items) {
        const g = gs.find(
          g =>
            it.b.x0 >= g.b.x0 - 0.01 &&
            it.b.x1 <= g.b.x1 + 0.01 &&
            it.b.y0 >= g.b.y0 - 0.01 &&
            it.b.y1 <= g.b.y1 + 0.01 &&
            items.length < 40,
        );
        if (g) {
          g.polys.push(it.s.p);
        } else gs.push({ b: it.b, polys: [it.s.p], curved: it.s.curved });
      }
      for (const g of gs) addBox(g.polys, { path: true, curved: g.curved });
    }
    const cache = new Map(),
      sized = new Map();
    /* a font whose letters are small drawings of their own */
    function drawn(font, g) {
      const L = font.charProcOperatorList && font.charProcOperatorList[g.operatorListId];
      if (!L) return null;
      const was = [st, path, cx, cy, sx, sy, cur],
        out = [];
      path = [];
      cur = null;
      let m = (font.fontMatrix || [0.001, 0, 0, 0.001, 0, 0]).slice(),
        up = [];
      try {
        L.fnArray.forEach((f, i) => {
          const a = L.argsArray[i];
          if (f === OPS.save) up.push(m);
          else if (f === OPS.restore) m = up.pop() || m;
          else if (f === OPS.transform) m = mul(m, a);
          else if (f === OPS.constructPath) {
            st = { ctm: m };
            build(a[0], a[1]);
          } else if (f === OPS.endPath) path = [];
          else if (
            f === OPS.fill ||
            f === OPS.eoFill ||
            f === OPS.fillStroke ||
            f === OPS.eoFillStroke ||
            f === OPS.closeFillStroke ||
            f === OPS.closeEOFillStroke
          ) {
            out.push(...path.map(q => q.p));
            path = [];
          }
        });
      } catch (e) {}
      [st, path, cx, cy, sx, sy, cur] = was;
      const o = out.filter(p => p.length >= 6);
      return o.length ? o : null;
    }
    function outline(font, g) {
      const key = font.loadedName + '|' + (g.fontChar || g.operatorListId);
      if (cache.has(key)) return cache.get(key);
      let cmds = null;
      if (!font.isType3Font)
        try {
          cmds = page.commonObjs.get(font.loadedName + '_path_' + g.fontChar);
        } catch (e) {}
      let out = font.isType3Font ? drawn(font, g) : null;
      if (Array.isArray(cmds) && cmds.length) {
        out = [];
        let m = [1, 0, 0, 1, 0, 0],
          sv = [],
          cx = 0,
          cy = 0,
          cur = null;
        for (const c of cmds) {
          const a = c.args || [];
          if (c.cmd === 'save') sv.push(m);
          else if (c.cmd === 'restore') {
            m = sv.pop() || m;
          } else if (c.cmd === 'transform') m = mul(m, a);
          else if (c.cmd === 'scale')
            m = mul(m, [
              typeof a[0] === 'number' ? a[0] : 1,
              0,
              0,
              typeof a[1] === 'number' ? a[1] : 1,
              0,
              0,
            ]);
          else if (c.cmd === 'translate') m = mul(m, [1, 0, 0, 1, a[0], a[1]]);
          else if (c.cmd === 'moveTo') {
            cx = a[0];
            cy = a[1];
            cur = app(m, cx, cy);
            out.push(cur);
          } else if (c.cmd === 'lineTo') {
            cx = a[0];
            cy = a[1];
            if (cur) cur.push(...app(m, cx, cy));
          } else if (c.cmd === 'bezierCurveTo') {
            if (cur) bez(cur, m, cx, cy, ...a);
            cx = a[4];
            cy = a[5];
          } else if (c.cmd === 'quadraticCurveTo') {
            if (cur)
              bez(
                cur,
                m,
                cx,
                cy,
                cx + (2 / 3) * (a[0] - cx),
                cy + (2 / 3) * (a[1] - cy),
                a[2] + (2 / 3) * (a[0] - a[2]),
                a[3] + (2 / 3) * (a[1] - a[3]),
                a[2],
                a[3],
              );
            cx = a[2];
            cy = a[3];
          }
        }
        out = out.filter(p => p.length >= 6);
      }
      cache.set(key, out);
      return out;
    }
    /* In some PDF files the drawings of the signs come out many times larger than they are printed. The room that the file keeps for
       each sign shows it: a drawing is about as wide as its room. How many times too large the drawings of a font are, or 1 */
    const room = (f, g, pl) => {
      const w = g.width * (f.fontMatrix || [0.001])[0],
        b = boxOf(pl);
      return w > 0.02 ? (b.x1 - b.x0) / w : 0;
    };
    const large = new Map();
    function measure() {
      const seen = new Map(),
        up = [];
      let f = null;
      ops.fnArray.forEach((o, i) => {
        const a = ops.argsArray[i];
        if (o === OPS.save) up.push(f);
        else if (o === OPS.restore) f = up.length ? up.pop() : f;
        else if (o === OPS.setFont || o === OPS.setGState) {
          const q = o === OPS.setFont ? a[0] : (a[0].find(z => z[0] === 'Font') || [0, []])[1][0];
          if (q)
            try {
              f = page.commonObjs.get(q);
            } catch (e) {
              f = null;
            }
        } else if (o === OPS.showText && f && !f.isType3Font) {
          let M = seen.get(f);
          if (!M) seen.set(f, (M = new Map()));
          for (const g of a[0]) {
            if (!g || typeof g === 'number' || M.size > 40 || M.has(g.fontChar)) continue;
            const pl = outline(f, g),
              r = pl && pl.length ? room(f, g, pl) : 0;
            if (r) M.set(g.fontChar, r);
          }
        }
      });
      for (const [f, M] of seen) {
        const r = [...M.values()].filter(q => q > 4).sort((a, b) => a - b);
        /* most of the signs, not one wide flourish. Programs count in powers of two */
        if (r.length > M.size / 2) large.set(f.loadedName, 2 ** Math.round(Math.log2(r[r.length >> 1])));
      }
    }
    const toSize = (f, g, pl) => {
      const k = large.get(f.loadedName);
      return k && pl && pl.length && room(f, g, pl) > k / 5 ? pl.map(p => p.map(v => v / k)) : pl;
    };
    function text(arr) {
      const f = st.font;
      if (!f) return;
      const fm = f.fontMatrix || [0.001, 0, 0, 0.001, 0, 0];
      let x = 0;
      for (const g of arr) {
        if (g === null || g === undefined) continue;
        if (typeof g === 'number') {
          x -= (g * st.size) / 1000;
          continue;
        }
        const m = mul(mul(st.ctm, st.tm), [st.size * st.hs, 0, 0, st.size, st.x + x * st.hs, st.y + st.rise]);
        const o = app(m, 0, 0),
          adv = g.width * fm[0] * st.size + st.cs + (g.isSpace ? st.ws : 0);
        const e = app(
          mul(mul(st.ctm, st.tm), [
            1,
            0,
            0,
            1,
            st.x + (x + g.width * fm[0] * st.size) * st.hs,
            st.y + st.rise,
          ]),
          0,
          0,
        );
        const sc = Math.hypot(m[2], m[3]);
        const ch = g.fontChar || g.operatorListId || '';
        let gl = {
          u: f.isType3Font && g.unicode < ' ' ? '' : g.unicode || '',
          font: f.name || '',
          fk: f.loadedName,
          t3: f.isType3Font ? 1 : undefined,
          ck: ch,
          x: o[0],
          y: o[1],
          x1: e[0],
          size: sc,
        };
        const pl = large.size ? toSize(f, g, outline(f, g)) : outline(f, g);
        if (pl && pl.length) {
          const k = f.loadedName + '|' + ch + '|' + m[0] + '|' + m[1] + '|' + m[2] + '|' + m[3];
          let z = sized.get(k);
          if (!z) {
            const M = [m[0], m[1], m[2], m[3], 0, 0],
              P = pl.map(p => {
                const q = new Array(p.length);
                for (let i = 0; i < p.length; i += 2) {
                  const r = app(M, p[i], p[i + 1]);
                  q[i] = r[0];
                  q[i + 1] = r[1];
                }
                return q;
              });
            sized.set(k, (z = { P, b: boxOf(P) }));
          }
          gl = new Glyph(gl, z, m[4], m[5]);
        }
        glyphs.push(gl);
        x += adv;
      }
      st.x += x * st.hs;
    }
    const move = (a, b) => {
      st.x = st.lx += a;
      st.y = st.ly += b;
    };
    /* A page can be drawn through a window, and what is outside it is not printed. Cards and booklets are often made that way: the
       same full page is drawn again for each line of music, every time through another window */
    let opening = false;
    const narrow = b => {
      if (!(b.x1 >= b.x0)) return;
      const c = st.clip;
      st.clip = c
        ? {
            x0: Math.max(c.x0, b.x0),
            y0: Math.max(c.y0, b.y0),
            x1: Math.min(c.x1, b.x1),
            y1: Math.min(c.y1, b.y1),
          }
        : { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 };
    };
    const inside = (x, y) => {
      const c = st.clip;
      return x > c.x0 - 0.6 && x < c.x1 + 0.6 && y > c.y0 - 0.6 && y < c.y1 + 0.6;
    };
    const middle = b => inside((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
    const within = (list, from, f) => {
      let k = from;
      for (let i = from; i < list.length; i++) if (f(list[i])) list[k++] = list[i];
      list.length = k;
    };
    /* draws, and keeps only what shows through the window */
    const shown = draw => {
      const c = st.clip,
        n = [glyphs.length, shapes.length, h.length, v.length, diag.length];
      draw();
      if (!c) return;
      within(glyphs, n[0], g => (g.b ? middle(g.b) : inside(g.x, g.y)));
      within(shapes, n[1], s => middle(s.b));
      within(h, n[2], l => {
        l.x0 = Math.max(l.x0, c.x0);
        l.x1 = Math.min(l.x1, c.x1);
        return l.x1 > l.x0 && l.y > c.y0 - 0.6 && l.y < c.y1 + 0.6;
      });
      within(v, n[3], l => {
        l.y0 = Math.max(l.y0, c.y0);
        l.y1 = Math.min(l.y1, c.y1);
        return l.y1 > l.y0 && l.x > c.x0 - 0.6 && l.x < c.x1 + 0.6;
      });
      within(diag, n[4], l => inside((l.x0 + l.x1) / 2, (l.y0 + l.y1) / 2));
    };
    /* a new window counts from the end of its own path */
    const endPath = () => {
      if (opening && path.length) narrow(boxOf(path.map(q => q.p)));
      opening = false;
      path = [];
    };
    measure();
    const F = ops.fnArray,
      A = ops.argsArray;
    for (let i = 0; i < F.length; i++) {
      const f = F[i],
        a = A[i];
      switch (f) {
        case OPS.clip:
        case OPS.eoClip:
          opening = true;
          break;
        case OPS.save:
          save();
          break;
        case OPS.restore:
          restore();
          break;
        case OPS.transform:
          st.ctm = mul(st.ctm, a);
          break;
        case OPS.paintFormXObjectBegin:
          save();
          if (a && a[0]) st.ctm = mul(st.ctm, a[0]);
          if (a && a[1]) {
            const [p, q, r, s] = a[1];
            narrow(
              boxOf([
                [...app(st.ctm, p, q), ...app(st.ctm, r, q), ...app(st.ctm, r, s), ...app(st.ctm, p, s)],
              ]),
            );
          }
          break;
        case OPS.paintFormXObjectEnd:
          restore();
          break;
        case OPS.setLineWidth:
          st.lw = a[0];
          break;
        case OPS.setGState:
          for (const [k, val] of a[0]) {
            if (k === 'LW') st.lw = val;
            if (k === 'Font') {
              try {
                st.font = page.commonObjs.get(val[0]);
                st.size = val[1];
              } catch (e) {}
            }
          }
          break;
        case OPS.constructPath:
          build(a[0], a[1]);
          break;
        case OPS.stroke:
          shown(stroke);
          endPath();
          break;
        case OPS.closeStroke:
          path.forEach(s => (s.closed = true));
          shown(stroke);
          endPath();
          break;
        case OPS.fill:
        case OPS.eoFill:
          shown(fill);
          endPath();
          break;
        case OPS.fillStroke:
        case OPS.eoFillStroke:
          shown(fill);
          endPath();
          break;
        case OPS.closeFillStroke:
        case OPS.closeEOFillStroke:
          shown(fill);
          endPath();
          break;
        case OPS.endPath:
          endPath();
          break;
        case OPS.beginText:
          st.tm = [1, 0, 0, 1, 0, 0];
          st.x = st.y = st.lx = st.ly = 0;
          break;
        case OPS.setCharSpacing:
          st.cs = a[0];
          break;
        case OPS.setWordSpacing:
          st.ws = a[0];
          break;
        case OPS.setHScale:
          st.hs = a[0] / 100;
          break;
        case OPS.setLeading:
          st.lead = -a[0];
          break;
        case OPS.setTextRise:
          st.rise = a[0];
          break;
        case OPS.setFont:
          try {
            st.font = page.commonObjs.get(a[0]);
          } catch (e) {
            st.font = null;
          }
          st.size = a[1];
          break;
        case OPS.moveText:
          move(a[0], a[1]);
          break;
        case OPS.setLeadingMoveText:
          st.lead = a[1];
          move(a[0], a[1]);
          break;
        case OPS.setTextMatrix:
          st.tm = a.length === 1 ? a[0] : a.slice();
          st.x = st.y = st.lx = st.ly = 0;
          break;
        case OPS.nextLine:
          move(0, st.lead);
          break;
        case OPS.showText:
          shown(() => text(a[0]));
          break;
      }
    }
    return {
      w: vp.width,
      h: vp.height,
      shapes,
      hl: h,
      vl: v,
      glyphs,
      diag,
      images: F.filter(
        f =>
          f === OPS.paintImageXObject || f === OPS.paintImageMaskXObject || f === OPS.paintInlineImageXObject,
      ).length,
    };
  }

  /* ---------- 2. staves ---------- */
  function staves(pg) {
    const H = pg.hl.slice(),
      V = pg.vl.slice(),
      rest = [];
    for (const s of pg.shapes) {
      const w = s.b.x1 - s.b.x0,
        h = s.b.y1 - s.b.y0;
      if (!s.stroke && h < 1.2 && w > h * 3)
        H.push({ x0: s.b.x0, x1: s.b.x1, y: (s.b.y0 + s.b.y1) / 2, w: h, s });
      else if (!s.stroke && w < 4 && h > w * 2.5)
        V.push({ y0: s.b.y0, y1: s.b.y1, x: (s.b.x0 + s.b.x1) / 2, w, s });
      else rest.push(s);
    }
    // join pieces of the same line
    const L = H.slice().sort((a, b) => a.y - b.y || a.x0 - b.x0),
      rows = [];
    for (const l of L) {
      let r = null;
      for (let i = rows.length - 1; i >= 0 && l.y - rows[i].y < 0.35; i--) {
        if (Math.abs(rows[i].y - l.y) < 0.25) {
          r = rows[i];
          break;
        }
      }
      if (!r) rows.push((r = { y: l.y, seg: [] }));
      r.seg.push(l);
    }
    const lines = [];
    for (const r of rows) {
      r.seg.sort((a, b) => a.x0 - b.x0);
      let c = null;
      for (const s of r.seg) {
        if (c && s.x0 <= c.x1 + 2.5) {
          if (s.x1 > c.x1) c.x1 = s.x1;
        } else {
          c = { x0: s.x0, x1: s.x1, y: r.y };
          lines.push(c);
        }
      }
    }
    const long = lines.filter(l => l.x1 - l.x0 > 50).sort((a, b) => a.y - b.y),
      used = new Set(),
      out = [];
    for (let i = 0; i < long.length; i++) {
      if (used.has(i)) continue;
      const a = long[i];
      let best = null;
      for (let j = i + 1; j < long.length && long[j].y - a.y < 16; j++) {
        const b = long[j];
        if (used.has(j) || Math.abs(b.x0 - a.x0) > 3 || Math.abs(b.x1 - a.x1) > 3) continue;
        const S = b.y - a.y;
        if (S < 2) continue;
        const set = [i, j];
        let y = b.y;
        for (let k = j + 1; k < long.length && set.length < 5; k++) {
          const c = long[k];
          if (c.y - y > S * 1.15) break;
          if (
            !used.has(k) &&
            Math.abs(c.y - y - S) < S * 0.1 + 0.1 &&
            Math.abs(c.x0 - a.x0) < 3 &&
            Math.abs(c.x1 - a.x1) < 3
          ) {
            set.push(k);
            y = c.y;
          }
        }
        if (set.length === 5) {
          best = set;
          break;
        }
      }
      if (best) {
        best.forEach(k => used.add(k));
        const ys = best.map(k => long[k].y);
        out.push({ x0: a.x0, x1: a.x1, ys, S: (ys[4] - ys[0]) / 4, top: ys[0], bot: ys[4] });
      }
    }
    out.sort((a, b) => a.top - b.top || a.x0 - b.x0);
    return { staves: out, H, V, rest };
  }

  /* staves joined by a line at the left belong to one system */
  function systems(sv) {
    const ST = sv.staves,
      sys = ST.map((s, i) => i);
    for (const v of sv.V)
      for (let i = 0; i < ST.length; i++) {
        const S = ST[i].S;
        if (
          v.y1 - v.y0 < S * 5 ||
          Math.abs(v.x - ST[i].x0) > S * 1.5 ||
          v.y0 > ST[i].top + S * 0.3 ||
          v.y1 < ST[i].top + S
        )
          continue;
        for (let j = i + 1; j < ST.length; j++)
          if (v.y1 >= ST[j].top - S * 0.3 && Math.abs(ST[j].x0 - ST[i].x0) < S * 2) {
            const a = sys[i],
              b = sys[j];
            if (a !== b) for (let k = 0; k < sys.length; k++) if (sys[k] === b) sys[k] = a;
          }
      }
    const groups = [];
    ST.forEach((s, i) => {
      let g = groups.find(g => g.k === sys[i]);
      if (!g) groups.push((g = { k: sys[i], s: [] }));
      g.s.push(s);
    });
    return groups;
  }

  /* what shows that two staves sound together when no line joins them at the left, or a scan has lost that line:
     their barlines stand at the same places. And a time signature stands on all of them or on none */
  function traits(pg, a) {
    const S = a.S,
      xs = [];
    for (const v of pg.sv.V)
      if (
        /* from line to line of the staff, or right through to the next one. A stem ends somewhere between */
        (Math.abs(v.y0 - a.top) < S * 0.3 || v.y0 < a.top - S * 3) &&
        (Math.abs(v.y1 - a.bot) < S * 0.3 || v.y1 > a.bot + S * 3) &&
        v.x > a.x0 + S * 5 &&
        v.x < a.x1 - S * 2 &&
        !xs.some(x => Math.abs(x - v.x) < S)
      )
        xs.push(v.x);
    let ts = false,
      clef = '';
    if (pg.seen) {
      const i = pg.sv.staves.indexOf(a),
        Q = pg.seen.sym.filter(q => q.st === i);
      ts = Q.some(q => /^t(s|ime)/.test(q.c) && q.x < a.x0 + S * 14);
      clef = (Q.filter(q => /^[fg]Clef/.test(q.c)).sort((p, q) => p.x - q.x)[0] || { c: ' ' }).c[0].trim();
    } else
      for (const q of [...pg.glyphs.filter(q => q.b), ...pg.sv.rest.filter(q => q.polys && !q.stroke)]) {
        const b = q.b;
        if (
          !b ||
          b.x0 < a.x0 ||
          b.x1 > a.x0 + S * 14 ||
          b.y0 < a.top - S * 0.6 ||
          b.y1 > a.bot + S * 0.6 ||
          b.y1 - b.y0 < S * 1.2
        )
          continue;
        const c = classify(q.polys, b, S);
        if (c && /^[fg]Clef/.test(c.c) && c.s > 0.6 && !clef) clef = c.c[0];
        if (c && /^ts/.test(c.c) && c.s > 0.6) ts = true;
      }
    return { xs, ts, clef, S, x0: a.x0 };
  }
  /* pages: for each page its groups of staves, each a list of traits. Gives for each page which groups belong together */
  function together(pages) {
    const same = (a, b) => {
        const [p, q] = a.xs.length <= b.xs.length ? [a.xs, b.xs] : [b.xs, a.xs];
        if (p.length < 2) return null;
        /* on a photo that lies a little askew all barlines move over by the same bit */
        let hit = 0;
        for (const d of [0, ...p.flatMap(x => q.map(y => y - x)).filter(d => Math.abs(d) < a.S * 2)])
          hit = Math.max(hit, p.filter(x => q.some(y => Math.abs(x + d - y) < a.S * 0.8)).length);
        return hit / Math.max(p.length, q.length * 0.75);
      },
      plain = pages.map(G => G.map((_, i) => [i])),
      size = {};
    pages.forEach(G => G.forEach(g => (size[g.length] = (size[g.length] || 0) + 1)));
    /* how well the staves fit when every k of them sound together */
    const fit = k => {
      const at = Array.from({ length: k - 1 }, () => []),
        across = [];
      let agree = 0,
        n = 0,
        timed = 0,
        mixed = 0;
      for (const G of pages) {
        const L = G.flat();
        if (L.length % k) return null;
        for (let i = 0; i + 1 < L.length; i++) {
          const v = same(L[i], L[i + 1]);
          if (v !== null) ((i + 1) % k ? at[i % k] : across).push(v);
        }
        for (let i = 0; i < L.length; i += k) {
          const g = L.slice(i, i + k),
            t = g.filter(s => s.ts).length;
          n++;
          if (t <= k * 0.34 || t >= k * 0.6) agree++;
          if (t >= Math.max(2, k * 0.6)) timed++;
          if (g.some(s => s.clef === 'f') && g.some(s => s.clef === 'g')) mixed++;
        }
      }
      const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
      if (at.some(a => !a.length || mean(a) < 0.72) || agree < n * 0.8) return null;
      if (!timed && !(mixed === n && n > 1)) return null;
      if (across.length && mean(across) > 0.7 && !(mixed === n)) return null;
      return mean(at.flat());
    };
    const big = Math.max(1, ...Object.keys(size).map(Number));
    if (big > 1) {
      /* most systems are whole, a few came apart: put those together that make up one of the usual size */
      if (size[big] < 2 && Object.keys(size).length > 1) return plain;
      return pages.map(G => {
        const out = [];
        for (let i = 0; i < G.length; i++) {
          let n = G[i].length,
            z = i;
          while (n < big && z + 1 < G.length) n += G[++z].length;
          const L = G.slice(i, z + 1).flat(),
            v = L.slice(1)
              .map((s, q) => same(L[q], s))
              .filter(x => x !== null);
          if (z > i && n === big && v.length && v.every(x => x > 0.6)) {
            out.push(Array.from({ length: z - i + 1 }, (_, q) => i + q));
            i = z;
          } else out.push([i]);
        }
        return out;
      });
    }
    const most = Math.min(40, ...pages.filter(G => G.length).map(G => G.length));
    for (let k = most; k > 1; k--)
      if (fit(k) !== null)
        return pages.map(G =>
          Array.from({ length: G.length / k }, (_, q) => Array.from({ length: k }, (_, j) => q * k + j)),
        );
    return plain;
  }
  /* ---------- 3. symbol recognition ---------- */
  const MUSIC =
    /leland|bravura|emmentaler|feta|mscore|gootville|gonville|petaluma|maestro|opus|sonata|petrucci|engraver|helsinki|inkpen|musejazz|leipzig|sebastian|jazz|broadway|ash|academico|music|chaconne|reprise|norfolk|november|mus|noteperf|dorico/i;
  let T = null;
  function setTemplates(list) {
    T = list.map(t => ({ c: t[0], w: t[1], h: t[2], dx: t[3], dy: t[4], m: unhex(t[5]), n: 0, f: t[6] }));
    T.forEach(t => {
      t.n = t.m.reduce((a, b) => a + b, 0);
      t.k = pack(t.m);
    });
  }
  /* a mask as 18 whole numbers, so that two masks are compared 32 cells at a time */
  const pack = m => {
    const k = new Int32Array((G * G) / 32);
    for (let i = 0; i < m.length; i++) if (m[i]) k[i >> 5] |= 1 << (i & 31);
    return k;
  };
  const bits = v => {
    v -= (v >>> 1) & 0x55555555;
    v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
    return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
  };
  let skipFont = null;
  function classify(polys, b, S) {
    const w = (b.x1 - b.x0) / S,
      h = (b.y1 - b.y0) / S;
    if (w < 0.15 || h < 0.08 || w > 6 || h > 9) return null;
    let m = null,
      mn = 0,
      best = null,
      bs = 0.0;
    for (const t of T) {
      if (skipFont && t.f === skipFont) continue;
      const dw = Math.max(0, Math.abs(w - t.w) - 0.06) / Math.max(0.5, t.w),
        dh = Math.max(0, Math.abs(h - t.h) - 0.06) / Math.max(0.5, t.h);
      if (dw > 0.3 || dh > 0.3) continue;
      if (1 - 0.45 * (dw + dh) <= bs) continue;
      if (!m) {
        m = pack(mask(polys, b));
        mn = 0;
        for (let i = 0; i < m.length; i++) mn += bits(m[i]);
      }
      if ((mn < t.n ? mn / t.n : t.n / mn) - 0.45 * (dw + dh) <= bs) continue;
      let a = 0;
      const q = t.k;
      for (let i = 0; i < m.length; i++) a += bits(m[i] & q[i]);
      const u = mn + t.n - a;
      const s = a / u - 0.45 * (dw + dh);
      if (s > bs) {
        bs = s;
        best = t;
      }
    }
    return best && bs > 0.5 ? { c: best.c, s: bs, t: best } : null;
  }

  /* a page is read once for every part on it: a shape is only looked up the first time */
  const known = (s, S) =>
    s.kS === S && s.kF === skipFont
      ? s.kc
      : ((s.kS = S), (s.kF = skipFont), (s.kc = classify(s.polys, s.b, S)));

  /* ---------- 4. one page of symbols -> bars ---------- */
  const FIFTHS = { '#': [6, 3, 0, 4, 1, 5, 2].map(n => n) }; // not used directly; see keyOf
  const LET = 'CDEFGAB';
  /* standard (SMuFL) code points of expression marks; other fonts are matched by shape */
  /* the small note of a metronome mark, drawn in one piece: a stem at the right and a head at its foot */
  const tempoNote = m => {
    let stem = 0,
      off = 0,
      head = 0;
    for (let y = 0; y < 24; y++)
      for (let x = 0; x < 24; x++)
        if (m[y * 24 + x]) {
          if (y < 14) {
            if (x >= 20) stem++;
            else off++;
          } else if (y >= 17) head++;
        }
    return stem >= 20 && off <= 4 && head >= 45;
  };
  /* the hooked end of the bracket that joins the staves of a band: 1 = the end at the top, -1 = the one at the foot.
     It is thick where it leaves the line and runs out to a point at the right */
  const hook = m => {
    const ink = (y0, y1, x0, x1) => {
        let n = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) n += m[y * 24 + x] ? 1 : 0;
        return n;
      },
      is = (tip, mid, foot) =>
        ink(...tip, 0, 12) === 0 &&
        ink(...tip, 16, 24) >= 5 &&
        ink(...mid, 0, 6) === 0 &&
        ink(...foot, 0, 8) >= 20;
    return is([0, 7], [0, 10], [20, 24]) ? 1 : is([17, 24], [14, 24], [0, 4]) ? -1 : 0;
  };
  /* the slanting strokes of a tremolo or a roll, one above the other: how many, or 0 when the shape is something else */
  const slants = (m, w, h) => {
    if (w < 0.6 || w > 2 || h < 1 || h > 4.6) return 0;
    const runs = [];
    for (let x = 3; x < 21; x++) {
      const r = [];
      for (let y = 0; y < 24; y++)
        if (m[y * 24 + x]) {
          if (y && m[(y - 1) * 24 + x]) r[r.length - 1][1] = y;
          else r.push([y, y]);
        }
      runs.push(r);
    }
    const n = runs[9].length;
    if (n < 2 || n > 5) return 0;
    /* the strokes do not touch each other. The two sides of an open note head do, and so do the bars of a sharp */
    const left = Uint8Array.from(m);
    let parts = 0;
    for (let i = 0; i < left.length; i++) {
      if (!left[i]) continue;
      parts++;
      const q = [i];
      left[i] = 0;
      while (q.length) {
        const c = q.pop(),
          x = c % 24;
        for (const d of [c - 24, c + 24, x ? c - 1 : -1, x < 23 ? c + 1 : -1])
          if (d >= 0 && d < 576 && left[d]) {
            left[d] = 0;
            q.push(d);
          }
      }
    }
    if (parts !== n) return 0;
    const good = runs.filter(r => r.length === n);
    if (good.length < 15) return 0;
    const a = good[0],
      z = good[good.length - 1];
    /* every stroke climbs to the right, and all are about as thick */
    for (let i = 0; i < n; i++) if (a[i][0] + a[i][1] - z[i][0] - z[i][1] < 2) return 0;
    const t = good.flatMap(r => r.map(q => q[1] - q[0] + 1));
    return Math.max(...t) - Math.min(...t) <= 4 ? n : 0;
  };
  const CODE = {};
  [
    [0xe520, 'p m f r s z'],
    [0xe527, 'pppppp ppppp pppp ppp pp mp mf pf ff fff ffff fffff ffffff fp fz sf sfp sfpp sfz sfzp sffz'],
    [
      0xe4a0,
      'accent accent stac stac ten ten stac stac stac stac stac stac marc marc marc+stac marc+stac accent+stac accent+stac ten+stac ten+stac ten+accent ten+accent',
    ],
    [0xe4c0, 'fermata fermata fermata fermata fermata fermata fermata fermata fermata fermata'],
    [0xe4ce, 'breath breath breath caesura caesura caesura caesura'],
    [0xe047, 'segno coda'],
    [0xe566, 'trill'],
    [0xe220, 'trem1 trem2 trem3 trem4 trem5'],
  ].forEach(([c, l]) => l.split(' ').forEach((n, i) => (CODE[c + i] = n)));
  const DYN = /^(p{1,6}|f{1,6}|mp|mf|pf|fp|fz|sf|sfp|sfpp|sfz|sfzp|sffz|rf|rfz)$/;
  const WORDS = [
    [/\b(poco a poco )?(cresc(endo)?)\b\.?/i, '<'],
    [/\b(poco a poco )?(decresc(endo)?|dim(inuendo)?)\b\.?/i, '>'],
    [/\b(ritard(ando)?|rit|rall(entando)?|riten(uto)?|slower|slowing)\b\.?/i, 'rit'],
    [/\b(accel(erando)?|string(endo)?|faster)\b\.?/i, 'accel'],
    [/\ba tempo\b|\btempo (primo|I)\b/i, 'atempo'],
    [/\bD\.? ?C\.?|\bda capo\b/i, 'DC'],
    [/\bD\.? ?S\.?|\bdal segno\b/i, 'DS'],
    [/\bto coda\b/i, 'tocoda'],
    [/\bfine\b/i, 'fine'],
    [/\bcoda\b/i, 'coda'],
    [/\blegato\b/i, 'legato'],
    [/\bstacc(ato)?\b\.?/i, 'stacc'],
  ];
  /* written words and metronome marks, with their place on the page */
  function marks(txt, glyphs, S) {
    const out = [];
    for (const l of lines(txt)) {
      if (!l.x1) continue;
      let t = l.s;
      const cut = (m, k) => {
        const a = m.index,
          z = a + m[0].length - 1;
        out.push({ k, x0: l.at[a], x1: l.end[z], y: l.y - l.size * 0.3, size: l.size, s: l.s });
        t = t.slice(0, a) + '#'.repeat(m[0].length) + t.slice(z + 1);
      };
      for (const [re, k] of WORDS) {
        const m = t.match(re);
        if (!m) continue;
        if (k === 'DC' || k === 'DS') {
          cut(m, k);
          const o = out[out.length - 1];
          o.al = /al fine/i.test(l.s)
            ? 'fine'
            : /coda/i.test(l.s)
              ? 'coda'
              : /fine/i.test(l.s)
                ? 'fine'
                : null;
          t = t.replace(/(al |e poi (la )?)?(fine|coda)/gi, x => '#'.repeat(x.length));
          o.x1 = l.x1;
        } else cut(m, k);
      }
      const q = /=\s*(?:c(?:a|irca)?\.?\s*)?(\d{2,3})(?!\d)/g;
      let m;
      while ((m = q.exec(l.s))) {
        const ex = l.at[m.index];
        let u = 1;
        for (const g of glyphs) {
          if (g.x > ex - l.size * 2.6 && g.x < ex - 0.1 && Math.abs(g.y - l.y) < l.size) {
            const c = g.u.codePointAt(0);
            if (c === 0xeca3 || c === 0xe1d3) u *= 2;
            else if (c === 0xeca7 || c === 0xe1d7) u *= 0.5;
            else if (c === 0xecb7 || c === 0xe1e7) u *= 1.5;
          }
        }
        const bpm = Math.round(+m[1] * u);
        if (bpm >= 20 && bpm <= 320)
          out.push({
            k: 'q',
            v: bpm,
            x0: ex - l.size * 1.6,
            x1: l.end[m.index],
            y: l.y - l.size * 0.3,
            size: l.size,
          });
      }
    }
    return out;
  }
  const clefBase = { G: 30, F: 18, C3: 24, C4: 22, G8: 23 }; // diatonic index (C0=0) of the bottom line: E4=30, G2=18, F3=24, D3=22
  function readPage(pg, state, opt) {
    let s_ = null;
    const sv = pg.sv || staves(pg);
    if (!sv.staves.length) return { staves: 0, bars: [], parts: 1 };
    const ST = sv.staves,
      Ss = ST.map(s => s.S).sort((a, b) => a - b),
      S = Ss[Ss.length >> 1];
    // fonts: which ones hold music symbols
    const fk = {};
    for (const g of pg.glyphs) {
      if (!g.b) continue;
      const k = g.fk;
      if (!fk[k]) fk[k] = { name: g.font, music: MUSIC.test(g.font), seen: {} };
    }
    const memo = opt.memo || {};
    const nameOf = g => {
      const z = g.z;
      if (!z) return g.ck + (g.size / S).toFixed(2);
      if (z.nS !== S || z.nz !== g.size) {
        z.nS = S;
        z.nz = g.size;
        z.n = g.ck + (g.size / S).toFixed(2);
        z.k = g.fk + '|' + g.ck + '|' + (g.size / S).toFixed(2);
      }
      return z.n;
    };
    const cls = g => {
      nameOf(g);
      const k = g.z ? g.z.k : g.fk + '|' + g.ck + '|' + (g.size / S).toFixed(2);
      if (k in memo) return memo[k];
      return (memo[k] = classify(g.polys, g.b, S));
    };
    for (const g of pg.glyphs) {
      if (!g.b) continue;
      const f = fk[g.fk];
      if (f.music) continue;
      const c = cls(g);
      if (c && (c.c === 'gClef' || c.c === 'fClef') && c.s > 0.7) f.music = true;
    }
    /* the notes can stand in a font of their own, apart from the clef and under a name that says nothing */
    if (
      !pg.seen &&
      !pg.glyphs.some(g => g.b && fk[g.fk].music && (c => c && /^head(Black|Half|Whole)$/.test(c.c))(cls(g)))
    ) {
      const n = {};
      for (const g of pg.glyphs) {
        if (!g.b || fk[g.fk].music) continue;
        const c = cls(g),
          y = (g.b.y0 + g.b.y1) / 2;
        if (
          c &&
          /^head(Black|Half)$/.test(c.c) &&
          c.s > 0.78 &&
          sv.V.some(
            v =>
              v.y1 - v.y0 > S * 2 &&
              Math.min(Math.abs(v.x - g.b.x0), Math.abs(v.x - g.b.x1)) < S * 0.3 &&
              y > v.y0 - S &&
              y < v.y1 + S,
          )
        )
          n[g.fk] = (n[g.fk] || 0) + 1;
      }
      for (const k in n) if (n[k] >= 2) fk[k].music = true;
    }
    const gapUp = (x, y) => {
        let b = null,
          d = 1e9;
        for (const q of ST)
          if (q.bot < y && x > q.x0 - S * 3 && x < q.x1 + S * 3 && y - q.bot < d) {
            d = y - q.bot;
            b = q;
          }
        return [b, d / S];
      },
      gapDn = (x, y) => {
        let b = null,
          d = 1e9;
        for (const q of ST)
          if (q.top > y && x > q.x0 - S * 3 && x < q.x1 + S * 3 && q.top - y < d) {
            d = q.top - y;
            b = q;
          }
        return [b, d / S];
      };
    const under = (x, y) => {
        const [a, d] = gapUp(x, y),
          [b, e] = gapDn(x, y);
        return a && (d < 8.5 || !b) && !(d > 6 && e < 2) ? a : b || a || ST[0];
      },
      over = (x, y) => {
        const [a, d] = gapUp(x, y),
          [b, e] = gapDn(x, y);
        return b && (e < 7 || !a) ? b : a || b || ST[0];
      };
    /* finding the signs is the same work for every part on the page: do it once and hand each part its own copy */
    const pk = opt.perc ? 'p1' : 'p0',
      kept = pg.prep && pg.prep[pk],
      own = L => L.map(q => Object.assign({}, q));
    let sym = [],
      txt = [],
      curves = [],
      beams = [],
      small = [],
      octs = [],
      hair = [],
      words = [],
      ledger = [];
    if (!kept) {
      const near = (x, y) => {
        let b = null,
          bd = 1e9;
        for (const s of ST) {
          if (x < s.x0 - S * 3 || x > s.x1 + S * 3) continue;
          const d = y < s.top ? s.top - y : y > s.bot ? y - s.bot : 0;
          if (d < bd) {
            bd = d;
            b = s;
          }
        }
        return bd < 9 * S ? b : null;
      };
      const put = (c, b, o) => {
        const x = (b.x0 + b.x1) / 2,
          t = c.t,
          yo = o !== undefined ? o : (b.y0 + b.y1) / 2 + t.dy * S;
        const s = near(x, yo);
        if (!s) return;
        if (/^(headBlack|headHalf|sharp|flat|natural)$/.test(c.c) && t.h && (b.y1 - b.y0) / S < t.h * 0.84) {
          small.push({
            c: c.c,
            x,
            x0: b.x0,
            x1: b.x1,
            y: yo,
            st: s,
            p: Math.round((s.bot - yo) / (s.S / 2)),
          });
          return;
        }
        sym.push({ c: c.c, s: c.s, x, y: yo, cy: (b.y0 + b.y1) / 2, b, st: s, p: (s.bot - yo) / (s.S / 2) });
      };
      /* a photographed page arrives with its signs already found */
      if (pg.seen) {
        const q0 = pg.seen;
        for (const q of q0.sym) sym.push(Object.assign({}, q, { b: Object.assign({}, q.b), st: ST[q.st] }));
        for (const t of q0.txt) txt.push(Object.assign({}, t));
        for (const m of q0.beams) beams.push({ x0: m.x0, x1: m.x1, th: m.th, g: m.g, y: () => m.y });
        for (const c of q0.curves) curves.push(c);
      }
      for (const g of pg.glyphs) {
        const f = g.b && fk[g.fk];
        if (f && f.music) {
          const k = CODE[g.u.codePointAt(0)];
          const tk = 't' + nameOf(g),
            tm = f.trem || (f.trem = {}),
            tn = k
              ? 0
              : tk in tm
                ? tm[tk]
                : (tm[tk] = slants(mask(g.polys, g.b), (g.b.x1 - g.b.x0) / S, (g.b.y1 - g.b.y0) / S));
          const c =
            k && /[\uE000-\uF8FF]/.test(g.u)
              ? { c: 'x' + k, s: 1, t: { dy: 0 } }
              : tn
                ? { c: 'xtrem' + tn, s: 1, t: { dy: 0 } }
                : cls(g);
          if (c) {
            put(
              c,
              g.b,
              g.y - 0 === g.y && /Clef|sharp|flat|natural|double/i.test(c.c)
                ? Math.abs(g.y - ((g.b.y0 + g.b.y1) / 2 + c.t.dy * S)) < S * 0.6
                  ? g.y
                  : undefined
                : undefined,
            );
            if (/^ts|^tup/.test(c.c))
              txt.push({
                u: c.c.slice(-1),
                x: (g.b.x0 + g.b.x1) / 2,
                y: (g.b.y0 + g.b.y1) / 2,
                x0: g.b.x0,
                x1: g.b.x1,
                size: g.size,
                music: true,
              });
            continue;
          }
          const m = f.small || (f.small = {});
          const sk = nameOf(g);
          const c2 = sk in m ? m[sk] : (m[sk] = classify(g.polys, g.b, S * 0.64));
          if (c2 && c2.s > 0.7 && /^(headBlack|headHalf|sharp|flat|natural)$/.test(c2.c)) {
            const y = (g.b.y0 + g.b.y1) / 2 + c2.t.dy * S * 0.64;
            const st = near((g.b.x0 + g.b.x1) / 2, y);
            if (st)
              small.push({
                c: c2.c,
                x: (g.b.x0 + g.b.x1) / 2,
                x0: g.b.x0,
                x1: g.b.x1,
                y,
                st,
                p: Math.round((st.bot - y) / (st.S / 2)),
              });
            continue;
          }
          /* the number of a first or second ending, drawn small in the music font */
          const ek = 'e' + sk,
            en =
              ek in m
                ? m[ek]
                : (m[ek] =
                    [0.6, 0.5, 0.7]
                      .map(k => classify(g.polys, g.b, S * k))
                      .find(q => q && q.s > 0.72 && /^ts[12]$/.test(q.c)) || null);
          if (en) {
            txt.push({
              u: en.c.slice(-1),
              x: (g.b.x0 + g.b.x1) / 2,
              y: (g.b.y0 + g.b.y1) / 2,
              x0: g.b.x0,
              x1: g.b.x1,
              size: g.size,
              music: true,
            });
            continue;
          }
          const cp = g.u.codePointAt(0);
          if (cp >= 0xe510 && cp <= 0xe51e) {
            octs.push({ x0: g.b.x0, x1: g.b.x1, y: (g.b.y0 + g.b.y1) / 2 });
            continue;
          }
          /* the bracket or brace in front of a group of staves is not a sign to play */
          if (f && f.music && g.polys) {
            if (cp >= 0xe000 && cp <= 0xe00f) continue;
            const e = hook(mask(g.polys, g.b)),
              x = (g.b.x0 + g.b.x1) / 2;
            if (
              e &&
              ST.some(
                q =>
                  Math.abs(x - q.x0) < S * 3 &&
                  (e > 0
                    ? Math.abs(g.b.y1 - q.top) < S && g.b.y0 < q.top - S * 0.5
                    : Math.abs(g.b.y0 - q.bot) < S && g.b.y1 > q.bot + S * 0.5),
              )
            )
              continue;
          }
          if (
            f &&
            f.music &&
            pg.odd &&
            g.polys &&
            g.b.x1 - g.b.x0 > S * 0.3 &&
            g.b.x1 - g.b.x0 < S * 5 &&
            g.b.y1 - g.b.y0 < S * 8 &&
            pg.odd.length < 12 &&
            !tempoNote(mask(g.polys, g.b))
          )
            pg.odd.push({
              p: pg.no,
              x: Math.round((g.b.x0 + g.b.x1) / 2),
              y: Math.round((g.b.y0 + g.b.y1) / 2),
              S: +S.toFixed(2),
              w: +((g.b.x1 - g.b.x0) / S).toFixed(2),
              h: +((g.b.y1 - g.b.y0) / S).toFixed(2),
              u: g.u.codePointAt(0) || 0,
              font: g.font,
              m: hex(mask(g.polys, g.b)),
            });
          if (/[\uE000-\uF8FF]/.test(g.u)) continue;
        }
        if (g.u.trim())
          txt.push({
            u: g.u,
            x: (g.x + g.x1) / 2,
            y: g.b ? (g.b.y0 + g.b.y1) / 2 : g.y - g.size * 0.35,
            x0: g.x,
            x1: g.x1,
            base: g.y,
            size: g.size,
            font: g.font,
          });
      }
      for (const s of sv.rest) {
        const w = (s.b.x1 - s.b.x0) / S,
          h = (s.b.y1 - s.b.y0) / S;
        if (s.stroke) {
          if (w > 0.8 && h < 4) curves.push(s);
          continue;
        }
        // beam: a slab of even thickness
        if (w > 0.55 && s.polys.length === 1) {
          const p = s.polys[0],
            at = f => {
              const x = s.b.x0 + (s.b.x1 - s.b.x0) * f;
              let a = 1e9,
                z = -1e9;
              for (let i = 0; i < p.length; i += 2) {
                const j = (i + 2) % p.length;
                const xa = p[i],
                  xb = p[j];
                if (xa <= x !== xb <= x) {
                  const y = p[i + 1] + ((x - xa) / (xb - xa)) * (p[j + 1] - p[i + 1]);
                  if (y < a) a = y;
                  if (y > z) z = y;
                }
              }
              return [a, z];
            };
          const q = [at(0.12), at(0.5), at(0.88)],
            th = q.map(r => (r[1] - r[0]) / S),
            c = q.map(r => (r[0] + r[1]) / 2);
          if (
            Math.min(...th) > 0.25 &&
            Math.max(...th) < 0.85 &&
            Math.max(...th) - Math.min(...th) < 0.12 &&
            Math.abs(c[1] - (c[0] + c[2]) / 2) < 0.1 * S
          ) {
            const sl = (c[2] - c[0]) / (0.76 * (s.b.x1 - s.b.x0));
            beams.push({
              x0: s.b.x0,
              x1: s.b.x1,
              y: x => c[1] + (x - (s.b.x0 + s.b.x1) / 2) * sl,
              th: th[1],
            });
            const my = c[1];
            if (
              w > 1.45 ||
              sv.V.some(
                v =>
                  v.y1 - v.y0 > S * 1.5 &&
                  (Math.abs(v.x - s.b.x0) < S * 0.25 || Math.abs(v.x - s.b.x1) < S * 0.25) &&
                  my > v.y0 - S * 0.5 &&
                  my < v.y1 + S * 0.5,
              )
            )
              continue;
          }
        }
        const c = known(s, S);
        if (c && c.s > 0.62 && !(/restRect/.test(c.c) && w < 0.9)) {
          put(c, s.b);
          continue;
        }
        if (s.curved && w > 0.8) curves.push(s);
      }
      for (const l of sv.H)
        if (l.w > S * 0.3 && l.x1 - l.x0 > S * 0.55)
          beams.push({ x0: l.x0, x1: l.x1, y: () => l.y, th: l.w / S });
      /* hairpins: two slanted lines that meet, or nearly meet, at one end */
      const used = new Set(),
        D = pg.diag.slice().sort((a, b) => a.x0 - b.x0);
      D.forEach((a, i) => {
        if (used.has(a)) return;
        for (let j = i + 1; j < D.length; j++) {
          const b = D[j];
          if (used.has(b) || Math.abs(a.x0 - b.x0) > S * 0.6 || Math.abs(a.x1 - b.x1) > S * 0.6) continue;
          const g0 = Math.abs(a.y0 - b.y0) / S,
            g1 = Math.abs(a.y1 - b.y1) / S;
          if (Math.max(g0, g1) > 3.2 || Math.max(g0, g1) < 0.3 || Math.abs(g0 - g1) < 0.2) continue;
          used.add(a).add(b);
          hair.push({ x0: a.x0, x1: a.x1, y: (a.y0 + b.y0 + a.y1 + b.y1) / 4, t: g1 > g0 ? '<' : '>' });
          break;
        }
      });
      words = marks(txt, pg.glyphs, S);
      for (const l of lines(txt))
        if (/^8 ?(va|vb|ve|basso?)?\b/i.test(l.s) && l.s.length < 9)
          octs.push({ x0: l.x, x1: l.x1, y: l.y - l.size * 0.3, s: l.s });
      /* 8va / 8vb: how far the dashed line runs */
      for (const o of octs) {
        let end = o.x1;
        const seg = [...pg.hl, ...sv.H]
          .filter(h => Math.abs(h.y - o.y) < S * 1.1 && h.x1 > o.x1 - S)
          .sort((a, b) => a.x0 - b.x0);
        for (const h of seg) if (h.x0 < end + S * 2.4 && h.x1 > end) end = h.x1;
        o.end = end;
        o.line = end > o.x1 + S;
      }
      /* which staff owns a mark that sits between two lines: dynamics hang under a staff, tempo words stand over one */
      // a cross is a drum note on a percussion staff and a double sharp anywhere else
      for (const q of sym)
        if (opt.perc ? q.c === 'dsharp' : q.c === 'headX') q.c = opt.perc ? 'headX' : 'dsharp';
      const heads0 = sym.filter(q => /^head/.test(q.c));
      for (const q of sym) {
        if (/^x[pmfrsz]+$/.test(q.c)) q.st = under(q.x, q.cy);
        else if (/^x(accent|ten|marc|stac)/.test(q.c) || q.c === 'dot') {
          if (
            q.c === 'dot' &&
            heads0.some(h => q.x > h.b.x1 && q.x - h.b.x1 < S * 2.1 && Math.abs(h.cy - q.cy) < S * 0.75)
          )
            continue;
          let b = null,
            d = (q.c === 'dot' ? 4 : 7) * S;
          for (const h of heads0)
            if (Math.abs(h.x - q.x) < S * 0.7 && Math.abs(h.cy - q.cy) < d) {
              d = Math.abs(h.cy - q.cy);
              b = h;
            }
          if (b) q.st = b.st;
        }
      }
      /* ledger lines, however the program draws them: strokes, thin boxes of any size, or characters of the music font */
      const flat = b => {
        const w = (b.x1 - b.x0) / S,
          h = (b.y1 - b.y0) / S;
        return w > 0.5 && w < 9 && h < 0.4 && w > h * 3;
      };
      ledger = sv.H.filter(l => {
        const w = (l.x1 - l.x0) / S;
        return w > 0.5 && w < 9 && l.w < S * 0.4;
      }).concat(
        [...sv.rest.map(q => q.b), ...pg.glyphs.map(g => g.b)]
          .filter(b => b && flat(b))
          .map(b => ({ x0: b.x0, x1: b.x1, y: (b.y0 + b.y1) / 2, w: b.y1 - b.y0 })),
      );
      (pg.prep = pg.prep || {})[pk] = {
        sym: own(sym),
        txt: own(txt),
        curves: own(curves),
        beams: own(beams),
        small: own(small),
        octs: own(octs),
        hair: own(hair),
        words: own(words),
        ledger,
      };
    } else {
      sym = own(kept.sym);
      txt = own(kept.txt);
      curves = own(kept.curves);
      beams = own(kept.beams);
      small = own(kept.small);
      octs = own(kept.octs);
      hair = own(kept.hair);
      words = own(kept.words);
      ledger = kept.ledger;
    }
    const heads0 = sym.filter(q => /^head/.test(q.c));
    // vertical strokes; join pieces
    const V = sv.V.filter(v => v.y1 - v.y0 > S * 1.2);
    /* the thin strokes standing near the left or right edge of a note, in the order they were drawn */
    const thin = [];
    V.forEach((v, i) => {
      if (!(v.w > S * 0.35)) thin.push({ x: v.x, i, v });
    });
    thin.sort((a, b) => a.x - b.x);
    const from = x => {
      let a = 0,
        z = thin.length;
      while (a < z) {
        const m = (a + z) >> 1;
        if (thin[m].x < x) a = m + 1;
        else z = m;
      }
      return a;
    };
    const beside = (x0, x1) => {
      const r = S * 0.29,
        L = [];
      for (let i = from(x0 - r); i < thin.length && thin[i].x <= x0 + r; i++) L.push(thin[i]);
      for (let i = from(x1 - r); i < thin.length && thin[i].x <= x1 + r; i++)
        if (!L.includes(thin[i])) L.push(thin[i]);
      return L.sort((a, b) => a.i - b.i).map(q => q.v);
    };
    const groups = pg.groups || systems(sv);
    /* a note above or below the staff belongs to it when a ledger line runs through it. Failing that, its stem tells: out there it
     always reaches back to the staff, which the note in a tempo mark or in a line of words does not */
    const hasLedger = (q, s) => {
      const y = q.p < 0 ? s.bot + s.S : s.top - s.S;
      return ledger.some(l => Math.abs(l.y - y) < S * 0.25 && l.x0 < q.x + S * 0.35 && l.x1 > q.x - S * 0.35);
    };
    const reaches = (q, s) =>
      V.some(
        v =>
          v.w <= S * 0.35 &&
          v.y1 - v.y0 > S * 2 &&
          Math.min(Math.abs(v.x - q.b.x0), Math.abs(v.x - q.b.x1)) <= S * 0.28 &&
          (q.p < 0
            ? Math.abs(q.cy - v.y1) < S * 0.7 && v.y0 < s.bot - S * 0.4
            : Math.abs(q.cy - v.y0) < S * 0.7 && v.y1 > s.top + S * 0.4),
      );
    const outside = sym
        .filter(q => /^head/.test(q.c) && q.st)
        .map(q => {
          const p = (q.st.bot - q.cy) / (q.st.S / 2);
          return { q: { p, b: q.b, x: q.x }, s: q.st, p };
        })
        .filter(o => (o.p <= -1.6 && o.p > -7) || (o.p >= 9.6 && o.p < 15)),
      bare = !pg.seen && outside.length > 1 && !outside.some(o => hasLedger(o.q, o.s));
    const parts = Math.max(...groups.map(g => g.s.length));
    const bars = [],
      out = { staves: ST.length, parts, bars, texts: txt, S, unknown: 0, sys: [], codas: [] };
    groups.forEach((g, gi) => {
      const k = opt.choose ? opt.choose(g, gi) : Math.min(opt.part || 0, g.s.length - 1);
      if (k === null) return;
      if (k >= 0) {
        readStaff(g.s[k], g.s);
        return;
      }
      // this part is left out of the system because it rests: keep the bars, as rests
      const from = bars.length,
        keep = { clef: state.clef, key: state.key, open: null, dangle: 0, hair: null };
      readStaff(g.s[0], g.s);
      Object.assign(state, keep);
      for (let i = from; i < bars.length; i++) {
        const b = bars[i];
        b.key = state.key;
        b.clef = state.clef || 'G';
        b.notes = [{ r: 1, b: 1, full: 1, dots: 0, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }];
        b.absent = 1;
      }
    });
    return out;

    /* the bracket of a first or second ending that a number belongs to. A bracket starts at its own hook: the line above can
     run on from the bracket before it */
    function hooks(y) {
      return V.filter(v => Math.abs(v.y0 - y) < S * 0.45 && v.y1 - v.y0 > S * 0.6 && v.y1 - v.y0 < S * 3.2);
    }
    /* "2.", "1. 2." or "1.–3.": the times on which an ending is played. A number of two figures is something else, such as a rest of 12 bars */
    function times(t) {
      let e = t,
        str = t.u;
      const row = txt
        .filter(
          q =>
            q !== t &&
            q.x0 > t.x0 &&
            Math.abs((q.base ?? q.y) - (t.base ?? t.y)) < S * 0.7 &&
            /^[\d.,\-–—&+\s]+$/.test(q.u),
        )
        .sort((a, b) => a.x0 - b.x0);
      for (const q of row) {
        if (q.x0 - e.x1 > S * 1.5) break;
        str += (q.x0 - e.x1 > S * 0.45 ? ' ' : '') + q.u;
        e = q;
      }
      if (/\d\d/.test(str.replace(/\s+(?=\d)/g, ' ')) && !/[.,\-–—&+\s]/.test(str.trim().slice(1, -1)))
        return null;
      const p = str.match(/\d|[\-–—]/g) || [],
        L = [];
      for (let i = 0; i < p.length; i++) {
        if (/\d/.test(p[i])) {
          const v = +p[i];
          if (!v) return null;
          if (L.length && v <= L[L.length - 1]) break;
          if (i > 1 && /[\-–—]/.test(p[i - 1])) for (let q = L[L.length - 1] + 1; q < v; q++) L.push(q);
          L.push(v);
        }
      }
      return L.length ? L : null;
    }
    function bracket(t) {
      if (!/^[1-9]/.test(t.u)) return null;
      let best = null;
      for (const h of sv.H) {
        if (
          !(
            h.y < t.y &&
            h.y > t.y - S * 2.6 &&
            h.x0 <= t.x0 + S * 0.4 &&
            h.x1 > t.x1 &&
            h.x1 - h.x0 > S * 2
          ) ||
          ST.some(q => h.y > q.top - S * 0.5 && h.y < q.bot + S * 0.5)
        )
          continue;
        const k = hooks(h.y)
            .filter(v => v.x <= t.x0 + S * 0.4 && v.x > t.x0 - S * 2)
            .sort((a, b) => b.x - a.x)[0],
          x0 = k ? k.x : h.x0 > t.x0 - S * 2 && /^[12]/.test(t.u) ? h.x0 : null;
        if (x0 !== null && (!best || h.y > best.y)) best = { y: h.y, x0, x1: h.x1, n: +t.u[0], t };
      }
      if (best) {
        const L = times(t);
        if (!L) return null;
        best.n = L[0];
        if (L.length > 1) best.vs = L;
      }
      return best &&
        !txt.some(q => q !== t && /\d/.test(q.u) && Math.abs(q.y - t.y) < S && Math.abs(q.x - t.x) < S * 1.6)
        ? best
        : null;
    }
    function higher(h, st) {
      return h.y < st.top - S * 0.8 && h.y > st.top - S * 10;
    }
    function brackets(st) {
      const L = txt
        .filter(
          t =>
            t.y < st.top - S * 0.3 &&
            t.y > st.top - S * 9 &&
            !ST.some(q => q !== st && q.bot > t.y && q.top < st.top && q.x1 > t.x0 && q.x0 < t.x0),
        )
        .map(bracket)
        .filter(Boolean)
        .sort((a, b) => a.x0 - b.x0);
      L.forEach((b, i) => {
        const n = L[i + 1];
        if (n && n.x0 < b.x1) b.x1 = n.x0;
        const k = hooks(b.y)
          .filter(v => v.x > b.t.x1 + S && v.x < b.x1 - S * 0.3)
          .sort((a, b) => a.x - b.x)[0];
        if (k) b.x1 = k.x;
      });
      return L;
    }

    function readStaff(s, group) {
      s_ = s;
      const my = sym.filter(q => q.st === s).sort((a, b) => a.x - b.x),
        P = y => (s.bot - y) / (s.S / 2);
      const isHead = q => /^head/.test(q.c),
        low = opt.voice === 'lo',
        DIR = q => (!q.stem ? 0 : Math.abs(q.cy - q.stem.y1) < Math.abs(q.cy - q.stem.y0) ? 1 : -1);
      let heads = my.filter(isHead);
      // small (grace / cue) heads and heads floating without ledger lines are not part of the line
      const hw = heads
          .filter(q => q.c === 'headBlack' || q.c === 'headHalf')
          .map(q => q.b.x1 - q.b.x0)
          .sort((a, b) => a - b),
        med = hw[Math.floor(hw.length * 0.6)] || S * 1.2;
      heads = heads.filter(q => {
        if (q.b.x1 - q.b.x0 < med * 0.82) return false;
        q.p = Math.round(P(q.cy));
        if (Math.abs(P(q.cy) - q.p) > 0.42) return false;
        if (
          (q.p <= -2 || q.p >= 10) &&
          !hasLedger(q, s) &&
          !reaches(q, s) &&
          !(bare && q.c === 'headWhole' && q.p > -7 && q.p < 15)
        )
          return false;
        return true;
      });
      const shut = my.filter(q => isHead(q) && !heads.includes(q));
      // stems
      for (const q of heads) {
        let b = null;
        for (const v of beside(q.b.x0, q.b.x1)) {
          const d = Math.min(Math.abs(v.x - q.b.x0), Math.abs(v.x - q.b.x1));
          if (d > S * 0.28) continue;
          if (q.cy < v.y0 - S * 0.7 || q.cy > v.y1 + S * 0.7 || v.y1 - v.y0 < S * 1.5) continue;
          let e = Math.min(Math.abs(q.cy - v.y0), Math.abs(q.cy - v.y1));
          /* a stem that goes up stands at the right of its note, one that goes down at the left. The stem on the other side is
             the next note's, when the two are printed close together */
          const up = q.cy - v.y0 > v.y1 - q.cy;
          if (up !== Math.abs(v.x - q.b.x1) < Math.abs(v.x - q.b.x0)) e += S * 3;
          if (!b || e < b.e) b = { v, d, e };
        }
        if (b && q.c !== 'headWhole')
          q.stem = (
            heads.find(
              h =>
                h !== q &&
                h.stem &&
                Math.abs(h.stem.x - b.v.x) < S * 0.12 &&
                Math.abs(h.stem.y0 - b.v.y0) < S * 0.12 &&
                Math.abs(h.stem.y1 - b.v.y1) < S * 0.12,
            ) || { stem: b.v }
          ).stem;
      }
      /* two players on one staff, their notes one over the other and touching: the upper note has the stem that goes up, the lower one
         the stem that goes down, even where the two stems seem to run through both notes */
      for (const a of heads)
        for (const z of heads) {
          if (a.cy >= z.cy || Math.abs(a.x - z.x) > S * 0.4 || z.cy - a.cy > S * 1.8) continue;
          if (a.c === 'headWhole' || z.c === 'headWhole') continue;
          if (
            heads.some(
              h => h !== a && h !== z && Math.abs(h.x - a.x) < S * 0.6 && Math.abs(h.cy - a.cy) < S * 4,
            )
          )
            continue;
          const at = beside(Math.min(a.b.x0, z.b.x0), Math.max(a.b.x1, z.b.x1)),
            R = at.find(
              v =>
                Math.abs(v.x - a.b.x1) < S * 0.28 &&
                a.cy - v.y0 > S * 1.8 &&
                v.y1 > a.cy - S * 0.7 &&
                v.y1 < z.cy + S * 0.8,
            ),
            L = at.find(
              v =>
                Math.abs(v.x - z.b.x0) < S * 0.28 &&
                v.y1 - z.cy > S * 1.8 &&
                v.y0 < z.cy + S * 0.7 &&
                v.y0 > a.cy - S * 0.8,
            );
          if (R && L && R !== L) {
            a.stem = R;
            z.stem = L;
          }
        }
      // barlines
      const lines = V.filter(
        v =>
          v.y0 <= s.top + S * 0.2 &&
          v.y1 >= s.bot - S * 0.2 &&
          v.x > s.x0 + S &&
          v.x < s.x1 + S * 0.5 &&
          !heads.some(
            q =>
              q.stem === v ||
              (q.stem && Math.abs(q.stem.x - v.x) < S * 0.15 && q.stem.y0 < v.y1 && q.stem.y1 > v.y0),
          ) &&
          // the stem of a note that was left out is still a stem, not a barline
          !shut.some(
            q =>
              Math.min(Math.abs(v.x - q.b.x0), Math.abs(v.x - q.b.x1)) < S * 0.2 &&
              Math.min(Math.abs(q.cy - v.y0), Math.abs(q.cy - v.y1)) < S * 0.6 &&
              (v.y0 < s.top - S * 0.4 || v.y1 > s.bot + S * 0.4),
          ),
      );
      lines.sort((a, b) => a.x - b.x);
      const bl = [];
      for (const v of lines) {
        const L = bl[bl.length - 1];
        if (L && v.x - L.x1 < S * 1.1) {
          L.x1 = v.x;
          L.n++;
          L.thick = L.thick || v.w > S * 0.3;
        } else bl.push({ x0: v.x, x1: v.x, n: 1, thick: v.w > S * 0.3 });
      }
      const dots = my.filter(q => q.c === 'dot'),
        usedDots = new Set();
      for (const L of bl) {
        const side = (a, b) => {
          const d = dots.filter(
            q => q.x > a && q.x < b && Math.abs(P(q.cy) - 4) < 1.6 && Math.abs(P(q.cy) - 4) > 0.5,
          );
          if (d.some(q => P(q.cy) > 4) && d.some(q => P(q.cy) < 4)) {
            d.forEach(q => usedDots.add(q));
            return true;
          }
          return false;
        };
        if (L.n > 1 || L.thick) {
          const w = S * (pg.seen ? 1.7 : 1.3);
          L.end = side(L.x0 - w, L.x0);
          L.start = side(L.x1, L.x1 + w);
        }
      }
      const clefs = my.filter(q => /Clef/.test(q.c) && q.p > -1 && q.p < 9);
      const rests = my.filter(q => /^rest/.test(q.c) && P(q.cy) > -1 && P(q.cy) < 9);
      /* a rest between the notes of a beam can be printed above or below the staff. Another player's rest can stand there too, so
         these are only looked at when the bar is read, and taken when the bar needs them */
      const outer = my.filter(
        q =>
          /^rest(Q|8|16|32|64)$/.test(q.c) &&
          !rests.includes(q) &&
          P(q.cy) > -8 &&
          P(q.cy) < 16 &&
          !heads.some(h => Math.abs(h.x - q.x) < S * 1.1) &&
          !rests.some(h => Math.abs(h.x - q.x) < S * 1.1),
      );
      const accs = my
        .filter(q => /^(sharp|flat|natural|dsharp|dflat)$/.test(q.c))
        .map(q => Object.assign(q, { p: Math.round(q.p) }));
      const ts = my.filter(q => /^ts/.test(q.c) && P(q.cy) > 0 && P(q.cy) < 8),
        tcom = my.filter(q => /^time(C|Cut)$/.test(q.c) && Math.abs(P(q.cy) - 4) < 1.2);
      if (!heads.length && !rests.length && !clefs.length) return;
      // flags
      const flags = sym.filter(q => /^flag/.test(q.c));
      const SPL = opt.voice === 'v1' || opt.voice === 'v2';
      // chords: one event per stem / x position, highest note kept
      const ev = [],
        twins = [];
      if (SPL)
        for (const q of heads) {
          if (!q.stem) continue;
          const d = DIR(q),
            v = V.find(
              v =>
                v !== q.stem &&
                v.w <= S * 0.35 &&
                v.y1 - v.y0 > S * 1.5 &&
                Math.min(Math.abs(v.x - q.b.x0), Math.abs(v.x - q.b.x1)) < S * 0.28 &&
                Math.abs(v.x - q.stem.x) > S * 0.5 &&
                Math.abs(q.cy - (d > 0 ? v.y0 : v.y1)) < S * 0.6,
            );
          if (v) twins.push(Object.assign({}, q, { stem: v, twin: q }));
        }
      for (const q of heads.concat(twins).sort((a, b) => a.x - b.x)) {
        const e = ev.find(
          e =>
            (q.stem &&
              e.stem === q.stem &&
              /* the same note twice, side by side, is two notes */
              !e.all.some(a => a.p === q.p && Math.abs(a.x - q.x) > S * 0.8)) ||
            (Math.abs(e.x - q.x) < S * 0.45 &&
              (!q.stem || !e.stem || DIR(q) === e.dir) &&
              (q.c === 'headWhole') === (e.h.c === 'headWhole')),
        );
        if (e) {
          e.chord = true;
          e.all.push(q);
          if (low ? q.p < e.h.p : q.p > e.h.p) {
            e.h = q;
          }
          if (q.stem && !e.stem) e.stem = q.stem;
        } else ev.push({ x: q.x, h: q, stem: q.stem, dir: DIR(q), all: [q] });
      }
      const notes = [];
      for (const e of ev) {
        const q = e.h;
        let b = 4,
          warn = false;
        if (q.c === 'headWhole') b = 1;
        else if (q.c === 'headHalf') b = e.stem ? 2 : 1;
        else {
          if (!e.stem) warn = true;
          else {
            const v = e.stem;
            let n = 0;
            const lev = [];
            for (const m of beams) {
              if (m.x0 - S * 0.3 > v.x || m.x1 + S * 0.3 < v.x) continue;
              /* a short piece of a beam belongs to one stem, the one that it touches, not to a near neighbour too */
              if (m.x1 - m.x0 < S * 1.15) {
                const far = x => Math.min(Math.abs(x - m.x0), Math.abs(x - m.x1)),
                  d = far(v.x);
                if (
                  d > S * 0.1 &&
                  ev.some(
                    o =>
                      o.stem &&
                      o.stem !== v &&
                      o.stem.y0 < m.y(v.x) + S * 0.5 &&
                      o.stem.y1 > m.y(v.x) - S * 0.5 &&
                      far(o.stem.x) < d - S * 0.08,
                  )
                )
                  continue;
              }
              if (
                m.x1 - m.x0 < S * 3.4 &&
                m.x1 - m.x0 > S * 1.35 &&
                Math.abs((m.x0 + m.x1) / 2 - (q.b.x0 + q.b.x1) / 2) < S * 0.3 &&
                (k => k > 0.85 && Math.abs(k - Math.round(k)) < 0.15)(
                  Math.max(s.top - m.y(v.x), m.y(v.x) - s.bot) / S,
                ) &&
                Math.abs(m.y(m.x0) - m.y(m.x1)) < S * 0.06 &&
                ledger.some(l => Math.abs(l.y - m.y(v.x)) < S * 0.2 && Math.abs(l.x0 - m.x0) < S * 0.2)
              )
                continue;
              const y = m.y(v.x);
              if (
                y < v.y0 - S * 0.5 ||
                y > v.y1 + S * 0.5 ||
                Math.abs(y - q.cy) < S * 0.8 ||
                lev.some(k => Math.abs(k - y) < S * 0.45)
              )
                continue;
              /* a beam drawn in pieces, one from note to note, counts once */ lev.push(y);
              n++;
            }
            if (!n)
              for (const f of flags)
                if (Math.abs(f.b.x0 - v.x) < S * 0.4 && f.cy > v.y0 - S && f.cy < v.y1 + S * 1.2)
                  n = Math.max(n, +f.c.slice(4, 5));
            b = 4 << Math.min(n, 4);
          }
        }
        notes.push({
          kind: 'n',
          x: q.x,
          x0: Math.min(...e.all.map(a => a.b.x0)),
          x1: Math.max(...e.all.map(a => a.b.x1)),
          y: q.cy,
          p: q.p,
          b,
          h: q,
          stem: e.stem,
          dir: e.dir,
          warn,
          ys: e.all.map(a => a.cy),
          heads: e.all,
        });
      }
      for (const r of rests.concat(outer)) {
        let b = { restQ: 4, rest8: 8, rest16: 16, rest32: 32, rest64: 64 }[r.c];
        if (r.c === 'restRect') {
          const p = P(r.cy);
          if (p < 3.4 || p > 6.4) {
            if (!(SPL || opt.perc) || p < -5 || p > 14) continue;
            const off = y => {
              const v = P(y) / 2;
              return Math.abs(v - Math.round(v));
            };
            b = off(r.b.y0) < off(r.b.y1) ? 1 : 2;
          } else b = p > 5 ? 1 : 2;
        }
        notes.push({
          kind: 'r',
          dir: P(r.cy) > 6.2 ? 1 : P(r.cy) < 1.8 ? -1 : 0,
          x: r.x,
          x0: r.b.x0,
          x1: r.b.x1,
          y: r.cy,
          b,
          ...(outer.includes(r) ? { outer: 1 } : {}),
        });
      }
      notes.sort((a, b) => a.x - b.x);
      // dots
      for (const d of dots) {
        if (
          usedDots.has(d) ||
          heads.some(q => Math.abs(q.x - d.x) < S * 0.4 && Math.abs(q.cy - d.cy) < S * 5)
        )
          continue;
        let b = null;
        for (const n of notes) {
          const dx = d.x - n.x1;
          if (dx < S * 0.05 || dx > S * 2.1) continue;
          const dy = n.kind === 'n' ? Math.min(...n.ys.map(y => Math.abs(d.cy - y))) : Math.abs(d.cy - n.y);
          if (dy > S * (n.kind === 'r' ? 1 : 0.75)) continue;
          if (!b || dx < b.dx) b = { n, dx };
        }
        if (b) (b.n.dl = b.n.dl || []).push(d.x);
      }
      for (const n of notes) {
        n.dots = 0;
        if (n.dl) {
          n.dl.sort((a, b) => a - b);
          n.dots = 1;
          for (let i = 1; i < n.dl.length; i++)
            if (n.dl[i] - n.dl[i - 1] > S * 0.25) {
              n.dots = 2;
              break;
            }
        }
      }
      if (twins.length)
        for (const t of twins) {
          const A = notes.find(n => n.heads && n.heads.includes(t)),
            B = notes.find(n => n.heads && n.heads.includes(t.twin));
          if (A && B && A.b === B.b) A.dots = B.dots = Math.max(A.dots, B.dots);
        }
      // accidentals
      const loose = [];
      for (const a of accs.sort((p, q) => q.b.x0 - p.b.x0)) {
        let b = null;
        for (const n of notes) {
          if (n.kind !== 'n') continue;
          const gap = n.x0 - a.b.x1;
          if (
            gap < -S * 0.1 ||
            gap >
              S *
                (SPL &&
                (n.heads.length > 1 ||
                  loose.some(
                    q =>
                      q !== a && q.b.x0 > a.b.x0 && q.b.x1 < n.x0 + S * 0.1 && Math.abs(q.cy - a.cy) < S * 3,
                  ))
                  ? 2.6
                  : 1.1)
          )
            continue;
          if (SPL ? !n.heads.some(q => q.p === a.p) : n.p !== a.p) continue;
          if (!b || gap < b.gap) b = { n, gap };
        }
        a.near = b;
        loose.push(a);
      }
      loose.sort((p, q) => p.x - q.x);
      // header / key areas: tokens before the first note of a region
      if (!state.clef) {
        if (clefs.length) setClef(clefs[0]);
        else state.clef = 'G';
      }
      const edges = [s.x0, ...bl.map(L => (L.x0 + L.x1) / 2), s.x1 + S],
        lineStart = bars.length;
      let ci = 0;
      const sysId = state.sys++;
      let pend = false;
      for (let i = 0; i + 1 < edges.length; i++) {
        const a = edges[i],
          z = edges[i + 1];
        if (z - a < S * 0.6) {
          if (i > 0 && bl[i - 1] && bl[i - 1].start) pend = true;
          continue;
        }
        const raw = notes.filter(n => n.x > a && n.x < z && !n.outer),
          far = SPL ? [] : notes.filter(n => n.x > a && n.x < z && n.outer);
        let N = opt.perc ? raw : SPL ? split(raw, a, z) : voices(raw);
        const first = raw.length ? raw[0].x0 : z,
          F0 = raw.filter(n => n.x - raw[0].x < S * 1.4);
        let both = false;
        if (raw.some(n => n.kind === 'n')) {
          state.nb = (state.nb || 0) + 1;
          const C = columns(raw).filter(c => c.some(n => n.kind === 'n'));
          if (C.filter(c => c.length > 1 || c[0].heads.length > 1).length >= C.length * 0.45) {
            state.tb = (state.tb || 0) + 1;
            both = true;
          }
        }
        while (ci < clefs.length && clefs[ci].x < first) {
          setClef(clefs[ci]);
          ci++;
        }
        let ka = loose.filter(q => q.x > a && q.x < first),
          hasClef = clefs.some(c => c.x > a && c.x < first);
        // is the last sign glued to the first note?
        const K = [];
        for (const q of ka) {
          if (
            q.near &&
            (SPL ? F0.includes(q.near.n) : q.near.n === N[0]) &&
            q.near.gap < S * 0.7 &&
            !(ka.length > 1 && keyRun(ka) === ka.length && q.near.gap > S * 0.55)
          )
            continue;
          if (/^(sharp|flat)$/.test(q.c)) K.push(q);
          else if (q.c === 'natural') q.key = true;
        }
        const n = keyRun(K);
        if (n > 0) {
          K.slice(0, n).forEach(q => (q.key = true));
          state.key = K[0].c === 'sharp' ? n : -n;
        } else if (hasClef && i === 0) state.key = ka.some(q => q.key) ? 0 : 0;
        else if (ka.some(q => q.key)) state.key = 0;
        const tt = ts.filter(q => q.x > a && q.x < first + S * 0.1);
        if (tt.length >= 2) {
          const up = tt.filter(q => P(q.cy) > 4),
            dn = tt.filter(q => P(q.cy) < 4);
          const num = l => +l.map(q => q.c.slice(2)).join('');
          const A = num(up),
            B = num(dn);
          if (A && [1, 2, 4, 8, 16].includes(B)) state.time = [A, B];
        }
        const tc = tcom.find(q => q.x > a && q.x < first + S * 0.1);
        if (tc) state.time = tc.c === 'timeC' ? [4, 4] : [2, 2];
        if (far.length && N.length && !(N.length === 1 && N[0].b === 1)) {
          const len = n => (96 / n.b) * (2 - Math.pow(0.5, n.dots)),
            sum = l => l.reduce((t, n) => t + len(n), 0),
            L = (state.time[0] * 96) / state.time[1],
            had = sum(N),
            over = n =>
              beams.find(
                m => m.x1 - m.x0 > S * 1.5 && m.x0 < n.x && m.x1 > n.x && Math.abs(m.y(n.x) - n.y) < S * 9,
              ),
            /* a 3 at the middle of the beam: the group can look full without its rest */
            group = m =>
              m &&
              txt.some(
                t =>
                  /^[3-9]$/.test(t.u) &&
                  Math.abs(t.x - (m.x0 + m.x1) / 2) < S * 1.6 &&
                  Math.abs(t.y - m.y(t.x)) < S * 5 &&
                  (t.y < s.top || t.y > s.bot || !t.music),
              ),
            one = !N.some(n => N.some(q => n.dir * q.dir < 0 && Math.abs(n.x - q.x) < S * 1.1));
          const take =
            had < L - 0.01 && Math.abs(had + sum(far) - L) < 0.01
              ? far
              : one
                ? far.filter(n => over(n) && (had < L - 0.01 || group(over(n))))
                : [];
          if (take.length) N = N.concat(take).sort((p, q) => p.x - q.x);
        }
        /* a dot of the repeat sign that stands right beside the last note is not the note's own: the bar is full without it */
        {
          const e = N[N.length - 1],
            len = n => (96 / n.b) * (2 - Math.pow(0.5, n.dots));
          if (e && e.kind === 'n' && e.dots === 1 && e.dl && z - Math.max(...e.dl) < S * 1.9) {
            const L = (state.time[0] * 96) / state.time[1],
              had = N.reduce((t, n) => t + len(n), 0);
            if (had > L + 0.01 && Math.abs(had - 48 / e.b - L) < 0.01) e.dots = 0;
          }
        }
        /* two singers with rhythms of their own seldom sound together, but their notes fill the bar twice over */
        if (
          !both &&
          raw.some(n => n.kind === 'n') &&
          raw.reduce((q, n) => q + (96 / n.b) * (2 - Math.pow(0.5, n.dots)), 0) >=
            ((state.time[0] * 96) / state.time[1]) * 1.8
        )
          state.tb = (state.tb || 0) + 1;
        const startRep = pend || (i > 0 && bl[i - 1] && bl[i - 1].start);
        pend = false;
        const mr =
          !N.length &&
          beams.find(
            m =>
              m.x0 > a &&
              m.x1 < z &&
              m.x1 - m.x0 > S * 2 &&
              Math.abs(P(m.y((m.x0 + m.x1) / 2)) - 4) < 0.8 &&
              !V.some(
                v =>
                  v.y1 - v.y0 > S * 2.6 &&
                  v.y0 < s.bot &&
                  v.y1 > s.top &&
                  v.x > m.x0 - 1 &&
                  v.x < m.x1 + 1 &&
                  !lines.includes(v),
              ),
          );
        const rBar = N.length === 1 && N[0].kind === 'r' && N[0].b === 1;
        if (!N.length && !mr) {
          if (startRep) pend = true;
          continue;
        }
        const base = () => ({
          time: state.time.slice(),
          key: state.key,
          clef: state.clef,
          notes: [],
          page: pg.no,
          x0: a,
          x1: z,
          y0: s.top,
          y1: s.bot,
          S,
          sys: sysId,
        });
        let count = 1;
        if (mr || rBar) {
          const c = (a + z) / 2,
            dg = txt
              .filter(
                t =>
                  /^\d$/.test(t.u) &&
                  Math.abs(t.x - (mr ? (mr.x0 + mr.x1) / 2 : N[0].x)) < S * 2.2 &&
                  t.y < s.top + S * 0.2 &&
                  t.y > s.top - S * 4.5 &&
                  !bracket(t) &&
                  (t.music ||
                    (mr &&
                      !txt.some(
                        e => e.u === '=' && Math.abs(e.y - t.y) < S * 2 && Math.abs(e.x - t.x) < S * 8,
                      ))),
              )
              .sort((p, q) => p.x - q.x);
          const v = +dg.map(t => t.u).join('');
          if (v > 1 && v < 200) count = v;
        }
        if (mr || rBar) {
          for (let k = 0; k < count; k++) {
            const B = base();
            B.notes.push({ r: 1, b: 1, full: 1, dots: 0, x: (a + z) / 2, y: (s.top + s.bot) / 2 });
            if (k === 0 && startRep) B.rs = 1;
            if (k === count - 1 && bl[i] && bl[i].end) B.re = 1;
            bars.push(B);
          }
          continue;
        }
        const B = base();
        if (startRep) B.rs = 1;
        if (bl[i] && bl[i].end) B.re = 1;
        if (opt.perc) {
          B.clef = 'P';
          B.key = 0;
          const L = (state.time[0] * 96) / state.time[1],
            len = n => (96 / n.b) * (2 - Math.pow(0.5, n.dots)) * (tri.get(n) || 1),
            tri = new Map();
          for (const t of txt)
            if (t.u === '3' && t.x > a && t.x < z && t.y > s.top - S * 8 && t.y < s.bot + S * 7)
              for (const l of [N.filter(n => n.dir >= 0), N.filter(n => n.dir <= 0)]) {
                let i = 0;
                for (; i + 2 < l.length; i++)
                  if (
                    l[i].b === l[i + 2].b &&
                    l[i].b === l[i + 1].b &&
                    l[i].b > 2 &&
                    Math.abs((l[i].x + l[i + 2].x) / 2 - t.x) < S * 1.4
                  ) {
                    for (let k = 0; k < 3; k++) tri.set(l[i + k], 2 / 3);
                    break;
                  }
              }
          // hands and feet: two lines of notes that share the bar
          const fr = [0, 0],
            ev = [];
          for (const c of columns(N)) {
            const two = c.length > 1,
              t = Math.min(fr[0], fr[1]);
            const e = { t, h: [], x: c[0].x, y: c[0].y, x0: c[0].x0, x1: c[0].x1 };
            c.forEach(n => {
              if (n.heads) for (const h of n.heads) e.h.push([Math.round(h.p), h.c === 'headX' ? 1 : 0]);
              const w = n.dir > 0 || (!n.dir && (!two || c.find(q => q !== n).dir < 0)) ? 0 : 1;
              if (two) fr[w] = t + len(n);
              else {
                const free = [fr[0] <= t + 0.01, fr[1] <= t + 0.01],
                  solo = !N.some(q => q.dir * n.dir < 0);
                if (solo || !n.dir || n.kind === 'r') {
                  if (free[0]) fr[0] = t + len(n);
                  if (free[1]) fr[1] = t + len(n);
                } else if (free[w] && free[1 - w]) {
                  fr[w] = t + len(n);
                  fr[1 - w] = t + len(n);
                } else fr[free[w] ? w : 1 - w] = t + len(n);
              }
            });
            ev.push(e);
          }
          const sum = Math.max(fr[0], fr[1]);
          B.notes = root.Music.strokes(ev, Math.abs(sum - L) < 0.01 || sum > L || sum <= 0 ? L : sum);
          if (sum > L + 0.5) B.notes.forEach(n => (n.warn = 1));
          Object.defineProperty(B, 'st', { value: s, enumerable: false });
          bars.push(B);
          continue;
        }
        let localClef = state.clef;
        for (const n of N) {
          while (ci < clefs.length && clefs[ci].x < n.x) {
            setClef(clefs[ci]);
            localClef = state.clef;
            ci++;
          }
          const o = { b: n.b, dots: n.dots, x: n.x, y: n.y, x0: n.x0, x1: n.x1 };
          if (n.warn) o.warn = 1;
          if (n.kind === 'r') o.r = 1;
          else {
            const d = clefBase[localClef] + n.p;
            o.s = LET[d % 7];
            o.o = Math.floor(d / 7);
            o.p = n.p;
            const ac =
              loose
                .filter(q => !q.key && q.near && q.near.n === (n.src || n) && (!SPL || q.p === n.p))
                .sort((p, q) => p.near.gap - q.near.gap)[0] ||
              (SPL &&
                !B.notes.some(m => m.p === n.p && m.acc !== undefined) &&
                loose.filter(q => !q.key && q.near && q.p === n.p && q.x > a && q.x < n.x - S * 2).pop());
            if (ac) o.acc = { sharp: 1, flat: -1, natural: 0, dsharp: 2, dflat: -2 }[ac.c];
            /* from a photo or scan: a faint head, one between line and space, or a faint accidental is worth a second look */
            if (pg.seen && n.h && (n.h.s < 0.55 || n.h.off > 0.37 || (ac && ac.s < 0.55))) o.un = 1;
            if (n.stem) {
              o.sy0 = n.stem.y0;
              o.sy1 = n.stem.y1;
              Object.defineProperty(o, 'sx', { value: n.stem.x, enumerable: false });
            }
          }
          B.notes.push(o);
        }
        Object.defineProperty(B, 'st', { value: s, enumerable: false });
        tuplets(B, a, z);
        if (pg.seen) unmarked(B);
        bars.push(B);
      }
      // ties
      const flat = [];
      for (let i = lineStart; i < bars.length; i++) for (const n of bars[i].notes) flat.push(n);
      if (opt.perc) curves.length = 0;
      const ends = curves
        .map(c => {
          const p = c.polys[0];
          let l = 0,
            r = 0;
          for (let i = 0; i < p.length; i += 2) {
            if (p[i] < p[l]) l = i;
            if (p[i] > p[r]) r = i;
          }
          return { lx: p[l], ly: p[l + 1], rx: p[r], ry: p[r + 1] };
        })
        .filter(
          (e, i, a) =>
            !a
              .slice(0, i)
              .some(
                q =>
                  Math.abs(q.lx - e.lx) < S * 0.5 &&
                  Math.abs(q.rx - e.rx) < S * 0.5 &&
                  Math.abs(q.ly - e.ly) < S * 0.5,
              ),
        )
        .filter(
          e => e.lx > s.x0 - S * 2 && e.rx < s.x1 + S * 3 && e.ry > s.top - 8 * S && e.ry < s.bot + 8 * S,
        );
      const okL = (e, n) => Math.abs(e.lx - n.x) < S * 1.5 && Math.abs(e.ly - n.y) < S * 1.7,
        okR = (e, n) => Math.abs(e.rx - n.x) < S * 1.5 && Math.abs(e.ry - n.y) < S * 1.7;
      for (let i = 0; i + 1 < flat.length; i++) {
        const a = flat[i],
          b = flat[i + 1];
        if (a.r || b.r || a.s !== b.s || a.o !== b.o || (b.acc !== undefined && b.acc !== a.acc)) continue;
        const e = ends
          .filter(e => !e.tie && okL(e, a) && okR(e, b))
          .sort((p, q) => p.rx - p.lx - (q.rx - q.lx))[0];
        if (e) {
          a.tie = 1;
          e.tie = 1;
        }
      }
      const f0 = flat[0],
        f1 = flat[flat.length - 1];
      if (
        f0 &&
        !f0.r &&
        state.open &&
        state.open.s === f0.s &&
        state.open.o === f0.o &&
        f0.acc === undefined
      ) {
        const e = ends
          .filter(e => !e.tie && okR(e, f0) && e.lx < f0.x - S * 0.5)
          .sort((p, q) => Math.abs(p.ry - f0.y) - Math.abs(q.ry - f0.y))[0];
        if (e) {
          state.open.tie = 1;
          e.tie = 1;
          if (state.dangle) state.dangle--;
        }
      }
      if (state.dangle > 0 && state.open) state.open.ss = (state.open.ss || 0) + state.dangle;
      state.open = null;
      state.dangle = 0;
      const on = flat.filter(n => !n.r);
      if (on.length)
        for (const e of ends) {
          if (e.tie || e.ry > s.bot + 9 * S || e.ly < s.top - 9 * S) continue;
          const nr = x => on.reduce((a, n) => (Math.abs(n.x - x) < Math.abs(a.x - x) ? n : a));
          const a = nr(e.lx),
            b = nr(e.rx);
          const vy = (n, y) => {
            const p = Math.min(n.y, n.sy0 ?? n.y),
              q = Math.max(n.y, n.sy1 ?? n.y);
            return y < p ? p - y : y > q ? y - q : 0;
          };
          const L = Math.abs(a.x - e.lx) < S * 1.9 && vy(a, e.ly) < S * 3.6,
            R = Math.abs(b.x - e.rx) < S * 1.9 && vy(b, e.ry) < S * 3.6;
          if (L && R && a === b) continue;
          if (L && !R && e.rx > f1.x + S * 0.5) {
            if (a === f1) {
              state.open = f1;
              state.dangle++;
            } else a.ss = (a.ss || 0) + 1;
          } else if (!L && R && e.lx < f0.x) b.se = (b.se || 0) + 1;
          else if (L && R) {
            a.ss = (a.ss || 0) + 1;
            b.se = (b.se || 0) + 1;
          }
        }
      if (f1 && !f1.r && !state.open && ends.some(e => !e.tie && okL(e, f1) && e.rx > f1.x1 + S * 0.3))
        state.open = f1;
      expression(s, group, flat, my, lineStart);
      // first / second endings. In a full score they are printed above the top part only, and count for all
      const NL = bars.slice(lineStart);
      let br = brackets(s);
      for (let k = group.indexOf(s) - 1; k >= 0 && !br.length; k--) br = brackets(group[k]);
      /* a bracket that ran off the end of the line above goes on here without a number */
      if (state.volta && NL.length && !(br[0] && br[0].x0 < NL[0].x0 + (NL[0].x1 - NL[0].x0) * 0.5)) {
        const n0 = NL[0].notes[0],
          h = sv.H.find(
            h =>
              !ST.some(q => q.S && h.y > q.top - S * 0.5 && h.y < q.bot + S * 0.5) &&
              (higher(h, s) || higher(h, group[0] || s)) &&
              h.x1 - h.x0 > S * 3 &&
              h.x0 < (n0 && n0.x !== undefined ? n0.x : NL[0].x1) + S &&
              h.x1 > NL[0].x1 - S * 2 &&
              !hooks(h.y).some(v => v.x < h.x0 + S * 0.5) &&
              (hooks(h.y).length || h.x1 > NL[0].x1 - S * 2),
          );
        if (h)
          br.unshift({
            y: h.y,
            x0: h.x0,
            x1: Math.min(h.x1, br[0] ? br[0].x0 : 1e9),
            n: state.volta,
            vs: state.vs,
          });
      }
      state.volta = 0;
      for (const l of br) {
        let last = null;
        for (const b of NL) {
          const ns = b.notes.filter(n => n.x !== undefined && !n.full),
            ov = Math.min(b.x1, l.x1) - Math.max(b.x0, l.x0),
            hit = ns.length
              ? ns.filter(n => n.x > l.x0 - S * 1.2 && n.x < l.x1 + S * 0.3).length > ns.length / 2
              : ov > (b.x1 - b.x0) * 0.4;
          if (hit && ov > S) {
            b.volta = l.n;
            if (l.vs) b.vs = l.vs;
            else delete b.vs;
            last = b;
          }
        }
        if (
          last &&
          last === NL[NL.length - 1] &&
          !last.re &&
          l.x1 > last.x1 - S * 1.2 &&
          !hooks(l.y).some(v => Math.abs(v.x - l.x1) < S * 0.6)
        ) {
          state.volta = l.n;
          state.vs = l.vs;
        }
      }
      const r = v => Math.round(v * 10) / 10,
        lim = s.bot + S * 11,
        obs = [];
      const ob = b => {
        if (b.y1 > s.bot + S * 0.3 && b.y0 < lim && b.x1 - b.x0 < (s.x1 - s.x0) * 0.8)
          obs.push([r(b.x0), r(b.y0), r(b.x1), r(b.y1)]);
      };
      pg.glyphs.forEach(g => {
        if (g.b) ob(g.b);
        else if (g.u.trim()) ob({ x0: g.x, x1: g.x1, y0: g.y - g.size * 0.7, y1: g.y + g.size * 0.2 });
      });
      pg.shapes.forEach(q => ob(q.b));
      pg.vl.forEach(v => {
        if (v.y1 - v.y0 < S * 9) ob({ x0: v.x - 0.3, x1: v.x + 0.3, y0: v.y0, y1: v.y1 });
      });
      ledger.forEach(l => ob({ x0: l.x0, x1: l.x1, y0: l.y - 0.2, y1: l.y + 0.2 }));
      out.sys.push({
        id: sysId,
        page: pg.no,
        x0: s.x0,
        x1: s.x1,
        top: s.top,
        bot: s.bot,
        S,
        obs,
        next: ST.reduce((a, q) => (q.top > s.bot && q.top < a ? q.top : a), 1e9),
        ...(pg.limit ? { lim: pg.limit } : {}),
      });
    }
    function expression(s, group, flat, my, from) {
      if (!flat.length) return;
      const near = (x, l = flat) => l.reduce((a, n) => (Math.abs(n.x - x) < Math.abs(a.x - x) ? n : a)),
        on = flat.filter(n => !n.r && !n.full),
        after = (x, l = flat) => l.find(n => n.x >= x),
        B = bars.slice(from);
      const edge = x => {
        let k = 0,
          d = 1e9;
        B.forEach((b, i) => {
          if (Math.abs(b.x0 - x) < d) {
            d = Math.abs(b.x0 - x);
            k = i;
          }
        });
        const z = B[B.length - 1];
        return Math.abs(z.x1 - x) < d ? B.length : k;
      };
      // small notes before a note are its grace notes
      for (const g of small.filter(g => g.st === s && /^head/.test(g.c)).sort((a, b) => a.x - b.x)) {
        const n = on.find(n => n.x > g.x + S * 0.4);
        if (!n || n.x - g.x > S * 7 || Math.abs(n.p - g.p) > 14) continue;
        const b = B.find(b => b.notes.includes(n));
        const d = clefBase[b.clef] + g.p,
          a = small.find(
            q =>
              q.st === s &&
              /^(sharp|flat|natural)$/.test(q.c) &&
              q.p === g.p &&
              g.x0 - q.x1 > -S * 0.2 &&
              g.x0 - q.x1 < S,
          );
        (n.gr = n.gr || []).push(
          Object.assign(
            { s: LET[d % 7], o: Math.floor(d / 7) },
            a ? { acc: { sharp: 1, flat: -1, natural: 0 }[a.c] } : {},
          ),
        );
      }
      for (const o of octs) {
        const st = o.y < s.top ? over(o.x0, o.y) : under(o.x0, o.y);
        if (st !== s || (o.y > s.top && o.y < s.bot) || (!o.line && !/v/i.test(o.s || ''))) continue;
        for (const n of on)
          if (n.x > o.x0 - S && n.x < (o.line ? o.end : s.x1) + S * 0.3) n.o += o.y < s.top ? 1 : -1;
      }
      // dynamics: letters that touch make one mark
      const L = my.filter(q => /^x/.test(q.c)).sort((a, b) => a.b.x0 - b.b.x0);
      const got = [];
      let c = null;
      for (const q of L) {
        const t = q.c.slice(1);
        if (!/^[pmfrsz]+$/.test(t)) continue;
        if (c && q.b.x0 - c.x1 < S * 0.45 && Math.abs(q.cy - c.y) < S * 0.9) {
          c.t += t;
          c.x1 = q.b.x1;
        } else got.push((c = { t, x0: q.b.x0, x1: q.b.x1, y: q.cy }));
      }
      for (const g of got)
        if (DYN.test(g.t) && (g.y > s.bot + S * 0.5 || g.y < s.top - S * 0.5)) {
          const x = (g.x0 + g.x1) / 2,
            n = near(x);
          if (n) n.dyn = g.t;
        }
      // signs above or below a note
      for (const q of L) {
        const t = q.c.slice(1);
        if (/^(accent|ten|marc|stac)/.test(t) && on.length) {
          const n = near(q.x, on);
          if (Math.abs(n.x - q.x) < S * 0.75) {
            if (/accent/.test(t)) n.art = 'acc';
            if (/marc/.test(t)) n.art = 'marc';
            if (/ten/.test(t) && !/accent/.test(t)) n.art = /stac/.test(t) ? 'port' : 'ten';
            if (t === 'stac') n.stac = 1;
          }
        } else if (t === 'fermata') {
          const n = near(q.x);
          if (Math.abs(n.x - q.x) < S * 2 || n.full) n.ferm = 1;
        } else if (t === 'breath' || t === 'caesura') {
          const n = flat.filter(n => n.x < q.x).pop();
          if (n && !n.r) n.breath = 1;
        } else if (t === 'trill' && on.length) {
          const n = near(q.x, on);
          if (Math.abs(n.x - q.x) < S * 2) n.trill = 1;
        } else if (/^trem/.test(t) && on.length) {
          /* on the stem, or over and under a note that has none */
          const n = on
            .filter(n =>
              n.sx !== undefined
                ? Math.abs(n.sx - q.x) < S * 0.6 && q.cy > n.sy0 - S && q.cy < n.sy1 + S
                : Math.abs(n.x - q.x) < S * 1.2 && Math.abs(n.y - q.cy) < S * 6,
            )
            .sort((a, b) => Math.abs(a.y - q.cy) - Math.abs(b.y - q.cy))[0];
          if (n) n.trem = +t.slice(4);
        } else if (t === 'segno') {
          const b = B[edge(q.b.x0)];
          if (b) b.segno = 1;
        } else if (t === 'coda') out.codas.push({ x: q.x, edge: edge(q.x), from, y: q.cy, s });
      }
      for (const q of my)
        if (q.c === 'dot' && on.length) {
          const n = near(q.x, on);
          const dy = Math.min(
            Math.abs(q.cy - n.y),
            n.sy0 === undefined ? 1e9 : Math.min(Math.abs(q.cy - n.sy0), Math.abs(q.cy - n.sy1)),
          );
          if (Math.abs(n.x - q.x) < S * 0.6 && dy > S * 0.55 && dy < S * 4) n.stac = 1;
        }
      for (const n of on)
        if (n.stac) {
          if (n.art === 'acc' || n.art === 'marc') n.dotted = 1;
          n.art = n.art === 'ten' ? 'port' : n.art || 'stac';
          delete n.stac;
        }
      // hairpins and words belong to the nearest staff

      for (const h of hair
        .filter(h => under((h.x0 + h.x1) / 2, h.y) === s && h.x0 < s.x1 && h.x1 > s.x0)
        .sort((a, b) => a.x0 - b.x0)) {
        const a = near(h.x0 + S * 0.6),
          z = after(h.x1 - S * 0.1),
          go = state.hair === h.t && h.x0 < flat[0].x - S * 0.2;
        state.hair = null;
        if (!go) a.hp = h.t;
        if (z && (z !== a || go)) z.hpe = 1;
        else if (!z) state.hair = h.t;
      }
      // text ends at a barline: that bar; otherwise the bar it starts in
      const barAt = w =>
        B.find(b => Math.abs(b.x1 - w.x1) < S * 1.6) || B.find(b => w.x0 + S * 0.4 < b.x1) || B[B.length - 1];
      for (const w of words) {
        if (w.k !== 'q' && w.size > S * 2.95) continue;
        const m =
          /^[<>]$/.test(w.k) && gapUp(w.x0, w.y)[1] < gapDn(w.x0, w.y)[1] + 1.5
            ? under(w.x0, w.y)
            : over(w.x0, w.y);
        if (m !== s && !(/^(rit|accel|atempo|q|DC|DS|tocoda|fine|coda)$/.test(w.k) && group.includes(m)))
          continue;
        if (w.k === '<' || w.k === '>') {
          const n = near(w.x0 + S, on.length ? on : flat);
          if (!n.hp) {
            n.hp = w.k;
            n.hpt = 1;
          }
        } else if (w.k === 'rit' || w.k === 'accel' || w.k === 'atempo') {
          const n = near(w.x0 + S * 0.8);
          n.tmp = w.k;
        } else if (w.k === 'q') {
          if (!state.q && state.sys === 1 && w.x0 < flat[0].x + S * 4) state.q = w.v;
          else {
            const n = after(w.x0 - S * 1.2) || flat[flat.length - 1];
            n.tmp = w.v;
            if (!state.q) state.q = null;
          }
        } else if (w.k === 'legato' || w.k === 'stacc') {
          near(w.x0 + S).style = w.k;
        } else if (w.k === 'DC' || w.k === 'DS') {
          const b = barAt(w);
          b.jump = w.k;
          if (w.al) b.al = w.al;
        } else if (w.k === 'fine') {
          barAt(w).fine = 1;
        } else if (w.k === 'tocoda') {
          barAt(w).tocoda = 1;
        } else if (w.k === 'coda') {
          const b = B[edge(w.x0)];
          if (b) b.coda = 1;
        }
      }
    }
    /* two voices on one staff: follow the upper (or lower) one, borrowing from the other where it is silent */
    function voices(N) {
      const up = opt.voice === 'lo' ? -1 : 1,
        near = (a, b) => Math.abs(a.x - b.x) < S * 1.5;
      const clash = N.some((a, i) =>
        N.some(
          (b, j) =>
            j > i &&
            near(a, b) &&
            (Math.abs(a.x - b.x) < S * 0.5 ||
              (a.kind === 'n' &&
                b.kind === 'n' &&
                Math.abs(a.p - b.p) <= 1 &&
                Math.abs(a.x - b.x) < S * 1.4 &&
                N.reduce((t, n) => t + (96 / n.b) * (2 - Math.pow(0.5, n.dots)), 0) >
                  ((state.time[0] * 96) / state.time[1]) * 1.34)) &&
            (a.dir * b.dir < 0 || (a.kind === 'n' && b.kind === 'n' && (!a.dir || !b.dir) && a.p !== b.p)),
        ),
      );
      if (!clash) return N;
      const len = n => (96 / n.b) * (2 - Math.pow(0.5, n.dots));
      for (const n of N)
        if (!n.dir) {
          const o = N.find(q => q !== n && near(n, q) && (q.dir || q.kind === 'n'));
          n.v = n.kind === 'n' && o ? (o.dir ? -o.dir : n.p > o.p ? 1 : -1) : 0;
        } else n.v = n.dir;
      const A = N.filter(n => n.v === up || n.v === 0),
        B = N.filter(n => n.v === -up || n.v === 0);
      const sum = l => l.reduce((t, n) => t + len(n), 0);
      const L = (state.time[0] * 96) / state.time[1];
      if (sum(A) >= L - 0.01 || !A.length || sum(B) !== L) return A.length ? A : B;
      let t = 0;
      for (const n of B) {
        n.t0 = t;
        t += len(n);
      }
      const out = [];
      for (const n of A)
        if (n.v) {
          const q = B.reduce((u, w) => (Math.abs(w.x - n.x) < Math.abs(u.x - n.x) ? w : u));
          n.t0 = q.t0;
        }
      const V = A.filter(n => n.v);
      for (const n of B)
        if (!V.some(v => n.t0 < v.t0 + len(v) - 0.01 && n.t0 + len(n) > v.t0 + 0.01)) out.push(n);
      return V.concat(out).sort((a, b) => a.t0 - b.t0);
    }
    /* the notes that start together */
    function columns(N) {
      const C = [];
      for (const n of N) {
        const c = C[C.length - 1];
        if (
          c &&
          c.length < 2 &&
          n.x - c[0].x < S * (n.b === 1 || c[0].b === 1 ? 2.1 : 1.4) &&
          (n.dir * c[0].dir < 0 ||
            ((!n.dir || !c[0].dir) && Math.abs(n.x - c[0].x) < S * (n.b === 1 || c[0].b === 1 ? 2.1 : 1.3)))
        )
          c.push(n);
        else C.push([n]);
      }
      return C;
    }
    /* two singers on one staff. Stems up belong to the upper voice and stems down to the lower; a shared stem gives its top note to one and its bottom note to the other, and a single note is sung by both */
    function split(N, a, z) {
      if (!N.length) return N;
      const w = opt.voice === 'v1' ? 0 : 1,
        L = (state.time[0] * 96) / state.time[1],
        C = columns(N);
      const f = new Map();
      for (const t of txt)
        if (t.u === '3' && t.x > a && t.x < z && t.y > s_.top - S * 7 && t.y < s_.bot + S * 7)
          for (const l of [N.filter(n => n.dir >= 0), N.filter(n => n.dir <= 0)]) {
            for (let i = 0; i + 2 < l.length; i++)
              if (
                l[i].b === l[i + 2].b &&
                l[i].b === l[i + 1].b &&
                l[i].b > 2 &&
                Math.abs((l[i].x + l[i + 2].x) / 2 - t.x) < S * 1.3
              ) {
                for (let k = 0; k < 3; k++) f.set(l[i + k], 2 / 3);
                break;
              }
          }
      const len = n => (96 / n.b) * (2 - Math.pow(0.5, n.dots)) * (f.get(n) || 1),
        take = (n, k, shared) => {
          if (n.kind === 'r' || n.heads.length < 2) return Object.assign({}, n, { src: n });
          const h = n.heads.reduce((p, q) => ((k ? q.p < p.p : q.p > p.p) ? q : p));
          return Object.assign({}, n, { src: n, h, p: h.p, y: h.cy });
        };
      const pair = c => {
        let [p, q] = c;
        const y = n => (n.kind === 'n' ? n.p : 4 - ((n.y - (s_.top + s_.bot) / 2) / S) * 2);
        if (p.dir < 0 || q.dir > 0 || (!p.dir && !q.dir && y(p) < y(q))) [p, q] = [q, p];
        return [p, q];
      };
      const V = [[], []],
        fr = [0, 0];
      let ok = true;
      for (const c of C) {
        const t = Math.min(fr[0], fr[1]),
          free = [fr[0] <= t + 0.01, fr[1] <= t + 0.01];
        if (c.length > 1) {
          if (!free[0] || !free[1]) ok = false;
          pair(c).forEach((n, k) => {
            V[k].push(take(n, k));
            fr[k] = t + len(n);
          });
        } else {
          const n = c[0];
          if (n.kind === 'n' && n.heads.length > 1 && !(free[0] && free[1])) ok = false;
          if (n.dir && !(free[0] && free[1]) && !free[n.dir > 0 ? 0 : 1]) ok = false;
          for (const k of [0, 1])
            if (free[k]) {
              V[k].push(take(n, k));
              fr[k] = t + len(n);
            }
        }
      }
      if (!ok || Math.abs(fr[0] - fr[1]) > 0.01 || fr[0] > L + 0.01) {
        const U = [[], []];
        for (const c of C) {
          if (c.length > 1) pair(c).forEach((n, k) => U[k].push(take(n, k)));
          else {
            const n = c[0],
              k = n.dir > 0 ? 0 : 1;
            if (!n.dir || (n.heads && n.heads.length > 1)) for (const q of [0, 1]) U[q].push(take(n, q));
            else U[k].push(take(n, k));
          }
        }
        const sum = l => l.reduce((t, n) => t + len(n), 0),
          err = l => Math.abs(sum(l) - L) + (l.length ? 0 : 1e3);
        if (!U[0].length) U[0] = U[1];
        if (!U[1].length) U[1] = U[0];
        if (err(U[0]) + err(U[1]) <= err(V[0]) + err(V[1])) return U[w];
      }
      return V[w];
    }
    function setClef(q) {
      state.clef = q.c === 'gClef' ? 'G' : q.c === 'fClef' ? 'F' : q.p > 5 ? 'C4' : 'C3';
    }
    function keyRun(K) {
      if (!K.length) return 0;
      const t = K[0].c;
      if (t !== 'sharp' && t !== 'flat') return 0;
      const order = t === 'sharp' ? 'FCGDAEB' : 'BEADGCF';
      let n = 0;
      for (const q of K) {
        if (q.c !== t || n > 6) break;
        if (LET[(clefBase[state.clef] + q.p) % 7] !== order[n]) break;
        n++;
      }
      return n;
    }
    /* top and bottom of a note with its stem, for any staff */
    function reach(h) {
      if (h.rg) return h.rg;
      let a = h.cy,
        b = h.cy;
      for (const v of V) {
        if (v.w > S * 0.35 || v.y1 - v.y0 < S * 1.5) continue;
        if (
          Math.min(Math.abs(v.x - h.b.x0), Math.abs(v.x - h.b.x1)) > S * 0.28 ||
          h.cy < v.y0 - S * 0.7 ||
          h.cy > v.y1 + S * 0.7 ||
          Math.min(Math.abs(h.cy - v.y0), Math.abs(h.cy - v.y1)) > S * 1
        )
          continue;
        a = Math.min(a, v.y0);
        b = Math.max(b, v.y1);
      }
      return (h.rg = [a, b]);
    }
    function gapTo(y, [a, b]) {
      return y < a ? a - y : y > b ? y - b : 0;
    }
    /* a photograph may lose the little 3. When three equal notes on one beam are the only way to make the bar come right, they are a triplet */
    function unmarked(B) {
      const L = (B.time[0] * 96) / B.time[1],
        ln = n =>
          (96 / n.b) * (2 - Math.pow(0.5, n.dots)) * (n.t ? (n.t === 1 ? 2 / 3 : n.t[1] / n.t[0]) : 1),
        over = B.notes.reduce((t, n) => t + ln(n), 0) - L;
      if (over < 5.9) return;
      const gs = new Map();
      B.notes.forEach((n, i) => {
        if (n.r || n.sx === undefined || n.t) return;
        const m = beams.find(m => m.g !== undefined && Math.abs((m.x0 + m.x1) / 2 - n.sx) < S * 0.2);
        if (m) (gs.get(m.g) || gs.set(m.g, []).get(m.g)).push(i);
      });
      const T = [...gs.values()]
        .filter(
          q =>
            q.length === 3 &&
            q[2] - q[0] === 2 &&
            q.every(i => !B.notes[i].dots && B.notes[i].b === B.notes[q[0]].b),
        )
        .map(q => ({ q, d: 96 / B.notes[q[0]].b }));
      const fit = [];
      for (let k = 1; k < 1 << T.length && T.length < 9; k++) {
        let s = 0;
        T.forEach((t, i) => {
          if ((k >> i) & 1) s += t.d;
        });
        if (Math.abs(s - over) < 0.01) fit.push(k);
      }
      if (fit.length === 1)
        T.forEach((t, i) => {
          if ((fit[0] >> i) & 1) t.q.forEach(j => (B.notes[j].t = 1));
        });
    }
    function tuplets(B, a, z) {
      const L = (B.time[0] * 96) / B.time[1],
        R = {
          2: [2, 3],
          3: 1,
          4: [4, 3],
          5: [5, 4],
          6: [6, 4],
          7: [7, 4],
          8: [8, 6],
          9: [9, 8],
          10: [10, 8],
          11: [11, 8],
          12: [12, 8],
          13: [13, 8],
        },
        f = t => (t === 1 ? 2 / 3 : t[1] / t[0]);
      const len = n => {
        const d = 96 / n.b;
        return d * (2 - Math.pow(0.5, n.dots));
      };
      const total = () => B.notes.reduce((t, n) => t + len(n) * (n.t ? f(n.t) : 1), 0);
      if (Math.abs(total() - L) < 0.01) return;
      const cand = txt
          .filter(t => /^\d$/.test(t.u) && t.x > a && t.x < z && t.y > B.y0 - S * 9 && t.y < B.y1 + S * 9)
          .sort((p, q) => p.x - q.x),
        dg = [];
      for (const t of cand) {
        const l = dg[dg.length - 1];
        if (l && Math.abs(l.y - t.y) < S * 0.6 && t.x0 - l.x1 < S * 0.5 && t.x0 - l.x1 > -S * 0.4) {
          l.v = l.v * 10 + +t.u;
          l.x1 = t.x1;
          l.x = (l.x0 + l.x1) / 2;
        } else dg.push({ v: +t.u, x: t.x, x0: t.x0, x1: t.x1, y: t.y });
      }
      // beam number of each note, to prefer groups that match a beam
      const bm = B.notes.map(n => {
        if (n.r || n.sy0 === undefined || n.b < 8) return -1;
        const x = n.sx;
        let best = -1;
        beams.forEach((m, q) => {
          if (m.x0 - S * 0.3 > x || m.x1 + S * 0.3 < x) return;
          const y = m.y(x);
          if (y < n.sy0 - S * 0.5 || y > n.sy1 + S * 0.5) return;
          if (best < 0 || m.x1 - m.x0 > beams[best].x1 - beams[best].x0) best = q;
        });
        return best >= 0 && beams[best].g !== undefined ? 1e4 + beams[best].g : best;
      });
      const span = n =>
        n.r ? [n.y - S, n.y + S] : [Math.min(n.y, n.sy0 ?? n.y), Math.max(n.y, n.sy1 ?? n.y)];
      const opts = [];
      for (const t of dg) {
        if (
          !R[t.v] ||
          txt.some(q => /[.=]/.test(q.u) && Math.abs(q.y - t.y) < S * 0.8 && Math.abs(q.x - t.x) < S * 1.6)
        )
          continue;
        const o = [];
        const k = f(R[t.v]);
        for (let i = 0; i < B.notes.length; i++) {
          let sum = 0;
          for (let j = i; j < B.notes.length && j < i + t.v + 4; j++) {
            sum += len(B.notes[j]);
            const u = sum / t.v;
            if (j === i || ![1.5, 3, 6, 12, 24, 48].some(q => Math.abs(q - u) < 0.001)) continue;
            const off = Math.abs((B.notes[i].x + B.notes[j].x) / 2 - t.x);
            if (off > S * (t.v > 4 ? 3 : 1.9)) continue;
            const g = Math.min(...B.notes.slice(i, j + 1).map(n => gapTo(t.y, span(n))));
            if (g > S * 5) continue;
            let c = off / S + (j - i === t.v - 1 ? 0 : 0.6) + (g / S) * 0.25;
            const bi = bm[i],
              bj = bm[j];
            if (bi >= 0 && bi === bj) {
              if (bm[i - 1] === bi) c += 1.5;
              if (bm[j + 1] === bi) c += 1.5;
            } else if (bi >= 0 || bj >= 0) c += 1.2;
            if (
              heads0.some(
                h =>
                  h.st !== B.st &&
                  h.x > B.notes[i].x - S &&
                  h.x < B.notes[j].x + S &&
                  gapTo(t.y, reach(h)) < g - S * 0.35,
              )
            )
              c += 2.5;
            o.push({ i, j, c, t: R[t.v], d: sum * (k - 1) });
          }
        }
        if (o.length) opts.push(o.sort((p, q) => p.c - q.c).slice(0, 4));
      }
      // the cheapest set of groups that makes the bar add up; failing that, the clearest ones
      let best = null,
        steps = 0;
      const cur = [];
      const free = o => !cur.some(q => q.i <= o.j && o.i <= q.j);
      const go = (k, left, cost) => {
        if (steps++ > 20000 || (best && cost >= best.cost)) return;
        if (Math.abs(left) < 0.01) {
          best = { cost, set: cur.slice() };
          return;
        }
        if (k >= opts.length) return;
        for (const o of opts[k])
          if (free(o)) {
            cur.push(o);
            go(k + 1, left + o.d, cost + o.c);
            cur.pop();
          }
        go(k + 1, left, cost + 0.05);
      };
      go(0, total() - L, 0);
      let use = best && best.set;
      if (!use) {
        use = [];
        for (const o of opts.map(o => o[0]).sort((p, q) => p.c - q.c))
          if (o.c < 1.6 && !use.some(q => q.i <= o.j && o.i <= q.j) && Math.abs(total() - L) > 0.01)
            use.push(o);
      }
      for (const o of use) for (let k = o.i; k <= o.j; k++) B.notes[k].t = o.t;
    }
  }

  /* ---------- 5. whole document ---------- */
  function lines(txt) {
    const L = [];
    for (const t of txt
      .filter(t => !t.music)
      .slice()
      .sort((a, b) => a.base - b.base || a.x0 - b.x0)) {
      let l = L.find(
        l =>
          Math.abs(l.y - t.base) < 1.5 &&
          Math.abs(l.size - t.size) < 1 &&
          !l.g.every(q => t.x0 - q.x1 > t.size * 2.2 || q.x0 - t.x1 > t.size * 2.2),
      );
      if (!l) L.push((l = { y: t.base, size: t.size, g: [] }));
      l.g.push(t);
    }
    return L.map(l => {
      l.g.sort((a, b) => a.x0 - b.x0);
      let s = '',
        px = null;
      const at = [],
        end = [];
      const add = (c, a, b) => {
        for (const k of c) {
          if (/\s/.test(k) && (!s || s.endsWith(' '))) continue;
          s += /\s/.test(k) ? ' ' : k;
          for (let i = 0; i < k.length; i++) {
            at.push(a);
            end.push(b);
          }
        }
      };
      for (const g of l.g) {
        if (px !== null && g.x0 - px > l.size * 0.17) add(' ', px, g.x0);
        add(g.u, g.x0, g.x1);
        px = g.x1;
      }
      return { y: l.y, size: l.size, x: l.g[0].x0, x1: px, at, end, s: s.trimEnd() };
    });
  }
  /* text on a page that is not music */
  function pageLines(pg) {
    if (pg.seen) return pg.words || [];
    return lines(
      pg.glyphs
        .filter(
          g =>
            g.u.trim() &&
            !/[\uE000-\uF8FF]/.test(g.u) &&
            !MUSIC.test(g.font.replace(/^[A-Z]{6}\+/, '').replace(/text/i, '')),
        )
        .map(g => ({ u: g.u, x0: g.x, x1: g.x1, base: g.y, size: g.size })),
    );
  }
  const norm = t =>
    t
      .toLowerCase()
      .replace(/♭/g, 'b')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  /* does a short name (Cnt. 1) stand for a long one (Cornet 1)? */
  function same(a, b) {
    a = norm(a);
    b = norm(b);
    if (!a || !b) return 0;
    if (a === b) return 3;
    const da = (a.match(/\d+/g) || []).join(),
      db = (b.match(/\d+/g) || []).join();
    if (da !== db) return 0;
    const x = a.replace(/[\d ]+/g, ''),
      y = b.replace(/[\d ]+/g, '');
    if (!x || !y) return da ? 1 : 0;
    const [p, q] = x.length < y.length ? [x, y] : [y, x];
    if (p[0] !== q[0]) return 0;
    let i = 0;
    for (const c of q) if (c === p[i]) i++;
    return i === p.length ? 2 : 0;
  }
  /* names printed to the left of each staff of a system */
  function labels(g, L) {
    return g.s.map(s => {
      const m = (s.top + s.bot) / 2;
      const l = L.filter(
        l => l.x1 < s.x0 + s.S * 0.6 && /[A-Za-z]/.test(l.s) && Math.abs(l.y - l.size * 0.3 - m) < s.S * 3.2,
      ).sort((a, b) => a.y - b.y);
      return l
        .map(q => q.s)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
    });
  }
  /* match the staves that are present to the full list of names, keeping their order */
  function align(lab, names) {
    const n = lab.length,
      m = names.length,
      M = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--) {
        const w = same(lab[i], names[j]);
        M[i][j] = Math.max(M[i + 1][j], M[i][j + 1], w ? w + M[i + 1][j + 1] : 0);
      }
    const out = new Array(m).fill(-1);
    let i = 0,
      j = 0;
    while (i < n && j < m) {
      const w = same(lab[i], names[j]);
      if (w && M[i][j] === w + M[i + 1][j + 1]) {
        out[j++] = i++;
      } else if (M[i][j] === M[i + 1][j]) i++;
      else j++;
    }
    return out;
  }
  /* find every part in the document: lines of a full score, and pages that hold one player's part */
  function findParts(pages, instOf) {
    const secs = [];
    let cur = null;
    pages.forEach((pg, pi) => {
      if (!pg.sv.staves.length) return;
      const L = pg.L,
        big = Math.max(...pg.groups.map(g => g.s.length)),
        multi = pg.groups.filter(g => g.s.length > 1).length >= pg.groups.length / 2;
      const top = pg.sv.staves[0].top,
        S = pg.sv.staves[0].S;
      const head = L.filter(
        l => l.y < top - S * 0.5 && l.s.length < 48 && instOf(l.s) && !/score|arr|comp/i.test(l.s),
      );
      const mx = Math.max(0, ...L.filter(l => l.y < top).map(l => l.size));
      head.sort((a, b) => (a.size >= mx - 0.1) - (b.size >= mx - 0.1) || a.y - b.y || a.x - b.x);
      const name = head[0] ? head[0].s : '';
      const bars = L.some(
        l =>
          /^\d+$/.test(l.s) &&
          +l.s > 1 &&
          Math.abs(l.x - pg.sv.staves[0].x0) < S * 3 &&
          l.y < top &&
          top - l.y < S * 4,
      );
      const kind = multi ? 'score' : 'part';
      if (
        !cur ||
        cur.kind !== kind ||
        (kind === 'part' &&
          name &&
          !same(name, cur.name) &&
          !norm(cur.name).includes(norm(name)) &&
          !(bars && !name))
      ) {
        cur = { kind, name, pages: [], names: [] };
        secs.push(cur);
      }
      cur.pages.push(pi);
      if (multi && big > cur.names.length) {
        const g = pg.groups.find(g => g.s.length === big);
        const lab = labels(g, L);
        let last = '',
          k = 1;
        cur.names = lab.map((t, i) => {
          if (t) {
            last = t;
            k = 1;
            return t;
          }
          return last ? last + ' (' + ++k + ')' : 'Line ' + (i + 1);
        });
      }
    });
    const out = [];
    secs.forEach((s, si) => {
      if (s.kind === 'part') out.push({ sec: si, row: 0, name: s.name || 'Part', inst: instOf(s.name) });
    });
    const own = out.length;
    secs.forEach((s, si) => {
      if (s.kind === 'score')
        s.names.forEach((n, row) => out.push({ sec: si, row, name: n, inst: instOf(n), score: 1 }));
    });
    return { secs, parts: out, own };
  }

  /* have the next pages taken apart while this one is being read */
  const ahead = (doc, p, has) => {
    for (let q = p + 1; q <= p + 2 && q < doc.numPages; q++)
      if (!has(q))
        doc
          .getPage(q + 1)
          .then(g => g && g.getOperatorList())
          .catch(() => {});
  };
  async function readPdf(doc, OPS, opt = {}) {
    const instOf = opt.instOf || (root.Music && root.Music.instOf) || (() => null),
      pages = [];
    let images = 0;
    const want = opt.range || Array.from({ length: doc.numPages }, (_, p) => ({ p })),
      keep = opt.cache;
    for (let q = 0; q < want.length; q++) {
      const { p, y0, y1 } = want[q];
      if (opt.progress) opt.progress(q + 1, want.length);
      let pg = (opt.scans && opt.scans[p]) || (keep && keep.get(p));
      if (!pg) {
        const page = await doc.getPage(p + 1);
        if (want.some(w => w.p > p))
          ahead(
            doc,
            p,
            x => !want.some(w => w.p === x) || (opt.scans && opt.scans[x]) || (keep && keep.has(x)),
          );
        pg = await extract(page, OPS);
        if (opt.scan && pg.images && !staves(pg).staves.length) pg = (await opt.scan(p, page)) || pg;
        else if (keep) {
          keep.set(p, pg);
          if (keep.size > 2) keep.delete(keep.keys().next().value);
        }
        if (page.cleanup) page.cleanup();
      }
      const part = q => {
        const f = q.ky || 1;
        return y0 === undefined && y1 === undefined
          ? q
          : cut(q, y0 === undefined ? -1e9 : y0 * f, y1 === undefined ? 1e9 : y1 * f);
      };
      pg = part(pg);
      /* a page kept with the booklet stays as it is: what is worked out below goes on a copy */ if (pg.seen)
        pg = Object.assign({}, pg);
      if (opt.odd) pg.odd = opt.odd;
      /* lines of music are there but no notes were found in them: the notes are stored in a way this reader does not know. Look at the page as a picture instead */
      if (!pg.seen && opt.scan && !opt.scans?.[p]) {
        pg.sv = pg.sv || staves(pg);
        if (pg.sv.staves.length && !noted(pg)) {
          if (opt.tell) opt.tell(Object.assign({ p: p + 1 }, about(pg)));
          const page = await doc.getPage(p + 1),
            q = page && (await opt.scan(p, page));
          if (q && q.seen && q.sv.staves.length) {
            q.ky = q.h / pg.h;
            pg = Object.assign({}, part(q));
          } else if (opt.scans) delete opt.scans[p];
        }
      }
      pg.no = p;
      images += pg.images;
      if (opt.odd) pg.odd = opt.odd;
      if (!pg.seen && !pg.sv) pg.sv = staves(pg);
      pg.groups = systems(pg.sv);
      pg.L = pageLines(pg);
      pages.push(pg);
    }
    if (pages.some(pg => pg.groups.length > 1)) {
      const J = together(pages.map(pg => pg.groups.map(g => g.s.map(a => traits(pg, a)))));
      pages.forEach((pg, i) => {
        if (J[i].length < pg.groups.length)
          pg.groups = J[i].map(ix => ({ k: pg.groups[ix[0]].k, s: ix.flatMap(q => pg.groups[q].s) }));
      });
    }
    const F = findParts(pages, instOf),
      P = F.parts,
      memo = {};
    const one = pick => readPart(pages, F, pick, Object.assign({}, opt, { memo }), instOf, images);
    if (!opt.all) return one(opt.part);
    /* every part, for playing them together. A line of the full score is replaced by the player's own page when both have the same bars */
    const own = [],
      rows = [],
      skipped = [],
      songs = [];
    P.forEach((q, i) => (q.score ? rows : own).push(i));
    const used = new Set(),
      ok = s => s.bars.some(b => b.notes.some(n => !n.r));
    const cache = {};
    const get = i => cache[i] || (cache[i] = one(i));
    const list = rows.length ? rows : own,
      plan = choirPlan(
        list.map(i => ({
          name: P[i].name,
          inst: P[i].inst,
          two: () => get(i).two,
          clef: () => clefOf(get(i)),
          mid: () => midOf(get(i)),
          row: P[i].row,
        })),
      );
    if (plan) {
      for (let q = 0; q < list.length; q++) {
        const i = list[q],
          sg = plan[q];
        if (opt.progress) opt.progress(q + 1, list.length, 'part');
        await new Promise(r => setTimeout(r));
        if (!ok(get(i))) {
          skipped.push(P[i].name);
          continue;
        }
        const base = get(i);
        sg.forEach(g => {
          if (!g.k) {
            songs.push(base);
            return;
          }
          const t = g.v
            ? readPart(pages, F, i, Object.assign({}, opt, { memo, voice: g.v }), instOf, images)
            : base;
          if (!ok(t)) return;
          const c = g.v ? t : Object.assign({}, base);
          c.choir = g.k;
          c.name = g.name;
          c.concert = 1;
          c.src = null;
          c.inst = null;
          if (g.v) c.half = g.v;
          if ((g.k === 'T' || g.k === 'B') && clefOf(c) === 'G') c.low8 = 1;
          songs.push(c);
        });
      }
      if (songs.length) {
        if (pages.some(p => p.seen)) oneTime(songs);
        return { songs, skipped, choir: true };
      }
    }
    for (const i of rows.length ? rows : own) {
      let n = 0;
      if (opt.progress) opt.progress(songs.length + 1, rows.length || own.length, 'part');
      await new Promise(r => setTimeout(r));
      const s = get(i);
      let pickd = s;
      if (rows.length) {
        const j = own.find(j => !used.has(j) && same(P[j].name, P[i].name) >= 2);
        if (j !== undefined) {
          used.add(j);
          const t = get(j);
          if (t.bars.length === s.bars.length && ok(t)) pickd = t;
        }
      }
      if (!ok(pickd)) {
        skipped.push(P[i].name);
        continue;
      }
      songs.push(pickd);
    }
    if (!songs.length) songs.push(one(undefined));
    if (pages.some(p => p.seen)) oneTime(songs);
    return { songs, skipped };
  }
  /* three crotchets or two groups of three quavers? Where notes begin in the bar tells: halfway, or on the second and third beat */
  const six = B => {
    let a = 0,
      b = 0;
    for (const q of B) {
      let t = 0;
      const at = new Set();
      for (const n of q.notes) {
        at.add(Math.round(t));
        t += n.full
          ? 96
          : (96 / n.b) * (2 - Math.pow(0.5, n.dots)) * (n.t ? (n.t === 1 ? 2 / 3 : n.t[1] / n.t[0]) : 1);
      }
      if (Math.abs(t - 72) > 0.1) continue;
      const h = at.has(36),
        k = at.has(24) || at.has(48);
      if (h && !(at.has(24) && at.has(48) && at.size <= 4)) a++;
      else if (k && !h) b++;
    }
    return a > b;
  };
  /* a time signature can be misread from a photograph, but the bars themselves tell: take the one that the notes of all the parts agree with */
  function oneTime(songs) {
    const N = songs[0] && songs[0].bars.length;
    if (!N) return;
    const S = songs.filter(s => s.bars.length === N && !s.perc),
      one = b => b.notes.length === 1 && b.notes[0].r && (b.notes[0].full || b.notes[0].b === 1),
      sum = b =>
        b.notes.reduce(
          (t, n) =>
            t +
            (n.full
              ? 0
              : (96 / n.b) * (2 - Math.pow(0.5, n.dots)) * (n.t ? (n.t === 1 ? 2 / 3 : n.t[1] / n.t[0]) : 1)),
          0,
        ),
      L = t => (t[0] * 96) / t[1];
    const cuts = new Set([0, N]);
    for (const s of S)
      s.bars.forEach((b, i) => {
        if (i && b.time.join() !== s.bars[i - 1].time.join()) cuts.add(i);
      });
    const C = [...cuts].sort((a, b) => a - b);
    for (let q = 0; q + 1 < C.length; q++) {
      const B = S.flatMap(s =>
        s.bars
          .slice(C[q], C[q + 1])
          .filter(b => !one(b) && b.notes.length)
          .map(b => Math.round(sum(b) * 100) / 100),
      );
      if (B.length < 4) continue;
      const cand = new Map();
      for (const s of S) {
        const t = s.bars[C[q]].time;
        cand.set(t.join('/'), t);
      }
      const n = {};
      for (const v of B) n[v] = (n[v] || 0) + 1;
      const m = +Object.keys(n).sort((a, b) => n[b] - n[a])[0],
        known = {
          48: [2, 4],
          72: six(S.flatMap(s => s.bars.slice(C[q], C[q + 1]))) ? [6, 8] : [3, 4],
          96: [4, 4],
          36: [3, 8],
          120: [5, 4],
          144: [6, 4],
        }[m];
      if (known && ![...cand.values()].some(t => L(t) === m)) cand.set(known.join('/'), known);
      const cost = t => B.filter(v => Math.abs(v - L(t)) > 0.02).length;
      const best = [...cand.values()].sort((a, b) => cost(a) - cost(b))[0];
      for (const s of S) {
        const now = s.bars[C[q]].time;
        if (now.join() === best.join()) continue;
        const mine = s.bars.slice(C[q], C[q + 1]).filter(b => !one(b) && b.notes.length),
          bad = t => mine.filter(b => Math.abs(sum(b) - L(t)) > 0.02).length;
        if (cost(best) <= B.length * 0.45 && cost(best) < cost(now) * 0.6 && bad(best) <= bad(now))
          for (let i = C[q]; i < C[q + 1]; i++) s.bars[i].time = best.slice();
      }
    }
  }
  const clefOf = s => {
      const b = s.bars.find(b => b.notes.some(n => !n.r));
      return b ? b.clef : 'G';
    },
    midOf = s => {
      const l = s.bars
        .flatMap(b => b.notes.filter(n => !n.r).map(n => n.o * 7 + 'CDEFGAB'.indexOf(n.s)))
        .sort((a, b) => a - b);
      return l[l.length >> 1] || 28;
    };
  /* does the page hold any note or rest? */
  const noted = pg => {
    try {
      return (
        readPage(pg, { clef: null, key: 0, time: [4, 4], sys: 0, open: null }, { choose: () => 0 }).bars
          .length > 0
      );
    } catch (e) {
      pg.fault = String((e && e.stack) || e).slice(0, 300);
      return false;
    }
  };
  /* what a page is made of, for a report */
  const about = pg => {
    const f = {};
    for (const g of pg.glyphs) {
      const q = (f[g.fk] = f[g.fk] || { name: String(g.font).slice(0, 40), n: 0, shaped: 0, drawn: g.t3 });
      q.n++;
      if (g.b) q.shaped++;
    }
    return {
      staves: pg.sv ? pg.sv.staves.length : 0,
      images: pg.images,
      shapes: pg.shapes.length,
      lines: pg.hl.length,
      fonts: Object.values(f).slice(0, 12),
      signs: signsOf(pg),
      fault: pg.fault,
    };
  };
  /* the signs used most on a page, with their size and height against the staff, so that a report shows what the reader could not place */
  function signsOf(pg) {
    const sv = pg.sv && pg.sv.staves;
    if (!sv || !sv.length) return [];
    const M = new Map(),
      S = sv[0].S;
    for (const g of pg.glyphs) {
      if (!g.b) continue;
      const cy = (g.b.y0 + g.b.y1) / 2,
        st = sv.reduce((a, b) =>
          Math.abs((b.top + b.bot) / 2 - cy) < Math.abs((a.top + a.bot) / 2 - cy) ? b : a,
        ),
        k = g.fk + '/' + g.u;
      let o = M.get(k);
      if (!o) {
        if (M.size > 200) continue;
        const c = g.polys && classify(g.polys, g.b, S);
        M.set(
          k,
          (o = {
            u: g.u.codePointAt(0) || 0,
            f: g.fk,
            n: 0,
            w: +((g.b.x1 - g.b.x0) / S).toFixed(2),
            h: +((g.b.y1 - g.b.y0) / S).toFixed(2),
            up: +((st.bot - cy) / (S / 2)).toFixed(1),
            as: c ? c.c + ' ' + c.s.toFixed(2) : '',
            m: g.polys ? hex(mask(g.polys, g.b)) : '',
          }),
        );
      }
      o.n++;
    }
    return [...M.values()].sort((a, b) => b.n - a.n).slice(0, 24);
  }
  const KIND = { S: 'Soprano', A: 'Alto', T: 'Tenor', B: 'Bass' },
    KEYS = /piano|keyb|organ|accomp|\bpno\b|harmonium|reduction|rehearsal/i,
    SING =
      /voice|vocal|choir|chorus|satb|\bvox\b|women|\bmen\b|ladies|gents|descant|congregation|melody|treble/i;
  /* which singers a printed name means: "Soprano Alto", "S. A.", "Tenor 2" */
  function singers(t) {
    t = (t || '').replace(/\(\d+\)$/, '').trim();
    if (/cornet|trump|sax|clar|recorder|tromb|horn|drum|tuba|flute|viol|guitar|flug|eb|e♭|bb|b♭/i.test(t))
      return [];
    if (/\bwomen|ladies/i.test(t)) return ['S', 'A'];
    if (/\bmen\b|gents/i.test(t)) return ['T', 'B'];
    const u = t.replace(/[^A-Za-z]+/g, ' ').trim();
    if (/^[SATB]{2,4}$/.test(u.replace(/ /g, ''))) return [...new Set(u.replace(/ /g, ''))];
    const k = [];
    for (const w of u.split(' ')) {
      const m = /^(s|sop|sopr|soprano|sopranos|treble|trebles)$/i.test(w)
        ? 'S'
        : /^(a|alt|alto|altos|contralto)$/i.test(w)
          ? 'A'
          : /^(t|ten|tenor|tenors)$/i.test(w)
            ? 'T'
            : /^(b|bas|bass|basses|bar|baritone|baritones)$/i.test(w)
              ? 'B'
              : null;
      if (m && !k.includes(m)) k.push(m);
    }
    return k;
  }
  /* is this a choir score, and which voices does each staff hold? Returns a list for each staff, or null */
  function choirPlan(R) {
    const K = R.map(r => singers(r.name)),
      all = new Set(K.flat()),
      brass = R.filter((r, i) => r.inst && !K[i].length).length,
      words = R.some(r => SING.test(r.name)),
      bare = r =>
        !r.name || /^(line \d+|part)$/i.test(r.name) || (/\(\d+\)$/.test(r.name) && !KEYS.test(r.name));
    const named = ((all.has('S') || all.has('T')) && all.size >= (brass > 1 ? 3 : 2)) || words;
    if (
      !named &&
      !(
        R.every(r => bare(r) && !r.inst) &&
        (R.length === 4 || (R.length <= 3 && R.filter(r => r.two() >= 0.4).length >= Math.ceil(R.length / 2)))
      )
    )
      return null;
    const tail =
      R.length > 3 &&
      R.slice(-2).every((r, i) => /\((2|3)\)$/.test(r.name)) &&
      !/\(\d\)$/.test(R[R.length - 3].name) &&
      K.filter(k => k.length).length > 2;
    const byMid = m => (m >= 32 ? 'S' : m >= 28 ? 'A' : m >= 22 ? 'T' : 'B');
    const free = R.map((r, i) => i).filter(
      i => !KEYS.test(R[i].name) && !K[i].length && (bare(R[i]) || SING.test(R[i].name)),
    );
    const n = {};
    const out = (k, v, extra) => {
      n[k] = (n[k] || 0) + 1;
      return { k, v, name: (extra || KIND[k]) + (n[k] > 1 && !extra ? ' ' + n[k] : '') };
    };
    return R.map((r, i) => {
      if (tail && i >= R.length - 2)
        return [out('P', null, 'Piano, ' + (i === R.length - 1 ? 'left' : 'right') + ' hand')];
      if (KEYS.test(r.name))
        return [
          Object.assign(
            out(
              'P',
              null,
              r.name.replace(/ \(2\)$/, '') +
                (/\(2\)$/.test(r.name)
                  ? ', left hand'
                  : i + 1 < R.length && /\(2\)$/.test(R[i + 1].name)
                    ? ', right hand'
                    : ''),
            ),
          ),
        ];
      if (r.inst && !K[i].length) return [{ k: null, name: r.name }];
      const two = r.two();
      if (K[i].length >= 2) return [out(K[i][0], 'v1'), out(K[i][K[i].length - 1], 'v2')];
      if (K[i].length === 1) return two >= 0.4 ? [out(K[i][0], 'v1'), out(K[i][0], 'v2')] : [out(K[i][0])];
      const at = free.indexOf(i);
      if (free.length === 4 && two < 0.4) return [out('SATB'[at])];
      if (two >= 0.4) {
        const lowr = r.clef() !== 'G' || (free.length === 2 && at === 1);
        return lowr ? [out('T', 'v1'), out('B', 'v2')] : [out('S', 'v1'), out('A', 'v2')];
      }
      return [out(byMid(r.mid()))];
    });
  }
  const PERC = /drum|percuss|cymbal|timp|snare|tambour|triangle|glock|\bperc\b|kit\b/i;
  const isDrum = k => !!k && root.Music && root.Music.INST[k] && root.Music.INST[k].kind === 'perc';
  function readPart(pages, F, pick, opt, instOf, images) {
    const P = F.parts;
    if (pick === undefined || pick === null || !P[pick]) {
      const fits = q =>
        q.inst &&
        (q.inst === opt.prefer || (q.inst === 'anytrombone' && /valve|trombone/.test(opt.prefer || '')));
      pick = P.findIndex(fits);
      if (pick < 0) pick = P.findIndex(q => q.inst);
      if (pick < 0) pick = 0;
    }
    const me = P[pick] || { sec: 0, row: 0, name: '' },
      sec = F.secs[me.sec] || { pages: pages.map((_, i) => i), names: [] };
    const vote = sec.vote || (sec.vote = {});
    if (sec.kind === 'score' && !sec.voted) {
      sec.voted = 1;
      for (const pi of sec.pages)
        for (const g of pages[pi].groups) {
          g.lab = labels(g, pages[pi].L);
          const full = g.s.length === sec.names.length,
            al = full ? g.s.map((_, i) => i) : align(g.lab, sec.names);
          al.forEach((k, row) => {
            if (k >= 0 && g.lab[k]) {
              const v = (vote[norm(g.lab[k])] = vote[norm(g.lab[k])] || {});
              v[row] = (v[row] || 0) + (full ? 100 : g.s.length * g.s.length);
            }
          });
        }
    }
    const rows = sec.rows || (sec.rows = new Map()),
      rowOf = t => {
        if (!rows.has(t)) rows.set(t, rowIs(t));
        return rows.get(t);
      },
      rowIs = t => {
        const v = vote[norm(t)];
        if (!v) return -1;
        return +Object.keys(v).reduce((a, b) => (v[b] > v[a] ? b : a));
      };
    const state = { clef: null, key: 0, time: [4, 4], sys: 0, open: null },
      codas = [];
    const song = {
      title: '',
      tempo: null,
      bars: [],
      sys: [],
      pages: pages.map(p => ({ w: p.w, h: p.h })),
      parts: P.length,
      partNames: P.map(q => q.name + (q.score && F.own ? ' (from the full score)' : '')),
      part: pick,
      notes: [],
    };
    let text = '',
      lost = 0,
      first = null;
    for (const pi of sec.pages) {
      const pg = pages[pi];
      if (!first) first = pg;
      const choose =
        sec.kind === 'score'
          ? g => {
              if (g.s.length === sec.names.length) return me.row;
              const lab = g.lab;
              let k = lab.findIndex(t => t && rowOf(t) === me.row);
              if (k < 0 && lab.some(t => t && rowOf(t) < 0)) k = align(lab, sec.names)[me.row];
              if (k >= 0) return k;
              if (!lab.some(Boolean)) lost++;
              return -1;
            }
          : () => 0;
      const r = readPage(pg, state, { choose, voice: opt.voice, memo: opt.memo, perc: isDrum(me.inst) });
      if (r.codas) for (const c of r.codas) codas.push({ i: song.bars.length + c.from + c.edge });
      song.bars.push(...r.bars);
      if (r.sys) song.sys.push(...r.sys);
      text += '\n' + pg.L.map(l => l.s).join('\n');
    }
    if (first && first.sv.staves.length) {
      const top = first.sv.staves[0].top,
        ls = first.L;
      const who = (root.Music && root.Music.instOf) || (() => null),
        S0 = first.sv.staves[0].S;
      let h = ls.filter(l => l.y < top && /[A-Za-z]{2}/.test(l.s)).sort((a, b) => b.size - a.size);
      /* words read from a picture are trusted only where they look like a title */ if (first.seen)
        h = h.filter(
          l =>
            l.size > S0 * 1.9 &&
            /\p{L}{3}/u.test(l.s) &&
            !TEMPO.test(l.s) &&
            !SECTION.test(l.s) &&
            !CREDIT.test(l.s) &&
            !who(l.s) &&
            !/=/.test(l.s),
        );
      if (h.length > 1 && isPart(h[0].s)) {
        const o = h.filter(
          l =>
            !isPart(l.s) && !TEMPO.test(l.s) && !SECTION.test(l.s) && !CREDIT.test(l.s) && l.size > S0 * 1.9,
        );
        if (o.length) h = o;
      }
      if (h[0]) song.title = h[0].s.replace(/^\d{1,3}\s*[.):]\s*/, '').trim() || h[0].s;
      const seenQ =
        first.seen &&
        ls
          .map(l => l.y < top + S0 * 5 && l.s.match(/(?:^|[\s,.;_])[Jd♩o)]{1,2}\s*[=\-–]\s*(\d{2,3})\s*$/))
          .find(Boolean);
      if (seenQ && +seenQ[1] >= 30 && +seenQ[1] <= 240) {
        const T = (song.bars[0] || { time: [4, 4] }).time;
        song.tempo = +seenQ[1] * (T[1] === 2 ? 2 : 1);
      } else if (state.q) song.tempo = state.q;
      else {
        const w = ls
          .map(
            l =>
              l.y < top + 30 &&
              l.s.match(
                /\b(larghetto|largo|lento|adagio|andantino|andante|moderato|allegretto|allegro|vivace|presto|alla marcia|march tempo)\b/i,
              ),
          )
          .find(Boolean);
        if (w)
          song.tempo =
            {
              largo: 50,
              larghetto: 62,
              lento: 56,
              adagio: 68,
              andante: 80,
              andantino: 88,
              moderato: 100,
              allegretto: 110,
              allegro: 126,
              vivace: 144,
              presto: 172,
            }[w[1].toLowerCase()] || 112;
      }
    }
    if (lost) song.notes.push('hidden');
    const head =
      first && first.sv.staves.length
        ? first.L.filter(l => l.y < first.sv.staves[0].top)
            .map(l => l.s)
            .join('\n')
        : '';
    song.name = me.name === 'Part' ? '' : me.name;
    let k = me.inst || instOf(song.name) || instOf(head) || null;
    song.src = k === 'anytrombone' ? 'valve' : k;
    song.inst = k;
    const C = root.Music && root.Music.CONCERT;
    if (!k && C && C.test(song.name)) song.concert = 1;
    /* a sign of the key can be lost from a photograph. A line whose key falls short, between lines that agree, has the key of its neighbours */
    if (first && first.seen) {
      const ln = [];
      song.bars.forEach((b, i) => {
        const l = ln[ln.length - 1];
        if (l && l.id === b.sys) l.z = i;
        else ln.push({ id: b.sys, a: i, z: i });
      });
      const K = i => ln[i] && song.bars[ln[i].a].key,
        E = i => ln[i] && song.bars[ln[i].z].key,
        less = (k, w) => k !== w && (k === 0 || (k * w > 0 && Math.abs(k) < Math.abs(w)));
      ln.forEach((l, i) => {
        const k = K(i),
          a = E(i - 1),
          b = K(i + 1),
          w =
            a !== undefined && b !== undefined
              ? a === b
                ? a
                : undefined
              : a === undefined
                ? b !== undefined && (b === K(i + 2) || ln.length === 2)
                  ? b
                  : undefined
                : a === E(i - 2)
                  ? a
                  : undefined;
        if (w !== undefined && less(k, w))
          for (let q = l.a; q <= l.z && song.bars[q].key === k; q++) song.bars[q].key = w;
      });
    }
    // coda signs: the last one marks the Coda itself, an earlier one the place to leave from
    if (codas.length) {
      const z = codas[codas.length - 1];
      if (
        !song.bars.some(b => b.coda) &&
        (codas.length > 1 || song.bars.some(b => b.tocoda)) &&
        song.bars[z.i]
      )
        song.bars[z.i].coda = 1;
      if (!song.bars.some(b => b.tocoda) && codas.length > 1 && codas[0].i > 0)
        song.bars[codas[0].i - 1].tocoda = 1;
    }
    // the jump comes before the Coda, never inside its first bar
    song.bars.forEach((b, i) => {
      if (b.jump && b.coda && i) {
        const p = song.bars[i - 1];
        p.jump = b.jump;
        if (b.al) p.al = b.al;
        delete b.jump;
        delete b.al;
      }
    });
    song.two = state.nb ? (state.tb || 0) / state.nb : 0;
    song.v = 4;
    song.marks = song.bars.reduce(
      (t, b) =>
        t +
        (b.jump ? 1 : 0) +
        b.notes.reduce(
          (u, n) => u + ['dyn', 'hp', 'art', 'ferm', 'ss', 'tmp', 'breath'].filter(k => n[k]).length,
          0,
        ),
      0,
    );
    song.scan = !song.bars.length && images > 0;
    song.empty = !song.bars.length;
    return song;
  }
  /* ---------- 6. a booklet: where each song starts and ends ---------- */
  /* the part of a page between two heights, as if it were a page of its own */
  function cut(pg, y0, y1) {
    const mid = b => (b.y0 + b.y1) / 2,
      on = y => y >= y0 && y < y1;
    if (pg.seen) {
      const ix = pg.sv.staves.map((s, i) => (on((s.top + s.bot) / 2) ? i : -1)).filter(i => i >= 0),
        T = ix.map(i => pg.sv.staves[i]);
      return Object.assign({}, pg, {
        limit: y1 < 1e8 ? y1 : undefined,
        prep: undefined,
        groups: undefined,
        L: undefined,
        words: (pg.words || []).filter(l => on(l.y - l.size * 0.35)),
        sv: {
          staves: T,
          H: pg.sv.H.filter(h => on(h.y)),
          V: pg.sv.V.filter(v => on((v.y0 + v.y1) / 2)),
          rest: [],
        },
        seen: {
          sym: pg.seen.sym
            .filter(q => ix.includes(q.st))
            .map(q => Object.assign({}, q, { st: ix.indexOf(q.st) })),
          beams: pg.seen.beams.filter(m => on(m.y)),
          curves: pg.seen.curves.filter(c => on(mid(c.b))),
          txt: pg.seen.txt.filter(t => on(t.y)),
        },
      });
    }
    return Object.assign({}, pg, {
      limit: y1 < 1e8 ? y1 : undefined,
      prep: undefined,
      sv: undefined,
      groups: undefined,
      L: undefined,
      shapes: pg.shapes.filter(s => on(mid(s.b))),
      hl: pg.hl.filter(l => on(l.y)),
      vl: pg.vl.filter(l => on((l.y0 + l.y1) / 2)),
      diag: pg.diag.filter(l => on((l.y0 + l.y1) / 2)),
      glyphs: pg.glyphs.filter(g => on(g.b ? mid(g.b) : g.y - g.size * 0.3)),
    });
  }
  /* nothing but the name of a player's part (1st Cornet, Trombone 2 in Bb): never the name of a piece */
  const PARTWORD =
    /\b(first|second|third|fourth|solo|repiano|ripieno|rep|principal|part|parts|in|and|or|the|i{1,3}|iv|sop(rano)?|alto|ten(or)?|bari(tone)?|bass|french|slide|valve|trumpets?|cornets?|cornetts?|flugel( ?horns?)?|flugels?|trombones?|horns?|euphoniums?|euph|tubas?|sousaphones?|basses|sax(ophone)?s?|clarinets?|flutes?|piccolos?|drums?|percussion|tpt|cnt|crt|tbn|hn|b ?b|e ?b|[abcdefg]|flat|treble|clef|t c|b c|tc|bc|\d+(st|nd|rd|th)?)\b/g;
  const isPart = t => {
    const k = String(t)
      .toLowerCase()
      .replace(/♭/g, 'b')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    return (
      !!k &&
      /[a-z]{3}/.test(k) &&
      /trump|corn|flug|tromb|horn|euph|tuba|sousa|bass|sax|clar|flut|picc|drum|percuss|tpt|cnt|crt|tbn|barit/.test(
        k,
      ) &&
      !k.replace(PARTWORD, '').trim()
    );
  };
  const TEMPO =
    /^(very |molto |poco |con |alla |tempo |in |rather |quite )*(largh|largo|lento|adagio|andant|moderat|allegr|vivace|presto|maestoso|cantabile|dolce|grave|slow|fast|lively|bright|gently|steady|smoothly|march(ing)? tempo|tempo di|swing|with |not too|freely|legato|marcato|espress|rit|rall|accel|a tempo|cresc|dim)/i;
  const SECTION =
    /^(trio|coda|to coda|chorus|verse|refrain|fine|intro(duction)?|interlude|bridge|da capo|dal segno|d\.? ?[cs]\.?( .*)?|solo|soli|tutti|ending|last time|first time|repeat|unison|descant|optional|play .*|\(.*\))[\s\d:.]*$/i;
  const CREDIT =
    /^(arr(\.|anged)|comp(\.|osed)|words|music|lyrics|text|tune|trad|by |copyright|\u00a9|©|\(c\)|edited|setting|page \d|www\.|http)/i;
  /* what one page shows, kept small so that a long booklet fits in a phone's memory */
  function survey(pg, no, instOf) {
    if (pg.seen) {
      const gs = systems(pg.sv);
      return {
        no,
        w: pg.w,
        h: pg.h,
        images: 0,
        L: (pg.words || []).map(l => ({ y: l.y, size: l.size, x: l.x, x1: l.x1, s: l.s })),
        sys: gs
          .map(g => {
            const a = g.s[0],
              z = g.s[g.s.length - 1],
              S = a.S,
              i = pg.sv.staves.indexOf(a),
              Q = pg.seen.sym.filter(q => q.st === i),
              end = pg.sv.V.some(
                v => v.w > S * 0.3 && Math.abs(v.x - a.x1) < S * 1.6 && v.y0 < a.top + S && v.y1 > a.bot - S,
              ),
              dots = Q.filter(q => q.c === 'dot' && q.x > a.x1 - S * 2.6 && Math.abs(q.p - 4) < 1.6).length;
            return {
              p: no,
              top: a.top,
              bot: z.bot,
              x0: a.x0,
              x1: a.x1,
              S,
              n: g.s.length,
              clef: (
                Q.filter(q => /^[fg]Clef/.test(q.c)).sort((a, b) => a.x - b.x)[0] || { c: ' ' }
              ).c[0].trim(),
              end: end ? (dots >= 2 ? 1 : 2) : 0,
              ts: Q.some(q => /^t(s|ime)/.test(q.c) && q.x < a.x0 + S * 14),
              num: 0,
            };
          })
          .sort((a, b) => a.top - b.top),
      };
    }
    const sv = (pg.sv = staves(pg)),
      gs = systems(sv),
      L = pageLines(pg);
    const sys = gs
      .map(g => {
        const a = g.s[0],
          z = g.s[g.s.length - 1],
          S = a.S,
          near = (b, x0, x1) => b && b.x0 > x0 && b.x1 < x1;
        const thick = [
          ...sv.V.map(v => ({ x: v.x, w: v.w, y0: v.y0, y1: v.y1 })),
          ...sv.rest
            .filter(s => !s.stroke)
            .map(s => ({ x: (s.b.x0 + s.b.x1) / 2, w: s.b.x1 - s.b.x0, y0: s.b.y0, y1: s.b.y1 })),
        ].some(
          v =>
            v.w > S * 0.3 &&
            v.w < S * 1 &&
            v.y1 - v.y0 > S * 3.5 &&
            Math.abs(v.x - a.x1) < S * 1.1 &&
            v.y0 < a.top + S &&
            v.y1 > a.bot - S,
        );
        const small = [...pg.glyphs.filter(q => q.b).map(q => q.b), ...sv.rest.map(q => q.b)],
          dots = small.filter(
            b =>
              near(b, a.x1 - S * 2.4, a.x1 - S * 0.3) &&
              b.x1 - b.x0 < S * 0.8 &&
              b.x1 - b.x0 > S * 0.15 &&
              b.y1 - b.y0 < S * 0.8 &&
              b.y0 > a.top + S * 0.8 &&
              b.y1 < a.bot - S * 0.8,
          ).length;
        /* a time signature is printed where a piece begins, and seldom again */
        let ts = false,
          clef = '';
        for (const q of [...pg.glyphs.filter(q => q.b), ...sv.rest.filter(q => q.polys && !q.stroke)]) {
          const b = q.b;
          if (
            !b ||
            b.x0 < a.x0 ||
            b.x1 > a.x0 + S * 14 ||
            b.y0 < a.top - S * 0.6 ||
            b.y1 > a.bot + S * 0.6 ||
            b.y1 - b.y0 < S * 1.2
          )
            continue;
          const c = classify(q.polys, b, S);
          if (c && /^[fg]Clef/.test(c.c) && c.s > 0.6 && !clef) clef = c.c[0];
          if (c && /^ts/.test(c.c) && c.s > 0.6) ts = true;
        }
        const n = L.find(
          l =>
            /^\d+$/.test(l.s) &&
            Math.abs(l.x - a.x0) < S * 3.2 &&
            l.y < a.top &&
            a.top - l.y < S * 4.5 &&
            l.size < S * 2.6,
        );
        return {
          p: no,
          top: a.top,
          bot: z.bot,
          x0: a.x0,
          x1: a.x1,
          S,
          n: g.s.length,
          clef,
          end: thick ? (dots >= 2 ? 1 : 2) : 0,
          ts,
          num: n ? +n.s : 0,
        };
      })
      .sort((a, b) => a.top - b.top);
    return {
      no,
      w: pg.w,
      h: pg.h,
      images: pg.images,
      sys,
      L: L.map(l => ({ y: l.y, size: l.size, x: l.x, x1: l.x1, s: l.s.trim() })).filter(l => l.s),
    };
  }
  /* put the pages together: which lines of music begin a song, and what it is called */
  function split(P, instOf) {
    const S = P.flatMap(p => p.sys),
      out = [];
    if (!S.length) return null;
    /* words that come back at the same height on page after page are a running head, not a title */
    const heads = {};
    P.forEach(p => {
      const t = p.sys[0] ? p.sys[0].top : 1e9;
      new Set(
        p.L.filter(l => l.y < t).map(
          l =>
            norm(l.s)
              .replace(/\b\d+\b/g, '')
              .trim() +
            '@' +
            Math.round(l.y / 6),
        ),
      ).forEach(k => (heads[k] = (heads[k] || 0) + 1));
    });
    const runs = l => {
      const k = norm(l.s)
          .replace(/\b\d+\b/g, '')
          .trim(),
        y = Math.round(l.y / 6);
      return (
        Math.max(heads[k + '@' + y] || 0, heads[k + '@' + (y - 1)] || 0, heads[k + '@' + (y + 1)] || 0) >=
        Math.max(3, P.filter(p => p.sys.length).length * 0.3)
      );
    };
    const xs = S.map(s => s.x0).sort((a, b) => a - b),
      left = xs[xs.length >> 1],
      numbered = S.filter(s => s.num > 1).length > S.length * 0.35;
    const names = {};
    let prev = null,
      cur = null,
      tail = [];
    for (const p of P) {
      let from = -1e9;
      p.sys.forEach((s, k) => {
        const above = p.L.filter(l => l.y > from + s.S * 0.8 && l.y < s.top - s.S * 0.2),
          running = k ? [] : above.filter(runs);
        let free = above.filter(l => !running.includes(l));
        /* a title can be left at the foot of a page, with its music overleaf */
        const most = L =>
            L.filter(l => /[\p{L}]{3}/u.test(l.s) && !CREDIT.test(l.s) && !instOf(l.s)).reduce(
              (a, l) => Math.max(a, l.size),
              0,
            ),
          foot =
            !k &&
            (most(tail) > most(free) * 1.15 ||
              !free.some(
                l => /[\p{L}]{3}/u.test(l.s) && !CREDIT.test(l.s) && !instOf(l.s) && !TEMPO.test(l.s),
              ));
        if (foot) free = [...tail, ...free];
        if (!k)
          above.forEach(l => {
            if (l.s.length < 40 && instOf(l.s)) {
              const key = norm(l.s);
              (names[key] = names[key] || { s: l.s, n: 0 }).n++;
            }
          });
        const isName = l =>
          l.s.length < 34 && instOf(l.s) && l.size <= Math.max(...free.map(q => q.size), 0) - 0.1;
        const T = free.filter(
          l =>
            /[\p{L}]{2}/u.test(l.s) &&
            l.s.length < 90 &&
            !TEMPO.test(l.s) &&
            !SECTION.test(l.s) &&
            !CREDIT.test(l.s) &&
            !isName(l) &&
            !isPart(l.s) &&
            !/[=♩]/.test(l.s) &&
            l.size > s.S * 1.9,
        );
        T.sort((a, b) => b.size - a.size || a.y - b.y);
        let t = T[0];
        const no = q => q && q.s.match(/^(?:no\.?|hymn|song|tune)?\s*(\d{1,4})\s*[.):\-–]?\s+(\D.*)$/i),
          mid = q => Math.abs((q.x + q.x1) / 2 - (s.x0 + s.x1) / 2) < (s.x1 - s.x0) * 0.09;
        let pts = 0,
          num = '';
        if (t) {
          const m = no(t);
          const lone = free.find(
            l =>
              l !== t &&
              /^(?:no\.?|hymn|song|tune)?\s*\d{1,4}\s*[.):]?$/i.test(l.s) &&
              l.size >= t.size * 0.65 &&
              Math.abs(l.y - t.y) < t.size * 2.4,
          );
          num = m ? m[1] : lone ? lone.s.match(/\d+/)[0] : '';
          pts = t.size >= s.S * 2.5 ? 3 : num || mid(t) ? 2 : 0;
          if (pts === 3 && !num && !mid(t) && t.x > s.x0 + (s.x1 - s.x0) * 0.3) pts = 1;
        }
        const title = t ? (no(t) ? no(t)[2] : t.s).replace(/\s+/g, ' ').trim() : '',
          again =
            cur &&
            title &&
            cur.title &&
            (norm(title) === norm(cur.title) ||
              (norm(title).includes(norm(cur.title)) && norm(cur.title).length > 5));
        const mark =
          (prev ? prev.end : 2) +
          (s.ts ? 2 : 0) +
          (numbered && !s.num ? 2 : 0) +
          (s.x0 > left + s.S * 1.5 ? 1 : 0) +
          (cur && num && +num === +cur.no + 1 ? 3 : 0) -
          (s.num > 1 ? 4 : 0);
        /* in a score of several staves the first line of a song always shows its time signature or its number */
        const inside = s.n > 1 && !s.ts && !num;
        if (
          !cur ||
          (!again &&
            !inside &&
            (pts + mark >= 5 ||
              (pts >= 2 && prev.end === 2 && !(s.num > 1)) ||
              (pts === 0 && mark >= 4 && prev.end === 2 && s.ts && (!numbered || !s.num))))
        ) {
          const y =
            t && pts
              ? Math.min(
                  ...free
                    .filter(
                      l =>
                        Math.abs(l.y - t.y) < t.size * 2.4 &&
                        (l === t || /^(?:no\.?|hymn|song|tune)?\s*\d{1,4}\s*[.):]?$/i.test(l.s)),
                    )
                    .map(l => l.y - l.size * 1.15),
                )
              : k
                ? (from + s.top) / 2
                : -1e9;
          const by =
            free
              .filter(
                l =>
                  l !== t &&
                  l.x1 > s.x0 + (s.x1 - s.x0) * 0.62 &&
                  /[\p{L}]{3}/u.test(l.s) &&
                  !TEMPO.test(l.s) &&
                  !SECTION.test(l.s) &&
                  !instOf(l.s) &&
                  l.size < (t ? t.size : 99) &&
                  (!t || l.y > t.y - t.size),
              )
              .map(l => l.s)[0] || '';
          cur = {
            no: num,
            title: pts ? title : '',
            by,
            p: p.no,
            y: k ? y : -1e9,
            sys: [],
            score: pts + mark,
          };
          out.push(cur);
        }
        cur.sys.push({ p: p.no, top: s.top, bot: s.bot, x0: s.x0, x1: s.x1, S: s.S, n: s.n });
        prev = s;
        from = s.bot;
      });
      if (p.sys.length) {
        const z = p.sys[p.sys.length - 1];
        tail = p.L.filter(l => l.y > z.bot + z.S * 2 && !runs(l) && !/^[-– ]*\d+[-– ]*$/.test(l.s)).map(l =>
          Object.assign({}, l, { y: l.y - p.h }),
        );
      } else tail = [];
    }
    /* a double bar and a new time signature also stand in the middle of a song. Only a title or a number makes a new one:
       when most of the pieces have neither, they all belong to the song before them */
    const own = s => !!(s.title || s.no),
      loose = out.filter((s, i) => i && !own(s)).length,
      all = out.slice(),
      join = L =>
        L.reduce((a, s) => {
          if (a.length && !own(s)) a[a.length - 1].sys = a[a.length - 1].sys.concat(s.sys);
          else a.push(Object.assign({}, s));
          return a;
        }, []);
    if (loose && (out.filter(own).length < 2 || loose > out.length / 2))
      out.splice(0, out.length, ...join(out));
    const cover = P.filter(p => !p.sys.length && p.no < (S[0].p || 0))
        .flatMap(p => p.L)
        .filter(l => /[\p{L}]{3}/u.test(l.s) && !CREDIT.test(l.s))
        .sort((a, b) => b.size - a.size)[0],
      run = P.flatMap(p =>
        p.L.filter(
          l =>
            p.sys[0] &&
            l.y < p.sys[0].top &&
            runs(l) &&
            /[\p{L}]{3}/u.test(l.s) &&
            !instOf(l.s) &&
            !TEMPO.test(l.s) &&
            !SECTION.test(l.s) &&
            !CREDIT.test(l.s),
        ),
      ).sort((a, b) => b.size - a.size)[0],
      part = Object.values(names).sort((a, b) => b.n - a.n)[0],
      many = Object.keys(names).length > 1;
    /* where the running head ends on each page: a song is read without it */
    const skip = {};
    for (const p of P) {
      if (!p.sys.length) continue;
      const h = p.L.filter(l => l.y < p.sys[0].top && runs(l) && !(many && instOf(l.s)));
      if (h.length) skip[p.no] = Math.max(...h.map(l => l.y)) + 0.5;
    }
    return {
      songs: out,
      /* the pieces as they were before they were put together, should it be a booklet after all */
      pieces: all.length > out.length ? all : null,
      skip,
      bass: S.filter(s => s.clef === 'f').length > S.length / 2,
      many: S.filter(s => s.n > 1).length > S.length / 2,
      name: (cover || run || { s: '' }).s.replace(/\s*\d+$/, '').slice(0, 80),
      inst: part && part.n >= Math.max(1, P.length * 0.2) ? instOf(part.s) : null,
      scans: P.filter(p => p.images && !p.sys.length && p.L.length < 4).map(p => p.no + 1),
      pages: P.length,
      titles: new Set(out.map(s => norm(s.title)).filter(Boolean)).size,
    };
  }
  /* the pieces of each page that belong to song k */
  const rangeOf = (songs, k, last, skip = {}) => {
    const a = songs[k],
      b = songs[k + 1],
      out = [],
      end = b ? (b.y > -1e8 ? b.p : b.p - 1) : last;
    for (let p = a.p; p <= Math.max(a.p, end); p++) {
      const r = { p };
      if (p === a.p && a.y > -1e8) r.y0 = a.y;
      else if (skip[p]) r.y0 = skip[p];
      if (b && p === b.p && b.y > -1e8) r.y1 = b.y;
      if (a.sys.some(s => s.p === p)) out.push(r);
    }
    return out;
  };
  async function outline(doc, OPS, opt = {}) {
    const instOf = opt.instOf || (root.Music && root.Music.instOf) || (() => null),
      P = [],
      T = [];
    for (let i = 1; i <= doc.numPages; i++) {
      if (opt.progress && opt.progress(i, doc.numPages) === false) return null;
      const page = opt.scans && opt.scans[i - 1] && !opt.scans[i - 1].ky ? null : await doc.getPage(i);
      if (page) ahead(doc, i - 1, x => opt.scans && opt.scans[x]);
      let pg = page ? await extract(page, OPS) : opt.scans[i - 1];
      if (page && opt.scan && pg.images && !staves(pg).staves.length)
        pg = (await opt.scan(i - 1, page)) || pg;
      P.push(survey(pg, i - 1, instOf));
      T.push(systems(pg.sv).map(g => g.s.map(a => Object.assign(traits(pg, a), { top: a.top }))));
      if (page && opt.cache && opt.cache.size < (opt.most || 24) && !pg.seen) opt.cache.set(i - 1, pg);
      if (page && page.cleanup) page.cleanup();
      if (i % 3 === 0) await new Promise(r => setTimeout(r));
    }
    /* staves that sound together are one line of the score */
    T.forEach(G => G.sort((a, b) => a[0].top - b[0].top));
    together(T).forEach((J, i) => {
      if (J.length < P[i].sys.length)
        P[i].sys = J.map(ix => {
          const L = ix.map(q => P[i].sys[q]);
          return Object.assign({}, L[0], {
            bot: Math.max(...L.map(s => s.bot)),
            n: L.reduce((a, s) => a + s.n, 0),
            ts: L.some(s => s.ts),
          });
        });
    });
    const o = split(P, instOf);
    if (!o) return null;
    const parts = o.songs.filter(s => instOf(s.title)).length;
    o.booklet =
      (o.titles >= 2 || (o.songs.length >= 3 && o.songs.filter(s => s.title || s.no).length >= 2)) &&
      parts < o.songs.length * 0.4;
    return o;
  }
  root.Reader = {
    isPart,
    outline,
    rangeOf,
    cut,
    choirPlan,
    singers,
    KEYS,
    PERC,
    readPdf,
    extract,
    readPage,
    staves,
    classify,
    setTemplates,
    mask,
    hex,
    boxOf,
    G,
    skip: f => {
      skipFont = f;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
