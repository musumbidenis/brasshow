/* ---- the band ---- */
/* one instrument on a card, drawn: used for the players of a band and for the choice of instrument */
const card = (k, name, on) =>
    `<button data-i="${k}" aria-pressed="${on}"><span class="hn"></span><b>${esc(name)}</b></button>`,
  drawCards = (el, inst) =>
    el.querySelectorAll('[data-i]').forEach(b => Instrument.mount(b.querySelector('.hn'), inst(b.dataset.i)));
function whoPlays() {
  $('whL').innerHTML = rec.tracks.map((t, i) => card(i, trackName(t), i === rec.cur)).join('');
  drawCards($('whL'), i => rec.tracks[i].set.inst);
  $('whoDlg').showModal();
  $('whoDlg').scrollTop = 0;
}
$('whL').onclick = e => {
  const b = e.target.closest('[data-i]');
  if (!b) return;
  $('whoDlg').close();
  setCur(+b.dataset.i);
};
$('whIn').onclick = () => {
  $('whoDlg').close();
  $('instBtn').click();
};
for (const [b, f] of [
  ['checkBtn', () => show('check')],
  ['voicesBtn', () => assign()],
])
  $(b).onclick = () => {
    $('menuDlg').close();
    f();
  };
/* the title and the players' names, as the user wants them everywhere: on screen, in the PDFs and in the file names */
function names(at) {
  stop();
  $('nmTitle').value = rec.tracks[0].song.title || '';
  $('nmL').innerHTML = rec.tracks
    .map(
      (t, i) =>
        `<li><label for="nm${i}">${esc(rec.tracks.length > 1 ? INST[t.set.inst].short : 'Name of the part')}</label><input id="nm${i}" type="text" maxlength="60" autocomplete="off" value="${esc(trackName(t))}"></li>`,
    )
    .join('');
  $('nmDlg').showModal();
  const x = at === undefined ? $('nmTitle') : $('nm' + at);
  x.focus();
  if (at === undefined) x.select();
}
$('nmForm').onsubmit = e => {
  e.preventDefault();
  const tidy = v => v.replace(/\s+/g, ' ').trim();
  /* the example, once renamed, is the player's own piece */ if (rec.id === 'demo') {
    rec.id = 's' + Date.now();
    rec.when = Date.now();
    rec.tracks.forEach(t => delete t.song.demo);
  }
  setTitle(tidy($('nmTitle').value) || 'Untitled');
  rec.tracks.forEach((t, i) => {
    const v = tidy($('nm' + i).value);
    if (v === trackName(t)) return;
    if (v) {
      t.name = v;
      t.own = 1;
    } else {
      delete t.own;
      t.name = t.cast
        ? `${CAST[t.cast][2]} (${rec.voices.find(v => v.id === t.vid).name.toLowerCase()})`
        : (t.song.name || '').replace(/ \(from the full score\)$/, '') || INST[t.set.inst].short;
    }
  });
  $('nmDlg').close();
  refresh(true);
  persist();
};
$('namesBtn').onclick = () => {
  $('menuDlg').close();
  names();
};
$('titleBtn').onclick = () => names();
$('menuBtn').onclick = () => {
  menuFor('song');
};
/* one panel, opened from two places: Practice from the play bar, and the parts of the band from the Band tab */
let panelBy = 'mixBtn';
function openPanel(by) {
  const d = $('mixDlg');
  panelBy = by;
  drawMix();
  if (by === 'partsBtn') partsPane();
  else easy(true);
  panel();
  d.show();
  $(by === 'partsBtn' ? 'mhT' : 'eH').focus({ preventScroll: true });
  catchBack('mix', () => d.close());
  $(by).setAttribute('aria-expanded', true);
}
$('mixBtn').onclick = () => ($('mixDlg').open ? $('mixDlg').close() : openPanel('mixBtn'));
$('partsBtn').onclick = () => openPanel('partsBtn');
$('mixDlg').addEventListener('close', () => {
  for (const b of ['mixBtn', 'partsBtn']) $(b).setAttribute('aria-expanded', false);
  dropBack('mix');
});
$('mixDlg').onkeydown = e => {
  if (e.key === 'Escape') {
    $('mixDlg').close();
    $(panelBy).focus();
  }
};
/* a tap outside only closes the panel; it must not also move the place in the music */
document.addEventListener('pointerdown', e => {
  if (!$('mixDlg').open || e.target.closest('#mixDlg,#bar')) return;
  $('mixDlg').close();
  const eat = x => {
    x.stopPropagation();
    x.preventDefault();
  };
  addEventListener('click', eat, { capture: true, once: true });
  setTimeout(() => removeEventListener('click', eat, true), 600);
});
const ICO = d =>
    `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`,
  DOWN = ICO('M7 10l5 5 5-5');
