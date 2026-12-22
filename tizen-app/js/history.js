/* Per-title memory kept on this TV (localStorage, one map per account): watched episodes, last position, subtitle/audio choices.
   {postId: {t: touched, w: {'season|episode': 1}, l: {k, f, t, d, at}, c: caught-up time, p: {sub, ch, al, ai}}} */
(function () {
  var MAX = 300;
  N.addStrings({
    en: { markWatched: 'Mark as watched', markUnwatched: 'Mark as unwatched', markUpTo: 'Mark all up to here as watched', newEpisodes: 'New episodes for you' },
    fa: { markWatched: 'علامت‌گذاری به‌عنوان دیده‌شده', markUnwatched: 'حذف علامت دیده‌شده', markUpTo: 'همه تا اینجا دیده شده', newEpisodes: 'قسمت‌های جدید برای شما' }
  });
  function key() { var u = (N.session && N.session.user) || {}; return 'hist.' + (u.user_id || u.id || 'me'); }
  function read() { var m = N.store.get(key(), null); return m && typeof m === 'object' ? m : {}; }
  function update(id, fn) {
    if (id === undefined || id === null) return;
    var m = read(), e = m[id] || (m[id] = {}), ks; fn(e); e.t = Date.now();
    ks = Object.keys(m);
    if (ks.length > MAX) ks.sort(function (a, b) { return (m[b].t || 0) - (m[a].t || 0); }).slice(MAX).forEach(function (k) { delete m[k]; });
    N.store.set(key(), m);
  }
  // 'hh:mm:ss' or seconds -> seconds
  function secs(v) { if (typeof v === 'string' && v.indexOf(':') > 0) { var p = v.split(':'), r = 0; for (var i = 0; i < p.length; i++) r = r * 60 + (parseFloat(p[i]) || 0); return r; } return Number(v); }
  // season|episode, not file_id: a re-encoded episode gets a new file
  function epKey(it) { var i = (it && it.info) || {}; return (i.season || 1) + '|' + (i.episode || 0); }

  var H = N.hist = { secs: secs, epKey: epKey };
  H.get = function (id) { return read()[id] || {}; };
  // finished = the credits started (only trusted in the second half), else 95%
  H.isDone = function (it, t, d) {
    var end = secs(it && it.options && it.options.end); if (!(d > 0)) return false;
    return (end > d / 2 && t >= end) || t / d >= 0.95;
  };
  H.setWatched = function (id, items, on) {
    update(id, function (e) { e.w = e.w || {}; items.forEach(function (it) { if (on) e.w[epKey(it)] = 1; else delete e.w[epKey(it)]; }); if (!on) delete e.c; });
  };
  H.caughtUp = function (id) { update(id, function (e) { e.c = Date.now(); }); };
  H.saveLast = function (id, it, t, d) { update(id, function (e) { e.l = { k: epKey(it), f: it.info && it.info.file_id, t: Math.floor(t), d: Math.floor(d), at: Date.now() }; }); };
  H.setPref = function (id, o) { update(id, function (e) { e.p = e.p || {}; for (var k in o) if (o.hasOwnProperty(k)) e.p[k] = o[k]; }); };

  // note.update: newest "episode added" time in ms (the site stamps Tehran time, UTC+3:30), 0 when there is none
  H.lastEpisodeAt = function (post) {
    var a = (post && post.note && post.note.update) || [], best = 0;
    for (var i = 0; i < a.length; i++) {
      var m = /(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d))?/.exec((a[i] && a[i].date && a[i].date.g) || '');
      if (!m || !/قسمت|episode/i.test(a[i].title || '')) continue;
      best = Math.max(best, Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) - 126e5);
    }
    return best;
  };
})();
