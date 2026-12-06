// Look-alike patients (the owner, 5 Dec 2026: "also add suspection of very similar looking patients"): rows of two different reports whose
// characteristics agree closely enough that they may be one patient reported twice (docs/Patient_Reports_2026-12.md). A suggestion only:
// nothing is joined until a person says so, and a pair a person called two patients is not suggested again (s.patientNotSame).
import { lib_patient_cases$rowsOf as rowsOf, lib_patient_cases$META as META, lib_patient_cases$blank as blank } from "../boot.mjs";
import { lib_patient_derived$isDerivedColumn as isDerivedColumn } from "../boot.mjs";

// a value that says nothing is not evidence either way
const UNSAID = new Set(['nr', 'na', 'n/a', 'not reported', 'not stated', 'unknown', 'unclear', '-', '—']);
const said = v => !blank(v) && !UNSAID.has(String(v).trim().toLowerCase());
const AGE = /^(age|age_years|age_at_diagnosis)$|\bage\b/i, SEX = /^(sex|gender)$|\b(sex|gender)\b/i;
const find = (cols, re) => cols.find(c => re.test(c.id) || re.test(c.name || '')) || null;

/** The stored list of pairs a person called two patients (its identity changes when it changes). */
export const notSameOf = s => s?.patientNotSame || null;
/** The pairs a person said are two patients, as "a|b" keys (a < b). */
export const notSameKeys = s => new Set((s?.patientNotSame || []).map(p => pairKey(p.rows[0], p.rows[1])));
export const pairKey = (a, b) => [String(a), String(b)].sort().join('|');

/**
 * Pairs of rows of different reports, in no case together and not called two patients, that look like one patient:
 * [{ rows: [a, b], agree: [column ids], differ: [column ids], score }], the closest first. Age within a year and the same sex are
 * required where the table has those columns; follow-up and outcome columns (roles time and event) differ between reports by nature
 * and are not compared.
 */
export function lookAlikesOf(s, cols, { minAgree = 3, minShare = 0.85, minBits = 20, limit = 50 } = {}) {
  const rows = rowsOf(s).filter(r => r && !String(r.id).includes(':'));
  const usable = cols.filter(c => !META.has(c.id) && !isDerivedColumn(c) && !c.role && ['number', 'category', 'boolean'].includes(c.type));
  const age = find(usable, AGE), sex = find(usable, SEX), rest = usable.filter(c => c !== age && c !== sex);
  const need = age || sex ? { agree: minAgree, share: minShare, bits: minBits } : { agree: minAgree * 2, share: Math.max(minShare, 0.85), bits: minBits * 1.5 };
  // an agreement on a value most patients share (no seizure) says little; on a rare one (a 61-year-old with syncope) a lot: each agreement
  // counts its value's rarity in bits, -log2 of its share among the rows that give the column
  const bits = new Map(rest.map(c => {
    const n = new Map(); let all = 0;
    for (const r of rows) { const v = r[c.id]; if (!said(v)) continue; const k = String(v).trim().toLowerCase(); n.set(k, (n.get(k) || 0) + 1); all++; }
    return [c.id, k => -Math.log2((n.get(k) || 1) / Math.max(all, 1))];
  }));
  const no = notSameKeys(s), out = [];
  for (let i = 0; i < rows.length; i++) {
    const a = rows[i];
    for (let j = i + 1; j < rows.length; j++) {
      const b = rows[j];
      if (!a.study_id || !b.study_id || String(a.study_id) === String(b.study_id)) continue;
      if (!blank(a.case) && String(a.case) === String(b.case)) continue;
      if (no.has(pairKey(a.id, b.id))) continue;
      if (age && !(said(a[age.id]) && said(b[age.id]) && Math.abs(Number(a[age.id]) - Number(b[age.id])) <= 1)) continue;
      if (sex && !(said(a[sex.id]) && said(b[sex.id]) && String(a[sex.id]).trim().toLowerCase() === String(b[sex.id]).trim().toLowerCase())) continue;
      const agree = [], differ = [], weight = new Map(); let evidence = 0;
      for (const c of rest) {
        const x = a[c.id], y = b[c.id];
        if (!said(x) || !said(y)) continue;
        const same = c.type === 'number' ? Math.abs(Number(x) - Number(y)) <= Math.max(0.05 * Math.abs(Number(x)), 1e-9) : String(x).trim().toLowerCase() === String(y).trim().toLowerCase();
        (same ? agree : differ).push(c.id);
        if (same) { const k = String(x).trim().toLowerCase(); evidence += c.type === 'number' ? 3 : bits.get(c.id)(k); weight.set(c.id, bits.get(c.id)(k)); }
      }
      const n = agree.length + differ.length;
      if (agree.length < need.agree || agree.length / n < need.share || evidence < need.bits) continue;
      // `keys`: the agreeing columns that say most, age and sex first, then the rarest shared values
      const keys = [...(age ? [age.id] : []), ...(sex ? [sex.id] : []), ...[...agree].sort((x, y) => weight.get(y) - weight.get(x))];
      out.push({ rows: [a.id, b.id], agree: [...(age ? [age.id] : []), ...(sex ? [sex.id] : []), ...agree], differ, keys, evidence: Math.round(evidence * 10) / 10, score: evidence * agree.length / n });
    }
  }
  return out.sort((p, q) => q.score - p.score).slice(0, limit);
}

