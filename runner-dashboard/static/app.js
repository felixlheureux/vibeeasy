/* No framework state: HTML owns the view; EventSource reconnects on network changes. */
document.addEventListener('submit', (event) => {
  const form = event.target;
  if (form.dataset.confirm && !window.confirm(form.dataset.confirm)) {
    event.preventDefault();
    return;
  }
  if (!form.hasAttribute('hx-get')) {
    form.dataset.submitting = 'true';
    const button = event.submitter || form.querySelector('button[type="submit"],button:not([type])');
    if (button) { button.disabled = true; button.textContent = 'Working…'; }
    form.querySelectorAll('button').forEach(button => { button.disabled = true; });
  }
});
function syncContinue() {
  const summary = document.querySelector('[data-checkout-busy]');
  if (summary) document.querySelectorAll('[data-continue],[data-start]').forEach(button => {
    button.disabled = button.form.dataset.submitting === 'true' || summary.dataset.checkoutBusy === 'true';
  });
  const current = document.querySelector('[data-run-live]');
  const liveForm = document.querySelector('#live-message');
  if (current && liveForm) liveForm.hidden = current.dataset.runLive !== 'true' && !liveForm.querySelector('textarea').value.trim() && !liveForm.querySelector('[role="alert"]');
  if (liveForm) {
    liveForm.parentElement.hidden = liveForm.hidden;
    liveForm.closest('.run-grid').classList.toggle('single', liveForm.hidden);
  }
  const active = document.querySelector('[data-active-turn]');
  if (active) {
    document.querySelectorAll('[data-steer]').forEach(button => {
      const target = button.form.querySelector('[data-message-turn]');
      const hasText = button.form.elements.message.value.trim();
      const changed = hasText && target.value && target.value !== active.dataset.activeTurn;
      button.disabled = button.form.dataset.submitting === 'true' || !active.dataset.activeTurn || changed;
      if (!hasText || !target.value) {
        button.form.querySelector('[data-message-attempt]').value = active.dataset.activeAttempt;
        target.value = active.dataset.activeTurn;
      }
    });
    const hint = document.querySelector('[data-steer-hint]');
    const target = document.querySelector('[data-message-turn]');
    const changed = active.dataset.activeTurn && target && target.value && target.value !== active.dataset.activeTurn;
    if (hint) hint.textContent = changed ? 'The targeted turn ended. Your text is preserved; refresh to choose the current turn before sending.' : active.dataset.activeTurn ? 'Messages target this active turn only.' : 'No active turn. Resume a conversation from this run or history.';
  }
}
function expandedDetails(root) {
  return new Set([...root.querySelectorAll('details[open][data-key]')].map(el => el.dataset.key));
}
function restoreDetails(root, expanded) {
  root.querySelectorAll('details[data-key]').forEach(el => { el.open = expanded.has(el.dataset.key); });
}
const detailsBeforeSwap = new WeakMap();
document.addEventListener('htmx:beforeSwap', event => {
  detailsBeforeSwap.set(event.detail.target, expandedDetails(event.detail.target));
});
document.addEventListener('htmx:afterSwap', event => {
  const target = event.detail.target;
  if (detailsBeforeSwap.has(target)) {
    restoreDetails(target, detailsBeforeSwap.get(target));
    detailsBeforeSwap.delete(target);
  }
  syncContinue();
});
function syncRunMode() {
  const mode = document.querySelector('select[name="mode"]');
  if (!mode) return;
  const form = mode.form;
  const resuming = mode.value === 'continue' && !!form.elements.resume_attempt_id.value;
  form.elements.task.disabled = mode.value !== 'continue' || resuming;
  form.elements.resume_attempt_id.disabled = mode.value !== 'continue';
  form.elements.limit.disabled = mode.value === 'instruction' || resuming;
  form.elements.notes.required = mode.value === 'instruction';
  form.querySelector('[data-note-requirement]').textContent = mode.value === 'instruction' ? 'required' : 'optional';
  form.querySelector('[data-task-hint]').textContent = resuming ? 'Continue resumes the selected conversation with its existing context.' : mode.value === 'instruction'
    ? 'Instruction runs work independently of task assignments.'
    : mode.value === 'queue' ? 'The current queue selects the next task. Explain how to preserve unfinished work below.'
    : 'Leave blank to continue unfinished work or select the next task.';
  form.querySelector('[data-limit-hint]').textContent = resuming ? 'A saved-session continuation runs once.' : mode.value === 'instruction'
    ? 'Instruction runs execute once.' : 'Sequential, up to this many. An exact assignment runs one task.';
}
document.addEventListener('change', (event) => {
  if (event.target.matches('select[name="mode"],select[name="resume_attempt_id"]')) syncRunMode();
});
document.addEventListener('DOMContentLoaded', () => {
  syncContinue();
  syncRunMode();
  const timeline = document.querySelector('[data-stream]');
  if (!timeline) return;
  const status = document.querySelector('.stream-state');
  const url = new URL(timeline.dataset.stream, window.location.href);
  url.searchParams.set('cursor', timeline.dataset.cursor || '');
  const source = new EventSource(url);
  source.onopen = () => { status.textContent = '● Connected'; };
  source.onerror = () => { status.textContent = 'Reconnecting…'; };
  source.onmessage = (event) => {
    const opened = expandedDetails(timeline);
    const update = JSON.parse(event.data);
    timeline.innerHTML = update.html;
    const summary = document.querySelector('[data-run-live]');
    if (summary && typeof update.run_live === 'boolean' && summary.dataset.runLive !== String(update.run_live)) {
      htmx.trigger('#run-summary', 'run-state-changed');
    }
    restoreDetails(timeline, opened);
    status.textContent = '● Connected';
  };
  window.addEventListener('pagehide', () => source.close());
});
window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });

