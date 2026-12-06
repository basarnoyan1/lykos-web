// What a cited analysis run states for each of its sections, read from the results file's own text (Findability review, 13 Nov 2026,
// item 6). A section's headline is its first line of prose or its first bullet when that line states an estimate with its interval
// ("Sham SMCR 0.30 (95% CI 0.09 to 0.51; PI -1.11 to 1.70); 47 trials, ..."). A section that opens with a table, or with a sentence
// that holds no estimate, has none: nothing is read out of a table, summed or recomputed. Pure: text in, plain facts out.

const HEADING = /^##\s+(.+?)\s*$/;
// number, then its interval: "0.30 (95% CI 0.09 to 0.51; PI -1.11 to 1.70)"; the group keeps what the file wrote inside the brackets
const ESTIMATE = /(-?\d+(?:\.\d+)?)\s*(\(95% CI\s+-?\d+(?:\.\d+)?\s+to\s+-?\d+(?:\.\d+)?[^)]*\))/;
const TRIALS = /\b(\d[\d,]*) trials?\b/;
// the parts of a stated result, each as the file wrote it (never recomputed): its confidence interval and level, its prediction interval, its p value
const CI = /(\d+(?:\.\d+)?)% CI\s+(-?\d+(?:\.\d+)?)\s+to\s+(-?\d+(?:\.\d+)?)/;
const PI = /\bPI\s+(-?\d+(?:\.\d+)?)\s+to\s+(-?\d+(?:\.\d+)?)/;
const P = /\bp\s*([=<>])\s*(0?\.\d+|1(?:\.0+)?)\b/i;

/** The sections of a results file in order: `[{ title, lines }]`, the lines of each between its `## ` heading and the next. */
export function resultsSections(md) {
  const out = [];
  let open = null;
  for (const line of String(md || '').split(/\r?\n/)) {
    const h = HEADING.exec(line);
    if (h) { open = { title: h[1], lines: [] }; out.push(open); } else if (open) open.lines.push(line);
  }
  return out;
}

/** The first line of prose or bullet of a section's lines (a table row, a rule, a heading and a blank line are not), without its bullet. */
const firstText = lines => {
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || /^[|#]/.test(line) || /^[-*_]{3,}$/.test(line)) { if (line.startsWith('|')) return ''; continue; }   // a table before any prose: no headline
    return line.replace(/^[-*]\s+/, '');
  }
  return '';
};

/**
 * The headline of one section's lines: `{ text, trials, stat }` or null. `stat` is the result in parts: `{ label, estimate, level, ci: [lo, hi], pi: [lo, hi] | null, trials, p }`. `text` is the estimate as written, with the words that name it
 * ("Sham SMCR", "slope", "odds ratio", a bold lead-in such as "Active-arm SMCR") and the trial count when the same line states one.
 */
export function headlineOf(lines) {
  const raw = firstText(lines);
  if (!raw) return null;
  const plain = raw.replace(/\*\*/g, ''), m = ESTIMATE.exec(plain);
  if (!m) return null;
  const lead = /^\*\*([^*0-9]+?)\*\*/.exec(raw)?.[1].trim();
  const named = /(?:^|[:,]\s+)([A-Za-z][A-Za-z-]*(?: [A-Za-z][A-Za-z-]*){0,2})\s+$/.exec(plain.slice(0, m.index))?.[1] || '';
  const label = lead || named;
  const t = TRIALS.exec(plain.slice(m.index + m[0].length));
  const trials = t ? `${t[1]} ${t[1] === '1' ? 'trial' : 'trials'}` : '';
  // the same result as a statistic (owner, 21 Nov 2026: "the app should know that they are statistical results not just random plain
  // texts"): what is estimated, the estimate, its intervals, the trials behind it and its p value, each a string as written
  const ci = CI.exec(m[2]), pi = PI.exec(m[2]), pv = P.exec(m[2]) || P.exec(plain.slice(m.index + m[0].length));
  const stat = { label, estimate: m[1], level: ci[1], ci: [ci[2], ci[3]], pi: pi ? [pi[1], pi[2]] : null, trials: t ? t[1] : '', p: pv ? `${pv[1] === '=' ? '' : pv[1]}${pv[2]}` : '' };
  return { text: [label, m[1], m[2]].filter(Boolean).join(' '), trials, stat };
}

const norm = t => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
/** The section of a results file that a registered analysis name (`names`: the registration's own list) stands for: same words, or one begins with the other. */
export function sectionFor(name, sections) {
  const n = norm(name);
  return sections.find(s => norm(s.title) === n) || sections.find(s => norm(s.title).startsWith(n) || n.startsWith(norm(s.title))) || null;
}

/** `{ [name]: { text, trials } }` for the registered names whose section states an estimate. */
export function headlines(md, names) {
  const sections = resultsSections(md), out = {};
  for (const name of names || []) { const s = sectionFor(name, sections), h = s && headlineOf(s.lines); if (h) out[name] = { ...h, heading: s.title }; }
  return out;
}

