// "Review stages" drawn (plan §2, Home page): the review's stages as one unboxed line of work, as the workflows draw a run and
// Dependencies draws its layers: each stage a node ringed in its state's colour, its headline figure, a small chart that answers the
// stage's question and at most one action. lib/overview-stages.mjs says what each stage holds; this draws it and wires it. It loads with
// the Overview of a review (views/overview.mjs `prepare`), never at start-up.
//
// Layout (2026-10-18): the stages are rows of one vertical run, its line through their nodes, each row's words, chart and action in columns
// every row shares; the page splits in two beside Submission readiness, Needs attention, Tasks and Recent when wide enough (pageSplit), and a
// narrow run puts each chart under its words (RUN_ROW_MIN); each chosen by measuring, never by a breakpoint. The charts are SVG in the house figure
// style (lib/figure-style.mjs tokens; colours from the --fig-* variables through the c-* classes): marks only, placed in percent of their
// track so they are drawn crisp at any width and scale with no measuring; their words are HTML text in the interface's type scale.
import { lib_ui_components$uiLink as uiLink } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar } from "../boot.mjs";
import { lib_html$esc as esc } from "../boot.mjs";
import { lib_arrive$arriveOf as arriveOf } from "../boot.mjs";
import { glyph } from './status-marks.mjs';
import { lib_icons$icon as icon } from "../boot.mjs";
import { figureTokens } from './figure-style.mjs';
import { STAGE_MARK, stageCards } from './overview-stages.mjs';
import { standingFacts, readinessFacts, cardKeeper, sameKey, FACT_SECTIONS, FACT_CARDS } from './overview-facts.mjs';
import { readImpactFactor } from './readiness-score.mjs';
import { store$update as update } from "../boot.mjs";
import { warm, forget as forgetWarm } from './warm-start.mjs';
export { warm, forgetWarm };   // views/overview.mjs serves its first draw's progress answers through it (the module is here before that draw)
import { standingOf, standingNeeded, fetchStanding } from './journal-standing.mjs';
import { closable } from './one-open.mjs';

export { standingFacts, stageCards, readinessFacts, cardKeeper, sameKey, FACT_SECTIONS, FACT_CARDS };

/** A stage's row holds its node, its words, its chart and its action side by side when the run is at least this wide; narrower, the chart goes under the words. */
export const RUN_ROW_MIN = 600;   // a chart's track is then at least about 100 px beside the words
/** Whether a run `width` pixels wide holds each stage's chart beside its words. */
export const runRow = width => width >= RUN_ROW_MIN;
/** The page splits into the run and a column for readiness and what needs a person when it is at least this wide (pageSplit). */
export const SPLIT_MIN = 760;   // the grade and what needs a person stay in view from a 980 px window; a narrow run stacks each chart under its words
/** Whether a page `width` pixels wide holds the run beside the column. */
export const pageSplit = width => width >= SPLIT_MIN;
/** From this width the side column is two (W6 review): the free width carries what needs a person. */
export const WIDE_MIN = 1640;
export const pageLayout = width => width >= WIDE_MIN ? 'wide' : pageSplit(width) ? 'split' : 'stack';

