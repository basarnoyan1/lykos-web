// Derived patient columns (work queue row 90; design "Lykos data structure: one organized store", 5 Dec 2026): a column of the patient table
// (s.ipdColumns) whose value is computed from the patient's other cells on every read, never typed and never stored. The recipe, on the column:
//   derived: { cases: [{ where: "Progression after SRS = Yes", value: "Yes" }, …], else: "No" }
// in the query layer's where syntax (lib/query-conditions.mjs); `value` and `else` are a literal or "{Column}", that column's value. The first
// case whose conditions all hold gives the value; without `else` a patient no case fits is blank, so a missing input is never read as "No"
// (a blank event or time leaves the patient out of an analysis, with the reason). A derived column may read a derived column before it.
// Its proof is the recipe plus the input cells (derivedInputs). The one reader of the patient rows with these values is lib/cells.mjs patientRowsRead; the
// patient-cases layer (lib/patient-cases.mjs, "Link one patient across several papers") puts its case rows underneath it. Pure.
//
// Display columns (design step 4, "A table is a small query", 5 Dec 2026): a column that says how a table prints, so a saved table only
// names columns. Two more recipes, each computed on read like the cases recipe:
//   derived: { parts: [{ value: "{Dose} Gy", where: "Dose is not empty" }, …], join: ", ", else: "NR" }
//     every part whose where holds (none: always) and whose {columns} are all filled gives its text; the texts joined (default "; ");
//     none gives `else` (a literal or a template), else blank. A value may hold several {Column} parts and literal text.
//   a measure with parts (a tumour size: volume, diameters, unit, method), defined once and used at several time points:
//     derived: { measure: { parts, join, else }, at: "preop" }   the definition, on its first column
//     derived: { like: "size_preop", at: "treat", map: { volume_cc: "treat_volume" } }   the others name that column
//   In a measure's parts "@name" stands for the column `${at}_${name}` (or map[name]): "{@d1} × {@d2} {@size_unit}", "@size_method = Two diameters".
// The paper's wording (design step 4, rest): "{sx_headache:reported}" in a value is the reported text kept in that cell's proof (the wording
// a coded cell was coded from; lib/cells.mjs reportedOf), not its value. The reader of the rows hands it in (withDerived's `reported`).
import { parseWhere, matches, normName, isEmpty, toNumber, sameNumber } from './query-conditions.mjs';

export const isDerivedColumn = c => !!(c && c.derived && typeof c.derived === 'object' && !c.derived.from);   // `from: 'run'` is a dataset column's recipe (lib/derived-columns.mjs)

// A condition compiled once: the same answer as matches(), with the wanted text folded once and each cell's folded text and number kept
// (a column of categories repeats a few words over every patient; folding them on every read was most of the time of a table's display
// columns, 7.8 ms a read of 109 glioma patients)
const folded = new Map(), numbered = new Map();
const fold = x => { const k = String(x); let v = folded.get(k); if (v === undefined) { if (folded.size > 20000) folded.clear(); v = normName(k); folded.set(k, v); } return v; };
const num = x => { if (typeof x === 'number') return toNumber(x); const k = String(x); let v = numbered.get(k); if (v === undefined) { if (numbered.size > 20000) numbered.clear(); v = toNumber(k); numbered.set(k, v); } return v; };
function condition(id, op, want) {
  if (op === 'empty') return row => isEmpty(row[id]);
  if (op === 'not empty') return row => !isEmpty(row[id]);
  if (op === 'in') { const set = new Set((Array.isArray(want) ? want : String(want ?? '').split('|')).map(fold)); return row => { const v = row[id]; return (Array.isArray(v) ? v : [v]).some(x => set.has(fold(x))); }; }
  if (op === '=' || op === '!=') {
    if (op === '!=' && (want === '' || want == null)) return row => !isEmpty(row[id]);
    const w = fold(want), wn = num(want);
    const eq = row => { const v = row[id]; return (Array.isArray(v) ? v : [v]).some(x => { const xn = wn != null ? num(x) : null; return (xn != null && sameNumber(xn, wn)) || fold(x) === w; }); };
    return op === '=' ? eq : row => !eq(row);
  }
  return row => matches(row[id], op, want);
}

// recipe → compiled form, by object (a column list is replaced, not edited, when it changes)
const compiled = new WeakMap();

function finder(cols) {
  const by = new Map();
  for (const c of cols) { by.set(c.id, c); by.set(normName(c.name || c.label || c.id), c); }
  return name => by.get(name) || by.get(normName(name)) || null;
}

