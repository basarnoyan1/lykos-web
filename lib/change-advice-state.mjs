// A change review's advice (lib/change-advice.mjs) from a project's state, for the readers that hold a state and no page: the command
// line (tools/lykos-advise.mjs) and the assistant's advisor section (lib/project-memory.mjs). Synchronous: it reads the rows when they
// are not already known for this state and fits each planned subgroup (seconds on a large review), so a page uses the steps instead
// (views/analysis-advisor.mjs). Reads only.
import { changeInputsKnown, changeInputs } from './change-records.mjs';
import { primaryOf } from './change-explore.mjs';
import { changeAdvice } from './change-advice.mjs';

/** The advice of the project's primary change synthesis, or null when it has no change plan or no rows to pool. */
export function changeAdviceOf(s, { registered = false } = {}) {
  if (!s?.synthesis?.change) return null;
  const inputs = changeInputsKnown(s) || changeInputs(s), r = inputs && primaryOf(inputs);
  return r?.prim?.length ? changeAdvice(r.prim, r.plan, { registered }) : null;
}
