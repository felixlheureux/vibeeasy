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
}
document.addEventListener('htmx:afterSwap', syncContinue);
function syncRunMode() {
  const mode = document.querySelector('select[name="mode"]');
  if (!mode) return;
  const form = mode.form;
  form.elements.task.disabled = mode.value !== 'continue';
  form.elements.limit.disabled = mode.value === 'instruction';
  form.elements.notes.required = mode.value === 'instruction';
  form.querySelector('[data-note-requirement]').textContent = mode.value === 'instruction' ? 'required' : 'optional';
  form.querySelector('[data-task-hint]').textContent = mode.value === 'instruction'
    ? 'Instruction runs work independently of task assignments.'
    : mode.value === 'queue' ? 'The current queue selects the next task. Explain how to preserve unfinished work below.'
    : 'Leave blank to continue unfinished work or select the next task.';
  form.querySelector('[data-limit-hint]').textContent = mode.value === 'instruction'
    ? 'Instruction runs execute once.' : 'Sequential, up to this many. An exact assignment runs one task.';
}
document.addEventListener('change', (event) => {
  if (event.target.matches('select[name="mode"]')) syncRunMode();
});
document.addEventListener('DOMContentLoaded', () => {
  syncContinue();
  syncRunMode();
  const timeline = document.querySelector('[data-stream]');
  if (!timeline) return;
  const status = document.querySelector('.stream-state');
  const url = timeline.dataset.stream + '?cursor=' + encodeURIComponent(timeline.dataset.cursor || '');
  const source = new EventSource(url);
  source.onopen = () => { status.textContent = '● Connected'; };
  source.onerror = () => { status.textContent = 'Reconnecting…'; };
  source.onmessage = (event) => {
    const opened = new Set([...timeline.querySelectorAll('details[open][data-key]')].map(el => el.dataset.key));
    timeline.innerHTML = JSON.parse(event.data).html;
    timeline.querySelectorAll('details[data-key]').forEach(el => { el.open = opened.has(el.dataset.key); });
    status.textContent = '● Connected';
  };
  window.addEventListener('pagehide', () => source.close());
});
window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });

