// Study characteristics, counts and selection rules shared by the desktop figure builder and the exported results page.
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { robLevel } from './rob-palette.mjs';
import { fieldFacets, sourceGroup } from './study-facets.mjs';

// A value's field names its column, its outcome entry and its arm ("out_end_mean~e2@arm1", lib/study-hub.mjs studyValues): the study page
// lays the values out by them (the owner, 17 Nov 2026: "show the data in a more structured way … which scales did they use")
export const fieldParts = r => { const m = /^(?:[\w-]+\.)?([^~@.]+)(?:~([^@]+))?(?:@(arm\d+))?$/.exec(String(r.field || '')) || []; return { col: m[1] || '', entry: m[2] || '', arm: m[3] || '' }; };
// a column named by its id ("serious_adverse_events@arm2", "age") reads as words in sentence case
export const bare = r => { const t = String(r.label || '').replace(/\s*\(arm \d+\)$/, ''), w = /[_@]/.test(t) ? t.replace(/@arm\d+$/, '').replace(/_/g, ' ') : t; return w.charAt(0).toUpperCase() + w.slice(1); };
export const given = t => { const x = String(t ?? '').trim(); return /^(NR|NA|N\/A|not reported|-|–)?$/i.test(x) ? '' : x; };
/** The class a study's indication falls in (a column named so), each class once: a study of two classes is in both. */
export const isIndication = r => /(^|_)indication_class$/i.test(fieldParts(r).col) || /^indication class$/i.test(bare(r));
export const indicationsOf = s => [...new Set(s.values.flatMap(g => g.rows).filter(isIndication).flatMap(r => given(r.text).split(/\s*[;+]\s*|\s+and\s+(?=[A-Z])/)).filter(Boolean))];
/** The scales a study measured its outcomes with: each entry's instrument, else the outcome's name up to its gloss. */
export function scalesOf(s) {
  const entries = new Map();
  for (const r of s.values.flatMap(g => g.rows)) { const p = fieldParts(r); if (!p.entry || !given(r.text)) continue; const e = entries.get(p.entry) || {}; if (/instrument$/.test(p.col)) e.scale ||= given(r.text); if (/outcome$/.test(p.col)) e.name ||= given(r.text); entries.set(p.entry, e); }
  return [...new Set([...entries.values()].map(e => e.scale || (e.name || '').split(/\s*[(;]/)[0]).filter(Boolean))];
}


/** Clear filters: a reserved slot at the end of a page's tools bar, shown only while a filter is on, so nothing moves when it shows (UX review item 18). */
export function clearAct(id, active) { return { id, label: 'Clear filters', icon: 'filter-off', role: 'quiet', presence: 'reserve', hidden: !active }; }
const ORDER_OF = { rob: ['Low', 'Some concerns', 'High', 'Not appraised'], year: ['2020 on', '2010–2019', '2000–2009', 'Before 2000', 'Year not given'] };


export function studyFilterController(snap, nav, { draw, pageEl, placesFor, byPlace }) {
  const byId = new Map(snap.studies.map(s => [s.id, s]));
  const indicationLabel = () => bare(snap.studies.flatMap(s => s.values.flatMap(g => g.rows)).find(isIndication) || { label: '' });
  const designOf = s => given(s.values.flatMap(g => g.rows).find(r => /^design$/i.test(fieldParts(r).col) || /^design$/i.test(bare(r)))?.text).split(/\s*[(;,]/)[0];
  const robWord = s => ({ low: 'Low', lowx: 'Low', concerns: 'Some concerns', high: 'High', critical: 'High' }[robLevel(s.rob?.overall)] || 'Not appraised');
  const yearBand = s => { const y = Number(s.year); return !y ? 'Year not given' : y >= 2020 ? '2020 on' : y >= 2010 ? '2010–2019' : y >= 2000 ? '2000–2009' : 'Before 2000'; };
  // what the studies are (the owner, 18 Nov 2026: "sham type, intervention type, paper source, scale, indication group and subgroup"): every
  // study-level field whose values group the studies (lib/study-facets.mjs), so a field the project adds is a filter once it is filled; where
  // the records came from; the scales the outcomes were measured with
  // the synthesis' coded instruments when the page has any (one name a scale), else what the outcome entries say
  const codedScales = !!Object.keys(snap.scales?.byStudy || {}).length;
  const scalesFor = s => (codedScales ? [...new Set((snap.scales.byStudy[s.id] || []).map(o => o.instrument).filter(Boolean))] : scalesOf(s));
  let SF = null;
  // The keys in the order a reader filters by (the owner, 18 Nov 2026: indication class, modality, sham type, sham invasiveness, design,
  // then the record's, then the rest): what the studies are first (the indication class, then each field of 3 to 12 levels, those the
  // review's own tables and figures group or filter by first, then in the table's order), then what the record says (scale, risk of
  // bias, where the records came from, design, year, use), then the other fields (a yes / no, a number's bands, a field about another), A to Z.
  const reText = t => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const useOf = (() => {
    let parts = null;
    // a use: an output that groups, filters or draws its series by the field (its query's groupBy and where, its rows' groups, its chart)
    return f => {
      parts ||= (snap.state?.outputs || []).map(o => { const sp = o.versions?.[0]?.spec || {}, q = sp.query || {}, c = sp.chart || {};
        return [...[].concat(q.groupBy || []), q.where || '', sp.groupRowsBy || '', c.x || '', c.series || '', c.color || ''].join('\n'); });
      const l = reText(f.label), names = [...(f.cols || []).map(c => new RegExp(`(^|[^\\w])${reText(c)}(?!\\w)`)), new RegExp(`(^|[\\n;,]) *${l}( \\(coded\\))? *($|[\\n=~<>!,]|in )`, 'im')];
      return parts.filter(t => names.some(rx => rx.test(t))).length;
    };
  })();
  const levelCount = x => new Set([...x.of.values()].flatMap(v => [...v])).size;
  const studyFilters = () => (SF ||= (() => {
    const cols = snap.studies.flatMap(s => s.values.flatMap(g => g.rows)), colOf = test => fieldParts(cols.find(test) || {}).col;
    const skip = [colOf(isIndication), colOf(r => /^design$/i.test(fieldParts(r).col) || /^design$/i.test(bare(r)))].filter(Boolean);
    // a field's place: its median place among a study's values, which follow the table's columns (a coded field takes its field's)
    const at = new Map(); for (const s of snap.studies) s.values.flatMap(g => g.rows).forEach((r, n) => { const c = fieldParts(r).col; (at.get(c) || at.set(c, []).get(c)).push(n); });
    const place = cs => Math.min(...cs.map(c => { const xs = (at.get(c) || [Infinity]).sort((a, b) => a - b); return xs[xs.length >> 1]; }));
    const facets = fieldFacets(snap.studies.map(s => ({ id: s.id, rows: s.values.flatMap(g => g.rows) })), { skip }).map(x => ({ x, i: place(x.cols || []), use: useOf(x) }));
    // a field named after another ("Age statistic", "Age, SD (years)" beside Age) says something about that field: among the other fields
    const part = f => facets.some(g => g !== f && f.x.label.toLowerCase().startsWith(`${g.x.label.toLowerCase()}`) && /^[\s,]/.test(f.x.label.slice(g.x.label.length)));
    const entry = (x, group) => [x.key.replace(':', '-'), () => x.label, s => [...(x.of.get(s.id) || [])], `Any ${x.label.charAt(0).toLowerCase()}${x.label.slice(1)}`, x.order, group];
    const kinds = facets.filter(f => !f.x.order && levelCount(f.x) >= 3 && !part(f)).sort((a, b) => b.use - a.use || a.i - b.i), rest = facets.filter(f => !kinds.includes(f)).sort((a, b) => a.x.label.localeCompare(b.x.label));
    // a coded design is the field's design; the record's reading of it (its first words) then goes
    const ownDesign = facets.some(f => /^design$/i.test(f.x.label));
    return [['cls', () => indicationLabel() || 'Indication', s => indicationsOf(s), 'All classes', null, 'fields'], ...kinds.map(f => entry(f.x, 'fields')),
      ['scale', () => 'Scale', scalesFor, 'Any scale', null, 'record'], ['rob', () => 'Risk of bias', s => [robWord(s)], 'Any risk of bias', null, 'record'],
      ['src', () => 'Found in', s => [...new Set((s.sources || []).map(sourceGroup).filter(Boolean))], 'Found anywhere', null, 'record'],
      ...(ownDesign ? [] : [['design', () => 'Design', s => [designOf(s)].filter(Boolean), 'Any design', null, 'record']]),
      ['year', () => 'Published', s => [yearBand(s)], 'Any year', null, 'record'],
      ['out', () => 'Used in', s => (s.outputs || []).map(id => placeById().get(id)).filter(Boolean), 'In any table or figure', null, 'record'],
      ...rest.map(f => entry(f.x, 'more'))];
  })());
  let places = null;
  const placeById = () => (places ||= placesFor());
  // each study's values for each filter, read once: the page's studies do not change
  let facets = null;
  const facetsOf = s => (facets ||= new Map(snap.studies.map(x => [x.id, Object.fromEntries(studyFilters().map(([k, , values]) => [k, new Set(values(x))]))]))).get(s.id);
  /**
   * The study filters over the studies `ids` (a page's own), on nav.sf ({ key: [chosen values] }, a key with none left out): { menu() (each
   * key a submenu of its choices, each with its count among the studies the other keys leave, the chosen ones checked), any (a key has a
   * choice), active (the keys with a choice), passes(study), ids }. Within a key the choices are or, across keys and (the owner, 18 Nov
   * 2026: "in the filters i should be able to choose multiple"). A menu, not a select a key (a review of thirty keys stacked thirty selects):
   * a choice keeps the menu open, a key holds its place in it (the keys shown are those with two values among the page's studies, whatever
   * is chosen), its line says what is chosen, and choosing moves nothing on the page.
   */
  const chosenOf = (sf, k) => sf[k] || [];
  function studyFilterModel(ids = snap.studies.map(s => s.id)) {
    const sf = nav.sf ||= {}, list = studyFilters();
    const known = new Set(list.map(([k]) => k)), missing = Object.keys(sf).filter(k => sf[k]?.length && !known.has(k));
    const passes = (s, skip = '') => !missing.length && list.every(([k]) => { const c = chosenOf(sf, k); return k === skip || !c.length || c.some(v => k === 'out' && snap.usedIn ? snap.usedIn.studies(v).has(s.id) : facetsOf(s)[k].has(v)); });
    const valuesAt = k => { if (k === 'out' && snap.usedIn) return snap.usedIn.places.length ? 2 : 0; const n = new Set(); for (const id of ids) { const s = byId.get(id); if (s) for (const v of facetsOf(s)[k]) { n.add(v); if (n.size > 1) return n.size; } } return n.size; };
    const choices = ([k, , , , order]) => {
      // A desktop output may take minutes to render. Resolve its evidence rows only when that output is selected.
      if (k === 'out' && snap.usedIn) return [...new Set([...snap.usedIn.places, ...chosenOf(sf, k)])].map(label => [label, null]);
      const n = new Map(); for (const id of ids) { const s = byId.get(id); if (s && passes(s, k)) for (const v of facetsOf(s)[k]) n.set(v, (n.get(v) || 0) + 1); }
      for (const v of chosenOf(sf, k)) if (!n.has(v)) n.set(v, 0);
      // a number field's bands in their order (lib/study-facets.mjs), as risk of bias and year are
      const ord = ORDER_OF[k] || order;
      return [...n.keys()].sort((x, y) => (ord ? ord.indexOf(x) - ord.indexOf(y) : k === 'out' ? byPlace({ place: { label: x } }, { place: { label: y } }) : x.localeCompare(y))).map(v => [v, n.get(v)]);
    };
    const shown = list.filter(([k]) => chosenOf(sf, k).length || valuesAt(k) > 1);
    // a choice read against nav.sf as it is when pressed: a key's last choice taken off leaves the key out
    const set = (k, vs) => { const next = { ...nav.sf }; if (vs.length) next[k] = vs; else delete next[k]; nav.sf = next; };
    const toggle = (k, v) => { const c = chosenOf(nav.sf, k); set(k, c.includes(v) ? c.filter(x => x !== v) : [...c, v]); };
    const said = c => (c.length > 1 ? `${c.length} chosen` : c[0] || '');
    const item = f => {
      const [k, label, , any] = f, selected = chosenOf(sf, k);
      return { label: label(), meta: said(selected), submenu: [
        { label: any, checked: !selected.length, checkType: 'checkbox', keep: true, run: () => set(k, []) },
        ...choices(f).map(([v, count]) => ({ label: v, ...(count == null ? {} : { meta: String(count) }), checked: selected.includes(v),
          checkType: 'checkbox', keep: true, run: () => toggle(k, v) })),
      ] };
    };
    // what the studies are, then what the record says, then the other fields (studyFilters orders them)
    const groups = [['fields', 'Studies'], ['record', 'Record'], ['more', 'Other fields']].map(([g, heading]) => [heading, shown.filter(x => x[5] === g)]).filter(([, xs]) => xs.length);
    const groupItems = () => groups.flatMap(([heading, xs], i) => [...(i ? ['-'] : []), { heading }, ...xs.map(item)]);
    const menu = () => [...groupItems(), ...missing.map(k => ({ label: 'Remove unavailable filter', meta: sf[k].join(', '), run: () => set(k, []) }))];
    const description = [...list.filter(([k]) => sf[k]?.length).map(([k, label]) => `${label()} (${sf[k].join(' or ')})`), ...missing.map(k => `${k} (${sf[k].join(' or ')})`)].join(', ');
    return { description, menu, any: shown.length > 0 || !!missing.length, active: Object.keys(sf).filter(k => sf[k]?.length).length, passes, ids };
  }
  const studyPasses = (model, id) => { const s = byId.get(id); return !!s && model.passes(s); };
  /**
   * The study filters of a page whose rows name studies (a table's or a figure's rows, Make a chart): the model over those studies, its two
   * actions (Filter by study, Clear filters) for the page's one tools bar beside its search (the owner, 18 Nov 2026: "you could put the filter
   * thing next to search button"), whether a row (its study ids) is kept, its wiring; `after` runs on a change, before the redraw.
   */
  // `q`: the page's row search, which Clear filters clears too, as the Studies list's does
  function rowStudyFilter(refs, after = () => {}, { q = '' } = {}) {
    const ids = [...new Set(refs.flat().filter(id => byId.has(id)))], model = studyFilterModel(ids), rows = q ? () => { nav.rows = ''; } : null;
    return { description: model.description, total: ids.length, active: model.active, acts: ids.length || model.active ? studyFilterActs(model, !!q) : [], keep: ref => !model.active || (ref || []).some(id => studyPasses(model, id)), wire: page => wireStudyFilters(page, model, after, rows) };
  }
  /** The filter's menu button: its fill says a filter is on (its label never changes, so nothing beside it moves). */
  const studyFilterAct = model => ({ id: 'rv-sf-menu', label: 'Filter by study', icon: 'filter', menu: true, pressed: model.active > 0, disabled: !model.any });
  const studyFilterActs = (model, more = false) => (model.any ? [studyFilterAct(model), clearAct('rv-sf-clear', model.active || more)] : []);
  function wireStudyFilters(page, model, after = () => {}, also = null) {
    const btn = page.querySelector('#rv-sf-menu');
    // a choice redraws the page under the open menu, which draws its rows again from the model of the new choices (lib/menu.mjs keep); the
    // page keeps at least its height while the menu is open, so a shorter list does not scroll the menu's button away
    const run = items => items.map(it => (it?.submenu ? { ...it, submenu: run(it.submenu) } : it?.run ? { ...it, run: () => { hold(); it.run(); after(); draw(); } } : it));
    const el = pageEl;
    const hold = () => { const p = el(); if (p && !p.style.minBlockSize) p.style.minBlockSize = `${p.offsetHeight}px`; };
    if (btn) btn.onclick = () => showMenu(btn, run(model.menu()), { align: 'start', minWidth: 220, refresh: () => run(studyFilterModel(model.ids).menu()), onClose: () => el()?.style.removeProperty('min-block-size') });
    const clear = page.querySelector('#rv-sf-clear'); if (clear) clear.onclick = () => { nav.sf = {}; also?.(); after(); draw(); };
  }
  return { indicationLabel, scalesFor, studyFilterModel, studyFilterAct, wireStudyFilters, rowStudyFilter };
}
