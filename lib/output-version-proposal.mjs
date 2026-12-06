import { store$get as get, store$update as update } from "../boot.mjs";
import { durableAction } from './aid-proposals.mjs';
import { outputById, saveOutput, validateSpec } from './output-spec.mjs';

export const outputVersionProposal = durableAction('output-version', ({ spec, baseVersion, author, message }) => {
  const version = outputById(get(), spec.id)?.versions.at(-1)?.n || 0;
  if (version !== baseVersion) return { refused: 'The output changed since. Ask for an updated proposal.' };
  const check = validateSpec(spec, get());
  if (!check.ok) return { refused: check.errors[0] };
  let saved;
  update(state => {
    saved = saveOutput(state, check.spec, { author, message });
    return state;
  });
  return saved.version ? `Saved as v${saved.version.n}` : 'Unchanged';
});
