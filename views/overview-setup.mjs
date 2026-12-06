// The new-project form loads when a project still needs its study type.
import { store$get as get, store$update as update } from "../boot.mjs";
import { lib_projects$activeFolder as activeFolder } from "../boot.mjs";
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_icons$icon as icon } from "../boot.mjs";
import { lib_research_types$RESEARCH_TYPES as RESEARCH_TYPES, lib_research_types$STUDY_CHOICES as STUDY_CHOICES, lib_research_types$questionLabelOf as questionLabelOf, lib_research_types$DEFAULT_TYPES as DEFAULT_TYPES } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow, lib_ui_actions$uiRowEnd as uiRowEnd } from "../boot.mjs";
import { lib_ui_components$disclosure as disclosure } from "../boot.mjs";
import { lib_lazy$lazyModule as lazyModule } from "../boot.mjs";
import { lib_shell_notice$showShellNotice as showShellNotice } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { lib_ai_profile$configured as configured } from "../boot.mjs";
import { lib_model_settings$modelFor as modelFor } from "../boot.mjs";
import { readModel } from './tasks-model.mjs';

const journalPicker = lazyModule(() => import('../lib/journal-picker.mjs'), 'the journal lookup');
export const prepare = () => journalPicker.ensure().catch(() => {});

const SETUP_STEPS = ['Study', 'Publication', 'Review'];
let setupStep = 0, setupDraft = null, setupFile = null;