const SOUNDS = [
  ['', 'Its own sound'],
  ['trumpet', 'Trumpet'],
  ['trombone', 'Trombone'],
  ['fhorn', 'French horn'],
  ['tuba', 'Tuba'],
  ['sax', 'Saxophone'],
  ['clar', 'Clarinet'],
  ['flute', 'Flute'],
  ['piano', 'Piano'],
  ['xylo', 'Xylophone'],
];
let opened = -1;
/* the list is built once, then only its states change, so the finger and the keyboard keep their place */
function drawMix() {
  const one = !band(),
    pick = (t, nm) =>
      `<select data-m="smp" aria-label="Sound of ${nm}">${SOUNDS.map(([k, n]) => `<option value="${k}"${(t.smp || '') === k ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
  $('mixL').classList.toggle('one', one);
  $('mixL').innerHTML = rec.tracks
    .map((t, i) => {
      const nm = esc(trackName(t) || INST[t.set.inst].short),
        pc = INST[t.set.inst].kind === 'perc',
        off = con && t.song.bars.length !== con.N && !V.repeats;
      return (
        `<li data-i="${i}"><span class="hn"></span><button data-m="show">${nm}</button>` +
        (one
          ? pc
            ? ''
            : pick(t, nm)
          : `<input type="range" min="-18" max="8" step="1" value="${t.vol || 0}" aria-label="Volume of ${nm}"><input type="checkbox" data-m="on" aria-label="Play ${nm}"><button class="ix" data-m="more" aria-expanded="${opened === i}" aria-label="More for ${nm}">${DOWN}</button>${off ? `<small class="warn">${t.song.bars.length} bars, the rest have ${con.N}</small>` : ''}${opened === i ? `<div class="xt"><button data-m="only" class="lk">Play only this one</button><label>Name<button data-m="name" class="lk">Edit</button></label>${pc ? '' : `<label>Sound${pick(t, nm)}</label>`}${i === rec.cur ? '' : `<label>Show in the score<input type="checkbox" data-m="hide"${t.hide ? '' : ' checked'}></label>`}</div>` : ''}`) +
        '</li>'
      );
    })
    .join('');
  [...$('mixL').children].forEach((li, i) =>
    Instrument.mount(li.querySelector('.hn'), rec.tracks[i].set.inst),
  );
  syncMix();
}
function syncMix() {
  let n = 0;
  [...$('mixL').children].forEach((li, i) => {
    const t = rec.tracks[i],
      on = picked(t) || !band(),
      q = m => li.querySelector(`[data-m=${m}]`);
    if (on) n++;
    li.className = (i === rec.cur ? 'me' : '') + (on ? '' : ' off');
    if (q('on')) q('on').checked = on;
  });
  const N = rec.tracks.length;
  $('mixN').textContent =
    N < 2
      ? ''
      : n === N
        ? `All ${N} are on`
        : n
          ? `${n} of ${N} are on`
          : 'All are off. Turn on the ones you want.';
  $('mixN').parentNode.hidden = N < 2;
  $('mixAll').hidden = !rec.tracks.some(t => t.vol);
  $('onOff').hidden = N < 2;
  fillNear();
  fills();
}
const fills = () =>
  document
    .querySelectorAll('#mixDlg input[type=range]')
    .forEach(x => x.style.setProperty('--p', ((x.value - x.min) / (x.max - x.min)) * 100 + '%'));
/* the Practice sheet opens on the few things players change every day; the tabs hold the rest */
function easy(on, tabTo) {
  const d = $('mixDlg');
  d.classList.toggle('plain', on);
  $('easy').hidden = !on;
  d.querySelector('.mh').hidden = on;
  /* the parts of a band have their own place, on the Band tab */
  $('mhT').hidden = true;
  $('mixTabs').hidden = $('mixBack').hidden = false;
  $('mt0').hidden = band();
  if (on) for (const k of [0, 1, 2]) $('mp' + k).hidden = true;
  else {
    mixTab(tabTo);
    $('mt' + ['mix', 'prac', 'look'].indexOf(tabTo)).focus({ preventScroll: true });
  }
}
function partsPane() {
  const d = $('mixDlg');
  d.classList.remove('plain');
  $('easy').hidden = true;
  d.querySelector('.mh').hidden = $('mhT').hidden = false;
  $('mixTabs').hidden = $('mixBack').hidden = true;
  mixTab('mix');
}
$('toMore').onclick = () => easy(false, 'prac');
$('mixBack').onclick = () => {
  easy(true);
  panel();
  $('toMore').focus();
};
let mtab = 'mix';
const mixTab = k => {
  mtab = k;
  ['mix', 'prac', 'look'].forEach((q, i) => {
    $('mp' + i).hidden = q !== k;
    $('mt' + i).setAttribute('aria-selected', q === k);
    $('mt' + i).tabIndex = q === k ? 0 : -1;
  });
};
$('mixTabs').onclick = e => {
  const b = e.target.closest('[data-tab]');
  if (b) mixTab(b.dataset.tab);
};
$('mixTabs').onkeydown = e => {
  const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!d) return;
  const T = band() ? ['prac', 'look'] : ['mix', 'prac', 'look'],
    k = T[(T.indexOf(mtab) + d + T.length) % T.length];
  mixTab(k);
  $('mt' + ['mix', 'prac', 'look'].indexOf(k)).focus();
};
$('mixX').onclick = $('easyX').onclick = () => {
  $('mixDlg').close();
  $(panelBy).focus();
};
$('mixAll').onclick = () => {
  rec.tracks.forEach(t => (t.vol = 0));
  $('mixL')
    .querySelectorAll('input[type=range]')
    .forEach(x => (x.value = 0));
  mixed();
};
const turnOn = f => {
  rec.tracks.forEach((t, i) => (t.mute = !f(i)));
  mixed();
  if (tab !== 'my') redraw();
};
$('allOn').onclick = () => turnOn(() => true);
$('allOff').onclick = () => turnOn(() => false);
const redraw = () => {
    lay = flay = null;
    setMode();
    drawTiles();
    paint(true);
  },
  mixed = () => {
    mix();
    syncMix();
    persist();
  },
  rowOf = e => rec.tracks[+e.target.closest('[data-i]').dataset.i];
