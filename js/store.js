/* ---- saved scores (this device only) ---- */
const DB = {
  open() {
    return (
      this.p ||
      (this.p = new Promise(y => {
        try {
          const r = indexedDB.open('brass-playalong', 1);
          r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id' });
          r.onsuccess = () => y(r.result);
          r.onerror = () => y(null);
        } catch (e) {
          y(null);
        }
      }))
    );
  },
  async run(m, f) {
    const d = await this.open();
    if (!d) return null;
    return new Promise(y => {
      try {
        const t = d.transaction('songs', m),
          r = f(t.objectStore('songs'));
        /* a full device can refuse at the very end, so a save counts only once all of it is done */
        if (m === 'readonly') r.onsuccess = () => y(r.result);
        else t.oncomplete = () => y(r.result ?? true);
        t.onabort = t.onerror = r.onerror = () => y(null);
      } catch (e) {
        y(null);
      }
    });
  },
  /* songs the device would not keep: they stay in the list until the app is closed */
  lost: new Map(),
  copied: false,
  async all() {
    const L = (await this.run('readonly', s => s.getAll())) || [];
    return [...L.filter(r => !this.lost.has(r.id)), ...this.lost.values()];
  },
  async get(id) {
    return this.lost.get(id) || this.run('readonly', s => s.get(id));
  },
  async put(o) {
    const v = await this.run('readwrite', s => s.put(o));
    if (v !== null) this.lost.delete(o.id);
    else if (o.id !== 'demo') {
      const first = !this.lost.has(o.id);
      this.lost.set(o.id, o);
      if (first) {
        this.copied = false;
        toast(
          `${o.title || 'This song'} could not be saved. This device may be full.`,
          15000,
          () => $(rec.id === o.id ? 'shareBtn' : 'backBtn').click(),
          'Save a copy',
        );
      }
    }
    return v;
  },
  /* there may be room by now */
  async again() {
    for (const o of [...this.lost.values()]) await this.put(o);
  },
  del(id) {
    this.lost.delete(id);
    return this.run('readwrite', s => s.delete(id));
  },
};
const mem = {
  get(k) {
    try {
      return localStorage.getItem('bpa-' + k);
    } catch (e) {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('bpa-' + k, v);
    } catch (e) {}
  },
};

let rec = null,
  song = null,
  set = null,
  TL = null,
  horn = null,
  view = 'home',
  sel = null,
  undo = [],
  bad = [],
  doc = null,
  docFor = null,
  lay = null,
  saveT = 0,
  shown = null;
/* a part that just says Trombone goes to the kind of trombone used last; valve trombone to begin with */
const pickInst = k => (k === 'anytrombone' ? mem.get('tbn') || 'valve' : INST[k] ? k : null);
const defaults = s => ({
  inst: pickInst(s.inst) || mem.get('inst') || 'trumpet',
  src: 'auto',
  read: 'auto',
  oct: 'auto',
  pct: 100,
});
const toast = (t, ms = 4200, tap, word = 'Open') => {
  /* shown just above the play bar, and in front of any open box */
  const el = $('toast');
  if (el.showPopover) {
    if (el.matches(':popover-open')) el.hidePopover();
    setTimeout(() => {
      if (!el.hidden && !el.matches(':popover-open')) el.showPopover();
    });
  }
  $('toast').textContent = t;
  el.dataset.at = Date.now();
  /* above the bottom bar, however tall it is by the time the message is seen */
  const above = () =>
    el.style.setProperty('--tb', ($('bar').offsetHeight ? $('bar').offsetHeight + 12 : 86) + 'px');
  above();
  setTimeout(above);
  /* what a tap does has a button of its own */
  if (tap) {
    const b = document.createElement('button');
    b.textContent = word;
    $('toast').append(b);
  }
  $('toast').onclick = tap || null;
  if (tap) $('toast').dataset.tap = 1;
  else delete $('toast').dataset.tap;
  $('toast').hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => ($('toast').hidden = true), ms);
};
let saveR = null;
const store = r => {
  r.title = r.tracks[0].song.title;
  r.book ? keepSong(r) : DB.put(lighter(r));
  if (r === rec) mem.set('last', r.id);
};
function persist() {
  clearTimeout(saveT);
  if (saveR && saveR !== rec) store(saveR);
  const r = (saveR = rec);
  saveT = setTimeout(() => {
    saveR = null;
    store(r);
  }, 250);
}
/* a removed score must not come back through a save that was still waiting */
const forget = () => {
  clearTimeout(saveT);
  saveR = null;
};
/* how the player looks and behaves; kept on this device */
const V = Object.assign(
  {
    count: mem.get('count') === '0' ? 'off' : 'start',
    fing: 1,
    names: 0,
    color: 0,
    dark: 0,
    empty: 1,
    repeats: 0,
    num: 'line',
    labels: 'all',
    layout: 'scroll',
    zoom: 100,
    conc: 0,
    follow: 'top',
    tiles: 0,
    slide: 'pos',
    allp: 1,
    v: 5,
  },
  (() => {
    try {
      const o = JSON.parse(mem.get('view')) || {};
      if (!o.v) delete o.follow;
      if (o.v !== 5) {
        /* choices that have gone: the defaults do the job */
        for (const k of [
          'head',
          'tint',
          'hl',
          'strip',
          'title',
          'width',
          'lag',
          'lagAuto',
          'mas',
          'mvol',
          'beat',
          'cbars',
        ])
          delete o[k];
        if (!(o.v >= 4)) {
          delete o.tiles;
          delete o.allp;
        }
        if (o.count === 'loop') o.count = 'start';
        o.v = 5;
      }
      return o;
    } catch (e) {
      return {};
    }
  })(),
);
Music.setSlide(V.slide);
const LOOK = () => ({ nofing: !V.fing, names: V.names, color: V.color, num: V.num === 'off' ? '' : V.num }),
  smpOf = t => (t.smp && band() && INST[t.set.inst].kind !== 'perc' ? t.smp : INST[t.set.inst].smp);