const T = figureTokens(null, { medium: 'screen' });
const DOT = T?.dot ?? 3.5, CI = T?.line?.ci ?? 1.25, AXIS = T?.line?.axis ?? 1;
const p = x => `${(Math.max(0, Math.min(1, x)) * 100).toFixed(2)}%`;
const BAR_H = 8;
/** A track of a chart row: an SVG as wide as its cell, holding marks only. */
const track = (inner, h = BAR_H + 2) => `<svg class="ov-mk" width="100%" height="${h}" aria-hidden="true" focusable="false">${inner}</svg>`;
const bg = `<rect class="c-band" x="0" y="1" width="100%" height="${BAR_H}" rx="1"/>`;
const SHADE = ['c-cat1', 'c-cat3', 'c-cat2', 'c-cat4', 'c-cat0'];
const segClass = s => s.tone ? `c-rob-${s.tone === 'critical' ? 'bad ov-critical' : s.tone}` : s.shade === 'filled' ? 'c-bar' : s.shade === 'nr' ? 'c-cat3' : s.shade === 'none' ? 'ov-empty' : SHADE[s.shade] || 'c-cat2';
// every mark answers the pointer (lib/chart-interact.mjs): its words on hover, the records behind it (or its stage's page) on a press
let goOf = '';
const opens = (x, label) => x.ids?.length ? ` data-chart-ids="${esc(x.ids.join(' '))}" data-chart-label="${esc(label)}"` : x.go || goOf ? ` data-chart-go="${esc(x.go || goOf)}"` : '';
const segs = list => { let x = 0; return list.map(s => { const r = `<rect class="${segClass(s)}" x="${p(x)}" y="1" width="${p(s.share)}" height="${BAR_H}" shape-rendering="crispEdges"${s.tip ? ` data-chart-tip="${esc(s.tip)}"` : ''}${s.ids?.length ? opens(s, s.tip || s.level) : ''}/>`; x += s.share; return r; }).join(''); };
const row = (r, mark, cls = '') => `<div class="ov-cr${cls}"${r.tip ? ` title="${esc(r.tip)}"` : ''}${opens(r, r.value != null && r.value !== '' ? `${r.label}: ${r.value}` : r.label)} tabindex="0"><span class="ov-cl">${esc(r.label)}</span>${mark}<span class="ov-cv">${esc(r.value ?? '')}</span></div>`;
const more = n => (n ? `<p class="ov-chart-more">${n} more</p>` : '');
const swatch = s => `<svg class="ov-sw" width="8" height="8" aria-hidden="true" focusable="false"><rect class="${segClass(s)}" x="0" y="0" width="8" height="8"/></svg>`;
const key = r => (r.key ? `<p class="ov-key">${r.segments.map((s, i) => `<span class="ov-key-i">${swatch(s)}${esc(r.key[i] || '')}</span>`).join(' ')}</p>` : '');
const diamond = (x, cls) => `<svg x="${p(x)}" y="0" width="1" height="16" overflow="visible"><polygon class="${cls}" points="${-DOT - 1},8 0,${7 - DOT} ${DOT + 1},8 0,${9 + DOT}"/></svg>`;

/** The chart of one card, or ''. */
function chartHtml(c, label, go = '') {
  if (!c) return '';
  goOf = go;
  const wrap = (rows, cls = '') => `<div class="ov-chart chart-svg${cls}" role="img" aria-label="${esc(label)}">${rows}</div>`;
  if (c.kind === 'funnel' || c.kind === 'bars') return wrap(c.rows.map(r => row(r, track(`${bg}<rect class="${r.last ? 'c-ink' : 'c-bar'}" x="0" y="1" width="${p(r.share)}" height="${BAR_H}" rx="1" shape-rendering="crispEdges"/>`))).join(''));
  if (c.kind === 'stack') return wrap(c.rows.map(r => row(r, track(segs(r.segments)))).join(''));
  if (c.kind === 'segments') return wrap(c.rows.map(r => row(r, track(`${bg}${segs(r.segments)}`), r.gap ? ' ov-cr-gap' : '') + key(r)).join('')) + more(c.more);
  if (c.kind === 'gauge') return wrap(row(c, track(`${bg}<rect class="${c.over ? 'ov-over' : 'c-bar'}" x="0" y="1" width="${p(c.share)}" height="${BAR_H}" shape-rendering="crispEdges"/><svg x="100%" y="0" width="1" height="${BAR_H + 2}" overflow="visible"><rect class="c-ink" x="-1" y="0" width="1" height="${BAR_H + 2}"/></svg>`)));
  if (c.kind === 'forest') {
    const line = r => (r.ref != null ? `<line class="c-grid" x1="${p(r.ref)}" x2="${p(r.ref)}" y1="0" y2="16" stroke-width="${AXIS}"/>` : '');
    const rows = c.rows.map(r => row(r, track(r.est == null ? line(r) : `${line(r)}<line class="${r.stale ? 'ov-stale' : 'c-line'}" x1="${p(r.lo)}" x2="${p(r.hi)}" y1="8" y2="8" stroke-width="${CI}"/>${diamond(r.est, r.stale ? 'ov-stale-mark' : 'c-dot')}`, 16), r.stale ? ' ov-cr-stale' : '')).join('');
    const axis = c.axis ? `<div class="ov-cr ov-axis" aria-hidden="true"><span class="ov-cl"></span><span class="ov-ticks"><span>${esc(c.axis.ticks[0])}</span><span>${esc(c.axis.ticks[1])}</span></span><span class="ov-cv"></span></div>` : '';
    return wrap(rows + axis, ' ov-forest') + more(c.more);
  }
  if (c.kind === 'grade') {
    const marks = r => `<svg class="ov-grade" width="${4 * 12}" height="12" aria-hidden="true" focusable="false">${[0, 1, 2, 3].map(i => `<circle class="${i < r.filled ? 'c-dot' : 'ov-ring'}" cx="${6 + i * 12}" cy="6" r="4.5"/>`).join('')}</svg>`;
    return wrap(c.rows.map(r => row(r, marks(r), r.none ? ' ov-cr-none' : '')).join(''), ' ov-chart-grade') + more(c.more);
  }
  if (c.kind === 'marks') return wrap(c.rows.map(r => `<div class="ov-cr"${r.tip ? ` title="${esc(r.tip)}"` : ''}><span class="pipe-dot ov-mark" data-mark="${esc(r.mark)}" aria-hidden="true">${glyph(r.mark)}</span><span class="ov-cw">${esc(r.label)}&ensp;<span class="ov-cs">${esc(r.value)}</span></span></div>`).join(''), ' ov-chart-marks') + more(c.more);
  return '';
}