/** The project brief stays in memory while the three steps are open. */
export function render(el, ctx) {
  const folderName = get().project?.name || activeFolder()?.name || get().paper?.title || '';
  if (!setupDraft && get().project?.setupFrom) setupStep = Math.min(2, Number(get().project.setupFrom) || 0);   // the start screen asked the study step
  setupDraft ||= { name: folderName, researchType: RESEARCH_TYPES.some(t => t.id === get().project?.researchType) ? get().project.researchType : 'systematic-review', question: get().protocol?.title || '', journals: [''], outcome: '', patientData: false };
  const d = setupDraft;
  const chosen = RESEARCH_TYPES.find(t => t.id === d.researchType) || RESEARCH_TYPES[0];
  const typeLabel = chosen.label;
  const journalList = d.journals.map(x => x.trim()).filter(Boolean);
  const typeRows = RESEARCH_TYPES;
  const typeRow = t => `<label class="setup-type${d.researchType === t.id ? ' selected' : ''}">
      <input type="radio" name="researchType" value="${t.id}"${d.researchType === t.id ? ' checked' : ''}>
      <span class="setup-type-copy"><strong>${esc(STUDY_CHOICES[t.id][0])}</strong><span>${esc(STUDY_CHOICES[t.id][1])}</span></span>
      <span class="setup-type-mark" aria-hidden="true"></span></label>`;
  const summary = (label, value) => `<div class="setup-fact"><span>${esc(label)}</span><strong>${esc(value || 'Not set')}</strong></div>`;
  const journalRows = d.journals.map((journal, i) => uiRow({ attrs: { 'data-journal-row': i },
      // The field alone in the row, so Find journal and More sit on its line; its name (first choice or an alternative) is its label and placeholder.
      main: { html: `<input id="setup-journal-${i}" class="setup-journal" data-journal="${i}" maxlength="200" autocomplete="off" aria-label="${i ? `Alternative journal ${i}` : 'First-choice journal'}" placeholder="${i ? `Alternative journal ${i}` : 'First-choice journal'}" value="${esc(journal)}">` },
      end: uiRowEnd({ inline: { id: `setup-find-journal-${i}`, label: 'Find journal', icon: 'search', attrs: { 'data-find-journal': i } },
        more: { label: `More for journal ${i + 1}`, attrs: { 'data-journal-more': i } } }) }));
  const content = setupStep === 0 ? `
    <div class="setup-field-pair">
      <label class="setup-field"><span>Working title</span><input id="project-name" name="name" aria-describedby="project-name-error" required maxlength="160" autocomplete="off" placeholder="Name this project" value="${esc(d.name)}"><span id="project-name-error" class="setup-error" role="alert" hidden></span></label>
      <label class="setup-field"><span><span id="setup-question-label">${esc(questionLabelOf(d.researchType))}</span><small>Optional</small></span><textarea id="project-question" name="question" rows="2" maxlength="1000" placeholder="What do you want to find out?">${esc(d.question)}</textarea></label>
    </div>
    <header class="setup-heading setup-subheading"><h2>Research type</h2></header>
    <fieldset class="setup-type-list" aria-label="Research type">${typeRows.filter(t => DEFAULT_TYPES.includes(t.id)).map(typeRow).join('')}</fieldset>
    ${disclosure({ id: 'setup-more-types', title: 'Other types', count: String(typeRows.length - DEFAULT_TYPES.length), open: !DEFAULT_TYPES.includes(d.researchType), body: `<div class="setup-type-list" role="group" aria-label="Other research types">${typeRows.filter(t => !DEFAULT_TYPES.includes(t.id)).map(typeRow).join('')}</div>` })}` : setupStep === 1 ? `
    <div class="ui-flush">${uiList({ id: 'setup-journals', label: 'Target journals', rows: journalRows })}</div>   <!-- flush rows: the fields start and end on the edges Primary outcome's field does -->
    ${uiBar({ kind: 'tools', label: 'Journals', id: 'setup-journal-tools', actions: [{ id: 'setup-add-journal', label: 'Add journal', icon: 'plus', disabled: d.journals.length >= 10 }] })}
    <div class="setup-outcome"><label class="setup-field"><span>Primary outcome or focus</span><input id="project-outcomes" name="outcome" maxlength="300" autocomplete="off" placeholder="Main result, concept, or theme" value="${esc(d.outcome)}"></label></div>` : `
    <div class="setup-summary">
      ${summary('Research type', typeLabel)}${summary('Project', d.name)}${summary(questionLabelOf(d.researchType).replace(/^Research |^Trial |^Study |^Survey |^Decision /, '').replace(/^\w/, c => c.toUpperCase()), d.question)}
      ${summary('Journals', journalList.join('; '))}${summary('Outcome', d.outcome)}
    </div>
    <div class="setup-material">
      <label class="setup-material-row"><span>Individual patient data</span><input type="checkbox" name="patientData"${d.patientData || chosen.patientData ? ' checked' : ''}></label>
      <div class="setup-material-row"><span>Import records</span>${uiBar({ kind: 'tools', label: 'Import records', id: 'setup-file-bar', message: { id: 'records-name', text: setupFile?.name || 'None selected' }, actions: [{ id: 'pick-records', label: 'Choose file' }] })}
        <input type="file" id="records-file" accept=".ris,.nbib,.txt,.bib,.bibtex,.json,.enw" hidden></div>
      <div class="setup-material-row"><span>AI model</span><strong>${esc(configuredModel() || 'Not connected')}</strong></div>
      ${runOffered(chosen, d) ? `<label class="setup-material-row"><span>Write the paper from the question</span><input type="checkbox" name="paperRun"${d.paperRun ? ' checked' : ''}></label>` : ''}
    </div>`;
  el.innerHTML = `<div class="project-setup">
    <div class="setup-top"><header class="setup-intro"><h2>${['Start a research project', 'Plan your publication', 'Ready to begin'][setupStep]}</h2>
      </header>
    <ol class="setup-progress" aria-label="Setup steps">${SETUP_STEPS.map((label, i) => `<li class="setup-progress-item${i < setupStep ? ' complete' : i === setupStep ? ' current' : ''}"${i === setupStep ? ' aria-current="step"' : ''}><span class="setup-step-number">${i < setupStep ? icon('check') : i + 1}</span>${label}</li>`).join('')}</ol></div>
    <div class="setup-main">
      ${setupStep ? `<header class="setup-heading"><h2>${['', 'Target journals', 'Review project'][setupStep]}</h2></header>` : ''}
      <form id="project-setup-form" novalidate>${content}
        <div class="setup-end">${uiBar({ kind: 'foot', label: 'Setup steps', id: 'setup-foot', start: setupStep ? [{ id: 'setup-back', label: 'Back', icon: 'chevron-left', role: 'quiet' }] : [],
          actions: [{ id: 'setup-next', label: ['Continue to publication', 'Review project', 'Finish setup'][setupStep], icon: 'chevron-right', role: 'primary', type: 'submit' }] })}</div>
      </form>
    </div>
  </div>`;
  const form = el.querySelector('#project-setup-form');
  const saveDraft = () => {
    if (setupStep === 0) {
      d.name = form.elements.namedItem('name').value.trim();
      d.researchType = form.elements.namedItem('researchType').value;
      d.question = form.elements.namedItem('question').value.trim();
      if (d.researchType === 'case-series') d.patientData = true;
    } else if (setupStep === 1) {
      d.journals = [...form.querySelectorAll('[data-journal]')].map(x => x.value);
      d.outcome = form.elements.namedItem('outcome').value.trim();
    } else { d.patientData = form.elements.namedItem('patientData').checked; d.paperRun = !!form.elements.namedItem('paperRun')?.checked; }
  };
  form.querySelectorAll('.setup-type input').forEach(input => input.onchange = () => {
    form.querySelectorAll('.setup-type').forEach(row => row.classList.toggle('selected', row.querySelector('input').checked));
    form.querySelector('#setup-question-label')?.replaceChildren(questionLabelOf(input.value));
  });
  form.addEventListener('input', () => { form.elements.namedItem('name')?.removeAttribute('aria-invalid'); const error = form.querySelector('#project-name-error'); if (error) error.hidden = true; saveDraft(); });
  const suggest = m => { if (form.isConnected) form.querySelectorAll('[data-journal]').forEach(input => m.suggestJournals(input)); };
  if (journalPicker.ready()) suggest(journalPicker.module());
  else journalPicker.ensure().then(suggest, err => showShellNotice({ id: 'journal-lookup', text: err.message, again: true }));
  form.querySelector('#setup-add-journal')?.addEventListener('click', () => {
    saveDraft(); if (d.journals.length < 10) d.journals.push(''); render(el, ctx);
    [...el.querySelectorAll('[data-journal]')].at(-1)?.focus();
  });
  form.querySelectorAll('[data-find-journal]').forEach(button => button.onclick = async () => {
    saveDraft();
    const i = Number(button.dataset.findJournal);
    let choice;
    try { choice = await (await journalPicker.ensure()).chooseJournal({ current: d.journals[i] }); }
    catch (err) { showShellNotice({ id: 'journal-lookup', text: err.message, again: true }); return; }
    if (choice) { d.journals[i] = choice.label; render(el, ctx); }
  });
  form.querySelectorAll('[data-journal-more]').forEach(button => button.onclick = () => {
    const i = Number(button.dataset.journalMore);
    showMenu(button, [i
      ? { label: 'Remove journal', icon: 'trash', danger: true, run: () => { saveDraft(); d.journals.splice(i, 1); render(el, ctx); } }
      : { label: 'Clear journal', icon: 'close', run: () => { saveDraft(); d.journals[0] = ''; render(el, ctx); } }], { align: 'end' });
  });
  const file = form.querySelector('#records-file');
  form.querySelector('#pick-records')?.addEventListener('click', () => file.click());
  if (file) file.onchange = () => { setupFile = file.files[0] || null; form.querySelector('#records-name').textContent = setupFile?.name || 'None selected'; };
  form.querySelector('#setup-back')?.addEventListener('click', () => { saveDraft(); setupStep--; render(el, ctx); });
  form.onsubmit = async e => {
    e.preventDefault();
    saveDraft();
    if (setupStep === 0 && !d.name) { const name = form.elements.namedItem('name'), error = form.querySelector('#project-name-error'); error.textContent = 'Enter a working title'; error.hidden = false; name.setAttribute('aria-invalid', 'true'); name.focus(); return; }
    if (setupStep < 2) { setupStep++; render(el, ctx); return; }
    const type = RESEARCH_TYPES.find(t => t.id === d.researchType);
    if (!type) return;
    const journals = [...new Set(d.journals.map(x => x.trim()).filter(Boolean))].slice(0, 10);
    const { setJournals } = await import('../lib/journal-context.mjs');   // the target's style and profile (and the profile table) load when a project is made, not with the shell
    update(s => {
      s.project = { name: d.name, mode: type.mode, researchType: type.id, patientData: d.patientData || !!type.patientData, patientDataManual: !!d.patientData };
      setJournals(s, journals);   // writes project.journals; its target is new here, so the journal's style and profile apply
      s.paper = { ...(s.paper || {}), title: s.paper?.title || d.name };
      if (d.question || d.outcome) s.protocol = { ...(s.protocol || {}), title: d.question,
        pico: { ...(s.protocol?.pico || {}), ...(d.outcome ? { outcome: d.outcome } : {}) }, criteria: s.protocol?.criteria || [] };
      s.paper = { ...(s.paper || {}), title: s.paper?.title || d.name, ...(journals.length ? { journal: journals[0] } : {}) };
      return s;
    });
    if (setupFile) await (await import('./library.mjs')).importRecords(setupFile, () => {});
    // A folder project gets the folders of its research type now that it has one.
    await import('./folder.mjs').then(m => m.layoutAfterSetup()).catch(err => console.warn('[folder layout]', err));
    const startRun = runOffered(type, d) && d.paperRun;
    if (startRun) { const { newRun } = await import('../lib/paper-run.mjs'); update(s => { s.paperRun = newRun({ question: d.question, kind: RUN_KIND[type.id], journal: journals[0] || '' }); return s; }); }
    setupDraft = null; setupFile = null; setupStep = 0;
    ctx.rerender();
    if (startRun) ctx.openChat?.();
  };
}

// a review with a question and a model can be written from the question (lib/paper-run.mjs)
const RUN_KIND = { 'systematic-review': 'systematic review', 'meta-analysis': 'meta-analysis', 'scoping-review': 'scoping review' };
const runOffered = (type, d) => !!RUN_KIND[type?.id] && !!String(d.question || '').trim() && !!configuredModel();
const configuredModel = () => { const a = readModel() || modelFor('chat'); return configured(a) ? (a.model || a.provider) : ''; };
