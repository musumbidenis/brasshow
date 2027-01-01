/* ---- play view: my part (whole page, or close up), the full score, or the band on stage ---- */
const land = () => innerWidth > innerHeight && innerHeight < 520,
  page = () => tab === 'my' && (isFull() || (!focus && !land())),
  side = () => V.layout === 'side',
  flow = () => page() || (tab === 'my' && side());
/* with room for it, the buttons of the band join the top row */
const roomy = () => innerWidth >= 900 && !land();
function setMode() {
  if (roomy()) {
    if ($('near').parentNode.tagName === 'NAV') $('seg').after($('near'));
  } else if ($('near').parentNode.tagName !== 'NAV') document.querySelector('nav').append($('near'));
  const c = $('play').classList;
  c.toggle('score', tab !== 'my');
  c.toggle('onstage', tab === 'stage');
  c.toggle('close', tab === 'my' && !page());
  c.toggle('page', page());
  c.toggle('side', side());
  document.body.classList.toggle('land', land());
  document
    .querySelectorAll('#seg button')
    .forEach(b => b.setAttribute('aria-pressed', (b.dataset.v === 'my') === (tab === 'my')));
  mix();
  $('myTab').setAttribute(
    'aria-label',
    trackName(tr()) + (tab === 'my' ? ', alone. Choose another instrument' : ', alone'),
  );
  const q = $('horn').querySelector('.scale');
  if (q) q.setAttribute('viewBox', page() ? '104 0 172 46' : '0 0 424 46');
  $('near').hidden = !band() || tab === 'my';
  $('full1').hidden = tab !== 'my' && !roomy();
  $('stage').title = focus ? 'Show the whole page' : 'Show the instrument larger';
}
/* keep the line being played in sight, the way the reader likes it */
function follow(y, h, first) {
  const S = $('sheet'),
    H = S.clientHeight,
    calm = first || matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (V.follow === 'off' && !first) return;
  let to = V.follow === 'middle' ? y - (H - h) / 2 : y - H * 0.06;
  if (V.follow === 'need' && !first && y >= S.scrollTop && y + h <= S.scrollTop + H) return;
  S.scrollTo({ top: Math.max(0, to), behavior: calm ? 'auto' : 'smooth' });
}
/* one long line: slide the music under the eye */
function glide(x) {
  const S = $('sheet'),
    W = S.clientWidth;
  if (V.follow === 'off') return;
  const at = V.follow === 'middle' ? 0.5 : 0.3;
  if (V.follow === 'need' && !playing && x > S.scrollLeft + W * 0.05 && x < S.scrollLeft + W * 0.9) return;
  S.scrollLeft = Math.max(0, x - W * at);
}
const xIn = (G, B, b, t) => B.n0 + (G.at(b.i, Math.max(0, t - b.t)) / G.sum(b.i)) * B.nw;
$('seg').onclick = e => {
  const b = e.target.closest('[data-v]');
  if (!b) return;
  if (b.dataset.v === 'my' && tab === 'my') return whoPlays();
  tab = b.dataset.v === 'my' ? 'my' : V.tiles ? 'stage' : 'score';
  setMode();
  drawTiles();
  lay = flay = null;
  paint(true);
};
$('stage').onclick = () => {
  if (land() || tab !== 'my') return;
  focus = !focus;
  mem.set('focus', focus ? 1 : 0);
  setMode();
  lay = null;
  paint(true);
};
$('stage').onkeydown = e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    $('stage').click();
  }
};
function layout() {
  fit1(1);
  /* sideways there is room for just two lines: let them fill it */
  if (!land() || tab !== 'my' || page() || side() || lay.L.length < 2) return lay;
  const h = (lineOf(0).h + (song.reed ? 0 : lineOf(1).h + 4)) / (V.zoom / 100),
    f = Math.min(1.35, ($('sheet').clientHeight - 10) / h, lay.w / 36 / (lay.s / (V.zoom / 100)));
  return f > 1.03 ? fit1(f) : lay;
}
function fit1(more) {
  const full = Math.min(1180, $('sheet').clientWidth - 28 || 340),
    w = full,
    big = page()
      ? w < 520
        ? w / 43
        : Math.min(9.5, w / 60)
      : tab === 'stage'
        ? Math.min(9, w / 45)
        : land()
          ? Math.min(w / 44, (innerHeight - 120) / 29)
          : Math.min(17, w / (w < 520 ? 31 : 46));
  const s = Math.max(4, Math.max(6.2, big) * (tab === 'stage' ? 1 : V.zoom / 100)) * more,
    at = {};
  if (tab === 'my' && side()) {
    const lens = con ? con.lens : shown.bars.map(Music.barSum),
      G = Engrave.grid([shown], lens),
      L = [shown.bars.map((_, i) => i)];
    L[0].forEach(i => (at[i] = 0));
    return (lay = {
      w: L[0].reduce((t, i, k) => t + G.w[i] + G.hd[i](k === 0), 0) * s,
      s,
      L,
      at,
      G,
      cache: {},
    });
  }
  const L = Engrave.pack(shown, w / s, 0, shown.bars.length, w < 520 ? (page() ? 3 : 2) : page() ? 5 : 4);
  L.forEach((l, k) => l.forEach(i => (at[i] = k)));
  return (lay = { w, s, L, at, cache: {} });
}
const lineOf = k =>
  lay.cache[k] ||
  (lay.cache[k] = Engrave.line(
    shown,
    lay.L[k],
    lay.w,
    lay.s,
    Object.assign({ last: k === lay.L.length - 1, grid: lay.G }, LOOK()),
  ));
