// Both clients render one snapshot of the record. Same-day revisions preserve
// earlier drafts, including a file edited in Word between exports.
import { formById, toComplete, toBlocks, toMarkdown } from './registration.mjs';
import { registrationForm, registrationValues } from './protocol-governance.mjs';
import { prosperoWord } from './prospero-word.mjs';
import { lib_text$localDay as localDay } from "../boot.mjs";
import { writeDocx } from './docx-write.mjs';
import { bytesOf, ensureDir, projectLayout, sameContent } from './project-folder.mjs';

export function registrationDraft(state, selected) {
  const form = formById(selected || registrationForm(state));
  if (!form) throw new Error('Choose a known registration form.');
  const values = registrationValues(state, form.id);
  const stage = Object.values(values).find(v => v.rows);
  return { form: form.id, values, missing: toComplete(form, values), stage: stage?.rows || [], notice: stage?.notice || '' };
}

// Resolved Latin fonts and accent 1 of the authors' PROSPERO Word reference.
// Explicit font and color values keep the result independent of the local Office theme.
const heading = (level, sz) => ({ name: 'Heading ' + level,
  para: { before: level === 1 ? 24 : 10, after: 0, keepNext: true, outline: level - 1 },
  run: { font: 'Calibri', color: '4F81BD', b: true, sz } });
const prosperoStyles = { default: { run: { font: 'Cambria', sz: 12, color: '000000' }, para: { after: 10 } }, byId: {
  Normal: { name: 'Normal' },
  BodyText: { name: 'Body Text', para: { before: 9, after: 9 } },
  Heading1: heading(1, 16), Heading2: heading(2, 14), Heading3: heading(3, 12),
} };
async function word(blocks, prospero) {
  const styled = blocks.map(b => {
    if (/^h[1-3]$/.test(b.type)) return { ...b, styleId: 'Heading' + b.type.slice(1) };
    if (b.type === 'table') return { ...b, grid: { cols: [266, 100, 100], sz: 12, borders: 'apa', keepRows: true,
      rows: b.rows.map((cells, i) => ({ header: i === 0, cells: cells.map(text => ({ text, props: { before: 1.8, after: 1.8 } })) })) } };
    if (prospero && b.type === 'p') {
      const prefix = /^(Included|Excluded): /.exec(b.text);
      return { ...b, styleId: 'BodyText', ...(prefix ? { runs: [{ t: prefix[0], b: true }, { t: b.text.slice(prefix[0].length) }] } : {}) };
    }
    return b;
  });
  return bytesOf(await writeDocx({ blocks: styled, styles: prospero ? prosperoStyles : null, references: [], renderCite: () => '', renderResult: () => null }));
}
export async function registrationFiles(s, draft, day = localDay(), revision = '') {
  const form = formById(draft.form), name = form.label.replace(/ \(current\)$/, '');
  const stem = `${name} registration draft ${day}${revision}`, values = { ...draft.values };
  const files = [];
  if (form.registry === 'PROSPERO' && s.searches?.some(r => r.query)) {
    const { exportProject } = await import('./project-exports.mjs');
    const attachment = `${name} search strategy ${day}${revision}.docx`;
    files.push({ name: attachment, data: (await exportProject(s, 'search-strategies')).bytes });
    const id = form.id === 'prospero2025' ? 'pr25-strategy' : 'pr-strategy';
    values[id] = { ...values[id], value: [values[id]?.value?.replace('See attached search strategy. ', ''), 'Attachment: ' + attachment].filter(Boolean).join('\n') };
  }
  const docx = form.id === 'prospero2025'
    ? await prosperoWord(s, form, values)
    : await word(toBlocks(form, values), form.registry === 'PROSPERO');
  files.push({ name: stem + '.md', data: new TextEncoder().encode(toMarkdown(form, values)) },
    { name: stem + '.docx', data: docx });
  return files;
}

export async function saveRegistration(folder, s, draft, { day = localDay(), checkPath = () => {} } = {}) {
  const layout = await projectLayout(folder, s.project?.researchType);
  const dir = layout.dirFor('registration');
  checkPath(dir);
  await ensureDir(folder, dir);
  for (let version = 1; ; version++) {
    const files = await registrationFiles(s, draft, day, version === 1 ? '' : ' v' + version);
    const pending = [], paths = files.map(f => dir + '/' + f.name);
    let conflict = false;
    for (const [i, rel] of paths.entries()) {
      checkPath(rel);
      if (!(await folder.stat(rel)).exists) pending.push(i);
      else if (!(await sameContent(await folder.read(rel), files[i].data, rel.split('.').pop()))) { conflict = true; break; }
    }
    if (conflict) continue;
    // The folder adapter creates without overwriting. A retry fills missing
    // siblings after an interrupted write. Write the Word draft last.
    for (const i of pending) await folder.writeBytes(paths[i], files[i].data);
    return paths;
  }
}
