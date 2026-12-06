// The desktop offers statistical comparisons. The standalone page only displays the saved comparison model.
import { addKind } from '../viewer/results-figure-kinds.mjs';
import { compareKind } from '../lib/figure-compare.mjs';
export { TESTS } from '../lib/figure-compare.mjs';
addKind(compareKind, compareKind.build);