/** What a chart says, for a screen reader: its rows' tips, or label and value. */
const chartWords = c => !c ? '' : c.kind === 'gauge' ? c.tip : (c.rows || []).map(r => r.tip || `${r.label} ${r.value ?? ''}`.trim()).join('; ');

const actHtml = c => (c.action ? uiLink({ id: `ov-st-${c.id}-act`, label: c.action.label, icon: 'chevron-right', attrs: { 'data-stage-act': c.action.id } }) : '');   // the action's id: a card's id named the card, so "Rebuild changed" opened the page
const dataOf = c => `data-stage="${esc(c.id)}" data-mark="${esc(c.mark)}" data-stage-go="${esc(c.go)}"${c.arrive ? ` data-stage-arrive="${esc(c.arrive.kind)}" data-stage-arrive-text="${esc(c.arrive.text)}"` : ''}${c.show ? ` data-stage-show="${esc(c.show)}"` : ''}${c.action?.slot ? ` data-stage-slot="${esc(c.action.slot)}"` : ''}`;

// Keep the selected stage through an Overview repaint. Clicking it again leaves the list closed.
const openStages = new Set();   // more than one when closing an upper stage would have moved the pressed row (closable)
/** The readiness rows a person opened (id: open?): drawn again as they were, so the page comes back as it was left (scroll sweep, 7 Nov 2026). */
const readyOpen = new Map();

/** What a stage's status says: done or not started in a word; what needs a person in its own words. */
const said = c => (c.mark === 'passed' ? 'Done' : c.mark === 'pending' ? (c.sub && c.share ? c.sub : 'Not started') : c.sub || STAGE_MARK[c.mark]);
const statusOf = c => { const t = String(said(c) || ''); return t.charAt(0).toUpperCase() + t.slice(1); };   // sentence case, like every other status word

/**
 * A stage whose work is done can still hold a part of Submission readiness that is not (the Sham review, 28 Nov 2026: nine stages read
 * Done beside "79 Needs work": its 11,704 values checked by no person, the journal's statements unfilled). Each open part of readiness
 * (`open`: readinessFacts parts) goes to the stage it opens, the stage of its own id first, else the first that opens its page; that stage
 * shows its open check count, with each finding available when expanded.
 */
function withOpen(cards, open) {
  const by = new Map();
  for (const x of open) {
    const c = cards.find(c => c.id === x.go) || cards.find(c => c.go === x.go);
    if (c) by.set(c, [...(by.get(c) || []), x]);
  }
  return cards.map(c => { const o = by.get(c); if (!o || c.mark !== 'passed') return c;
    const tip = o.map(x => `${x.label}: ${x.detail}`).join('. ');
    return { ...c, mark: 'warning', open: o, sub: `${o.length} open ${o.length === 1 ? 'check' : 'checks'}`, subTip: c.subTip ? `${c.subTip}. ${tip}` : tip }; });
}
/** The parts of Submission readiness the last readinessSection found open (assessed and short of their points); none before it ran. */
export const openReadiness = () => (readyMemo.value?.parts || []).filter(x => x.assessed !== false && x.open);

