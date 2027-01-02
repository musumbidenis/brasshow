/* ---- works without internet, and can live on the home screen (the website only) ---- */
if (
  'serviceWorker' in navigator &&
  !window.claude &&
  /(^|\.)(brasshow|notebook[a-z0-9-]*)\.pages\.dev$|^localhost$/.test(location.hostname)
)
  (async () => {
    try {
      addEventListener('beforeinstallprompt', e => {
        e.preventDefault();
        askInstall = e;
        if (view === 'home') drawCard();
      });
      $('inst2').onclick = async () => {
        if ($('menuDlg').open) $('menuDlg').close();
        if (askInstall) {
          askInstall.prompt();
          await askInstall.userChoice;
          askInstall = null;
        } else toast('Tap the Share button in your browser, then Add to Home Screen.', 9000);
      };
      addEventListener('appinstalled', () => (askInstall = null));
      for (const [r, f] of [
        ['manifest', 'manifest.webmanifest'],
        ['apple-touch-icon', 'icon-apple.png'],
      ]) {
        const l = document.createElement('link');
        l.rel = r;
        l.href = f;
        document.head.append(l);
      }
      const W = navigator.serviceWorker,
        off = $('offT');
      off.textContent = 'Saving the app for use without internet…';
      W.addEventListener('message', e => {
        if (e.data === 'new') {
          /* straight away if nothing has been started, otherwise when the player is ready, and by itself the next time
             My music is open and nobody has touched it for a while */
          if (!touched && free()) return location.reload();
          if (!waiting) toast('A new version is ready.', 3600000, () => location.reload(), 'Use it');
          waiting = true;
        }
        if (e.data === 'ready') off.textContent = 'Ready to use without internet.';
        if (e.data === 'partial')
          off.textContent =
            'Not fully saved for use without internet. Open the app again with a connection to finish.';
      });
      let touched = 0,
        waiting = false;
      const free = () =>
          !playing &&
          !atWork &&
          !PR.F &&
          !PR.hold &&
          !document.querySelector('dialog[open]') &&
          !$('hq').value,
        ask = () =>
          W.ready.then(g => {
            g.update().catch(() => {});
            if (g.active) g.active.postMessage({ page: PAGE });
          });
      for (const t of ['pointerdown', 'keydown', 'wheel', 'touchmove'])
        addEventListener(t, () => (touched = Date.now()), { capture: true, passive: true });
      setInterval(() => {
        if (waiting && view === 'home' && free() && Date.now() - touched > 4000) location.reload();
      }, 1000);
      /* a window that stays open all day also hears of a new version */
      setInterval(ask, 1800000);
      addEventListener('online', ask);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) ask();
      });
      await W.register('sw.js');
      const g = await W.ready;
      ask();
      g.active.postMessage({
        stock: [
          ...Sound.files().map(f => new URL(f, location.href).href),
          ...[PDFJS + 'pdf.min.js', PDFJS + 'pdf.worker.min.js', PDFLIB].map(
            f => new URL(f, location.href).href,
          ),
        ],
      });
    } catch (e) {
      console.error(e);
      $('offT').textContent = '';
    }
  })();
window.BrassApp = {
  photos,
  scanner,
  BK,
  getBook,
  openBook,
  audioPlan,
  audioFile,
  take,
  setCur,
  get rec() {
    return rec;
  },
  get con() {
    return con;
  },
  get tab() {
    return tab;
  },
  makePdf,
  get song() {
    return song;
  },
  get set() {
    return set;
  },
  get tick() {
    return tick;
  },
  refresh,
};
