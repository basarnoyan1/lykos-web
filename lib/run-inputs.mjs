// The cited change run's inputs as they are now (work queue row 63 (a)): lib/change-records.mjs sets the reader as it loads, and
// lib/review-state.mjs externalOutputs asks it, so the review state does not load the synthesis and the synthesis loads no view code.
// The reader returns { inputHash, dataHash } when the inputs are known for that project version, else null (nothing is read).
let reader = null;
export function setRunInputs(fn) { reader = typeof fn === 'function' ? fn : null; }
export const runInputsNow = s => (reader ? reader(s) : null);
