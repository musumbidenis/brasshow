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
          /* straight away if nothing has been started, otherwise when the player is ready */ if (
            !touched &&
            !playing &&
            !document.querySelector('dialog[open]')
          )
            location.reload();
          else toast('A new version is ready. Tap here to use it.', 3600000, () => location.reload());
        }
        if (e.data === 'ready') off.textContent = 'Ready to use without internet.';
        if (e.data === 'partial')
          off.textContent =
            'Not fully saved for use without internet. Open the app again with a connection to finish.';
      });
      let touched = false;
      addEventListener('pointerdown', () => (touched = true), { once: true, capture: true });
      addEventListener('keydown', () => (touched = true), { once: true, capture: true });
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden)
          W.ready.then(g => {
            g.update().catch(() => {});
            if (g.active) g.active.postMessage('check');
          });
      });
      await W.register('sw.js');
      const g = await W.ready;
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
