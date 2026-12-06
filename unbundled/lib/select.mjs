// Every <select> opens the app's own menu (lib/menu.mjs), not the system's
// popup, so all dropdowns look and behave alike: same rows, same check mark,
// same keys. The <select> stays in the page, so its value, its change event
// and every view's code are untouched; only the press that would open the
// system popup is taken. Arrow keys on a closed select still step its value.
import { showMenu } from './menu.mjs';

function open(sel) {
  const items = [];
  for (const node of sel.children) {
    // a group shows its name as a heading: its options' labels are often the rest of a longer name ("Preop size" › "Unit"), which alone
    // cannot be told apart (owner, 5 Dec 2026: "??? what are they")
    if (node.tagName === 'OPTGROUP') {
      if (node.label) items.push({ heading: node.label }); else if (items.length) items.push('-');
      for (const o of node.children) items.push(item(sel, o, node.label));
    } else if (node.tagName === 'OPTION' && !node.hidden) items.push(item(sel, node));
  }
  const m = showMenu(sel, items, { focusChecked: true });
  // a long list can be searched, by an option's name or its group's
  if (m && sel.options.length > 12) import('./menu-search.mjs').then(({ addSearch }) => { if (m.isConnected && m.searchChoices) addSearch(m, 'Search'); });
}

function item(sel, o, group = '') {
  return { label: o.textContent.trim() || '—', searchable: true, ...(group ? { find: group } : {}), checked: o.selected, disabled: o.disabled, font: sel.hasAttribute('data-font-list') ? o.value : '',
    run: () => {
      if (sel.value === o.value) return;
      sel.value = o.value;
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    } };
}

const plain = sel => sel && !sel.disabled && !sel.multiple && !(sel.size > 1);

if (typeof document !== 'undefined') {
  document.addEventListener('mousedown', e => {
    const sel = e.target.closest?.('select');
    if (e.button !== 0 || !plain(sel)) return;
    e.preventDefault(); sel.focus({ preventScroll: true }); open(sel);
  }, true);
  document.addEventListener('keydown', e => {
    const sel = e.target;
    if (sel?.tagName !== 'SELECT' || !plain(sel)) return;
    if (e.key === ' ' || e.key === 'Enter' || (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp'))) {
      e.preventDefault(); e.stopPropagation(); open(sel);
    }
  }, true);
}
