// The loading splash (plan v1, "Start splash"): while a project opens, the app's icon, its name and a bar that moves with the open's steps
// (settings read, project read, first page drawn: the marks app.mjs sets). It is drawn only when the open is still running after a
// quarter second, so a fast open never shows it; it shows the window then (lib/app-menu.mjs windowMode).
import { lib_text$esc as esc } from "../boot.mjs";

const STEPS = ['lykos:prepared', 'lykos:project', 'lykos:first-view'];
const reached = () => STEPS.filter(n => performance.getEntriesByName(n).length).length;

/** Shows the splash for the project `name` unless the first page is already drawn; `show` makes the window visible. */
export function showLoadSplash({ name = '', show = () => {} } = {}) {
  if (document.querySelector('.load-splash')) return;
  // it goes once the first page is drawn, or when the open ends elsewhere: on the start screen (no project after all) or in a dialog (it failed)
  const over = () => reached() === STEPS.length || document.querySelector('body > .start, dialog[open]');
  if (over()) return;
  const el = document.createElement('div');
  el.className = 'load-splash';
  el.setAttribute('role', 'status');
  el.setAttribute('data-tauri-drag-region', '');
  el.innerHTML = `<div class="load-splash-card">
    <img class="load-splash-icon" src="./assets/app/icon.svg" alt="" width="72" height="72" draggable="false">
    <div class="start-title">Lykos</div>
    <div class="load-splash-what">${esc(name ? `Opening ${name}` : 'Opening project')}</div>
    <progress class="load-splash-meter" aria-label="Opening" max="${STEPS.length}" value="0"></progress></div>`;
  document.body.append(el);
  const meter = el.querySelector('progress');
  const move = () => {
    const n = reached();
    meter.value = Math.max(0.25, n);
    if (over()) { clearInterval(timer); el.remove(); }
  };
  const timer = setInterval(move, 50);
  move();
  if (el.isConnected) show();
}
