import { lib_save$saveFile as saveFile } from "../boot.mjs";

/** Build the selected project export when its command is pressed, using the state it was pressed on. */
export async function saveProjectExport(state, kind, filename, mime, options) {
  const { exportProject } = await import('./project-exports.mjs');
  const { bytes } = await exportProject(state, kind, options);
  return saveFile(bytes, filename, mime);
}
