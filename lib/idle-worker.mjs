// A worker ended once it has had nothing to do for a while (28 Nov 2026, "the app feels heavy"). In WebKit each dedicated worker is a
// JavaScript machine of its own: its heap, its compiled code and whatever it last held (a fit's model, Explore's row sets, a ranking's
// records) stay in the web content process for as long as the worker lives, and a collection on the page does not reach them. A worker
// started again loads its modules again (not measured); an idle one kept holds its heap for the rest of the session.
// `idle()` after the last answer arms the end, `busy()` before a message disarms it; `retire` ends the worker when `quiet()` still holds.

/** The default wait before an idle worker is ended. */
export const RETIRE_MS = 30_000;

export function idleRetire(retire, quiet = () => true, ms = RETIRE_MS) {
  let timer = null;
  const disarm = () => { if (timer) { clearTimeout(timer); timer = null; } };
  return {
    busy: disarm,
    idle() {
      disarm();
      timer = setTimeout(() => { timer = null; if (quiet()) retire(); }, ms);
      timer?.unref?.();   // Node: a test or a tool is never held open by it
    },
    cancel: disarm,
  };
}
