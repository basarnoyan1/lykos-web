// Shell commands that only views loaded on first use call (Settings › Storage, institutional access, the Web of Science and Scopus
// window): kept out of lib/native.mjs, which the shell loads at start (app/test/startup-graph.test.mjs, 15 November 2026).
import { lib_native$invoke as invoke } from "../boot.mjs";

/** `{ state: 'on' | 'off' | 'unknown', client }`: a VPN tunnel with an address, and whether the named client app is installed (src-tauri/src/vpn.rs). */
export const vpnStateNative = client => invoke('vpn_state', { client: String(client || '') });
/** Opens the installed VPN client by its app name; nothing is passed to it. */
export const openVpnClientNative = client => invoke('open_vpn_client', { client: String(client || '') });

/** The PDF the Lykos browser saved last, by the id of its `browser-pdf` event; once. */
export const browserTakePdfNative = id => invoke('browser_take_pdf', { id });
/** Calls `fn({ id, name, url, page, at })` when the Lykos browser has saved a PDF to Downloads: the file's address, the page it was on and when (RFC 3339). */
export function onBrowserPdf(fn) {
  const t = typeof window !== 'undefined' ? window.__TAURI_INTERNALS__ : null;
  if (!t?.transformCallback) return;
  const handler = t.transformCallback(ev => fn(ev?.payload || {}));
  t.invoke('plugin:event|listen', { event: 'browser-pdf', target: { kind: 'Any' }, handler }).catch(err => console.warn('[browser]', err));
}

/** What the app keeps on this machine, in bytes (Settings > Storage): `{ app_data, backups, cache, web, indexed_db: [[folder, bytes]], capped }`. */
export const storageSizesNative = () => invoke('storage_sizes');
/** The app's own backups: `[[name, bytes, modified ms]]`; the paper download tool removed (src-tauri/src/storage.rs). */
export const appBackupsNative = () => invoke('app_backups');
export const removePaperToolNative = () => invoke('remove_paper_tool');
// The backups folder in the Finder, or one backup in it selected (`name`); the web view's caches cleared (never its data); both need a
// shell built after 6 Dec 2026 (src-tauri/src/storage.rs) and reject in an older one.
export const revealAppBackupNative = (name = null) => invoke('reveal_app_backup', name ? { name } : {});
export const clearWebCacheNative = () => invoke('clear_web_cache');

// Web of Science / Scopus session window (src-tauri/src/site.rs): a fixed list
// of page actions, evaluated by the shell; the site cannot call back.
export const siteOpenNative = (site, navigate = true, show = true, to = null) => invoke('site_open', { site, navigate, show, to });
export const sitePageNative = (action, args = {}) => invoke('site_eval', { action, args });
export const siteDownloadsNative = () => invoke('site_downloads');
export const siteTakeDownloadNative = id => invoke('site_take_download', { id });
