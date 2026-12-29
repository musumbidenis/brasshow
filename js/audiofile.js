/* ---- audio files: the same players, written to MP3 a stretch at a time so a phone's memory is enough ---- */
const RATE = 44100;
/* what to play, worked out once: the times, the parts and the clicks */
function audioPlan(only) {
  const was = loop.on;
  loop.on = was && only;
  retime();
  const P = { TL, TLs: TLs.slice(), range: range() };
  P.clicks = [];
  TL.bars.forEach(x => {
    const B = clockBars()[x.i],
      u = beatOf(B),
      fl = Music.barLen(B),
      sh = x.L < fl - 0.01 && x.i === 0 ? fl - x.L : 0;
    for (let q = 0; q < fl - 0.01; q += u)
      if (q >= sh - 0.01 && q - sh < x.L - 0.01) P.clicks.push({ t: x.t + q - sh, s: q === 0 });
  });
  const B = clockBars()[TL.bars.find(b => b.t >= P.range[0] - 0.02).i];
  P.beat = beatOf(B);
  P.beats = Math.max(2, Math.round(Music.barLen(B) / P.beat));
  loop.on = was;
  retime();
  return P;
}
/* ix: the parts to hear. Each is [track, dB, place] */
async function audioFile(P, ix, { pct, click, count, step = 2 }, say) {
  const [a, b] = P.range,
    W = P.TL.W,
    k = 60 / (((base() * pct) / 100) * Music.Q),
    solo1 = ix.length === 1,
    lead = 0.15 + (count ? (P.beats * P.beat * k * base()) / tempoAt(a) : 0),
    end = lead + (W(b) - W(a)) * k,
    STEP = step;
  const N = [];
  ix.forEach(([i]) => {
    const T = P.TLs[i],
      t = rec.tracks[i],
      p = { t, T, k: i },
      smp = smpOf(t);
    let first = true;
    for (const e of T.ev) {
      if (e.t < a - 0.02 || e.t >= b - 0.01) continue;
      if (e.m !== null && (!e.cont || first)) {
        const d = Math.min(e.cont ? e.head.sd - (e.t - e.head.t) : e.sd, b - e.t);
        const at = lead + (W(e.t) - W(a)) * k;
        N.push({ at, f: c => voice(p, smp, e, d, at - c, k) });
        N[N.length - 1].z = at + (W(Math.min(b, e.t + d)) - W(e.t)) * k;
      }
      first = false;
    }
  });
  if (count)
    for (let q = 0; q < P.beats; q++)
      N.push({
        at: 0.15 + (q * (lead - 0.15)) / P.beats,
        f: c => Sound.click(0.15 + (q * (lead - 0.15)) / P.beats - c, q === 0),
      });
  if (click)
    for (const c of P.clicks)
      if (c.t >= a - 0.02 && c.t < b - 0.01 && (c.s || V.beat === 'all')) {
        const at = lead + (W(c.t) - W(a)) * k;
        N.push({ at, f: o => Sound.click(at - o, c.s) });
      }
  N.sort((x, y) => x.at - y.at);
  const total = end + 1.6,
    enc = new lamejs.Mp3Encoder(solo1 ? 1 : 2, RATE, solo1 ? 96 : 128),
    out = [];
  let over = [new Float32Array(0), new Float32Array(0)],
    n = 0,
    g = 1;
  const lift = solo1 ? 1.9 : 1.35;
  for (let c = 0; c < total; c += STEP) {
    if (say(Math.min(0.99, c / total)) === false) return null;
    const len = Math.min(STEP, total - c),
      pre = c ? 0.1 : 0,
      tail =
        N.reduce((q, x) => (x.at >= c && x.at < c + STEP ? Math.max(q, (x.z || x.at) - c - len) : q), 0) +
        1.7,
      buf = await Sound.render(len + tail + pre, RATE, ix, () => {
        while (n < N.length && N[n].at < c + STEP) N[n++].f(c - pre);
      }),
      sk = Math.round(pre * RATE),
      m = Math.round(len * RATE),
      L = [0, 1].map(q => {
        const d = buf.getChannelData(q).subarray(sk),
          o = over[q];
        for (let i = 0; i < o.length && i < d.length; i++) d[i] += o[i];
        return d;
      });
    over = L.map(d => d.slice(m));
    /* keep loud moments from breaking up: turn down just before a peak, and back up gently */
    const Z = 128,
      K = Math.ceil(m / Z),
      pk = new Float32Array(K + 1).fill(1);
    for (let q = 0; q < K; q++) {
      let x = 0;
      for (let i = q * Z, e = Math.min(m, i + Z); i < e; i++)
        x = Math.max(x, Math.abs(L[0][i]), Math.abs(L[1][i]));
      pk[q] = Math.min(1, 0.88 / (x * lift || 1));
    }
    const I = [new Int16Array(m), new Int16Array(m)];
    for (let q = 0; q < K; q++) {
      let to = 1;
      for (let z = q; z < Math.min(K, q + 4); z++) to = Math.min(to, pk[z]);
      const from = g;
      g = to < g ? to : Math.min(to, g + 0.0025);
      for (let i = q * Z, e = Math.min(m, i + Z), s = i; i < e; i++) {
        const v = (from + ((g - from) * (i - s)) / Z) * lift;
        if (solo1) I[0][i] = Math.max(-1, Math.min(1, (L[0][i] + L[1][i]) * 0.5 * v)) * 32767;
        else for (let r = 0; r < 2; r++) I[r][i] = Math.max(-1, Math.min(1, L[r][i] * v)) * 32767;
      }
    }
    for (let i = 0; i < m; i += 1152 * 20) {
      const x = I[0].subarray(i, Math.min(m, i + 1152 * 20)),
        y = solo1 ? null : I[1].subarray(i, Math.min(m, i + 1152 * 20));
      const o = solo1 ? enc.encodeBuffer(x) : enc.encodeBuffer(x, y);
      if (o.length) out.push(new Uint8Array(o));
      await new Promise(r => setTimeout(r));
      if (say((c + i / RATE) / total) === false) return null;
    }
  }
  const z = enc.flush();
  if (z.length) out.push(new Uint8Array(z));
  return new Blob(out, { type: 'audio/mpeg' });
}
/* several files in one: a plain zip, nothing squeezed because MP3 already is */
async function zip(files) {
  const T = Array.from({ length: 256 }, (_, n) => {
      for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
      return n >>> 0;
    }),
    crc = b => {
      let c = ~0;
      for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8);
      return ~c >>> 0;
    },
    out = [],
    dir = [];
  let at = 0;
  const D = new Date(),
    dt =
      (D.getHours() << 11) |
      (D.getMinutes() << 5) |
      (D.getSeconds() >> 1) |
      ((((D.getFullYear() - 1980) << 9) | ((D.getMonth() + 1) << 5) | D.getDate()) << 16);
  for (const [name, blob] of files) {
    const b = new Uint8Array(await blob.arrayBuffer()),
      n = new TextEncoder().encode(name),
      c = crc(b),
      H = (sig, ex) => {
        const v = new DataView(new ArrayBuffer(sig === 0x04034b50 ? 30 : 46));
        let o = 0;
        const p2 = x => {
            v.setUint16(o, x, true);
            o += 2;
          },
          p4 = x => {
            v.setUint32(o, x >>> 0, true);
            o += 4;
          };
        p4(sig);
        if (ex) p2(20);
        p2(20);
        p2(0x800);
        p2(0);
        p4(dt);
        p4(c);
        p4(b.length);
        p4(b.length);
        p2(n.length);
        p2(0);
        if (ex) {
          p2(0);
          p2(0);
          p2(0);
          p4(0);
          p4(at);
        }
        return new Uint8Array(v.buffer);
      };
    dir.push(H(0x02014b50, 1), n);
    const l = H(0x04034b50);
    out.push(l, n, b);
    at += l.length + n.length + b.length;
  }
  const size = dir.reduce((q, x) => q + x.length, 0),
    v = new DataView(new ArrayBuffer(22));
  v.setUint32(0, 0x06054b50, true);
  v.setUint16(8, files.length, true);
  v.setUint16(10, files.length, true);
  v.setUint32(12, size, true);
  v.setUint32(16, at, true);
  return new Blob([...out, ...dir, v.buffer], { type: 'application/zip' });
}
let snd = null,
  sndRun = 0,
  sndUrl = '';