/**
 * One stage of the project page (2026-10-21, direction A, after Linear's and Plane's project pages on Mobbin): a row of a table, its page's icon,
 * its name, its result, its status (a glyph in its colour beside an ink word, 31 Oct 2026) and how far along it is on one line, columns shared by
 * every row; pressing the row unfolds its chart, note and action under it.
 */
function stepHtml(c) {
  const open = openStages.has(c.id), id = esc(c.id), words = [c.label, STAGE_MARK[c.mark], c.figure, c.sub].filter(Boolean).join(', ');
  return `<li class="ov-st ov-step" ${dataOf(c)} data-open="${open}">
    <button type="button" class="ov-step-toggle" id="ov-sh-${id}" aria-expanded="${open}" aria-controls="ov-sb-${id}" data-words="${esc(words)}">
      <span class="ov-step-ic pipe-dot" data-mark="${esc(c.mark)}" aria-hidden="true">${glyph(c.mark)}</span><span class="ov-step-name">${esc(c.label)}</span><span class="ov-step-fig">${esc(c.figure)}</span><span class="ov-step-state" data-mark="${esc(c.mark)}"${c.subTip ? ` title="${esc(c.subTip)}"` : ''}><span class="ov-step-word">${esc(statusOf(c))}</span></span>${icon('chevron-right', { size: 14 })}</button>
    <div class="ov-step-body" id="ov-sb-${id}" role="region" aria-labelledby="ov-sh-${id}"${open ? '' : ' hidden'}>${chartHtml(c.chart, chartWords(c.chart) || c.label, c.go)}${c.note ? `<p class="ov-st-note"${c.noteTip ? ` title="${esc(c.noteTip)}"` : ''}>${esc(c.note)}</p>` : ''}
      ${(c.open || []).map(x => `<p class="ov-st-note"><strong>${esc(x.label)}</strong> ${esc(x.detail)}</p>`).join('')}
      <div class="ov-step-act">${c.action ? `<span class="ov-step-link">${actHtml(c)}</span>` : ''}<span class="ov-step-link">${uiLink({ id: `ov-st-${c.id}-open`, label: `Open ${c.label.replace(/^./, ch => ch.toLowerCase())}`, icon: 'chevron-right', attrs: { 'data-stage-open': c.id } })}</span></div></div>
  </li>`;
}

/**
 * The stages as a checklist (4 Dec 2026, after the setup guides of Front, HoneyBook and Searchable on Mobbin): the stages in the order the work
 * happens, each led by its status mark; one continuous bar for how many are done; what to do next a card of its own above them.
 */
export function runHtml(cards, { next = null, open = [] } = {}) {
  const shown = withOpen(cards, open);
  const done = shown.filter(c => c.mark === 'passed').length;
  const head = uiBar({ kind: 'head', id: 'ov-progress-head', cls: 'panel-head', label: 'Review stages',
    lead: { title: 'Review stages', level: 'h2' },
    status: shown.length ? { text: `${done} of ${shown.length} complete`, ch: 16 } : undefined });
  if (!shown.length) return head;
  // one segment per stage in the order the work happens, filled in its state (done, open checks, not started): how far the review is and
  // where it stands, in one strip (owner, 6 Dec 2026, on a bar under each stage's name: "i didnt like those lines")
  const progress = `<div class="ov-stage-progress" role="progressbar" aria-label="Completed review stages" aria-valuemin="0" aria-valuemax="${shown.length}" aria-valuenow="${done}" aria-valuetext="${done} of ${shown.length} stages complete">${shown.map(c => `<span class="ov-seg" data-mark="${esc(c.mark)}" title="${esc(`${c.label}: ${said(c)}`)}"></span>`).join('')}</div>`;
  // the whole card is the one press target (owner, 5 Dec 2026: "that card should be fully a button")
  const nextRow = next?.text ? `<div class="ov-next"><button type="button" id="ov-next" class="ov-next-task"><span class="ov-next-label">Up next</span>
    <span class="ov-next-title">${esc(next.title || next.text)}</span>${icon('chevron-right', { size: 16 })}
    ${next.detail ? `<span id="ov-next-detail">${esc(next.detail)}</span>` : ''}</button></div>` : '';
  return `${head}${progress}${nextRow}<div class="ov-stages"><div class="ov-cols" aria-hidden="true"><span></span><span>Stage</span><span>Result</span><span>Status</span><span></span></div>
    <ol class="ov-run" id="ov-pipeline" aria-label="Review stages" data-wrap="row">${shown.map(stepHtml).join('')}</ol></div>`;
}

