/* ---- fingered PDF ---- */
async function makePdf(every, look = 'new', big) {
  await need(PDFLIB);
  const P = window.PDFLib,
    col = P.rgb(0.72, 0.1, 0.08);
  every = every && band();
  if (look !== 'orig' || !hasPages(every)) return engraved(P, col, every ? rec.tracks : [tr()], big);
  if (every) {
    const out = await P.PDFDocument.create();
    for (const f of rec.files) {
      const T = rec.tracks.filter(t => rec.files[t.file] === f && t.song.sys.length);
      if (!f.pdf || !T.length) continue;
      const d = await P.PDFDocument.load(await printed(T, f, P, col));
      (await out.copyPages(d, d.getPageIndices())).forEach(p => out.addPage(p));
    }
    return out.save();
  }
  return printed([tr()], file(), P, col);
}
/* can the fingerings go onto the player's own printed pages? */
const hasPages = every =>
  !rec.voices &&
  /* a score that was changed in the editor no longer matches its paper */
  !rec.orig &&
  !isShort() &&
  (every ? rec.tracks : [tr()]).every(t => {
    const f = rec.files && rec.files[t.file];
    return f && f.pdf && !f.scanned && t.song.sys.length;
  }) &&
  (every ? rec.tracks : [tr()]).some(t => /valve|slide/.test(INST[t.set.inst].kind));
/* fingerings written into the original pages, below the staff wherever there is room */
async function printed(T, f, P, col) {
  const out = await P.PDFDocument.load(f.pdf.slice(0), { ignoreEncryption: true }),
    bold = await out.embedFont(P.StandardFonts.HelveticaBold),
    d = await openDoc(f),
    inv = [];
  for (let i = 1; i <= d.numPages; i++) inv.push((await d.getPage(i)).getViewport({ scale: 1 }));
  const pages = out.getPages();
  for (const { song, set } of T) {
    if (!/valve|slide/.test(INST[set.inst].kind)) continue;
    const items = [];
    Music.chains(song).forEach(c => {
      const g = c.map(([i, j]) => ({ b: song.bars[i], n: song.bars[i].notes[j] }));
      const f = g[0];
      if (f.n.x === undefined) return;
      const same = g.filter(q => q.b.sys === f.b.sys && q.n.x !== undefined);
      items.push({ sys: f.b.sys, x: (f.n.x + same[same.length - 1].n.x) / 2, f: f.n.fg, b: f.b });
    });
    const by = {};
    items.forEach(t => (by[t.sys] = by[t.sys] || []).push(t));
    for (const id in by) {
      const L = by[id].sort((a, b) => a.x - b.x),
        y = song.sys.find(s => s.id === +id),
        S = y.S,
        size = S * 1.75;
      const W = (f, t) => bold.widthOfTextAtSize(Music.label(f, t), size);
      let tight = false;
      for (let k = 0; k + 1 < L.length; k++)
        if ((W(L[k].f) + W(L[k + 1].f)) / 2 + S * 0.3 > L[k + 1].x - L[k].x) tight = true;
      const obs = y.obs || [];
      const next = song.sys
        .filter(s => s.page === y.page && s.top > y.bot)
        .reduce((a, s) => Math.min(a, s.top), y.next ?? 1e9);
      let best = null;
      for (let o = 1.1; o < 9; o += 0.35) {
        const t = y.bot + o * S,
          b = t + size * 0.76;
        if ((b > next - S * 2.2 || b > (y.lim || 1e9) - S * 0.2) && best) break;
        let hit = 0;
        for (const q of L) {
          const w = W(q.f, tight) / 2 + S * 0.12;
          if (obs.some(r => r[0] < q.x + w && r[2] > q.x - w && r[1] < b + S * 0.12 && r[3] > t - S * 0.12))
            hit++;
        }
        const c = hit + o * 0.02;
        if (!best || c < best.c) best = { c, b, hit };
        if (!hit) break;
      }
      const pg = pages[y.page],
        v = inv[y.page];
      for (const q of L) {
        const t = Music.label(q.f, tight),
          w = W(q.f, tight);
        const [px, py] = v.convertToPdfPoint(q.x - w / 2, best.b);
        pg.drawText(t, { x: px, y: py, size, font: bold, color: col, rotate: P.degrees(v.rotation) });
      }
    }
  }
  // a document with many parts: keep only the pages of these
  const keep = new Set(T.flatMap(t => t.song.sys.map(y => y.page)));
  for (let i = out.getPageCount() - 1; i >= 0; i--) if (!keep.has(i)) out.removePage(i);
  return out.save();
}
/* parts set out afresh, the way a publisher would: the title in the middle, the player's name at the left, long rests
   gathered, lines and pages evenly filled, and every part starting on a page of its own */
