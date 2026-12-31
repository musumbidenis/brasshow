/* ---- what the reader got wrong ---- */
/* one bar as it was read, small enough to send */
const barOf = b => ({
  time: b.time.join('/'),
  key: b.key,
  clef: b.clef,
  notes: b.notes.map(n => {
    const o = n.r
      ? { rest: n.full ? 'bar' : n.b }
      : n.k
        ? { drums: n.k, len: n.b }
        : { note: n.s + ({ 1: '#', '-1': 'b', 2: '##', '-2': 'bb' }[n.a] || '') + n.o, len: n.b };
    if (n.dots) o.dots = n.dots;
    if (n.t) o.tuplet = n.t === 1 ? '3' : n.t.join(':');
    if (n.tie) o.tie = 1;
    return o;
  }),
});
async function barPic(F, s, i) {
  const b = s.bars[i],
    y = b && s.sys.find(q => q.id === b.sys);
  if (!onPaper(F) || !y || b.x0 === undefined) return null;
  const S = y.S,
    w = b.x1 - b.x0 + S * 3;
  try {
    return await jpeg(
      await printedPart(
        F,
        b.page,
        b.x0 - S * 1.5,
        y.top - S * 6,
        w,
        y.bot - y.top + S * 12,
        board(1, 1),
        Math.min(13 / S, 1100 / w),
      ),
      0.6,
    );
  } catch (e) {
    return null;
  }
}
/* after a piece is read: the bars that do not add up */
function logReading(r) {
  setTimeout(async () => {
    try {
      for (const t of r.tracks.slice(0, 30)) {
        const F = r.files[t.file];
        if (!onPaper(F)) continue;
        const L = Music.check(t.song);
        if (!L.length) continue;
        const pics = [],
          bars = [];
        for (const i of L.slice(0, 25)) {
          const [has, wants] = Music.beats(t.song.bars[i]);
          bars.push(
            Object.assign(
              {
                bar: i + 1,
                fault: t.song.bars[i].bad === 1 ? `${has} beats, ${wants} expected` : 'not sure of a length',
              },
              barOf(t.song.bars[i]),
            ),
          );
          if (pics.length < 8) {
            for (const q of await bothPics(F, t.song, i)) pics.push(q);
          }
          while (playing) await nap(800);
        }
        Reports.add(
          {
            kind: 'bars',
            ref: 'bars/' + r.id + '/' + r.tracks.indexOf(t),
            sig: `bars: ${F.scanned ? 'photo or scan' : 'PDF'}, ${t.song.bars[L[0]].bad === 1 ? 'beats do not add up' : 'unsure of a length'}`,
            title: r.title || t.song.title,
            detail: {
              part: trackName(t),
              from: F.scanned ? 'photo or scan' : 'pdf',
              total: t.song.bars.length,
              wrong: L.length,
              bars,
            },
          },
          () => pics,
        );
      }
    } catch (e) {
      console.warn(e);
    }
  }, 2500);
}
/* a correction: what was read, what it became, and the bar as printed */
const firsts = new Map();
let fixT = 0;
const firstRead = () => {
  const k = rec.id + '/' + rec.cur;
  if (rec.id !== 'demo' && onPaper(file()) && !firsts.has(k)) firsts.set(k, JSON.stringify(song.bars));
};
const faultOf = (a, b) => {
  const P = x => (x.rest ? 'rest' : x.note || 'drum'),
    L = x => [x.len || x.rest, x.dots || 0, x.tuplet || ''].join();
  if (a.time !== b.time) return 'time signature';
  if (a.key !== b.key) return 'key signature';
  if (a.notes.length !== b.notes.length)
    return a.notes.length < b.notes.length ? 'a note was missed' : 'an extra note was read';
  for (let i = 0; i < a.notes.length; i++) {
    const p = a.notes[i],
      q = b.notes[i];
    if (!p.rest !== !q.rest) return p.rest ? 'a note was read as a rest' : 'a rest was read as a note';
    if (P(p) !== P(q) && P(p) !== undefined)
      return P(p)[0] === P(q)[0] && P(p).slice(-1) === P(q).slice(-1) ? 'sharp, flat or natural' : 'pitch';
    if (L(p) !== L(q)) return 'length of a note';
    if (!p.tie !== !q.tie) return 'tie';
  }
  return 'marks';
};
function corrected() {
  const r = rec,
    k = r.id + '/' + r.cur,
    s = song,
    F = file();
  if (!firsts.has(k)) return;
  clearTimeout(fixT);
  fixT = setTimeout(async () => {
    const old = JSON.parse(firsts.get(k));
    if (old.length !== s.bars.length) return;
    Music.finger(s, r.tracks[r.cur] ? r.tracks[r.cur].set : set);
    const os = Object.assign({}, s, { bars: old });
    try {
      Music.finger(os, Object.assign({}, set));
    } catch (e) {}
    let n = 0;
    for (let i = 0; i < old.length; i++) {
      const a = barOf(old[i]),
        b = barOf(s.bars[i]),
        ref = `fix/${k}/${i}`;
      if (JSON.stringify(a) === JSON.stringify(b)) {
        if (corrected.sent && corrected.sent.has(ref)) {
          corrected.sent.delete(ref);
          Reports.drop(ref);
        }
        continue;
      }
      const f = faultOf(a, b);
      if (/signature/.test(f) && n++ > 0) continue;
      const pics = await bothPics(F, os, i);
      (corrected.sent = corrected.sent || new Set()).add(ref);
      Reports.add(
        {
          kind: 'fix',
          ref,
          sig: `fix: ${f} (${F.scanned ? 'photo or scan' : 'PDF'})`,
          title: r.title || s.title,
          bar: i + 1,
          detail: { fault: f, from: F.scanned ? 'photo or scan' : 'pdf', read: a, right: b },
        },
        () => pics,
      );
    }
  }, 2200);
}
/* pictures that go with a report. Each is [what it shows, jpeg] */
const late = (p, ms) => Promise.race([p, new Promise(y => setTimeout(y, ms, null))]);
async function svgPic(xml, w, h, k, bg = '#fff') {
  const im = new Image();
  im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
  await im.decode();
  const c = board(w * k, h * k),
    x = c.getContext('2d');
  x.fillStyle = bg;
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(im, 0, 0, c.width, c.height);
  return jpeg(c, 0.7);
}
/* the app as it looks now: the page is copied with its styles and drawn as a picture */
async function screenPic() {
  try {
    const W = innerWidth,
      H = innerHeight,
      live = document.body,
      copy = live.cloneNode(true),
      A = [live, ...live.querySelectorAll('*')],
      B = [copy, ...copy.querySelectorAll('*')],
      gone = [];
    A.forEach((a, i) => {
      const b = B[i];
      if (
        /^(SCRIPT|INPUT|TEXTAREA|AUDIO|LINK)$/.test(a.tagName) ||
        (a.tagName === 'DIALOG' && !a.open) ||
        a.hidden ||
        a.id === 'toast'
      ) {
        gone.push(b);
        return;
      }
      if (a.ownerSVGElement) return;
      const q = a.getBoundingClientRect(),
        away = q.bottom < -400 || q.top > H + 400;
      if (a.tagName === 'CANVAS') {
        const m = document.createElement('img');
        m.style.cssText = `width:${q.width}px;height:${q.height}px;display:block`;
        m.className = a.className;
        if (!away && a.width)
          try {
            m.src = a.toDataURL('image/jpeg', 0.6);
          } catch (e) {}
        b.replaceWith(m);
        return;
      }
      if (a.tagName === 'IMG') {
        if (!/^data:/.test(a.src)) b.removeAttribute('src');
        return;
      }
      if (a.tagName === 'svg' && away && q.height) {
        b.innerHTML = '';
        b.setAttribute('height', q.height);
        return;
      }
      if (a.scrollTop || a.scrollLeft)
        [...b.children].forEach(c => {
          c.style.transform = `translate(${-a.scrollLeft}px,${-a.scrollTop}px)`;
        });
    });
    gone.forEach(b => b.remove());
    const css = [...document.styleSheets]
      .map(q => {
        try {
          return [...q.cssRules].map(z => z.cssText).join('\n');
        } catch (e) {
          return '';
        }
      })
      .join('\n');
    copy.style.margin = '0';
    copy.style.width = W + 'px';
    copy.style.height = H + 'px';
    const root = document.documentElement,
      xml = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" class="${esc(root.className)}"><foreignObject width="100%" height="100%"><style xmlns="http://www.w3.org/1999/xhtml">${css.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</style>${new XMLSerializer().serializeToString(copy)}</foreignObject></svg>`;
    if (xml.length > 9e6) return null;
    return await late(
      svgPic(
        xml,
        W,
        H,
        Math.min(2, 1400 / Math.max(W, H), 900 / Math.min(W, H)),
        getComputedStyle(live).backgroundColor,
      ),
      5000,
    );
  } catch (e) {
    console.warn(e);
    return null;
  }
}
async function readPic(s, i) {
  try {
    const L = Engrave.line(s, [i], Math.max(200, Math.min(620, 60 + s.bars[i].notes.length * 46)), 10, {}),
      d = document.createElement('div');
    d.innerHTML = Engrave.svg(L);
    const v = d.querySelector('svg'),
      w = +v.getAttribute('width') || v.viewBox.baseVal.width,
      h = +v.getAttribute('height') || v.viewBox.baseVal.height;
    v.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    v.setAttribute('width', w);
    v.setAttribute('height', h);
    v.setAttribute('style', 'color:#111');
    return await svgPic(new XMLSerializer().serializeToString(v), w, h, 1.6);
  } catch (e) {
    console.warn(e);
    return null;
  }
}
const bothPics = async (F, s, i) =>
  [
    [`Bar ${i + 1} as printed`, await barPic(F, s, i)],
    [`Bar ${i + 1} as read`, await readPic(s, i)],
  ].filter(q => q[1]);
