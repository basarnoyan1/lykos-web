import { resultDocxBlocks, resultNotes } from './dataset-analysis.mjs';
import { writeTablesDocx } from './docx-write.mjs';
import { tableAppearance } from './output-appearance.mjs';
import { writeXlsx } from './xlsx-write.mjs';

export function analysisDocx(result, source, appearance) {
  const print = tableAppearance(appearance);
  const page = { w: Math.max(16838, Math.ceil((print.width || 0) * 1440) + 1134), h: 11906, margin: 567 };
  return writeTablesDocx({ blocks: resultDocxBlocks(result, `${result.title}. ${source}`, print), font: print.font, size: print.size, page });
}

export function analysisXlsx(result, source, appearance) {
  const { font, size, fill } = tableAppearance(appearance);
  const sheets = result.tables.map(t => ({ name: t.title || result.title, rows: [t.header, ...t.rows] }));
  sheets.push({ name: 'Notes', rows: [['Field', 'Value'], ['Source', source], ...resultNotes(result)] });
  return writeXlsx(sheets, { font, size, headerFill: fill });
}
