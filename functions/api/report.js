/* Takes problem reports that a player chose to send. They go into a private D1 database (binding REPORTS).
   No address, name or contact detail is kept. Nothing can be read back through this door. */
const KINDS = ['said', 'fix', 'bars', 'open', 'symbol', 'song', 'error'],
  MAX = 1600000,
  DAY = 86400000;
const answer = (o, s = 200) =>
  new Response(JSON.stringify(o), {
    status: s,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
const text = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, ' ').slice(0, n) : '');
export async function onRequestPost({ request, env }) {
  const from = request.headers.get('origin');
  if (from && from !== new URL(request.url).origin) return answer({ error: 'origin' }, 403);
  if (!env.REPORTS) return answer({ error: 'closed' }, 503);
  if (+(request.headers.get('content-length') || 0) > MAX) return answer({ error: 'size' }, 413);
  let raw;
  try {
    raw = await request.text();
  } catch (e) {
    return answer({ error: 'read' }, 400);
  }
  if (raw.length > MAX) return answer({ error: 'size' }, 413);
  let r;
  try {
    r = JSON.parse(raw);
  } catch (e) {
    return answer({ error: 'json' }, 400);
  }
  if (!r || typeof r !== 'object' || !/^[a-z0-9-]{8,60}$/.test(r.id || '') || !KINDS.includes(r.kind))
    return answer({ error: 'shape' }, 400);
  /* one sender may not fill the box: 40 reports an hour. The address is only kept as a scrambled count in a passing cache, never stored */
  try {
    const who = [
        ...new Uint8Array(
          await crypto.subtle.digest(
            'SHA-256',
            new TextEncoder().encode(
              'bpa' + Math.floor(Date.now() / 3600000) + (request.headers.get('cf-connecting-ip') || ''),
            ),
          ),
        ),
      ]
        .map(x => x.toString(16).padStart(2, '0'))
        .join(''),
      k = new Request(new URL(request.url).origin + '/api/limit/' + who),
      had = await caches.default.match(k),
      n = had ? +(await had.text()) : 0;
    if (n >= 40) return answer({ error: 'slow' }, 429);
    await caches.default.put(
      k,
      new Response(String(n + 1), { headers: { 'cache-control': 'max-age=3600' } }),
    );
  } catch (e) {}
  const now = Date.now(),
    day = await env.REPORTS.prepare('SELECT COUNT(*) AS n FROM reports WHERE at>?')
      .bind(now - DAY)
      .first(),
    all = await env.REPORTS.prepare('SELECT COUNT(*) AS n FROM reports').first();
  if (day.n >= 600 || all.n >= 6000) return answer({ error: 'full' }, 429);
  await env.REPORTS.prepare(
    "INSERT INTO reports(id,at,kind,sig,title,app,device,body) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET at=excluded.at,sig=excluded.sig,title=excluded.title,app=excluded.app,body=excluded.body,state='new',note=''",
  )
    .bind(
      r.id,
      now,
      r.kind,
      text(r.sig, 120) || r.kind,
      text(r.title, 120),
      text(r.app, 20),
      text(r.device, 60),
      raw,
    )
    .run();
  return answer({ ok: true });
}
export const onRequest = () => answer({ error: 'method' }, 405);
