import { printPresets, PALETTES, validColors } from './output-appearance.mjs';
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { addSearch } from './menu-search.mjs';
import { lib_icons$icon as icon } from "../boot.mjs";
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_ui_components$formField as formField, lib_ui_components$disclosure as disclosure } from "../boot.mjs";

export function printSettings(a = {}, styles = [], kind = 'chart', open = false, width = true, separatePicker = false) {
  const presets = separatePicker ? [] : printPresets(styles, kind);
  const field = (key, name, items, selected) => formField(name, `<select data-print-choice="${key}">${items.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(selected ?? '') ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`);
  const names = [...new Set([...presets.map(p => p.preset), ...(a.preset ? [a.preset] : [])])];
  const values = (items, selected, unit) => [['', 'Automatic'], ...[...new Set([...items, ...(selected ? [selected] : [])])].sort((x, y) => x - y).map(v => [v, `${v} ${unit}`])];
  return disclosure({ id: 'output-print-settings', title: separatePicker ? 'Type, color and width' : 'Publication appearance', open, body: [
    separatePicker ? '' : field('preset', 'Typography preset', [['', 'House style'], ...names.map(x => [x, x])], a.preset),
    field('palette', kind === 'chart' ? 'Color palette' : 'Header color', [['', 'Preset colors'], ...Object.entries(PALETTES).map(([id, p]) => [id, p.name]), ['custom', 'Custom']], a.customColors ? 'custom' : a.palette),
    a.customColors ? formField(kind === 'chart' ? 'Series colors (hex, in order)' : 'Header accent (hex)', `<input data-print-colors value="${esc((kind === 'chart' ? a.customColors : a.customColors.slice(0, 1)).join(', '))}" spellcheck="false">`) : '',
    field('point', 'Type size', values([6.5, 7, 8, 9, 10, 11, 12, 14], a.point, 'pt'), a.point),
    width ? field('width', 'Print width', values([3.35, 5, 6.89, 7.5, 9], a.width, 'in'), a.width) : '',
  ].join('') });
}

export function wirePrintSettings(el, current, styles, kind, changed) {
  const colors = el.querySelector('[data-print-colors]');
  if (colors) {
    colors.oninput = () => colors.setCustomValidity('');
    colors.onchange = () => {
      const values = colors.value.trim().split(/[\s,]+/);
      if (!validColors(values) || (kind === 'table' && values.length !== 1)) {
        colors.setCustomValidity(kind === 'table' ? 'Enter one hex color, such as #24598a.' : 'Enter 1 to 12 hex colors, such as #24598a, #d55e00.');
        colors.reportValidity();
        return;
      }
      changed({ ...current, customColors: kind === 'table' ? [values[0], ...current.customColors.slice(1)] : values });
    };
  }
  for (const field of el.querySelectorAll('[data-print-choice]')) field.onchange = () => {
    const key = field.dataset.printChoice, val = field.value;
    let a = { ...current };
    if (key === 'preset') {
      const presets = printPresets(styles, kind);
      a = presetAppearance(current, presets.find(p => p.preset === val), presets) || {};
    } else if (key === 'palette') {
      if (val === 'custom') a.customColors ||= [...(PALETTES[a.palette]?.colors || a.colors || PALETTES.blue.colors)];
      else delete a.customColors;
      if (val && val !== 'custom') a.palette = val;
      else delete a.palette;
    } else if (!val) delete a[key];
    else a[key] = Number(val);
    changed(Object.keys(a).length ? a : undefined);
  };
}

function presetAppearance(current, next, presets) {
  const { palette, width, customColors } = current || {};
  const previous = presets.find(p => p.preset === current?.preset);
  const appearance = { ...next, ...(palette && { palette }), ...(customColors && { customColors }) };
  if (width && width !== previous?.width) appearance.width = width;
  return Object.keys(appearance).length ? appearance : undefined;
}

export function appearanceForKind(current, styles, before, after) {
  if (!current?.preset || before === after) return current;
  const previous = printPresets(styles, before), old = previous.find(p => p.preset === current.preset);
  const next = printPresets(styles, after).find(p => p.preset === current.preset);
  if (!old || !next) return current;
  const appearance = presetAppearance(current, next, previous);
  if (current.point && current.point !== old.point) appearance.point = current.point;
  return appearance;
}

const widthLabel = width => `${Number((width * 25.4).toFixed(1))} mm`;
const facts = a => [a.font, a.point && `${a.point} pt`, a.width && widthLabel(a.width), a.line && `${a.line} pt lines`].filter(Boolean).join(', ');

/** The style switch stays with the plotted data, including when the settings column is closed. */
export function journalStyleField(current) {
  const a = current || {}, name = a.preset || 'House style';
  const colors = a.customColors || PALETTES[a.palette]?.colors || a.colors || [];
  const chips = (validColors(colors) ? colors.slice(0, 5) : []).map(color => `<i style="background:${color}"></i>`).join('');
  const control = `<span class="record-picker"><button type="button" data-journal-picker aria-haspopup="menu" aria-expanded="false" aria-label="Journal style, ${esc(name)}"><span>${esc(name)}</span>${icon('chevron-down')}</button></span>`;
  return `<div class="rv-journal-field">${formField('Journal style', control)}${current ? `<span class="rv-print-facts">${chips ? `<span class="rv-ink-sample" aria-hidden="true">${chips}</span>` : ''}${esc(facts(a))}</span>` : ''}</div>`;
}

export function wireJournalStyle(page, current, styles, kind, changed) {
  const button = page.querySelector('[data-journal-picker]');
  if (!button) return;
  button.onclick = async () => {
    const available = typeof styles === 'function' ? await styles().catch(() => []) : styles;
    if (!button.isConnected) return;
    const presets = printPresets(available, kind), named = current?.preset;
    if (named && !presets.some(p => p.preset === named)) presets.push(current);
    const option = p => ({ label: p.preset || 'House style', checked: (p.preset || '') === (named || ''), meta: facts(p), font: p.font,
      run: () => { changed(presetAppearance(current, p, presets)); requestAnimationFrame(() => page.ownerDocument.querySelector('[data-journal-picker]')?.focus({ preventScroll: true })); } });
    const items = [{ heading: 'Manuscript styles' }, option({}), ...presets.slice(0, 2).map(option)];
    if (presets.length > 2) items.push({ heading: 'Journals' }, ...presets.slice(2).sort((a, b) => a.preset.localeCompare(b.preset)).map(option));
    const menu = showMenu(button, items, { className: 'rv-journal-menu', minWidth: 330, matchWidth: false, pageSize: 8 });
    if (menu?.searchChoices) addSearch(menu, 'Find journal or style');
  };
}