// a measure's "@name" in a part's text, as the column it stands for at `at`
const placed = (text, at, map) => String(text ?? '').replace(/@([A-Za-z0-9_]+)/g, (_, n) => (map && map[n]) || `${at}_${n}`);
/** The recipe a derived column computes with: a measure's use made into its parts recipe; the recipe itself otherwise. Throws a reader's message. */
export function recipeOf(c, cols) {
  const r = c?.derived;
  if (!r || (r.measure == null && r.like == null)) return r;
  let m = r.measure;
  if (r.like != null) {
    const base = finder(cols)(r.like);
    if (!base) throw new Error(`no column "${r.like}"`);
    m = base.derived?.measure;
    if (!m) throw new Error(`"${r.like}" defines no measure`);
  }
  if (!m || typeof m !== 'object' || !Array.isArray(m.parts) || !m.parts.length) throw new Error('a measure without parts');
  if (!r.at) throw new Error('a measure used without "at"');
  return { parts: m.parts.map(x => ({ value: placed(x?.value, r.at, r.map), ...(x?.where ? { where: placed(x.where, r.at, r.map) } : {}) })), ...(m.join != null ? { join: m.join } : {}), ...(m.else != null ? { else: placed(m.else, r.at, r.map) } : {}) };
}

/** What is wrong with a derived column's recipe among `cols`, or ''. */
export function derivedRecipeProblem(c, cols) {
  const find = finder(cols);
  if (!isDerivedColumn(c)) return 'not a derived column';
  let r;
  try { r = recipeOf(c, cols); } catch (e) { return e.message; }
  const refs = [];
  if (Array.isArray(r.parts)) {
    if (!r.parts.length) return 'no parts';
    try {
      for (const k of r.parts) {
        if (!k || k.value == null || String(k.value) === '') return 'a part without a value';
        if (k.where != null) for (const w of parseWhere(k.where)) refs.push(w.col);
        refs.push(...refsOf(k.value));
      }
    } catch (e) { return e.message; }
  } else if (!Array.isArray(r.cases) || !r.cases.length) return 'no cases';
  else try {
    for (const k of r.cases) {
      if (!k || typeof k.where !== 'string' || !k.where.trim()) return 'a case without a where';
      if (k.value == null) return 'a case without a value';
      for (const w of parseWhere(k.where)) refs.push(w.col);
      refs.push(...refsOf(k.value));
    }
  } catch (e) { return e.message; }
  if (r.else != null) refs.push(...refsOf(r.else));
  // a value may read a cell's reported text; a condition reads values only
  const valueRefs = new Set([...(Array.isArray(r.parts) ? r.parts : r.cases).flatMap(k => refsOf(k.value)), ...refsOf(r.else)]);
  const at = n => (valueRefs.has(n) ? target(find, n)?.col : find(n));
  const missing = refs.filter(n => !at(n));
  if (missing.length) return `no column ${missing.map(n => `"${n}"`).join(', ')}`;
  const computed = [...valueRefs].map(n => target(find, n)).filter(x => x?.reported && isDerivedColumn(x.col));
  if (computed.length) return `${computed.map(x => `"${x.col.name || x.col.id}"`).join(', ')} is computed: it has no reported text`;
  const own = cols.indexOf(c);
  const later = refs.map(at).filter(x => x === c || (isDerivedColumn(x) && cols.indexOf(x) > own));
  return later.length ? `reads ${later.map(x => `"${x.name || x.id}"`).join(', ')}, which is not before it` : '';
}

