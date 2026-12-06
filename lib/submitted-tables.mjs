// A saved table output against the table of the same number in the submitted Word files, cell by cell (data structure design
// step 7, "Each generated table equals the submitted Word table cell by cell, or the difference is listed"; work queue row 89).
// Read only, both ways: a submitted paper's numbers are not changed by Lykos and a saved output is not regenerated to match the
// file. The owner, 5 Dec 2026: the calculated value is shown beside the typed one and a difference is flagged. Pure: takes the
// rendered output (lib/output-render.mjs renderOutput) and the Word table (lib/docx-tables.mjs docxTables).

/** "Table 2" or "Table S4" from a caption or an output title ("TABLE 1. …", "Supplementary Table S4. …"), or ''. */
export function tableLabel(text) {
  const m = /^\s*(Supplementary\s+|Suppl\.?\s+|e)?Table\s*(S?)(\d+)(?![\d])/i.exec(String(text ?? ''));
  return m ? `Table ${m[1] || m[2] ? 'S' : ''}${Number(m[3])}` : '';
}

/** A cell as compared: whitespace collapsed, ends trimmed. */
export const cellNorm = v => String(v ?? '').replace(/\s+/g, ' ').trim();
// For telling a wording or punctuation difference from a changed value: case, dashes, spaces and punctuation set aside.
const loose = v => cellNorm(v).toLowerCase().replace(/[‐-―−]/g, '-').replace(/[^\p{L}\p{N}]+/gu, '');
const numbers = v => (cellNorm(v).replace(/(\d),(\d{3})(?!\d)/g, '$1$2').match(/\d+(?:\.\d+)?/g) || []).join(' ');

/** What kind of difference two cells show: 'number' when their numbers differ, 'wording' when the words do, 'format' otherwise. */
export function differenceKind(word, made) {
  if (numbers(word) !== numbers(made)) return 'number';
  return loose(word) === loose(made) ? 'format' : 'wording';
}

/** A rendered output's rows as a Word table prints them: a group's label is a row of its own, its cells below it. */
export function madeRows(m) {
  const width = (m?.columns || []).length;
  const rows = [];
  for (const g of m?.groups || []) {
    if (g.label != null && cellNorm(g.label) !== '') rows.push([g.label, ...Array(Math.max(0, width - 1)).fill('')]);
    for (const r of g.cells || []) rows.push(r.map(c => (c == null ? '' : typeof c === 'object' ? (c.text ?? c.value ?? '') : c)));
  }
  return rows;
}

// Rows are paired by their first cell (longest common subsequence); rows left between two pairs are paired in order, so a row whose
// first cell was retyped ("Reifenberger 1999 — Case 1" for "Reifenberger 1999") is still compared cell by cell.
function pairRows(a, b) {
  const ka = a.map(r => loose(r[0])), kb = b.map(r => loose(r[0]));
  const n = a.length, m = b.length, L = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = ka[i] && ka[i] === kb[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const anchors = [];
  for (let i = 0, j = 0; i < n && j < m;) {
    if (ka[i] && ka[i] === kb[j]) { anchors.push([i, j]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  }
  const pairs = [], onlyA = [], onlyB = [];
  let pi = 0, pj = 0;
  for (const [ai, bj] of [...anchors, [n, m]]) {
    const ga = [], gb = [];
    for (let i = pi; i < ai; i++) ga.push(i);
    for (let j = pj; j < bj; j++) gb.push(j);
    const k = Math.min(ga.length, gb.length);
    for (let x = 0; x < k; x++) pairs.push([ga[x], gb[x]]);
    onlyA.push(...ga.slice(k)); onlyB.push(...gb.slice(k));
    if (ai < n) pairs.push([ai, bj]);
    pi = ai + 1; pj = bj + 1;
  }
  return { pairs, onlyA, onlyB };
}

/**
 * The submitted Word table against the rendered output. `word` is `{ header, rows }` (docxTables), `made` the renderOutput model.
 * Returns `{ cells, same, differences: [{ row, column, word, made, kind }], onlyWord: [row], onlyMade: [row], header: [...] }`:
 * `row` is the Word row's first cell (its 1-based place when that is empty), `column` the Word header's label.
 */
export function compareTables(word, made) {
  const W = (word?.rows || []).map(r => r.map(cellNorm)), M = madeRows(made).map(r => r.map(cellNorm));
  const wh = (word?.header || []).map(cellNorm), mh = (made?.columns || []).map(c => cellNorm(typeof c === 'object' ? c.label : c));
  const header = [];
  for (let c = 0; c < Math.max(wh.length, mh.length); c++) if ((wh[c] ?? '') !== (mh[c] ?? '')) header.push({ column: c + 1, word: wh[c] ?? '', made: mh[c] ?? '', kind: differenceKind(wh[c], mh[c]) });
  const { pairs, onlyA, onlyB } = pairRows(W, M);
  const differences = [];
  let cells = 0, same = 0;
  for (const [i, j] of pairs) {
    const w = W[i], m = M[j];
    for (let c = 0; c < Math.max(w.length, m.length); c++) {
      cells++;
      const a = w[c] ?? '', b = m[c] ?? '';
      if (a === b) { same++; continue; }
      differences.push({ row: w[0] || m[0] || `row ${i + 1}`, wordRow: i + 1, column: wh[c] || `column ${c + 1}`, word: a, made: b, kind: differenceKind(a, b) });
    }
  }
  return { cells, same, header, differences, onlyWord: onlyA.map(i => W[i]), onlyMade: onlyB.map(j => M[j]) };
}

/** The tables a set of Word files carries, by label; the first file to carry a label wins, as a reader meets it. */
export function wordTablesByLabel(files) {
  const out = new Map();
  for (const { path, tables } of files) for (const t of tables || []) {
    const label = tableLabel(t.caption) || tableLabel(t.heading);
    if (label && !out.has(label)) out.set(label, { ...t, path });
  }
  return out;
}

/** One line per finding, for a command line or a report. */
export function comparisonLines(label, path, r, { max = 40 } = {}) {
  const lines = [];
  const n = r.differences.length + r.header.length + r.onlyWord.length + r.onlyMade.length;
  lines.push(`${label} (${path}): ${n ? `${r.differences.length} of ${r.cells} cells differ` : `identical, ${r.cells} cells`}${r.onlyWord.length ? `; ${r.onlyWord.length} rows only in the Word table` : ''}${r.onlyMade.length ? `; ${r.onlyMade.length} rows only in the output` : ''}`);
  for (const h of r.header) lines.push(`  header ${h.column}: Word "${h.word}" | output "${h.made}" (${h.kind})`);
  const byKind = [...r.differences].sort((a, b) => ['number', 'wording', 'format'].indexOf(a.kind) - ['number', 'wording', 'format'].indexOf(b.kind));
  for (const d of byKind.slice(0, max)) lines.push(`  ${d.kind}: ${d.row} / ${d.column}: Word "${d.word}" | output "${d.made}"`);
  if (byKind.length > max) lines.push(`  … ${byKind.length - max} more`);
  for (const w of r.onlyWord.slice(0, 10)) lines.push(`  only in Word: ${w.filter(Boolean).join(' | ').slice(0, 160)}`);
  for (const m of r.onlyMade.slice(0, 10)) lines.push(`  only in output: ${m.filter(Boolean).join(' | ').slice(0, 160)}`);
  return lines;
}
