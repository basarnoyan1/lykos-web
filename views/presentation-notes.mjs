// A slide's presenter notes and its tasks, beside the slide in Meeting view. A task keeps the deck
// (presentationId) and the slide (slideId) it was raised on, and an owner: a person of the team, or
// Claude or Lykos for work an assistant or the app itself should do. The Tasks page lists and filters them.
// A pin is a numbered note placed on the slide's figure or chart ({ id, x, y, page, text } in the block's
// `pins`, x and y fractions of the picture); a pin raised with an owner is a task too (its `pinId`).
import { store$get as get, store$update as update, store$viewOnly as viewOnly } from "../boot.mjs";
import { lib_dates$day as day } from "../boot.mjs";
import { dateField, wireDateField } from '../lib/date-picker.mjs';
import { lib_dialog$formDialog as formDialog } from "../boot.mjs";
import { presentationRecord } from '../lib/submission-presentation.mjs';
import { lib_tasks$makeTask as makeTask, lib_tasks$normaliseTasks as normaliseTasks, lib_tasks$patchTask as patchTask } from "../boot.mjs";
import { byMe, teamOf } from '../lib/team.mjs';
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow, lib_ui_actions$uiRowEnd as uiRowEnd } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { lib_ui_components$formField as formField } from "../boot.mjs";

/** Owners offered for a slide task: the team, the owners already used in the project, then the assistant and the app. */
export function slideOwners(s) {
  const out = [], seen = new Set();
  const add = name => { const v = String(name || '').trim(); if (v && !seen.has(v.toLowerCase())) { seen.add(v.toLowerCase()); out.push(v); } };
  for (const p of teamOf(s)) add(p.name || p.initials);
  for (const t of normaliseTasks(s.todos)) add(t.owner);
  add('Claude'); add('Lykos');
  return out;
}

export const slideTasks = (s, deckId, slideId) => (s.todos || []).filter(t => t?.presentationId === deckId && t.slideId === slideId);

/** The notes and tasks of one slide, grouped by owner; the tasks nobody owns come last. */
export function slideNotesHtml(s, deckId, block, { canPin = false } = {}) {
  const readOnly = viewOnly(), notes = String(block.speakerNotes || '').trim();
  const tasks = normaliseTasks(slideTasks(s, deckId, block.id));
  // the people first, then the assistant and the app, then the tasks nobody owns
  const order = slideOwners(s), rank = o => o ? (order.indexOf(o) + 1 || order.length) : order.length + 1;
  const owners = [...new Set(tasks.map(t => t.owner))].sort((a, b) => rank(a) - rank(b));
  const pins = slidePins(block), pinNumber = new Map(pins.map((p, i) => [p.id, i + 1]));
  const tools = readOnly ? '' : uiBar({ kind: 'tools', id: 'pn-tools', label: 'Slide notes actions',
    actions: [{ id: 'pn-edit', label: notes ? 'Edit notes' : 'Add notes', icon: 'note' }, { id: 'pn-add-task', label: 'Add task', icon: 'plus' },
      { id: 'pn-link-task', label: 'Link task', icon: 'link' },
      ...(canPin ? [{ id: 'pn-pin', label: 'Pin a note', icon: 'flag' }] : [])] });
  const groups = owners.map(owner => {
    const rows = tasks.filter(t => t.owner === owner).map(t => uiRow({
      check: { checked: t.done, label: `Completed: ${t.text}`, attrs: { 'data-pn-done': t.id, disabled: readOnly } },
      main: { html: `<span class="tk-text">${esc(t.text)}</span>`, detail: [pinNumber.has(t.pinId) ? `Pin ${pinNumber.get(t.pinId)}` : '', t.due ? `Due ${day(t.due)}` : ''].filter(Boolean).map(esc), wrap: true },
      ...(readOnly ? {} : { end: uiRowEnd({ more: { label: `More for ${t.text}`, attrs: { 'data-pn-task-more': t.id } } }) }),
    }));
    const name = owner || 'Unassigned';
    return uiList({ label: `Tasks for ${name}`, head: uiBar({ kind: 'head', label: name, lead: { title: name, level: 'p' } }), rows });
  }).join('');
  return `${uiBar({ kind: 'head', id: 'pn-head', label: 'Slide notes', lead: { title: 'Notes', level: 'h3' } })}${tools}
    ${notes ? `<p class="presentation-speaker-notes">${esc(notes)}</p>` : '<p class="meta">No notes for this slide</p>'}
    ${pinList(pins, readOnly)}${groups || ''}`;
}