const BAND = { A: 'good', B: 'good', C: 'unclear', D: 'bad', F: 'bad' };
const num1 = v => (Math.round(Number(v) * 10) / 10).toLocaleString('en');
/**
 * The journal on its line, then what is known of its standing as label and value rows, never one line of parts: the impact factor a person
 * gave (Change), else OpenAlex's 2-year citedness; then the tier the figure puts it in. Nothing is drawn for a value not known.
 */
const standingHtml = r => {
  if (!r.journal) return '<span class="ov-ready-for">No target journal</span>';
  const t = r.tier, own = t?.from === 'impact factor';
  const set = label => `<button type="button" class="link" id="ov-ready-if">${label}</button>`;
  const sj = r.sjr;   // SCImago's rank, from the file imported in Settings > Sources (lib/sjr.mjs), cited in its label
  // OpenAlex's figures are named as OpenAlex names them; a citedness the h-index shows to be diluted (meeting abstracts, supplements
  // counted as items) says so (lib/readiness-score.mjs tierOf, 31 Oct 2026: Neurology read 1.34 and was called Standard)
  const rows = [
    ...(own ? [['Impact factor', `${esc(num1(t.value))}${t.source ? ` (${esc(t.source)})` : ''} ${set('Change')}`]] : t || r.journal ? [['Impact factor', `Not entered ${set('Enter')}`]] : []),
    ...(t && !own && t.citedness != null ? [['OpenAlex 2-year mean citedness', `${esc(Number(t.citedness).toLocaleString('en', { maximumFractionDigits: 2 }))}${t.unreliable ? ' (not used: low for its h-index; OpenAlex counts meeting abstracts and supplements as items)' : ''}`]] : []),
    ...(t && !own && t.hIndex != null ? [['OpenAlex h-index', esc(String(t.hIndex))]] : []),
    ...(sj?.sjr != null ? [[`SJR (SCImago${sj.year ? ` ${esc(sj.year)}` : ''})`, esc(sj.sjr.toLocaleString('en', { maximumFractionDigits: 3 }))]] : []),
    ...(sj?.quartile ? [['Quartile', esc(sj.quartile)]] : []),
    ...(t ? [['Tier', `${esc(t.label)}${t.from === 'h-index' ? ', by the h-index' : t.from === 'impact factor' ? '' : ', by the citedness'}`]] : r.standing?.error ? [['Standing', 'Not found']] : []),
  ];
  // what OpenAlex says of the journal (lib/journal-standing.mjs): its publisher and whether it is open access
  const o = r.standing || {};
  if (o.publisher) rows.push(['Publisher', esc(o.publisher)]);
  if (o.v >= 2) rows.push(['Open access', o.oa ? (o.doaj ? 'Yes, in DOAJ' : 'Yes') : 'No']);
  return `<dl class="ov-ready-facts"${o.v >= 2 ? ' title="Publisher and open access: OpenAlex"' : ''}>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
};
/**
 * Submission readiness (lib/readiness-score.mjs): the grade in a ring whose arc is the score; the score and its word, or "Not graded" with
 * the points it could assess; the journal with its standing and tier; why the grade is held, and a manuscript that is not the review; then a
 * row per part, its label, its points on a bar and its value ("—" when not assessed), as the stages' charts draw theirs; what it lacks is
 * the row's tip; a row opens its page.
 */
/** A part's points, whole; a part with something still open never reads as its full points (19.9 is 19.9/20, not 20/20). */
const pointsOf = x => (x.open && Math.round(x.got) >= x.max ? Math.min(x.got, x.max - 0.1).toFixed(1) : String(Math.round(x.got)));
export function readinessHtml(r) {
  if (!r) return '';
  // the score on a four-band scale (the grade words: Not ready, Needs work, Nearly ready, Ready to submit), a tick where it falls; ungraded: the bands empty
  // a small ring: the score's share of 100 (ungraded: the points it could assess, in the track's own grey), the score and its word beside it
  const R = 18, C = 2 * Math.PI * R, share = r.graded ? r.score / 100 : 0, band = BAND[r.letter] || 'unclear';
  const ring = `<svg class="ov-ready-scale" width="44" height="44" viewBox="0 0 44 44" role="img" aria-label="${esc(r.graded ? `Grade ${r.letter}, ${r.score} of 100` : `Not graded: ${r.assessed} of 100 points assessed`)}"><circle class="ov-ring-off" cx="22" cy="22" r="${R}"/>${share > 0 ? `<circle class="ov-ring-on" data-band="${band}" cx="22" cy="22" r="${R}" stroke-dasharray="${(C * share).toFixed(2)} ${C.toFixed(2)}" transform="rotate(-90 22 22)"/>` : ''}</svg>`;
  const chev = icon('chevron-right', { size: 14 });
  const opened = k => (readyOpen.get(k) ? ['true', ''] : ['false', ' hidden']);
  const part = x => `<li class="ov-ready-line${x.assessed ? '' : ' is-na'}" data-ready="${esc(x.id)}" data-open="${opened(x.id)[0]}"><button type="button" class="ov-ready-part" id="ov-rp-${esc(x.id)}" aria-expanded="${opened(x.id)[0]}" aria-controls="ov-rb-${esc(x.id)}">
      <span class="ov-ready-label">${esc(x.label)}</span>
      <span class="ov-ready-pts">${x.assessed ? `${esc(pointsOf(x))}<span class="ov-ready-max">/${x.max}</span>` : '—'}</span>${chev}</button>
    <div class="ov-ready-body" id="ov-rb-${esc(x.id)}" role="region" aria-labelledby="ov-rp-${esc(x.id)}"${opened(x.id)[1]}><p class="ov-ready-detail">${esc(x.detail)}</p>
      <p class="ov-ready-more">${uiLink({ id: `ov-ready-open-${x.id}`, label: `Open ${x.go === 'manuscript' ? 'manuscript' : x.go}`, icon: 'chevron-right', attrs: { 'data-ready-go': x.go } })}</p></div></li>`;
  // the journal and its standing: one more row, closed, so the card holds the score and what to do first
  // the journal's name is the Submission step's, just above; this row is its standing (owner, 2026-10-24: the journal was there twice)
  // (its own key: the Journal requirements part is "journal", and the two shared their ids and open state)
  const journalRow = r.journal ? `<li class="ov-ready-line" data-ready="standing" data-open="${opened('standing')[0]}"><button type="button" class="ov-ready-part ov-ready-journal" id="ov-rp-standing" aria-expanded="${opened('standing')[0]}" aria-controls="ov-rb-standing">
      <span class="ov-ready-label ov-ready-jname" title="${esc(r.journal)}">Journal standing</span><span class="ov-ready-pts">${r.tier ? esc(r.tier.label) : ''}</span>${chev}</button>
    <div class="ov-ready-body" id="ov-rb-standing" role="region" aria-labelledby="ov-rp-standing"${opened('standing')[1]}>${standingHtml(r)}</div></li>` : '';
  const expected = r.expectations?.length ? `. Expected of a ${r.tier.label.toLowerCase()} journal: ${r.expectations.map(e => `${e.label} (${e.met ? 'met' : 'not met'})`).join(', ')}` : '';
  const tip = `Scored from what the app can check against this journal and the review; it does not predict the editors' decision${expected}`;
  const said = r.graded ? `<span class="ov-ready-score">${r.score}</span><span class="ov-ready-word">${esc(r.word)}</span>`
    : `<span class="ov-ready-score">Not graded</span><span class="ov-ready-word">${r.assessed} of 100 points assessed</span>`;
  const notes = (r.caps || []).map(c => `Held at ${c.at}: ${c.why}`);
  // a manuscript that is not the review yet is a fact, not a fault: the journal's requirements wait for the review's manuscript
  // a short label; the reason in its tooltip (owner, 31 Oct 2026: "reduce the prose warnings")
  const waiting = r.fit && !r.fit.ok ? 'Journal requirements: waiting for the manuscript' : '', waitingWhy = r.fit && !r.fit.ok ? String(r.fit.reason || r.fit.name || 'The manuscript in the app is another paper') : '';
  // why the grade is held or missing comes first: it is what a person acts on; the journal's standing is background
  // the journal the paper is scored for, named first (31 Oct 2026: it was only the tooltip of the standing row)
  const target = r.journal ? `<p class="ov-ready-for">For <strong>${esc(r.journal)}</strong></p>` : '';
  return `<div class="ov-ready-top" title="${esc(tip)}">${target}<div class="ov-ready-sum">${ring}<div class="ov-ready-said">${said}</div></div>
      ${notes.map(n => `<p class="ov-ready-cap">${esc(n)}</p>`).join('')}${waiting ? `<p class="meta" title="${esc(waitingWhy)}">${esc(waiting)}</p>` : ''}</div>
    <ul class="ov-ready-parts">${r.parts.map(part).join('')}${journalRow}</ul>`;
}

