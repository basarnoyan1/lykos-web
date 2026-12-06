// A project's submission checklists filled from its record, and for every item the record cannot fill, why and who must act (owner, 22 Nov
// 2026: "the prisma checklist etc should also be automatically created as well … nothing in the app should be not tried, if not tried there
// should be a reason well enough"; CLAUDE.md, "Nothing untried"). Pure: the state is handed in, nothing here reads the store or the DOM.
//
//   submissionFacts(s)            the facts the checklists ask for, each { ok, text } or { ok: false, why, who, step, then }:
//                                 registration (s.registration, s.paper.registration), protocol (s.registration.protocol), data availability,
//                                 funding and competing interests (s.declarations, as the Declarations page words them), and the
//                                 verification by people (s.verification's lists and their checks)
//   fillChecklist(list, s, opts)  each item of a checklist (lib/checklist-core.mjs) as { id, title, item, where, state, open }: where the
//                                 manuscript reports it (the build's `locations`, else the item's stored `where`) with the facts it needs
//   checklistCell(row)            the Location cell a checklist file prints: the place, then "Open: why: who step; Lykos then …" while open
//   checklistTable(blocks)        a printed checklist read back (tools/lykos-register.mjs, the completeness report): items, located, na, open
//   untried(s)                    what Lykos could run for the project and has not, each with its recorded reason or none (s.untried)
//
// A reason is plain words, never a [bracketed] blank, so lib/placeholders.mjs does not count it as a place to fill; the completeness report
// lists every open item with its reason instead. An open item is not reported: the register counts it as open, so the Overview's readiness
// score (lib/overview-facts.mjs) agrees with the file.
import { manuscriptPassages, reportedWhere, passageStatus } from './manuscript-location.mjs';
import { CHECKLISTS, checklistOf, checklistStates } from './checklist-core.mjs';
import { statements } from './declarations.mjs';
import { lib_governance_state$normalizeRegistration as normalizeRegistration } from "../boot.mjs";
import { formById } from './registration.mjs';
import { listsOf, progressOf } from './person-checks.mjs';
import { lib_outcomes$expectedOutcomes as expectedOutcomes, lib_outcomes$pooledResults as pooledResults } from "../boot.mjs";
import { placeholdersIn } from './placeholders.mjs';
import { lib_research_types$isPrimaryType as isPrimaryType } from "../boot.mjs";

const trim = v => String(v ?? '').trim();
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
// "Nov 22, 2026", as the manuscripts print a day; month names written out, so no machine's region changes it (lib/dates.mjs)
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(trim(iso)); return m && +m[2] >= 1 && +m[2] <= 12 ? `${MONTHS[+m[2] - 1]} ${+m[3]}, ${m[1]}` : ''; };
const and = xs => (xs.length < 2 ? xs.join('') : xs.length === 2 ? `${xs[0]} and ${xs[1]}` : `${xs.slice(0, -1).join(', ')}, and ${xs.at(-1)}`);
const ok = text => ({ ok: true, text });
const open = (why, who, step, then) => ({ ok: false, why, who, step, then });
// the parts a Declarations statement still lacks, as its [bracketed] blanks name them
const blanks = t => [...String(t || '').matchAll(/\[([^\]]+)\]/g)].map(m => m[1].replace(/\.$/, '').replace(/^[A-Z][a-z ]+: /, '').trim());

/** The registration as the checklists report it: the registry (the form chosen in Protocol › Registration, or `registry`), its identifier
 * (Protocol › Publication › Registration: paper.registration, or `doi`, `id`, `url`) and the day it was registered. A form chosen with no
 * identifier is a registration being prepared; `status: 'none'` with `why` is a review that was not registered, which the item then states. */