/** Takes back a "two patients" mark; answers false when there was none. */
export function unmarkNotSame(s, a, b) {
  const k = pairKey(a, b), list = s?.patientNotSame || [], rest = list.filter(p => pairKey(p.rows[0], p.rows[1]) !== k);
  if (rest.length === list.length) return false;
  if (rest.length) s.patientNotSame = rest; else delete s.patientNotSame;   // the section is written only while a pair is marked
  return true;
}

/** Records that a person said the two rows are two patients; answers false when already recorded. */
export function markNotSame(s, a, b, { by = '', at = new Date().toISOString() } = {}) {
  if (notSameKeys(s).has(pairKey(a, b))) return false;
  (s.patientNotSame ||= []).push({ rows: [String(a), String(b)].sort(), at, ...(by ? { by } : {}) });
  return true;
}

// the study columns that say where and when a report's patients were treated; a project that does not record them is told so
const COUNTRY = /\bcountry\b/i, CENTRE = /\b(centre|center|institution|hospital)s?\b/i, PERIOD = /\b(recruit\w*|enrol\w*|accru\w*|study period)\b/i;
const FIRST = /\b(first|start|from|begin\w*)\b/i, LAST = /\b(last|end|to|until)\b/i;
const YES = /^(yes|true)$/i, DIM = /^(.*?):\s*dimension\s*\d+$/i, UNIT = /:\s*unit$/i;
const norm = v => String(v).trim().toLowerCase();
const cap = w => w[0].toUpperCase() + w.slice(1);
// "Yang B" and "Yang, B." are one author; a record with one author stored is too short to say none are shared
const authorKey = x => norm(typeof x === 'string' ? x : x?.name || [x?.family, x?.given].filter(Boolean).join(' ')).replace(/[.,]/g, '').replace(/\s+/g, ' ');

/**
 * Why a look-alike pair may be one patient, from stored values only: { where: [..], same: [..], followUp } as short phrases.
 * `where`: the reports' country, treating centre and recruitment years where the study table has those columns (else that it does not
 * record them), shared authors where both records list their authors, and the years of publication; `same`: up to `most` agreeing values
 * that say most, a size as its dimensions and unit; `followUp`: each row's follow-up and the difference.
 * `studyValue(studyId, columnId)` reads a study table value; `studyColumns` are the study table's columns; `recordOf(studyId)` a report's record.
 */