export const slidePins = block => (Array.isArray(block?.pins) ? block.pins : []).filter(p => p && typeof p.id === 'string' && Number.isFinite(p.x) && Number.isFinite(p.y));

function pinList(pins, readOnly) {
  if (!pins.length) return '';
  const rows = pins.map((pin, i) => uiRow({
    main: { html: `<span class="presentation-pin-key" aria-hidden="true">${i + 1}</span> <span class="tk-text">${esc(pin.text)}</span>`, wrap: true },
    ...(readOnly ? {} : { end: uiRowEnd({ more: { label: `More for pin ${i + 1}`, attrs: { 'data-pn-pin-more': pin.id } } }) }),
  }));
  return uiList({ label: 'Pins', head: uiBar({ kind: 'head', label: 'Pins', lead: { title: 'Pins', level: 'p' } }), rows });
}

function editNotes(text) {
  return formDialog({ id: 'pn-notes-edit', title: 'Slide notes', confirm: 'Save',
    body: formField('Notes', `<textarea id="pn-notes" rows="8">${esc(text)}</textarea>`),
    submit: form => ({ text: form.querySelector('#pn-notes').value.trim() }) });
}

function addPin(owners) {
  return formDialog({ id: 'pn-pin-add', title: 'Pin a note', confirm: 'Pin',
    body: `${formField('Note', '<textarea id="pn-pin-text" rows="3" required></textarea>')}
      ${formField('Task for (optional)', `<input id="pn-pin-owner" list="pn-pin-owners" autocomplete="off"><datalist id="pn-pin-owners">${owners.map(o => `<option value="${esc(o)}"></option>`).join('')}</datalist>`)}`,
    submit: form => {
      const input = form.querySelector('#pn-pin-text');
      if (!input.value.trim()) { input.focus(); return; }
      return { text: input.value.trim(), owner: form.querySelector('#pn-pin-owner').value.trim() };
    },
  });
}

/** Open tasks of the project not yet on this slide, newest first, to link to it. */
export function linkableTasks(s, deckId, slideId) {
  return normaliseTasks(s.todos).filter(t => !t.done && !(t.presentationId === deckId && t.slideId === slideId)).reverse();
}

function linkTask(tasks, owners) {
  const short = text => text.length > 110 ? `${text.slice(0, 109)}…` : text;
  return formDialog({ id: 'pn-task-link', title: 'Link task to slide', confirm: 'Link',
    body: `${formField('Task', `<select id="pn-link-which">${tasks.map(t => `<option value="${esc(t.id)}">${esc(short(t.text))}</option>`).join('')}</select>`)}
      ${formField('Owner (optional)', `<input id="pn-link-owner" list="pn-link-owners" autocomplete="off"><datalist id="pn-link-owners">${owners.map(o => `<option value="${esc(o)}"></option>`).join('')}</datalist>`)}`,
    onMount: dialog => {
      const which = dialog.querySelector('#pn-link-which'), owner = dialog.querySelector('#pn-link-owner');
      const fill = () => { owner.value = tasks.find(t => t.id === which.value)?.owner || ''; };
      which.onchange = fill; fill();
    },
    submit: form => ({ id: form.querySelector('#pn-link-which').value, owner: form.querySelector('#pn-link-owner').value.trim() }),
  });
}

function addTask(owners) {
  return formDialog({ id: 'pn-task-add', title: 'Add slide task', confirm: 'Add task',
    body: `${formField('Task', '<input id="pn-task-text" required>')}
      ${formField('Owner', `<input id="pn-task-owner" list="pn-owners" autocomplete="off"><datalist id="pn-owners">${owners.map(o => `<option value="${esc(o)}"></option>`).join('')}</datalist>`)}
      ${formField('Due date (optional)', dateField('pn-task-due', '', 'Due date'))}`,
    onMount: dialog => wireDateField(dialog, 'pn-task-due', 'Due date'),
    submit: form => {
      const input = form.querySelector('#pn-task-text');
      if (!input.value.trim()) { input.focus(); return; }
      return { text: input.value.trim(), owner: form.querySelector('#pn-task-owner').value.trim(), due: form.querySelector('#pn-task-due')?.value || '' };
    },
  });
}