function registrationFact(s) {
  const r = normalizeRegistration(s.registration), registry = trim(r.registry) || trim(formById(r.form)?.registry);
  const id = trim(s.paper?.registration) || trim(r.doi) || trim(r.id) || trim(r.url), at = day(r.dates.registeredAt), where = registry ? ` in ${registry}` : '';
  if (r.status === 'none') {
    return trim(r.why) ? ok(`Not registered: ${trim(r.why).replace(/\.$/, '')}`)
      : open('the record says the review was not registered but not why', 'the owner', 'record why in Lykos (registration.why)', 'states it here');
  }
  if (id && at) return ok(`${registry && !id.includes(registry) ? `${registry}, ` : ''}${id}, registered ${at}${r.timing === 'retrospective' ? ' (retrospectively)' : ''}`);
  if (id) return open(`the registration ${id} is recorded without the day it was registered`, 'the owner', 'record that day in Protocol › Registration', 'fills it');
  if (r.status === 'planned' || r.form) return open(`the registration${where} is not filed yet`, 'the owner', `record its identifier (Protocol › Publication › Registration) and day (Protocol › Registration) once it is filed${where}`,
    'fills the registry, identifier and day');
  return open('no registration is recorded', 'the owner', 'record the identifier (Protocol › Publication › Registration) and the day (Protocol › Registration) once the review is registered, or, if it is not to be registered, why (registration.status "none" and why)',
    'fills the registry, identifier and day');
}

/** Where the protocol can be read (`registration.protocol`: `{ url | doi | file }`, or `{ none: true, why }` when none was prepared). */
function protocolFact(s) {
  const p = obj(normalizeRegistration(s.registration).protocol) || {};
  const at = trim(p.doi) || trim(p.url) || trim(p.file);
  if (at) return ok(`Protocol: ${at}`);
  if (p.none) return trim(p.why) ? ok(`No protocol was prepared: ${trim(p.why).replace(/\.$/, '')}`)
    : open('the record says no protocol was prepared but not why', 'the owner', 'record why in Lykos (registration.protocol.why)', 'states it here');
  const v = (s.protocolVersions || []).at(-1), held = v ? ` (version ${v.v} is frozen in Lykos, ${day(v.at)})` : '';
  return open(`no public place for the protocol is recorded${held}`, 'the owner', 'record in Lykos a public link to the protocol (registration.protocol.url; posted with the registration, for example)',
    'fills the link');
}

/** One Declarations statement (funding, conflicts, dataAvailability) as the Declarations page writes it; open while it has a blank. */
function declarationFact(s, key, { who, page = 'Manuscript › Submission › Declarations' }) {
  const text = trim(statements(s.declarations, s.paper?.authors || [])[key]);
  const missing = blanks(text);
  if (text && !missing.length) return ok(text.replace(/\.$/, ''));
  const what = { funding: 'funding statement', conflicts: 'statement of competing interests', dataAvailability: 'data availability statement' }[key];
  const asks = missing.map(m => m.charAt(0).toLowerCase() + m.slice(1)).join('; ');
  return open(!text || !text.replace(/\[[^\]]*\]/g, '').trim() ? `no ${what} is recorded` : `the ${what} is incomplete`,
    who, `record it in ${page}${asks ? ` (${asks})` : ''}`, 'fills this item');
}

/** What people (never a model) have verified, by verification list. Not asked for when the project has no list and no model wrote anything. */
function verificationFact(s) {
  const lists = listsOf(s), models = Object.keys(obj(s.aiModelTotals) || {}).length > 0;
  if (!lists.length) return models ? open('no verification by people is planned in Lykos, and models screened or extracted', 'the owner',
    'draw the verification lists in Screening › Verify, with who checks each', 'states what people verified') : null;
  const rows = lists.map(l => {
    const p = progressOf(s, l), names = l.people || [], of = (l.items || []).length;
    const done = names.length ? Math.min(...names.map(n => p[n]?.done || 0)) : 0;
    return { id: l.id, name: trim(l.name) || l.id, names, of, done, independent: !!l.independent };
  });
  const total = rows.reduce((a, r) => a + r.of, 0), done = rows.reduce((a, r) => a + r.done, 0);
  const people = [...new Set(rows.flatMap(r => r.names))];
  if (rows.every(r => r.of && r.done >= r.of)) {
    return ok(`Verified by people: ${rows.map(r => `${r.id} ${r.name}, ${r.of} items (${and(r.names)}${r.independent ? ', independently' : ''})`).join('; ')}`);
  }
  const left = rows.filter(r => r.done < r.of);
  return open(`the verification by people is not done (${done.toLocaleString('en')} of ${total.toLocaleString('en')} items checked; ${left.length} of ${rows.length} lists unfinished)`,
    people.length ? and(people) : 'the people of each list', 'check their lists in Screening › Verify', 'states what people verified');
}

