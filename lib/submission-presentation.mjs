// A presentation can store written or imported content. Linked project items
// keep their stable key and last known name.
import { lib_picker_fields$parseDate as parseDate } from "../boot.mjs";

export const SECTION_KINDS = {
  text: 'Text', figure: 'Figure', table: 'Table', dataset: 'Dataset', settings: 'Project settings', html: 'HTML report',
};

// Keep the original deck at its existing address. Additional decks have stable
// IDs, and selection only changes which deck the editor and reader use.
export const ORIGINAL_PRESENTATION = 'original';

function additionalDecks(state) {
  const decks = state?.presentation?.decks;
  return Array.isArray(decks) ? decks : [];
}

export function presentationRecord(state, id) {
  if (id === ORIGINAL_PRESENTATION) return state?.presentation;
  return additionalDecks(state).find(deck => deck?.id === id);
}

export function activePresentationId(state) {
  const id = state?.presentation?.activeId;
  return typeof id === 'string' && presentationRecord(state, id) ? id : ORIGINAL_PRESENTATION;
}

export const presentationName = title => String(title ?? '').trim() || 'Untitled presentation';

export function presentationsOf(state) {
  const original = state?.presentation;
  return [{ id: ORIGINAL_PRESENTATION, title: original?.title }, ...additionalDecks(state)]
    .filter(deck => typeof deck?.id === 'string')
    .map(({ id, title }) => ({ id, title: presentationName(title) }));
}

export function presentationMeeting(state, id) {
  const meeting = presentationRecord(state, id)?.meeting;
  const presented = meeting?.presented === true;
  return {
    presented,
    date: presented && typeof meeting.date === 'string' && parseDate(meeting.date) ? meeting.date : '',
    notes: typeof meeting?.notes === 'string' ? meeting.notes : '',
  };
}

export function removePresentation(state, id) {
  const deck = presentationRecord(state, id);
  if (!deck) return;
  const active = activePresentationId(state);
  if (id === ORIGINAL_PRESENTATION) {
    deck.title = '';
    deck.blocks = [];
    delete deck.meeting;
  } else {
    state.presentation.decks = additionalDecks(state).filter(item => item?.id !== id);
  }
  if (active === id) state.presentation.activeId = additionalDecks(state)[0]?.id || ORIGINAL_PRESENTATION;
  for (const task of state.todos || []) {
    if (task?.presentationId === id) delete task.presentationId;
  }
}

export function presentationOf(state, id = activePresentationId(state)) {
  const value = presentationRecord(state, id) || presentationRecord(state, ORIGINAL_PRESENTATION);
  return {
    title: typeof value?.title === 'string' ? value.title : '',
    blocks: Array.isArray(value?.blocks) ? value.blocks.filter(b => b && typeof b.id === 'string' && Object.hasOwn(SECTION_KINDS, b.kind)) : [],
  };
}

export function presentationBlockTitle(block, sources = []) {
  return block.title?.trim() || sources.find(s => s.key === block.sourceKey)?.title
    || block.sourceTitle || block.fileName?.replace(/\.html?$/i, '') || SECTION_KINDS[block.kind];
}

export function makePresentationBlock(kind, source = {}, id = crypto.randomUUID()) {
  if (!Object.hasOwn(SECTION_KINDS, kind)) throw new Error('Unknown presentation section');
  const block = { id, kind, title: '' };
  if (kind === 'text') return { ...block, text: '' };
  if (kind === 'html') return { ...block, html: source.html, fileName: source.fileName, matches: [] };
  return { ...block, sourceKey: source.key, sourceTitle: source.title };
}

export function hasPresentationContent(block) {
  return (block.kind === 'figure' && typeof block.image === 'string') ||
    (block.kind === 'table' && Array.isArray(block.columns) && Array.isArray(block.rows));
}
