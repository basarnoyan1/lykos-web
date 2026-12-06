// Fields that are one fact kept in several cells: a reading and its code ("Primary endpoint met", "Primary endpoint met (coded)"), a
// number and its parts ("Change 95% CI", "Change 95% CI, lower", "…, upper"; "Time point, value", "Time point, unit"), a text and its
// number ("Sham phase weeks", "Sham phase (weeks)"). A study's row detail lists such a family under one label, each part a short line
// under it (the owner, 22 Nov 2026: the Sham row detail listed "Rater (coded)", "Time point, value", "Change 95% CI, lower" … one per line).
// Pure: it reads labels only, and names no field of its own.

const UNIT_WORD = /\s+(weeks|months|years|days|hours|n)$/;
const CODED = /\s*\(coded\)\s*$/i;

/** The words a field and its parts share: "Change 95% CI, lower" and "Change 95% CI" are "change 95% ci"; "Female, percent (%)" and "Female (%)" are "female". */
export const familyKey = label => String(label ?? '').toLowerCase().replace(CODED, ' ').split(',')[0]
  .replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().replace(UNIT_WORD, '').trim();

/** What a part adds to its family's name: "Change 95% CI, lower" under "Change 95% CI" is "Lower", "Primary endpoint met (coded)" is "Coded". */
export function partLabel(label, family) {
  const l = String(label ?? ''), f = String(family ?? '');
  let i = 0;
  while (i < l.length && i < f.length && l[i].toLowerCase() === f[i].toLowerCase()) i++;
  while (i > 0 && /\w/.test(l[i - 1]) && /\w/.test(l[i] ?? '')) i--;   // back to the start of a word the two do not share
  let rest = l.slice(i).replace(/^[\s,;:]+/, '').trim();
  const wrapped = rest.match(/^\((.*)\)$/);
  if (wrapped) rest = wrapped[1].trim();
  return rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : l;
}

// the family's own field: one that is not a part (no comma), not a code, then the shortest
const rank = l => (CODED.test(l) ? 10000 : 0) + (l.includes(',') ? 1000 : 0) + l.length;

/**
 * Items (each `{ field, where, ... }`: the field's label and the arm or outcome line it is for, '' for the study) as families in the order
 * they come: [{ label, head, parts }]. `head` is the item that names the family (null when every item is a part, such as a confidence
 * interval's bounds without the interval), `parts` the others, each with its `part` label. A field alone is a family of one: its head.
 */
export function familiesOf(items) {
  const by = new Map();
  for (const it of items) {
    const k = `${familyKey(it.field)}\n${it.where || ''}`;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(it);
  }
  return [...by.values()].map(xs => {
    if (xs.length === 1) return { label: xs[0].field, head: xs[0], parts: [] };
    const top = [...xs].sort((a, b) => rank(a.field) - rank(b.field))[0];
    const own = !top.field.includes(',');
    const label = own ? top.field.replace(CODED, '') : top.field.split(',')[0].trim();
    const head = own && !CODED.test(top.field) ? top : null;
    return { label, head, parts: xs.filter(x => x !== head).map(x => ({ ...x, part: partLabel(x.field, label) })) };
  });
}

// a part that says what its field's own value already says ("SD" beside "SD", "62" beside "62", "13" beside "13.0 (3 months)")
const said = (whole, part) => {
  const w = String(whole ?? '').trim().toLowerCase(), x = String(part ?? '').trim().toLowerCase();
  return !!w && !!x && new RegExp(`(^|[^\\w.])${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\w])`).test(w);
};

/**
 * A study's row detail from its families: { groups: Map(group → rows), hidden }. Each group's study-wide fields come first, then one
 * heading per arm or outcome line ({ line }) with that line's fields under it, so the line is named once. A field is { item, label }; a family
 * of several cells is its field ({ item, label }, or { label, column, head } when its own cell is not shown) with its parts ({ item, label,
 * part }) under it. Left out, and counted in `hidden`, until `all`: a cell `filled` refuses (an empty one) and a part whose text its
 * field's text already holds; a cell `pin` names (the selected one) is always shown. `text(item)` is a cell's shown text, `groupOf(item)` its group.
 */
export function detailPlan(families, { filled = () => true, text = () => '', groupOf = () => '', all = false, pin = () => false } = {}) {
  const groups = new Map(), lines = new Map();
  let hidden = 0;
  for (const f of families) {
    const members = [...(f.head ? [f.head] : []), ...f.parts];
    const vis = all ? members : members.filter(it => pin(it) || filled(it) && !(f.head && it !== f.head && filled(f.head) && said(text(f.head), text(it))));
    hidden += members.length - vis.length;
    if (!vis.length) continue;
    const g = groupOf(f.head || f.parts[0]), where = vis[0].where || '';
    if (!lines.has(g)) lines.set(g, new Map([['', []]]));
    const per = lines.get(g);
    if (!per.has(where)) per.set(where, []);
    const rows = per.get(where);
    if (members.length === 1 || (vis.length === 1 && vis[0] === f.head)) rows.push({ item: vis[0], label: f.label });
    else if (vis.length === 1) rows.push({ item: vis[0], label: vis[0].field });
    else {
      rows.push(f.head && vis.includes(f.head) ? { item: f.head, label: f.label } : { label: f.label, column: vis[0].column, head: true });
      for (const it of vis) if (it !== f.head) rows.push({ item: it, label: it.part, part: true });
    }
  }
  for (const [g, per] of lines) groups.set(g, [...per].flatMap(([where, rows]) => (where && rows.length ? [{ line: where }, ...rows] : rows)));
  return { groups, hidden };
}
