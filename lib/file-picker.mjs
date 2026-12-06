// Open the native file chooser during the original user gesture.
export function pick({ accept, multiple, directory }, fn) {
  const i = document.createElement('input');
  i.type = 'file';
  if (accept) i.accept = accept;
  if (multiple) i.multiple = true;
  if (directory) { i.webkitdirectory = true; i.multiple = true; }
  i.hidden = true; document.body.appendChild(i);
  i.onchange = async () => { try { if (i.files.length) await fn([...i.files]); } finally { i.remove(); } };
  i.oncancel = () => i.remove();
  i.click();
}