let shownKey = '',
  curKey = '',
  curLn = -1;
const evIn = (E, t) => {
    let a = 0,
      b = E.length - 1;
    while (a < b) {
      const m = (a + b + 1) >> 1;
      if (E[m].t <= t + 0.02) a = m;
      else b = m - 1;
    }
    return a;
  },
  evAt = t => evIn(TL.ev, t);
/* the small instruments of the whole band */
let tiles = [];
function drawTiles() {
  const el = $('band');
  el.innerHTML = '';
  tiles = [];
  if (tab !== 'stage' || !band()) return;
  const ix = seen();
  ix.sort((a, b) => (RANK[rec.tracks[a].set.inst] ?? 99) - (RANK[rec.tracks[b].set.inst] ?? 99) || a - b);
  const n = ix.length;
  $('band').style.setProperty(
    '--n',
    land()
      ? n <= 4
        ? 2
        : 3
      : innerWidth > 700
        ? Math.min(6, Math.ceil(Math.sqrt(n * 1.6)))
        : n <= 6 && n !== 3
          ? 2
          : 3,
  );
  $('band').classList.toggle('many', n > 6 || (n === 3 && slim()));
  ix.forEach(i => {
    const t = rec.tracks[i],
      b = document.createElement('button');
    b.className = 'tile' + (i === rec.cur ? ' me' : '');
    b.dataset.p = i;
    b.innerHTML = `<span class="nm">${esc(trackName(t))}</span><span class="hn"></span><strong></strong>`;
    el.append(b);
    tiles.push({
      i,
      b,
      h: Instrument.mount(b.querySelector('.hn'), t.set.inst),
      n: b.querySelector('strong'),
      v: i === rec.cur ? shown : Music.view(PS[i], t.set),
      k: -1,
    });
  });
  requestAnimationFrame(() => {
    const m = el.querySelector('.me');
    if (m && m.offsetTop - el.offsetTop + m.offsetHeight > el.clientHeight)
      el.scrollTop = m.offsetTop - el.offsetTop - el.clientHeight + m.offsetHeight + 10;
  });
}
$('band').onclick = e => {
  const b = e.target.closest('[data-p]');
  if (b) setCur(+b.dataset.p);
};
function playTiles(look) {
  for (const q of tiles) {
    const T = TLs[q.i],
      e = T.ev[evIn(T.ev, look)];
    if (e === q.e) continue;
    q.e = e;
    const on = !e.n.r && heard(rec.tracks[q.i]);
    q.b.classList.toggle('rest', !on);
    const I = rec.tracks[q.i].set.inst;
    q.h.live = playing;
    if (!(e.n.r && INST[I].kind === 'slide')) q.h.set(light(e.n, I));
    q.n.textContent =
      e.n.r || (e.n.k && INST[I].kind === 'perc') ? '' : Music.nameOf(q.v.bars[e.i].notes[e.j]);
  }
}
/* the whole score: every part on its own staff, lined up beat by beat */
let flay = null,
  sysIO = null;
/* the score shows the parts that are turned on, and always the player's own */
const lines = () =>
    rec.tracks.map((_, i) => i).filter(i => i === rec.cur || (picked(rec.tracks[i]) && !rec.tracks[i].hide)),
  seen = () => (few() ? beside(lines()) : lines());
/* on a phone a whole band score is too small to read: show the player's own part with one or two others */
const slim = () => innerWidth < 560 && !land(),
  few = () => band() && slim() && !V.allp && lines().length > 3,
  beside = all => {
    const o = all.filter(i => i !== rec.cur),
      m = o.filter(i => INST[rec.tracks[i].set.inst].kind !== 'perc');
    const L = rec.near ? rec.near.filter(i => o.includes(i)) : [m[0], m[m.length - 1]];
    return [...new Set([rec.cur, ...L.filter(i => i !== undefined)])].sort((a, b) => a - b);
  };