/** Draws the panel for the slide and wires its actions; `changed()` is told after a write. */
export function mountSlideNotes(panel, { deckId, blockId, active, changed, placePin = null }) {
  const block = () => presentationRecord(get(), deckId)?.blocks?.find(b => b?.id === blockId);
  const draw = focus => {
    const b = block();
    if (!b || !active()) return;
    panel.innerHTML = slideNotesHtml(get(), deckId, b, { canPin: !!placePin });
    wire();
    if (focus) panel.querySelector(focus)?.focus({ preventScroll: true });
  };
  const wire = () => {
    if (viewOnly()) return;
    panel.querySelector('#pn-edit').onclick = async () => {
      const saved = await editNotes(block()?.speakerNotes || '');
      if (!saved || !active() || viewOnly()) return;
      update(s => { const b = presentationRecord(s, deckId)?.blocks?.find(x => x?.id === blockId); if (!b) return; if (saved.text) b.speakerNotes = saved.text; else delete b.speakerNotes; },
        { indexNeutral: true, label: 'Edit slide notes' });
      changed?.(); draw('#pn-edit');
    };
    panel.querySelector('#pn-add-task').onclick = async () => {
      const saved = await addTask(slideOwners(get()));
      if (!saved || !active() || viewOnly()) return;
      update(s => {
        const task = makeTask({ text: saved.text, owner: saved.owner, due: saved.due, by: byMe(s) });
        s.todos = [...(s.todos || []), { ...task, presentationId: deckId, slideId: blockId }];
      }, { indexNeutral: true, label: 'Add slide task' });
      changed?.(); draw('#pn-add-task');
    };
    panel.querySelector('#pn-link-task').onclick = async () => {
      const tasks = linkableTasks(get(), deckId, blockId);
      if (!tasks.length) return;
      const saved = await linkTask(tasks, slideOwners(get()));
      if (!saved?.id || !active() || viewOnly()) return draw('#pn-link-task');
      update(s => { patchTask(s.todos, saved.id, { presentationId: deckId, slideId: blockId, owner: saved.owner }); }, { indexNeutral: true, label: 'Link slide task' });
      changed?.(); draw('#pn-link-task');
    };
    panel.querySelectorAll('[data-pn-task-more]').forEach(button => button.onclick = () =>
      showMenu(button, [{ label: 'Remove from slide', run: () => {
        if (!active() || viewOnly()) return;
        update(s => { const t = (s.todos || []).find(x => x?.id === button.dataset.pnTaskMore); if (t) { delete t.slideId; delete t.pinId; } }, { indexNeutral: true, label: 'Remove task from slide' });
        changed?.(); draw('#pn-add-task');
      } }], { align: 'end' }));
    const pinButton = panel.querySelector('#pn-pin');
    if (pinButton) pinButton.onclick = async () => {
      // the place first, then what the pin says
      const at = await placePin();
      if (!at || !active() || viewOnly()) return draw('#pn-pin');
      const saved = await addPin(slideOwners(get()));
      if (!saved || !active() || viewOnly()) return draw('#pn-pin');
      const pin = { id: `pin${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, x: at.x, y: at.y, ...(at.page > 1 ? { page: at.page } : {}), text: saved.text };
      update(s => {
        const b = presentationRecord(s, deckId)?.blocks?.find(x => x?.id === blockId);
        if (!b) return;
        b.pins = [...slidePins(b), pin];
        if (saved.owner) {
          const task = makeTask({ text: saved.text, owner: saved.owner, by: byMe(s) });
          s.todos = [...(s.todos || []), { ...task, presentationId: deckId, slideId: blockId, pinId: pin.id }];
        }
      }, { indexNeutral: true, label: 'Pin a note' });
      changed?.(); draw('#pn-pin');
    };
    const unpin = id => {
      if (!active() || viewOnly()) return;
      update(s => {
        const b = presentationRecord(s, deckId)?.blocks?.find(x => x?.id === blockId);
        if (b) { b.pins = slidePins(b).filter(p => p.id !== id); if (!b.pins.length) delete b.pins; }
        for (const t of s.todos || []) if (t?.pinId === id) delete t.pinId;
      }, { indexNeutral: true, label: 'Remove pin' });
      changed?.(); draw('#pn-pin');
    };
    panel.querySelectorAll('[data-pn-pin-more]').forEach(button => button.onclick = () =>
      showMenu(button, [{ label: 'Remove pin', danger: true, run: () => unpin(button.dataset.pnPinMore) }], { align: 'end' }));
    panel.querySelectorAll('[data-pn-done]').forEach(check => check.onchange = () => {
      if (!active() || viewOnly()) return;
      update(s => { patchTask(s.todos, check.dataset.pnDone, { done: check.checked }); }, { indexNeutral: true, label: 'Update slide task' });
      changed?.();
    });
  };
  draw();
}