// the {Column} parts of a value ("{{" and "}}" are literal braces)
const refsOf = v => [...String(v ?? '').replace(/\{\{|\}\}/g, '').matchAll(/\{([^{}]+)\}/g)].map(m => m[1].trim());
// "{Column:reported}": the cell's reported text (a column whose own name ends so is that column)
const REPORTED = /^(.*?)\s*:\s*reported$/i;
function target(find, name) {
  const c = find(name);
  if (c) return { col: c, reported: false };
  const m = REPORTED.exec(name), r = m && find(m[1]);
  return r ? { col: r, reported: true } : null;
}
/** Whether a derived column's recipe reads a cell's reported text ("{Column:reported}"). */
export const readsReported = c => isDerivedColumn(c) && /:\s*reported\s*\}/i.test(JSON.stringify(c.derived));
const blank = x => x == null || (Array.isArray(x) ? !x.length : String(x).trim() === '');
// a value as a function of the row: literal text, one "{Column}" (that cell as it is, unless `text`: a part's text prints it), or a template
// (blank when any part is blank)
// a number in a template prints as a table prints it (lib/output-render.mjs formatCell, no format): whole, else rounded to 2 decimals
const shown = (x, col) => {
  if (Array.isArray(x)) return x.join('; ');
  if (col?.type === 'number' || col?.type === 'boolean') { const n = typeof x === 'number' ? x : Number(String(x).trim()); if (String(x).trim() !== '' && Number.isFinite(n)) return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100); }
  return String(x);
};
// `reported(row, column id)` gives a cell's reported text (none given: blank)
const cellOf = (row, t, reported) => (t.reported ? (reported ? reported(row, t.col.id) : undefined) : row[t.col.id]);
function reader(v, find, text = false) {
  const t = String(v ?? ''), refs = refsOf(t);
  if (!refs.length) { const lit = t.replace(/\{\{/g, '{').replace(/\}\}/g, '}'); return () => lit; }
  if (!text && refs.length === 1 && /^\{[^{}]+\}$/.test(t.trim())) { const x = target(find, refs[0]); return (row, reported) => cellOf(row, x, reported); }
  const bits = t.split(/(\{\{|\}\}|\{[^{}]+\})/).filter(x => x !== '').map(x => (x === '{{' ? '{' : x === '}}' ? '}' : /^\{.+\}$/.test(x) ? target(find, x.slice(1, -1).trim()) : x));
  return (row, reported) => {
    let out = '';
    for (const b of bits) { if (typeof b === 'string') { out += b; continue; } const x = cellOf(row, b, reported); if (blank(x)) return ''; out += shown(x, b.reported ? null : b.col); }
    return out;
  };
}

function compile(c, cols) {
  let k = compiled.get(c.derived);
  if (k && k.cols === cols) return k.fn;
  const find = finder(cols), problem = derivedRecipeProblem(c, cols);
  let fn;
  if (problem) fn = () => '';
  else {
    const r = recipeOf(c, cols), read = v => reader(v, find), conds = where => (where == null ? [] : parseWhere(where).map(w => condition(find(w.col).id, w.op, w.value)));
    const otherwise = r.else == null ? () => '' : read(r.else);
    if (Array.isArray(r.parts)) {
      const parts = r.parts.map(x => ({ conds: conds(x.where), value: reader(x.value, find, true) })), sep = String(r.join ?? '; ');
      fn = (row, reported) => {
        const got = [];
        for (const x of parts) if (x.conds.every(w => w(row))) { const v = x.value(row, reported); if (!blank(v)) got.push(String(v)); }
        return got.length ? got.join(sep) : otherwise(row, reported);
      };
    } else {
      const cases = r.cases.map(x => ({ conds: conds(x.where), value: read(x.value) }));
      fn = (row, reported) => {
        for (const x of cases) if (x.conds.every(w => w(row))) return x.value(row, reported);
        return otherwise(row, reported);
      };
    }
  }
  compiled.set(c.derived, { cols, fn });
  return fn;
}

/** The input columns (ids) a derived column reads, its own derived inputs expanded: the cells its value's proof rests on. */
export function derivedInputs(c, cols) {
  const find = finder(cols), out = new Set(), seen = new Set();
  const walk = col => {
    if (!isDerivedColumn(col) || seen.has(col)) return; seen.add(col);
    let r; try { r = recipeOf(col, cols); } catch { return; }
    const names = [...(r.parts || r.cases || []).flatMap(k => { try { return [...(k.where == null ? [] : parseWhere(k.where).map(w => w.col)), ...refsOf(k.value)]; } catch { return []; } }), ...refsOf(r.else)];
    for (const n of names) { const x = find(n) || target(find, n)?.col; if (!x) continue; if (isDerivedColumn(x)) walk(x); else out.add(x.id); }
  };
  walk(c);
  return [...out];
}

/** Whether the patient columns hold a derived one. */
export const hasDerived = cols => (cols || []).some(isDerivedColumn);

/**
 * One patient with its derived values: a new object when the columns hold derived ones (the stored patient is never written), else the
 * patient itself. A value is '' when no case fits and there is no `else`, or the recipe cannot be read. `reported(row, column id)` gives
 * a cell's reported text for "{Column:reported}" (lib/cells.mjs reportedReader); without it such a part is blank.
 */
export function withDerived(p, cols, reported = null) {
  if (!hasDerived(cols)) return p;
  const row = { ...p };
  for (const c of cols) if (isDerivedColumn(c)) { const v = compile(c, cols)(row, reported); row[c.id] = v == null ? '' : v; }
  return row;
}

/** Rows with their derived values (`cols` the patient columns): the rows themselves when no column is derived. lib/cells.mjs patientRowsRead is the reader. */
export const rowsWithDerived = (rows, cols, reported = null) => (hasDerived(cols) ? rows.map(p => withDerived(p, cols, reported)) : rows);