export function lookAlikeWhy(p, a, b, cols, { studyColumns = [], studyValue = () => null, recordOf = () => null, most = 4 } = {}) {
  const where = [], name = c => c.name || c.label || c.id, label = c => c.label || c.name || '';
  const pick = (re, also = null) => studyColumns.find(c => (re.test(label(c)) || re.test(String(c.id).split('.').pop())) && (!also || also.test(label(c)) || also.test(String(c.id).split('.').pop())));
  const both = c => { const x = studyValue(a.study_id, c.id), y = studyValue(b.study_id, c.id); return said(x) && said(y) ? [x, y] : null; };
  const missing = [];
  for (const [re, what] of [[COUNTRY, 'country'], [CENTRE, 'center']]) {
    const c = pick(re); if (!c) { if (what !== 'country') missing.push(what); continue; }
    const v = both(c);
    if (!v) where.push(`${cap(what)} not recorded for both`);
    else where.push(norm(v[0]) === norm(v[1]) ? `Same ${what}: ${v[0]}` : `${cap(what)}: ${v[0]} and ${v[1]}`);
  }
  // one centre names its country too
  if (where.some(w => w.startsWith('Same center')) && where[0]?.startsWith('Same country')) where.shift();
  const from = pick(PERIOD, FIRST), to = pick(PERIOD, LAST);
  if (!from || !to || from === to) missing.push('recruitment years');
  else {
    const f = both(from), l = both(to);
    if (!f || !l) where.push('Recruitment years not recorded for both');
    else {
      const [fa, fb, la, lb] = [...f, ...l].map(Number), lo = Math.max(fa, fb), hi = Math.min(la, lb);
      where.push(`Recruited ${fa}–${la} and ${fb}–${lb}${lo <= hi ? `, overlap ${lo === hi ? lo : `${lo}–${hi}`}` : ', no overlap'}`);
    }
  }
  if (missing.length) where.push(`${cap(missing.join(' and '))} not recorded`);
  const ra = recordOf(a.study_id), rb = recordOf(b.study_id);
  const la = Array.isArray(ra?.authors) ? ra.authors : [], lb = Array.isArray(rb?.authors) ? rb.authors : [];
  if (la.length > 1 && lb.length > 1) {
    const keys = new Set(lb.map(authorKey)), shared = la.filter(x => keys.has(authorKey(x)));
    where.push(shared.length ? `Shared authors: ${shared.map(x => typeof x === 'string' ? x : authorKey(x)).join(', ')}` : 'No shared authors');
  }
  const ya = ra?.year, yb = rb?.year;
  if (said(ya) && said(yb)) where.push(String(ya) === String(yb) ? `Both published ${ya}` : `Published ${ya} and ${yb}`);
  // a size is said once, as its dimensions and its unit ("Preop size 3 × 2.9 × 2.9 cm"), whichever of its columns agree
  const byName = new Map(cols.map(c => [norm(name(c)), c])), seen = new Set(), same = [];
  for (const c of (p.keys || p.agree).map(id => cols.find(x => x.id === id)).filter(Boolean)) {
    if (same.length >= most) break;
    if (UNIT.test(name(c))) continue;
    const dim = name(c).match(DIM);
    if (dim) {
      const head = dim[1].trim(); if (seen.has(head)) continue; seen.add(head);
      const dims = cols.filter(x => norm(name(x)).startsWith(`${norm(head)}: dimension`)).sort((x, y) => name(x).localeCompare(name(y), undefined, { numeric: true }))
        .map(x => a[x.id]).filter(said), unit = byName.get(`${norm(head)}: unit`);
      same.push(`${head} ${dims.join(' × ')}${unit && said(a[unit.id]) ? ` ${a[unit.id]}` : c.unit ? ` ${c.unit}` : ''}`);
      continue;
    }
    const v = String(a[c.id]).trim(), unit = c.unit ? ` ${c.unit}` : '';
    same.push(SEX_ID(c) ? v : YES.test(v) ? name(c) : `${name(c)} ${v}${unit}`);
  }
  const t = cols.find(c => c.role === 'time');
  let followUp = null;
  if (t && said(a[t.id]) && said(b[t.id])) {
    const x = Number(a[t.id]), y = Number(b[t.id]), unit = t.unit ? ` ${t.unit}` : '';
    followUp = Number.isFinite(x) && Number.isFinite(y)
      ? `${name(t)} ${a[t.id]} and ${b[t.id]}${unit}${x === y ? '' : ` (${y > x ? '+' : '−'}${Math.round(Math.abs(y - x) * 10) / 10})`}`
      : `${name(t)} ${a[t.id]} and ${b[t.id]}${unit}`;
  }
  return { where, same, followUp };
}
const SEX_ID = c => SEX.test(c.id) || SEX.test(c.name || '');
