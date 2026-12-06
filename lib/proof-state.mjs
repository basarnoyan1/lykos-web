// The proof checker's state in the app (31 Oct 2026): `.lykos/proofs/state.json.gz`, written by tools/lykos-proof.mjs (lykos verify proof,
// and after every change file applied), read once per change of the file and shown per value in the extraction details with the same words
// the command line uses (lib/proof/reconcile.mjs). Nothing is proved here: the app shows what the checker found, beside what was recorded.
import { lib_projects$activeFolder as activeFolder } from "../boot.mjs";
import { lib_gzip$textOf as textOf } from "../boot.mjs";
import { reconcile } from './proof/reconcile.mjs';
import { checkFor } from './value-accuracy.mjs';
import { store$onProjectClose as onProjectClose } from "../boot.mjs";
import { lib_cells$checkAt as checkAt, lib_cells$valueOf as valueOf } from "../boot.mjs";

export const STATE_FILE = '.lykos/proofs/state.json.gz';
let reader = null;
function forget() { reader?.waiting.clear(); reader = null; }
onProjectClose(forget);

/** The state as last read for this folder. Concurrent requests for it share one read. */
export function proofState(then = null, folder = activeFolder()) {
  if (!folder) return null;
  if (reader?.folder !== folder) {
    forget();
    reader = { folder, key: '', state: null, loading: null, waiting: new Set() };
  }
  const active = reader;
  if (then) active.waiting.add(then);
  if (!active.loading) active.loading = (async () => {
    let changed = false;
    try {
      const st = await folder.stat(STATE_FILE);
      if (active !== reader) return;
      if (!st?.exists || st.dir) { changed = !!active.state; active.key = ''; active.state = null; return; }
      const key = `${st.mtime ?? ''}:${st.size ?? ''}`;
      if (key === active.key) return;
      const json = await textOf(await folder.read(STATE_FILE));
      if (active !== reader) return;
      active.state = JSON.parse(json); active.key = key; changed = true;
    } catch { /* unreadable or half written: the next look reads it */ } finally {
      active.loading = null;
      const fns = [...active.waiting]; active.waiting.clear();
      if (changed && active === reader) for (const f of fns) { try { f(); } catch { /* a closed panel */ } }
    }
  })();
  return active.state;
}

export async function proofStateReady(folder = activeFolder()) {
  if (!folder) return null;
  proofState(null, folder);
  const active = reader;
  await active.loading;
  return active === reader ? active.state : null;
}

/** The value key of a cell as the checks name it ("age", "o1_end_mean@arm1") from its column id ("t_x.o1_end_mean@arm1"). */
export function valueKey(columnId) {
  const [base, arm] = String(columnId || '').split('@');
  return `${base.slice(base.indexOf('.') + 1)}${arm ? `@${arm}` : ''}`;
}

const tableOfColumn = id => typeof id === 'string' && id.includes('.') ? id.slice(0, id.indexOf('.')) : 'default';

/** The reconciled status of one cell, or null when the checker has no state for its study. */
export function cellProof(state, s, paperId, columnId, value) {
  const st = state?.studies?.[paperId];
  const template = st?.template || s?.templates?.[0]?.id;
  if (!st || (template && template !== tableOfColumn(columnId))) return null;
  const key = valueKey(columnId);
  const v = String(value ?? ''), field = checkFor(checkAt(s, `${paperId}:${columnId}`) ?? undefined, v, valueOf(s, { study: paperId, column: columnId })?.qualifier);
  return reconcile(st.values?.[key], field, v);
}

const locks = new WeakMap();

/**
 * The pages a value's proof may open: [{ page, quote, paperId, source }], `paperId` the record whose PDF holds the page, `source` the premise's
 * source ('' for the main report). Work queue row 84 (c): a premise
 * names its source only when it is not the main report (lib/proof/text-index.mjs sourceName: '' for the main), so a premise with no source is
 * on a page of the main report's PDF, whatever else the trial cites; it opens when the checker read that very PDF (the lock's hashes agree).
 * A premise in a linked report kept as its own text (made from that report's PDF) opens that report's PDF; the reader checks its bytes
 * against the record's hash. A page of an appended report, a supplement, a registry record or an abstract is named, not opened: no PDF of
 * the checker's is known to hold it. `papers` (the project's records) finds a linked report by its name.
 */