let PS = [];
const play = () => PS[rec.cur] || song;
/* a saved score is a set of parts (tracks) read from one or more files. Older saves held a single part */
let con = null,
  TLs = [],
  tab = 'my',
  focus = mem.get('focus') === '1';
const tr = () => rec.tracks[rec.cur],
  band = () => rec.tracks.length > 1,
  file = () => rec.files[tr().file] || {},
  base = () => (con ? con.tempo : song.tempo),
  clockBars = () => (con ? con.cond.bars : play().bars),
  key = () => rec.id + '/' + rec.cur;
function upgrade(r) {
  delete r.hear;
  if (!r.tracks) {
    r.tracks = [{ song: r.song, set: r.set, file: 0, vol: 0 }];
    r.files = [{ pdf: r.pdf, xml: r.xml }];
    delete r.song;
    delete r.set;
    delete r.pdf;
    delete r.xml;
    delete r.part;
  }
  if (!r.tracks[r.cur]) r.cur = 0;
  r.tracks.forEach(t => {
    t.set = t.set || defaults(t.song);
    if (!INST[t.set.inst]) t.set.inst = 'trumpet';
  });
  return r;
}
const setTitle = v => {
  rec.title = v;
  for (const x of [...rec.tracks, ...(rec.voices || [])]) x.song.title = v;
};
/* some PDFs lose the flat sign of "Trumpet in B♭". No band instrument is in B, and only some are ever in E */
const flat = s =>
  s &&
  s
    .replace(/\bin B$/, 'in B♭')
    .replace(/((cornet|sax\w*|clarinet|bass|tuba|(alto|tenor) horn) in E)$/i, '$1♭');
const trackName = t => flat(t.vid ? t.name : t.name || t.song.name || INST[t.set.inst].name);

