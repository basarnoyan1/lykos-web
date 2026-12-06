// The study panel's warning of the supplements an included study's article cites and the study does not hold (Assurance plan step 6).
import { missingOf, noticeText, answerExpected } from './expected-files.mjs';
import { lib_projects$activeFolder as activeFolder } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiNotice as uiNotice } from "../boot.mjs";
import { lib_ui_components$uiLink as uiLink } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { lib_native$openLink as openLink } from "../boot.mjs";
import { canLookUpSupplements, lookUpSupplements } from './supplement-lookup.mjs';

/** The notice for the record's missing supplements, or ''. */
export function studyNotice(p) {
  const miss = missingOf(p), folder = activeFolder();
  const attach = { id: 'study-expected-attach', label: 'Attach supplement', icon: 'upload', attrs: { 'data-expected-attach': '' } };
  const answer = { id: 'study-expected-answer', label: 'Not needed', attrs: { 'data-expected-answer': '' } };
  const lookup = folder || canLookUpSupplements(p) ? `<p class="meta">${uiLink({ id: 'study-expected-lookup', label: 'Find supplements',
    attrs: { 'data-expected-lookup': '', 'aria-haspopup': 'menu' } })}</p>` : '';
  const actions = miss.length
    ? uiNotice({ id: 'study-expected', label: 'Expected files', text: noticeText(miss), actions: [...(folder ? [attach] : []), answer] })
    : folder ? uiBar({ kind: 'tools', id: 'study-supplements', label: 'Supplement files', actions: [{ ...attach, role: 'secondary' }] }) : '';
  return actions + (folder ? '<input type="file" hidden data-expected-file><p class="meta" data-expected-status role="status"></p>' : '') + lookup;
}

/** Fill the reserved slot and wire its actions. */
export function wireNotice(slot, id, { get, update, redraw, say }) {
  if (!slot.isConnected) return;
  const paper = () => (get().papers || []).find(x => x.id === id);
  if (!slot.firstElementChild) slot.innerHTML = studyNotice(paper() || {});
  slot.querySelector('[data-expected-answer]')?.addEventListener('click', () => {
    update(s => { const q = (s.papers || []).find(x => x.id === id); if (q) answerExpected(q, 'not-needed'); return s; });
    if (redraw) redraw(); else slot.replaceChildren();
  });
  const attach = slot.querySelector('[data-expected-attach]'), input = slot.querySelector('[data-expected-file]'), status = slot.querySelector('[data-expected-status]');
  if (attach && input) {
    attach.onclick = () => input.click();
    input.onchange = async () => {
      const file = input.files[0];
      input.value = '';
      if (!file) return;
      attach.disabled = true;
      status.textContent = 'Attaching…';
      try {
        const { attachSupplement } = await import('./supplement-attach.mjs');
        const result = await attachSupplement(id, file);
        const message = result.duplicate ? 'Supplement already attached' : 'Supplement attached';
        if (slot.isConnected) redraw?.(message);
        say?.(message);
      } catch (err) {
        status.textContent = err?.message || 'Could not attach the supplement';
        say?.(status.textContent);
      } finally { attach.disabled = false; }
    };
  }
  const lookup = slot.querySelector('[data-expected-lookup]');
  if (lookup) lookup.onclick = async () => {
    const record = paper();
    if (!record || lookup.getAttribute('aria-busy') === 'true') return;
    lookup.setAttribute('aria-busy', 'true');
    try {
      const folder = activeFolder();
      const local = async () => {
        if (!folder) return null;
        try {
          const { localSupplementCandidates } = await import('./supplement-attach.mjs');
          return { source: 'Project folder', items: await localSupplementCandidates(record, folder) };
        } catch { return { source: 'Project folder', items: [], error: true }; }
      };
      const [inProject, online] = await Promise.all([local(), lookUpSupplements(record)]);
      if (!lookup.isConnected || activeFolder() !== folder || paper()?.doi !== record.doi || paper()?.pmcid !== record.pmcid || paper()?.pmid !== record.pmid) return;
      const groups = [inProject, ...online].filter(Boolean);
      const items = groups.flatMap(({ source, items, error }, i) => [
        ...(i ? ['-'] : []),
        ...(!items.length ? [{ label: error ? `${source} unavailable` : source === 'Project folder' ? 'No matching files in the project folder' : `${source} listed no supplements`, disabled: true }] :
          items.map(({ label, url, path }) => ({
            label, meta: path ? `Unlinked file, ${path}` : `Possible supplement, ${source}`, disabled: !url && !path,
            run: () => {
              const show = async () => {
                if (url) return openLink(url);
                if (activeFolder() !== folder) throw new Error('The project changed');
                if (folder.can?.reveal) return folder.reveal(path);
                const { saveFile } = await import('./save.mjs');
                return saveFile(await folder.read(path), label);
              };
              show().catch(err => say?.(err?.message || 'Could not open the supplement'));
            },
          }))),
      ]);
      if (items.length) showMenu(lookup, items);
    } finally { lookup.removeAttribute('aria-busy'); }
  };
}
