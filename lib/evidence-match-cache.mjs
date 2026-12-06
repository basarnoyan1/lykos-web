// Cache one workbook pair's row numbers, DOI keys and study labels locally. Every check matches them against the current project.
// Cache entries can only report an unmatched row. All matches take the full workbook path before any value can change.
import { sha256Hex } from './import-safety.mjs';
import { readXlsx } from './xlsx-read.mjs';
import { evidenceIdentities, matchEvidenceRows } from './evidence-update.mjs';

const SLOT = 'lykos.evidenceIdentities.v1', MAX = 128_000;
const yieldPage = () => new Promise(resolve => setTimeout(resolve, 0));
const build = () => globalThis.document?.querySelector?.('meta[name="lykos-build"]')?.content || '';

function cached(storage, key) {
  if (!key) return null;
  try {
    const raw = storage.getItem(SLOT);
    if (!raw || raw.length > MAX) return null;
    const value = JSON.parse(raw);
    return value.key === key && Array.isArray(value.rows) &&
      value.rows.every(r => Array.isArray(r) && r.length === 3 && r.every(x => typeof x === 'string')) ? value.rows : null;
  } catch { return null; }
}

export async function evidenceInputs(s, folder, next, checkRows) {
  const [bytes, sourceBytes] = await Promise.all([folder.read(next.path), next.sources ? folder.read(next.sources) : null]);
  let key = null, storage = null;
  if (checkRows) try { storage = globalThis.window?.localStorage; } catch { /* storage is optional */ }
  if (storage && globalThis.crypto?.subtle) {
    try {
      const hashes = await Promise.all([sha256Hex(bytes), sourceBytes && sha256Hex(sourceBytes)]);
      key = JSON.stringify([build(), ...hashes]);
    } catch { /* an unavailable digest still allows the normal workbook check */ }
    const rows = cached(storage, key);
    if (rows) {
      const { unmatched } = matchEvidenceRows(s, rows);
      if (unmatched.length) return { unmatched };
    }
  }
  const book = await readXlsx(bytes);
  if (sourceBytes) await yieldPage();
  const sources = sourceBytes ? await readXlsx(sourceBytes) : null;
  if (checkRows) {
    await yieldPage();
    const { rows } = evidenceIdentities(book, sources), { unmatched } = matchEvidenceRows(s, rows);
    if (unmatched.length) {
      if (key) try { const raw = JSON.stringify({ key, rows }); if (raw.length <= MAX) storage.setItem(SLOT, raw); } catch { /* quota or no storage */ }
      return { unmatched };
    }
  }
  return { book, sources };
}
