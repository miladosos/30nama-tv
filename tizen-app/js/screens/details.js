/* Details screen (tvOS product page): title block, buttons, resume caption, plot. Below the fold: a full screen of episodes for a series
   (season tabs + list, or number grid for a long season, with cast and information beside it);
   for a film the cast row and the information grid. */
(function () {
  var S = N.screens = N.screens || {}, el = N.el, ui = N.ui, sc = N.sc;
  var errorView = sc.errorView;

  var REG = { US: 'آمریکا', GB: 'انگلستان', JP: 'ژاپن', KR: 'کره جنوبی', CN: 'چین', FR: 'فرانسه', DE: 'آلمان', IT: 'ایتالیا', ES: 'اسپانیا', CA: 'کانادا', IN: 'هند', TR: 'ترکیه', IR: 'ایران', AU: 'استرالیا', RU: 'روسیه', MX: 'مکزیک', BR: 'برزیل', SE: 'سوئد', DK: 'دانمارک', NO: 'نروژ', TW: 'تایوان', HK: 'هنگ‌کنگ', BE: 'بلژیک', NL: 'هلند', IE: 'ایرلند', NZ: 'نیوزیلند' };
  var LNG = { en: 'انگلیسی', ja: 'ژاپنی', ko: 'کره‌ای', zh: 'چینی', cn: 'چینی', cmn: 'چینی', fr: 'فرانسوی', de: 'آلمانی', es: 'اسپانیایی', it: 'ایتالیایی', fa: 'فارسی', tr: 'ترکی', hi: 'هندی', ru: 'روسی', ar: 'عربی', pt: 'پرتغالی', sv: 'سوئدی', da: 'دانمارکی', no: 'نروژی', th: 'تایلندی' };
  // country/language display name: Intl (fa only when it really answers in Persian), then the fa table, then the raw (Latin) name
  function regionName(code, type, raw) {
    code = String(code || ''); if (!code) return raw || '';
    try { var dn = new Intl.DisplayNames([N.lang], { type: type }), v = dn.of(type === 'region' ? code.toUpperCase() : code.toLowerCase()); if (v && v.toLowerCase() !== code.toLowerCase() && (N.lang !== 'fa' || N.FA.test(v))) return v; } catch (e) {}
    if (N.lang === 'fa') { var t = type === 'region' ? REG[code.toUpperCase()] : LNG[code.toLowerCase()]; if (t) return t; }
    return raw || code;
  }
  function initials(n) { var p = String(n || '').split(/\s+/); return ((p[0] || '').charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase(); }
  // k-face: 180 circle (portrait or initials) + centred name/role
  sc.initials = initials;
  function faceCard(name, role, img) {
    var c = el('div', 'card f k-face'), art = el('div', 'art'), cap = el('div', 'cap');
    c.appendChild(el('i', 'lift')); art.appendChild(el('span', 'ini', initials(name)));
    if (img) { var im = el('img', 'im'); im.alt = ''; im.decoding = 'async'; art.appendChild(im); c._im = im; c._src = img; }
    art.appendChild(el('i', 'sheen')); c.appendChild(art); c._art = art;
    cap.appendChild(ui.txt(el('div', 'ct c'), name)); cap.appendChild(ui.txt(el('div', 'cs c'), role || '')); c.appendChild(cap);
    return c;
  }
  // air.next_episode_date {g:'16 October 2026 Friday', j} is sometimes stale: hide it once the day has passed
  function nextDay(o) {
    if (!o) return null;
    var m = o.g && /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/.exec(o.g), t = m ? Date.parse(m[2] + ' ' + m[1] + ', ' + m[3]) : NaN, d = new Date();
    if (!isNaN(t) && t < new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) return null;
    return o;
  }
  function isNew(post) {
    var u = post.note && post.note.update && post.note.update[0], g = u && u.date && u.date.g, m = g && /(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d))?/.exec(g);
    if (!m) return false;
    var t = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)).getTime(), d = Date.now() - t;
    return d > -864e5 && d < 7 * 864e5;
  }

  // a season with more than GRID_MIN episodes is shown as number grids of GRID_N, GRID_COLS wide; otherwise a list of ROW px rows
  var GRID_MIN = 30, GRID_N = 50, GRID_COLS = 10, ROW = 141, LIST_H = 828, EPS_Y = 882; // EPS_Y: page y of the episodes screen (.sec-eps)

  /* ================= Details ================= */
  S.details = function (root, params, restore) {
    var dead = false, lastFocus = null, swT = null;
    root.classList.add('det');
    N.stage.details(true); N.stage.dim(0);
    var sk = el('div', 'skel-wrap'), skb = el('div', 'sk-bb'); skb.style.top = '520px';
    [[640, 64, 0], [420, 28, 20], [760, 28, 20]].forEach(function (s) { var x = el('div', 'bar'); x.style.width = s[0] + 'px'; x.style.height = s[1] + 'px'; x.style.marginTop = s[2] + 'px'; skb.appendChild(x); });
    sk.appendChild(skb); root.appendChild(sk);

    function load() {
      var wantStream = N.isLoggedIn();
      N.api.get('single', { post_id: params.id }).then(function (post) {
        if (dead) return;
        N.stage.show(post, { immediate: true });
        var free = post.options && post.options.free_stream;
        var sp = (wantStream || free) ? N.api.call('stream', { post_id: post.id, free_stream: wantStream ? 0 : 1 }).then(function (j) {
          return (j && j.success) ? j.result : null;
        }).catch(function () { return null; }) : Promise.resolve(null);
        return sp.then(function (st) { if (!dead) render(post, st); });
      }).catch(function (e) { if (!dead) errorView(root, e, function () { root.innerHTML = ''; root.appendChild(sk); load(); }); });
    }
    function render(post, st) {
      root.removeChild(sk);
      var items = (st && st.hls ? st.hls.slice() : []);
      items.sort(function (a, b) {
        var ai = a.info || {}, bi = b.info || {};
        return ((+ai.season || 0) - (+bi.season || 0)) || ((+ai.episode || 0) - (+bi.episode || 0));
      });
      var shownAt = Date.now(), resume = null, startIdx = 0, isNext = false; // set by pickStart
      var po = post.options || {}, isSeries = !!po.is_series, info = post.info || {}, air = post.air || {}, nextD = nextDay(air.next_episode_date);
      var ser = isSeries && items.length > 0, dpage = el('div', 'd-page'), col = el('div', 'det-col'), dsecs = el('div', 'd-secs');
      if (ser) root.classList.add('ser');
      // where Play starts. The position this TV saved in the last 10 minutes wins over the server's (which lags); a finished
      // episode moves on to the next one, a finished film or last episode starts over.
      function pickStart() {
        var h = N.hist.get(post.id), l = h.l, sv = st && st.continue_watching, c = null, at = -1, i;
        if (l && (l.at > shownAt || Date.now() - l.at < 6e5)) c = { file_id: l.f, time: l.t, duration: l.d, k: l.k };
        else if (sv && sv.file_id) c = { file_id: sv.file_id, time: sv.time, duration: sv.duration };
        resume = null; startIdx = 0; isNext = false;
        if (c) for (i = 0; i < items.length; i++) if (items[i].info && (String(items[i].info.file_id) === String(c.file_id) || (c.k && isSeries && c.k === N.hist.epKey(items[i])))) at = i;
        if (at >= 0) {
          startIdx = at; resume = { file_id: items[at].info.file_id, time: c.time, duration: c.duration };
          if (N.hist.isDone(items[at], +c.time || 0, +c.duration || 0)) { resume = null; if (items[at + 1]) { startIdx = at + 1; isNext = true; } }
        } else if (isSeries && h.w) { // no position: carry on after the last watched episode
          for (i = 0; i < items.length; i++) if (h.w[N.hist.epKey(items[i])]) at = i;
          if (at >= 0 && items[at + 1]) { startIdx = at + 1; isNext = true; }
        }
      }
      pickStart();
      function play(i, withResume) { lastFocus = N.nav.cur; N.player.start(post, items, i, withResume ? resume : null); }
      function resumeInfo() {
        var t = +(resume && resume.time) || 0, d = +(resume && resume.duration) || 0;
        if (!d) { var cd = N.cwData[post.id], pr = cd && parseFloat(cd.progress); if (pr > 0 && +cd.time) d = cd.time * 100 / pr; else if (!isSeries && info.time && info.time.default) d = info.time.default * 60; }
        var left = d && t && t < d ? Math.max(1, Math.round((d - t) / 60)) : 0;
        return { left: left, frac: left ? t / d : 0 };
      }
      var ri = resume ? resumeInfo() : { left: 0, frac: 0 };

      /* ---------- above the fold ---------- */
      var titleEl = el('div', 'd-title t1'); col.appendChild(titleEl);
      ui.txt(titleEl, N.title(post));
      var alt = N.titleAlt(post); if (alt) col.appendChild(ui.txt(el('div', 'd-alt'), alt));
      var dmeta = el('div', 'd-meta'); dmeta.appendChild(ui.meta(post, { genres: 3 })); col.appendChild(dmeta);
      function badge(cls, text) { dmeta.appendChild(ui.txt(el('span', 'badge ' + cls), text)); }
      var m3 = (items[0] && items[0].file && items[0].file.m3u8) || [], maxH = 0, ch6 = false;
      for (var q = 0; q < m3.length; q++) { var mh = /(\d{3,4})p/i.exec(m3[q].label || ''); if (mh) maxH = Math.max(maxH, +mh[1]); if (/4k|2160/i.test(m3[q].label || '')) maxH = Math.max(maxH, 2160); if (m3[q]['6ch']) ch6 = true; }
      if (maxH >= 2160) badge('o', '4K'); else if (maxH >= 720) badge('o', 'HD');
      if (ch6) { badge('o tab', '5.1'); dmeta.lastChild.classList.add('latin'); dmeta.lastChild.dir = 'ltr'; } // technical label: Latin digits in fa too
      if (po.persian_subtitle) badge('o', N.t('persianSubBadge'));
      if (po.exclusive_subtitle) badge('b', N.t('exclusiveSub'));
      if (isNew(post)) badge('b', N.t(isSeries ? 'newEp' : 'newBadge'));
      if (nextD) { var nd = N.fmt.nextDate(nextD); if (nd) dmeta.appendChild(el('span', 'd-next', N.tf('nextEpOn', { d: nd }))); }

      var btns = el('div', 'd-btns'), playB, rsB = null, wlB = null, wlBusy = false; col.appendChild(btns);
      function noStream() { N.toast(N.isLoggedIn() ? N.t('noStream') : N.t('playLogin'), 3500); }
      if (!items.length) playB = ui.btn(N.t('play'), noStream, '', 'play');
      else playB = ui.btn('', function () { play(startIdx, true); }, '', 'play');
      btns.appendChild(playB);
      if (items.length) rsB = ui.circle('restart', function () { play(startIdx, false); }); // in the row only while there is something to resume (paintStart)
      if (N.isLoggedIn()) {
        wlB = ui.circle(N.lists.has('watchlist', post.id) ? 'check' : 'plus', function () {
          if (wlBusy) return; wlBusy = true; // user_list add is a server-side toggle: never fire twice
          N.lists.toggle('watchlist', post.id).then(function (on) {
            wlBusy = false; if (dead) return; ui.setIcon(wlB.firstChild, on ? 'check' : 'plus'); N.toast(N.t(on ? 'addedToList' : 'removedFromList'));
          }, function () { wlBusy = false; if (!dead) N.toast(N.t('error')); });
        });
        btns.appendChild(wlB);
        N.lists.load().then(function () { if (!dead && !wlBusy) ui.setIcon(wlB.firstChild, N.lists.has('watchlist', post.id) ? 'check' : 'plus'); }, function () {});
      }
      // resume caption: [S/E] · [N min left], composed from spans + i.dot-s (a literal '·' next to digits reads as a Persian zero)
      var resE = el('div', 'd-resume'), barE = null; col.appendChild(resE);
      // Play/Resume/Next episode label, progress bar, Start Over and the caption, from the current pickStart()
      function paintStart() {
        if (!items.length) { resE.style.display = 'none'; return; }
        ri = resume ? resumeInfo() : { left: 0, frac: 0 };
        playB.querySelector('span').textContent = N.t(resume ? 'resume' : isNext ? 'nextEpisode' : 'play');
        if (resume && !rsB.parentNode) btns.insertBefore(rsB, playB.nextSibling); else if (!resume && rsB.parentNode) btns.removeChild(rsB);
        if (barE) { playB.removeChild(barE); barE = null; }
        if (ri.frac > 0) { barE = el('div', 'bar'); var bi = el('i'); bi.style.transform = 'scaleX(' + Math.min(1, ri.frac) + ')'; barE.appendChild(bi); playB.appendChild(barE); }
        var rparts = [], i0 = items[startIdx].info || {};
        if (isSeries) rparts.push(N.fmt.ep(i0.season || 1, i0.episode || startIdx + 1));
        if (ri.left) rparts.push(N.tf('minLeftN', { n: ri.left }));
        resE.innerHTML = ''; ui.dots(resE, rparts); resE.style.display = rparts.length ? '' : 'none';
      }
      paintStart();
      col.appendChild(ui.txt(el('div', 'd-plot'), N.plot(post)));
      dpage.appendChild(col); dpage.appendChild(dsecs); root.appendChild(dpage);

      /* ---------- below the fold: entries {key, el, cs, mem, tr, w, s} ---------- */
      var xRows = [], xOn = false, castCs = [], castMem = 0; // castCs: a series' cast (in .ep-side)
      function setTy(ty) { dpage._ty = ty; dpage.style.transform = ty ? 'translateY(' + ty + 'px)' : ''; }
      function maxTy() { return Math.min(0, -(dsecs.offsetTop + dsecs.offsetHeight + 60 - 1080)); }
      function setX(on) {
        root.classList.remove('eps');
        if (on === xOn) return; xOn = on; root.classList.toggle('xs', on); N.stage.dim(on ? 0.8 : 0);
        if (on) { infoMode(false, true); return; }
        setTy(0);
        for (var k = 0; k < xRows.length; k++) {
          var r = xRows[k]; r.el.classList.remove('cur');
          if (!r.tr) continue;
          r.tr.style.transition = 'none'; r.tr._s = null; ui.slideTo(r.tr, 0); r.mem = 0; void r.tr.offsetWidth; r.tr.style.transition = '';
        }
      }
      function focusSection(r) {
        setX(true);
        var top = ui.topIn(r.el, dpage); setTy(Math.max(maxTy(), -(top - 150)));
        for (var k = 0; k < xRows.length; k++) xRows[k].el.classList.toggle('cur', xRows[k].el === r.el);
      }
      function focusEps() { setX(true); root.classList.add('eps'); setTy(-EPS_Y); }
      // info mode (no cast row): the grid rises over the cover, so dim it like the xs state
      function infoMode(on, keep) { root.classList.toggle('info', on); if (!keep) { setTy(on ? maxTy() : 0); N.stage.dim(on ? 0.8 : 0); } }
      var infoEl = el('div', 'sec d-info');
      function addRow(r) { if (r.el.parentNode !== dsecs) { if (infoEl.parentNode === dsecs) dsecs.insertBefore(r.el, infoEl); else dsecs.appendChild(r.el); } xRows.push(r); return r; }
      function mkRow(key, cls, title, w, s) {
        var sec = el('div', 'sec ' + cls), tr = el('div', 'dtr');
        if (title) sec.appendChild(el('div', 'sec-h', title));
        sec.appendChild(tr);
        return { key: key, el: sec, tr: tr, cs: [], ws: [], mem: 0, w: w, s: s };
      }
      function rowCard(r, c) {
        var i = r.cs.length;
        c.onfocus2 = function () { r.mem = i; ui.slideTo(r.tr, ui.keepX(r.tr, c, r.w, r.s)); focusSection(r); };
        r.tr.appendChild(c); r.cs.push(c); r.ws.push(r.w);
        var s0 = r.tr._s; ui.layoutTrack(r.tr, r.cs, r.ws, 40); r.tr._s = s0;
      }

      /* series: a screen of its own below the title block. Summary column (.ep-side), season tabs + episodes. A group is one tab: a season, or 50 episodes of a long one */
      var groups = [], curG = -1, epMem = [], tabs = [], eps = [], secE = null, tabTr = null, track = null, wrap = null, nowE = null, side = null, sideN = null;
      function epNo(i) { return (items[i].info && items[i].info.episode) || i + 1; }
      function groupOf(i) { for (var g = 0; g < groups.length; g++) if (groups[g].ix.indexOf(i) >= 0) return g; return 0; }
      if (ser) {
        var map = {}, seasons = [];
        items.forEach(function (it, i) { var s = (it.info && it.info.season) || 1; if (!map[s]) { map[s] = []; seasons.push(s); } map[s].push(i); });
        seasons.forEach(function (s) {
          var all = map[s], grid = all.length > GRID_MIN, n = grid ? GRID_N : all.length;
          for (var i = 0; i < all.length; i += n) {
            var ix = all.slice(i, i + n), rg = grid ? N.tf('rangeN', { a: epNo(ix[0]), b: epNo(ix[ix.length - 1]) }) : '';
            groups.push({ ix: ix, grid: grid, all: all, label: !grid ? N.t('season') + ' ' + s : seasons.length > 1 ? N.tf('seasonRange', { s: s, r: rg }) : rg });
          }
        });
        secE = el('div', 'sec-eps'); side = el('div', 'ep-side'); var box = el('div', 'ep-box'), tabW = el('div', 'tabs-w'); tabTr = el('div', 'tabs'); tabW.appendChild(tabTr);
        wrap = el('div', 'eps-w'); track = el('div', 'eps'); wrap.appendChild(track); nowE = el('div', 'ep-now');
        box.appendChild(tabW); box.appendChild(wrap); box.appendChild(nowE);
        side.appendChild(ui.txt(el('div', 'd-title t1'), N.title(post)));
        sideN = el('div', 'ep-n'); side.appendChild(sideN);
        side.appendChild(ui.txt(el('div', 'd-plot'), N.plot(post)));
        secE.appendChild(side); secE.appendChild(box); dpage.appendChild(secE);
        groups.forEach(function (G, g) {
          var t = ui.pill(G.label, function () { flush(); N.nav.focus(curEp(), true); }, false);
          t.onfocus2 = function () { focusEps(); showGroup(g); };
          tabTr.appendChild(t); tabs.push(t);
        });
        secE.onnav = epNav;
      }
      function curEp() { return eps[Math.min(epMem[curG] || 0, eps.length - 1)]; }
      function isSeen(i) { return !!(N.hist.get(post.id).w || {})[N.hist.epKey(items[i])]; }
      function isRes(i) { return !!(resume && items[i].info && String(items[i].info.file_id) === String(resume.file_id)); }
      function progBar(cls) { var b = el('div', cls), i = el('i'); i.style.transform = 'scaleX(' + Math.min(1, ri.frac) + ')'; b.appendChild(i); return b; }
      // [name's 'Episode N'?] · length, or the minutes left of the one in progress
      function epSub(i, name) {
        var d = ui.epMin(items[i]);
        return [name ? N.tf('epN', { n: epNo(i) }) : '', isRes(i) && ri.left ? N.tf('minLeftN', { n: ri.left }) : d ? N.fmt.dur(d) : ''];
      }
      function epRow(i) {
        var c = el('button', 'epr f fl'), tx = el('div', 'tx'), name = ui.epName(items[i]);
        c.appendChild(el('div', 'no tab', String(epNo(i))));
        tx.appendChild(ui.txt(el('div', 't'), name || N.tf('epN', { n: epNo(i) })));
        tx.appendChild(ui.dots(el('div', 's'), epSub(i, name))); c.appendChild(tx);
        if (isRes(i)) { if (ri.frac > 0) c.appendChild(progBar('pb')); }
        else if (isSeen(i)) { var w = el('div', 'wd'); w.appendChild(ui.icon('check')); c.appendChild(w); }
        return c;
      }
      function epCell(i) {
        var c = el('button', 'epc f fl'); c.appendChild(el('span', 'tab', String(epNo(i))));
        if (isRes(i)) { if (ri.frac > 0) c.appendChild(progBar('pb')); }
        else if (isSeen(i)) { c.classList.add('seen'); var w = el('div', 'wd'); w.appendChild(ui.icon('check')); c.appendChild(w); }
        return c;
      }
      function seenOf(ix) { var n = 0; ix.forEach(function (x) { if (isSeen(x)) n++; }); return n ? N.tf('watchedOf', { n: n, t: ix.length }) : ''; }
      // number grid: the caption under it names the focused episode
      function paintNow(i) {
        var G = groups[curG], name = ui.epName(items[i]), tx = el('div', 'tx'), n = seenOf(G.all);
        nowE.innerHTML = '';
        tx.appendChild(ui.txt(el('div', 't'), name || N.tf('epN', { n: epNo(i) })));
        tx.appendChild(ui.dots(el('div', 's'), epSub(i, name))); nowE.appendChild(tx);
        if (n) nowE.appendChild(el('div', 'n', n));
      }
      function scrollEps(y) {
        y = Math.max(0, Math.min(y, eps.length * ROW - 18 - LIST_H)); if (track._y === y) return; track._y = y;
        track.style.transform = 'translateY(' + -y + 'px)';
      }
      // the only place that sets eps
      function buildGroup(g) {
        var G = groups[g], at = G.ix.indexOf(startIdx); track.innerHTML = ''; eps = [];
        secE.classList.toggle('grid', G.grid);
        sideN.textContent = G.grid ? '' : seenOf(G.all); // a grid has the count under it
        if (epMem[g] === undefined) epMem[g] = Math.max(0, at);
        G.ix.forEach(function (idx, ti) {
          var c = G.grid ? epCell(idx) : epRow(idx);
          c.onclick = function () { play(idx, true); };
          c._lp = function () { epMenu(idx, ti); };
          c.onfocus2 = function () {
            focusEps(); epMem[g] = ti;
            if (G.grid) paintNow(idx); else scrollEps(Math.max(ti * ROW + ROW - 18 - LIST_H, Math.min(track._y, ti * ROW)));
          };
          track.appendChild(c); eps.push(c);
        });
        track.style.transition = 'none'; track._y = null;
        if (G.grid) { track.style.transform = ''; paintNow(G.ix[epMem[g]]); } else scrollEps((epMem[g] - 2) * ROW); // two earlier rows stay in view
        void track.offsetWidth; track.style.transition = '';
      }
      // hold OK on an episode: watched marks
      function epMenu(idx, ti) {
        var on = isSeen(idx), inf = items[idx].info || {}, list = [];
        function set(its, v) {
          N.hist.setWatched(post.id, its, v); if (v && idx === items.length - 1) N.hist.caughtUp(post.id);
          pickStart(); paintStart(); epMem[curG] = ti; buildGroup(curG); N.nav.focus(eps[ti], true);
        }
        list.push({ label: N.t(on ? 'markUnwatched' : 'markWatched'), icon: on ? 'x' : 'check', fn: function () { set([items[idx]], !on); } });
        if (idx > 0) list.push({ label: N.t('markUpTo'), icon: 'check', fn: function () { set(items.slice(0, idx + 1), true); } });
        N.menu({ title: N.fmt.ep(inf.season || 1, inf.episode || idx + 1), items: list });
      }
      function slideTabs(g) { ui.slideTo(tabTr, ui.keepX(tabTr, tabs[g], tabs[g].offsetWidth, 1.05)); }
      function showGroup(g, now) {
        if (tabTr._total) slideTabs(g);
        if (g === curG && !now) return; curG = g;
        for (var k = 0; k < tabs.length; k++) tabs[k].classList.toggle('cur', k === g);
        clearTimeout(swT); swT = null;
        if (now) { buildGroup(g); wrap.classList.remove('sw'); return; }
        wrap.classList.add('sw'); swT = setTimeout(flush, 160);
      }
      function flush() { if (swT) { clearTimeout(swT); swT = null; buildGroup(curG); wrap.classList.remove('sw'); } }
      if (ser) {
        showGroup(groupOf(startIdx), true);
        ui.layoutTrack(tabTr, tabs, tabs.map(function (t) { return t.offsetWidth; }), 12, 20, 1010); slideTabs(curG); // .tabs-w: 20 px of room each side
      }
      function epNav(dir, cur) {
        var h = (dir === 'left' || dir === 'right') ? ui.step(dir) : 0, i = tabs.indexOf(cur), cols, last;
        if (i >= 0) {
          if (h && i + h < 0) { flush(); return curEp(); } // back to the episode, the way it came
          if (h) return tabs[i + h] || true;
          if (dir === 'down') { flush(); return curEp(); }
          return playB;
        }
        i = eps.indexOf(cur); if (i < 0) return false;
        cols = groups[curG].grid ? GRID_COLS : 1; last = eps.length - 1;
        if (h) {
          if (i % cols + h < 0) return toSide();
          if (i % cols + h < cols && eps[i + h]) return eps[i + h];
          return tabs.length > 1 && !N.nav.isHeld() ? tabs[curG] : true; // past the end edge: the seasons, from any episode (not while the key is held)
        }
        if (dir === 'up') return eps[i - cols] || tabs[curG];
        if (eps[i + cols]) return eps[i + cols];
        if (Math.floor(i / cols) < Math.floor(last / cols)) return eps[last]; // shorter last line
        return true;
      }
      function toSide() { if (castCs.length) return castCs[castMem]; N.rail.enter(); return true; }

      /* cast: a row of its own (film), or a small one beside the episodes (series) */
      var cast = (post.cast || []).slice(0, 20).map(function (c, i) {
        var im = c.image && c.image.poster, src = im && ((im.webp && im.webp.medium) || (im.jpg && im.jpg.medium)), f = faceCard(c.name, c.as, src || '');
        f.onclick = function () { N.go('search', { actor: { name: c.name, img: src || '' } }); }; f._i = i; ui.load(f); return f;
      });
      if (cast.length && !ser) { var castR = mkRow('cast', 'sec-cast', N.t('cast'), 180, 1.12); cast.forEach(function (c) { rowCard(castR, c); }); addRow(castR); }
      if (cast.length && ser) {
        var cw = el('div', 'sc-w'), ct = el('div', 'sc-t'); side.appendChild(el('div', 'ep-h', N.t('cast'))); cw.appendChild(ct); side.appendChild(cw);
        castCs = cast; cast.forEach(function (c, i) {
          c.onfocus2 = function () { focusEps(); castMem = i; ui.slideTo(ct, ui.keepX(ct, c, 110, 1.3)); };
          ct.appendChild(c);
        });
        ui.layoutTrack(ct, cast, cast.map(function () { return 110; }), 32, 20, 650); // .sc-w: 20 px of room each side
        // along the row; past its end, or Down: the episodes; Up: the first screen
        ct.onnav = function (dir, cur) {
          var n = cast.indexOf(cur) + (dir === 'left' || dir === 'right' ? ui.step(dir) : 0);
          if (dir === 'up') return playB;
          if (dir === 'down' || n >= cast.length) { flush(); return curEp(); }
          if (n < 0) { N.rail.enter(); return true; }
          return cast[n];
        };
      }

      /* information grid (not focusable) */
      var grid = el('div', 'ig');
      function cell(label, val, viaTxt) {
        if (val === undefined || val === null || val === '') return;
        var c = el('div', 'igc'), v = el('div', 'igv');
        c.appendChild(el('div', 'igl', label)); if (viaTxt) ui.txt(v, val); else v.textContent = val;
        c.appendChild(v); grid.appendChild(c);
      }
      cell(N.t('genre'), N.fmt.list((post.genre || []).map(function (g) { return g.name; })));
      if (!ser) cell(N.t('released'), info.year ? info.year + (info.year_end && info.year_end !== info.year ? '–' + info.year_end : '') : '');
      cell(N.t('runtime'), N.fmt.dur(info.time && info.time.default));
      if (!ser) cell(N.t('rated'), info.age, true);
      cell(N.t('country'), N.fmt.list((post.country || []).map(function (c) { return regionName(c.code, 'region', c.name); })));
      var lp = post.language && post.language.primary; if (lp) cell(N.t('origLang'), regionName(lp.code, 'language', lp.name));
      var net = post.network instanceof Array ? post.network : (post.network ? [post.network] : []);
      cell(N.t('network'), N.fmt.list(net.map(function (x) { return typeof x === 'object' ? x.name : x; })), true);
      var im0 = post.score && post.score.imdb, isc = +(im0 && im0.score) || 0, ivo = +(im0 && im0.votes) || 0;
      if (isc > 0) cell('IMDb', N.fmt.num(isc, 1) + (ivo > 0 ? ' (' + N.fmt.num(ivo) + ')' : ''));
      if (isSeries && air.air_status) {
        var as = air.air_status;
        if (as === 'Continuing') cell(N.t('status'), N.t('airContinuing')); else if (as === 'Ended') cell(N.t('status'), N.t('airEnded')); else cell(N.t('status'), as, !N.FA.test(as));
      }
      cell(N.t('nextEp'), N.fmt.nextDate(nextD));
      if (grid.firstChild && ser) side.appendChild(grid); // year and age rating are on the first screen already
      else if (grid.firstChild) { infoEl.appendChild(el('div', 'sec-h', N.t('info'))); infoEl.appendChild(grid); dsecs.appendChild(infoEl); }

      /* ---------- navigation ---------- */
      function xNav(dir, cur) {
        var r = -1, i = -1, k;
        for (k = 0; k < xRows.length && r < 0; k++) { var ix = xRows[k].cs.indexOf(cur); if (ix >= 0) { r = k; i = ix; } }
        if (r < 0) return false;
        if (dir === 'left' || dir === 'right') { var ni = i + ui.step(dir); if (ni < 0) { N.rail.enter(); return true; } if (!xRows[r].cs[ni]) ui.bump(cur, dir); return xRows[r].cs[ni] || true; }
        if (dir === 'down') {
          var nx = xRows[r + 1];
          if (nx) { return nx.cs[Math.min(nx.mem, nx.cs.length - 1)] || true; }
          setTy(maxTy()); return true;
        }
        if (dir === 'up') {
          if (r === 0) { setX(false); return playB; }
          var pv = xRows[r - 1];
          return pv.cs[Math.min(pv.mem, pv.cs.length - 1)] || true;
        }
        return true;
      }
      dsecs.onnav = xNav;
      btns.onnav = function (dir, cur) {
        if (dir === 'down') {
          if (ser) { flush(); return curEp(); }
          var r0 = xRows[0]; if (r0) { return r0.cs[Math.min(r0.mem, r0.cs.length - 1)] || true; }
          if (infoEl.parentNode) infoMode(true);
          return true;
        }
        if (dir === 'up') { if (root.classList.contains('info')) infoMode(false); return true; }
        // left/right stay inside the button row (spatial search would reach the off-screen section cards); past the start edge opens the rail
        var bs = btns.children, bx = -1; for (var k = 0; k < bs.length; k++) if (bs[k] === cur || bs[k].contains(cur)) bx = k;
        if (bx < 0) return false;
        var ni = bx + ui.step(dir);
        if (ni >= bs.length) return true;
        if (ni < 0) { N.rail.enter(); return true; }
        return bs[ni];
      };
      function heroFocus() { setX(false); }
      playB.onfocus2 = heroFocus; if (rsB) rsB.onfocus2 = heroFocus; if (wlB) wlB.onfocus2 = heroFocus;
      current.back = function () {
        if (xOn) { setX(false); N.nav.focus(playB, true); return true; }
        if (root.classList.contains('info')) { infoMode(false); return true; }
        return false;
      };
      // back from the player: show the new position; focus returns to the button it left, or to the episode that was playing
      current.onPlayerClosed = function () {
        var onEp = eps.indexOf(lastFocus) >= 0, pi = N.player.index;
        pickStart(); paintStart();
        if (ser) { var g = groupOf(pi); epMem[g] = Math.max(0, groups[g].ix.indexOf(pi)); showGroup(g, true); }
        var t = onEp ? curEp() : lastFocus;
        N.nav.focus(t && t.offsetWidth > 0 ? t : playB, true);
      };
      // back from an actor's titles: that actor again
      N.nav.focus((restore && cast[restore.cast]) || playB, true);
      if (params.autoplay) {
        params.autoplay = 0; // once: coming Back to this page must not start the video again
        if (items.length) play(startIdx, true); else noStream();
      }
    }
    var current = { focusState: function () { var c = N.nav.cur; return c && c._i >= 0 && root.contains(c) ? { cast: c._i } : null; }, destroy: function () { dead = true; clearTimeout(swT); } };
    load();
    return current;
  };
})();
