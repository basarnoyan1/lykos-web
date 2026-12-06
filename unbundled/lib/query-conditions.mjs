// Project query conditions shared by the query engine, composed outputs and the shell.
import { foldSearch } from './search-ranking.mjs';

export const OPS = ['=', '!=', '~', '!~', '>', '<', '>=', '<=', 'in', 'empty', 'not empty'];

export class QueryError extends Error {}
export const fail = m => { throw new QueryError(m); };

export const normName = s => foldSearch(s).replace(/[\s_\u2010-\u2015-]+/g, ' ').trim();   // accents, ı and İ do not matter
const norm = normName;

export const isEmpty = v => v == null || (Array.isArray(v) ? !v.length : String(v).trim() === '');

// Two numbers are the same when they differ by floating-point noise only (12 significant digits): an aggregate keeps the value it computes
// (the mean of 0.1, 0.2 and 0.3 is 0.20000000000000004 in one order and 0.19999999999999998 in another), so where, having and sort
// compare as a reader of the printed numbers would (23 Nov 2026, batch 8)
export const sameNumber = (a, b) => a === b || Math.abs(a - b) <= 1e-12 * Math.max(Math.abs(a), Math.abs(b));

/**
 * A cell read as a number, strictly: "39.1", "0,72", "1,234", or a number
 * followed by a parenthetical note ("64 (whole cohort)"). A bound ("≥24"), a
 * range ("60–96"), a unit ("2–3 days") or several arms in one cell are not a
 * number, and are reported rather than guessed.
 */
export function toNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (v == null || Array.isArray(v)) return null;
  let t = String(v).trim().replace(/−/g, '-').replace(/\s*\([^()]*\)\s*$/, '').replace(/[\s ]/g, '');
  if (!t) return null;
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
  else if (/^-?\d+,\d+$/.test(t)) t = t.replace(',', '.');
  if (!/^-?(\d+\.?\d*|\.\d+)(e-?\d+)?%?$/i.test(t)) return null;
  const n = Number(t.replace(/%$/, ''));
  return Number.isFinite(n) ? n : null;
}

// ---- where ----------------------------------------------------------------------
const OP_RE = /\s+is\s+not\s+empty\s*$|\s+is\s+empty\s*$|\s+not\s+empty\s*$|\s+in\s+|>=|<=|!=|!~|=|~|>|</i;
const SYMBOL_OP = />=|<=|!=|!~|=|~|>|</;
const WORD_OP = /\s+is\s+not\s+empty\s*$|\s+is\s+empty\s*$|\s+not\s+empty\s*$|\s+in\s+/i;
/**
 * A string split at a separator outside parentheses and double quotes, so
 * column labels such as "Confounding factors (smoking, osteoporosis, BMI)"
 * or a quoted "Age; sex" stay whole.
 */
export function splitTop(str, sep) {
  const out = []; let depth = 0, quoted = false, cur = '';
  for (const ch of String(str)) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch === '(') depth++;
    else if (!quoted && ch === ')') depth = Math.max(0, depth - 1);
    if (ch === sep && !depth && !quoted) { out.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur.trim());
  return out.filter(Boolean);
}
export const unquote = t => /^".*"$/.test(t) ? t.slice(1, -1) : t;
/** Where a condition's operator is: after a quoted column; else a symbol (Change in BMI>2 is ">"); else a word operator. */
function opIn(t) {
  const q = /^\s*"[^"]*"/.exec(t);
  const from = q ? q[0].length : 0, rest = t.slice(from);
  const m = SYMBOL_OP.exec(rest) || WORD_OP.exec(rest) || OP_RE.exec(rest);
  return m && { index: m.index + from, 0: m[0] };
}
/** "Year>=2020; Design~cohort; Deformity share is not empty" or a list of { col, op, value } / [col, op, value]. */
export function parseWhere(where) {
  if (where == null || where === '') return [];
  const list = typeof where === 'string' ? splitTop(where, ';') : Array.isArray(where) && where.length && !Array.isArray(where[0]) && typeof where[0] !== 'object' ? [where] : Array.isArray(where) ? where : [where];
  return list.map((w, i) => {
    if (Array.isArray(w)) return check({ col: w[0], op: w[1], value: w[2] });
    if (w && typeof w === 'object') return check({ col: w.col ?? w.column, op: w.op ?? '=', value: w.value ?? w.values });
    const t = String(w), m = opIn(t);
    // a bare value after a condition ("Study~r1;r2;r3") is a list meant as one condition: the error says the list form (assistant task set,
    // 15 Nov 2026: a free model's query failed so, every run)
    const prev = i > 0 && typeof list[i - 1] === 'string' ? opIn(list[i - 1]) : null;
    if (!m && prev) {
      const vals = [unquote(list[i - 1].slice(prev.index + prev[0].length).trim()), unquote(t)], named = unquote(list[i - 1].slice(0, prev.index).trim());
      // record ids (r1, r2) are the Record ID column's; Study holds labels (Akgun 2024)
      const col = /^(?:study|record|paper)$/i.test(named) && vals.every(v => /^[a-z]{0,3}\d+$/i.test(v)) ? 'Record ID' : named;
      fail(`Cannot read the condition "${t}": ";" joins conditions, and each names its column. One of several values is one condition with in and |: "${col} in ${vals.join('|')}|…".`);
    }
    if (!m) fail(`Cannot read the condition "${t}". Write column, operator, value: "Year>=2020", "Design~cohort", "collection in Table 1|Table 2", "Deformity share is not empty".`);
    const opText = m[0].trim().toLowerCase().replace(/\s+/g, ' ');
    const op = opText === 'is empty' ? 'empty' : opText === 'is not empty' || opText === 'not empty' ? 'not empty' : opText;
    return check({ col: unquote(t.slice(0, m.index).trim()), op, value: unquote(t.slice(m.index + m[0].length).trim()) });
  });
  function check(c) {
    if (!c.col) fail('A condition names no column.');
    const op = c.op === 'contains' ? '~' : c.op === '==' ? '=' : c.op === '<>' ? '!=' : c.op === 'not contains' ? '!~' : c.op === 'is empty' ? 'empty' : c.op === 'is not empty' ? 'not empty' : c.op;
    if (!OPS.includes(op)) fail(`Unknown operator "${c.op}". Operators: ${OPS.join(' ')}`);
    return { col: String(c.col), op, value: c.value };
  }
}
/** Whether a cell value meets one parsed condition (parseWhere); the MCP server's section reads filter with it too. */
export function matches(v, op, want) {
  if (op === 'empty') return isEmpty(v);
  if (op === 'not empty') return !isEmpty(v);
  const vals = Array.isArray(v) ? v : [v];
  if (op === 'in') { const set = (Array.isArray(want) ? want : String(want ?? '').split('|')).map(norm); return vals.some(x => set.includes(norm(x))); }
  if (op === '=' || op === '!=') {
    if (op === '!=' && (want === '' || want == null)) return !isEmpty(v);
    const w = norm(want), wn = toNumber(want);
    const eq = vals.some(x => { const xn = wn != null ? toNumber(x) : null; return (xn != null && sameNumber(xn, wn)) || norm(x) === w; });
    return op === '=' ? eq : !eq;
  }
  if (op === '~' || op === '!~') { const has = vals.some(x => norm(x).includes(norm(want))); return op === '~' ? has : !has; }
  const a = toNumber(Array.isArray(v) ? v[0] : v), b = toNumber(want);
  if (a == null || b == null) return false;
  const same = sameNumber(a, b);
  return op === '>' ? a > b && !same : op === '<' ? a < b && !same : op === '>=' ? a >= b || same : a <= b || same;
}
