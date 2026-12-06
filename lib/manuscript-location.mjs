// Stable manuscript block IDs and the human-readable places they currently occupy.
export const isManuscriptHeading = b => !!b && (/^h[1-6]$/.test(b.type) || /^Heading/.test(b.styleId || ''));

function* places(state) {
  let heading = 'Manuscript', paragraph = 0;
  for (const block of state.manuscript?.blocks || []) {
    const isHeading = isManuscriptHeading(block);
    if (isHeading) { heading = block.text || 'Untitled section'; paragraph = 0; }
    else if (block.type === 'p') paragraph++;
    const part = isHeading ? 'heading' : ['table', 'figure'].includes(block.type) ? block.type : `paragraph ${paragraph || 1}`;
    yield { block, heading, part };
  }
}

export function blockLocation(state, id, { after = false } = {}) {
  if (id === 'start') return 'Start of manuscript';
  for (const { block, heading, part } of places(state)) if (block.id === id) return `${heading} › ${after ? 'after ' : ''}${part}`;
  return 'Location no longer available, review before accepting';
}

/** The passage index is built once per checklist render or export. Keep full text so an edit outside a preview is detected. */
export function manuscriptPassages(state) {
  const result = new Map();
  for (const { block, heading, part } of places(state)) {
    if (!block.id || !(isManuscriptHeading(block) || block.type === 'p') || !String(block.text || '').trim()) continue;
    result.set(block.id, { blockId: block.id, location: `${heading} › ${part}`, text: String(block.text) });
  }
  return result;
}

export function passageStatus(saved, passages) {
  if (!saved?.blockId) return null;
  const current = passages.get(saved.blockId);
  if (!current) return { label: 'Passage unavailable', location: saved.location, current: null };
  const changed = saved.text !== current.text, moved = saved.location !== current.location;
  const label = changed && moved ? 'Moved and edited' : changed ? 'Text changed' : moved ? 'Location changed' : '';
  return { label, location: current.location, current };
}

/** Locations typed by a reviewer and a linked passage can coexist. A stale link is identified in the export. */
export function reportedWhere(row, passages) {
  const link = passageStatus(row?.passage, passages);
  const location = link && [link.location, link.label && `(${link.label.toLowerCase()})`].filter(Boolean).join(' ');
  return [...new Set([row?.where, location].filter(Boolean))].join(' / ');
}