export async function primaryProofPages(state, paper, columnId, value, folder = activeFolder(), { papers = null } = {}) {
  const study = state?.studies?.[paper?.id], entry = study?.values?.[valueKey(columnId)], main = study?.sources?.find(s => s.kind === 'main');
  if (!folder || !study || (study.template && study.template !== tableOfColumn(columnId)) || entry?.value !== String(value) || !['proven', 'interpretation'].includes(entry.status)) return [];
  const hashed = p => !!p?.pdfRel && /^[a-f0-9]{64}$/.test(p.pdfHash || '');
  // a state of a checker that names a premise's source (31 Oct 2026, d062c7a6): an unnamed premise is the main report's; an older state's
  // unnamed premise of a trial of several sources is plain text
  const named = String(state?.checker?.kernel || '') >= 'kernel-2026-10-31';
  const mainOk = !!main && main.file === study.text && main.name === paper.label && !!study.root && hashed(paper);
  const pages = new Map(), add = (paperId, p, own) => { const source = own ? '' : p.source, k = `${source}|${p.page}`; if (!pages.has(k)) pages.set(k, { page: p.page, quote: p.text || '', paperId, source, own }); };
  for (const claim of entry.proof || []) for (const p of claim.ok ? claim.premises || [] : []) {
    if (!['source', 'quote'].includes(p.kind) || !Number.isSafeInteger(p.page) || p.page < 1) continue;
    if (!p.source || p.source === main?.name) { if (mainOk && (p.source || named || study.sources.length === 1)) add(paper.id, p, true); continue; }
    const src = study.sources.find(z => z.name === p.source);
    if (src?.kind !== 'report' || !src.file || src.file === study.text) continue;
    const rec = linkedReport(papers, paper.id, src.name);
    if (hashed(rec)) add(rec.id, p, false);
  }
  if (!pages.size) return [];
  const list = [...pages.values()];
  // the main report's pages only while the lock agrees: the reader verifies the actual PDF bytes against paper.pdfHash before rendering
  if (list.some(x => x.own) && !(await lockAgrees(folder, study, paper))) return strip(list.filter(x => !x.own));
  return strip(list);
}
const strip = list => list.map(({ own, ...x }) => x);
/** The record of a linked report named `name` ("Mueller 2008 (linked report)", tools/fulltext.mjs trialSources) among the trial's. */
function linkedReport(papers, trialId, name) {
  const base = String(name || '').replace(/ \(linked report\)$/, '');
  return (papers || []).find(p => p.reportOf === trialId && p.id !== trialId && (p.label || p.id) === base) || null;
}
async function lockAgrees(folder, study, paper) {
  const path = '.lykos/proofs/lock.json';
  try {
    const stat = await folder.stat(path);
    if (!stat?.exists || stat.dir) return false;
    const revision = `${stat.mtime}:${stat.size}`;
    let cached = locks.get(folder);
    if (!cached || cached.revision !== revision) {
      cached = { revision, data: folder.read(path).then(bytes => JSON.parse(new TextDecoder().decode(bytes))) };
      locks.set(folder, cached);
    }
    const lock = (await cached.data).studies?.[paper.id];
    return !!lock && lock.root === study.root && lock.pdf === paper.pdfRel && lock.pdfSha256 === paper.pdfHash && lock.text === study.text && lock.label === paper.label;
  } catch { locks.delete(folder); return false; }
}

/**
 * What is still open in the checker's state, over `studies` ([{ id, label }]): values not proven, in error or contradicted, and the paper's own
 * contradictions (`paper` findings of level conflict). { values, unproven, error, contradicted, rows: [{ id, label, error, unproven, contradicted,
 * open, at }] }, the rows the studies with something open, most open first; `at` is the value key to open (the worst first). Null with no state.
 */
export function openValues(state, studies, scope = null) {
  if (!state?.studies) return null;
  const out = { values: 0, proven: 0, interpretation: 0, axiom: 0, unproven: 0, error: 0, contradicted: 0, stale: 0, rows: [], paperFindings: [] };
  const columns = scope ? new Map(scope.columns.map(c => [valueKey(c.id), c.id])) : null;
  let seen = 0, scoped = false;
  for (const p of studies) {
    const st = state.studies[p.id];
    if (!st || (scope && scope.id !== (st.template || scope.legacyTable))) continue;
    scoped = true;
    const row = { stale: 0, id: p.id, label: p.label, error: 0, unproven: 0, contradicted: 0, open: 0, at: '', items: [] };
    for (const [key, v] of Object.entries(st.values || {})) {
      let status = v.status, now = v.value;
      if (scope) {
        const base = key.split(/[~@]/, 1)[0], column = columns.get(base);
        // scope.cellValue (lib/cells.mjs valueOf over a reference; not named valueOf, which every object has) or, for older callers, the values map by key
        const tail = key.slice(base.length), a = /@(arm\d+)$/.exec(tail), o = /^~(.*)$/.exec(a ? tail.slice(0, a.index) : tail);
        const current = !column ? null : scope.cellValue ? scope.cellValue({ study: p.id, column, outcome: o ? o[1] : null, arm: a ? a[1] : null })
          : scope.values?.[`${p.id}:${column}${tail}`];
        if (!current) continue;
        now = scope.cellValue ? current.reported : current.reported_value;
        if (String(now ?? '') !== String(v.value ?? '')) status = 'stale';
      }
      seen++;
      if (['proven', 'interpretation', 'axiom'].includes(status)) { out[status]++; continue; }
      const r = status === 'error' ? 4 : status === 'conflict' ? 3 : status === 'stale' ? 2 : 1;
      if (r === 4) row.error++; else if (r === 3) row.contradicted++; else if (r === 2) row.stale++; else row.unproven++;
      // the value and the checker's own finding beside it: what a list opened from a count shows (views/extraction-open-list.mjs)
      const f = (v.findings || []).find(x => x.level === status) || (v.findings || []).find(x => x.level && x.level !== 'warn');
      row.items.push({ key, rank: r, status: r === 4 ? 'error' : r === 3 ? 'contradicted' : r === 2 ? 'stale' : 'unproven', value: String(now ?? ''), why: String(f?.text || '').slice(0, 160) });
    }
    const paperConflicts = (st.paper || []).filter(f => f.level === 'conflict');
    if (paperConflicts.length) out.paperFindings.push({ id: p.id, label: p.label, pdf: !!p.pdf, findings: paperConflicts.map(f => f.text || f.kind || '') });
    row.open = row.error + row.unproven + row.contradicted + row.stale;
    out.error += row.error; out.unproven += row.unproven; out.contradicted += row.contradicted; out.stale += row.stale;
    if (row.open) {
      row.items.sort((a, b) => b.rank - a.rank);
      row.at = row.items[0].key; out.rows.push(row);
    }
  }
  out.rows.sort((a, z) => z.open - a.open || z.error - a.error || String(a.label).localeCompare(String(z.label)));
  return !scope || scoped ? { ...out, values: seen } : null;
}

/** Test seam: forget what was read. */
export const _reset = forget;
