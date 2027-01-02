/* ---- opening files ---- */
$('openBtn').onclick = () => {
  stop();
  $('err').hidden = true;
  $('openDlg').showModal();
  pdfjs().catch(() => {});
};
/* ---- a score with its corrections, as one file: for a backup, or for another player.
   A plain text file, because phones share and open those everywhere ---- */
const PACK = 'NoteBook score',
  /* files made before the app was called NoteBook open as well */
  PACKS = [PACK, 'Brass Play-Along score'],
  SITE = 'https://notebook26.pages.dev';
const isPack = async f => {
  try {
    const t = await f.slice(0, 40).text();
    return PACKS.some(k => t.startsWith(k + '\n'));
  } catch (e) {
    return false;
  }
};
const squeeze = async (b, S) =>
  new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new S('gzip'))).arrayBuffer());
const b64 = b => {
    let s = '';
    for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
    return btoa(s);
  },
  un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function pack(recs, shelf = [], pockets = []) {
  const text = JSON.stringify({ v: 1, scores: recs, books: shelf, pockets }, (k, v) =>
    v instanceof ArrayBuffer ? { b64: b64(new Uint8Array(v)) } : v,
  );
  let b = new TextEncoder().encode(text);
  if (window.CompressionStream) b = await squeeze(b, CompressionStream);
  return new Blob([`${PACK}\nTo use this file, go to ${SITE}, tap Add music and choose it.\n` + b64(b)], {
    type: 'text/plain',
  });
}
/* the file may come from anyone: nothing in it may turn into part of the page */
const clean = v => {
  if (typeof v === 'string') return v.replace(/[<>"]/g, '');
  if (!v || typeof v !== 'object') return v;
  if (typeof v.b64 === 'string') return un64(v.b64).buffer;
  if (Array.isArray(v)) return v.map(clean);
  const o = {};
  for (const k of Object.keys(v)) if (!/[<>"]|^__proto__$/.test(k)) o[k] = clean(v[k]);
  return o;
};
async function unpack(f) {
  const t = await f.text();
  let b = un64(t.slice(t.indexOf('\n', t.indexOf('\n') + 1) + 1).trim());
  if (b[0] === 31 && b[1] === 139) {
    if (!window.DecompressionStream)
      throw new Msg("This phone's browser is too old to open this file. Update it and try again.");
    b = await squeeze(b, DecompressionStream);
  }
  const o = clean(JSON.parse(new TextDecoder().decode(b)));
  const P = Array.isArray(o.pockets) ? o.pockets : [];
  if (!Array.isArray(o.scores) || !(o.scores.length || (o.books || []).length || P.length)) throw 0;
  const sound = r => {
    if (
      typeof r.id !== 'string' ||
      !Array.isArray(r.files) ||
      !Array.isArray(r.tracks) ||
      !r.tracks.length ||
      r.tracks.some(t => !t.song || !Array.isArray(t.song.bars) || !t.song.bars.length)
    )
      throw 0;
    r = upgrade(r);
    r.tracks.forEach(t => Music.timeline(Music.finger(t.song, t.set) || t.song, false, true));
    return r;
  };
  return {
    scores: o.scores.map(sound),
    books: (o.books || []).map(k => soundBook(k, sound)),
    pockets: P.map(soundPocket),
  };
}
async function receive(L) {
  let all = [],
    shelf = [],
    small = [],
    bad = 0,
    why = '';
  for (const f of L)
    try {
      const o = await unpack(f);
      all.push(...o.scores);
      shelf.push(...o.books);
      small.push(...o.pockets);
    } catch (e) {
      console.error(e);
      bad++;
      if (e instanceof Msg) why = e.message;
    }
  if (shelf.length === 1 && !all.length && !small.length) {
    $('toast').hidden = true;
    const b = await shelve(shelf[0], true);
    if (!b) return fail(FULL);
    for (const d of ['openDlg', 'mixDlg']) if ($(d).open) $(d).close();
    toast(`${b.title} is ready.`);
    return openBook(b);
  }
  if (!all.length && !shelf.length && !small.length)
    return fail(
      why || 'This file is damaged. Ask for it to be sent again, as a file and not as copied text.',
    );
  if (all.length === 1 && !shelf.length && !small.length) {
    const r = all[0];
    r.id = 's' + Date.now();
    r.when = Date.now();
    $('toast').hidden = true;
    for (const d of ['openDlg', 'mixDlg']) if ($(d).open) $(d).close();
    use(r);
    toast(`${r.title || r.tracks[0].song.title || 'The score'} is ready, with its corrections.`);
    return;
  }
  let n = 0,
    ko = 0;
  for (const r of all) {
    if (await DB.get(r.id)) continue;
    if ((await DB.put(r)) === null) ko++;
    else n++;
  }
  let nb = 0;
  for (const k of shelf) if (!(await BK.get('books', k.book.id)) && (await shelve(k))) nb++;
  let np = 0;
  for (const b of small)
    if (!(await PK.get('books', b.id))) {
      await PK.put('books', b);
      np++;
    }
  for (const d of ['openDlg', 'mixDlg']) if ($(d).open) $(d).close();
  show('home');
  const k = all.length + shelf.length + small.length - n - ko - nb - np;
  toast(
    [
      nb ? `${nb} ${nb === 1 ? 'booklet' : 'booklets'} added.` : '',
      n ? `${n} ${n === 1 ? 'song' : 'songs'} added.` : '',
      np ? `${np} pocket ${np === 1 ? 'booklet' : 'booklets'} added.` : '',
      k ? `${k} already here, left as ${k === 1 ? 'it is' : 'they are'}.` : '',
      ko ? `${ko} could not be saved. This device may be full.` : '',
      bad ? 'One file could not be read.' : '',
    ]
      .filter(Boolean)
      .join(' '),
    6000,
  );
}
/* hand a file over: the phone's share sheet where there is one, otherwise a download */
async function deliver(blob, name, share) {
  if (share && navigator.canShare) {
    const f = new File([blob], name, { type: blob.type });
    if (navigator.canShare({ files: [f] }))
      try {
        await navigator.share({ files: [f], title: name });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
  }
  const dl =
    window.claude && claude.use
      ? await Promise.race([claude.use('downloads'), new Promise(r => setTimeout(r, 8000, null))])
      : null;
  if (dl) await dl.save({ filename: name, data: blob });
  else {
    const l = document.createElement('a');
    l.href = URL.createObjectURL(blob);
    l.download = name;
    l.click();
    setTimeout(() => URL.revokeObjectURL(l.href), 20000);
  }
}
const plain = s =>
  String(s)
    .replace(/♭/g, 'b')
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .trim() || 'score';
const sender = (id, recs, name, share, bad, shelf, small, done) =>
  ($(id).onclick = async () => {
    $(id).disabled = true;
    try {
      await deliver(
        await pack(await recs(), shelf ? await shelf() : [], small ? await small() : []),
        name(),
        share,
      );
      if ($('menuDlg').open) $('menuDlg').close();
      if (done) done();
    } catch (e) {
      console.error(e);
      if (!/declin|cancel|denied/i.test(e.code + e.message)) toast(bad);
    }
    $(id).disabled = false;
  });
sender(
  'shareBtn',
  () => [
    Object.assign({}, alone(rec), {
      title: rec.title || rec.tracks[0].song.title,
      tracks: rec.tracks.map(t => Object.assign({}, t, { vol: 0, mute: false, focus: false })),
    }),
  ],
  () => plain(rec.title || rec.tracks[0].song.title) + ' - NoteBook.txt',
  true,
  'The score could not be sent.',
);
/* everything on this device: songs, booklets, pocket booklets */
const allSongs = async () => ((await DB.all()) || []).filter(r => r.id !== 'demo').map(r => upgrade(r)),
  allBooks = async () => {
    const out = [];
    for (const b of (await BK.all('books')) || []) out.push(await boxed(b));
    return out;
  },
  allPockets = async () => (await PK.all('books')) || [];
sender(
  'backBtn',
  allSongs,
  () => `NoteBook backup ${new Date().toISOString().slice(0, 10)}.txt`,
  false,
  'The backup could not be made.',
  allBooks,
  allPockets,
  () => {
    mem.set('unsaved', 0);
    DB.copied = true;
    drawCard();
  },
);
const demoRec = () => ({
  id: 'demo',
  title: 'Jingle Bells',
  when: Date.now(),
  song: Music.demo(pickInst(mem.get('inst')) || 'trumpet'),
});
for (const id of ['file', 'addFile', 'cam'])
  $(id).onchange = () => {
    const f = [...$(id).files];
    $(id).value = '';
    if (f.length) take(f, id === 'addFile');
  };
for (const t of ['dragover', 'drop', 'dragleave'])
  document.addEventListener(t, e => {
    e.preventDefault();
    $('drop').classList.toggle('over', t === 'dragover');
    if (t === 'drop' && e.dataTransfer.files.length) {
      const f = [...e.dataTransfer.files],
        add = $('mixDlg').open;
      if (!add && !$('openDlg').open) $('openBtn').click();
      take(f, add);
    }
  });
const fail = t => {
  $('toast').hidden = true;
  $('mixDlg').close();
  $('err').textContent = t;
  $('err').hidden = false;
  if (!$('openDlg').open) $('openDlg').showModal();
};
const RANK = Object.fromEntries(
  'piccolo flute eclar clar bclar ssax asax tsax bsax soprano trumpet horn fhorn valve trombone euph ebass tuba other timpani mallets snare bassdrum cymbals kit'
    .split(' ')
    .map((k, i) => [k, i]),
);
/* what an instrument shows for a note: keys held, or the drums struck */
const light = (n, inst) => {
    const k = INST[inst].kind;
    return n.r
      ? k === 'slide'
        ? null
        : k === 'perc'
          ? []
          : ''
      : k === 'perc'
        ? n.k
        : k === 'none'
          ? 'n'
          : k === 'slide'
            ? (n.sl ?? '') + '|' + (n.fg ?? '')
            : n.fg;
  },
  struck = n =>
    n.k
      .map(k => Music.PNAME[k])
      .filter((k, i, a) => a.indexOf(k) === i)
      .join(', ');
class Msg extends Error {
  get plain() {
    return true;
  }
}
/* every part in one file */
async function readFile(f, label, D) {
  const say = (i, n, part) => {
    if (n > 1 && !D) toast(`${label ? label + ': r' : 'R'}eading ${part || 'page'} ${i} of ${n}…`, 60000);
  };
  let songs = [],
    skipped = [];
  if (onPaper(f) || f.raw) {
    const A = await readPdf(f, { all: true, range: f.range }, say, D);
    const r = A.songs[0];
    if (r.scan)
      throw new Msg(
        'No music could be found in the picture. Take it from straight above, in good light, with one page filling the screen.',
      );
    if (r.empty)
      throw new Msg(
        'No music was found in this PDF. If it is a score, export it as MusicXML and open that file.',
      );
    songs = A.songs;
    skipped = A.skipped;
    if (A.choir) return { skipped, choir: true, tracks: songs.map(s => ({ song: s, vol: 0, name: s.name })) };
  } else {
    let s;
    try {
      s = await Music.readXml(f.xml);
    } catch (e) {
      throw /not a MusicXML/.test(e.message) ? new Msg(e.message) : e;
    }
    const all = [s];
    for (let i = 1; i < s.parts; i++) {
      say(i + 1, s.parts, 'part');
      all.push(await Music.readXml(f.xml, i));
    }
    const rows = [];
    for (let i = 0; i < all.length; i++)
      for (const st of all[i].staves)
        rows.push({
          i,
          st,
          s: st === '1' ? all[i] : await Music.readXml(f.xml, i, { staff: st }),
          name: (all[i].name || '') + (st === '1' ? '' : ' (2)'),
        });
    const mid = q => {
        const l = q.bars
          .flatMap(b => b.notes.filter(n => !n.r).map(n => n.o * 7 + 'CDEFGAB'.indexOf(n.s)))
          .sort((a, b) => a - b);
        return l[l.length >> 1] || 28;
      },
      clef = q => (q.bars.find(b => b.notes.some(n => !n.r)) || { clef: 'G' }).clef;
    const plan = Reader.choirPlan(
      rows.map(r => ({
        name: r.name,
        inst: Music.instOf(r.name),
        two: () => r.s.two,
        clef: () => clef(r.s),
        mid: () => mid(r.s),
      })),
    );
    if (plan) {
      const out = [];
      for (let q = 0; q < rows.length; q++)
        for (const g of plan[q]) {
          const r = rows[q],
            c = g.v ? await Music.readXml(f.xml, r.i, { staff: r.st, v: g.v }) : Object.assign({}, r.s);
          if (!c.bars.some(b => b.notes.some(n => !n.r))) continue;
          if (g.k) {
            c.choir = g.k;
            c.name = g.name;
            c.inst = c.src = null;
            if (typeof c.srcTr !== 'number') c.concert = 1;
          }
          out.push({ song: c, vol: 0, name: c.name });
        }
      if (out.length) return { skipped, choir: true, tracks: out };
    }
    for (const q of all) {
      if (!q.bars.length || !q.bars.some(b => b.notes.some(n => !n.r)))
        skipped.push(q.name || 'an empty part');
      else songs.push(q);
    }
    if (!songs.length) throw new Msg('This file has no notes in it.');
  }
  if (songs.length > 1) Music.settleKeys(songs);
  return {
    skipped,
    tracks: songs.map(s => ({
      song: s,
      vol: 0,
      name: (s.name || '').replace(/ \(from the full score\)$/, ''),
    })),
  };
}
/* tidy the list: names that differ, sensible instruments, your own part first in view */
function settle(r) {
  const many = r.tracks.length > 1,
    seen = {};
  r.tracks.forEach(t => {
    if (!t.set) {
      t.set = defaults(t.song);
      if (many && !pickInst(t.song.inst))
        t.set.inst =
          t.song.name && !/^line \d/i.test(t.song.name)
            ? 'other'
            : (t.song.bars.find(b => b.notes.some(n => !n.r)) || t.song.bars[0]).clef === 'G'
              ? 'trumpet'
              : mem.get('tbn') || 'valve';
    }
    if (t.set.inst === 'kit' && t.song.name && /tromb|horn/i.test(t.song.name)) t.set.inst = 'other';
    if (!t.name) t.name = many ? INST[t.set.inst].short : '';
  });
  r.tracks.forEach(t => {
    if (!t.name) return;
    const b = t.name;
    let n = 1;
    while (seen[t.name]) t.name = b + ' ' + ++n;
    seen[t.name] = 1;
  });
  const want = mem.get('inst'),
    k = r.tracks.findIndex(t => t.set.inst === want);
  if (r.cur === undefined) r.cur = Math.max(0, k);
  return r;
}
const notice = (skipped, bad = [], r = rec) => {
  const M = [];
  if (bad.length) M.push(bad.length === 1 ? bad[0] : bad.length + ' files could not be read.');
  if (r.tracks.length > 1) M.push(`${r.tracks.length} parts ready.`);
  if (skipped.length) M.push(`Left out: ${skipped.join(', ')}.`);
  const o = odd();
  if (o.length)
    M.push(
      `${o.join(', ')} ${o.length === 1 ? 'has' : 'have'} a different number of bars, so ${o.length === 1 ? 'it' : 'they'} may drift from the rest.`,
    );
  const nC = view === 'play' ? toCheck().length : 0;
  if (nC && !M.length)
    return toast(
      `${many(nC, 'place')} to check.`,
      9000,
      () => {
        $('toast').hidden = true;
        show('check');
        $('nextBad').click();
      },
      'Look',
    );
  if (M.length) toast(M.join(' '), o.length || bad.length ? 9000 : 5000);
};
const odd = () => (con ? rec.tracks.filter(t => t.song.bars.length !== con.N).map(trackName) : []);
async function take(list, add, whole) {
  if (!Array.isArray(list)) list = [list];
  $('err').hidden = true;
  const seat = { view, id: rec.id, rec };
  stop();
  const sent = [],
    rest = [];
  for (const f of list) ((await isPack(f)) ? sent : rest).push(f);
  if (sent.length) {
    await receive(sent);
    if (!rest.length) return;
    list = rest;
  }
  list.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  {
    const pics = [];
    for (const f of list) if (!f.made && (await isPicture(f))) pics.push(f);
    if (pics.length) {
      return photos(pics, add);
    }
  }
  /* one after the other: a piece added while another is being read waits its turn */
  if (PR.F) toast(`This will be read after ${titleOf(PR.F)}.`);
  else if (PR.hold) toast(`Check the songs in ${PR.hold} first. Then this will be read.`, 7000);
  if (PR.F || PR.hold) for (const d of ['openDlg', 'mixDlg']) if ($(d).open) $(d).close();
  const r = line.then(() => readAll(list, add, whole, seat));
  line = r.catch(e => console.error(e));
  return r;
}
let line = Promise.resolve();
async function readAll(list, add, whole, seat) {
  const files = [],
    tracks = [],
    skipped = [],
    badF = [],
    base = seat.rec,
    called1 = list.length === 1 ? list[0].name.replace(/\.[^.]+$/, '') : many(list.length, 'file');
  let choir = false,
    maybe = null;
  /* is the player still where the file was chosen? Then the music opens by itself */
  const here = () => {
      const a = document.activeElement;
      return (
        view === seat.view &&
        rec.id === seat.id &&
        !playing &&
        !WAIT.on &&
        ![...document.querySelectorAll('dialog[open]')].some(d => !['openDlg', 'mixDlg'].includes(d.id)) &&
        !(a && a.id === 'hq' && a.value)
      );
    },
    sorry = m => {
      if (!here()) return PR.say(called1, m, 'Close');
      PR.done();
      add ? toast(m, 8000) : fail(m);
    };
  if (here()) toast('Reading the score…', 60000);
  for (const f of list) {
    const stem = f.made ? f.name : f.name.replace(/\.[^.]+$/, '');
    try {
      const buf = f.made ? new ArrayBuffer(8) : await f.arrayBuffer(),
        h = new Uint8Array(buf.slice(0, 4)),
        F = f.made
          ? f.made
          : h[0] === 37 && h[1] === 80 && h[2] === 68 && h[3] === 70
            ? { pdf: buf, name: stem }
            : { xml: buf, name: stem };
      if (!F.pdf && !f.made) {
        if (/\.pdf$/i.test(f.name))
          throw new Msg(
            'This PDF is damaged or did not finish downloading. Download it again and try once more.',
          );
        if (/\.(mscz|mscx|sib|musx|mus)$/i.test(f.name))
          throw new Msg(
            'This file only opens in the program that made it. Open it there, export it as MusicXML or PDF, and bring that here.',
          );
        if (/\.midi?$/i.test(f.name))
          throw new Msg(
            'MIDI files have no written notes to show. Export the score as MusicXML or PDF instead.',
          );
      }
      if ((F.pdf || f.made) && list.length === 1 && !add && !whole) {
        const O = await lookThrough(F);
        if (O && !O.booklet && O.pieces && O.pieces.length > 2)
          maybe = () => review(F, Object.assign(O, { songs: O.pieces }), f);
        if (O && O.booklet) {
          if (halted.has(F)) throw new Msg('Stopped.');
          if (here()) {
            PR.done();
            $('toast').hidden = true;
            return review(F, O, f);
          }
          /* the songs wait in the strip until the player has time for them */
          return new Promise(y => {
            PR.say(titleOf(F), `${many(O.songs.length, 'song')} found`, 'Check them', () => {
              stop();
              review(F, O, f);
              y();
            });
            PR.hold = titleOf(F);
          });
        }
      }
      const A = await readFile(F, list.length > 1 ? stem : '');
      if (halted.has(F)) throw new Msg('Stopped.');
      A.tracks.forEach(t => {
        t.file = files.length;
        if (!t.name && (list.length > 1 || add)) t.name = stem;
        if (f.title || !t.song.title || t.song.title === 'Untitled') t.song.title = f.title || stem;
        if (f.inst && A.tracks.length === 1 && !A.choir)
          t.set = Object.assign(defaults(t.song), { inst: f.inst });
        if (!t.song.tempo && F.scanned) {
          t.song.tempo = 100;
          t.song.guess = 1;
        }
        tracks.push(t);
      });
      if (A.choir) choir = true;
      skipped.push(...A.skipped);
      files.push(F);
    } catch (e) {
      if (e.message === 'Stopped.') return PR.done();
      console.error(e);
      const m =
        e.message === 'net'
          ? 'The PDF reader could not load. Check your internet connection and try again.'
          : e.name === 'PasswordException'
            ? 'This PDF is locked with a password. Save an unlocked copy and open that.'
            : e instanceof Msg
              ? e.message
              : 'This file could not be read. Open a PDF exported from a notation program, or a MusicXML file.';
      if (e.message !== 'net')
        Reports.add(
          {
            kind: 'open',
            ref: 'open/' + m.slice(0, 60) + (f.size || ''),
            sig: 'open: ' + m.slice(0, 70),
            title: stem.slice(0, 80),
            detail: {
              said: m,
              why: String(e.message).slice(0, 200),
              kind: (f.name.match(/\.[a-z0-9]{1,8}$/i) || [''])[0],
              bytes: f.size || 0,
            },
          },
          () => firstPage(f),
        );
      if (list.length === 1) return sorry(m);
      badF.push(stem + ' could not be read.');
    }
  }
  if (tracks.length && navigator.storage && navigator.storage.persist)
    navigator.storage.persist().catch(() => {});
  if (!tracks.length)
    return sorry(
      'None of these files could be read. Open PDFs exported from a notation program, or MusicXML files.',
    );
  /* parts for a piece the player has left wait too: that piece may be playing, or open for changes */
  if (add && base.id !== 'demo' && !here())
    return PR.say(called1, 'Ready to join ' + (base.title || 'your piece'), 'Add', async () => {
      stop();
      if (rec.id !== base.id)
        use((base.book ? await songOf(base.id) : await DB.get(base.id)) || base, 'play');
      settled(rec);
    });
  settled(base);
  function settled(base) {
    let r;
    if (add && base.id !== 'demo') {
      r = base;
      const o = r.files.length;
      tracks.forEach(t => (t.file += o));
      r.files = r.files.concat(files);
      r.tracks.forEach(t => (t.name = trackName(t)));
      r.tracks = r.tracks.concat(tracks);
    } else {
      r = { id: 's' + Date.now(), when: Date.now(), files, tracks };
      newMusic();
    }
    if (choir && !add) castChoir(r);
    // the same part twice, once in a full score and once on its own: keep the player's own
    if (r.files.length > 1) {
      const cnt = r.files.map((_, i) => r.tracks.filter(t => t.file === i).length);
      r.tracks = r.tracks.filter(
        t =>
          !(
            cnt[t.file] > 1 &&
            r.tracks.some(
              q =>
                q !== t &&
                q.file !== t.file &&
                cnt[q.file] === 1 &&
                (q.name || '').toLowerCase() === (t.name || '').toLowerCase() &&
                q.song.bars.length === t.song.bars.length,
            )
          ),
      );
    }
    const own = add ? null : undefined,
      me = add && base.tracks[base.cur];
    settle(r);
    if (list.length > 1 && !add) {
      const c = r.tracks[r.cur];
      r.tracks = r.tracks
        .map((t, i) => [RANK[t.set.inst] ?? 9, i, t])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1])
        .map(x => x[2]);
      r.cur = r.tracks.indexOf(c);
    }
    if (me) {
      const k = r.tracks.indexOf(me);
      if (k >= 0) r.cur = k;
    }
    const open = r => {
      $('toast').hidden = true;
      for (const d of ['openDlg', 'mixDlg']) if ($(d).open) $(d).close();
      use(r, 'play');
      if (r.voices && !add) assign(true);
      else notice(skipped, badF);
      /* no titles were found, so it was read as one song. The player knows better if it is not */
      if (maybe && $('toast').hidden)
        toast(
          'Read as one song. Is it a booklet?',
          9000,
          () => {
            stop();
            maybe();
          },
          'Divide it',
        );
    };
    if (add || here()) {
      PR.done();
      open(r);
    } else {
      /* keep it among the music, and say so */
      r.title = r.tracks[0].song.title;
      DB.put(lighter(r)).then(() => view === 'home' && library());
      PR.say(
        r.title,
        'Ready to play',
        'Open',
        async () => {
          const q = await DB.get(r.id);
          if (q) open(q);
        },
        r.id,
      );
    }
    logReading(r);
  }
}
/* how many files are being read now. The app does not change to a new version in the middle of it */
let atWork = 0;
const readPdf = async (...a) => {
  atWork++;
  try {
    return await readPdfFile(...a);
  } finally {
    atWork--;
  }
};
async function readPdfFile(F, opt, say, D) {
  const lib = F.pdf ? await pdfjs() : { OPS: {} },
    was = !D && looked.get(F),
    d = D ? D.doc : was ? was.doc : await openFile(F),
    odd = [],
    strange = [];
  if (was) {
    looked.delete(F);
    D = undefined;
  }
  try {
    return await Reader.readPdf(
      d,
      lib.OPS,
      Object.assign(
        {
          prefer: mem.get('inst'),
          progress: say,
          cache: D ? D.cache : was && was.cache,
          scans: F.scans || (F.scans = {}),
          scan: (p, page) => scanPage(F, p, page, d.numPages, q => d.getPage(q + 1)),
          odd,
          tell: q => strange.push(q),
        },
        opt,
      ),
    );
  } finally {
    if (!D && d.destroy) d.destroy();
    for (const q of strange)
      Reports.add(
        {
          kind: 'song',
          ref: `page/${F.name || ''}/${q.p}`,
          sig: 'page read as a picture',
          title: titleOf(F),
          detail: Object.assign(
            {
              page: q.p,
              why: `The notes on page ${q.p} are stored in an unusual way, so the page was read as a picture.`,
            },
            q,
          ),
        },
        async () => {
          const c = await wholePage(F, q.p - 1);
          return c ? [[`Page ${q.p}`, await jpeg(c, 0.6)]] : [];
        },
      );
    if (odd.length)
      Reports.add(
        {
          kind: 'symbol',
          ref: 'symbol/' + (F.name || '') + odd.length,
          sig:
            'sign: ' +
            (odd[0].font || 'unknown font').replace(/^[A-Z]{6}\+/, '').replace(/^[A-Z]{6}[^\x20-\x7e]+/, ''),
          title: titleOf(F),
          detail: { signs: odd },
        },
        () => oddPics(F, odd),
      );
  }
}