$('mixL').onclick = e => {
  const b = e.target.closest('button[data-m]');
  if (!b) return;
  const t = rowOf(e),
    i = rec.tracks.indexOf(t),
    m = b.dataset.m;
  /* the name is an easy place to tap: it turns the part on or off, like the switch */
  if (m === 'show') return band() ? turnOn(k => (k === i ? !picked(t) : picked(rec.tracks[k]))) : undefined;
  if (m === 'only') return turnOn(k => k === i);
  if (m === 'name') {
    $('mixDlg').close();
    names(i);
    return;
  }
  if (m === 'more') {
    opened = opened === i ? -1 : i;
    drawMix();
    $('mixL').children[i].querySelector('[data-m=more]').focus({ preventScroll: true });
    if (opened === i) $('mixL').children[i].scrollIntoView({ block: 'nearest' });
    return;
  }
};
$('mixL').oninput = e => {
  if (e.target.type !== 'range') return;
  rowOf(e).vol = +e.target.value;
  mix();
  syncMix();
  persist();
};
$('mixL').onchange = e => {
  const m = e.target.dataset.m,
    t = m && rowOf(e);
  if (m === 'on') turnOn(k => (k === rec.tracks.indexOf(t) ? e.target.checked : picked(rec.tracks[k])));
  if (m === 'smp') {
    t.smp = e.target.value;
    if (t.smp) Sound.load(t.smp);
    persist();
  }
  if (m === 'hide') {
    t.hide = !e.target.checked;
    persist();
    if (tab !== 'my') redraw();
  }
};
/* the rest of the panel: every control carries the name of the option it sets */
const keyName = () => {
  const t = rec.tracks.find(t => INST[t.set.inst].kind !== 'perc');
  if (!t) return '';
  const v = Music.view(t.song, Object.assign({}, t.set, { conc: 1 })),
    b = v.bars.find(b => b.notes.some(n => !n.r)) || v.bars[0];
  return Music.KEYNAME(b.key);
};
function panel() {
  document.querySelectorAll('#mixDlg [data-o]').forEach(x => {
    const k = x.dataset.o,
      v = V[k];
    if (x.type === 'checkbox') x.checked = !!v;
    else if (x.type === 'radio') x.checked = x.value === v;
    else x.value = v;
  });
  const k = rec.ks || 0;
  $('oKey').textContent = keyName();
  $('oKs').textContent = k ? `${steps(k)} ${k > 0 ? 'higher' : 'lower'} than written` : 'As written';
  $('ksDn').disabled = k <= -12;
  $('ksUp').disabled = k >= 12;
  $('metE').checked = metro;
  $('cntE').checked = V.count !== 'off';
  $('waitE').checked = !!WAIT.want;
  $('cbRow').hidden = V.count === 'off';
  fills();
  $('oZoom').textContent = V.zoom + '%';
  $('szDn').disabled = V.zoom <= 60;
  $('szUp').disabled = V.zoom >= 180;
  $('trGo').textContent = TR.on ? 'Stop training' : 'Start training';
  $('trWhat').textContent = TR.on
    ? `Now at ${set.pct}%.`
    : loop.on
      ? `Repeats bars ${loop.a + 1} to ${loop.b + 1}.`
      : 'Repeats the whole piece. Turn on the loop first to train a few bars.';
}
const sounds = () =>
  Sound.options({
    master: (V.mas / 100) ** 1.7,
    click: (V.mvol / 100) ** 1.7,
    delay: null,
  });
