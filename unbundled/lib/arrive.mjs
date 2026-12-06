// Where a "Needs attention" row lands, and what the page says on arrival (plan §2, "Progress").
//
// Every attention item names a kind (lib/progress.mjs unresolved(), the next actions of lib/research-workflow.mjs). This table says, for
// each kind, what to do about it in one plain sentence and, where the destination can narrow its own list to the offending items, that
// it does. The shell (app.mjs go(view, { arrive })) hands the arrival to the destination view's arrive() hook, which reuses that view's
// own filter state, and draws one quiet notice under the page's head: what is wrong, whether the list shows only those items, what to
// do, and at most one direct fix. The notice and the narrowing last until the person leaves the page or presses Show all or Dismiss.
// Nothing here is stored. Pure: tested in test/arrive.test.mjs, which also fails when a kind has no entry here.

/**
 * kind → { label, hint, narrow?, fix? }. `label` is the short typed name of what is counted, as a Needs attention row shows it beside
 * its number, standing alone beside the stage's icon ("Manuscript warnings 48"; owner, 6 Dec 2026: no sentence in the row). `hint` is what to do, as a sentence. `narrow` means the destination can show only the offending
 * items (it still decides: its arrive() hook says whether it did). `fix` is the label of the one direct action the notice offers (the
 * page's arriveFirst()); a row that already opened the first item (a proposal, a run, a paper) lands without it.
 */
export const ARRIVE = Object.freeze({
  // protocol
  'no-title': { label: 'No working title', hint: 'Give the project a working title.' },
  'no-criteria': { label: 'No eligibility criteria', hint: 'Add the inclusion and exclusion criteria.' },
  'ethics': { label: 'Ethics dates due', hint: 'Update the approval or report before its date.' },
  // literature and library
  'partial-search': { label: 'Searches not fully retrieved', hint: 'Run it again to retrieve every record.' },
  'retraction': { label: 'Retraction notices', hint: 'Decide if each record stays.', narrow: true },
  'malformed': { label: 'Malformed records', hint: 'Correct the identifier or add the title.' },
  'unidentified': { label: 'Files not identified', hint: 'Identify each file or enter its details.', narrow: true },
  'pdf-check': { label: 'PDF availability not checked', hint: 'Attach each PDF or note why not.', narrow: true },
  'full-text': { label: 'Full texts missing', hint: 'Attach the PDF of each study.' },
  'evidence-changes': { label: 'Records changed', hint: 'Review what each change affects.' },
  // screening
  'new-records': { label: 'New records', hint: 'Screen them before the rest.', narrow: true },
  'unscreened': { label: 'Records not screened', hint: 'Decide each record in turn.', narrow: true },
  'uncertain': { label: 'Uncertain records', hint: 'Include or exclude each one.', narrow: true },
  'fulltext-open': { label: 'Full texts to decide', hint: 'Read each full text and decide it.', narrow: true },
  'fulltext-waiting': { label: 'Full texts to decide', hint: 'Read each full text and decide it.', narrow: true },
  'fulltext-uncertain': { label: 'Uncertain at full text', hint: 'Obtain each full text, then decide it.', narrow: true },
  'awaiting': { label: 'Awaiting classification', hint: 'Classify each when it can be read.' },
  // extraction
  'not-extracted': { label: 'Studies not extracted', hint: 'Open a study and enter its values.', narrow: true, fix: 'Open the first' },
  'unverified-values': { label: 'Values not verified', hint: 'Check each value against its source.', narrow: true, fix: 'Open the first' },
  'person-check': { label: 'Not checked by a person', hint: 'Check the data yourself; models do not count.' },
  'proposals': { label: 'Proposed values', hint: 'Accept or reject each proposed value.', narrow: true },
  'fill': { label: 'Papers with empty cells', hint: 'Fill the empty cells from each PDF.' },
  // patient data, notes, certainty
  'unchecked-patients': { label: 'Patient rows not checked', hint: 'Check each row against its source.' },
  'missing-time': { label: 'Missing time or event', hint: 'Add the follow-up time and event for each.' },
  'possible-duplicates': { label: 'Possible duplicates', hint: 'Confirm each as one patient, or remove the row.' },
  'reports-disagree': { label: 'Report values that differ', hint: 'Choose the value to use, with a reason.' },
  'filled-from-report': { label: 'Values from another report', hint: 'Check each value belongs to this patient.' },
  'unchecked-notes': { label: 'Notes not checked', hint: 'Check each note against its source.' },
  'unchecked-footnotes': { label: 'Footnotes not checked', hint: 'Check each footnote, then mark it checked.' },
  // appraisal
  'not-appraised': { label: 'Studies not appraised', hint: 'Open a study and judge each domain.', narrow: true },
  // analysis
  'analysis-stale': { label: 'Analysis inputs changed', hint: 'Run the analysis again on the current inputs.' },
  'analysis-untracked': { label: 'Analyses not tracked', hint: 'Run it once to record its inputs.' },
  'analysis-run': { label: 'Analysis not run', hint: 'Choose the outcome and run the analysis.' },
  'sample-size': { label: 'No sample size', hint: 'Set the planned sample size.' },
  'data': { label: 'No data entered', hint: 'Import the data or enter the first rows.' },
  'trial': { label: 'Trial operations issues', hint: 'Resolve it on the Trial operations page.' },
  'visits-overdue': { label: 'Visits overdue', hint: 'Record each visit or reschedule it.' },
  // writing and reporting
  'start-manuscript': { label: 'Manuscript not started', hint: 'Start from the outline of the review.' },
  'manuscript-errors': { label: 'Manuscript errors', hint: 'The checks list each one with its place.' },
  'manuscript-warnings': { label: 'Manuscript warnings', hint: 'The checks list each one with its place.' },
  'citation-check': { label: 'Reference errors', hint: 'Each finding opens its citation or entry.' },
  'prisma-blank': { label: 'Blank PRISMA counts', hint: 'Fill each blank count in the flow.' },
  'reporting': { label: 'Reporting incomplete', hint: 'Complete the flow counts and the checklist.' },
  'case': { label: 'Case issues', hint: 'Complete it on the Case page.' },
  // submission
  'revision-due': { label: 'Revision due', hint: 'Send the revision before the due date.' },
  'chase': { label: 'Chase due', hint: 'Write to the journal, then record the reply.' },
  'letter': { label: 'Letter not read', hint: 'Read it and record the reviewers’ comments.' },
  // figures and files
  'figure': { label: 'Figure checks', hint: 'Each check names the figure and what to do.' },
  'drift': { label: 'Files changed', hint: 'Compare the file and settle the change.' },
  'coverage': { label: 'Work outside the app', hint: 'Bring the file’s work into this page.' },
  // the review's own next steps that have no row of their own
  'protocol': { label: 'No protocol', hint: 'Write it here in plain words.' },
  'first-search': { label: 'No search yet', hint: 'Search a database or import a reference file.' },
});