async function pen(P, col) {
  const out = await P.PDFDocument.create(),
    F = P.StandardFonts,
    font = {
      f: await out.embedFont(F.HelveticaBold),
      t: await out.embedFont(F.TimesRomanBold),
      i: await out.embedFont(F.TimesRomanBoldItalic),
      r: await out.embedFont(F.TimesRoman),
    },
    ink = P.rgb(0, 0, 0),
    W = 595.28,
    H = 841.89,
    mx = 40,
    top = 44,
    foot = 46,
    w = W - 2 * mx;
  out.setCreator('NoteBook');
  const ok = s =>
    String(s)
      .replace(/[–—]/g, '-')
      .replace(/[‘’ʼ]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/…/g, '...')
      .replace(/[^\x20-\x7e\xa0-\xff♭♯♩ĩũĨŨ]/g, c => c.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
      .replace(/[^\x20-\x7e\xa0-\xff♭♯♩ĩũĨŨ]/g, '');
  /* words, with ♭ ♯ ♩ drawn from the music font, which the plain fonts lack */
  const TIL = { ĩ: 'i', ũ: 'u', Ĩ: 'I', Ũ: 'U' },
    /* letter by letter, because the pages are written without the closer pairs that a whole word is measured with */ tw =
      (f, t, z) => {
        let w = 0;
        for (const c of t) w += f.widthOfTextAtSize(c, z);
        return w;
      },
    bits = (s, f, z) =>
      ok(s)
        .split(/([♭♯♩ĩũĨŨ])/)
        .filter(Boolean)
        .map(t =>
          /[♭♯]/.test(t)
            ? { g: t === '♭' ? 'flat' : 'sharp', w: z * 0.38 }
            : t === '♩'
              ? { q: 1, w: z * 0.5 }
              : TIL[t]
                ? { t: TIL[t], til: t === 'ũ' ? 0 : 0.18, w: tw(f, TIL[t], z) }
                : { t, w: tw(f, t, z) },
        ),
    wide = (s, f, z) => bits(s, f, z).reduce((q, b) => q + b.w, 0);
  const write = (pg, s, x, y, z, f, color = ink, at = 0) => {
    const B = bits(s, f, z);
    x -= B.reduce((q, b) => q + b.w, 0) * at;
    for (const b of B) {
      if (b.t) {
        pg.drawText(b.t, { x, y, size: z, font: f, color });
        if (b.til !== undefined)
          pg.drawText('\u02dc', {
            x: x + (b.w - f.widthOfTextAtSize('\u02dc', z)) / 2,
            y: y + z * b.til,
            size: z,
            font: f,
            color,
          });
      } else if (b.g)
        pg.drawSvgPath(flip(GLYPHS[b.g][0]), {
          x: x + z * 0.05,
          y: y + z * (b.g === 'flat' ? 0.25 : 0.36),
          scale: (z * 0.32) / 250,
          color,
        });
      else {
        const k = z * 0.3;
        pg.drawSvgPath(flip(GLYPHS.headBlack[0]), { x, y: y + k * 0.5, scale: k / 250, color });
        pg.drawLine({
          start: { x: x + k * 1.12, y: y + k * 0.6 },
          end: { x: x + k * 1.12, y: y + k * 3.7 },
          thickness: k * 0.13,
          color,
        });
      }
      x += b.w;
    }
  };
  const paint = (pg, L, x0, y0, s) => {
    const X = v => x0 + v,
      Y = v => y0 - v;
    for (const o of L.ops) {
      switch (o[0]) {
        case 'g':
          pg.drawSvgPath(flip(GLYPHS[o[1]][0]), { x: X(o[2]), y: Y(o[3]), scale: o[4] / 250, color: ink });
          break;
        case 'o':
          if (!o[5])
            pg.drawCircle({
              x: X(o[1]),
              y: Y(o[2]),
              size: o[3],
              borderColor: col,
              borderWidth: 0.5,
              ...(o[4] ? { color: col } : {}),
            });
          break;
        case 'l':
          pg.drawLine({
            start: { x: X(o[1]), y: Y(o[2]) },
            end: { x: X(o[3]), y: Y(o[4]) },
            thickness: o[5],
            color: ink,
          });
          break;
        case 'p':
          pg.drawSvgPath('M' + o[1].join(' ') + 'Z', { x: x0, y: y0, color: ink });
          break;
        case 'c': {
          const [, a, b, c, h, t] = o,
            q = (c - a) * 0.25;
          pg.drawSvgPath(
            `M${a} ${b}C${a + q} ${b + h} ${c - q} ${b + h} ${c} ${b}C${c - q} ${b + h + t * Math.sign(h)} ${a + q} ${b + h + t * Math.sign(h)} ${a} ${b}Z`,
            { x: x0, y: y0, color: ink },
          );
          break;
        }
        case 'f':
          write(pg, o[1], X(o[2]), Y(o[3]), o[4], font.f, col, 0.5);
          break;
        case 't':
          write(pg, o[1], X(o[2]), Y(o[3]), o[4], o[5] ? font.i : font.t, ink, 0.5);
      }
    }
  };
  return { out, font, ink, W, H, mx, top, foot, w, write, wide, paint };
}
async function engraved(P, col, T, big) {
  const { out, font, ink, W, H, mx, top, foot, w, write, wide, paint } = await pen(P, col),
    title = rec.title || rec.tracks[0].song.title || '';
  out.setTitle(title);
  for (const t of T) {
    const v0 = Music.view(t.song, t.set),
      v = Engrave.gather(v0),
      f = v.bars[0].notes[0] || {},
      known = [t, ...rec.tracks].find(q => q.song.tempo && !q.song.guess),
      tempo = f.tmp || !known ? '' : '♩ = ' + Math.round(known.song.tempo),
      name = trackName(t),
      many = rec.tracks.length > 1,
      head = tempo ? 22 : 10;
    const first = top + (title ? 30 : 0) + 26 + head,
      next = top + 24;
    /* lay it out at one size; the first page starts lower because of the title */
    const lay = s => {
      const L = Engrave.breaks(v, w / s, 8).map((ix, k, A) =>
          Engrave.line(v, ix, w, s, { last: k === A.length - 1, num: 'line' }),
        ),
        gap = s * 1.3,
        G = [];
      const room = p => H - foot - (p ? next : first);
      let c = [],
        y = 0;
      for (const l of L) {
        if (c.length && y + l.h > room(G.length)) {
          G.push(c);
          c = [];
          y = 0;
        }
        c.push(l);
        y += l.h + gap;
      }
      if (c.length) G.push(c);
      /* share the lines out, so that the last page is not left with one or two */
      for (let k = 0; k < 40 && G.length > 1; k++) {
        const z = G.length - 1,
          sum = q => q.reduce((q, l) => q + l.h + gap, 0),
          fill = G.map((q, p) => sum(q) / room(p));
        let moved = false;
        for (let p = z; p > 0; p--) {
          const l = G[p - 1][G[p - 1].length - 1];
          if (G[p - 1].length > 1 && fill[p] + (l.h + gap) / room(p) < fill[p - 1] - 0.02) {
            G[p].unshift(G[p - 1].pop());
            moved = true;
            break;
          }
        }
        if (!moved) break;
      }
      return { G, s, gap, room };
    };
    const S0 = big ? 6.6 : 5.4;
    let D = lay(S0);
    for (const k of [0.96, 0.92, 0.88]) {
      const q = lay(S0 * k);
      if (q.G.length < D.G.length) {
        D = q;
        break;
      }
    }
    /* a short piece may as well be easy to read */
    const full = d => d.G[0].reduce((q, l) => q + l.h + d.gap, 0) / d.room(0);
    if (D.G.length === 1 && full(D) < 0.5)
      for (const k of [1.25, 1.15]) {
        const q = lay(S0 * k);
        if (q.G.length === 1 && full(q) < 0.75) {
          D = q;
          break;
        }
      }
    D.G.forEach((G, p) => {
      const pg = out.addPage([W, H]);
      let y;
      if (!p) {
        if (title) {
          let z = 22;
          while (z > 13 && wide(title, font.t, z) > w) z--;
          write(pg, title, W / 2, H - top - 14, z, font.t, ink, 0.5);
        }
        const ny = H - top - (title ? 30 : 0) - 14;
        write(pg, name, mx, ny, 13, font.t);
        if (tempo) write(pg, tempo, mx + D.s * 0.5, ny - 20, 11.5, font.t);
        y = H - first;
      } else {
        write(pg, name, mx, H - top - 6, 10.5, font.r);
        write(pg, title, W / 2, H - top - 6, 10.5, font.r, ink, 0.5);
        write(pg, String(p + 1), W - mx, H - top - 6, 10.5, font.r, ink, 1);
        y = H - next;
      }
      const used = G.reduce((q, l) => q + l.h, 0) + D.gap * (G.length - 1),
        more =
          G.length > 1
            ? Math.min(
                p === D.G.length - 1 && D.G.length === 1 ? D.s * 3 : D.s * 5.5,
                (D.room(p) - used) / (G.length - 1),
              )
            : 0;
      for (const l of G) {
        paint(pg, l, mx, y, D.s);
        y -= l.h + D.gap + Math.max(0, more);
      }
    });
  }
  return out.save();
}
/* font outlines have y upwards; the PDF helper expects y downwards */
const flipC = {};
const flip = d =>
  flipC[d] ||
  (flipC[d] = d.replace(/([MLHVCQSTZ])([^MLHVCQSTZ]*)/g, (_, c, a) => {
    const v = (a.match(/-?\d*\.?\d+/g) || []).map(Number);
    return c + (c === 'H' ? v : c === 'V' ? v.map(n => -n) : v.map((n, i) => (i % 2 ? -n : n))).join(' ');
  }));