sounds();
function option(e) {
  const x = e.target.closest('[data-o]');
  if (!x) return;
  const k = x.dataset.o,
    v = x.type === 'checkbox' ? (x.checked ? 1 : 0) : x.type === 'range' || x.dataset.n ? +x.value : x.value;
  if (x.type === 'radio' && !x.checked) return;
  if (V[k] === v) return;
  V[k] = v;
  mem.set('view', JSON.stringify(V));
  if (/^(mas|mvol)$/.test(k)) sounds();
  else if (k === 'conc') rekey(rec.ks || 0);
  else if (k === 'repeats') {
    stop();
    loop.on = false;
    loop.a = 0;
    tick = 0;
    $('loop').setAttribute('aria-pressed', false);
    $('loopRow').hidden = true;
    refresh(true);
    loop.b = Math.min(3, clockBars().length - 1);
    $('loopB').value = loop.b;
  } else if (!/^(beat|count|cbars|follow)$/.test(k)) redraw();
  panel();
}
$('mixDlg').addEventListener('input', e => {
  if (e.target.type === 'range') option(e);
});
$('mixDlg').addEventListener('change', option);
for (const [id, d] of [
  ['ksDn', -1],
  ['ksUp', 1],
])
  $(id).onclick = () => {
    rekey((rec.ks || 0) + d);
    panel();
  };
$('metE').onchange = () => (metro = $('metE').checked);
$('cntE').onchange = () => {
  V.count = $('cntE').checked ? 'start' : 'off';
  keepV();
  panel();
};
$('waitE').onchange = () => {
  stop();
  WAIT.want = $('waitE').checked;
  if (WAIT.want) {
    $('mixDlg').close();
    toast('Press Play, then play the first note. The music waits until it hears it.', 6000);
  }
  icon();
};
for (const [id, d] of [
  ['szDn', -10],
  ['szUp', 10],
])
  $(id).onclick = () => {
    V.zoom = Math.max(60, Math.min(180, Math.round((V.zoom + d) / 10) * 10));
    keepV();
    redraw();
    panel();
  };
$('trGo').onclick = () => {
  if (TR.on) {
    TR.on = false;
    stop();
    tempoText();
    panel();
    return;
  }
  stop();
  Object.assign(TR, {
    on: true,
    n: 0,
    from: +$('trA').value,
    to: +$('trB').value,
    by: +$('trS').value,
    reps: +$('trN').value,
    count: $('trC').checked,
  });
  set.pct = TR.from;
  tick = range()[0];
  tempoText();
  $('mixDlg').close();
  start();
};
$('trA').innerHTML = $('trB').innerHTML = Array.from(
  { length: 25 },
  (_, i) => `<option value="${30 + i * 5}">${30 + i * 5}%</option>`,
).join('');
$('trA').value = 60;
$('trB').value = 100;
$('big').hidden = !document.fullscreenEnabled;
$('big').onclick = () => {
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen().catch(() => toast('Full screen is not available here.'));
  $('mixDlg').close();
};
document.addEventListener('fullscreenchange', () => {
  $('big').textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen';
});

/* ---- setup ---- */
$('inst').innerHTML = [
  ['Brass', 'trumpet soprano horn fhorn valve trombone euph ebass tuba'],
  ['Woodwind', 'piccolo flute clar eclar bclar ssax asax tsax bsax'],
  ['Percussion', 'kit snare bassdrum cymbals timpani mallets'],
  ['Anything else', 'other'],
]
  .map(
    ([g, l]) =>
      `<optgroup label="${g}">${l
        .split(' ')
        .map(k => `<option value="${k}">${INST[k].name}</option>`)
        .join('')}</optgroup>`,
  )
  .join('');
