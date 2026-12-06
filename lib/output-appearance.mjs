// A portable print preset travels with the output. A shared report can reproduce
// its journal typography and colours even when the original add-on is unavailable.
import { PRESETS, DEFAULT_ACTIVE } from './figure-presets.mjs';
import { figureTokens } from './figure-style.mjs';

export const PALETTES = {
  blue: { name: 'Blue', colors: ['#24598a', '#62a4cf', '#26384a', '#8d718c', '#57746b'], fill: '#c8daeb' },
  accessible: { name: 'Colorblind-friendly', colors: ['#0072b2', '#d55e00', '#009e73', '#cc79a7', '#e69f00', '#56b4e9'], fill: '#c4dfed' },
  gray: { name: 'Grayscale', colors: ['#262626', '#595959', '#8c8c8c', '#bfbfbf', '#e6e6e6'], fill: '#dedede' },
};
const FONTS = ['Arial', 'Times New Roman', 'Helvetica'];
const hex = v => typeof v === 'string' && /^#[a-f\d]{6}$/i.test(v);

export const validColors = colors => Array.isArray(colors) && colors.length > 0 && colors.length <= 12 && colors.every(hex);

export function validAppearance(a) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return false;
  if (!Object.keys(a).every(k => ['preset', 'font', 'point', 'colors', 'customColors', 'palette', 'width', 'line'].includes(k))) return false;
  return (a.preset == null || (typeof a.preset === 'string' && a.preset.length <= 120))
    && (a.font == null || FONTS.includes(a.font))
    && (a.point == null || Number.isFinite(a.point) && a.point >= 5 && a.point <= 18)
    && (a.colors == null || validColors(a.colors))
    && (a.customColors == null || validColors(a.customColors))
    && (a.palette == null || Object.hasOwn(PALETTES, a.palette))
    && (a.line == null || Number.isFinite(a.line) && a.line >= 0.1 && a.line <= 4)
    && (a.width == null || Number.isFinite(a.width) && a.width >= 1 && a.width <= 16);
}

// Named journal presets use the publication's declared series, type size and font
// class. Portable system faces substitute for the publisher's licensed fonts.
export function printPresets(styles = [], kind) {
  const presets = [{ preset: 'Serif manuscript', font: 'Times New Roman', point: 10 }, { preset: 'Sans serif manuscript', font: 'Arial', point: 9 }];
  for (const j of styles) {
    const figure = kind === 'chart' ? j.figure : null;
    const stack = figure ? j.vars?.[figure.face || 'sans'] : j.vars?.['body-font'];
    if (!stack) continue;
    const serif = !/sans-serif|Helvetica|Arial/i.test(stack);
    const p = { preset: j.label, font: serif ? 'Times New Roman' : 'Helvetica', point: figure?.size || Math.max(6, Math.min(14, (parseFloat(j.vars.table) || 12) * 0.75)) };
    const page = j.page, columns = Number(j.columns), margin = page?.margin;
    const bodyWidth = page?.width - (margin?.[1] || 0) - (margin?.[3] || 0);
    const width = figure?.chart?.widths?.column / 72 || (columns >= 1 ? (bodyWidth - (columns - 1) * (j.gap || 0)) / columns / 96 : 0);
    if (width >= 1 && width <= 16) p.width = Math.round(width * 1000) / 1000;
    if (figure?.line >= 0.1 && figure.line <= 4) p.line = figure.line;
    p.point = Math.round(p.point * 100) / 100;
    const colors = figure?.chart?.series?.filter(hex) || (hex(j.vars.accent) ? [j.vars.accent] : []);
    if (colors.length) p.colors = colors.slice(0, 12);
    if (validAppearance(p)) presets.push(p);
  }
  return presets;
}