/** The facts every checklist reads, computed once. */
export function submissionFacts(s) {
  return {
    registration: registrationFact(s),
    protocol: protocolFact(s),
    funding: declarationFact(s, 'funding', { who: 'the authors' }),
    conflicts: declarationFact(s, 'conflicts', { who: 'each author' }),
    data: declarationFact(s, 'dataAvailability', { who: 'the owner' }),
    verification: verificationFact(s),
  };
}

// The facts an item needs, by its title in any checklist (PRISMA 2020 24a "Registration", PRISMA-ScR 5 "Protocol and registration", CONSORT
// "Trial registration", …). Item 8 of PRISMA 2020 (and its NMA form) asks how records were selected; where models screened, that says what
// people verified.
const BY_TITLE = [
  [/\bregistration\b/i, 'registration'], [/\bprotocol\b/i, 'protocol'], [/^(support|funding|sources of funding)\b/i, 'funding'],
  [/\bcompeting interests?\b|\bconflicts? of interest/i, 'conflicts'], [/\bavailability of data\b|\bdata (availability|sharing)\b/i, 'data'],
  [/^selection process$/i, 'verification'],
];
/** The fact keys an item needs. */
export const factsOf = title => [...new Set(BY_TITLE.filter(([re]) => re.test(trim(title))).map(([, k]) => k))];

/**
 * Each item of `list` (a checklist object or id; the project's own by default), filled: `{ id, title, item, where, state, open }`, state
 * 'done' (reported), 'na' (not applicable) or 'open' with `open` its reasons `[{ fact, why, who, step, then }]`. `locations[id]` is where
 * the manuscript reports the item, which only its build knows (a string, or `{ where, na }`); without one the item's stored `where` and
 * state are read (Reporting › set_report_item). A fact the record holds is written after the place; one it lacks keeps the item open.
 */
export function fillChecklist(list, s, { locations = {}, facts = submissionFacts(s) } = {}) {
  const cl = typeof list === 'string' ? CHECKLISTS[list] : list || checklistOf(s);
  if (!cl?.items) throw new Error(`no checklist ${list}`);
  const stored = cl.key === checklistOf(s).key ? checklistStates(s) : (s[cl.key] || {});
  const passages = manuscriptPassages(s);
  return cl.items.map(([id, title, item]) => {
    const given = locations[id], saved = reportedWhere(stored[id], passages);
    const loc = typeof given === 'string' ? { where: given } : obj(given) || (saved ? { where: saved, na: stored[id].state === 'na' } : null);
    if (loc?.na || (!loc && stored[id]?.state === 'na')) return { id, title, item, where: trim(loc?.where) || 'Not applicable', state: 'na', open: [] };
    const needs = factsOf(title).filter(k => facts[k]), have = needs.filter(k => facts[k].ok), lack = needs.filter(k => !facts[k].ok);
    const where = [trim(loc?.where), ...have.map(k => facts[k].text)].filter(Boolean).join('; ');
    const reasons = lack.map(k => ({ fact: k, ...facts[k] }));
    const stale = !given && passageStatus(stored[id]?.passage, passages)?.label;
    if (stale) reasons.unshift({ fact: 'location', why: `the linked manuscript passage needs review (${stale.toLowerCase()})`,
      who: 'the author', step: 'review or relink the passage in Reporting', then: 'updates its location' });
    if (!trim(loc?.where) && !have.length) reasons.unshift({ fact: 'location', why: 'no place in the manuscript is given for this item', who: 'the manuscript build',
      step: 'name where the manuscript reports it', then: 'fills this item' });
    return { id, title, item, where, state: reasons.length ? 'open' : 'done', open: reasons.map(({ ok: _ok, text: _t, ...r }) => r) };
  });
}

