// Bytes inflated without a Blob (plan §4.15j, 18 Nov 2026): kept apart from lib/gzip.mjs, which the shell loads at start.
/** `bytes` inflated ('gzip', 'deflate-raw') as a stream, fed 4 MB at a time, not through a Blob: WebKit reads one by a blob:null URL,
 *  which a navigation cuts off as a page error (plan §4.15j, 18 Nov 2026). Bytes that do not inflate error the stream. */
export function inflated(bytes, format = 'gzip') {
  const ds = new DecompressionStream(format), w = ds.writable.getWriter(), b = new Uint8Array(bytes.buffer ? bytes.buffer : bytes, bytes.byteOffset || 0, bytes.byteLength);
  (async () => { for (let i = 0; i < b.length; i += 1 << 22) await w.write(b.subarray(i, i + (1 << 22))); await w.close(); })().catch(e => w.abort(e).catch(() => {}));
  return ds.readable;
}