function fillNear() {
  if (!band()) return;
  const n = rec.tracks.filter(picked).length,
    N = rec.tracks.length;
  $('partsN').textContent = n === N ? 'all' : `${n} of ${N}`;
  $('partsN').classList.toggle('some', n !== N);
  $('partsBtn').setAttribute('aria-label', `Parts ${$('partsN').textContent}`);
  $('nearAll').hidden = !(slim() && lines().length > 3);
  $('nearAll').textContent = V.allp ? 'Fewer lines' : 'All lines';
  $('nearRow').hidden = !few();
  if (few()) {
    const o = lines().filter(i => i !== rec.cur),
      now = seen().filter(i => i !== rec.cur);
    ['nearA', 'nearB'].forEach((id, k) => {
      $(id).innerHTML =
        '<option value="">None</option>' +
        o.map(i => `<option value="${i}">${esc(trackName(rec.tracks[i]))}</option>`).join('');
      $(id).value = now[k] ?? '';
    });
  }
  $('tiles').setAttribute('aria-pressed', !!V.tiles);
}
$('nearA').onchange = $('nearB').onchange = () => {
  rec.near = ['nearA', 'nearB'].filter(id => $(id).value !== '').map(id => +$(id).value);
  persist();
  fillNear();
  redraw();
};
/* the whole screen for the music, one part or the band: only Play and the way back stay. Where a phone cannot hide its own bars, the app's still go */
const isFull = () => document.body.classList.contains('full');
function endFull() {
  if (!isFull()) return;
  document.body.classList.remove('full');
  dropBack('full');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
$('fullBtn').onclick = $('full1').onclick = () => {
  document.body.classList.add('full');
  redraw();
  $('fullX').focus({ preventScroll: true });
  const plain = () => catchBack('full', () => $('fullX').click()),
    ask = document.fullscreenEnabled && document.documentElement.requestFullscreen;
  if (ask) document.documentElement.requestFullscreen().catch(plain);
  else plain();
};
$('fullX').onclick = () => {
  if (!isFull()) return;
  endFull();
  redraw();
  $(tab === 'my' || roomy() ? 'full1' : 'fullBtn').focus({ preventScroll: true });
};
addEventListener('keydown', e => {
  if (e.key === 'Escape' && isFull()) $('fullX').click();
});
const keepV = () => mem.set('view', JSON.stringify(V));
$('nearAll').onclick = () => {
  V.allp = V.allp ? 0 : 1;
  keepV();
  fillNear();
  redraw();
};
$('tiles').onclick = () => {
  V.tiles = V.tiles ? 0 : 1;
  keepV();
  tab = V.tiles ? 'stage' : 'score';
  fillNear();
  redraw();
};
/* names beside the staves: in full at the start, shortened after that */
const SHORTEN = [
  [/ ?\(from the full score\)/i, ''],
  [/ in [A-G][♭♯b#]?(?= |$)/, ''],
  [/soprano/i, 'Sop.'],
  [/cornet/i, 'Cnt.'],
  [/repiano/i, 'Rep.'],
  [/flugel ?horn|flugel/i, 'Flug.'],
  [/french horn/i, 'F. Hn.'],
  [/horn/i, 'Hn.'],
  [/baritone/i, 'Bar.'],
  [/euphonium/i, 'Euph.'],
  [/trombone/i, 'Tbn.'],
  [/trumpet/i, 'Tpt.'],
  [/clarinet/i, 'Cl.'],
  [/saxophone/i, 'Sax.'],
  [/piccolo/i, 'Picc.'],
  [/flute/i, 'Fl.'],
  [/drum ?(kit|set)/i, 'Dr.'],
  [/percussion/i, 'Perc.'],
  [/timpani/i, 'Timp.'],
  [/glockenspiel/i, 'Glock.'],
  [/xylophone/i, 'Xyl.'],
  [/side drum|snare drum/i, 'S. Dr.'],
  [/bass drum/i, 'B. Dr.'],
  [/cymbals?/i, 'Cym.'],
  [/alto/i, 'Alt.'],
  [/tenor/i, 'Ten.'],
];
const brief = n => SHORTEN.reduce((s, [r, v]) => s.replace(r, v), n).trim();
const family = i => {
  const r = RANK[rec.tracks[i].set.inst] ?? RANK.trumpet;
  return r >= RANK.timpani && r <= RANK.kit ? 'p' : r <= RANK.bsax ? 'w' : 'b';
};
/* what a loop looks like: the rest fades, and each end has a handle. X maps a bar's drawing to this line */
function loopFx(boxes, ix, y0, y1, s) {
  if (!loop.on) return '';
  const inn = i => i >= loop.a && i <= loop.b,
    H = (x, k) =>
      `<g class="hd" data-h="${k}"><rect x="${x - 17}" y="${y0}" width="34" height="${y1 - y0}" fill="#0000"/><rect x="${x - 1.5}" y="${y0}" width="3" height="${y1 - y0}" rx="1.5"/><circle cx="${x}" cy="${(y0 + y1) / 2}" r="7"/></g>`;
  let t = '',
    u = '';
  ix.forEach(i => {
    const b = boxes[i];
    t += `<rect class="${inn(i) ? 'lp' : 'dim'}" x="${b.x0}" y="${y0}" width="${b.x1 - b.x0}" height="${y1 - y0}"/>`;
    if (i === loop.a) u += H(b.n0 - s * 0.9, 'a');
    if (i === loop.b) u += H(b.x1, 'b');
  });
  return t + u;
}
function paintFull(force) {
  if (!flay) {
    const ix = seen(),
      full = Math.min(1180, $('sheet').clientWidth - 28 || 340) * 1,
      thin = full < 520,
      H = innerHeight - (isFull() ? 24 : land() ? 120 : tab === 'stage' ? 460 : 220),
      n = ix.length,
      s = Math.max(
        3.4,
        ((few()
          ? 7.4
          : Math.max(thin ? 6.3 : 5.6, Math.min(thin ? 6.6 : 8.4, H / n / 9, full / (thin ? 46 : 80)))) *
          V.zoom) /
          100,
      ),
      VV = ix.map(i => (i === rec.cur ? shown : Music.view(PS[i], rec.tracks[i].set))),
      G = Engrave.grid(VV, con.lens),
      off = 1.6 * s + 6,
      nw = k =>
        V.labels === 'off' || (V.labels === 'first' && k)
          ? off
          : (k ? (thin ? 44 : 66) : thin ? 72 : 124) + off,
      L = side() ? [con.lens.map((_, i) => i)] : G.pack(k => (full - nw(Math.max(0, k))) / s, thin ? 4 : 6),
      at = {};
    L.forEach((l, k) => l.forEach(i => (at[i] = k)));
    const long = side() ? L[0].reduce((t, i, k) => t + G.w[i] + G.hd[i](k === 0), 0) * s : 0;
    flay = {
      w: k => (side() ? long : full - nw(k)),
      nw,
      s,
      V: VV,
      ix,
      G,
      L,
      at,
      c: {},
      k: -1,
      fresh: 1,
      now: [],
    };
    force = true;
  }
  const F = flay;
  let b = TL.bars[0];
  for (const x of TL.bars) if (x.t <= tick + 0.02) b = x;
  const ln = F.at[b.i];
  let nx = null;
  for (const x of TL.bars)
    if (x.t > tick && F.at[x.i] !== ln) {
      nx = F.at[x.i];
      break;
    }
  const rest = (v, k) => F.L[k].every(i => !v.bars[i] || v.bars[i].notes.every(n => n.r));
  /* one system: the staves, where each stands, and the bars across all of them */
  F.sys = k =>
    F.c[k] ||
    (F.c[k] = (() => {
      let q = F.V.map((v, j) => j);
      if (!V.empty) {
        const f = q.filter(j => !rest(F.V[j], k));
        if (f.length) q = f;
      }
      let y = 0;
      const rows = q.map((j, z) => {
        const L = Engrave.line(
            F.V[j],
            F.L[k],
            F.w(k),
            F.s,
            Object.assign({ last: k === F.L.length - 1, grid: F.G }, LOOK(), z ? { num: '' } : {}),
          ),
          r = { j, L, y };
        y += L.h + F.s * 1.1;
        return r;
      });
      const nw = F.nw(k),
        boxes = {};
      F.L[k].forEach(i => {
        const c = rows[0].L.boxes[i] || rows.map(r => r.L.boxes[i]).find(Boolean);
        boxes[i] = { x0: c.x0 + nw, x1: c.x1 + nw, n0: c.n0 + nw, nw: c.nw };
      });
      return {
        rows,
        nw,
        boxes,
        h: y,
        w: nw + F.w(k),
        top: rows[0].L.top,
        bot: rows[rows.length - 1].y + rows[rows.length - 1].L.bot,
        end: rows[rows.length - 1].y + rows[rows.length - 1].L.fb,
      };
    })());
  const named = k => V.labels === 'all' || (V.labels === 'first' && k === 0),
    s = F.s,
    tidy = v => Math.round(v * 100) / 100;
  const draw = k => {
    const S = F.sys(k),
      nw = S.nw,
      Ln = (x, a, b, w) =>
        `<path d="M${tidy(x)} ${tidy(a)}V${tidy(b)}" stroke="currentColor" stroke-width="${tidy(w * s)}"/>`;
    let t = '';
    S.rows.forEach(({ L, y }, z) => {
      t += `<g transform="translate(${tidy(nw)} ${tidy(y)})">${Engrave.body(L)}</g>`;
    });
    if (S.rows.length > 1) {
      t += Ln(nw, S.rows[0].y + S.top, S.bot, 0.16);
      const fam = S.rows.map(r => family(F.ix[r.j]));
      let z0 = 0;
      S.rows.forEach((r, z) => {
        const nxt = S.rows[z + 1];
        if (nxt && fam[z] === fam[z + 1]) {
          const A = r.y + r.L.bot,
            B = nxt.y + nxt.L.top;
          F.L[k].forEach(i => {
            const x = S.boxes[i].x1,
              end = i === con.lens.length - 1 || (F.V[r.j].bars[i] && F.V[r.j].bars[i].re);
            t += end ? Ln(x - 0.25 * s, A, B, 0.5) + Ln(x - 0.8 * s, A, B, 0.14) : Ln(x, A, B, 0.14);
          });
        } else {
          if (z > z0) {
            const A = S.rows[z0].y + S.rows[z0].L.top - 0.5 * s,
              B = r.y + r.L.bot + 0.5 * s,
              x = nw - 0.95 * s;
            t +=
              Ln(x, A, B, 0.5) +
              `<path d="M${x - 0.25 * s} ${A}Q${x + 0.7 * s} ${A} ${x + 1.1 * s} ${A - 0.8 * s}Q${x + 0.8 * s} ${A + 0.5 * s} ${x - 0.25 * s} ${A + 0.5 * s}ZM${x - 0.25 * s} ${B}Q${x + 0.7 * s} ${B} ${x + 1.1 * s} ${B + 0.8 * s}Q${x + 0.8 * s} ${B - 0.5 * s} ${x - 0.25 * s} ${B - 0.5 * s}Z"/>`;
          }
          z0 = z + 1;
        }
      });
    }
    const lit = S.rows
      .map(({ y }, z) => `<g class="lit" data-z="${z}" transform="translate(${tidy(nw)} ${tidy(y)})"></g>`)
      .join('');
    const tags = named(k)
      ? S.rows
          .map(({ j, L, y }) => {
            const i = F.ix[j],
              nm = trackName(rec.tracks[i]);
            return `<button data-p="${i}" class="nmb${i === rec.cur ? ' me' : ''}" style="top:${tidy(y + L.top + 2 * s)}px;width:${tidy(nw - 1.6 * s - 3)}px" aria-label="${esc((k && !side() ? brief(nm) + ', ' : '') + nm)}. Open this part"><span>${esc(k && !side() ? brief(nm) : nm)}</span></button>`;
          })
          .join('')
      : '';
    return `<i></i>${tags}<svg class="mus" viewBox="0 0 ${tidy(S.w)} ${tidy(S.h)}" width="${tidy(S.w)}" height="${tidy(S.h)}" fill="currentColor" aria-hidden="true">${t}${lit}${loopFx(S.boxes, F.L[k], Math.max(0, S.top - 1.5 * s), S.end, s)}</svg>`;
  };
  const all = V.layout !== 'paged',
    H = $('lines');
  if (all) {
    if (force) {
      if (sysIO) sysIO.disconnect();
      H.innerHTML = F.L.map((_, k) => `<div class="fs" data-k="${k}"></div>`).join('');
      F.k = -1;
    }
    const fill = k => {
      const d = H.children[k];
      if (d && !d.firstChild) {
        d.innerHTML = draw(k);
        d.style.minHeight = '';
      }
    };
    if (F.k !== ln || force) {
      for (const k of [ln, ln + 1, ln + 2]) fill(k);
      if (force) {
        const est = H.children[ln].offsetHeight;
        [...H.children].forEach(d => {
          if (!d.firstChild) d.style.minHeight = est + 'px';
        });
        sysIO = new IntersectionObserver(
          es =>
            es.forEach(e => {
              if (e.isIntersecting) fill(+e.target.dataset.k);
            }),
          { root: $('sheet'), rootMargin: '700px' },
        );
        if (F.L.length > 1) [...H.children].forEach(d => sysIO.observe(d));
      }
      H.querySelectorAll('.fs.on').forEach(d => d.classList.remove('on'));
      H.children[ln].classList.add('on');
      if (!side()) {
        const d = H.children[ln],
          C = $('sheet').clientHeight;
        let y = d.offsetTop,
          h = d.offsetHeight;
        if (h > C) {
          const m = F.sys(ln).rows.find(r => F.ix[r.j] === rec.cur);
          if (m) {
            y += Math.max(0, m.y - C * 0.35);
            h = Math.min(h, C * 0.6);
          }
        }
        follow(y, h, force && F.fresh);
      }
      F.fresh = 0;
      F.k = ln;
      F.now = [];
    }
  } else {
    const id = ln + '/' + nx;
    if (force || F.k !== id) {
      F.k = id;
      F.now = [];
      H.innerHTML = [ln, nx]
        .filter(k => k !== null)
        .map((k, q) => `<div class="fs${q ? '' : ' on'}" data-k="${k}">${draw(k)}</div>`)
        .join('');
      if (F.fresh) {
        F.fresh = 0;
        const m = F.sys(ln).rows.find(r => F.ix[r.j] === rec.cur),
          C = $('sheet').clientHeight;
        $('sheet').scrollTop = m && m.y > C * 0.7 ? m.y - C * 0.4 : 0;
      }
    }
  }
  const S = F.sys(ln),
    B = S.boxes[b.i],
    D = H.querySelector('.fs.on'),
    c = D.querySelector('i');
  let t0 = -1;
  for (const i of F.ix) {
    const T = TLs[i],
      q = T.ev[evIn(T.ev, tick)];
    if (q.t >= b.t - 0.02 && q.t > t0) t0 = q.t;
  }
  if (t0 < 0) t0 = tick;
  S.rows.forEach(({ j, L }, z) => {
    const T = TLs[F.ix[j]],
      e = T.ev[evIn(T.ev, tick)],
      k = e.i + ':' + e.j;
    if (F.now[z] === k) return;
    F.now[z] = k;
    const g = D.querySelector(`.lit[data-z="${z}"]`);
    if (g) g.innerHTML = F.at[e.i] === ln ? Engrave.heads(L, e.i, e.j, s) : '';
  });
  if (B && c) {
    const x = glideX(F.G, S.boxes, b, tick, F.at) + 0.6 * s,
      y0 = Math.max(0, S.top - 1.6 * s);
    c.style.width = '2px';
    c.style.left = '-1px';
    c.style.top = y0 + 'px';
    c.style.height = S.end - y0 + 'px';
    /* the line leaves the fingerings free, so that each number can be read as it is played */
    if (!S.mask) {
      const gaps = V.fing
        ? S.rows
            .filter(r => r.L.ff) /* a part that rests has no fingerings to leave free */
            .map(r => [r.y + r.L.ff - 0.35 * s, r.y + r.L.fb + 0.2 * s])
            .filter(g => g[0] < g[1])
        : [];
      let at = 0;
      const stops = [];
      for (const [g0, g1] of gaps) {
        stops.push(`#000 ${at}px ${g0 - y0}px`, `#0000 ${g0 - y0}px ${g1 - y0}px`);
        at = g1 - y0;
      }
      stops.push(`#000 ${at}px`);
      S.mask = `linear-gradient(${stops.join(',')})`;
    }
    c.style.webkitMaskImage = c.style.maskImage = S.mask;
    c.style.transform = `translateX(${x}px)`;
    if (side()) {
      glide(x);
      pin(
        S.rows.map(({ j, L, y }) => ({ v: F.V[j], y: y + L.top, i: F.ix[j] })),
        b.i,
        s,
        S.nw,
        S.h,
        S.rows.length > 1,
      );
    }
  }
}
/* the playing line moves evenly through a bar and on into the next one */
const glideX = (G, X, b, t, at) => {
  const B = X[b.i],
    u = Math.max(0, Math.min(1, (t - b.t) / b.L)),
    end = B.n0 + B.nw,
    n = TL.bars[TL.bars.indexOf(b) + 1],
    go = n && at[n.i] === at[b.i] && n.i === b.i + 1 ? X[n.i].n0 : B.x1;
  return xIn(G, B, b, t) + (go - end) * u ** 8;
};
/* sideways: names, clefs and keys stay at the left while the music slides past */
let pinKey = '';
function pin(rows, i, s, nw, h, joined) {
  const on = $('sheet').scrollLeft > nw + 1.5 * s,
    el = $('pin');
  if (!on) {
    if (!el.hidden) el.hidden = true;
    pinKey = '';
    return;
  }
  const fit = rows.map(r => r.v.bars[i] || r.v.bars[0]),
    many = band() && tab !== 'my' && V.labels !== 'off',
    key = [tab, rec.cur, s, h, ...fit.map(b => b.clef + b.key)].join();
  if (key !== pinKey) {
    pinKey = key;
    const lw = many ? Math.min(nw - 1.6 * s, innerWidth < 520 ? 46 : 70) : 4,
      P = rows.map(r => Engrave.front(r.v, r.v.bars[i] ? i : 0, s)),
      w = lw + s + Math.max(...P.map(p => p.w));
    let t = '';
    rows.forEach((r, z) => {
      let q = '';
      for (let l = 0; l < 5; l++)
        q += `<path d="M${lw + s} ${r.y + l * s}H${w + 20}" stroke="currentColor" stroke-width="${0.1 * s}"/>`;
      t += q + `<g transform="translate(${lw + s} ${r.y})">${P[z].svg}</g>`;
    });
    if (joined)
      t += `<path d="M${lw + s} ${rows[0].y}V${rows[rows.length - 1].y + 4 * s}" stroke="currentColor" stroke-width="${0.16 * s}"/>`;
    el.innerHTML =
      `<svg width="${w + 20}" height="${h}" fill="currentColor" aria-hidden="true">${t}</svg>` +
      (many
        ? rows
            .map(
              r =>
                `<span class="nmb${r.i === rec.cur ? ' me' : ''}" style="top:${r.y + 2 * s}px;width:${lw}px"><span>${esc(brief(trackName(rec.tracks[r.i])))}</span></span>`,
            )
            .join('')
        : '');
    el.style.width = w + 20 + 'px';
  }
  el.hidden = false;
  const L = $('lines').getBoundingClientRect(),
    M = $('mid').getBoundingClientRect(),
    Q = $('sheet').getBoundingClientRect();
  el.style.top = Q.top - M.top + 'px';
  el.style.height = Q.height + 'px';
  el.style.setProperty(
    '--y',
    L.top - Q.top + $('lines').firstChild.offsetTop - $('lines').offsetTop + (tab !== 'my' ? 4 : 0) + 'px',
  );
}
/* paged: arrows turn the page while nothing is playing */
function arrows() {
  const on = V.layout === 'paged' && !playing && !loop.on && (tab !== 'my' || page()),
    n = tab !== 'my' ? flay && flay.L.length : lay && lay.pages && lay.pages.length;
  $('pgL').hidden = $('pgR').hidden = !on || !(n > 1);
  if (on)
    for (const x of ['pgL', 'pgR'])
      $(x).style.top = $('sheet').offsetTop + $('sheet').clientHeight - 66 + 'px';
}
const turn = d => {
  const b = barAt(tick);
  let i;
  if (tab !== 'my') {
    const k = flay.at[b] + d;
    if (!flay.L[k]) return;
    i = flay.L[k][0];
  } else {
    const p = lay.pages.findIndex(p => p.includes(lay.at[b])) + d;
    if (!lay.pages[p]) return;
    i = lay.L[lay.pages[p][0]][0];
  }
  const q = TL.bars.find(x => x.i === i);
  if (q)
    rejoin(() => {
      tick = q.t;
    });
};
$('pgL').onclick = () => turn(-1);
$('pgR').onclick = () => turn(1);
function paint(force) {
  if (view === 'write') return paintWrite();
  if (!song || view !== 'play') return;
  if (!side() && !$('pin').hidden) $('pin').hidden = true;
  const spb = playing ? tick + 0.07 / spt() : tick;
  if (document.activeElement !== $('prog') || playing) $('prog').value = tick;
  /* the number printed on the music, so that the band can say "from bar 17" */
  const no = i => (play().bars[i] || {}).no ?? i + 1,
    bn = no(barAt(tick)),
    of = no(clockBars().length - 1);
  if ($('barNo').dataset.n !== bn + '/' + of) {
    $('barNo').dataset.n = bn + '/' + of;
    $('barNo').innerHTML = `<span class="vh">Bar </span>${bn}<small>of ${of}</small>`;
  }
  const pc = (tick / Math.max(1, TL.total)) * 100;
  $('prog').style.setProperty('--p', pc + '%');
  if (tab !== 'my') playTiles(spb);
  if (tab !== 'my') {
    paintFull(force);
    return arrows();
  }
  if (!lay) {
    layout();
    force = true;
  }
  const k = evAt(tick),
    e = TL.ev[k];
  if (!e) return;
  const ln = lay.at[e.i],
    P = flow();
  const box = (n, cur) => {
    const L = lineOf(n),
      fx = loopFx(L.boxes, lay.L[n], Math.max(0, L.top - lay.s * 1.5), L.fb, lay.s),
      c = cur ? '<rect class="cur" rx="1" width="0" height="0"/>' : '';
    return `<div data-l="${n}">${Engrave.svg(L, cur ? '<g class="fgb"></g>' : '', (cur ? '<g class="lit"></g>' : '') + fx + c)}</div>`;
  };
  let base0 = 0;
  if (P) {
    const paged = V.layout === 'paged' && page();
    if (paged && !lay.pages) {
      const H = $('sheet').clientHeight - 24;
      lay.pages = [];
      let c = null,
        h = 0;
      lay.L.forEach((_, n) => {
        const q = lineOf(n).h + 16;
        if (!c || h + q > H) {
          lay.pages.push((c = []));
          h = 0;
        }
        c.push(n);
        h += q;
      });
    }
    const pg = paged ? lay.pages.find(p => p.includes(ln)) : lay.L.map((_, n) => n),
      key = 'p' + pg[0];
    base0 = pg[0];
    if (force || key !== shownKey) {
      shownKey = key;
      $('lines').innerHTML = pg.map(n => box(n, true)).join('');
      curKey = '';
      curLn = -1;
      if (paged) $('sheet').scrollTop = 0;
    }
    if (ln !== curLn) {
      const d = $('lines').children[ln - base0],
        nx = $('lines').children[ln - base0 + 1];
      if (d && !paged && !side()) follow(d.offsetTop, d.offsetHeight + (nx ? nx.offsetHeight : 0), force);
      const o = $('lines').querySelectorAll('.cur')[curLn - base0];
      if (o) {
        o.setAttribute('width', 0);
        const z = $('lines').querySelectorAll('.lit')[curLn - base0];
        if (z) z.innerHTML = '';
        const u = $('lines').querySelectorAll('.fgb')[curLn - base0];
        if (u) u.innerHTML = '';
      }
      curLn = ln;
    }
    if (side()) {
      let b = TL.bars[0];
      for (const x of TL.bars) if (x.t <= tick + 0.02) b = x;
      const L = lineOf(0);
      glide(xIn(lay.G, L.boxes[b.i], b, tick));
      pin([{ v: shown, y: L.top, i: rec.cur }], b.i, lay.s, 0, L.h, false);
    }
  } else {
    let nx = null;
    for (let q = k; q < TL.ev.length; q++)
      if (lay.at[TL.ev[q].i] !== ln) {
        nx = lay.at[TL.ev[q].i];
        break;
      }
    if (nx === null && loop.on) {
      const f = lay.at[loop.a];
      if (f !== ln) nx = f;
    }
    if (
      (tab === 'stage' && !land()) ||
      (song.reed && tab === 'my' && innerHeight - ($('lines').clientWidth < 520 ? 0 : 200) < 900 && !page())
    )
      nx = null;
    const key = ln + '/' + nx;
    if (force || key !== shownKey) {
      shownKey = key;
      curKey = '';
      $('lines').innerHTML =
        box(ln, true) +
        (nx !== null
          ? box(nx)
          : lay.L.length > 1 && tab === 'my' && !song.reed
            ? `<div style="visibility:hidden">${Engrave.svg(lineOf(Math.max(0, ln - 1)))}</div>`
            : '');
      $('sheet').scrollTop = 0;
    }
  }
  arrows();
  const ck = e.i + ':' + e.j + ':' + k;
  if (ck !== curKey) {
    curKey = ck;
    const L = lineOf(ln),
      r = $('lines').querySelectorAll('.cur')[P ? ln - base0 : 0],
      z = $('lines').querySelectorAll('.lit')[P ? ln - base0 : 0];
    let end = L.fb;
    $('lines')
      .querySelectorAll('.fg.on')
      .forEach(x => x.classList.remove('on'));
    if (z) {
      z.innerHTML = Engrave.heads(L, e.i, e.j, lay.s);
      const M = z.closest('svg'),
        q = e.cont && e.head ? e.head : e,
        f = M.querySelector(`.fg[data-k="${q.i}:${q.j}"]`) || M.querySelector(`.fg[data-k="${e.i}:${e.j}"]`),
        u = M.querySelector('.fgb');
      u.innerHTML = '';
      /* the fingering being played stands in a filled shape, and the moving line stops above it */
      if (f) {
        f.classList.add('on');
        const fs = +f.getAttribute('font-size'),
          y = +f.getAttribute('y') - fs * 0.36,
          h = fs * 1.42,
          w = Math.max(h, f.getBBox().width + fs * 0.75);
        u.innerHTML = `<rect x="${f.getAttribute('x') - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="${h / 2}"/>`;
      }
      if (V.fing && L.ff) end = L.ff - 0.3 * lay.s;
    }
    if (r) {
      const t = Math.max(0, L.top - lay.s * 1.6);
      r.setAttribute('width', 2);
      r.setAttribute('y', t);
      r.setAttribute('height', end - t);
    }
    const n = e.n,
      kd = INST[set.inst].kind;
    $('nn').textContent = n.r || kd === 'perc' ? '' : Music.nameOf(shown.bars[e.i].notes[e.j]);
    const sub = n.r
        ? 'Rest'
        : kd === 'perc'
          ? struck(n)
          : kd !== 'none' && n.fg === null
            ? 'Out of range'
            : '',
      loud = !page() && !n.r && !set.plain ? [e.dn, e.dg].filter(Boolean).join(', ') : '';
    $('nf').textContent = [sub, loud].filter(Boolean).join(' · ');
  }
  /* the line glides from note to note, and to the end of the bar where the music jumps or turns a line */
  {
    const L = lineOf(ln),
      r = $('lines').querySelectorAll('.cur')[P ? ln - base0 : 0],
      c = (i, j) => {
        const g = L.at[i + ':' + j];
        return g && g.cx;
      },
      x0 = c(e.i, e.j),
      q = TL.ev[k + 1];
    if (r && x0 !== undefined) {
      const bar = L.boxes[e.i],
        ok = q && lay.at[q.i] === ln && ((q.i === e.i && q.j > e.j) || q.i === e.i + 1),
        x1 = ok ? c(q.i, q.j) : bar.x1,
        t1 = q ? q.t : TL.total,
        u = Math.max(0, Math.min(1, (tick - e.t) / Math.max(0.01, t1 - e.t)));
      r.setAttribute('x', (e.n.full ? bar.n0 + ((ok ? x1 : bar.x1) - bar.n0) * u : x0 + (x1 - x0) * u) - 1);
    }
  }
  // the slide sets off just before the note, as a player's would
  const f = TL.ev[evAt(spb)];
  if (f && (f !== hornEv || force) && !(f.n.r && INST[set.inst].kind === 'slide')) {
    hornEv = f;
    horn.live = playing;
    horn.set(light(f.n, set.inst));
  }
}
let hornEv = null;