const auWhat = () => (band() ? document.querySelector('#audDlg [name=aw]:checked').value : 'one');
function audReset() {
  sndRun++;
  snd = null;
  awake(playing);
  if (sndUrl) {
    $('aPlay').pause();
    $('aPlay').removeAttribute('src');
    URL.revokeObjectURL(sndUrl);
    sndUrl = '';
  }
  $('aPlay').hidden = $('aSave').hidden = $('aSend').hidden = $('aBar').hidden = true;
  $('aGo').hidden = false;
  $('aGo').textContent = 'Make the audio';
  const q = auWhat(),
    n = rec.tracks.filter(picked).length,
    N = rec.tracks.length;
  $('aInfo').textContent =
    q === 'one'
      ? `${trackName(tr())} alone.`
      : q === 'band'
        ? n
          ? `${n === N ? `All ${N} parts` : `${n} of ${N} parts`} together, with the volumes set in Band, Parts.`
          : 'Every part is turned off. Turn some on in Band, Parts.'
        : `${N} files, one for each part, packed in one zip file.`;
  $('aGo').disabled = q === 'band' && !n;
}
$('audio').onclick = () => {
  $('menuDlg').close();
  stop();
  $('awRow').hidden = !band();
  $('aLoopRow').hidden = !loop.on;
  $('aLoopT').textContent = `Only the loop, bars ${loop.a + 1} to ${loop.b + 1}`;
  $('aLoop').checked = loop.on;
  $('aClick').checked = metro;
  $('aCount').checked = false;
  const S = [...new Set([50, 60, 70, 75, 80, 85, 90, 95, 100, 110, 120, set.pct])].sort((x, y) => x - y);
  $('aPct').innerHTML = S.map(
    v => `<option value="${v}">${v}%, ${Math.round((base() * v) / 100)} bpm</option>`,
  ).join('');
  $('aPct').value = set.pct;
  audReset();
  $('audDlg').showModal();
};
$('audDlg').onchange = audReset;
$('audDlg').addEventListener('close', audReset);
$('aGo').onclick = async () => {
  if (!$('aBar').hidden) {
    audReset();
    return;
  }
  audReset();
  const run = sndRun,
    q = auWhat(),
    o = { pct: +$('aPct').value, click: $('aClick').checked, count: $('aCount').checked },
    name = [
      plain(rec.title || rec.tracks[0].song.title),
      q === 'one' ? band() && plain(trackName(tr())) : q === 'each' && 'all parts',
      o.pct !== 100 && o.pct + ' percent',
    ]
      .filter(Boolean)
      .join(' - ');
  $('aBar').hidden = false;
  $('aBar').value = 0;
  $('aGo').textContent = 'Stop';
  $('aInfo').textContent = 'Getting the instruments ready…';
  awake(true);
  try {
    await need('lame.min.js');
    const T = q === 'one' ? [tr()] : rec.tracks;
    Sound.init();
    await Promise.all([...new Set(T.map(smpOf))].map(k => Sound.load(k)));
    if (run !== sndRun) return;
    const plan = audioPlan($('aLoop').checked),
      show = f => {
        if (run !== sndRun) return false;
        $('aBar').value = f;
        $('aInfo').textContent = `Making the audio, ${Math.round(f * 100)}%`;
      };
    let blob,
      ext = 'mp3';
    if (q === 'each') {
      const F = [],
        N = rec.tracks.length;
      for (let i = 0; i < N; i++) {
        const b = await audioFile(plan, [[i, 0, 0]], o, f => show((i + f) / N));
        if (!b) return;
        F.push([`${String(i + 1).padStart(2, '0')} ${plain(trackName(rec.tracks[i]))}.mp3`, b]);
      }
      blob = await zip(F);
      ext = 'zip';
    } else {
      const on = rec.tracks.map((t, i) => i).filter(i => picked(rec.tracks[i])),
        cut = on.length > 1 ? 1 - 6.5 * Math.log10(on.length) : 0;
      blob = await audioFile(
        plan,
        q === 'one'
          ? [[rec.cur, 0, 0]]
          : on.map(i => [
              i,
              (rec.tracks[i].vol || 0) + cut,
              rec.tracks.length > 1 ? 0.65 * Math.sin(i * 2.4) : 0,
            ]),
        o,
        show,
      );
      if (!blob) return;
    }
    if (run !== sndRun) return;
    snd = { blob, name: `${name}.${ext}` };
    $('aBar').hidden = true;
    $('aGo').hidden = true;
    const mb = blob.size / 1048576;
    $('aInfo').textContent =
      `Ready: ${mb < 0.1 ? 'under 0.1' : mb.toFixed(1)} MB${ext === 'zip' ? ', ' + rec.tracks.length + ' files' : ''}.`;
    if (ext === 'mp3') {
      sndUrl = URL.createObjectURL(blob);
      $('aPlay').src = sndUrl;
      $('aPlay').hidden = false;
    }
    $('aSave').hidden = false;
    const f = new File([blob], snd.name, { type: blob.type });
    $('aSend').hidden = !(navigator.canShare && navigator.canShare({ files: [f] }));
    awake(false);
  } catch (e) {
    console.error(e);
    if (run !== sndRun) return;
    audReset();
    $('aInfo').textContent =
      e.message === 'net'
        ? 'The MP3 maker could not load. Check your connection and try again.'
        : 'The audio could not be made on this device. Try a loop of a few bars, or one part.';
  }
};
for (const [id, share] of [
  ['aSave', false],
  ['aSend', true],
])
  $(id).onclick = async () => {
    if (!snd) return;
    try {
      await deliver(snd.blob, snd.name, share);
    } catch (e) {
      console.error(e);
      if (!/declin|cancel|denied/i.test(e.code + e.message)) toast('The audio could not be saved.');
    }
  };

