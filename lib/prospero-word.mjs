// A blank copy of the reference form supplies the headings, page setup, Word
// styles, numbering, theme and three-column table. Only marked answers change.
import { lib_text$esc as esc } from "../boot.mjs";
import { pPrX, rPrX } from './docx-write-doc.mjs';
import { entries, read, readText } from './unzip.mjs';
import { zip } from './zip.mjs';

async function templateBytes() {
  if (globalThis.process?.versions?.node) {
    const nodeFs = 'node:fs/promises';
    const { readFile } = await import(nodeFs);
    return readFile(new URL('../assets/registration/PROSPERO.docx', import.meta.url));
  }
  const response = await fetch(new URL('./assets/registration/PROSPERO.docx', document.baseURI));
  if (!response.ok) throw new Error('Could not open the PROSPERO Word template.');
  return new Uint8Array(await response.arrayBuffer());
}

function paragraph(styleId, text, bold = false) {
  return '<w:p>' + pPrX({ styleId }) + '<w:r>' + rPrX({ b: bold || undefined }) +
    '<w:t xml:space="preserve">' + esc(text) + '</w:t></w:r></w:p>';
}

function answerParagraphs(id, value) {
  const answers = value.split(/\n+/).filter(Boolean);
  return answers.flatMap((line, index) => {
    const style = index === 0 ? 'FirstParagraph' : 'BodyText';
    const criterion = /^(Included|Excluded):\s*(.*)$/.exec(line);
    if (criterion) return [paragraph(style, criterion[1], true), paragraph('BodyText', criterion[2])];
    if (id === 'pr25-additionalOutcomes' && /^\d+\.\s+/.test(line)) {
      // This is the reference's native numbered list for additional outcomes.
      return '<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1002"/></w:numPr></w:pPr><w:r><w:t xml:space="preserve">' +
        esc(line.replace(/^\d+\.\s+/, '')) + '</w:t></w:r></w:p>';
    }
    return paragraph(style, line);
  }).join('');
}

export async function prosperoWord(state, form, values) {
  const template = await templateBytes();
  const rows = values['pr25-stage'].rows;
  const fields = new Map(form.fields.map(f => [f.id, f]));
  const byline = (state.paper?.authors || []).map(a => a?.name).filter(Boolean).join(', ');
  // Each slot occupies its own template paragraph. Replace all slots in one
  // pass so an author's answer containing template-like text is still literal.
  const slots = /<w:p><w:pPr><w:pStyle w:val="([^"]+)"\/><\/w:pPr><w:r><w:t>\{\{(title|authors|pr25-[\w-]+)\}\}<\/w:t><\/w:r><\/w:p>|\{\{(started|completed)(\d+)\}\}/g;
  const fill = (_, style, key, flag, index) => {
    if (flag) return rows[index][flag] ? '✓' : '';
    if (key === 'title') return paragraph(style, values['pr25-title']?.value || '[Add review title]');
    if (key === 'authors') return paragraph(style, byline || '[Add author names]');
    const field = fields.get(key);
    if (!field) throw new Error('Unknown field in the PROSPERO Word template: ' + key);
    return answerParagraphs(key, String(values[key]?.value || (field.byRegistry ? '[Assigned by PROSPERO.]' : '[to complete]')));
  };
  const files = await Promise.all(entries(template).map(async entry => {
    let data;
    if (entry.name === 'word/document.xml') data = (await readText(template, entry.name)).replace(slots, fill);
    else data = await read(template, entry);
    return { name: entry.name, data };
  }));
  return new Uint8Array(await (await zip(files)).arrayBuffer());
}
