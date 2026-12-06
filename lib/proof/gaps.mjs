// The proof gaps of a project (27 Nov 2026, the Sham retrospective): the values the checker does not prove (unproven, in error or contradicted)
// grouped by the reason their proof stops, largest group first, with a count and a few examples (study, key, page, the paper's printed
// text) each. A reason is the finding's level and kind with its sentence made general: the value, the numbers and the place it names are
// left out, so "value 3: the number is in the paper, but not next to the measure (p. 6, results)" and the same for 84 fall in one group.
// It is how a reviewer picks the next fix of the kernel: the largest group first, and its examples are the fixture.

const OPEN = ['error', 'conflict', 'unproven'];
const RANK = { error: 0, conflict: 1, unproven: 2, interpretation: 3, warn: 4 };

/** The general sentence of a finding: what follows its subject ("value 3:", "47.1%:"), without numbers, quotes or the place it names. */
export function reasonOf(f) {
  let t = String(f?.text || '');
  // the subject before the first colon names the value ("value 3", "female 0", "47.1%"), unless the colon belongs to the sentence itself
  const m = t.match(/^(?:[^:]|:(?!\s)){1,120}:\s+(?=\S)/);   // ("adhoc:baseline pet week −2: …": a colon run into a word is part of the subject)
  if (m) t = t.slice(m[0].length);
  t = t.replace(/\((?:[^()]*\bp\.\s*\d+[^()]*)\)/g, '')     // "(p. 6, results)"
    .replace(/[“"][^”"]*[”"]/g, '"…"')                     // quoted passages
    .replace(/[−–-]?\d+(?:[.,·]\d+)*(?:\s*%)?/g, '#')          // numbers
    .replace(/:\s.*$/s, '')                                // a passage after a colon
    .replace(/\s+/g, ' ').replace(/\s+([,.;])/g, '$1').trim();
  return `${f?.level || 'unproven'}${f?.kind ? ` (${f.kind})` : ''}: ${t || 'no reason given'}`;
}

/** The finding that decides a value's status: its most severe one, the first of those. */
export function primaryFinding(v) {
  const fs = (v?.findings || []).filter(f => f && f.level !== 'warn');
  if (!fs.length) return null;
  return [...fs].sort((a, b) => (RANK[a.level] ?? 9) - (RANK[b.level] ?? 9))[0];
}

/**
 * The gaps of a proof state (state.json: { studies: { id: { label, values: { key: { value, status, findings } } } } }).
 * Returns { open, groups: [{ reason, level, kind, count, studies, examples: [{ study, key, value, page, zone, text }] }] }.
 */
export function proofGaps(state, { examples = 3, statuses = OPEN } = {}) {
  const groups = new Map();
  let open = 0;
  for (const [sid, st] of Object.entries(state?.studies || {})) {
    for (const [key, v] of Object.entries(st.values || {})) {
      if (!statuses.includes(v.status)) continue;
      open++;
      const f = primaryFinding(v) || { level: v.status, kind: '', text: '' };
      const reason = reasonOf(f);
      let g = groups.get(reason);
      if (!g) groups.set(reason, (g = { reason, level: f.level, kind: f.kind || '', count: 0, studies: new Set(), examples: [] }));
      g.count++;
      g.studies.add(st.label || sid);
      // examples from different studies first: one study's thirty cells of one table say less than three studies
      if (g.examples.length < examples && !g.examples.some(e => e.study === (st.label || sid))) g.examples.push(example(st, sid, key, v, f));
    }
  }
  // fill the examples from studies already shown when the group has fewer studies than examples
  if (examples > 0) for (const [sid, st] of Object.entries(state?.studies || {})) for (const [key, v] of Object.entries(st.values || {})) {
    if (!statuses.includes(v.status)) continue;
    const f = primaryFinding(v) || { level: v.status, kind: '', text: '' }, g = groups.get(reasonOf(f));
    if (g.examples.length < examples && !g.examples.some(e => e.study === (st.label || sid) && e.key === key)) g.examples.push(example(st, sid, key, v, f));
  }
  const list = [...groups.values()].map(g => ({ ...g, studies: g.studies.size }))
    .sort((a, b) => b.count - a.count || (RANK[a.level] ?? 9) - (RANK[b.level] ?? 9) || a.reason.localeCompare(b.reason));
  return { open, groups: list };
}
function example(st, sid, key, v, f) {
  return { study: st.label || sid, key, value: String(v.value ?? '').slice(0, 120), status: v.status, page: f.at?.page ?? null, zone: f.at?.zone || '', text: String(f.at?.text || '').replace(/\s+/g, ' ').slice(0, 200), finding: f.text || '' };
}

/** The gaps as lines for a terminal. */
export function formatGaps(G) {
  const out = [`${G.open} values not proven, in ${G.groups.length} groups by the reason their proof stops (largest first):`];
  for (const g of G.groups) {
    out.push('', `${g.count} × ${g.reason}  (${g.studies} ${g.studies === 1 ? 'study' : 'studies'})`);
    for (const e of g.examples) out.push(`    ${e.study} ${e.key} = ${JSON.stringify(e.value).slice(0, 70)}${e.page != null ? `  p. ${e.page}${e.zone ? ` ${e.zone}` : ''}` : ''}${e.text ? `: ${e.text.slice(0, 140)}` : ''}`);
  }
  return out;
}