/** The registered names that a dataset's recorded source mentions ("…results.md, Same-instrument pools; …", "(Secondary outcomes; Trial-level associations; Serious adverse events; …)"). */
export function namesInSource(source, names) {
  const text = norm(source);
  return (names || []).filter(name => {
    const full = norm(name).replace(/\s*\(.*$/, ''), head = full.split(/ (?:in|and) /)[0];   // "Certainty of evidence (GRADE …)" → "certainty of evidence"; "Serious adverse events in sham arms" → "serious adverse events"
    return text.includes(full) || (head.length >= 12 && text.includes(head));
  });
}

// ---- a section as blocks (the cited run's results hub, 30 Nov 2026) ----------------------------------------------------------------
// The owner, 30 Nov 2026: the run's page should be the app's own results, not the report; a section such as Sensitivity or Subgroups held
// only a table and its row was empty. A section's lines become blocks the page draws with its own components: prose and lists as text,
// a pipe table as a results table (each cell as the file wrote it), a `###` heading as a label over what follows. Nothing is recomputed.
const SEP = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
/** The cells of one pipe-table line, trimmed; an escaped pipe (`\|`) stays in its cell. */
export const pipeCells = line => String(line).trim().replace(/^\|/, '').replace(/(?<!\\)\|\s*$/, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));

/** `[{ kind: 'text', text } | { kind: 'label', text } | { kind: 'table', head: [..], rows: [[..]] }]` from a section's lines, in order. */
export function sectionBlocks(lines) {
  const out = [];
  let prose = [];
  const flush = () => { const t = prose.join('\n').trim(); if (t) out.push({ kind: 'text', text: t }); prose = []; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], t = line.trim();
    if (t.startsWith('|') && SEP.test((lines[i + 1] || '').trim())) {
      flush();
      const head = pipeCells(t), rows = [];
      for (i += 2; i < lines.length && lines[i].trim().startsWith('|'); i++) {
        const cells = pipeCells(lines[i]);
        while (cells.length < head.length) cells.push('');
        rows.push(cells.slice(0, head.length));
      }
      i--;
      out.push({ kind: 'table', head, rows });
      continue;
    }
    const h = /^#{3,6}\s+(.+?)\s*$/.exec(t);
    if (h) { flush(); out.push({ kind: 'label', text: h[1] }); continue; }
    if (/^[-*_]{3,}$/.test(t)) { flush(); continue; }
    prose.push(line);
  }
  flush();
  return out;
}

/** The preamble of a results file (its `# ` title and the lines before the first `## `): `{ title, lines }`. */
export function resultsPreamble(md) {
  const lines = [];
  let title = '';
  for (const line of String(md || '').split(/\r?\n/)) {
    if (HEADING.test(line)) break;
    const h = /^#\s+(.+?)\s*$/.exec(line);
    if (h && !title) title = h[1]; else lines.push(line);
  }
  return { title, lines };
}

// ---- what a printed cell says about no effect ----------------------------------------------------------------------------------
const NUM = '[-−–]?\\d+(?:\\.\\d+)?';
const INTERVAL = new RegExp(`(${NUM})\\s*[([]\\s*(?:\\d+% CI\\s+)?(${NUM})\\s*(?:to|,|;)\\s*(${NUM})\\s*[)\\]]`);
const num = t => Number(String(t).replace(/[−–]/, '-'));
/**
 * What no effect is for a measure named `label` (a column's head or a headline's words): 1 for a ratio (odds, risk, hazard, rate), 0 for a
 * difference, a change, a standardized mean, a slope or a coefficient, null for anything else (a proportion, a rate, a count): a percentage
 * of responders always excludes 0 and saying so would mark nothing meaningful.
 */
export function nullOf(label) {
  const t = String(label || '').replace(/\d+(?:\.\d+)?%\s*CI/gi, 'CI');   // the interval's level is not a percentage measure
  if (/%|percent|proportion|prevalence|incidence|responders?\b|events? per|\brate\b(?! ratio)/i.test(t)) return null;
  if (/\b(?:ratio|OR|RR|HR|IRR|aOR|aHR)\b/.test(t)) return 1;
  if (/\b(?:SM[CD]R?|SMC|MD|WMD|Hedges|Cohen|difference|change|slope|coefficient|beta|minus|effect)\b/i.test(t)) return 0;
  return null;
}
/**
 * Whether a printed estimate with its interval ("0.34 (0.15 to 0.52)", "1.8 [1.1, 2.9]") excludes no effect (`nul`, 0 or 1): true or
 * false, or null when the cell states no interval ("not pooled (<3 trials)"). The interval is read as written, never recomputed.
 */
export function excludesNull(cell, nul = 0) {
  const m = INTERVAL.exec(String(cell || ''));
  if (!m || nul == null) return null;
  const lo = num(m[2]), hi = num(m[3]);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  return Math.min(lo, hi) > nul || Math.max(lo, hi) < nul;
}
