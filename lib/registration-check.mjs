// Compare what the authors say about their own registration with the recorded
// identifier, date and timing. Registry searches and cited trials are separate.
import { lib_governance_state$normalizeRegistration as normalizeRegistration } from "../boot.mjs";
import { longDate } from './declarations.mjs';
import { registryOf } from './registration-dates.mjs';

export function registrationSentenceCheck(blocks, paper = {}, registration = {}) {
  const r = normalizeRegistration(registration);
  const id = String(paper?.registration || r.id || r.doi || r.url || '').trim();
  const at = r.dates.registeredAt, when = r.dates.firstEnrolmentAt;
  const timing = r.timing || (at && when ? (at <= when ? 'prospective' : 'retrospective') : '');
  const registry = r.registry || registryOf(id) || ({ osf: 'OSF', prospero: 'PROSPERO', prospero2020: 'PROSPERO', prospero2025: 'PROSPERO' })[r.form];
  const paragraphs = blocks.map(b => typeof b === 'string' ? b : b.text || '');
  const candidates = paragraphs.flatMap(p => p.split(/(?<=[.!?])\s+(?=[A-Z])/))
    .filter(t => /(?:this|our|the) (?:systematic )?(?:review|study|trial|protocol)\b.{0,100}?\bregist|\bwe (?:prospectively |retrospectively )?registered|^(?:(?:trial|review|protocol) )?registration\s*[:(]|\bregistered (?:prospectively |retrospectively )?(?:with|in|on|at) (?:the )?(?:PROSPERO|OSF|ClinicalTrials\.gov|ISRCTN)/i.test(t));
  if (!candidates.length && !id && !at) return null;
  const item = (state, detail) => ({ label: 'Manuscript registration sentence', state, detail });
  if (!candidates.length) return item('missing', 'Add the recorded registration to the manuscript.');
  const issues = new Set();
  const negative = t => /\b(?:not|never)\s+(?:prospectively |retrospectively )?registered\b/i.test(t);
  for (const t of candidates) {
    if (negative(t)) {
      if (id || at || r.status !== 'none') issues.add('Confirm the statement that the review was not registered.');
      continue;
    }
    if (!id) issues.add('Record the identifier or correct the registration claim.');
    else if (!t.toLowerCase().includes(id.toLowerCase()) || (t.match(/\b(?:CRD\d{6,}|NCT\d{8}|ISRCTN\d+)\b/gi) || []).some(token => !id.toLowerCase().includes(token.toLowerCase()))) issues.add('Check the identifier against ' + id + '.');
    if (registry && !t.toLowerCase().includes(registry.toLowerCase().replace('osf registries', 'osf'))) issues.add('Check the registry name against ' + registry + '.');
    if (at) {
      const american = longDate(at).replace(/^(\d+) (\w+) (\d{4})$/, '$2 $1, $3');
      if (![at.slice(0, 10), longDate(at), american].filter(Boolean).some(date => t.includes(date))) issues.add('Check the registration date against ' + at + '.');
    } else issues.add('Confirm the registration date in the project.');
    const prospective = /\bprospectively|\bprospective\b|before enrol[l]?ment/i.test(t);
    const retrospective = /\bretrospectively|\bretrospective\b|after enrol[l]?ment/i.test(t);
    if (timing && (timing === 'prospective' ? !prospective || retrospective : !retrospective || prospective)) issues.add('Check the timing against the recorded ' + timing + ' registration.');
    if (!timing && (prospective || retrospective)) issues.add('Confirm the claimed registration timing in the project.');
  }
  return item(issues.size ? 'warn' : 'ok', [...issues].join(' '));
}
