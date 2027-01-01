window.pageControllers = window.pageControllers || {};

window.pageControllers.eventtracker = function () {
  const root = document.getElementById('event-tracker-page');
  if (!root) return;
  if (root.dataset.initialized === 'true') {
    window.pageControllers.__eventTrackerRefresh?.();
    return;
  }
  root.dataset.initialized = 'true';

  const byId = (id) => document.getElementById(id);
  const titleInput = byId('event-tracker-title');
  const form = byId('event-tracker-form');
  const startButton = byId('event-tracker-start');
  const stopButton = byId('event-tracker-stop');
  const refreshButton = byId('event-tracker-refresh');
  const message = byId('event-tracker-message');
  const connectionPill = byId('event-tracker-connection');
  const statusPill = byId('event-tracker-status');
  const summaryContent = byId('event-tracker-summary-content');

  let activeEvent = null;
  let lastSavedEvent = null;
  let actionBusy = false;
  let refreshBusy = false;

  function isConnected() {
    const bridge = window.connection?.getBridge?.();
    return Boolean(bridge?.connected && bridge?.authenticated);
  }

  function setMessage(text, tone = 'info') {
    message.textContent = text;
    message.dataset.tone = tone;
  }

  function setConnectionStatus() {
    const state = window.connection?.getConnectionState?.();
    const connected = isConnected();
    connectionPill.dataset.state = connected ? 'connected' : 'offline';
    byId('event-tracker-connection-label').textContent = connected
      ? 'Bot connected'
      : (state?.label || 'Waiting for bot');
  }

  function formatTimestamp(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  }

  function addDetail(list, label, value) {
    const item = document.createElement('div');
    item.className = 'event-tracker-detail';
    const term = document.createElement('dt');
    term.textContent = label;
    const description = document.createElement('dd');
    description.textContent = value == null || value === '' ? '—' : String(value);
    item.append(term, description);
    list.appendChild(item);
  }

  function renderSummary(event, isSaved) {
    summaryContent.replaceChildren();
    if (!event) {
      const empty = document.createElement('p');
      empty.className = 'event-tracker-empty';
      empty.textContent = 'No event is currently being tracked.';
      summaryContent.appendChild(empty);
      return;
    }

    const details = document.createElement('dl');
    details.className = 'event-tracker-details';
    addDetail(details, 'Title', event.title);
    addDetail(details, 'Stream ID', event.stream_id);
    addDetail(details, 'Unique participants', event.participant_count);
    addDetail(details, 'Started', formatTimestamp(event.started_at));
    addDetail(details, 'Ended', formatTimestamp(event.ended_at));
    addDetail(details, 'Event ID', event.event_id);
    summaryContent.appendChild(details);

    if (isSaved) {
      statusPill.textContent = 'Saved';
      statusPill.dataset.state = 'saved';
    } else if (event.status === 'ready_to_persist') {
      statusPill.textContent = 'Save pending';
      statusPill.dataset.state = 'pending';
    } else {
      statusPill.textContent = 'Tracking';
      statusPill.dataset.state = 'tracking';
    }
  }

  function updateControls() {
    const connected = isConnected();
    titleInput.disabled = actionBusy || refreshBusy || Boolean(activeEvent);
    startButton.disabled = actionBusy || refreshBusy || !connected || Boolean(activeEvent);
    stopButton.disabled = actionBusy || refreshBusy || !connected || !activeEvent;
    refreshButton.disabled = actionBusy || refreshBusy || !connected;
    stopButton.textContent = activeEvent?.status === 'ready_to_persist'
      ? 'Retry save'
      : 'Stop and save';

    if (!activeEvent && !lastSavedEvent) {
      statusPill.textContent = connected ? 'No active event' : 'Disconnected';
      statusPill.dataset.state = connected ? 'idle' : 'error';
      renderSummary(null, false);
    }
  }

  function renderCurrentEvent() {
    if (activeEvent) {
      renderSummary(activeEvent, false);
      return;
    }
    if (lastSavedEvent) {
      renderSummary(lastSavedEvent, true);
      return;
    }
    renderSummary(null, false);
  }

  async function sendAction(action, payload = {}) {
    const bridge = window.connection?.getBridge?.();
    if (!bridge?.connected || !bridge?.authenticated) {
      throw new Error('Connect to the bot before managing tracked events.');
    }
    const response = await bridge.sendWithResponse(action, payload, 30000);
    if (!response?.ok) {
      throw new Error(response?.error || 'The bot rejected the request.');
    }
    return response.result;
  }

  async function refreshStatus(force = false) {
    if (!isConnected()) {
      setConnectionStatus();
      setMessage(activeEvent || lastSavedEvent
        ? 'Bot disconnected; the displayed event details may be out of date.'
        : 'Connect to the bot to check for an active event.');
      updateControls();
      return;
    }
    if (refreshBusy || (actionBusy && !force)) return;

    refreshBusy = true;
    updateControls();
    try {
      const event = await sendAction('get_tracked_event');
      activeEvent = event || null;
      if (activeEvent) {
        lastSavedEvent = null;
      } else if (lastSavedEvent?.status !== 'completed') {
        lastSavedEvent = null;
      }
      renderCurrentEvent();
      setMessage(
        activeEvent
          ? 'Current tracker status refreshed.'
          : (lastSavedEvent ? 'The last event was saved.' : 'No event is currently being tracked.'),
        'info'
      );
    } catch (error) {
      setMessage(error.message || String(error), 'error');
    } finally {
      refreshBusy = false;
      updateControls();
    }
  }

  async function startTracking(event) {
    event.preventDefault();
    if (!form.reportValidity() || actionBusy) return;
    const title = titleInput.value.trim();
    if (!title) {
      titleInput.focus();
      setMessage('Enter an event title before starting tracking.', 'error');
      return;
    }

    actionBusy = true;
    updateControls();
    setMessage('Starting event tracking…');
    try {
      const startedEvent = await sendAction('start_tracked_event', { title });
      if (!startedEvent) throw new Error('The bot did not return the started event.');
      activeEvent = startedEvent;
      lastSavedEvent = null;
      titleInput.value = '';
      renderCurrentEvent();
      setMessage('Event tracking started.', 'success');
    } catch (error) {
      await refreshStatus(true);
      setMessage(error.message || String(error), 'error');
    } finally {
      actionBusy = false;
      updateControls();
    }
  }

  async function stopTracking() {
    if (!activeEvent || actionBusy) return;
    actionBusy = true;
    updateControls();
    setMessage(
      activeEvent.status === 'ready_to_persist'
        ? 'Retrying the event save…'
        : 'Stopping and saving the event…'
    );
    try {
      const completedEvent = await sendAction('stop_tracked_event');
      if (!completedEvent) throw new Error('The bot did not return the saved event summary.');
      activeEvent = null;
      lastSavedEvent = completedEvent;
      renderCurrentEvent();
      setMessage('Event saved successfully.', 'success');
    } catch (error) {
      await refreshStatus(true);
      setMessage(`Save failed; the event is retained for retry. ${error.message || error}`, 'error');
    } finally {
      actionBusy = false;
      updateControls();
    }
  }

  form.addEventListener('submit', startTracking);
  stopButton.addEventListener('click', stopTracking);
  refreshButton.addEventListener('click', refreshStatus);

  if (typeof window.pageControllers.__eventTrackerConnectionCleanup === 'function') {
    window.pageControllers.__eventTrackerConnectionCleanup();
  }
  window.pageControllers.__eventTrackerConnectionCleanup =
    window.connection?.subscribeToConnectionState?.((state) => {
      setConnectionStatus();
      updateControls();
      if (state.authenticated) refreshStatus();
    }) || (() => {});

  window.pageControllers.__eventTrackerRefresh = refreshStatus;
  setConnectionStatus();
  renderCurrentEvent();
  updateControls();
  refreshStatus();
};

if (window.pageControllers.__eventTrackerActivateHandler) {
  document.removeEventListener('page:activate', window.pageControllers.__eventTrackerActivateHandler);
}
window.pageControllers.__eventTrackerActivateHandler = (event) => {
  if (event.detail?.pageId === 'eventtracker') {
    window.pageControllers.__eventTrackerRefresh?.();
  }
};
document.addEventListener('page:activate', window.pageControllers.__eventTrackerActivateHandler);

window.pageControllers.eventtracker();
