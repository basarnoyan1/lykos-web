// The site's file cache (sw.js) answers a page from the build it holds until a page asks it to take a newer one. The app's page asks
// (lib/offline-cache.mjs); the tool pages (cite.html, query.html, comments.html) load this, so a browser that had opened the app does not keep a tool
// page's old code after every publish. The page asks for the newest worker and moves onto it with one reload, as the app's page does:
// at any time while its <main> says it holds nothing (data-empty); and while it has only just loaded (TAKE_MS, and not while a field has
// the keyboard) when <main> says the page keeps its state across a reload (data-kept: the query visualizer writes its query at pagehide
// and restores it). An open manuscript (cite.html keeps none) is never lost to a reload; later in a visit the next load takes the build.
// Before 17 Nov 2026 only an empty page asked, and the visualizer, which restores its last query, never was one: Safari kept the build
// of 8 Nov through every later publish, and the pages it took from the network drew beside that build's stylesheet.
(function () {
  var sw = navigator.serviceWorker;
  if (!sw || !sw.controller) return;
  var TAKE_MS = 8000;
  var may = function () {
    var body = document.querySelector('main');
    if (!body || body.hasAttribute('data-empty')) return true;
    var field = document.activeElement;
    return body.hasAttribute('data-kept') && performance.now() < TAKE_MS && !(field && field.matches && field.matches('input, textarea, select, [contenteditable]'));
  };
  // The page's own script marks <main> data-ready when it has run. A page whose script never ran (its modules failed to link: the old
  // build's worker answered them from its cache beside this build's page, Safari, 6 Dec 2026) holds nothing and can only gain by a reload.
  var loaded = false;
  var broken = function () { var body = document.querySelector('main'); return loaded && !!body && !body.hasAttribute('data-ready'); };
  var asked = false, reloading = false;
  var reload = function () { if (reloading) return; reloading = true; location.reload(); };
  // Any tab may move the site onto a newer worker (the app's page asks too): a page that may reload, or a broken one, follows it. Before
  // 6 Dec 2026 only the page that had asked listened, so a tool page beside an open app tab stayed on the failed modules.
  sw.addEventListener('controllerchange', function () { if (asked || may() || broken()) reload(); });
  var take = function (worker) {
    if (asked || !(may() || broken())) return;
    asked = true;
    worker.postMessage('take');
  };
  var registration = null;
  // once the page has loaded: a broken page takes a waiting worker, or with none, reloads once in a minute (a module that failed on the
  // network loads again; the guard stops a page that fails every time from reloading for ever)
  if (typeof addEventListener === 'function') addEventListener('load', function () {
    setTimeout(function () {
      loaded = true;
      if (!broken()) return;
      if (registration && registration.waiting) { take(registration.waiting); return; }
      var key = 'lykos.fresh.retry:' + location.pathname, last = 0;
      try { last = Number(sessionStorage.getItem(key)) || 0; } catch (e) {}
      if (Date.now() - last < 60000) return;
      try { sessionStorage.setItem(key, String(Date.now())); } catch (e) {}
      reload();
    }, 1500);
  });
  sw.getRegistration().then(function (reg) {
    if (!reg) return;
    registration = reg;
    if (reg.waiting) { take(reg.waiting); return; }
    reg.addEventListener('updatefound', function () {
      var worker = reg.installing;
      if (worker) worker.addEventListener('statechange', function () { if (worker.state === 'installed') take(worker); });
    });
    reg.update().catch(function () {});
  });
})();