function use(r, go) {
  stop();
  rec = upgrade(r);
  song = tr().song;
  set = tr().set;
  /* pieces saved when one part could be put in front of the others: the rest are simply off now */
  if (rec.tracks.some(t => t.focus))
    for (const t of rec.tracks) {
      t.mute = !t.focus;
      delete t.focus;
    }
  undo = [];
  sel = null;
  if (!song.tempo) {
    song.tempo = 100;
    song.guess = 1;
  }
  tick = 0;
  loop.on = false;
  loop.a = 0;
  $('loop').setAttribute('aria-pressed', false);
  $('loopRow').hidden = true;
  rec.tracks.forEach(t => {
    t.set.ks = rec.ks || 0;
    t.set.conc = V.conc;
    if (t.song !== song) Music.finger(t.song, t.set);
  });
  if (!band()) tab = 'my';
  refresh(true);
  loop.b = Math.min(3, clockBars().length - 1);
  $('loopB').value = loop.b;
  persist();
  if (PR.id && PR.id === rec.id) PR.done();
  show(go || 'play');
  bookBar();
  /* nothing says what it is for: the player knows, and is asked once */
  if (go !== 'home' && !band() && rec.id !== 'demo' && !pickInst(song.inst) && unasked()) askInst();
}
const unasked = () => !mem.get('inst') && !mem.get('asked');
/* show another part of the same piece; the band keeps playing */
/* drums are never the guess for the next file: most files are for brass or woodwind */
const keepInst = () => {
  if (INST[set.inst].kind !== 'perc') mem.set('inst', set.inst);
};
function setCur(k) {
  if (k === rec.cur || !rec.tracks[k]) return;
  const o = set;
  rec.cur = k;
  song = tr().song;
  set = tr().set;
  set.pct = o.pct;
  set.plain = o.plain;
  if (!song.tempo) song.tempo = base();
  undo = [];
  sel = null;
  $('ed').hidden = true;
  lastC = null;
  keepInst();
  refresh(true);
  mix();
  persist();
}
/* recompute everything that depends on the notes or the setup */
function refresh(all) {
  set.ks = rec.ks || 0;
  set.conc = V.conc;
  Music.finger(song, set);
  bad = Music.check(song);
  retime();
  shown = Music.view(play(), set);
  const nC = toCheck().length;
  $('badN').hidden = $('badM').hidden = !nC;
  $('badN').textContent = $('badM').textContent = nC;
  $('menuBtn').setAttribute('aria-label', nC ? `More, ${nC} to check` : 'More');
  if (all) {
    horn = Instrument.mount($('horn'), set.inst);
    $('title').textContent = rec.tracks[0].song.title || 'Untitled';
    const sl = [],
      n = clockBars().length;
    for (let i = 0; i < n; i++) sl.push(`<option value="${i}">${i + 1}</option>`);
    $('loopA').innerHTML = $('loopB').innerHTML = sl.join('');
    $('loopA').value = loop.a;
    $('loopB').value = loop.b;
    if (audioReady) Sound.load(smpOf(tr()));
    $('seg').hidden = !band();
    $('myN').textContent = trackName(tr());
    $('instBtn').hidden = band();
    fillNear();
    setMode();
    drawTiles();
    $('voicesBtn').hidden = !rec.voices;
    $('prog').max = TL.total;
  }
  sub();
  tempoText();
  lay = null;
  flay = null;
  if (tick > TL.total) tick = 0;
  if (view === 'play') paint(true);
  else if (view === 'check') drawCheck();
  else if (view === 'write') drawWrite();
}
/* one clock for every part */
function retime() {
  const S = rec.tracks.map(t => t.song),
    fl = !set.plain;
  PS = S;
  if (V.repeats && view !== 'write') {
    const q = S.length > 1 ? Music.conduct(S, false, fl).seq : Music.order(S[0]);
    PS = S.map(o =>
      Object.assign({}, o, {
        bars: q
          .filter(i => o.bars[i])
          .map(i => {
            const c = Object.assign({}, o.bars[i], { no: o.bars[i].no ?? i + 1 });
            for (const k of ['same', 'rs', 're', 'volta', 'segno', 'coda', 'tocoda', 'fine', 'jump', 'al'])
              delete c[k];
            return c;
          }),
      }),
    );
  }
  con = band() ? Music.conduct(PS, loop.on, fl) : null;
  TLs = PS.map(o => Music.timeline(o, loop.on, fl, con));
  TL = TLs[rec.cur];
}
/* move the whole band to another key */
function rekey(k) {
  rejoin(() => {
    if (k !== rec.ks) rec.keep = 0;
    rec.ks = k;
    rec.tracks.forEach(t => {
      t.set.ks = k;
      t.set.conc = V.conc;
      Music.finger(t.song, t.set);
    });
    refresh(true);
  });
  persist();
}
const sub = () => {
  $('sub').textContent = INST[set.inst].short;
  $('sysBtn').innerHTML = '<b>' + esc(Music.describe(song, set)) + '</b> · change';
};
$('sysBtn').onclick = () => $('setupBtn').click();
const tempoText = () => {
  $('pct').innerHTML = `${set.pct}%<small>${Math.round((base() * set.pct) / 100)} bpm</small>`;
  $('wPct').innerHTML = `${Math.round((base() * set.pct) / 100)}<small>BPM</small>`;
};
/* the phone's back button closes what is open instead of leaving the app */
const backs = {};
function catchBack(k, f) {
  dropBack(k);
  if (!window.CloseWatcher) return;
  try {
    const w = (backs[k] = new CloseWatcher());
    w.onclose = () => {
      delete backs[k];
      f();
    };
  } catch (e) {}
}
function dropBack(k) {
  const w = backs[k];
  if (w) {
    delete backs[k];
    w.onclose = null;
    w.destroy();
  }
}
/* a song is one step into the app: Back, or a swipe, leads to My music and only then out of the app */
const place = (() => {
  let deep = false,
    leaving = false,
    again = false;
  const push = () => {
    try {
      history.pushState({ song: 1 }, '');
    } catch (e) {}
  };
  const back = () => {
    leaving = true;
    try {
      history.back();
    } catch (e) {
      leaving = false;
    }
  };
  addEventListener('popstate', () => {
    if (leaving) {
      leaving = false;
      if (again) push();
      again = false;
      return;
    }
    if (!deep) return;
    const d = [...document.querySelectorAll('dialog[open]')].pop();
    if (d || view === 'check' || view === 'write' || isFull()) {
      push();
      if (d) d.close();
      else if (isFull()) $('fullX').click();
      else show('play');
      return;
    }
    deep = false;
    show('home');
  });
  if (history.state && history.state.song) back();
  return {
    in() {
      if (deep) return;
      deep = true;
      if (leaving) again = true;
      else push();
    },
    out() {
      if (!deep) return;
      deep = false;
      if (again) again = false;
      else back();
    },
  };
})();
/* the screen stays on while the music plays, and while a song is open to be read. Left alone for half an hour, the phone may rest */
let lock = null,
  touched = Date.now();