// a step is written in the base form ("file the registration"); one person or "the owner" takes the -s form
const many = who => /\band\b|^the (authors|people)\b|^people\b/i.test(who);
const conjugate = (who, step) => (many(who) ? step : step.replace(/^(\S+?)(y?)\b/, (w, v, y) => (y ? `${v}ies` : /(s|sh|ch|x)$/.test(v) ? `${v}es` : `${v}s`)));
/** A reason as one sentence: "Why: who does the step; Lykos then …." */
export const reasonText = r => `${r.why.charAt(0).toUpperCase()}${r.why.slice(1)}: ${r.who} ${conjugate(r.who, r.step)}; Lykos then ${r.then}.`;
/** The Location cell of a printed checklist: the place, and "Open: …" for each reason while the item is open. */
export const checklistCell = row => [row.where, ...(row.state === 'open' ? [`Open: ${row.open.map(reasonText).join(' ')}`] : [])].filter(Boolean).join('. ').replace(/\.\. /g, '. ');
/** The item states lib/checklist-core.mjs keeps (STATES: '' not reviewed, done, na), from filled rows: an open item is not reviewed. */
export const statesOf = rows => Object.fromEntries(rows.map(r => [r.id, r.state === 'open' ? '' : r.state]));
/** { items, done, na, open } of filled rows. */
export const fillCounts = rows => ({ items: rows.length, done: rows.filter(r => r.state === 'done').length, na: rows.filter(r => r.state === 'na').length, open: rows.filter(r => r.state === 'open').length });

const OPEN = /\bOpen: (.+)$/s;
// why a printed cell is open: its "Open: …" reason, or the [bracketed] blanks of an older file (a place to fill names no reason)
const openWhy = cell => OPEN.exec(cell)?.[1].trim() || (() => { const b = placeholdersIn([cell]); return b.length ? `a place to fill, with no reason given: ${b.map(x => x.text).join(', ')}` : ''; })();
/**
 * A printed checklist read back: the first Word table with an item column and a Location column, `{ items, located, na, open }` with `open`
 * the items whose cell says "Open: …" or still holds a [bracketed] blank (`[{ item, why }]`); they are neither located nor not applicable.
 * null without such a table.
 */
export function checklistTable(blocks) {
  for (const t of (blocks || []).filter(b => b.type === 'table')) {
    const rows = t.grid?.rows || [];
    const head = rows.find(r => r.header) || rows[0], cols = (head?.cells || []).map(c => trim(c.text));
    const loc = cols.findIndex(c => /location|page|reported (on|in)/i.test(c)), item = cols.findIndex(c => /^item\b|^#$|^no\.?$/i.test(c));
    if (loc < 0 || item < 0) continue;
    const body = rows.filter(r => r !== head && /^\d+[a-z]?(\.\d+)?$/i.test(trim(r.cells?.[item]?.text)));
    const where = r => trim(r.cells?.[loc]?.text), shut = body.filter(r => !openWhy(where(r)));
    const na = shut.filter(r => /^(not applicable|n\/?a)\b/i.test(where(r))).length;
    const located = shut.filter(r => where(r) && !/^(not reported|—|-|–|n\/?a\b|not applicable)/i.test(where(r))).length;
    return { items: body.length, located, na, open: body.filter(r => openWhy(where(r))).map(r => ({ item: trim(r.cells[item].text), why: openWhy(where(r)) })) };
  }
  return null;
}

/**
 * What Lykos could run for this project and has not, each `{ key, kind, name, why, who }` with `why` the reason recorded at
 * `s.untried[key]` (`{ why, who?, by?, at? }`, written by a change file: set ["untried", key]) or '' when none is. Today: each outcome set up
 * and shown that has no pooled result (the Overview's "not run" line).
 */
export function untried(s) {
  const recorded = obj(s.untried) || {}, ran = new Set(pooledResults(s).map(x => x.id)), out = [];
  // a study of the researcher's own pools nothing: its analyses are the kept dataset analyses (the completeness report's Datasets area)
  if (isPrimaryType(s.project?.researchType)) return out;
  for (const o of expectedOutcomes(s)) {
    if (ran.has(o.id)) continue;
    const key = `outcome:${o.id}`, r = obj(recorded[key]);
    out.push({ key, kind: 'analysis', name: trim(o.name) || o.id, why: trim(r?.why), who: trim(r?.who) });
  }
  return out;
}