export function printProfile(a, cat) {
  const base = PRESETS[DEFAULT_ACTIVE], palette = a.customColors ? null : PALETTES[a.palette], colors = a.customColors || palette?.colors || a.colors || base.ramps.categorical;
  // Most manuscript styles provide one accent. Additional groups still need distinct marks.
  const categorical = !a.customColors && !palette && a.colors?.length === 1
    ? [...new Set([...colors, ...base.ramps.categorical.slice(1)])] : colors;
  const size = { ...base.size };
  if (a.point) for (const k of Object.keys(size)) if (typeof size[k] === 'number') size[k] = k === 'min' ? Math.min(a.point, size[k]) : a.point;
  const widthIn = a.width ? { single: a.width, double: a.width, portrait: a.width, landscape: a.width } : base.geometry.widthIn;
  return { ...base, id: 'output-print', size, screen: undefined, fonts: { ...base.fonts, stack: a.font || base.fonts.stack },
    line: a.line ? { ...base.line, axis: a.line, hair: a.line, ci: a.line, zero: a.line, box: a.line, arrow: a.line } : base.line,
    geometry: { ...base.geometry, widthIn }, colors: { ...base.colors, ...((a.customColors || palette || a.colors) && { mark: colors[0], bar: colors[0], fill: palette?.fill || base.colors.fill }) },
    ramps: { ...base.ramps, categorical: cat || categorical, sequential: a.customColors || palette || a.colors ? ['#ffffff', palette?.fill || '#eeeeee', colors[0]] : base.ramps.sequential } };
}

export function printTokens(profile) {
  return figureTokens({ profiles: [profile], active: profile.id }, { medium: 'export' });
}

export function tableAppearance(a) {
  if (!validAppearance(a)) return {};
  const color = a.customColors?.[0] || PALETTES[a.palette]?.fill || a.colors?.[0] || '#eeeeee';
  // Light headers keep black table text legible, including with a dark journal accent.
  const fill = color.slice(1).match(/../g).map(ch => Math.round(255 * 0.75 + parseInt(ch, 16) * 0.25).toString(16).padStart(2, '0')).join('');
  return { font: a.font || 'Arial', size: a.point || 9, fill, width: a.width };
}

export function tableStyle(a) {
  const t = tableAppearance(a);
  return t.font ? ` style="--out-print-font:${t.font};--out-print-size:${t.size}pt;--out-print-fill:#${t.fill};${t.width ? `--out-print-width:${t.width}in` : ''}" data-print-table` : '';
}

// Some plotters draw in pixels. Give every export the chosen physical width and keep
// the original coordinate system so labels, marks and hit targets stay aligned.
export function publicationSvg(svg, appearance, tokens, widthIn) {
  const root = svg.match(/^<svg\b[^>]*>/)?.[0];
  if (!root) return svg;
  let tag = root;
  const attr = (key, value) => {
    tag = tag.replace(new RegExp(`\\s${key}="[^"]*"`), '').replace(/>$/, ` ${key}="${value}">`);
  };
  const box = /viewBox="([^"]+)"/.exec(root)?.[1].split(/\s+/).map(Number);
  if (widthIn && box?.[2] > 0 && box[3] > 0) {
    attr('width', widthIn + 'in');
    attr('height', (widthIn * box[3] / box[2]).toFixed(4) + 'in');
  }
  if (appearance.font) attr('font-family', appearance.font);
  const legacy = !root.includes('data-style=');
  if (legacy && appearance.point) attr('font-size', appearance.point);
  const body = svg.slice(root.length).replace(/<[a-z][^<>]*>/gi, el => el.replace(/ class="([^"]+)"/, (match, classes) => {
    // Keep non-presentation classes, data attributes and the source marks.
    const keep = classes.split(/\s+/).filter(c => !c.startsWith('c-'));
    return keep.length ? ` class="${keep.join(' ')}"` : '';
  }).replace(/ fill="[^"]+"/, match => {
    if (!legacy) return match;
    const series = /\bc-cat(\d+)\b/.exec(el);
    const color = series ? tokens.cat[Number(series[1]) % tokens.cat.length] : /\bc-(bubble|bar)\b/.test(el) ? tokens.color.mark : null;
    return color ? ` fill="${color}"` : match;
  }));
  return tag + body;
}
