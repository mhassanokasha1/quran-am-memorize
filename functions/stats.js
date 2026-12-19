// /stats?k=STATS_KEY  — private dashboard, readable from a phone.
const COUNTRY = {
  EG: 'مصر', SA: 'السعودية', AE: 'الإمارات', KW: 'الكويت', QA: 'قطر', BH: 'البحرين', OM: 'عمان',
  JO: 'الأردن', PS: 'فلسطين', SY: 'سوريا', LB: 'لبنان', IQ: 'العراق', YE: 'اليمن', SD: 'السودان',
  LY: 'ليبيا', TN: 'تونس', DZ: 'الجزائر', MA: 'المغرب', MR: 'موريتانيا', TR: 'تركيا', US: 'أمريكا',
  GB: 'بريطانيا', DE: 'ألمانيا', FR: 'فرنسا', NL: 'هولندا', SE: 'السويد', CA: 'كندا', AU: 'أستراليا',
  IN: 'الهند', PK: 'باكستان', ID: 'إندونيسيا', MY: 'ماليزيا', SG: 'سنغافورة', IT: 'إيطاليا', ES: 'إسبانيا'
};
const DEVICE = { mobile: 'موبايل', desktop: 'كمبيوتر', tablet: 'تابلت' };

const ar = (n) => String(n).replace(/[0-9]/g, (c) => '٠١٢٣٤٥٦٧٨٩'[+c]);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function niceDay(day) {
  // day is YYYY-MM-DD (UTC)
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const names = ['الأحد', 'الاتنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  return names[dt.getUTCDay()] + ' ' + ar(d) + '/' + ar(m);
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const key = env.STATS_KEY || '';
  const given = url.searchParams.get('k') || '';
  const sec = {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'private, no-store, max-age=0',
    'referrer-policy': 'no-referrer',
    'x-robots-tag': 'noindex, nofollow, noarchive',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY'
  };
  const html = sec;
  if (!key || given !== key) {
    return new Response('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>غير متاح</title><body style="font-family:system-ui;padding:40px;text-align:center;color:#556">الصفحة دي مش متاحة.</body></html>', { status: 404, headers: html });
  }
  try {
    const db = env.DB;
    if (!db) throw new Error('no db');
    const now = Date.now();
    const todayKey = new Date(now).toISOString().slice(0, 10);
    const days = (await db.prepare('SELECT day, visitors, views FROM daily ORDER BY day DESC LIMIT 90').all()).results || [];
    const geo = (await db.prepare('SELECT country, SUM(views) AS views, SUM(visitors) AS visitors FROM geo GROUP BY country ORDER BY views DESC LIMIT 15').all()).results || [];
    const dev = (await db.prepare('SELECT device, SUM(views) AS views FROM geo GROUP BY device ORDER BY views DESC').all()).results || [];
    const tot = ((await db.prepare('SELECT COALESCE(SUM(visitors),0) AS v, COALESCE(SUM(views),0) AS p FROM daily').all()).results || [{}])[0] || {};
    const tod = ((await db.prepare('SELECT COALESCE(visitors,0) AS v, COALESCE(views,0) AS p FROM daily WHERE day = ?1').bind(todayKey).all()).results || [{}])[0] || {};

    if (url.searchParams.get('format') === 'json') {
      return new Response(JSON.stringify({ ok: true, totalVisitors: Number(tot.v || 0), totalViews: Number(tot.p || 0), todayVisitors: Number(tod.v || 0), todayViews: Number(tod.p || 0), days, countries: geo, devices: dev }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store, max-age=0', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow, noarchive', 'x-content-type-options': 'nosniff' } });
    }

    const rows = days.map((r) => '<tr><td>' + esc(niceDay(r.day)) + '</td><td class="n">' + ar(r.visitors) + '</td><td class="n">' + ar(r.views) + '</td></tr>').join('') || '<tr><td colspan="3" class="empty">لسه مفيش زوار.</td></tr>';
    const cRows = geo.map((r) => '<tr><td>' + esc(COUNTRY[r.country] || r.country || 'غير معروف') + '</td><td class="n">' + ar(r.visitors) + '</td><td class="n">' + ar(r.views) + '</td></tr>').join('') || '<tr><td colspan="3" class="empty">—</td></tr>';
    const dRows = dev.map((r) => '<tr><td>' + esc(DEVICE[r.device] || r.device) + '</td><td class="n">' + ar(r.views) + '</td></tr>').join('') || '<tr><td colspan="2" class="empty">—</td></tr>';
    const stamp = new Date(now + 2 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ');

    const body = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>إحصائيات نور القرآن</title>
<style>
:root{--ink:#0f3d33;--muted:#6b7f79;--line:#e3ece9;--bg:#f6faf8;--card:#fff}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font-family:system-ui,-apple-system,"Segoe UI",Tahoma,Arial,sans-serif;padding:16px 14px 40px;line-height:1.6}
h1{font-size:19px;margin:0 0 4px}
.sub{color:var(--muted);font-size:12px;margin:0 0 16px}
.cards{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 14px}
.card .k{font-size:12px;color:var(--muted);margin:0}
.card .v{font-size:26px;font-weight:700;margin:2px 0 0;letter-spacing:.5px}
h2{font-size:14px;margin:18px 0 8px}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden;font-size:13px}
th,td{padding:9px 12px;text-align:right;border-bottom:1px solid var(--line)}
th{font-size:12px;color:var(--muted);font-weight:600;background:#fbfdfc}
tr:last-child td{border-bottom:0}
td.n{font-variant-numeric:tabular-nums;font-weight:700;width:64px}
.empty{color:var(--muted);text-align:center}
.wrap{max-width:720px;margin:0 auto}
.foot{color:var(--muted);font-size:11px;margin-top:18px;text-align:center}
</style></head><body><div class="wrap">
<h1>إحصائيات نور القرآن</h1>
<p class="sub">آخر تحديث: ${esc(stamp)} (توقيت القاهرة)</p>
<div class="cards">
  <div class="card"><p class="k">إجمالي الزوار</p><p class="v">${ar(tot.v || 0)}</p></div>
  <div class="card"><p class="k">زوار النهاردة</p><p class="v">${ar(tod.v || 0)}</p></div>
  <div class="card"><p class="k">إجمالي المشاهدات</p><p class="v">${ar(tot.p || 0)}</p></div>
  <div class="card"><p class="k">مشاهدات النهاردة</p><p class="v">${ar(tod.p || 0)}</p></div>
</div>
<h2>يوم بيوم</h2>
<table><thead><tr><th>اليوم</th><th>زوار</th><th>مشاهدات</th></tr></thead><tbody>${rows}</tbody></table>
<h2>الدول</h2>
<table><thead><tr><th>الدولة</th><th>زوار</th><th>مشاهدات</th></tr></thead><tbody>${cRows}</tbody></table>
<h2>الأجهزة</h2>
<table><thead><tr><th>الجهاز</th><th>مشاهدات</th></tr></thead><tbody>${dRows}</tbody></table>
<p class="foot">الزائر = جهاز واحد في اليوم. مفيش كوكيز ومفيش تخزين لأي بيانات شخصية.</p>
</div></body></html>`;
    return new Response(body, { headers: html });
  } catch (e) {
    return new Response('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>خطأ</title><body style="font-family:system-ui;padding:40px;text-align:center;color:#556">حصلت مشكلة في قراءة الإحصائيات.</body></html>', { status: 500, headers: html });
  }
}
