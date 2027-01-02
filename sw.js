/* Keeps the app on the device so it opens and plays without internet.
   Pages come from the saved copy at once; a newer version is fetched behind it and used next time. */
const CORE = 'bpa-core-1',
  KEEP = 'bpa-keep-2';
const FILES = [
  './',
  'js/look.js',
  'js/start.js',
  'js/store.js',
  'js/score.js',
  'js/play.js',
  'js/check.js',
  'js/files.js',
  'js/scanning.js',
  'js/choir.js',
  'js/band.js',
  'js/print.js',
  'js/audiofile.js',
  'js/booklets.js',
  'js/photos.js',
  'js/problems.js',
  'js/pocket.js',
  'js/wait.js',
  'js/write.js',
  'js/edit.js',
  'js/musicxml.js',
  'compose.js',
  'shorten.js',
  'js/shorter.js',
  'js/home.js',
  'js/offline.js',
  'audio.js',
  'engrave.js',
  'instruments.js',
  'music.js',
  'reader.js',
  'reports.js',
  'scan.js',
  'scan-model.js',
  'symbols.js',
  'lame.min.js',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'icon-mask.png',
  'icon-apple.png',
  'favicon.svg',
  'vendor/fonts/fonts.css',
  'vendor/fonts/inter-latin-wght-normal.woff2',
];
const url = f => new URL(f, self.registration.scope).href,
  isHome = u => u === url('./') || u === url('index.html');
self.addEventListener('install', e =>
  e.waitUntil(
    caches
      .open(CORE)
      .then(c => c.addAll(FILES.map(f => new Request(url(f), { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener('activate', e =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith('bpa-') && k !== CORE && k !== KEEP) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);
/* look for a newer version: take all of it or none of it */
let busy = null;
const update = () =>
  busy ||
  (busy = (async () => {
    const c = await caches.open(CORE);
    const got = await Promise.all(
      FILES.map(async f => {
        const r = await fetch(url(f), { cache: 'no-cache' });
        if (!r.ok) throw 0;
        const old = await c.match(url(f)),
          a = await r.clone().arrayBuffer(),
          b = old && (await old.arrayBuffer());
        const x = new Uint8Array(a),
          y = b && new Uint8Array(b);
        return { f, r, same: !!y && x.length === y.length && x.every((v, i) => v === y[i]) };
      }),
    );
    const n = got.filter(g => !g.same);
    await Promise.all(n.map(g => c.put(url(g.f), g.r)));
    if (n.length) for (const w of await self.clients.matchAll()) w.postMessage('new');
  })()
    .catch(() => {})
    .finally(() => {
      busy = null;
    }));
/* sounds and the PDF tools, a few at a time. The files that read words on scans are kept once they have been used */
async function stock(list, to) {
  const c = await caches.open(KEEP);
  let ok = true;
  const q = list.slice();
  await Promise.all(
    [0, 1, 2].map(async () => {
      while (q.length) {
        const u = q.shift();
        try {
          if (await c.match(u)) continue;
          const r = await fetch(u);
          if (!r.ok) throw 0;
          await c.put(u, r);
        } catch (e) {
          ok = false;
        }
      }
    }),
  );
  if (to) to.postMessage(ok ? 'ready' : 'partial');
}
self.addEventListener('message', e => {
  if (e.data === 'check') e.waitUntil(update());
  /* a page says which version it is. It may have missed the news, or another window may have fetched the new version */
  if (e.data && e.data.page)
    e.waitUntil(
      update().then(async () => {
        const r = await (await caches.open(CORE)).match(url('./')),
          v = r && ((await r.text()).match(/data-v="([^"]+)"/) || [])[1];
        if (v && v !== e.data.page && e.source) e.source.postMessage('new');
      }),
    );
  if (e.data && e.data.stock) e.waitUntil(stock(e.data.stock, e.source));
});
self.addEventListener('fetch', e => {
  const q = e.request,
    u = q.url.split(/[?#]/)[0];
  if (q.method !== 'GET') return;
  if (q.mode === 'navigate' && isHome(u)) {
    e.respondWith(
      caches
        .open(CORE)
        .then(c => c.match(url('./')))
        .then(r => r || fetch(q)),
    );
    e.waitUntil(update());
    return;
  }
  if (FILES.some(f => url(f) === u)) {
    e.respondWith(
      caches
        .open(CORE)
        .then(c => c.match(u))
        .then(r => r || fetch(q)),
    );
    return;
  }
  if (u.startsWith(url('samples/')) || u.startsWith(url('vendor/')))
    e.respondWith(
      caches.open(KEEP).then(async c => {
        const h = await c.match(q.url);
        if (h) return h;
        const r = await fetch(q);
        if (r.ok || r.type === 'opaque') c.put(q.url, r.clone()).catch(() => {});
        return r;
      }),
    );
});
