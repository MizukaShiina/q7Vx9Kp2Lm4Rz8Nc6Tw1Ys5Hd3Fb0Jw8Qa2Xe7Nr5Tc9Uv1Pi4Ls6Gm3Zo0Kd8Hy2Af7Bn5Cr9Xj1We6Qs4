const titleElement = document.getElementById('giveaway-title');
const prizeElement = document.getElementById('giveaway-prize');
const stateElement = document.getElementById('giveaway-state');
const winnerElement = document.getElementById('winner-name');
const slotStateElement = document.getElementById('slot-state');
const entrantCountElement = document.getElementById('entrant-count');
const entrantsBody = document.getElementById('entrants-body');
const pityWeightingToggle = document.getElementById('pity-weighting-toggle');
const pityWeightingNote = document.getElementById('pity-weighting-note');
const slotFrame = document.querySelector('.slot-frame');
const streamViewToggle = document.getElementById('stream-view-toggle');
const toastElement = document.getElementById('stream-toast');
const confirmationModal = document.getElementById('confirmation-modal');
const confirmationTitle = document.getElementById('confirmation-title');
const confirmationMessage = document.getElementById('confirmation-message');
const confirmationCancel = document.getElementById('confirmation-cancel');
const confirmationConfirm = document.getElementById('confirmation-confirm');
const actionButtons = [...document.querySelectorAll('[data-action]')];

let latestSnapshot = null;
let slotReady = false;
let slotPhase = 'idle';
let queuedSlotMessages = [];
let currentAction = null;
let confirmedAction = null;
let pendingWinner = '';
let toastTimer = 0;
let pityToggleSaving = false;

function setExpandedView(expanded) {
  document.body.classList.toggle('stream-view-expanded', expanded);
  streamViewToggle.setAttribute('aria-expanded', String(expanded));
  streamViewToggle.textContent = expanded ? 'Exit expanded view' : 'Expand view';
}

function appendCell(row, value) {
  const cell = document.createElement('td');
  cell.textContent = value || '—';
  row.appendChild(cell);
}

function participantNames(snapshot) {
  return (Array.isArray(snapshot?.entries) ? snapshot.entries : [])
    .map((entry) => entry?.username)
    .filter((name) => typeof name === 'string' && name.trim())
    .map((name) => name.trim());
}

function sendSlot(type, details = {}) {
  const message = { channel: 'giveaway-slot', type, ...details };
  if (!slotReady || !slotFrame?.contentWindow) {
    queuedSlotMessages.push(message);
    return;
  }
  slotFrame.contentWindow.postMessage(message, '*');
}

function setSlotPhase(phase) {
  slotPhase = phase;
  const labels = {
    idle: 'READY',
    spinning: 'SPINNING',
    holding: 'AWAITING WINNER',
    decelerating: 'SELECTING WINNER',
    reveal: 'WINNER SELECTED',
  };
  slotStateElement.textContent = labels[phase] || 'READY';
}

function showNotice(message, tone = 'info', duration = 5000) {
  window.clearTimeout(toastTimer);
  toastElement.textContent = message;
  toastElement.dataset.tone = tone;
  toastElement.classList.remove('hidden');
  if (duration > 0) {
    toastTimer = window.setTimeout(() => {
      toastElement.classList.add('hidden');
    }, duration);
  }
}

function render(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return;

  if (!pityToggleSaving && pityWeightingToggle) {
    pityWeightingToggle.checked = snapshot.pityEnabled !== false;
    updatePityWeightingNote();
  }

  const giveawayState = snapshot.giveawayState || 'IDLE';
  const entries = Array.isArray(snapshot.entries) ? snapshot.entries : [];
  titleElement.textContent = snapshot.title || 'Live giveaway';
  prizeElement.textContent = snapshot.prize || 'Waiting for reward';
  stateElement.textContent = giveawayState;
  stateElement.dataset.state = giveawayState;
  entrantCountElement.textContent = String(entries.length);
  entrantsBody.replaceChildren();

  if (!entries.length) {
    const row = document.createElement('tr');
    row.className = 'empty-row';
    const cell = document.createElement('td');
    cell.colSpan = 3;
    cell.textContent = 'Waiting for entrants';
    row.appendChild(cell);
    entrantsBody.appendChild(row);
  } else {
    for (const entry of entries) {
      const row = document.createElement('tr');
      appendCell(row, entry.username);
      appendCell(row, entry.weight);
      appendCell(row, entry.odds);
      entrantsBody.appendChild(row);
    }
  }

  updateActionButtons(snapshot);
}

