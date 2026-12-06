// The worker that parses the open's sections (lib/section-parse.mjs, lib/section-files.mjs workerParser): one message a section, its
// files' bytes transferred in, its value cloned back.
import { parseSection } from './section-parse.mjs';

self.onmessage = e => {
  const { id, ...msg } = e.data || {};
  let value;
  try { value = parseSection(msg); } catch (err) { self.postMessage({ id, error: String(err?.message || err), syntax: err instanceof SyntaxError }); return; }
  try { self.postMessage({ id, value }); } catch (err) { self.postMessage({ id, error: String(err?.message || err), clone: true }); }
};
self.postMessage({ ready: true });