const openSong = () => view !== 'home' && Date.now() - touched < 1800000;
const awake = on => {
  if (!navigator.wakeLock) return;
  on = on || openSong() || !!PR.F || !!(job && !job.off && job.b.scanned);
  if (on && !lock) {
    lock = navigator.wakeLock.request('screen').catch(() => null);
  } else if (!on && lock) {
    lock.then(l => l && l.release().catch(() => {}));
    lock = null;
  }
};
const awakeNow = () => awake(playing || WAIT.on);
for (const e of ['pointerdown', 'keydown'])
  addEventListener(
    e,
    () => {
      touched = Date.now();
      if (!lock && view !== 'home') awakeNow();
    },
    { passive: true, capture: true },
  );
setInterval(() => lock && awakeNow(), 60000);
/* the phone lets go of the screen when the app is left */
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !lock) return;
  lock = null;
  awakeNow();
});
function show(v) {
  const wrote = view === 'write' && v !== 'write';
  if (v === 'check' || v === 'write') catchBack('check', () => show('play'));
  else dropBack('check');
  if (v !== 'play') endFull();
  if (v === 'home') place.out();
  else place.in();
  if (v !== view && $('toast').dataset.tap && !/new version/.test($('toast').textContent))
    $('toast').hidden = true;
  /* what was said about the song on the screen does not follow to the next screen */
  if (
    view === 'play' &&
    v !== 'play' &&
    Date.now() - ($('toast').dataset.at || 0) > 700 &&
    !$('toast').dataset.tap
  )
    $('toast').hidden = true;
  view = v;
  $('home').hidden = v !== 'home';
  document.body.classList.toggle('home', v === 'home');
  $('play').hidden = v !== 'play';
  $('check').hidden = v !== 'check';
  document.body.classList.toggle('checking', v === 'check');
  $('write').hidden = v !== 'write';
  document.body.classList.toggle('writing', v === 'write');
  if (wrote) closeWrite();
  if (v === 'check') {
    stop();
    sel = null;
    $('ed').hidden = true;
    drawCheck();
  } else if (v === 'home') {
    stop();
    if ($('mixDlg').open) $('mixDlg').close();
    library();
  } else if (v === 'write') {
    if (WAIT.on) stop();
    if ($('mixDlg').open) $('mixDlg').close();
    openWrite();
  } else {
    lay = null;
    paint(true);
  }
  touched = Date.now();
  awakeNow();
}
