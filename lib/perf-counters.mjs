// What a process did that costs: head writes and the sections they wrote, full project reads, history commits and their folder scans,
// proof checks and how many studies they computed, summary-page syncs queued. Off unless LYKOS_PERF_COUNTERS names a file (Node only);
// then the process appends one JSON line there when it exits: { argv, wallMs, maxRssMB, counts, bytes }. tools/perf-audit.mjs reads the
// lines to see which action did work it could not need (a screening decision that re-checks every proof, a write that rewrites every
// section), and app/test/perf-budget.test.mjs holds the counts of ordinary writes to their budget. Costs one branch per call when off.
const proc = typeof process !== 'undefined' ? process : null;
const FILE = proc?.env?.LYKOS_PERF_COUNTERS || '';
export const countersOn = !!FILE;
const counts = {}, bytes = {};

/** Adds `n` to the counter `name` and, when given, `b` bytes to its byte total. */
export function perfCount(name, n = 1, b = 0) {
  if (!countersOn) return;
  counts[name] = (counts[name] || 0) + n;
  if (b) bytes[name] = (bytes[name] || 0) + b;
}

/** The counts so far (a copy): for a test that runs the action in its own process. */
export function perfCounts() { return { counts: { ...counts }, bytes: { ...bytes } }; }

/** Clears the counts: a test measures one action at a time. */
export function perfReset() { for (const k of Object.keys(counts)) delete counts[k]; for (const k of Object.keys(bytes)) delete bytes[k]; }

if (countersOn) {
  proc.on('exit', () => {
    try {
      const line = JSON.stringify({ argv: proc.argv.slice(1), wallMs: Math.round(proc.uptime() * 1000), maxRssMB: Math.round(proc.resourceUsage().maxRSS / 1024), counts, bytes });
      // a synchronous append: an exit handler cannot wait; the fs module is loaded lazily so the browser build never sees it
      proc.getBuiltinModule?.('node:fs')?.appendFileSync(FILE, `${line}\n`);
    } catch { /* a measurement must never fail the action */ }
  });
}
