// Keep summary page updated (plan §4.15j, "Keeping it updated"): beside Export summary page in Reporting's More. The folder, chosen with the
// system's picker (never a typed path), the file name's stem, the Sync switch, the last write or why it failed, and Sync now.
// The setting is this computer's (lib/summary-sync.mjs).
import { lib_dialog$formDialog as formDialog } from "../boot.mjs";
import { lib_ui_components$formField as formField } from "../boot.mjs";
import { lib_html$esc as esc } from "../boot.mjs";
import { lib_icons$icon as icon } from "../boot.mjs";
import { lib_dates$clock as clock, lib_dates$day as day, lib_dates$when as when } from "../boot.mjs";
import { readSetting, setSetting, pickFolder, syncNow, syncWhere, summaryStem } from '../lib/summary-sync.mjs';

/** Whether this window can keep a folder (the desktop app, or a browser that grants folders). */
export const canKeepUpdated = () => !!syncWhere();

/** The last write as the part says it: "Written 18:42" today, "Written 16 Nov, 09:05" before, the error, or "Not written yet". */
export function lastWrite(r, now = new Date()) {
  if (r?.error) return `Not written: ${r.error}`;
  if (!r?.at) return 'Not written yet';
  return `Written ${day(r.at, now) === day(now, now) ? clock(r.at) : when(r.at, now)}`;
}

const folderName = path => String(path || '').split(/[\\/]/).filter(Boolean).at(-1) || '';
const folderButton = r => `<button type="button" class="journal-select" id="sum-folder" aria-label="Folder" aria-haspopup="dialog"${r?.folder ? ` title="${esc(r.folder)}"` : ''}><span>${esc(folderName(r?.folder) || 'Choose folder')}</span>${icon('folder', { size: 14 })}</button>`;

/** Opens the part for the open project. `project` is its name, the stem's default. */
export async function keepUpdatedDialog({ project = '' } = {}) {
  let r = await readSetting().catch(err => ({ error: err.message })) || {};
  const stem = r.stem || summaryStem('', project);
  const body = `${formField('Folder', folderButton(r))}
    ${formField('File name', `<input name="stem" id="sum-stem" value="${esc(stem)}" maxlength="200" autocomplete="off" spellcheck="false">`)}`;
  const say = (d, text) => { const el = d.querySelector('.ask-detail'); if (el) el.textContent = text; };
  const values = d => ({ stem: summaryStem(d.querySelector('#sum-stem').value || stem, project), sync: !!r.folder });
  return formDialog({
    id: 'summary-sync', title: 'Keep summary page updated', tier: 'M', detail: lastWrite(r), body, confirm: 'Save',
    start: { id: 'sync-now', label: 'Sync now' },
    onMount: d => {
      const b = d.querySelector('#sum-folder');
      b.onclick = async () => {
        const next = await pickFolder().catch(err => { say(d, `Not chosen: ${err.message}`); return null; });
        if (!next) return;
        r = next;
        b.querySelector('span').textContent = folderName(r.folder) || 'Choose folder';
        b.title = r.folder || '';
        say(d, lastWrite(r));
      };
    },
    // Sync now keeps the part open and says how it went
    onAct: async (_id, d) => {
      if (!r.folder) { say(d, 'Choose a folder first'); return true; }
      const btn = d.querySelector('[data-start]');
      btn.disabled = true;
      say(d, 'Writing the summary page');
      try {
        const next = values(d);
        if (next.stem !== (r.stem || stem) || !r.sync) r = await setSetting(next);
        else r = await syncNow() || r;
        say(d, lastWrite(r));
      }
      catch (err) { say(d, `Not written: ${err.message}`); }
      finally { btn.disabled = false; }
      return true;
    },
    submit: async (_form, d) => {
      try { if (r.folder && (!r.sync || values(d).stem !== (r.stem || stem))) await setSetting(values(d)); return true; } catch (err) { say(d, `Not saved: ${err.message}`); return undefined; }
    },
  });
}