$('src').innerHTML =
  '<option value="auto">Automatic</option>' +
  Object.entries(INST)
    .filter(([k, v]) => k !== 'trombone' && /valve|keys/.test(v.kind))
    .map(([k, v]) => `<option value="${k}">Treble clef for ${v.short}</option>`)
    .join('') +
  '<option value="concert">Concert pitch (sounds as printed)</option>';
$('bpm').innerHTML = Array.from({ length: 45 }, (_, i) => 40 + i * 4)
  .map(v => `<option>${v}</option>`)
  .join('');
function fillSetup() {
  const I = INST[set.inst];
  $('inst').value = set.inst;
  $('src').value = set.src || 'auto';
  const G = song.bars.some(b => b.clef === 'G');
  $('srcRow').hidden = !G || I.kind === 'perc';
  $('oct').closest('.row').hidden = I.kind === 'perc';
  const k = song.concert ? 'concert' : song.src || set.inst;
  $('srcNote').textContent =
    (set.src || 'auto') !== 'auto'
      ? ''
      : typeof song.srcTr === 'number'
        ? 'Taken from the file.'
        : k === 'concert'
          ? 'Taken as concert pitch.'
          : 'Taken as a part for ' + INST[k].short + '.';
  $('readRow').hidden = !!I.home || !/valve|slide/.test(I.kind);
  $('read').value = I.home ? 'auto' : set.read || 'auto';
  $('chart').textContent = !/valve|slide/.test(I.kind)
    ? Music.describe(song, set) + '.'
    : I.kind === 'slide'
      ? 'B♭ 1, F 1, C 6 or 3, D 4 or 1, E♭ 3, G 4, A 2: the standard positions.'
      : Music.describe(song, set) +
        (/Treble/.test(Music.describe(song, set))
          ? ', D 1-3, E 1-2, G open, A 1-2, B 2.'
          : I.base % 12 === 3
            ? ', F 1, G open, A 2, C 1-2.'
            : ', C 1-3, D 1-2, E♭ 1, G 1-2, A 2.');
  $('oct').value = set.oct;
  $('octNote').textContent =
    set.oct === 'auto'
      ? song.oct
        ? `Now sounding ${['', 'one octave', 'two octaves', 'three octaves'][Math.abs(song.oct)]} ${song.oct > 0 ? 'above' : 'below'} the written notes, to fit the instrument.`
        : 'Now sounding where written.'
      : '';
  if (![...$('bpm').options].some(o => +o.value === base())) $('bpm').add(new Option(base(), base()), 0);
  $('bpm').value = base();
  $('follow').checked = !set.plain;
  $('voice').value = tr().voice || 'hi';
  $('voiceRow').hidden = !onPaper(file()) || !!tr().vid;
  $('partRow').hidden = !band();
  if (band())
    $('part').innerHTML = rec.tracks
      .map((t, i) => `<option value="${i}">${esc(trackName(t))}</option>`)
      .join('');
  $('part').value = rec.cur;
}
$('setupBtn').onclick = () => {
  $('menuDlg').close();
  stop();
  fillSetup();
  $('setupDlg').showModal();
};
const chg = f => () => {
  f();
  refresh(true);
  fillSetup();
  persist();
};
$('inst').onchange = chg(() => {
  set.inst = $('inst').value;
  keepInst();
  if (/valve|trombone/.test(set.inst)) mem.set('tbn', set.inst);
});
$('src').onchange = chg(() => {
  set.src = $('src').value;
});
$('read').onchange = chg(() => {
  set.read = $('read').value;
});
$('oct').onchange = chg(() => {
  const v = $('oct').value;
  set.oct = v === 'auto' ? v : +v;
});
$('bpm').onchange = chg(() => {
  rec.tracks.forEach(t => (t.song.tempo = +$('bpm').value));
});
$('follow').onchange = chg(() => {
  set.plain = $('follow').checked ? 0 : 1;
});
$('part').onchange = () => {
  setCur(+$('part').value);
  fillSetup();
};
$('voice').onchange = async () => {
  const v = $('voice').value,
    t = tr();
  toast('Reading that part…', 60000);
  try {
    const s = await readPdf(file(), { part: song.part, voice: v, range: file().range });
    s.title = song.title;
    s.concert = song.concert;
    if (!s.tempo) s.tempo = song.tempo;
    t.voice = v;
    t.song = s;
    $('toast').hidden = true;
    $('setupDlg').close();
    groups0 = null;
    use(rec, 'check');
  } catch (e) {
    console.error(e);
    toast('That part could not be read. Check your connection and try again.');
  }
};
document.querySelectorAll('[data-close]').forEach(b => (b.onclick = () => b.closest('dialog').close()));
