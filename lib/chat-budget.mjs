// The chat's budget: two fields in a popover anchored to the chat's model picker (DIALOGS §4.2). The defaults for a chat without
// its own budget are two rows of Settings > AI > Models (`chatBudget`); this popover sets the budget of the open chat only.
import { lib_html$esc as esc } from "../boot.mjs";
import { lib_dates$num as num } from "../boot.mjs";
import { lib_ui_components$formField as formField } from "../boot.mjs";
import { lib_ui_actions$dialogFoot as dialogFoot } from "../boot.mjs";
import { lib_menu$closeMenu as closeMenu, lib_menu$onMenuOpen as onMenuOpen, lib_menu$placeMenu as placeMenu } from "../boot.mjs";
import { lib_chat_sessions$BUDGET_LIMITS as BUDGET_LIMITS } from "../boot.mjs";
import { lib_assistant$ensureEngine as ensureEngine, lib_assistant$estimate as estimate, lib_assistant$earlierSummary as earlierSummary, lib_assistant$foldable as foldable, lib_assistant$foldNow as foldNow, lib_assistant$busy as busy } from "../boot.mjs";
import { lib_ai_profile$modelWindow as modelWindow } from "../boot.mjs";

/** A typed count: digits with any grouping ("80,000", "80 000"); NaN when it is not a whole number. */
export const budgetNumber = text => { const t = String(text ?? '').replace(/[\s,.'  ]/g, ''); return /^\d+$/.test(t) ? Number(t) : NaN; };

/** What is wrong with a budget, or '' when both values are within their bounds. */
export function budgetProblem({ calls, tokens }) {
  const [c0, c1] = BUDGET_LIMITS.calls, [t0, t1] = BUDGET_LIMITS.tokens;
  if (!Number.isInteger(calls) || calls < c0 || calls > c1) return `Calls per turn: ${c0} to ${c1}`;
  if (!Number.isInteger(tokens) || tokens < t0 || tokens > t1) return `Token ceiling: ${num(t0)} to ${num(t1)}`;
  return '';
}

/** A count field: text with a numeric keyboard, never a spinner. */
export const countInput = (name, value) => `<input type="text" name="${esc(name)}" inputmode="numeric" autocomplete="off" spellcheck="false" value="${esc(num(value))}">`;

/** "Chat holds about 12,400 of 128,000 tokens", or '' when the model's window is not known. */
export const holdsLine = (held, window) => Number.isFinite(held) && Number.isFinite(window) && window > 0 ? `Chat holds about ${num(Math.round(held))} of ${num(window)} tokens` : '';

/** The held history and the next request are separate estimates. A draft's scope can be known before its token count. */
export function chatBudgetHtml({ calls, tokens }, context = {}) {
  const holds = holdsLine(context.held, context.window), summary = String(context.summary || '').trim();
  const next = context.nextMessage, scope = String(next?.scope || '').trim();
  const count = Number.isFinite(next?.tokens) && next.tokens >= 0 ? `~${num(Math.round(next.tokens))} tokens` : '';
  return `<form class="chat-budget-form"><p class="chat-budget-title" id="chat-budget-title">Budget for this chat</p>
    ${formField('Calls per turn', countInput('calls', calls))}
    ${formField('Token ceiling', countInput('tokens', tokens))}
    ${holds ? `<p class="meta" data-chat-holds>${esc(holds)}</p>` : ''}
    ${scope || count ? `<p class="meta" data-chat-next><strong>Next message</strong><br>${esc([scope, count].filter(Boolean).join(', '))}</p>` : ''}
    ${summary ? `<details class="chat-summary"><summary>Summary of earlier messages</summary><p class="chat-summary-text" data-chat-summary>${esc(summary)}</p></details>` : ''}
    <p class="meta" role="status" data-budget-problem></p>
    ${dialogFoot({ label: 'Chat budget', id: 'chat-budget-foot', actions: [
      { id: 'chat-budget-cancel', label: 'Cancel', keep: true, attrs: { 'data-no': true } },
      ...(context.canFold ? [{ id: 'chat-fold-now', label: 'Fold now', role: 'secondary', type: 'button' }] : []),
      { id: 'chat-budget-save', label: 'Save', role: 'primary', type: 'submit' }] })}</form>`;
}

let active = null;
export function closeChatBudget({ focus = false } = {}) { active?.close(focus); }
onMenuOpen(() => closeChatBudget());

/**
 * Opens the popover under `anchor` (the model picker, or More when the picker has folded into it). `save(budget)` stores it and
 * returns a message for the status line, or throws when the chat changed. `cfg` is the chat's model: with it the popover says what the chat
 * holds against the model's window, shows the summary of earlier messages and folds on request; `valid()` tells the chat is still the open one.
 * `nextMessage()` reads the draft's scope and token count once the engine is ready. A second press on the same anchor closes it.
 */
export async function openChatBudget(anchor, { budget, save, say = () => {}, cfg = null, valid = () => true, refresh = () => {}, nextMessage }) {
  if (active?.anchor === anchor) { closeChatBudget({ focus: true }); return; }
  closeChatBudget(); closeMenu();
  await ensureEngine().catch(() => {});   // the count includes the tool schemas; without them the line is left out
  if (active || !valid()) return;
  const pop = document.createElement('div');
  pop.className = 'chat-budget-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-labelledby', 'chat-budget-title');
  pop.innerHTML = chatBudgetHtml(budget, { held: estimate(''), window: cfg && modelWindow(cfg), summary: earlierSummary(), canFold: !!cfg && foldable() > 0 && !busy(), nextMessage: nextMessage?.() });
  document.body.append(pop);
  const events = new AbortController(), on = { signal: events.signal };
  const close = (focus = false) => {
    if (active?.pop !== pop) return;
    active = null; events.abort(); pop.remove(); anchor.setAttribute('aria-expanded', 'false');
    if (focus && anchor.isConnected) anchor.focus({ preventScroll: true });
  };
  active = { anchor, pop, close };
  anchor.setAttribute('aria-expanded', 'true');
  // Under the picker (above it when there is no room), its start edge at the picker's and inside the window; CSS holds the edge, so
  // a resize needs no listener.
  const r = anchor.getBoundingClientRect(), at = placeMenu(r, pop.offsetHeight);
  pop.style.left = `max(8px, min(${r.left}px, calc(100vw - 8px - min(280px, 100vw - 16px))))`;
  pop.style.top = `${at.top + (at.top >= r.bottom ? 4 : -4)}px`;
  if (at.maxHeight != null) pop.style.maxHeight = `${at.maxHeight}px`;
  const form = pop.querySelector('form'), problem = pop.querySelector('[data-budget-problem]');
  form.onsubmit = e => {
    e.preventDefault();
    const next = { calls: budgetNumber(form.elements.calls.value), tokens: budgetNumber(form.elements.tokens.value) };
    const wrong = budgetProblem(next);
    form.elements.calls.toggleAttribute('aria-invalid', wrong.startsWith('Calls'));
    form.elements.tokens.toggleAttribute('aria-invalid', wrong.startsWith('Token'));
    if (wrong) { problem.textContent = wrong; form.elements[wrong.startsWith('Calls') ? 'calls' : 'tokens'].focus(); return; }
    try { say(save(next)); close(true); } catch (err) { problem.textContent = err.message; }
  };
  pop.querySelector('[data-no]').onclick = () => close(true);
  const foldBtn = pop.querySelector('#chat-fold-now');
  if (foldBtn) foldBtn.onclick = async () => {
    foldBtn.disabled = true; problem.textContent = '';
    try {
      if (!valid()) throw new Error('The open chat changed. Open its budget again.');
      if (!await foldNow(cfg)) throw new Error('Could not summarize. Try again.');
      refresh(); say('Earlier messages are summarized'); close(true);
    } catch (err) { foldBtn.disabled = false; problem.textContent = err.message; }
  };
  pop.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); } });
  document.addEventListener('pointerdown', e => { if (!pop.contains(e.target) && !anchor.contains(e.target)) close(); }, { ...on, capture: true });
  addEventListener('blur', () => close(), on);
  form.elements.calls.focus({ preventScroll: true }); form.elements.calls.select();
}
