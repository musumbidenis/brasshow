/* ---- My music: the first screen, with every song and booklet ---- */
const PIC = {
  note: '<i>' + ICO('M9 18a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM9 18V5l10-2v4L9 9') + '</i>',
  book:
    '<i class="b">' +
    ICO(
      'M4 5.500C7 4 10 4.500 12 6.500 14 4.500 17 4 20 5.500V19c-3-1.500-6-1-8 1-2-2-5-2.500-8-1zM12 6.500V20',
    ) +
    '</i>',
};
const MORE =
  '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.900"/><circle cx="12" cy="12" r="1.900"/><circle cx="12" cy="19" r="1.900"/></svg>';
let shelf = [];
async function library() {
  if (DB.lost.size) await DB.again();
  const [a, b, c] = await Promise.all([DB.all(), BK.all('books'), PK.all('books')]);
  shelf = [
    ...(a || [])
      .filter(r => r.id !== 'demo')
      .map(r => {
        const t = r.tracks || [r],
          n = t.length;
        return {
          id: r.id,
          kind: 'song',
          title: r.title || 'Untitled',
          sub: n > 1 ? `Full score, ${n} parts` : INST[(t[0].set || {}).inst] ? INST[t[0].set.inst].name : '',
          when: r.when,
          lost: DB.lost.has(r.id),
        };
      }),
    ...(b || []).map(r => ({
      id: r.id,
      kind: 'book',
      title: r.title,
      sub: many(r.songs.length, 'song'),
      left: r.songs.filter(s => s.state === 'todo').length,
      songs: r.songs,
      when: r.when,
    })),
    ...(c || []).map(r => ({
      id: r.id,
      kind: 'pocket',
      title: r.title,
      sub: 'Pocket booklet, ' + many(r.songs.length, 'song'),
      when: r.when,
    })),
  ].sort((p, q) => q.when - p.when);
  $('backBtn').hidden = !shelf.length;
  drawLib();
  drawCard();
}
const rowLib = q =>
  `<li><button data-open="${esc(q.id)}" data-kind="${q.kind}">${q.kind === 'song' || q.kind === 'demo' ? PIC.note : PIC.book}<span>${esc(q.title)}<small>${esc(q.sub)}${q.left ? `, ${q.left} not read yet` : ''}</small>${q.lost ? '<small class="warn">Not saved</small>' : ''}</span></button>${q.kind === 'demo' ? '' : `<button class="ix" data-more="${esc(q.id)}" aria-label="More for ${esc(q.title)}">${MORE}</button>`}</li>`;
function drawLib() {
  const q = plainly($('hq').value).split(/\s+/).filter(Boolean),
    hit = t => q.every(w => plainly(t).includes(w));
  let L = shelf.filter(s => hit(s.title));
  /* a search also looks inside the booklets */
  const inside = q.length
    ? shelf.flatMap(b => (b.songs || []).filter(s => hit(s.title)).map(s => ({ s, b })))
    : [];
  if (!q.length || (!shelf.length && hit('Jingle Bells')))
    L = [...L, { id: 'demo', kind: 'demo', title: 'Jingle Bells', sub: 'Example tune' }];
  $('lib').innerHTML =
    L.map(rowLib).join('') +
    inside
      .map(
        ({ s, b }) =>
          `<li><button data-song="${esc(s.id)}" data-book="${esc(b.id)}">${PIC.note}<span>${esc(s.title)}<small>in ${esc(b.title)}</small></span></button></li>`,
      )
      .join('');
  $('opening').hidden = true;
  $('hello').hidden = !!shelf.length;
  $('hfind').hidden = !shelf.length;
  $('hnone').hidden = !!(L.length || inside.length);
}
$('hq').oninput = drawLib;
$('lib').onclick = async e => {
  const o = e.target.closest('[data-open]'),
    s = e.target.closest('[data-song]'),
    m = e.target.closest('[data-more]');
  if (m) return itemMenu(shelf.find(q => q.id === m.dataset.more));
  if (s) {
    const b = await getBook(s.dataset.book),
      x = b && b.songs.find(q => q.id === s.dataset.song);
    if (x) await playSong(b, x);
    return;
  }
  if (!o) return;
  const id = o.dataset.open;
  if (o.dataset.kind === 'book') return openBook(await getBook(id));
  if (o.dataset.kind === 'pocket') return openPocket(await PK.get('books', id));
  if (id === 'demo' && unasked()) return askInst(() => use(demoRec()));
  const r = id === 'demo' ? demoRec() : rec.id === id ? rec : await DB.get(id);
  if (!r) return library();
  r.when = Date.now();
  use(r);
};
$('toHome').onclick = () => show('home');
/* a box closed over the list may have changed what is in it */
for (const d of ['bkDlg', 'pkDlg', 'boDlg'])
  $(d).addEventListener('close', () => {
    if (view === 'home') library();
  });