/** The kind of each of the review's next actions (lib/research-workflow.mjs nextResearchActions, kind → arrival kind). */
export const NEXT_KIND = Object.freeze({
  protocol: 'protocol', search: 'first-search', screening: 'unscreened', full_text: 'full-text', review: 'proposals', fill: 'fill',
  complete: 'fill', appraisal: 'not-appraised', analysis: 'analysis-run', manuscript: 'start-manuscript', reporting: 'reporting', data: 'data',
});
/** A next action's arrival kind: its kind's, except the one analysis action that is about the plan, not a run. */
export const nextKind = a => (a?.kind === 'analysis' && /sample size/i.test(a.text || '') ? 'sample-size' : NEXT_KIND[a?.kind]);

/** The longest notice text, in characters: one line at the page's usual width, two at the narrowest. */
export const NOTICE_MAX = 100;

const sentence = t => { const s = String(t || '').trim().replace(/[.\s]+$/, ''); return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; };

/**
 * The arrival for one attention item `{ kind, text, view, go, ids }` (or a next action, whose `kind` is mapped through NEXT_KIND), or
 * null for an item of no known kind. `{ kind, text, hint, narrow, fix, ids }`: `text` is what is wrong, as a sentence.
 */
export function arriveOf(item, { next = false } = {}) {
  if (!item) return null;
  const kind = next ? nextKind(item) : item.kind;
  const def = ARRIVE[kind];
  if (!def) return null;
  const out = { kind, text: sentence(item.text), hint: def.hint, narrow: !!def.narrow };
  if (def.fix) out.fix = def.fix;
  if (Array.isArray(item.ids) && item.ids.length) out.ids = item.ids.slice();
  return out;
}

/**
 * What the notice says: what is waiting ("67 unchecked model notes"), never an instruction after it; the page and its actions say what to
 * do. Never longer than NOTICE_MAX: a long item text is cut at a word with an ellipsis. `narrowed` is kept for callers (Show all says it).
 */
export function arrivalText(a, narrowed = false) {
  if (!a) return '';
  return a.text.length <= NOTICE_MAX ? a.text : `${a.text.slice(0, NOTICE_MAX - 1).replace(/\s+\S*$/, '')}\u2026`;
}

/** The row's hover title: what is waiting, whole, as a sentence (several are read one after another). */
export const arrivalTitle = a => (a ? `${a.text}.` : '');

// The study last shown in Details, until the Library has gone to it (views/library.mjs focusPaper, at its next draw): ⌘K, a table or a figure
// opens a study from any view, and the Library's list then shows it on its page, marked.
let landing = null;
export const noteStudyLanding = id => { landing = id || null; };
export const takeStudyLanding = () => { const id = landing; landing = null; return id; };
