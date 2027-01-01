/* ---- the piece as MusicXML, for MuseScore and other notation programs ---- */
function toXml(r) {
  const X = esc,
    T = { 1: 'whole', 2: 'half', 4: 'quarter', 8: 'eighth', 16: '16th', 32: '32nd', 64: '64th' },
    ACC = { '-2': 'flat-flat', '-1': 'flat', 0: 'natural', 1: 'sharp', 2: 'double-sharp' },
    DIV = 48,
    dur = t => Math.round((t * DIV) / 24);
  const parts = r.tracks.map((t, k) => {
    const I = INST[t.set.inst],
      perc = I.kind === 'perc',
      st = Object.assign({}, t.set, { conc: 0, ks: r.ks || 0 });
    Music.finger(t.song, st);
    const v = Music.view(t.song, st),
      name = trackName(t) || I.short;
    let out = '',
      slur = 0,
      lastClef = '';
    v.bars.forEach((b, i) => {
      const p = v.bars[i - 1],
        sum = Music.barSum(b),
        clef = perc ? 'P' : b.clef,
        word = (w, a = '') =>
          `<direction placement="above"><direction-type><words>${w}</words></direction-type>${a ? `<sound ${a}/>` : ''}</direction>`;
      let a = '';
      if (!p) a += `<divisions>${DIV}</divisions>`;
      if (!p || p.key !== b.key) a += `<key><fifths>${perc ? 0 : b.key}</fifths></key>`;
      if (!p || p.time.join() !== b.time.join())
        a += `<time><beats>${b.time[0]}</beats><beat-type>${b.time[1]}</beat-type></time>`;
      if (clef !== lastClef) {
        a += {
          P: '<clef><sign>percussion</sign></clef>',
          G: '<clef><sign>G</sign><line>2</line></clef>',
          F: '<clef><sign>F</sign><line>4</line></clef>',
          C3: '<clef><sign>C</sign><line>3</line></clef>',
          C4: '<clef><sign>C</sign><line>4</line></clef>',
        }[clef];
        const tr = clef === 'G' ? I.tc : 0;
        if (!perc && (tr || lastClef)) {
          const oct = Math.trunc(tr / 12),
            c = tr - oct * 12,
            dia = Math.sign(c) * [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6][Math.abs(c)];
          a += `<transpose><diatonic>${dia}</diatonic><chromatic>${c}</chromatic>${oct ? `<octave-change>${oct}</octave-change>` : ''}</transpose>`;
        }
        lastClef = clef;
      }
      out += `<measure number="${i + 1}"${!i && sum < Music.barLen(b) - 0.01 ? ' implicit="yes"' : ''}>`;
      if (b.rs || b.volta)
        out += `<barline location="left">${b.rs ? '<bar-style>heavy-light</bar-style>' : ''}${b.volta && !(p && p.volta === b.volta) ? `<ending number="${Music.passes(b).join(',')}" type="start"/>` : ''}${b.rs ? '<repeat direction="forward"/>' : ''}</barline>`;
      if (a) out += `<attributes>${a}</attributes>`;
      if (!i && t.song.tempo)
        out += `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${t.song.tempo}</per-minute></metronome></direction-type><sound tempo="${t.song.tempo}"/></direction>`;
      if (b.segno)
        out +=
          '<direction placement="above"><direction-type><segno/></direction-type><sound segno="segno"/></direction>';
      if (b.coda)
        out +=
          '<direction placement="above"><direction-type><coda/></direction-type><sound coda="coda"/></direction>';
      let at = 0;
      const S = Compose.startsOf(b);
      b.notes.forEach((n, j) => {
        if (n.dyn)
          out += `<direction placement="below"><direction-type><dynamics><${n.dyn}/></dynamics></direction-type></direction>`;
        if (n.hp)
          out += `<direction placement="below"><direction-type><wedge type="${n.hp === '<' ? 'crescendo' : 'diminuendo'}"/></direction-type></direction>`;
        if (typeof n.tmp === 'number')
          out += `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${n.tmp}</per-minute></metronome></direction-type><sound tempo="${n.tmp}"/></direction>`;
        else if (n.tmp) out += word({ rit: 'rit.', accel: 'accel.', atempo: 'a tempo' }[n.tmp] || X(n.tmp));
        const d = Music.noteLen(b, n),
          a0 = dur(at);
        at += d;
        const D = dur(at) - a0,
          prev = b.notes[j - 1] || (v.bars[i - 1] && v.bars[i - 1].notes[v.bars[i - 1].notes.length - 1]);
        const cue = (n.gr || [])
          .map(
            q =>
              `<note><grace slash="yes"/><pitch><step>${q.s}</step>${Music.keyAlt(b.key)[q.s] ? `<alter>${Music.keyAlt(b.key)[q.s]}</alter>` : ''}<octave>${q.o}</octave></pitch><voice>1</voice><type>eighth</type></note>`,
          )
          .join('');
        out += cue;
        const kind =
            n.full || n.mr
              ? ''
              : `<type>${T[n.b]}</type>${'<dot/>'.repeat(n.dots || 0)}${!perc && !n.r && n.acc !== undefined ? `<accidental>${ACC[n.acc]}</accidental>` : ''}`,
          mod = n.t
            ? `<time-modification><actual-notes>${n.t === 1 ? 3 : n.t[0]}</actual-notes><normal-notes>${n.t === 1 ? 2 : n.t[1]}</normal-notes></time-modification>`
            : '';
        let no = '';
        if (!n.r) {
          const held = !perc && n.held && prev && prev.tie;
          if (held) no += '<tied type="stop"/>';
          if (n.tie && !perc) no += '<tied type="start"/>';
          for (let q = 0; q < +(n.se || 0) && slur > 0; q++) no += `<slur type="stop" number="${slur--}"/>`;
          for (let q = 0; q < +(n.ss || 0) && slur < 6; q++) no += `<slur type="start" number="${++slur}"/>`;
          if (n.t === 1) {
            const first = !Compose.odd(S[j]) || !(b.notes[j - 1] && b.notes[j - 1].t),
              end = !Compose.odd(S[j] + d);
            if (first && !end) no += '<tuplet type="start"/>';
            if (end && !first) no += '<tuplet type="stop"/>';
          }
          const ar = {
            stac: '<staccato/>',
            acc: '<accent/>',
            ten: '<tenuto/>',
            marc: '<strong-accent type="up"/>',
            port: '<detached-legato/>',
          }[n.art];
          if (n.trill || n.trem)
            no += `<ornaments>${n.trill ? '<trill-mark/>' : ''}${n.trem ? `<tremolo type="single">${n.trem}</tremolo>` : ''}</ornaments>`;
          if (ar || n.breath)
            no += `<articulations>${ar || ''}${n.breath ? '<breath-mark/>' : ''}</articulations>`;
          if (n.ferm) no += '<fermata type="upright"/>';
          const ties = (held ? '<tie type="stop"/>' : '') + (n.tie && !perc ? '<tie type="start"/>' : '');
          const heads = perc ? n.h : [0];
          heads.forEach((h, q) => {
            const e = perc && { d: h[0] + 30 };
            out +=
              `<note>${q ? '<chord/>' : ''}` +
              (perc
                ? `<unpitched><display-step>${Music.LET[e.d % 7]}</display-step><display-octave>${Math.floor(e.d / 7)}</display-octave></unpitched>`
                : `<pitch><step>${n.s}</step>${n.a ? `<alter>${n.a}</alter>` : ''}<octave>${n.o}</octave></pitch>`) +
              `<duration>${D}</duration>${ties}<voice>1</voice>${kind}${mod}${perc && h[1] ? '<notehead>x</notehead>' : ''}${no && !q ? `<notations>${no}</notations>` : ''}</note>`;
          });
        } else
          out += `<note><rest${n.full ? ' measure="yes"' : ''}/><duration>${D}</duration><voice>1</voice>${kind}${mod}${n.ferm ? '<notations><fermata type="upright"/></notations>' : ''}</note>`;
        if (n.hpe)
          out +=
            '<direction placement="below"><direction-type><wedge type="stop"/></direction-type></direction>';
      });
      if (b.tocoda) out += word('To Coda', 'tocoda="coda"');
      if (b.fine) out += word('Fine', 'fine="yes"');
      if (b.jump)
        out += word(
          { DC: 'D.C.', DS: 'D.S.' }[b.jump] + (b.al ? ` al ${b.al === 'fine' ? 'Fine' : 'Coda'}` : ''),
          b.jump === 'DC' ? 'dacapo="yes"' : 'dalsegno="segno"',
        );
      const nx = v.bars[i + 1],
        endV = b.volta && !(nx && nx.volta === b.volta);
      if (b.re || endV || !nx)
        out += `<barline location="right">${b.re || !nx ? '<bar-style>light-heavy</bar-style>' : ''}${endV ? `<ending number="${Music.passes(b).join(',')}" type="${b.re || !nx ? 'stop' : 'discontinue'}"/>` : ''}${b.re ? '<repeat direction="backward"/>' : ''}</barline>`;
      out += '</measure>';
    });
    Music.finger(t.song, t.set);
    return { id: 'P' + (k + 1), name, out };
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0"><work><work-title>${X(r.tracks[0].song.title || 'Untitled')}</work-title></work><identification><encoding><software>NoteBook</software></encoding></identification><part-list>${parts
    .map(p => `<score-part id="${p.id}"><part-name>${X(p.name)}</part-name></score-part>`)
    .join('')}</part-list>${parts.map(p => `<part id="${p.id}">${p.out}</part>`).join('')}</score-partwise>`;
}
$('xmlBtn').onclick = async () => {
  try {
    await deliver(
      new Blob([toXml(rec)], { type: 'application/vnd.recordare.musicxml+xml' }),
      plain(rec.title || rec.tracks[0].song.title) + '.musicxml',
    );
    $('menuDlg').close();
  } catch (e) {
    console.error(e);
    if (!/declin|cancel|denied/i.test(e.code + e.message)) toast('The file could not be made.');
  }
};