/* ---- one thing in the list: print, send, remove ---- */
let item = null;
function itemMenu(q) {
  if (!q) return;
  item = q;
  $('itH').textContent = q.title;
  $('itOpt').hidden = q.kind !== 'book';
  $('itPrint').hidden = q.kind === 'pocket';
  $('itSend').hidden = q.kind !== 'song';
  $('itDel').textContent = 'Remove';
  delete $('itDel').dataset.sure;
  $('itDlg').showModal();
}
$('itPrint').onclick = async () => {
  const q = item;
  $('itDlg').close();
  if (q.kind === 'book') return printSheet({ book: await getBook(q.id) });
  if (rec.id !== q.id) use(await DB.get(q.id), 'home');
  printSheet({});
};
$('itOpt').onclick = async () => {
  $('itDlg').close();
  shownBook = await getBook(item.id);
  $('bkMore').click();
};
$('itSend').onclick = async () => {
  if (rec.id !== item.id) use(await DB.get(item.id), 'home');
  $('itDlg').close();
  $('shareBtn').click();
};
$('itDel').onclick = async () => {
  const b = $('itDel');
  if (!b.dataset.sure) {
    b.dataset.sure = 1;
    b.textContent = item.kind === 'book' ? 'Remove the booklet and its songs?' : 'Really remove it?';
    return;
  }
  if (item.kind === 'book') await dropBook(await getBook(item.id));
  else if (item.kind === 'pocket') await PK.del('books', item.id);
  else {
    await DB.del(item.id);
    if (rec.id === item.id) {
      forget();
      use(demoRec(), 'home');
    }
  }
  $('itDlg').close();
  library();
};

/* ---- the one menu: what it offers depends on the screen ---- */
function menuFor(where) {
  const home = where === 'home';
  document.querySelectorAll('#menuDlg .ofS').forEach(b => (b.hidden = home));
  document.querySelectorAll('#menuDlg .ofH').forEach(b => (b.hidden = !home));
  $('voicesBtn').hidden = home || !rec.voices;
  $('shareBtn').hidden = home || rec.id === 'demo';
  /* a piece written here has no printed page to compare with */
  $('checkBtn').hidden = home || !!rec.made || isShort();
  $('shBtn').textContent = !home && isShort() ? 'Show the original' : 'Make shorter';
  if (home) {
    $('backBtn').hidden = !shelf.length;
    $('inst2').hidden = !canInstall();
    $('offT').hidden = !$('offT').textContent;
  }
  $('menuDlg').showModal();
}
$('homeMenu').onclick = () => menuFor('home');
$('abBtn').onclick = () => {
  $('menuDlg').close();
  $('abDlg').showModal();
};
$('addP').onclick = () => {
  $('menuDlg').close();
  $('addFile').click();
};

/* ---- the instrument, one tap from the song ---- */
const BRASS = 'trumpet soprano horn fhorn valve trombone euph ebass tuba'.split(' ');
let asking = null;
function askInst(then) {
  asking = then || (() => {});
  asking.only = !!then;
  $('instBtn').click();
  $('inH').textContent = 'What do you play?';
}
$('instDlg').addEventListener('close', () => {
  const f = asking;
  if (!f) return;
  asking = null;
  mem.set('asked', 1);
  f();
});
$('instBtn').onclick = () => {
  stop();
  $('inH').textContent = 'Instrument';
  $('inT').hidden = !asking;
  $('inSet').hidden = !!asking;
  const row = k => nameRow(k, INST[k].name, !asking && k === set.inst);
  $('inL').innerHTML = BRASS.map(row).join('');
  $('inL2').innerHTML = Object.keys(INST)
    .filter(k => !BRASS.includes(k))
    .map(row)
    .join('');
  $('inMore').open = !asking && !BRASS.includes(set.inst);
  $('instDlg').showModal();
  $('instDlg').scrollTop = 0;
};
$('instDlg').onclick = e => {
  const b = e.target.closest('[data-i]');
  if (!b) return;
  const k = b.dataset.i,
    eg = rec.id === 'demo' && INST[k].kind !== 'perc';
  /* the example is written for whoever plays it */
  if ((asking && asking.only) || eg) {
    if (INST[k].kind !== 'perc') mem.set('inst', k);
    if (/valve|trombone/.test(k)) mem.set('tbn', k);
    if (!asking) use(demoRec());
  } else {
    fillSetup();
    $('inst').value = k;
    $('inst').onchange();
  }
  $('instDlg').close();
};
$('inSet').onclick = () => {
  $('instDlg').close();
  $('setupBtn').click();
};

/* ---- everything to do with paper, in one place ---- */
let toPrint = null;
function printSheet({ book }) {
  toPrint = book || null;
  $('save').hidden = !!book;
  const b = book || (rec.book ? { title: $('bkName').textContent } : null);
  $('ptBook').hidden = !b;
  if (b) $('ptBn').textContent = `${b.title}, on A4 with fingerings`;
  $('prtDlg').showModal();
}
$('printBtn').onclick = () => {
  stop();
  printSheet({});
};
$('ptBook').onclick = async () => {
  shownBook = toPrint || (await getBook(rec.book));
  $('prtDlg').close();
  $('boPdf').click();
};
$('ptPocket').onclick = async () => {
  $('prtDlg').close();
  if (toPrint) return pickSongs(null, toPrint);
  if (rec.id === 'demo') return pickSongs();
  const b = rec.book ? await getBook(rec.book) : null;
  pickSongs(null, b, rec.id);
};

