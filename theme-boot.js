// Runs before first paint so the window never flashes the wrong theme, and so
// the layout knows whether it owns the title bar. The CSP forbids inline
// script, so this is a file rather than a <script> body.
(function () {
  var root = document.documentElement;
  try {
    var v = localStorage.getItem('lykos.theme') || 'system';
    var legacy = { 'lykos-light': 'paper', 'claude-light': 'paper', 'vscode-light': 'paper',
      'lykos-dark': 'graphite', 'claude-dark': 'graphite', 'vscode-dark': 'graphite', nord: 'graphite' };
    v = legacy[v] || v;
    if (!['system', 'paper', 'graphite', 'lagoon', 'iris', 'apricot', 'sage', 'rose', 'midnight', 'ember', 'lavender', 'ocean', 'forest', 'plum', 'contrast'].includes(v)) v = 'system';
    if (v === 'system') {
      // the pair System follows: the palette last chosen for each mode (lib/theme.mjs paletteFor), else Paper and Graphite
      var dk = matchMedia('(prefers-color-scheme: dark)').matches, kept = localStorage.getItem(dk ? 'lykos.theme.dark' : 'lykos.theme.light');
      var of = dk ? ['graphite', 'lagoon', 'iris', 'midnight', 'ember', 'forest', 'plum', 'contrast'] : ['paper', 'apricot', 'sage', 'rose', 'lavender', 'ocean'];
      v = of.indexOf(kept) >= 0 ? kept : of[0];
    }
    root.setAttribute('data-theme', v);
  } catch (e) { root.setAttribute('data-theme', 'paper'); }

  // Text size and density (lib/display-prefs.mjs; plan v1 step 9): per machine, set before first paint like the theme. Standard and
  // Comfortable are the defaults and set no attribute.
  try {
    if (localStorage.getItem('lykos.textSize') === 'large') root.setAttribute('data-text-size', 'large');
    if (localStorage.getItem('lykos.density') === 'compact') root.setAttribute('data-density', 'compact');
  } catch (e) { /* storage refused: the defaults */ }

  // In the packaged app the window has no title bar and the traffic lights sit
  // over the sidebar, so the sidebar reserves room for them. Served over http
  // this is an ordinary browser tab, which must not gain a phantom gap.
  //
  // Tauri serves from tauri://localhost on macOS but http://tauri.localhost on
  // Windows, so the protocol alone is not the test; __TAURI_INTERNALS__ is
  // injected before this file runs and covers both.
  try {
    var packaged = typeof window.__TAURI_INTERNALS__ !== 'undefined' ||
      /^tauri:$/.test(location.protocol) ||
      /(^|\.)tauri\.localhost$/.test(location.hostname);
    // The overlay only exists on macOS; elsewhere the window keeps its own bar.
    if (packaged && /Mac/i.test(navigator.platform || navigator.userAgent))
      root.setAttribute('data-shell', 'desktop');
    // Full screen hides the window buttons: the title bar gives their room back (research-views.css, data-fullscreen).
    // The window is asked (core:window:default allows is_fullscreen); a refusal leaves the room kept, as before.
    var tauri = window.__TAURI_INTERNALS__;
    if (root.getAttribute('data-shell') === 'desktop' && tauri && tauri.invoke) {
      var full = function () {
        Promise.resolve(tauri.invoke('plugin:window|is_fullscreen', { label: (tauri.metadata && tauri.metadata.currentWindow && tauri.metadata.currentWindow.label) || 'main' }))
          .then(function (on) { root.toggleAttribute('data-fullscreen', on === true); }, function () {});
      };
      // the window's own resize event (a full-screen change resizes it); the page's is left to the bar engine
      if (tauri.transformCallback) Promise.resolve(tauri.invoke('plugin:event|listen', { event: 'tauri://resize', target: { kind: 'Any' }, handler: tauri.transformCallback(full) })).catch(function () {});
      full();
    }
  } catch (e) { /* an ordinary browser tab */ }
})();
