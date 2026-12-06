import { lib_icons$icon as icon } from "../boot.mjs";
import { lib_dialog$formDialog as formDialog } from "../boot.mjs";
import { lib_ui_components$formField as formField, lib_ui_components$disclosure as disclosure } from "../boot.mjs";
import { lib_html$esc as esc } from "../boot.mjs";
import { lib_research_types$RESEARCH_TYPES as RESEARCH_TYPES, lib_research_types$DEFAULT_TYPES as DEFAULT_TYPES, lib_research_types$typeById as typeById } from "../boot.mjs";

export const projectFolderName = name => String(name || '').trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/^[. ]+|[. ]+$/g, '').slice(0, 120);

/** A fresh child directory, never an existing project's location. */
export async function initializeProjectFolder(parent, name, state) {
  const child = projectFolderName(name);
  if (!child) throw new Error('Enter a project name that can be used as a folder name.');
  if ((await parent.stat(child)).exists) throw new Error('A folder with this name already exists. Choose another name.');
  await parent.mkdir(child);
  await parent.writeText(`${child}/.lykos/project.json`, JSON.stringify(state));
  return child;
}

// The type tiles of the dialog (plan v1, "New project"): the common types, each named with its short line, then More types, which leaves the
// choice to setup's full list. The type chosen here is the one setup starts on (views/overview-setup.mjs reads project.researchType).
const TILES = [...DEFAULT_TYPES.map(id => typeById(id)).filter(Boolean).map(t => ({ id: t.id, title: t.brief || t.label, short: t.short })),
  { id: '', title: 'More types', short: `${RESEARCH_TYPES.length - DEFAULT_TYPES.length} more in setup` }];
// a label the short welcome window keeps for screen readers only (research-views.css)
const short = field => field.replace('<span>', '<span class="new-project-label">');
const typeTile = (t, on) => `<label class="setup-type${on ? ' selected' : ''}"><input type="radio" name="new-project-type" value="${esc(t.id)}"${on ? ' checked' : ''}>
    <span class="setup-type-copy"><strong>${esc(t.title)}</strong><span>${esc(t.short)}</span></span></label>`;

/** Name, type and destination of a new, empty project (the create recipe: formDialog). Resolves true once created, false when cancelled. */
export async function newProjectDialog({ chooseFolder, create, canChooseFolder, preferFolder = canChooseFolder, initialParent = null, name = '', researchType = 'systematic-review' }) {
  // Where it is kept: a folder by default in the desktop app, with App storage under More options; a browser tab shows the choice itself
  const storageSelect = formField('Save location', `<select id="new-project-storage" name="new-project-storage"><option value="app"${preferFolder ? '' : ' selected'}>App storage</option><option value="folder"${preferFolder ? ' selected' : ''}>Project folder</option></select>`);
  const storageField = !canChooseFolder ? `<input type="hidden" id="new-project-storage" name="new-project-storage" value="app">`
    : preferFolder ? disclosure({ id: 'new-project-more', title: 'More options', body: storageSelect }) : storageSelect;
  const body = `${short(formField('Name', `<input id="new-project-name" required maxlength="160" placeholder="Project name" autocomplete="off" value="${esc(String(name).slice(0, 160))}">`))}
    <div class="field ui-field new-project-types"><span id="new-project-type-label" class="new-project-label">Type</span>
      <div class="setup-type-list" role="radiogroup" aria-labelledby="new-project-type-label">${TILES.map(t => typeTile(t, t.id === researchType)).join('')}</div></div>
    ${canChooseFolder && !preferFolder ? storageField : ''}
    ${short(formField('Folder', `<span class="record-picker new-project-folder"><button type="button" id="new-project-browse" title="Choose folder">${icon('folder')}<span id="new-project-parent">${esc(initialParent && canChooseFolder ? initialParent.path || initialParent.name : 'Choose folder')}</span><span class="new-project-change">Change</span></button></span>`))}
    ${canChooseFolder && !preferFolder ? '' : storageField}
    <p class="meta" id="new-project-preview" hidden>Creates <span id="new-project-path"></span></p>
    <p class="note" id="new-project-error" role="alert" hidden></p>`;
  let chosen = canChooseFolder ? initialParent : null;   // the folder the last project was made in, so a second project is name and Create
  const done = await formDialog({ id: 'new-project', title: 'New project', tier: 'L', confirm: 'Create project', body,
    onMount: d => {
      const name = d.querySelector('#new-project-name'), storage = d.querySelector('#new-project-storage'), error = d.querySelector('#new-project-error');
      const browse = d.querySelector('#new-project-browse'), folderField = browse.closest('label'), previewEl = d.querySelector('#new-project-preview');
      const fail = text => { error.textContent = text; error.hidden = !text; };
      const preview = () => {
        previewEl.hidden = storage.value !== 'folder' || !chosen;
        d.querySelector('#new-project-path').textContent = chosen ? `${(chosen.path || chosen.name).replace(/\/+$/, '')}/${projectFolderName(name.value) || 'Project name'}` : '';
      };
      const sync = () => { folderField.hidden = storage.value !== 'folder'; fail(''); preview(); };
      name.oninput = () => { name.setCustomValidity(''); preview(); };
      storage.onchange = sync;
      d.querySelectorAll('input[name="new-project-type"]').forEach(r => r.addEventListener('change', () => d.querySelectorAll('.new-project-types .setup-type').forEach(t => t.classList.toggle('selected', t.querySelector('input').checked))));
      sync();
      browse.onclick = async () => {
        fail('');
        try { const result = await chooseFolder(); if (result) { chosen = result; d.querySelector('#new-project-parent').textContent = chosen.path || chosen.name; browse.title = chosen.path || chosen.name; preview(); } }
        catch (e) { fail(e.message); }
      };
    },
    submit: async (form, d) => {
      const name = d.querySelector('#new-project-name'), storage = d.querySelector('#new-project-storage'), error = d.querySelector('#new-project-error');
      const fail = text => { error.textContent = text; error.hidden = !text; };
      if (!name.value.trim()) { name.setCustomValidity('Enter a project name'); name.reportValidity(); return undefined; }
      if (storage.value === 'folder' && !chosen) { fail('Choose a folder first.'); d.querySelector('#new-project-browse').focus(); return undefined; }
      fail('');
      const controls = [...d.querySelectorAll('button,input,select')];
      controls.forEach(c => { c.disabled = true; });
      const type = d.querySelector('input[name="new-project-type"]:checked')?.value || '';
      try { await create({ name: name.value.trim(), researchType: type, chosen: storage.value === 'folder' ? chosen : null }); return true; }
      catch (e) {
        fail(e.message);
        controls.forEach(c => { c.disabled = false; });
        return undefined;
      }
    } });
  return done === true;
}
