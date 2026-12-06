import { store$get as get, store$update as update, store$viewOnly as viewOnly } from "../boot.mjs";
import { dateField, wireDateField } from '../lib/date-picker.mjs';
import { lib_dates$day as day } from "../boot.mjs";
import { lib_dialog$formDialog as formDialog } from "../boot.mjs";
import { lib_paging$pageOf as pageOf, lib_paging$pager as pager } from "../boot.mjs";
import { presentationMeeting } from '../lib/submission-presentation.mjs';
import { lib_tasks$makeTask as makeTask, lib_tasks$patchTask as patchTask } from "../boot.mjs";
import { byMe } from '../lib/team.mjs';
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow } from "../boot.mjs";
import { lib_ui_components$disclosure as disclosure, lib_ui_components$formField as formField, lib_ui_components$uiLink as uiLink } from "../boot.mjs";

export function meetingStatus(meeting) {
  if (!meeting.presented) return '';
  return meeting.date ? `Presented ${day(meeting.date)}` : 'Presented';
}

export function meetingHtml(state, id, readOnly, open, taskPage) {
  const meeting = presentationMeeting(state, id);
  const tasks = (state.todos || []).filter(task => task?.presentationId === id);
  const notes = meeting.notes.trim();
  const tools = readOnly ? '' : uiBar({ kind: 'tools', id: 'pr-meeting-tools', label: 'Meeting actions',
    // with no notes yet the first act is to add them, and Suggest tasks (which reads the notes) is not offered until there are some
    actions: [{ id: 'pr-edit-meeting', label: notes ? 'Edit meeting notes' : 'Add meeting notes', icon: notes ? 'rename' : 'file-plus' },
      { id: 'pr-add-task', label: 'Add follow-up', icon: 'plus' },
      ...(notes ? [{ id: 'pr-suggest-tasks', label: 'Suggest tasks', icon: 'checklist' }] : [])] });
  const { items, page, pages } = pageOf(tasks, taskPage);
  const taskRows = items.map(task => uiRow({
    check: { checked: !!task.done, label: `Completed: ${task.text}`, attrs: { 'data-pr-done': task.id, disabled: readOnly } },
    main: { html: uiLink({ label: task.text, attrs: { 'data-pr-task': task.id } }), detail: task.due ? [esc(`Due ${day(task.due)}`)] : [], wrap: true },
  }));
  const followUps = taskRows.length ? uiList({ id: 'pr-follow-ups', label: 'Follow-up tasks', headroom: true,
    head: uiBar({ kind: 'head', label: 'Follow-up tasks', lead: { title: 'Follow-up tasks', level: 'h3' } }), rows: taskRows })
    + pager({ id: 'pr-follow-ups-pager', page, pages, total: tasks.length, label: 'follow-up tasks' }) : '';
  return disclosure({ id: 'pr-meeting', title: 'Meeting notes', open, meta: meetingStatus(meeting),
    body: `${notes ? `<p class="presentation-meeting-notes">${esc(notes)}</p>` : '<p class="meta">No meeting notes yet</p>'}${tools}${followUps}` });
}

async function editMeeting(meeting) {
  return formDialog({ id: 'pr-meeting-edit', title: 'Edit meeting notes',
    body: `<label class="cr-check"><input type="checkbox" id="pr-presented"${meeting.presented ? ' checked' : ''}><span>Presented</span></label>
      ${formField('Presentation date (optional)', dateField('pr-meeting-date', meeting.date, 'Presentation date'))}
      ${formField('Meeting notes', `<textarea id="pr-meeting-notes" rows="6">${esc(meeting.notes)}</textarea>`)}`,
    onMount: dialog => {
      const presented = dialog.querySelector('#pr-presented');
      const date = dialog.querySelector('[data-date-for="pr-meeting-date"]');
      const sync = () => { date.disabled = !presented.checked; };
      presented.onchange = sync;
      wireDateField(dialog, 'pr-meeting-date', 'Presentation date');
      sync();
    },
    submit: form => {
      const presented = form.querySelector('#pr-presented').checked;
      return { presented, date: presented ? form.querySelector('#pr-meeting-date')?.value || '' : '',
        notes: form.querySelector('#pr-meeting-notes').value.trim() };
    },
  });
}

function addFollowUp(text) {
  return formDialog({ id: 'pr-follow-up-add', title: 'Add follow-up', confirm: 'Add task',
    body: `${formField('Task', `<input id="pr-task-text" value="${esc(text)}" required>`)}
      ${formField('Due date (optional)', dateField('pr-task-due', '', 'Due date'))}`,
    onMount: dialog => wireDateField(dialog, 'pr-task-due', 'Due date'),
    submit: form => {
      const input = form.querySelector('#pr-task-text');
      if (input.value.trim()) return { text: input.value.trim(), due: form.querySelector('#pr-task-due')?.value || '' };
      input.focus();
    },
  });
}

export function wireMeeting(root, { ctx, current, redraw, change, deckId, title, onToggle }) {
  const find = selector => root.querySelector(selector);
  const meeting = find('#pr-meeting');
  meeting.ontoggle = () => { if (current()) onToggle(meeting.open); };
  meeting.querySelectorAll('[data-pr-task]').forEach(link => link.onclick = async () => {
    const { focusTask } = await import('./tasks.mjs');
    if (!current()) return;
    focusTask(link.dataset.prTask);
    ctx.go('tasks');
  });
  if (viewOnly()) return;
  find('#pr-edit-meeting').onclick = async () => {
    const saved = await editMeeting(presentationMeeting(get(), deckId));
    if (!saved || !current() || viewOnly()) return;
    change('Edit presentation meeting notes', deck => {
      if (saved.presented || saved.notes) deck.meeting = saved;
      else delete deck.meeting;
    });
    redraw('#pr-edit-meeting');
  };
  let selectedNote = '';
  const add = find('#pr-add-task');
  add.onpointerdown = () => {
    const selection = document.getSelection();
    selectedNote = find('.presentation-meeting-notes')?.contains(selection?.anchorNode) &&
      find('.presentation-meeting-notes')?.contains(selection.focusNode) ? selection.toString().trim().replace(/\s+/g, ' ') : '';
  };
  add.onclick = async () => {
    const draft = addFollowUp(selectedNote);
    selectedNote = '';
    const saved = await draft;
    if (!saved || !current() || viewOnly()) return;
    update(s => {
      const task = makeTask({ ...saved, by: byMe(s) });
      s.todos = [...(s.todos || []), { ...task, presentationId: deckId }];
    }, { indexNeutral: true, label: 'Add presentation follow-up' });
    ctx.refreshCounts?.();
    redraw('#pr-add-task');
  };
  const suggest = find('#pr-suggest-tasks'); if (suggest) suggest.onclick = async () => {
    const { openSuggest } = await import('./tasks.mjs');
    if (!current() || viewOnly()) return;
    openSuggest(presentationMeeting(get(), deckId).notes, {
      presentationId: deckId, presentationTitle: title, back: () => ctx.go('submissions', { link: false }),
    });
    ctx.go('tasks', { link: false });
  };
  meeting.querySelectorAll('[data-pr-done]').forEach(check => check.onchange = () => {
    if (!current() || viewOnly()) return;
    update(s => { patchTask(s.todos, check.dataset.prDone, { done: check.checked }); }, { indexNeutral: true, label: 'Update presentation follow-up' });
    ctx.refreshCounts?.();
  });
}