/* ---- a quiet reminder: music lives only on this device, so it needs a copy and a place on the home screen ---- */
const newMusic = () => mem.set('unsaved', (+mem.get('unsaved') || 0) + 1);
/* the app has a new address. A browser keeps music apart for each address, so it is handed over, once, from page to page */
const MOVE = window.MOVE_TEST || { from: 'https://brasshow.pages.dev', to: 'https://notebook26.pages.dev' };
function moveOver() {
  const w = window.open(MOVE.to + '/#move');
  if (!shelf.length) return;
  const byFile = () =>
    toast(
      'If your music has not arrived, choose Back up all my music in the menu here, then open that file at the new address with Add music.',
      20000,
    );
  if (!w) return byFile();
  const wait = setTimeout(byFile, 25000);
  let sent = 0;
  addEventListener('message', async function f(e) {
    if (e.origin !== MOVE.to || e.source !== w || !e.data) return;
    clearTimeout(wait);
    if (e.data.nb === 'ready' && !sent) {
      sent = 1;
      try {
        w.postMessage(
          { nb: 'music', all: await pack(await allSongs(), await allBooks(), await allPockets()) },
          MOVE.to,
        );
      } catch (x) {
        console.error(x);
        byFile();
      }
    }
    if (e.data.nb === 'done') {
      removeEventListener('message', f);
      mem.set('moved', 1);
      drawCard();
      toast('Your music is at the new address too. Use that one from now on.', 9000);
    }
  });
}
function moveIn() {
  if (location.origin !== MOVE.to || location.hash !== '#move') return;
  history.replaceState(history.state, '', location.pathname);
  const w = window.opener;
  if (!w) return;
  let got = 0;
  addEventListener('message', async e => {
    if (got || e.origin !== MOVE.from || e.source !== w || !e.data || e.data.nb !== 'music') return;
    if (!(e.data.all instanceof Blob)) return;
    got = 1;
    toast('Bringing your music over…', 120000);
    await receive([e.data.all]);
    w.postMessage({ nb: 'done' }, MOVE.from);
  });
  w.postMessage({ nb: 'ready' }, MOVE.from);
}
let askInstall = null;
const standing = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches,
  isIos = /iPhone|iPad/.test(navigator.userAgent),
  canInstall = () => !window.claude && !standing() && !!(askInstall || isIos);
function drawCard() {
  const n = +mem.get('unsaved') || 0,
    el = $('card'),
    rest = k => Date.now() - (+mem.get('later-' + k) || 0) > 14 * 86400000;
  let k = '';
  if (DB.lost.size && !DB.copied) {
    const n = DB.lost.size,
      t = n === 1 ? esc([...DB.lost.values()][0].title || 'One song') + ' is' : n + ' songs are';
    el.innerHTML = `<p>${t} not saved, because this device may be full. Save a copy before you close NoteBook.</p><button class="main" data-c="back">Save a copy</button>`;
    el.hidden = false;
    return;
  }
  if (location.origin === MOVE.from && rest('move')) k = 'move';
  else if (shelf.length && n >= 1 && canInstall() && rest('inst') && shelf.some(q => q.kind !== 'song'))
    k = 'inst';
  else if (n >= 5 && shelf.length && rest('back')) k = 'back';
  el.hidden = !k;
  if (!k) return;
  if (k === 'move') {
    const own = shelf.length && !mem.get('moved');
    el.innerHTML = `<p>NoteBook has a new address: <b>${MOVE.to.slice(8)}</b>${own ? '. Take your music with you.' : ''}</p><button class="ix" data-c="later" aria-label="Not now">${ICO('M6 6l12 12M18 6L6 18')}</button><button class="main" data-c="move">${own ? 'Move my music' : 'Open it there'}</button>`;
    el.dataset.k = k;
    return;
  }
  el.innerHTML =
    (k === 'inst'
      ? '<p>Keep your music safer and open it like an app: add it to your home screen.</p>'
      : `<p>${n} new pieces since your last backup. They are only on this device.</p>`) +
    `<button class="ix" data-c="later" aria-label="Not now">${ICO('M6 6l12 12M18 6L6 18')}</button><button class="main" data-c="${k}">${k === 'inst' ? 'Add to the home screen' : 'Back up now'}</button>`;
  el.dataset.k = k;
}
$('card').onclick = e => {
  const b = e.target.closest('[data-c]');
  if (!b) return;
  if (b.dataset.c === 'back') return $('backBtn').click();
  if (b.dataset.c === 'move') return mem.get('moved') ? window.open(MOVE.to) : moveOver();
  if (b.dataset.c === 'inst') $('inst2').click();
  mem.set('later-' + $('card').dataset.k, Date.now());
  drawCard();
};

/* ---- start ---- */
icon();
use(demoRec(), 'home');
$('openBtn').disabled = $('homeMenu').disabled = false;
moveIn();
