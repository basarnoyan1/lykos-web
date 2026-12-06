// The desktop offers meta-regression (lib/figure-metareg.mjs); the summary page fits nothing and never registers it.
import { addKind } from '../viewer/results-figure-kinds.mjs';
import { metaregKind } from '../lib/figure-metareg.mjs';
addKind(metaregKind, metaregKind.build);
