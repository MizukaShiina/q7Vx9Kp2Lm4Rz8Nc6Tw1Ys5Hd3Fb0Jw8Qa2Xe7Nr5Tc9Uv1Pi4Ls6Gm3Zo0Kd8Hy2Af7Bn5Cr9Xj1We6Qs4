function displayText(value) {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : '';
}

function createStreamSnapshot(state) {
  const runtime = state?.runtime || {};
  const cache = state?.cache || {};
  const giveawayConfig = state?.giveaway?.config || {};
  const entries = Array.isArray(runtime.gw_entries_list)
    ? runtime.gw_entries_list
    : [];
  const winners = Array.isArray(cache.recent_winners)
    ? cache.recent_winners
    : [];

  return {
    title: displayText(runtime.gw_title) || 'Live giveaway',
    prize: displayText(runtime.gw_prize),
    giveawayState: displayText(runtime.gw_state) || 'IDLE',
    pityEnabled: giveawayConfig.pity_enabled !== false,
    winnersCount: Number(runtime.gw_winners_count) || 0,
    entries: entries.map((entry) => ({
      username: displayText(entry?.username || entry?.twitch_username),
      weight: displayText(entry?.weight),
      odds: displayText(entry?.odds),
    })),
    winner: displayText(winners[winners.length - 1]?.username),
  };
}

export function init({ state, button, onError = console.error, onAction }) {
  const api = window.electronAPI;
  if (!button || typeof api?.openGiveawayStreamView !== 'function') {
    button?.classList.add('hidden');
    return () => {};
  }

  button.classList.remove('hidden');

  const publish = () => {
    api.sendGiveawayStreamViewState(createStreamSnapshot(state));
  };
  const unsubscribe = state?.subscribe?.(publish) || (() => {});
  publish();

  const unsubscribeActions = typeof api.onGiveawayStreamViewActionRequest === 'function'
    ? api.onGiveawayStreamViewActionRequest(async (request) => {
      if (!request || typeof request.requestId !== 'string') return;
      api.acknowledgeGiveawayStreamViewAction?.(request.requestId);

      let result;
      try {
        result = await onAction?.(request.action, request.payload);
        if (!result || typeof result.ok !== 'boolean') {
          result = { ok: false, error: 'The Giveaway action did not return a result.' };
        }
      } catch (error) {
        console.error('[Giveaway] StreamView action failed:', error);
        result = {
          ok: false,
          error: error instanceof Error ? error.message : String(error),
        };
      }

      api.respondGiveawayStreamViewAction?.(request.requestId, result);
    })
    : () => {};

  const open = async () => {
    button.disabled = true;
    try {
      await api.openGiveawayStreamView();
      publish();
    } catch (error) {
      console.error('[Giveaway] Could not open StreamView:', error);
      onError(`Could not open StreamView: ${error.message || String(error)}`);
    } finally {
      button.disabled = false;
    }
  };

  button.addEventListener('click', open);
  return () => {
    unsubscribe();
    unsubscribeActions();
    button.removeEventListener('click', open);
  };
}
