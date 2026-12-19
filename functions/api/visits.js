// Visitor counter: unique visitors per day, no cookies, no raw IP stored.
// Only a short hash (ip + user agent + day + secret) is kept, and it is purged after 2 days.
const TWO_DAYS = 2 * 86400000;

function dayOf(ts) {
  return new Date(ts).toISOString().slice(0, 10);
}

function deviceOf(ua) {
  const s = (ua || '').toLowerCase();
  if (/ipad|tablet|playbook|silk|kindle/.test(s)) return 'tablet';
  if (/android/.test(s) && !/mobile/.test(s)) return 'tablet';
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile|windows phone/.test(s)) return 'mobile';
  return 'desktop';
}

async function shortHash(input) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf)).slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestGet(context) { return handle(context); }
export async function onRequestPost(context) { return handle(context); }

async function handle({ request, env }) {
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store, max-age=0',
    'x-robots-tag': 'noindex'
  };
  const out = (o) => new Response(JSON.stringify(o), { headers });
  try {
    const db = env.DB;
    if (!db) return out({ ok: false });
    const now = Date.now();
    const day = dayOf(now);
    const ip = request.headers.get('cf-connecting-ip') || '';
    const ua = request.headers.get('user-agent') || '';
    const country = (request.cf && request.cf.country) || 'XX';
    const device = deviceOf(ua);
    const salt = env.STATS_KEY || 'noor-quran';
    const visitor = await shortHash(ip + '|' + ua + '|' + day + '|' + salt);

    const ins = await db.prepare(
      'INSERT OR IGNORE INTO hits (day, visitor, country, device, views, first_ts, last_ts) VALUES (?1, ?2, ?3, ?4, 0, ?5, ?5)'
    ).bind(day, visitor, country, device, now).run();
    const isNew = ins && ins.meta && ins.meta.changes ? 1 : 0;

    await db.batch([
      db.prepare('UPDATE hits SET views = views + 1, last_ts = ?3 WHERE day = ?1 AND visitor = ?2').bind(day, visitor, now),
      db.prepare('INSERT INTO daily (day, visitors, views) VALUES (?1, ?2, 1) ON CONFLICT(day) DO UPDATE SET views = daily.views + 1, visitors = daily.visitors + ?2').bind(day, isNew),
      db.prepare('INSERT INTO geo (day, country, device, visitors, views) VALUES (?1, ?2, ?3, ?4, 1) ON CONFLICT(day, country, device) DO UPDATE SET views = geo.views + 1, visitors = geo.visitors + ?4').bind(day, country, device, isNew),
      db.prepare('DELETE FROM hits WHERE day < ?1').bind(dayOf(now - TWO_DAYS))
    ]);

    const [tot, tod] = await db.batch([
      db.prepare('SELECT COALESCE(SUM(visitors),0) AS v, COALESCE(SUM(views),0) AS p FROM daily'),
      db.prepare('SELECT COALESCE(visitors,0) AS v, COALESCE(views,0) AS p FROM daily WHERE day = ?1').bind(day)
    ]);
    const pick = (r, f) => Number((r && r.results && r.results[0] && r.results[0][f]) || 0);
    return out({ ok: true, total: pick(tot, 'v'), today: pick(tod, 'v') });
  } catch (e) {
    return out({ ok: false });
  }
}
