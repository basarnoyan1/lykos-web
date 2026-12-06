// The first accept can check for history before loading the restore code.
import { lib_projects$activeFolder as activeFolder } from "../boot.mjs";

export let restoreDepsOverride = null;
export function useRestoreDeps(fn) { restoreDepsOverride = fn; }
export const canRestoreAnswer = () => !!(restoreDepsOverride || activeFolder());
