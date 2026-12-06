// One IndexedDB database with one object store (store.mjs's project, rengine.mjs's package cache). The connection is kept, but not
// a failure: a refused open (storage briefly unavailable) or a connection the browser closed (site data cleared) is opened again on
// the next call, instead of failing every call until reload.
export function idbStore(name, store, abortMessage) {
  let db = null;
  const open = () => {
    if (db) return db;
    let opening = null;
    const drop = () => { if (db === opening) db = null; };
    opening = db = new Promise((resolve, reject) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(store);
      req.onsuccess = () => { req.result.onclose = drop; resolve(req.result); };
      req.onerror = () => reject(req.error);
    });
    opening.catch(drop);
    return opening;
  };
  const op = (mode, fn) => open().then(d => new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    const r = fn(t.objectStore(store));
    t.oncomplete = () => resolve(r?.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error(abortMessage));
  }));
  return { open, op };
}