function updateActionButtons(snapshot = latestSnapshot) {
  const state = snapshot?.giveawayState || 'IDLE';
  const hasWinners = Number(snapshot?.winnersCount) > 0;

  for (const button of actionButtons) {
    const action = button.dataset.action;
    let enabled = false;
    if (action === 'start') enabled = state === 'IDLE';
    if (action === 'lock') enabled = state === 'RUNNING';
    if (action === 'roll') enabled = state === 'ROLLING';
    if (action === 'finish') enabled = state === 'ROLLING';
    if (action === 'reset') enabled = state !== 'IDLE' && !hasWinners;
    if (action === 'pity-curve') enabled = true;

    button.disabled = currentAction !== null || !enabled;
    if (action === 'roll') {
      const winnerNumber = (Number(snapshot?.winnersCount) || 0) + 1;
      button.textContent = `Roll winner #${winnerNumber}`;
    }
  }
  if (pityWeightingToggle) {
    pityWeightingToggle.disabled = currentAction !== null || pityToggleSaving;
  }
}

function updatePityWeightingNote(enabled = pityWeightingToggle?.checked === true) {
  if (!pityWeightingNote) return;
  pityWeightingNote.textContent = enabled
    ? 'Pity weighting is on: pity bonuses affect odds.'
    : 'Pity weighting is off: tracking continues, but ticket counts and subscriber multipliers still affect odds.';
}

async function savePityWeighting(enabled) {
  if (pityToggleSaving) return;
  const api = window.electronAPI;
  if (typeof api?.requestGiveawayStreamViewAction !== 'function') {
    showNotice('The StreamView action bridge is unavailable.', 'error', 0);
    pityWeightingToggle.checked = latestSnapshot?.pityEnabled !== false;
    updatePityWeightingNote();
    return;
  }

  pityToggleSaving = true;
  updateActionButtons();
  showNotice('Saving pity weighting…', 'info', 0);
  try {
    const result = await api.requestGiveawayStreamViewAction(
      'pity-toggle',
      { enabled }
    );
    if (!result || result.ok !== true) {
      throw new Error(result?.error || 'Failed to save pity weighting.');
    }
    showNotice(result.message || 'Pity weighting saved.', 'success');
  } catch (error) {
    pityWeightingToggle.checked = latestSnapshot?.pityEnabled !== false;
    updatePityWeightingNote();
    showNotice(error instanceof Error ? error.message : String(error), 'error', 0);
  } finally {
    pityToggleSaving = false;
    updateActionButtons();
  }
}

function syncSlot(snapshot, previous) {
  const state = snapshot.giveawayState || 'IDLE';
  const previousState = previous?.giveawayState;
  const names = participantNames(snapshot);
  const entriesChanged = JSON.stringify(names) !== JSON.stringify(participantNames(previous));

  if (state === 'IDLE') {
    if (!previous || previousState !== 'IDLE' || slotPhase !== 'idle') {
      sendSlot('reset', { participants: names });
      setSlotPhase('idle');
    } else if (entriesChanged) {
      sendSlot('update-participants', { participants: names });
    }
    return;
  }

  if (state === 'ROLLING') {
    if (!previous) {
      if (Number(snapshot.winnersCount) > 0 && snapshot.winner) {
        sendSlot('show-winner', { winner: snapshot.winner, participants: names });
        setSlotPhase('reveal');
      } else {
        sendSlot('update-participants', { participants: names });
        sendSlot('start');
        setSlotPhase('spinning');
      }
    } else if (previousState !== 'ROLLING') {
      sendSlot('update-participants', { participants: names });
      sendSlot('start');
      setSlotPhase('spinning');
    } else if (entriesChanged && slotPhase !== 'reveal' && slotPhase !== 'decelerating') {
      sendSlot('update-participants', { participants: names });
    }
    return;
  }

  if (slotPhase === 'reveal') {
    sendSlot('reset', { participants: names });
    setSlotPhase('idle');
  } else if (entriesChanged) {
    sendSlot('update-participants', { participants: names });
  }
}

function receiveSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return;
  const previous = latestSnapshot;
  latestSnapshot = snapshot;
  render(snapshot);
  syncSlot(snapshot, previous);
}

function openConfirmation(action) {
  confirmedAction = action;
  if (action === 'reset') {
    confirmationTitle.textContent = 'Reset this giveaway?';
    confirmationMessage.textContent = 'This action cannot be undone.';
  } else {
    const winnerNumber = (Number(latestSnapshot?.winnersCount) || 0) + 1;
    confirmationTitle.textContent = `Roll winner #${winnerNumber}?`;
    confirmationMessage.textContent = 'The slot will slow down while the server resolves the selected winner.';
  }
  confirmationModal.classList.remove('hidden');
  confirmationCancel.focus();
}

function closeConfirmation() {
  confirmedAction = null;
  confirmationModal.classList.add('hidden');
}

async function executeAction(action) {
  if (currentAction !== null) return;
  const api = window.electronAPI;
  if (typeof api?.requestGiveawayStreamViewAction !== 'function') {
    showNotice('The StreamView action bridge is unavailable.', 'error', 0);
    return;
  }

  currentAction = action;
  updateActionButtons();
  if (action === 'roll') {
    pendingWinner = '';
    winnerElement.textContent = '';
    const participants = participantNames(latestSnapshot);
    if (slotPhase === 'reveal' || slotPhase === 'idle') {
      sendSlot('update-participants', { participants });
      sendSlot('start');
      setSlotPhase('spinning');
    }
    sendSlot('hold');
    setSlotPhase('holding');
    showNotice('Rolling winner… Waiting for the server to resolve the draw.', 'info', 0);
  } else {
    const pendingLabels = {
      start: 'Starting giveaway…',
      lock: 'Locking entries…',
      finish: 'Finishing giveaway…',
      reset: 'Resetting giveaway…',
      'pity-curve': 'Opening pity curve…',
    };
    showNotice(pendingLabels[action] || 'Sending action…', 'info', 0);
  }

  try {
    const result = await api.requestGiveawayStreamViewAction(action);
    if (!result || result.ok !== true) {
      if (action === 'roll') {
        pendingWinner = '';
        sendSlot('resume');
        setSlotPhase('spinning');
      }
      showNotice(result?.error || 'The Giveaway action failed.', 'error', 0);
      return;
    }

    if (action === 'roll') {
      if (result.winnerName) {
        pendingWinner = result.winnerName;
        sendSlot('reveal', { winner: result.winnerName });
        setSlotPhase('decelerating');
        showNotice('Revealing winner…', 'info', 0);
      } else {
        pendingWinner = '';
        showNotice(
          'Could not match the selected entry to a username. Check the Giveaway window.',
          'warning',
          0
        );
      }
    } else {
      showNotice(result.message || 'Giveaway action completed.', 'success');
    }
  } catch (error) {
    if (action === 'roll') {
      pendingWinner = '';
      sendSlot('resume');
      setSlotPhase('spinning');
    }
    showNotice(error instanceof Error ? error.message : String(error), 'error', 0);
  } finally {
    currentAction = null;
    updateActionButtons();
  }
}

for (const button of actionButtons) {
  button.addEventListener('click', () => {
    const action = button.dataset.action;
    if (action === 'reset' || (action === 'roll' && Number(latestSnapshot?.winnersCount) > 0)) {
      openConfirmation(action);
      return;
    }
    executeAction(action);
  });
}

