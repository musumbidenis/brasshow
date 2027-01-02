/* Problem reports: what the reader got wrong, and what the player changed it to. They stay on this device until the
   player sends them. */
const Reports = (() => {
  'use strict';
  const APP = '2027-01-02u',
    KEEP = 250,
    ROOM = 12e6,
    KIND = {
      said: 'Reported by you',
      fix: 'Note corrected',
      bars: 'Bars that do not add up',
      open: 'File not opened',
      symbol: 'Sign not recognised',
      song: 'Song in a booklet',
      error: 'App error',
    };
  const DB = {
    open() {
      return (
        this.p ||
        (this.p = new Promise(y => {
          try {
            const r = indexedDB.open('brass-reports', 1);
            r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id' });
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
          const r = f(d.transaction('items', m).objectStore('items'));
          r.onsuccess = () => y(r.result);
          r.onerror = () => y(null);
        } catch (e) {
          y(null);
        }
      });
    },
  };
  const all = async () => ((await DB.run('readonly', s => s.getAll())) || []).sort((a, b) => b.when - a.when),
    del = id => DB.run('readwrite', s => s.delete(id)),
    put = o => DB.run('readwrite', s => s.put(o)),
    clear = () => DB.run('readwrite', s => s.clear());
  /* the kind of phone and browser, in general words */
  const device = (() => {
    const u = navigator.userAgent,
      os = /Android/.test(u)
        ? 'Android'
        : /iPhone|iPad|iPod/.test(u)
          ? 'iPhone or iPad'
          : /Windows/.test(u)
            ? 'Windows'
            : /Mac/.test(u)
              ? 'Mac'
              : /Linux/.test(u)
                ? 'Linux'
                : 'Other',
      b = /Edg\//.test(u)
        ? 'Edge'
        : /SamsungBrowser/.test(u)
          ? 'Samsung'
          : /OPR\//.test(u)
            ? 'Opera'
            : /Firefox|FxiOS/.test(u)
              ? 'Firefox'
              : /Chrome|CriOS/.test(u)
                ? 'Chrome'
                : /Safari/.test(u)
                  ? 'Safari'
                  : 'Other',
      v = (u.match(/(?:Chrome|CriOS|Firefox|FxiOS|Version)\/(\d+)/) || [])[1] || '';
    return `${os}, ${b} ${v}`.trim();
  })();
  const size = o =>
      (o.pics || []).reduce((a, p) => a + p.byteLength, 600) + JSON.stringify(o.detail || {}).length,
    newId = () => {
      const r = new Uint8Array(12);
      crypto.getRandomValues(r);
      return 'r-' + [...r].map(v => v.toString(16).padStart(2, '0')).join('');
    };
  let line = Promise.resolve(),
    told = () => {};
  /* the same fault seen again only adds to the count */
  /* `pics` is a function that makes the pictures, so that a report is still kept if a picture fails */
  const add = (o, pics) =>
    (line = line
      .then(async () => {
        if (pics)
          try {
            const P = (
              (await Promise.race([pics(), new Promise(y => setTimeout(y, 15000, []))])) || []
            ).filter(q => q && q[1]);
            let left = 1050000;
            o.pics = [];
            o.labels = [];
            for (const [t, b] of P)
              if (b.byteLength < left) {
                left -= b.byteLength;
                o.pics.push(b);
                o.labels.push(t);
              }
          } catch (e) {
            console.warn(e);
          }
        const L = await all(),
          old = o.ref && L.find(q => q.ref === o.ref);
        const it = Object.assign({ id: old ? old.id : newId(), n: 1, app: APP, device }, o, {
          when: Date.now(),
          sent: 0,
        });
        if (old) it.n = o.kind === 'error' || o.kind === 'open' ? old.n + 1 : 1;
        await put(it);
        let room = size(it),
          n = 1;
        for (const q of L) {
          if (q.id === it.id) continue;
          n++;
          room += size(q);
          if (n > KEEP || room > ROOM) await del(q.id);
        }
        told();
        return it;
      })
      .catch(() => {}));
  /* older versions kept a fault again each time it was seen with another number. Put those together, so that one fault is sent once */
  const faultRef = (m, at) => 'error/' + m.replace(/-?\d+(\.\d+)?/g, '#') + at;
  line = line
    .then(async () => {
      const M = new Map();
      for (const q of await all()) {
        if (q.kind !== 'error' || q.sent || !q.detail) continue;
        const k = faultRef(String(q.detail.message || ''), (q.detail.at || [])[1]),
          o = M.get(k);
        if (!o) {
          M.set(k, q);
          if (q.ref !== k) await put(Object.assign(q, { ref: k }));
          continue;
        }
        o.n += q.n || 1;
        await put(o);
        await del(q.id);
      }
      if (M.size) told();
    })
    .catch(() => {});
  const drop = ref =>
    (line = line
      .then(async () => {
        for (const q of await all()) if (q.ref === ref) await del(q.id);
        told();
      })
      .catch(() => {}));
  const b64 = b => {
    b = new Uint8Array(b);
    let s = '';
    for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
    return btoa(s);
  };
  const packed = o => {
    const q = {
      id: o.id,
      when: o.when,
      kind: o.kind,
      sig: o.sig,
      title: o.title || '',
      n: o.n,
      app: o.app,
      device: o.device,
      detail: o.detail || {},
      pics: (o.pics || []).map(b64),
      labels: o.labels || [],
    };
    if (o.bar) q.bar = o.bar;
    return q;
  };
  async function send(L, step = () => {}) {
    let ok = 0;
    for (const o of L) {
      let r;
      try {
        r = await fetch('/api/report', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(packed(o)),
        });
      } catch (e) {
        return { ok, why: 'There is no connection right now. The reports are still saved here.' };
      }
      if (r.status === 429) {
        const slow = await r.json().then(
          q => q.error === 'slow',
          () => false,
        );
        return {
          ok,
          why: slow
            ? 'That is enough for now. Send the rest in an hour.'
            : 'The mailbox is full today. Try again tomorrow.',
        };
      }
      if (r.ok || r.status === 413 || r.status === 400) {
        await put(Object.assign(o, { sent: r.ok ? Date.now() : -1 }));
        if (r.ok) ok++;
      } else return { ok, why: 'The reports could not be sent now. They are still saved here.' };
      step(ok);
    }
    told();
    return { ok };
  }
  const file = L =>
    new Blob([JSON.stringify({ what: 'NoteBook problem reports', v: 1, reports: L.map(packed) }, null, 1)], {
      type: 'application/json',
    });
  /* faults in the app itself */
  const oops = (e, at) => {
    if (!e || /AbortError|NotAllowedError/.test(e.name || '') || /ResizeObserver|^net$/.test(e.message || ''))
      return;
    const m = String(e.message || e).slice(0, 200),
      w = String(e.stack || '')
        .split('\n')
        .slice(0, 4)
        .map(s =>
          s
            .replace(/https?:\/\/[^\s)]*\//g, '')
            .trim()
            .slice(0, 140),
        );
    add(
      {
        kind: 'error',
        /* the same fault with another number in its words is still the same fault */
        ref: faultRef(m, w[1]),
        sig: 'error: ' + m.slice(0, 80),
        detail: { message: m, at: w, where: at },
      },
      async () => (api.screen ? [['The app at that moment', await api.screen()]] : []),
    );
  };
  addEventListener('error', e => oops(e.error || { message: e.message }, 'page'));
  addEventListener('unhandledrejection', e => oops(e.reason, 'promise'));
  const ce = console.error;
  console.error = (...a) => {
    ce.apply(console, a);
    if (a[0] instanceof Error && !a[0].plain) oops(a[0], 'caught');
  };
  const api = {
    screen: null,
    add,
    drop,
    all,
    del,
    clear,
    send,
    file,
    get online() {
      return (
        !window.claude &&
        (/(^|\.)(brasshow|notebook[a-z0-9-]*)\.pages\.dev$/.test(location.hostname) || !!window.REPORT_TEST)
      );
    },
    KIND,
    APP,
    on: f => {
      told = f;
    },
  };
  return api;
})();
