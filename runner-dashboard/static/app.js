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
  const composer = document.querySelector('[data-agent-composer]');
  if (!current || !composer) return;
  const live = current.dataset.runLive === 'true';
  const text = composer.querySelector('textarea');
  const panel = composer.closest('#live-message');
  const visible = live || current.dataset.currentRun === 'true' || text.value.trim() || panel.querySelector('[role="alert"]');
  panel.hidden = !visible;
  composer.action = `/runs/${panel.dataset.runId}/${live ? 'message' : 'resume'}`;
  text.name = live ? 'message' : 'notes';
  text.placeholder = live ? 'Add context or change direction…' : 'Tell the agent what to fix or continue…';
  panel.querySelector('[data-composer-title]').textContent = live ? 'Message the active agent' : 'Continue this run';
  panel.querySelector('[data-composer-description]').textContent = live ? 'Add direction while this run is working.' : 'Send instructions and continue working from this conversation.';
  panel.querySelector('[data-composer-label]').textContent = live ? 'Message to the active agent' : 'Instructions to continue';
  const target = composer.querySelector('[data-message-turn]');
  const changed = text.value.trim() && target.value && target.value !== current.dataset.activeTurn;
  if (!text.value.trim() || !target.value) {
    composer.querySelector('[data-message-attempt]').value = current.dataset.activeAttempt;
    target.value = current.dataset.activeTurn;
  }
  composer.querySelector('[data-resume-session]').value = current.dataset.resumeAttempt;
  const button = composer.querySelector('[data-steer]');
  button.textContent = live ? 'Send to active agent' : 'Continue with instructions';
  button.disabled = composer.dataset.submitting === 'true' || (live
    ? !current.dataset.activeTurn || changed
    : current.dataset.checkoutBusy === 'true' || current.dataset.currentRun !== 'true');
  panel.querySelector('[data-steer-hint]').textContent = live
    ? changed ? 'The targeted turn ended. Your text is preserved; refresh to choose the current turn before sending.' : current.dataset.activeTurn ? 'Messages target this active turn only.' : 'Waiting for the agent’s active turn.'
    : current.dataset.currentRun !== 'true' ? 'Open the latest run to continue.'
    : current.dataset.checkoutBusy === 'true' ? 'Another run is still active. Wait for it to stop.'
    : current.dataset.resumeAttempt ? 'Reuses this conversation and preserves existing files.'
    : 'No saved conversation is available; continues with your files in a new conversation.';
}
function expandedDetails(root) {
  return new Set([...root.querySelectorAll('details[open][data-key]')].map(el => el.dataset.key));
}
function restoreDetails(root, expanded) {
  root.querySelectorAll('details[data-key]').forEach(el => { el.open = expanded.has(el.dataset.key); });
}
const detailsBeforeSwap = new WeakMap();
// Keep the reading snapshot outside regions replaced by live updates.
document.addEventListener('click', event => {
  const entry = event.target.closest('[data-log-entry]');
  const reader = document.querySelector('#log-reader');
  if (!entry || !reader) return;
  if (!event.target.closest('[data-open-log]') && (window.getSelection().toString() || event.target.closest('a,button,summary,input,textarea,select'))) return;
  const content = entry.querySelector('[data-log-content]');
  if (!content) return;
  reader.dataset.source = entry.dataset.logEntry;
  reader.querySelector('#log-reader-title').textContent = entry.dataset.logLabel;
  reader.querySelector('[data-log-reader-content]').textContent = content.textContent;
  const truncated = entry.querySelector('[data-log-truncated]');
  reader.querySelector('[data-log-reader-truncated]').hidden = !truncated;
  reader.querySelector('[data-log-reader-truncated]').textContent = truncated ? truncated.textContent : '';
  reader.showModal();
  reader.querySelector('[data-log-reader-content]').scrollTop = 0;
});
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
  const resuming = !!form.elements.resume_attempt_id.value;
  if (resuming) mode.value = 'continue';
  form.elements.task.disabled = mode.value !== 'continue' || resuming;
  form.elements.limit.disabled = mode.value === 'instruction';
  form.elements.notes.required = mode.value === 'instruction';
  form.querySelector('[data-note-requirement]').textContent = mode.value === 'instruction' ? 'required' : 'optional';
  form.querySelector('[data-task-hint]').textContent = resuming ? 'Continue resumes the selected conversation with its existing context.' : mode.value === 'instruction'
    ? 'Instruction runs work independently of task assignments.'
    : mode.value === 'queue' ? 'The current queue selects the next task. Explain how to preserve unfinished work below.'
    : 'Leave blank to continue unfinished work or select the next task.';
  form.querySelector('[data-limit-hint]').textContent = resuming ? 'Resume this conversation, then continue queued tasks up to this limit.' : mode.value === 'instruction'
    ? 'Instruction runs execute once.' : 'Sequential, up to this many. An exact assignment runs one task.';
}
document.addEventListener('change', (event) => {
  if (event.target.matches('select[name="mode"]') && event.target.value !== 'continue') {
    event.target.form.elements.resume_attempt_id.value = '';
  }
  if (event.target.matches('select[name="mode"],select[name="resume_attempt_id"]')) syncRunMode();
});
document.addEventListener('DOMContentLoaded', () => {
  syncContinue();
  syncRunMode();
  for (const reader of document.querySelectorAll('.log-reader')) {
    let pressedBackdrop = false;
    const onBackdrop = event => {
      const bounds = reader.getBoundingClientRect();
      return event.target === reader && (event.clientX < bounds.left || event.clientX > bounds.right
        || event.clientY < bounds.top || event.clientY > bounds.bottom);
    };
    reader.addEventListener('pointerdown', event => { pressedBackdrop = onBackdrop(event); });
    reader.addEventListener('click', event => {
      if (pressedBackdrop && onBackdrop(event)) reader.close();
      pressedBackdrop = false;
    });
    reader.querySelector('[data-close-log]').addEventListener('click', () => reader.close());
    reader.addEventListener('close', () => {
      const source = [...document.querySelectorAll('[data-log-entry]')].find(entry => entry.dataset.logEntry === reader.dataset.source);
      source?.querySelector('[data-open-log]').focus({ preventScroll: true });
      reader.querySelector('[data-log-reader-content]').textContent = '';
    });
  }
  const agentReader = document.querySelector('#agent-messages-reader');
  const agentTrigger = document.querySelector('[data-open-agent-messages]');
  if (agentReader && agentTrigger) {
    let request;
    const refresh = agentReader.querySelector('[data-refresh-agent-messages]');
    const content = agentReader.querySelector('[data-agent-messages-content]');
    const status = agentReader.querySelector('[data-agent-message-status]');
    async function loadAgentMessages() {
      request?.abort();
      const pending = new AbortController();
      request = pending;
      refresh.disabled = true;
      status.textContent = 'Loading messages…';
      try {
        const response = await fetch(agentTrigger.dataset.agentUrl, { signal: pending.signal });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const html = await response.text();
        if (!agentReader.open || pending.signal.aborted) return;
        content.innerHTML = html;
        content.scrollTop = 0;
        status.textContent = '';
      } catch {
        if (!pending.signal.aborted) status.textContent = 'Unable to load agent messages. Try Refresh.';
      } finally {
        if (request === pending) refresh.disabled = false;
      }
    }
    agentTrigger.addEventListener('click', () => { agentReader.showModal(); loadAgentMessages(); });
    refresh.addEventListener('click', loadAgentMessages);
    agentReader.addEventListener('close', () => { request?.abort(); status.textContent = ''; });
  }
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
    const task = document.querySelector('#task-activity');
    const taskOpened = task ? expandedDetails(task) : null;
    const update = JSON.parse(event.data);
    timeline.innerHTML = update.html;
    if (task && typeof update.task_html === 'string') {
      task.innerHTML = update.task_html;
      restoreDetails(task, taskOpened);
    }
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