pityWeightingToggle?.addEventListener('change', () => {
  updatePityWeightingNote();
  savePityWeighting(pityWeightingToggle.checked);
});

streamViewToggle.addEventListener('click', () => {
  setExpandedView(!document.body.classList.contains('stream-view-expanded'));
});

confirmationCancel.addEventListener('click', closeConfirmation);
confirmationConfirm.addEventListener('click', () => {
  const action = confirmedAction;
  closeConfirmation();
  if (action) executeAction(action);
});
confirmationModal.addEventListener('click', (event) => {
  if (event.target === confirmationModal) closeConfirmation();
});
window.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (!confirmationModal.classList.contains('hidden')) {
    closeConfirmation();
  } else if (document.body.classList.contains('stream-view-expanded')) {
    setExpandedView(false);
  }
});

window.addEventListener('message', (event) => {
  if (event.source !== slotFrame?.contentWindow || event.data?.channel !== 'giveaway-slot') return;

  if (event.data.type === 'ready') {
    slotReady = true;
    const pendingMessages = queuedSlotMessages;
    queuedSlotMessages = [];
    for (const message of pendingMessages) {
      slotFrame.contentWindow.postMessage(message, '*');
    }
  } else if (event.data.type === 'stopped') {
    const finishedRoll = slotPhase === 'decelerating';
    setSlotPhase('reveal');
    if (finishedRoll) {
      if (pendingWinner) {
        winnerElement.textContent = pendingWinner;
        const reward = latestSnapshot?.prize;
        if (typeof reward === 'string' && reward.trim()) {
          if (typeof window.electronAPI?.sendOverlaySignal === 'function') {
            try {
              window.electronAPI.sendOverlaySignal({
                event: 'winner',
                data: { name: pendingWinner, reward: reward.trim() },
                timestamp: Date.now() / 1000,
              });
            } catch (error) {
              console.error('[Giveaway StreamView] Could not send winner overlay signal:', error);
            }
          } else {
            console.error('[Giveaway StreamView] Winner overlay relay bridge is unavailable.');
          }
        } else {
          console.warn('[Giveaway StreamView] Winner overlay signal skipped: giveaway prize is unavailable.');
        }
      }
      pendingWinner = '';
      window.clearTimeout(toastTimer);
      toastElement.classList.add('hidden');
    }
  }
});

// ---------- Slot skin picker ----------
const skinSelect = document.getElementById('skin-select');
let activeSkin = '';

function loadSkin(skin) {
  activeSkin = skin;
  slotReady = false;
  queuedSlotMessages = [];
  slotFrame.src = './roll/index.html?obs=1' + (skin ? `&skin=${encodeURIComponent(skin)}` : '');
  setSlotPhase('idle');
  // Queues the names (and winner, if any) until the new skin says it is ready.
  if (latestSnapshot) syncSlot(latestSnapshot, null);
}

skinSelect.addEventListener('change', () => {
  if (currentAction !== null || slotPhase === 'holding' || slotPhase === 'decelerating') {
    skinSelect.value = activeSkin;
    showNotice('Wait for the draw to finish before changing skins.', 'info');
    return;
  }
  try { localStorage.setItem('slotSkin', skinSelect.value); } catch (error) { /* not saved */ }
  loadSkin(skinSelect.value);
});

try {
  skinSelect.value = localStorage.getItem('slotSkin') || '';
} catch (error) { /* use config.js */ }
if (skinSelect.selectedIndex < 0) skinSelect.value = '';
if (skinSelect.value) loadSkin(skinSelect.value);

if (typeof window.electronAPI?.onGiveawayStreamViewState === 'function') {
  window.electronAPI.onGiveawayStreamViewState(receiveSnapshot);
} else {
  stateElement.textContent = 'StreamView bridge unavailable';
  showNotice('The StreamView state bridge is unavailable.', 'error', 0);
}

if (typeof window.electronAPI?.requestGiveawayStreamViewAction !== 'function') {
  showNotice('The StreamView action bridge is unavailable.', 'error', 0);
} else {
  updateActionButtons();
}
