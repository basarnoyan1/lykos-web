// The numbers of the change syntheses' list (lib/change-list-items.mjs prints them): from a model of lib/change-synthesis.mjs, the pools the list
// shows, each group's own pool (the ACT and SMD levels are fitted here, by the model's poolOf), the figures and the groups a forest can be
// narrowed to, and the power designs. The worker (lib/change-worker.mjs) makes them and the fit's answers keep them, so no word of the list is in
// the fit's code hash (app/fit-code.mjs, work queue row 75). Plain data, small enough to post and keep: no function, no rows. Pure.
import { effectSection, figureListOf } from './change-tables.mjs';
import { changePowerDesigns } from './power-design.mjs';

const POOL = ['est', 'ci_lo', 'ci_hi', 'pi_lo', 'pi_hi', 'df', 'p', 'note', 'k_trials', 'k_outcomes', 'participants', 'events',
  'sigma2_trial', 'sigma2_outcome', 'ci_lo_model', 'ci_hi_model'];
const RATIO = ['ratio', 'fieller_lo', 'fieller_hi', 'k_trials', 'active_minus_sham', 'active_minus_sham_lo', 'active_minus_sham_hi'];
const CONVERTED = ['from', 'to', 'crosswalk', 'converted', 'trials', 'state', 'label', 'own', 'out'];
/** The named fields of x that it has (a missing one stays missing, a null stays null); x itself when it is null or undefined. */
const pick = (x, keys = POOL) => (x == null ? x : Object.fromEntries(keys.filter(k => k in x).map(k => [k, x[k]])));
/** The groups a forest of the effects source can be narrowed to (its Group values but the overall one), in drawing order. */
// a group that is a descriptor (lib/change-tables.mjs: the overall 'All trials', the withdrawal forest's 'Trials') is no level
const groupsOf = (m, code) => [...new Set(effectSection(m, code).filter(r => r.group && typeof r.group === 'string').map(r => r.group))];
/** Each level of `by` among rows, in the order the rows first have it, with its pool: [[level, pool]]. */
const levelPools = (m, rows) => [...new Set(rows.map(x => x[m.by]))].map(l => [l, pick(m.poolOf(rows.filter(x => x[m.by] === l)))]);

/** The list's numbers: the fields lib/change-list-items.mjs changeListWords reads, under the model's own names. */
export function changeListFacts(m) {
  const rp = m.responders;
  return {
    by: m.by, plan: { titles: m.plan.titles || null },
    figs: figureListOf(m), groups: Object.fromEntries(['SMCR', 'ACT', 'SMD', 'RW', 'RESP'].map(c => [c, groupsOf(m, c)])),
    primary: { trial: pick(m.primary.trial), class: pick(m.primary.class) },
    active: { trial: pick(m.active.trial), ratio: pick(m.active.ratio, RATIO) },
    smd: { trial: pick(m.smd.trial) }, withdrawal: pick(m.withdrawal),
    byLevel: m.byLevel.map(l => ({ level: l.level, pool: pick(l.pool) })),
    actLevels: levelPools(m, m.active.rows.filter(x => x.yi != null)), smdLevels: levelPools(m, m.smd.rows),
    powerDesigns: changePowerDesigns(m.sets.prim, m.plan.minTrials),
    responders: { pool: pick(rp.pool), byLevel: rp.byLevel.map(l => ({ level: l.level, pool: pick(l.pool) })),
      withdrawalArms: rp.withdrawalArms.map(x => pick(x, ['trial', 'responders_k', 'responders_n'])) },
    sensitivity: m.sensitivity.map(x => ({ trial: pick(x.trial) })),
    subgroups: m.subgroups.map(g => ({ by: g.by, title: g.title, levels: g.levels.map(l => ({ pool: { est: l.pool?.est ?? null } })) })),
    egger: m.egger.map(e => pick(e, ['test', 'est', 'lo', 'hi', 'p', 'p_model'])),
    sameInstrument: (m.sameInstrument || []).map(x => ({ instrument: x.instrument, pool: pick(x.pool) })),
    converted: (m.converted || []).map(x => ({ ...pick(x, CONVERTED), pool: pick(x.pool) })),
  };
}
