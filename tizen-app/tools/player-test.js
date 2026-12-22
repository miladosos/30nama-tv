// Headless playback tests for CI: a fake 30nama API and a fake AVPlay with a controllable clock, so no account or network is needed.
// Usage: node tizen-app/tools/player-test.js [baseUrl] [group...]   (groups: resume errors autoplay subs seek marks pages home; default all, side by side)
//        (dev server already running; needs `playwright`, or `playwright-core` + Chrome)
var pw, launch = {};
try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); launch.channel = 'chrome'; }
var BASE = process.argv[2] || 'http://localhost:8080/', SHOTS = process.env.SHOTS;
var bad = 0, obs = [], resume = null, down = false, updAt = null, many = 0, cwList = [], hostsUsed = [];
function check(name, ok, got) { if (!ok) bad++; console.log((ok ? 'ok    ' : 'FAIL  ') + name + (ok ? '' : '  got ' + JSON.stringify(got))); }
function mk(id, t) { return { id: id, title: { english: t }, options: { is_series: 1 }, info: { year: 2020 }, image: {}, air: {}, cast: [{ name: 'Some Actor', as: 'X' }] }; }
var show = mk(7, 'Test Show');
function ep(n) {
  return { info: { file_id: 100 + n, post_id: 7, season: n > 2 ? 2 : 1, episode: n > 2 ? n - 2 : n }, options: { token: 't', end: 6900 },
    file: { m3u8: [{ label: '2160p', 'default': 'https://x.test/' + n + '-2160.m3u8' }, { label: 'Auto', 'default': 'https://x.test/' + n + '-auto.m3u8' }], subtitle: { fa: 'https://x.test/' + n + '.vtt', en: 'https://x.test/bad.vtt' } } };
}
function api(name, q) {
  var page = +q.page || 1, i, a = [];
  if (name === 'test') return { platform: 'WebTV' };
  if (name === 'user') return { user_name: 'u', user_id: 1, user_session: 'tok' };
  if (name === 'home_stream') return { hero_header: { posts: [show] }, movies: { posts: [mk(8, 'Other')] } };
  if (name === 'single') return Object.assign({}, show, { note: { update: updAt ? [{ title: 'اضافه شدن قسمت جدید', date: { g: updAt } }] : null } });
  if (name === 'stream') return { hls: many ? Array.from({ length: many }, function (_, i) { var e = ep(1); e.info = { file_id: 101 + i, post_id: 7, season: 1, episode: i + 1 }; return e; }) : [ep(1), ep(2), ep(3)], continue_watching: resume };
  if (name === 'user_mylist') return { watchlist: { post: [7] } };
  if (name === 'user_list') return { posts: [show], pages: 1, total: 1 };
  if (name === 'continue_watching') return { posts: cwList };
  if (name === 'search') { for (i = 0; i < 24; i++) a.push(mk(page * 1000 + i, 'R' + i)); return { posts: a, page: page, pages: 2, total: 48 }; }
  return {};
}
// no group given: one process per group, at the same time (each has its own browser and fake server state)
var ALL = ['resume', 'errors', 'autoplay', 'subs', 'seek', 'marks', 'pages', 'home'], groups = process.argv.slice(3);
if (!groups.length) {
  var cp = require('child_process'), left = ALL.length, failed = 0;
  ALL.forEach(function (g) {
    cp.execFile(process.execPath, [__filename, BASE, g], { timeout: 120000 }, function (e, out, err) {
      console.log('[' + g + ']\n' + out + err); if (e) failed++;
      if (!--left) { console.log(failed ? failed + ' group(s) failed' : 'all player tests passed'); process.exit(failed ? 1 : 0); }
    });
  });
} else (async function () {
  function group(n) { return groups.indexOf(n) >= 0; }
  var b = await pw.chromium.launch(launch), p;
  async function fresh(store) {
    if (p) await p.context().close();
    p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); obs = []; down = false; hostsUsed = [];
    p.on('pageerror', function (e) { check('no script errors', false, e.message); });
    await p.route('**/*', function (r) {
      var u = new URL(r.request().url()), t = u.href;
      if (t.indexOf(BASE) === 0) { if (u.pathname !== '/proxy') return r.continue(); t = u.searchParams.get('url'); }
      var m = /\/action\/(\w+)/.exec(t), q = Object.fromEntries(new URLSearchParams(r.request().postData() || ''));
      if (m) {
        if (down && /a\.test/.test(t)) return r.abort();
        if (m[1] !== 'test') hostsUsed.push(new URL(t).host);
        if (m[1] === 'observer') obs.push(q);
        // b.test answers the probe late, so a.test is picked first
        return new Promise(function (ok) { setTimeout(ok, /a\.test/.test(t) ? 0 : 150); }).then(function () { return r.fulfill({ json: { success: true, result: api(m[1], q) } }); });
      }
      if (/sdk-endpoint/.test(t)) return r.fulfill({ json: [{ host: 'https://a.test/api/v2' }, { host: 'https://b.test/api/v2' }] });
      if (/bad\.vtt/.test(t)) return r.fulfill({ status: 403, body: 'denied' });
      if (/\.vtt/.test(t)) return r.fulfill({ body: 'WEBVTT\n\n00:01.000 --> 00:09.000\nA\n\n00:02.000 --> 00:04.000\nB\n' });
      return r.fulfill({ status: 404, body: '' });
    });
    await p.addInitScript(function (s) {
      localStorage.setItem('n30.session', JSON.stringify({ token: 'tok', user: { user_name: 'u', user_id: 1 } }));
      if (!localStorage.getItem('n30.lang')) localStorage.setItem('n30.lang', '"en"');
      for (var k in s) localStorage.setItem('n30.' + k, JSON.stringify(s[k]));
      var T = window.T = { opened: [], seeks: [], audio: [], saver: [], fail: null, dur: 7200, L: null };
      window.webapis = {
        appcommon: { AppCommonScreenSaverState: { SCREEN_SAVER_ON: 1, SCREEN_SAVER_OFF: 0 }, setScreenSaver: function (v) { T.saver.push(v); } },
        avplay: {
          open: function (u) { T.opened.push(u.split('/').pop()); }, close: function () {}, stop: function () {}, play: function () {}, pause: function () {}, setDisplayRect: function () {}, setDisplayMethod: function () {},
          setListener: function (l) { T.L = l; }, prepareAsync: function (ok, no) { var u = T.opened[T.opened.length - 1]; setTimeout(function () { if (T.fail && T.fail.test(u)) no('PLAYER_ERROR_CONNECTION_FAILED'); else ok(); }, 30); },
          getDuration: function () { return T.dur * 1000; }, seekTo: function (ms) { T.seeks.push(ms / 1000); }, setSelectTrack: function (t, i) { T.audio.push(i); }, suspend: function () {}, restore: function () {},
          getTotalTrackInfo: function () { return [{ type: 'AUDIO', index: 1, extra_info: '{"language":"eng"}' }, { type: 'AUDIO', index: 2, extra_info: '{"language":"per"}' }]; }
        }
      };
    }, store || {});
    await p.goto(BASE); await p.waitForSelector('.screen.home .hero-ui', { timeout: 15000 });
    if (SHOTS) await p.addStyleTag({ content: '#splash,#avplayObj{visibility:hidden}' }); await p.waitForTimeout(300);
  }
  function ev(f, a) { return p.evaluate(f, a); }
  function wait(ms) { return p.waitForTimeout(ms); }
  async function details(o) { await ev(function (o) { N.go('details', Object.assign({ id: 7 }, o)); }, o || {}); await p.waitForSelector('.d-btns .btn', { state: 'attached' }); await wait(100); }
  async function ok() { await p.keyboard.press('Enter'); await wait(250); }
  async function clock(s) { await ev(function (s) { T.L.oncurrentplaytime(s * 1000); N.player.tick(); }, s); }
  async function close() { await ev(function () { N.player.close(); }); await wait(100); }
  function T() { return ev(function () { return { open: N.player.open, idx: N.player.index, opened: T.opened, seeks: T.seeks, audio: T.audio, saver: T.saver, failed: document.getElementById('player').classList.contains('failed') }; }); }
  function btn() { return ev(function () { return document.querySelector('.d-btns .btn span').textContent; }); }
  async function hold(key, ms) { var t = Date.now(); while (Date.now() - t < ms) { await p.keyboard.down(key); await wait(80); } await p.keyboard.up(key); }
  var t, x;

  // resume
  if (group('resume')) {
  resume = { file_id: 101, time: 600, duration: 7200 };
  await fresh(); await details(); await ok(); await clock(2400); await close(); await ok(); t = await T();
  check('Resume after closing continues from the new position', t.seeks[1] === 2400, t.seeks);
  check('screensaver off while playing, on after closing', t.saver.join() === '0,1,0', t.saver);
  await clock(6950); await close();
  check('finished episode: button offers the next one', await btn() === 'Next episode', await btn());
  await ok(); t = await T(); check('... and plays it from the start', t.idx === 1 && t.seeks.length === 2, t);
  await close(); x = await ev(function () { return document.querySelectorAll('.eps-w .wd').length; }); check('watched mark on the finished episode', x === 1, x);
  if (SHOTS) { await wait(700); await p.screenshot({ path: SHOTS + '/details.png' }); }

  }
  // errors
  if (group('errors')) {
  resume = { file_id: 101, time: 600, duration: 7200 };
  await fresh(); await ev(function () { N.config.heartbeatMs = 300; T.fail = /2160/; }); await details(); await ok(); await wait(300); t = await T();
  check('failed fixed quality falls back to Auto at the same position', t.opened.join() === '1-2160.m3u8,1-auto.m3u8' && t.seeks.join() === '600' && !t.failed, t);
  await fresh(); await ev(function () { N.config.heartbeatMs = 300; T.fail = /./; }); await details(); await ok(); await wait(900); t = await T();
  check('both fail: message shown, player stays open', t.failed && t.open, t);
  check('no progress is reported for a failed stream', obs.length === 0, obs);
  if (SHOTS) await p.screenshot({ path: SHOTS + '/error.png' });
  await ev(function () { T.fail = null; }); await ok(); t = await T(); check('OK retries at the saved position', !t.failed && t.seeks.join() === '600', t);

  }
  // autoplay
  if (group('autoplay')) {
  resume = null;
  await fresh({ autoplay: false }); await details(); await ok(); await ev(function () { T.L.onstreamcompleted(); }); await wait(200); t = await T();
  check('autoplay off: the next episode does not start', !t.open && await btn() === 'Next episode', t);
  await fresh(); await details(); await ok(); await ev(function () { T.L.onstreamcompleted(); }); await wait(200); t = await T(); check('autoplay on: it does', t.open && t.idx === 1, t);
  await fresh(); await details({ autoplay: 1 }); await wait(300); await close(); await ev(function () { N.go('search', { q: 'some actor' }); }); await p.waitForSelector('.rgrid .card'); await wait(300);
  await ev(function () { N.onBack(); }); await wait(900); t = await T(); check('Back to Details does not start the video again', !t.open, t);

  }
  // subtitles, audio, per-series memory
  if (group('subs')) {
  await fresh({ sub: 'fa' }); await details(); await ok(); await wait(200); await clock(3);
  x = await ev(function () { return document.getElementById('subtitle').textContent; }); check('overlapping subtitle lines are both shown', x === 'A\nB', x);
  await ev(function () { N.player.setSub('en'); }); await wait(200);
  x = await ev(function () { return [document.getElementById('toast').textContent, Object.keys(N.player.subCache).length]; }); check('failed subtitle: message, not cached', x[0] === 'Subtitle failed' && x[1] === 1, x);
  await p.keyboard.press('ArrowUp'); await ev(function () { N.player.btns[1].onclick(); var r = document.querySelectorAll('#pop .chk'); r[r.length - 1].onclick(); N.player.btns[0].onclick(); document.querySelector('#pop .chk').onclick(); });
  await close(); await ok(); t = await T(); x = await ev(function () { return [N.player.subLang, N.store.get('sub')]; });
  check('series keeps its audio track', t.audio.join() === '2,2', t.audio);
  check('series keeps its subtitle choice, Settings default untouched', x.join() === 'off,fa', x);

  }
  // hold to seek
  if (group('seek')) {
  await fresh(); await details(); await ok(); await p.keyboard.press('ArrowRight'); await wait(900); t = await T(); check('one press = 10 s', t.seeks.join() === '10', t.seeks);
  await ev(function () { window.S = []; var f = N.player.seekBy; N.player.seekBy = function (s, q) { S.push(s); f(s, q); }; });
  await hold('ArrowRight', 9500); if (SHOTS) await p.screenshot({ path: SHOTS + '/seek.png' });
  x = await ev(function () { return S.filter(function (v, i) { return v !== S[i - 1]; }); }); check('holding: 10, 30, 60, 300', x.join() === '10,30,60,300', x);
  await wait(900); await ev(function () { S.length = 0; T.dur = 1800; }); await close(); await ok(); await hold('ArrowLeft', 200); await hold('ArrowRight', 9000);
  x = await ev(function () { return Math.max.apply(null, S); }); check('under an hour the step stops at 60 s', x === 60, x);
  await wait(900); t = await T(); x = t.seeks[t.seeks.length - 1]; check('a long hold stops before the end', x <= 1795 && t.idx === 0, x);

  }
  // watched menu
  if (group('marks')) {
  await fresh(); await details(); await ev(function () { N.nav.focus(document.querySelectorAll('.epr')[1], true); }); await hold('Enter', 800); await wait(300);
  x = await ev(function () { return document.querySelectorAll('.cmenu .btn').length; }); check('hold OK on an episode opens the menu', x === 2, x);
  await p.keyboard.press('ArrowDown'); await ok(); await wait(300); x = [await ev(function () { return document.querySelectorAll('.eps-w .wd').length; }), await btn()]; check('mark all up to here', x.join() === '2,Next episode', x);

  }
  // series page: moving between the two columns, number grid; Home opening on the last watched title
  if (group('pages')) {
  async function keys(s) { for (var c of s) { await p.keyboard.press({ L: 'ArrowLeft', R: 'ArrowRight', U: 'ArrowUp', D: 'ArrowDown' }[c]); await wait(60); } await wait(300); }
  function cur() { return ev(function () { var c = N.nav.cur; return c ? c.className.split(' ')[0] + ':' + ((c.querySelector('.no, .tab, .ct, span') || c).textContent) : ''; }); }
  async function path(name, s, want) { await keys(s); var g = await cur(); check(name, g === want, g); }
  await fresh(); await details();
  await path('Right past the buttons goes to the episodes', 'RRR', 'epr:1'); await path('Down moves along the list', 'D', 'epr:2');
  await path('Down past the last episode goes to the cast', 'D', 'card:SA'); await path('Up returns to that episode', 'U', 'epr:2');
  await path('Up past the first goes to the season', 'UU', 'pill:Season 1'); await path('the next season opens', 'RD', 'epr:1');
  x = await ev(function () { return document.querySelectorAll('.epr').length; }); check('... with its own episodes', x === 1, x);
  await path('Left returns to Play', 'L', 'btn:Play');
  many = 120; await fresh({ lang: 'fa' }); await details(); x = await ev(function () { return [document.querySelectorAll('.epc').length, document.querySelectorAll('.tabs .pill').length]; });
  check('a long season is a number grid, 50 a page', x.join() === '50,3', x);
  await path('fa: Left goes to the grid', 'LL', 'epc:1'); await path('... and along it, Down is one line', 'LD', 'epc:12');
  await path('Right at the line start returns to Play', 'RR', 'btn:پخش');
  many = 45; resume = { file_id: 140, time: 600, duration: 7200 }; await fresh(); await details(); await path('the grid opens at the episode in progress', 'RRRR', 'epc:40');
  await path('Down to a shorter last line', 'D', 'epc:45'); many = 0; resume = null;
  cwList = [Object.assign(mk(9, 'Half Seen'), { data: { season: 1, episode: 4, time: 600, progress: 50 } })];
  await fresh(); x = await ev(function () { return [document.querySelector('.bb-title').textContent, document.querySelector('.hero-ui .btn span').textContent, document.querySelector('.hrow').getBoundingClientRect().bottom <= 1080]; });
  check('Home opens on the title watched last, its row in full view', x.join() === 'Half Seen,Resume,true', x);
  await path('Down goes to Continue Watching', 'D', 'card:Half Seen'); x = await ev(function () { return document.querySelector('.hpage').getBoundingClientRect().top; }); check('... without scrolling', x === 0, x);
  cwList = [];

  }
  // new episodes row
  if (group('home')) {
  updAt = new Date(Date.now() - 864e5).toISOString().slice(0, 19).replace('T', ' ');
  await fresh(); await wait(900); x = await ev(function () { return [].map.call(document.querySelectorAll('.hrow-h'), function (e) { return e.textContent; }); });
  check('Home shows the new episodes row', x[0] === 'New episodes for you', x);
  if (SHOTS) { await p.keyboard.press('ArrowDown'); await wait(700); await p.screenshot({ path: SHOTS + '/home.png' }); }
  await ev(function () { N.hist.caughtUp(7); N.go('home', {}, { reset: true }); }); await wait(1200); x = await ev(function () { return document.querySelector('.hrow-h').textContent; }); check('... until the newest one is watched', x !== 'New episodes for you', x);

  // search pages, host failover
  await ev(function () { N.go('search', { q: 'love' }); }); await wait(1200); x = await ev(function () { return document.querySelectorAll('.rgrid .card').length; });
  await ev(function () { N.nav.focus(document.querySelectorAll('.rgrid .card')[20]); }); await wait(500); t = await ev(function () { return document.querySelectorAll('.rgrid .card').length; }); check('search loads the next page', x === 24 && t === 48, [x, t]);
  down = true; x = await ev(function () { return N.api.get('menu').then(function () { return N.api.host; }, function (e) { return 'error ' + e.message; }); }); check('a dead API host is replaced mid-session', x === 'https://b.test/api/v2', x);

  }
  await b.close(); if (bad) console.log(bad + ' failed'); process.exit(bad ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
