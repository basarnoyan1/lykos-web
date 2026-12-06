// The Summary page's report parts (plan §4.15j, "A complete summary"), drawn from what lib/results-report.mjs made at export: nothing here
// computes from the research data. Each part says plainly what the project does not hold ("Not stated"), never a blank.
import { lib_html$esc as esc } from "../boot.mjs";
import { lib_dates$day as day } from "../boot.mjs";
import { noteField, wireNote } from './results-overview-view.mjs';

const VERDICT = { a: 'Agrees with the paper', d: 'Differs from the paper', n: 'Not found in the paper' };
const SETTLED = { c: 'Confirmed', k: 'Kept as extracted', d: 'Derived from reported values', n: 'Not in the paper', f: 'Read from a figure' };
const num = n => Number(n || 0).toLocaleString('en-US');

// ---- A value's source (item 1): its check against the paper, its page and quote, and whether a person checked it ----------------------
/** A value as its row shows it: a press that opens its source when the review checked it, else its text. */
export const valueHtml = r => (r.c ? `<button type="button" class="rv-val" data-rv-src="${esc(r.field)}">${esc(r.text)}</button>` : esc(r.text));
/** The count of values whose quote the page leaves to the app (only those that feed an analysis, a table or a figure carry one). */
export function sourcesLine(snap) {
  const c = snap.sourceCounts;
  if (!c?.checked && !c?.person) return '';
  return `<p class="meta">${esc(`${num(c.checked)} values checked against the papers${c.person ? `, ${num(c.person)} by a person` : ''}; the quotes of the ${num(c.quoted)} that feed an analysis, a table or a figure are here${c.unquoted ? `, ${num(c.unquoted)} more in the app` : ''}`)}</p>`;
}
let quotes = null;
/** The quotes' own part, inflated once, when a source first opens (lib/results-page.mjs LATER). */
const quotesReady = () => (quotes ||= (window.__lykosPart?.('rv-ev') || Promise.resolve('')).then(t => (t ? JSON.parse(t) : {})).catch(() => ({})));
export function wireSources(page, ctx, study) {
  page.querySelectorAll('[data-rv-src]').forEach(b => { b.onclick = () => openSource(ctx, study, b.dataset.rvSrc); });
}
function openSource(ctx, study, field) {
  const r = study.values.flatMap(g => g.rows).find(x => x.field === field);
  if (!r?.c) return;
  const [v, pageNo, settled, person, hasQuote] = r.c;
  const facts = [['Value', esc(r.text)], ['Check against the paper', esc(VERDICT[v] || 'Not checked against the paper')], ['Settled', esc(SETTLED[settled] || 'Not settled')],
    ['Page', esc(pageNo === '' ? 'Not stated' : String(pageNo))], ['Person check', esc(person ? 'Checked by a person' : 'No person check recorded')]];
  const said = hasQuote === 1 ? '…' : hasQuote === 0 ? 'In the app: the page holds the quotes of values that feed an analysis, a table or a figure' : 'The check quotes no passage';
  const pane = ctx.showPane({ title: r.label, body: `${ctx.pairsOf(facts)}<section class="paper-sheet-abstract"><h4>Quote</h4><p class="rv-quote" id="rv-quote">${esc(said)}</p></section>${noteField(ctx.snap, `value:${study.id}:${field}`, `${study.label}, ${r.label}`)}` });
  wireNote(ctx.snap, pane);
  if (hasQuote === 1) quotesReady().then(all => { const el = pane.querySelector('#rv-quote'); if (el) el.textContent = all?.[study.id]?.[field] || 'Not in this page'; });
}

