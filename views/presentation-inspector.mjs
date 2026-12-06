// A presentation owns one details pane. Its slide and notes stay mounted while a selection is open.
import { lib_ui_actions$uiBar as uiBar } from "../boot.mjs";

const readers = new WeakMap();

export function slideInspector(host) {
  return readers.get(host.closest('.presentation-focus'));
}

export function mountSlideInspector(stage, arrange) {
  const panel = stage.querySelector('.presentation-inspector');
  panel.innerHTML = uiBar({ kind: 'head', id: 'slide-details-head', label: 'Slide details',
    lead: { title: 'Details', level: 'h2' },
    actions: [{ id: 'slide-details-close', label: 'Close details', icon: 'close', iconOnly: true, keep: true }] })
    + '<div class="presentation-source" data-inspector-body></div>';
  const body = panel.lastElementChild, close = panel.querySelector('#slide-details-close');
  let selection;
  const inspector = {
    panel,
    open(owner, content, restoreFocus, onClose) {
      selection?.onClose?.();
      selection = { owner, restoreFocus, onClose };
      body.replaceChildren(content);
      panel.hidden = false;
      arrange();
      panel.scrollTop = 0;
      close.focus({ preventScroll: true });
    },
    close(focus = true, owner) {
      if (!selection || (owner && owner !== selection.owner)) return;
      const previous = selection;
      selection = null;
      panel.hidden = true;
      body.replaceChildren();
      previous.onClose?.();
      arrange();
      if (focus) previous.restoreFocus();
    },
  };
  close.onclick = () => inspector.close();
  readers.set(stage, inspector);
  return inspector;
}