let readyMemo = { key: null, value: null }, standingAsked = '', sjrMemo = { key: null, value: null };
/**
 * The Submission readiness section of the Overview: its head (with the journal's impact factor, which a person can give) and the block above,
 * scored once per change of the project (`key` says the project's version and the checks' state). The journal's citedness is looked up once
 * when none is kept (lib/journal-standing.mjs); `rerender` draws the page again when it arrives. Here, not in views/overview.mjs, so the score
 * loads with the stages and not at start-up.
 */
/** The stages' facts (lib/overview-facts.mjs standingFacts): the last session's answer at the opening (lib/warm-start.mjs). */
export const standingFactsOf = (s, today, keep = null) => warm('standing', s, () => standingFacts(s, today, undefined, { keep }));

export function readinessSection(s, facts, key, rerender) {
  if (readyMemo.key !== key) readyMemo = { key, value: warm('readiness', s, () => readinessFacts(s, facts)) };
  if (standingNeeded(s) && standingAsked !== readyMemo.value.journal) {
    standingAsked = readyMemo.value.journal;
    fetchStanding(standingAsked).then(got => { update(st => { st.journalStanding = { ...(standingOf(st) || {}), ...got }; return st; }); rerender?.(); }, () => {});
  }
  // SCImago's rank for the journal, once the kept table is read (none imported: no rows); a found rank draws the page again
  const journal = readyMemo.value.journal, issns = standingOf(s)?.issns || [], sk = journal ? `${journal}|${issns.join(',')}` : '';
  if (sk && sjrMemo.key !== sk) { sjrMemo = { key: sk, value: null }; import('./sjr.mjs').then(m => m.loadSjr().then(ix => { const v = m.lookupSjr(ix, { journal, issns }); if (v && sjrMemo.key === sk) { sjrMemo.value = v; rerender?.(); } })).catch(() => {}); }
  readyMemo.value.sjr = sk ? sjrMemo.value : null;
  return `<section class="ov-ready" aria-label="Submission readiness">${uiBar({ kind: 'head', label: 'Submission readiness', id: 'ov-ready-sum', cls: 'panel-head',
    lead: { title: 'Submission readiness', level: 'h2' }, actions: [] })}${readinessHtml(readyMemo.value)}</section>`;
}