// ---- Protocol: registration and declarations, amendments, methods as run (items 2-4, 16) ---------------------------------------------
const OPS = { add: 'Added', del: 'Removed', change: 'Changed' };
const longDay = iso => day(`${iso}T12:00:00Z`) || iso;   // lib/dates.mjs: the app's own way of writing a day
/** The Protocol page's parts after its criteria: what PRISMA 2020 items 24 to 27 ask, the amendments and the methods as they ran. */
export function protocolReport(snap, ctx) {
  const r = snap.report || {}, d = r.declarations || {}, a = r.amendments, m = r.methods;
  const or = (v, none = 'Not stated') => esc(v || none);
  let html = `<h2>Registration and declarations</h2>${ctx.pairsOf([['Registration', or(d.registration || snap.protocol?.registration, 'Not registered')], ['Funding', or(d.funding)],
    ['Competing interests', or(d.conflicts)], ['Data availability', or(d.data)], ['Author contributions', or(d.contributions)]])}`;
  if (a) {
    const versions = a.list.map(x => ctx.cellTable(`Version ${x.v}`, ['Field', 'Change', 'Before', 'After'], x.rows.map(row => `<tr><td>${esc(row.label)}</td><td>${esc(OPS[row.op] || row.op)}</td><td>${esc(row.before || '–')}</td><td>${esc(row.after || '–')}</td></tr>`)));
    html += `<h2>Amendments<span class="meta"> ${esc(a.versions > 1 ? `${a.versions} versions` : 'one version')}</span></h2>`
      + (a.list.length ? a.list.map((x, i) => `<h3>${esc(`Version ${x.v}, ${longDay(x.at)}`)}</h3>${versions[i]}`).join('') : '<p>No amendment to the question or the criteria</p>')
      + (a.other ? `<p class="meta">${esc(`${a.other} more ${a.other === 1 ? 'version' : 'versions'} changed only the working log, which stays in the app`)}</p>` : '');
  }
  if (m) {
    html += `<h2>Methods as run</h2>${ctx.pairsOf(m.plan.map(([k, v]) => [k, or(v)]))}`
      + (m.analyses.length ? `<div class="rv-wide">${ctx.cellTable('Pooled results', ['Analysis', 'k', 'Estimate (95% CI)', 'Prediction interval', 'Model'],
        m.analyses.map(x => `<tr><td>${esc(x.title)}</td><td>${esc(x.k ?? '–')}</td><td>${esc(x.estimate || '–')}</td><td>${esc(x.pi || '–')}</td><td>${esc(x.details.map(([k, v]) => `${k} ${v}`).join('; ') || '–')}</td></tr>`))}</div>` : '<p>No pooled result</p>');
  }
  return html;
}

// ---- Searches: the rest of PRISMA-S (item 5) -------------------------------------------------------------------------------------------
/** The citation searches, the records each source counted, the duplicates and the strategy's facts, under the strategies. */
export function searchReport(snap, ctx) {
  const reps = snap.report?.prismaS || [];
  if (!reps.length) return '';
  return reps.map(rep => {
    const f = rep.facts || {}, n = v => (v == null ? '–' : num(v));
    const facts = [['Last search', esc(f.lastSearched || 'Not stated')], ['Limits and filters', esc(f.limits || 'Not stated')], ['Peer review of the strategy', esc(f.press ? 'Yes (PRESS)' : 'No')],
      ['Other sources', esc(f.otherSources || 'Not stated')], ['Deduplication', esc(f.dedup || 'Not stated')], ['Duplicates removed', esc(rep.duplicates == null ? 'Not stated' : num(rep.duplicates))],
      ['Records identified', esc(rep.rule || 'Not stated')]];
    const counted = rep.counted.length ? ctx.cellTable('Records by source', ['Source', 'Kind', 'Runs', 'Retrieved', 'Counted'], rep.counted.map(c => `<tr><td>${esc(c.source)}</td><td>${esc(c.kind)}</td><td>${n(c.runs)}</td><td>${n(c.retrieved)}</td><td>${n(c.records)}</td></tr>`)) : '';
    const cites = rep.citation.length ? ctx.cellTable('Citation searches', ['Day', 'Direction', 'Seed papers', 'Retrieved', 'New'], rep.citation.map(c => `<tr><td>${esc(c.date ? longDay(c.date) : 'Not stated')}</td><td>${esc(c.direction || '–')}</td><td>${n(c.seeds)}</td><td>${n(c.retrieved)}</td><td>${n(c.fresh)}</td></tr>`)) : '<p>No citation search</p>';
    return `<div class="rv-doc rv-search-report"><h2>How the searches were run</h2>${ctx.pairsOf(facts)}<h3>Records by source</h3>${counted || '<p>Not stated</p>'}<h3>Citation searching</h3>${cites}</div>`;
  }).join('');
}