async function wholePage(F, p) {
  if (F.pics && F.pics[p]) return pictureOf(new Blob([F.pics[p]], { type: 'image/jpeg' }), 1700);
  const d = await openDoc(F),
    v = (await d.getPage(p + 1)).getViewport({ scale: 1 });
  return printedPart(F, p, 0, 0, v.width, v.height, board(1, 1), Math.min(3, 1400 / v.width));
}
/* a file that failed: its first page, if it has one */
async function firstPage(f) {
  if (!/\.pdf$/i.test(f.name || '') || !f.arrayBuffer) return [];
  const lib = await pdfjs(),
    d = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false })
      .promise;
  try {
    const g = await d.getPage(1),
      v0 = g.getViewport({ scale: 1 }),
      v = g.getViewport({ scale: Math.min(3, 1400 / v0.width) }),
      c = board(v.width, v.height),
      x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    await g.render({ canvasContext: x, viewport: v }).promise;
    return [['The first page', await jpeg(c, 0.6)]];
  } finally {
    d.destroy();
  }
}
/* a sign that is not known: the music around it, with the sign ringed */
async function oddPics(F, L) {
  const out = [],
    seen = new Set();
  for (const o of L) {
    if (o.x === undefined || out.length >= 4 || seen.has(o.m)) continue;
    seen.add(o.m);
    const S = o.S,
      k = Math.min(10 / S, 3),
      w = S * 36,
      h = S * 16,
      x = o.x - w / 2,
      y = o.y - h / 2,
      c = await printedPart(F, o.p, x, y, w, h, board(1, 1), k),
      z = c.getContext('2d');
    z.strokeStyle = '#d4351c';
    z.lineWidth = 3;
    z.beginPath();
    z.ellipse((o.x - x) * k, (o.y - y) * k, (o.w / 2 + 1) * S * k, (o.h / 2 + 1) * S * k, 0, 0, 7);
    z.stroke();
    out.push([`Unknown sign, page ${o.p + 1}`, await jpeg(c, 0.7)]);
  }
  return out;
}
/* in the player's own words */
let SA = null;
const drawSay = () => {
  SA.urls.forEach(u => URL.revokeObjectURL(u));
  SA.urls = [];
  $('saL').innerHTML = SA.pics
    .map(([t, p], i) => {
      const u = URL.createObjectURL(new Blob([p], { type: 'image/jpeg' }));
      SA.urls.push(u);
      return `<li><img src="${u}" alt=""><button type="button" class="ix" data-i="${i}" aria-label="Leave out: ${esc(t)}">${ICO('M6 6l12 12M18 6L6 18')}</button><small>${esc(t)}</small></li>`;
    })
    .join('');
  $('saAdd').parentNode.hidden = SA.pics.length >= 6;
};
const sayIt = async () => {
  stop();
  if ($('rpDlg').open) $('rpDlg').close();
  const me = (SA = { pics: [], urls: [] }),
    F = file(),
    i = sel ? sel.i : 0;
  $('saT').value = '';
  drawSay();
  const shot = screenPic();
  $('saDlg').showModal();
  const put = (t, p) => {
    if (p && SA === me) {
      me.pics.push([t, p]);
      drawSay();
    }
  };
  me.wait = (async () => {
    put('The app', await shot);
    if (onPaper(F))
      try {
        put('The printed page', await jpeg(await wholePage(F, (song.bars[i] || {}).page || 0), 0.6));
      } catch (x) {
        console.warn(x);
      }
  })();
};
$('sayBtn').onclick = $('sayB2').onclick = sayIt;
$('saL').onclick = e => {
  const b = e.target.closest('[data-i]');
  if (b) {
    SA.pics.splice(+b.dataset.i, 1);
    drawSay();
  }
};
$('saAdd').onchange = async () => {
  const L = [...$('saAdd').files],
    me = SA;
  $('saAdd').value = '';
  for (const f of L)
    try {
      const p = await jpeg(await pictureOf(f, 1500), 0.65);
      if (SA === me && me.pics.length < 6) {
        me.pics.push(['Your picture', p]);
        drawSay();
      }
    } catch (e) {
      toast(e.message);
    }
};
$('saDlg').addEventListener('close', () => {
  if (SA) SA.urls.forEach(u => URL.revokeObjectURL(u));
  SA = null;
});
$('saForm').onsubmit = async e => {
  e.preventDefault();
  const t = $('saT').value.trim();
  if (!t) return $('saT').focus();
  const me = SA,
    F = file();
  let i = sel ? sel.i : 0;
  await late(me.wait, 6000);
  const pics = me.pics;
  const nb = +(t.match(/\bbar (\d{1,4})\b/i) || [])[1];
  if (nb && !sel && song.bars[nb - 1]) {
    i = nb - 1;
    if (onPaper(F))
      try {
        pics.push(...(await bothPics(F, song, i)).slice(0, Math.max(0, 6 - pics.length)));
      } catch (x) {
        console.warn(x);
      }
  }
  const about = [];
  for (let q = Math.max(0, i - 2); q < Math.min(song.bars.length, i + 3); q++)
    about.push(Object.assign({ bar: q + 1 }, barOf(song.bars[q])));
  await Reports.add(
    {
      kind: 'said',
      sig: 'said: ' + t.slice(0, 80),
      title: rec.title || song.title,
      bar: sel || nb ? i + 1 : undefined,
      detail: {
        words: t,
        part: trackName(tr()),
        instrument: set.inst,
        screen: tab,
        bars: about,
        from:
          F && (F.pdf && F.pics ? F.pics[(song.bars[i] || {}).page || 0] : F.scanned)
            ? 'photo or scan'
            : F && F.pdf
              ? 'pdf'
              : 'file',
      },
    },
    () => pics,
  );
  $('saDlg').close();
  toast(
    'Report saved.',
    7000,
    () => {
      $('toast').hidden = true;
      openReports();
    },
    'See and send',
  );
};
Reports.screen = screenPic;
let urls = [];
async function drawReports() {
  urls.forEach(u => URL.revokeObjectURL(u));
  urls = [];
  const L = await Reports.all(),
    fresh = L.filter(o => !o.sent).length;
  const pic = (p, t) => {
    const u = URL.createObjectURL(new Blob([p], { type: 'image/jpeg' }));
    urls.push(u);
    return `<figure><img src="${u}" alt="" loading="lazy"><figcaption>${esc(t || 'The printed music')}</figcaption></figure>`;
  };
  const tell = o => {
    const d = o.detail || {};
    return o.kind === 'said'
      ? d.words
      : o.kind === 'fix'
        ? `Bar ${o.bar}: ${d.fault}`
        : o.kind === 'bars'
          ? `${d.wrong} of ${d.total} bars${d.part ? ', ' + d.part : ''}`
          : o.kind === 'open'
            ? d.said
            : o.kind === 'song'
              ? d.why || o.sig.replace(/^booklet: /, '')
              : o.kind === 'symbol'
                ? `${d.signs.length} unknown ${d.signs.length === 1 ? 'sign' : 'signs'}`
                : d.message;
  };
  $('rpT').textContent = L.length
    ? `The app keeps these on this device. ${Reports.online ? 'Send them to help it read better.' : 'Save them as a file to pass them on.'}`
    : 'Nothing to report. When the app reads something wrongly, it is noted here.';
  $('rpL').innerHTML = L.map(
    o =>
      `<li data-id="${esc(o.id)}"><div><b>${esc(o.title || Reports.KIND[o.kind] || '')}</b><small>${esc(Reports.KIND[o.kind] || o.kind)}${o.sent > 0 ? ', sent' : ''}${o.n > 1 ? `, ${o.n} times` : ''}</small><small>${esc(tell(o) || '')}</small></div><button data-a="del" aria-label="Delete this report">Delete</button>${(o.pics || []).length ? `<div class="ps" tabindex="0" role="group" aria-label="Pictures">${o.pics.map((p, i) => pic(p, (o.labels || [])[i])).join('')}</div>` : ''}</li>`,
  ).join('');
  $('rpAsk').hidden = true;
  $('rpFile').hidden = !L.length;
  $('rpSend').hidden = !Reports.online || !fresh;
  $('rpSend').textContent = `Send ${fresh} ${fresh === 1 ? 'report' : 'reports'}`;
  delete $('rpSend').dataset.sure;
  $('rpSend').disabled = false;
}
async function openReports() {
  if ($('menuDlg').open) $('menuDlg').close();
  await drawReports();
  $('rpDlg').showModal();
}
$('repBtn').onclick = openReports;
$('rpL').onclick = async e => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  await Reports.del(b.closest('[data-id]').dataset.id);
  drawReports();
  badge();
};
$('rpSend').onclick = async () => {
  const b = $('rpSend');
  if (!b.dataset.sure) {
    b.dataset.sure = 1;
    $('rpAsk').hidden = false;
    b.textContent = 'Yes, send them';
    $('rpFile').hidden = true;
    $('rpDlg').scrollTop = 0;
    return;
  }
  b.disabled = true;
  b.textContent = 'Sending…';
  const L = (await Reports.all()).filter(o => !o.sent),
    r = await Reports.send(L, n => {
      b.textContent = `Sent ${n} of ${L.length}`;
    });
  await drawReports();
  toast(r.why || `Thank you. ${r.ok} ${r.ok === 1 ? 'report was' : 'reports were'} sent.`, 6000);
};
$('rpFile').onclick = async () => {
  try {
    await deliver(
      Reports.file(await Reports.all()),
      `NoteBook reports ${new Date().toISOString().slice(0, 10)}.json`,
      false,
    );
  } catch (e) {
    if (!/declin|cancel|denied/i.test(e.code + e.message)) toast('The file could not be saved.');
  }
};
const badge = async () => {
  const n = (await Reports.all()).filter(o => !o.sent).length;
  $('repN').textContent = n ? ` (${n} new)` : '';
};
Reports.on(badge);
badge();

let rw = innerWidth,
  rh = innerHeight;
addEventListener('resize', () => {
  if (innerWidth === rw && !land() && Math.abs(innerHeight - rh) < 90) return;
  rw = innerWidth;
  rh = innerHeight;
  lay = null;
  flay = null;
  setMode();
  drawTiles();
  if (view === 'play') paint(true);
  else if (song) groups.forEach((g, k) => drawGroup(k));
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop();
});