// Adjust the scroll by the height that disappeared above the pressed row, up to the top of the page.
// Both lists keep an upper row open when closing it would move the pressed row (lib/one-open.mjs closable; scroll-sweep-overview).
const oneOpen = (root, sel, row, body, kept, closeBodies = parts => parts) => root.querySelectorAll(sel).forEach(b => b.addEventListener('click', () => {
  const set = (x, v) => { const r = x.closest(row); x.setAttribute('aria-expanded', v); r.dataset.open = v; r.querySelector(body).hidden = !v; kept?.(r, v); };
  const on = b.getAttribute('aria-expanded') !== 'true', y = b.getBoundingClientRect().top;
  if (on) {
    const open = [...root.querySelectorAll(`${sel}[aria-expanded="true"]`)].map(o => o.closest(row)?.querySelector(body)).filter(Boolean);
    for (const o of closeBodies(open, b)) set(o.closest(row).querySelector(sel), false);
  }
  set(b, on);
  const dy = b.getBoundingClientRect().top - y; if (dy) b.closest('#view')?.scrollBy(0, dy);
}));
/** Wires the section: a part opens its page; the Impact factor row's Change keeps the journal's own figure, which then decides its tier (empty: OpenAlex's again). */
export function wireReadiness(root, ctx) {
  oneOpen(root, '.ov-ready-part', '.ov-ready-line', '.ov-ready-body', (r, v) => readyOpen.set(r.dataset.ready, v), closable);
  root.querySelectorAll('[data-ready-go]').forEach(b => b.onclick = () => ctx.go(b.dataset.readyGo));
  const btn = root.querySelector('#ov-ready-if');
  if (btn) btn.onclick = async () => {
    const { ask } = await import('./dialog.mjs'), { get } = await import('../store.mjs');
    const s = get(), was = standingOf(s), journal = readyMemo.value?.journal;
    const value = was?.impactFactor != null ? `${was.impactFactor}${was.impactFactorSource ? ` (${was.impactFactorSource})` : ''}` : '';
    const text = await ask(`Impact factor of ${journal}`, { value, placeholder: 'For example 7.7 (Clarivate JCR 2024); empty to use OpenAlex' });
    if (text == null) return;
    const v = String(text).trim(), got = readImpactFactor(v);
    if (v && !(got && got.value >= 0)) return;
    update(st => { const keep = { ...(standingOf(st) || {}), journal }; delete keep.impactFactorSource;
      if (got) { keep.impactFactor = got.value; if (got.source) keep.impactFactorSource = got.source; } else delete keep.impactFactor; st.journalStanding = keep; return st; });
    ctx.rerender();
  };
}

