/** Listen for Escape inside an embedded scriptless document. WebKit does not execute
 * the shell's key listeners there, but delivers the browser's close request. The inert
 * nonmodal dialog observes that request without introducing a visible or focusable UI. */
export function observeFrameCloseRequest(doc, onClose) {
  const watcher = doc.createElement('dialog');
  if (!('closedBy' in watcher)) {
    const onKey = event => {
      if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); onClose(); }
    };
    doc.addEventListener('keydown', onKey);
    return () => doc.removeEventListener('keydown', onKey);
  }
  watcher.className = 'lykos-report-escape';
  watcher.closedBy = 'closerequest';
  watcher.inert = true;
  watcher.hidden = true;
  doc.body.append(watcher);
  watcher.show();
  const closed = new MutationObserver(() => { if (!watcher.open) onClose(); });
  closed.observe(watcher, { attributes: true, attributeFilter: ['open'] });
  return () => { closed.disconnect(); watcher.remove(); };
}
