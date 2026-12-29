/* ---- Wait for me (on trial): the microphone listens, and the music moves on only when the right note is pitchOf ---- */
/* How high is this sound? The YIN method: find the shortest time after which the wave repeats itself.
   Returns the note as a number (69 = A at 440), or 0 for silence and noise. */
function pitchOf(buf, rate) {
  const n = buf.length >> 1;
  let e = 0;
  for (let i = 0; i < buf.length; i++) e += buf[i] * buf[i];
  if (Math.sqrt(e / buf.length) < 0.008) return 0;
  const lo = Math.floor(rate / 1500),
    hi = Math.min(n - 1, Math.ceil(rate / 36)),
    d = new Float32Array(hi + 2);
  let run = 0,
    at = 0;
  for (let t = 1; t <= hi; t++) {
    let s = 0;
    for (let i = 0; i < n; i++) {
      const x = buf[i] - buf[i + t];
      s += x * x;
    }
    run += s;
    d[t] = run ? (s * t) / run : 1;
    if (t > lo + 1 && d[t - 1] < 0.13 && d[t - 1] <= d[t]) {
      at = t - 1;
      break;
    }
  }
  if (!at) return 0;
  const a = d[at - 1],
    b = d[at],
    c = d[at + 1],
    q = a + c - 2 * b,
    T = at + (q ? (a - c) / (2 * q) : 0);
  return 69 + 12 * Math.log2(rate / T / 440);
}
const WAIT = { on: false, want: false, gap: true, good: 0 };
/* the sounding note asked for at this place, or none for a rest or a held note */
const asked = e => (e.cont || e.n.r || e.m === undefined ? null : e.m);
async function listen() {
  stop();
  if (INST[set.inst].kind === 'perc')
    return toast('This works for instruments that play notes, not for drums.');
  let s;
  try {
    s = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch (e) {
    WAIT.want = false;
    icon();
    return toast(
      'The microphone is not available. Allow it for this page in your browser, then try again.',
      7000,
    );
  }
  const C = new (window.AudioContext || window.webkitAudioContext)(),
    A = C.createAnalyser();
  A.fftSize = 4096;
  C.createMediaStreamSource(s).connect(A);
  C.resume().catch(() => {});
  Object.assign(WAIT, { on: true, s, C, A, buf: new Float32Array(4096), gap: true, good: 0, t: 0, last: 0 });
  icon();
  toast('Listening. Play the marked note.', 2500);
  toWait(true);
  WAIT.tm = setInterval(hearing, 45);
}
function listenEnd() {
  if (!WAIT.on) return;
  WAIT.on = false;
  clearInterval(WAIT.tm);
  WAIT.s.getTracks().forEach(t => t.stop());
  WAIT.C.close().catch(() => {});
  icon();
}
/* go to the next note that has to be played, over rests and held notes */
function toWait(here) {
  const E = TL.ev;
  let i = E.findIndex(e => (here ? e.t + e.d > tick + 0.01 : e.t > tick + 0.01));
  while (i >= 0 && i < E.length && asked(E[i]) === null) i++;
  if (i < 0 || i >= E.length) {
    listenEnd();
    tick = 0;
    paint(true);
    return toast('Well done. That was the whole song.', 5000);
  }
  if (loop.on) {
    const c = clockBars(),
      a = c[loop.a],
      b = c[loop.b];
    if (a && b && E[i].t >= b.t + b.L - 0.01) {
      tick = a.t;
      paint(true);
      return toWait(true);
    }
  }
  tick = E[i].t;
  WAIT.need = asked(E[i]);
  WAIT.good = 0;
  paint(true);
}
function hearing() {
  if (!WAIT.on) return;
  WAIT.A.getFloatTimeDomainData(WAIT.buf);
  const now = WAIT.C.currentTime,
    rate = WAIT.C.sampleRate,
    m = pitchOf(WAIT.buf, rate);
  /* the same note twice: the sound must dip in between, as it does when a note is tongued again */
  const E = [];
  for (let k = 0; k + 1024 <= WAIT.buf.length; k += 256) {
    let e = 0;
    for (let i = k; i < k + 1024; i += 2) e += WAIT.buf[i] * WAIT.buf[i];
    E.push(Math.sqrt(e / 512));
  }
  for (let k = 1; k + 1 < E.length; k++)
    if (
      E[k] < 0.62 * Math.max(...E.slice(0, k)) &&
      E[k] < 0.62 * Math.max(...E.slice(k + 1)) &&
      now - (WAIT.buf.length - k * 256 - 512) / rate > WAIT.t
    )
      WAIT.gap = true;
  if (!m || Math.abs(m - WAIT.last) > 0.7) WAIT.gap = true;
  if (!m) return void (WAIT.good = 0);
  /* any octave will do: small loudspeakers and low instruments often fool the ear by one */
  const off = ((((m - WAIT.need) % 12) + 18) % 12) - 6;
  if (Math.abs(off) < 0.6 && WAIT.gap) {
    if (++WAIT.good >= 3) {
      WAIT.gap = false;
      WAIT.last = m;
      WAIT.t = now;
      toWait(false);
    }
  } else WAIT.good = 0;
}