/** Lays the page out for its width now: split or stacked, and the run's rows side by side or stacked. The Overview calls it again whenever the width engine says the run changed width. */
export function fitStages(list) {
  if (!list?.isConnected) return;
  const page = list.closest('.ov');
  if (page) { const lay = pageLayout(page.clientWidth); if (page.dataset.layout !== lay) page.dataset.layout = lay; }
  const wrap = runRow(list.clientWidth) ? 'row' : 'stack';
  if (list.dataset.wrap !== wrap) list.dataset.wrap = wrap;
}

/**
 * Wires the cards: a press anywhere on a card, or Enter on its mark, opens its page; a card's action does what it names. `pages` loads
 * the pages the cards open into ({ outputs, analysis }); `ctx` is the view's.
 */
export function wireStagePanel(root, ctx, pages) {
  const open = async card => {
    if (card.dataset.stageShow) { const o = await pages.outputs(); o.openList(); o.selectShow(card.dataset.stageShow); }
    // a card whose count names a set lands on that set, its notice saying the same number (lib/arrive.mjs)
    const arrive = card.dataset.stageArrive ? arriveOf({ kind: card.dataset.stageArrive, text: card.dataset.stageArriveText }) : null;
    ctx.go(card.dataset.stageGo, arrive ? { arrive } : undefined);
  };
  oneOpen(root, '.ov-step-toggle', '.ov-st', '.ov-step-body', (r, expanded) => { if (expanded) openStages.add(r.dataset.stage); else openStages.delete(r.dataset.stage); }, closable);
  root.querySelectorAll('[data-stage-open]').forEach(b => b.addEventListener('click', () => open(b.closest('.ov-st'))));
  root.querySelectorAll('[data-stage-act]').forEach(b => b.addEventListener('click', async () => {
    const card = b.closest('.ov-st'), id = b.dataset.stageAct;
    if (id === 'certainty') { const { rateAnalysed } = await import('./grade-link.mjs'); update(st => { rateAnalysed(st); return st; }); ctx.go('certainty'); return; }
    if (id === 'analyses') { (await pages.analysis()).selectOutcome(card.dataset.stageSlot); ctx.go('analysis'); return; }
    if (id === 'analyses-rebuild') { b.disabled = true; (await import('./rebuild-analyses.mjs')).fromOverview(ctx, pages); return; }
    if (id === 'project-update') { (await import('./project-update.mjs')).runUpdate(); return; }
    open(card);
  }));
}
