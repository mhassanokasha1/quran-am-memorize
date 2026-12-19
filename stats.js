/* عدّاد زوار خفيف: بيتحمّل بعد الصفحة، مبيبطّأش حاجة، ولو فشل بيسكت.
   بيبعت: زيارة واحدة، والتاب اللي اتفتح، ووقت القراءة لما الزائر يمشي.
   مفيش كوكيز ومفيش أي بيانات شخصية — ومعرّف الجلسة عشوائي وبيتعاد كل جلسة. */
(function () {
  try {
    var path = location.pathname || '/';
    if (path.indexOf('/stats') === 0) return;

    var S = window.__qs = window.__qs || {};
    if (S.on) return;
    S.on = 1;

    var EP = '/api/collect';
    var sid;
    try {
      sid = sessionStorage.getItem('qs-sid');
      if (!sid || sid.length < 8) {
        sid = 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
        sessionStorage.setItem('qs-sid', sid);
      }
    } catch (e) { sid = 'q' + Math.random().toString(36).slice(2, 12); }

    var sent = {};
    var t0 = Date.now();
    var closed = 0;

    function post(body, beacon) {
      var data;
      try { data = JSON.stringify(body); } catch (e) { return; }
      try {
        if (beacon && navigator.sendBeacon) {
          var blob = new Blob([data], { type: 'application/json' });
          if (navigator.sendBeacon(EP, blob)) return;
        }
      } catch (e) { }
      try {
        fetch(EP, { method: 'POST', body: data, headers: { 'content-type': 'application/json' }, keepalive: true, credentials: 'omit', cache: 'no-store' }).catch(function () { });
      } catch (e) { }
    }

    function visit() {
      if (sent.pv) return;
      sent.pv = 1;
      try { if (navigator.onLine === false) return; } catch (e) { }
      post({ t: 'pv', sid: sid, page: path, ref: document.referrer || '' });
    }

    if (document.readyState === 'complete') setTimeout(visit, 700);
    else window.addEventListener('load', function () { setTimeout(visit, 700); });

    S.tab = function (name) {
      if (!name) return;
      var key = 't:' + name;
      if (sent[key]) return;
      sent[key] = 1;
      post({ t: 'tab', sid: sid, tab: String(name).slice(0, 24) });
    };

    // التابات: أي زرار في شريط التابات — من غير ما نلمس كود الموقع
    document.addEventListener('click', function (e) {
      var el = e.target;
      while (el && el !== document.body) {
        var v = el.getAttribute && el.getAttribute('data-view');
        if (v) { S.tab(v); return; }
        var cls = ((el.className || '') + ' ' + ((el.parentNode && el.parentNode.className) || '')).toString();
        if (el.tagName === 'BUTTON' && /tabgrid-tile|tabbar|(^|\s)tabs(\s|$)/.test(cls)) {
          S.tab((el.textContent || '').trim().slice(0, 24));
          return;
        }
        el = el.parentNode;
      }
    }, true);

    // أي تنقّل بالهاش (زي #learn في نور) بيتسجل كفتح تاب
    function hashTab() {
      var h = (location.hash || '').replace(/^#/, '');
      if (h) S.tab(h);
    }
    // بس لو الزائر دخل على لينك جوه الموقع مباشرة — الضغط على تاب بيتسجل من فوق
    setTimeout(hashTab, 1600);

    function bye() {
      if (closed) return;
      closed = 1;
      var d = Math.round((Date.now() - t0) / 1000);
      if (d < 3) return;
      if (d > 1800) d = 1800;
      post({ t: 'exit', sid: sid, dur: d }, true);
    }

    window.addEventListener('pagehide', bye);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') bye();
    });
  } catch (e) { }
})();
