/* No framework state: HTML owns the view; EventSource reconnects on network changes. */
document.addEventListener('submit', (event) => {
  const form = event.target;
  if (form.dataset.confirm && !window.confirm(form.dataset.confirm)) {
    event.preventDefault();
    return;
  }
  if (!form.hasAttribute('hx-get')) {
    const button = event.submitter || form.querySelector('button[type="submit"],button:not([type])');
    if (button) { button.disabled = true; button.textContent = 'Working…'; }
  }
});
function syncContinue() {
  const summary = document.querySelector('[data-run-live]');
  if (summary) document.querySelectorAll('[data-continue]').forEach(button => {
    button.disabled = summary.dataset.runLive === 'true';
  });
}
document.addEventListener('htmx:afterSwap', syncContinue);
document.addEventListener('DOMContentLoaded', () => {
  syncContinue();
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

