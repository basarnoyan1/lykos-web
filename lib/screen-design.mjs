import { lib_library_records$isRegistryRecord as isRegistryRecord } from "../boot.mjs";

// Source patterns which warrant checking the design of an individual treatment period.
// They cannot establish randomization, a sham exposure, or eligibility.
export const phaseInstruction = 'Check the assignment, comparator and duration of each treatment phase. A single-group registry label can coexist with randomized withdrawal. A randomized stimulation block can contain an OFF condition at 0 Hz or 0 μs. An acute crossover can precede a separate delayed-activation phase. When the sources leave the design unresolved, request primary-source review.';

export function designCriterion(rule) {
  return /\b(?:design|randomi[sz]\w*|non[- ]?random\w*|single[- ](?:group|arm)|sham|placebo|compar(?:ator|ison)|control(?:led|s)?|withdrawal|blind(?:ed|ing)?|treatment (?:phase|period|duration)|cross[- ]?over|delayed[- ](?:start|activation)|off[- ](?:period|stimulation))\b/i.test([rule?.question, rule?.text, rule?.yes, rule?.no].filter(Boolean).join(' '));
}

const singleGroup = /\bsingle[- _](?:arm|group)\b/;
const withdrawal = /\b(?:randomi[sz]\w*\b.{0,110}\b(?:withdrawal|discontinuation)|(?:withdrawal|discontinuation)\b.{0,110}\brandomi[sz]\w*)\b/;
const zeroSetting = /(?<![.\d,])\b0(?:[.,]0+)?\s*(?:hz|hertz|[μu]s|microseconds?)\b/g;
const randomized = /\b(?:randomi[sz]\w*|random (?:order|sequence))\b/;
const stimulation = /\b(?:stimulat\w*|dbs|puls(?:e|es)|parameter(?:s| block)?)\b/;
const acuteCrossover = /\b(?:acute|brief|immediate|single[- ]session)\b.{0,110}\bcross[- ]?over\b|\bcross[- ]?over\b.{0,110}\b(?:acute|brief|immediate|single[- ]session)\b/;
const delayed = /\b(?:delayed[- ](?:start|onset|activation|stimulation)|delay(?:ed)? (?:device |stimulator )?activation|immediate (?:or|versus|vs\.?) delayed)\b/;

export function phaseReviewReasons(source) {
  const record = source && typeof source === 'object' ? source : null;
  const input = record ? [record.title, record.abstract].filter(Boolean).join('\n') : source;
  const text = String(input || '').normalize('NFKC').toLowerCase().replace(/[‐‑–—]/g, '-').replace(/\s+/g, ' ');
  const reasons = [];
  if (singleGroup.test(text) && withdrawal.test(text)) reasons.push('Check the primary report for randomized withdrawal within the single-group study.');
  else if (singleGroup.test(text) && (record && isRegistryRecord(record) || /clinicaltrials\.gov registry record|intervention model:\s*single[- _](?:group|arm)/.test(text))) reasons.push('The registry gives an overall single-group design. Check the primary report for allocation in later treatment or withdrawal phases.');
  for (const match of text.matchAll(zeroSetting)) {
    const block = text.slice(Math.max(0, match.index - 450), match.index + match[0].length + 450);
    if (randomized.test(block) && stimulation.test(block)) {
      reasons.push('Check whether the zero stimulation setting was an assigned OFF comparator in the primary report.');
      break;
    }
  }
  if (acuteCrossover.test(text) && delayed.test(text)) reasons.push('Check the duration and assignment of the delayed-activation phase separately from the acute crossover.');
  return reasons;
}
