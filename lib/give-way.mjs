// A long loop on the main thread gives way every SLICE ms, so a pointer over the sidebar still shows its hover, a key still answers and
// a frame still paints while it runs (29 Nov 2026: the sidebar's :hover is CSS, but WebKit applies it on the main thread, so any task
// longer than a frame held it). `const yieldIfDue = giveWay(); for (...) { work(); await yieldIfDue(); }`: the loop's results are
// those of the same loop without the awaits, only spread over tasks.
export const SLICE = 8;
const now = () => (globalThis.performance ? performance.now() : Date.now());
const task = () => new Promise(r => setTimeout(r, 0));
export function giveWay(slice = SLICE) {
  let since = now();
  return async () => {
    // a hidden window paints nothing and may hold its timers back (WebKit clamps them in a window behind others): it runs on
    if (now() - since < slice || globalThis.document?.hidden) return;
    await task();
    since = now();
  };
}