/* ---- the save window: choose, see the first page, then save or send ---- */
let pdf = null,
  pdfRun = 0,
  pdfBook = null;
const pick1 = n => document.querySelector(`#pdfDlg [name=${n}]:checked`).value;
async function showPdf() {
  const run = ++pdfRun,
    B = pdfBook,
    every = !B && band() && pick1('pw') === 'all',
    own = B ? B.own : hasPages(every);
  $('plRow').hidden = !own;
  const look = own ? pick1('pl') : 'new',
    big = $('pBig').checked;
  $('pBig').closest('label').hidden = look === 'orig';
  pdf = null;
  $('pSave').disabled = $('pSend').disabled = true;
  $('pInfo').textContent = 'Setting out the music…';
  $('pPrev').style.opacity = 0.4;
  try {
    const bytes = B
      ? await makeBook(B, look, big, (i, n) => {
          if (run !== pdfRun) return false;
          $('pInfo').textContent = `Setting out song ${i} of ${n}…`;
        })
      : await makePdf(every, look, big);
    if (run !== pdfRun || !bytes) return;
    const nm = B
      ? plain(B.b.title) + ' - fingered.pdf'
      : [
          plain(rec.title || rec.tracks[0].song.title),
          band() ? (every ? 'all parts' : plain(trackName(tr()))) : '',
        ]
          .filter(Boolean)
          .join(' - ') + ' - fingered.pdf';
    pdf = { blob: new Blob([bytes], { type: 'application/pdf' }), name: nm };
    $('pSave').disabled = $('pSend').disabled = false;
    const lib = await pdfjs(),
      d = await lib.getDocument({ data: bytes.slice(0), isEvalSupported: false, verbosity: 0 }).promise;
    if (run !== pdfRun) return;
    $('pInfo').textContent =
      `${B ? B.n + (B.n === 1 ? ' song, ' : ' songs, ') : every ? rec.tracks.length + ' parts, ' : ''}${d.numPages} ${d.numPages === 1 ? 'page' : 'pages'} of A4${look === 'orig' ? ', from your own file' : ''}.`.replace(
        look === 'orig' ? ' of A4' : '\0',
        '',
      );
    if (B && B.left) $('pInfo').textContent += ` ${B.left} not read yet, so left out.`;
    if (B && B.multi) $('pInfo').textContent += ' Songs with several parts show the part you opened last.';
    const p = await d.getPage(1),
      v0 = p.getViewport({ scale: 1 }),
      c = document.createElement('canvas'),
      sc = Math.min(2.4, (560 / v0.width) * 1.6),
      v = p.getViewport({ scale: sc });
    c.width = v.width;
    c.height = v.height;
    await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
    if (run !== pdfRun) return;
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', 'The first page');
    $('pPrev').replaceChildren(c);
    $('pPrev').style.opacity = 1;
  } catch (e) {
    console.error(e);
    if (run !== pdfRun) return;
    $('pPrev').replaceChildren();
    $('pInfo').textContent = pdf
      ? 'Ready. The picture of the page could not be shown.'
      : e.message === 'net'
        ? 'The PDF writer could not load. Check your connection.'
        : 'The PDF could not be made.';
  }
}
const pdfOpen = B => {
  pdfBook = B;
  stop();
  $('pwRow').hidden = !!B || !band();
  $('pPrev').replaceChildren();
  const f = new File(['x'], 'x.pdf', { type: 'application/pdf' });
  $('pSend').hidden = !(navigator.canShare && navigator.canShare({ files: [f] }));
  $('pdfDlg').showModal();
  showPdf();
};
$('save').onclick = () => {
  $('prtDlg').close();
  pdfOpen(null);
};
$('pdfDlg').onchange = showPdf;
$('pdfDlg').addEventListener('close', () => {
  pdfRun++;
  $('pPrev').replaceChildren();
});
for (const [id, share] of [
  ['pSave', false],
  ['pSend', true],
])
  $(id).onclick = async () => {
    if (!pdf) return;
    try {
      await deliver(pdf.blob, pdf.name, share);
    } catch (e) {
      console.error(e);
      if (!/declin|cancel|denied/i.test(e.code + e.message)) toast('The PDF could not be saved.');
    }
  };
