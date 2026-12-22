// Coordinates the slot reel and presentation effects.
(() => {
  const config = window.GS_CONFIG;
  const effects = window.GSEffects;
  const byId = (id) => document.getElementById(id);

  const machine = byId('machine');
  const stage = byId('stage');
  const devPanel = byId('dev');
  const query = new URLSearchParams(window.location.search);

  if (!machine || !stage || !config || !effects || !window.GSReel) {
    console.error('[GiveawaySlot] The page is missing a required element or script.');
    return;
  }

  const settings = {
    celebrateMs: Math.max(0, Number(config.celebrateMs) || 0),
    autoReturnMs: Math.max(0, Number(config.autoReturnMs) || 0),
    spinUpBeforeStopMs: Math.max(0, Number(config.reel?.spinUpBeforeStopMs) || 0)
  };

  let state = 'idle';
  let pendingTimers = new Set();
  let holdTimer = 0;
  let spinStartedAt = 0;

  if (query.has('winner')) {
    const queryWinner = query.get('winner')?.trim();
    if (queryWinner) config.winner = queryWinner;
  }

  if (config.accent) {
    document.documentElement.style.setProperty('--accent', config.accent);
  }

  function schedule(callback, delay) {
    const timer = window.setTimeout(() => {
      pendingTimers.delete(timer);
      callback();
    }, delay);
    pendingTimers.add(timer);
    return timer;
  }

  function clearScheduled() {
    pendingTimers.forEach(window.clearTimeout);
    pendingTimers.clear();
    holdTimer = 0;
  }

  function clearHoldTimer() {
    if (!holdTimer) return;
    window.clearTimeout(holdTimer);
    pendingTimers.delete(holdTimer);
    holdTimer = 0;
  }

  function spinUpRemainingMs() {
    return Math.max(
      0,
      settings.spinUpBeforeStopMs - (performance.now() - spinStartedAt)
    );
  }

  function afterSpinUp(callback) {
    const remaining = spinUpRemainingMs();
    if (remaining === 0) callback();
    else schedule(callback, remaining);
  }

  function setState(nextState) {
    state = nextState;
    machine.dataset.state = nextState;

    const stateLabel = byId('devState');
    if (stateLabel) stateLabel.textContent = nextState;
  }

  function getParticipants(winner = config.winner) {
    const source = Array.isArray(config.participants) ? config.participants : [];
    const list = source
      .filter((name) => typeof name === 'string')
      .map((name) => name.trim())
      .filter(Boolean);

    if (winner && !list.includes(winner)) list.push(winner);
    return list.length ? list : ['...'];
  }

  function fitStage() {
    const scale = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    stage.style.transform = `scale(${scale})`;
  }

  effects.init(byId('fx'));

  const reel = new window.GSReel(byId('reel'), {
    onTick: (speed) => {
      if (speed < 14) effects.tick(speed);
    },
    onFrame: (delta, speed, reelState) => {
      effects.update(delta, speed, reelState);
    },
    onStop: () => {
      effects.loopStop();
      setState('reveal');
      effects.celebrate(settings.celebrateMs);
      window.parent.postMessage(
        { channel: 'giveaway-slot', type: 'stopped', winner: config.winner },
        '*'
      );

      if (settings.autoReturnMs > 0) {
        schedule(api.returnToIdle, settings.autoReturnMs);
      }
    }
  });

  reel.setNames(getParticipants());

  const api = {
    start() {
      if (state === 'spinning' || state === 'holding' || state === 'decelerating') return false;

      clearScheduled();
      effects.reset();
      effects.unlock();
      reel.setNames(getParticipants());

      if (!reel.startSpin()) return false;
      spinStartedAt = performance.now();
      effects.loopStart();
      setState('spinning');
      return true;
    },

    easeToHold() {
      if (state !== 'spinning') return false;
      if (holdTimer) return true;

      const beginHold = () => {
        holdTimer = 0;
        if (state !== 'spinning' || !reel.beginHold()) return false;
        setState('holding');
        return true;
      };
      const remaining = spinUpRemainingMs();

      if (remaining > 0) holdTimer = schedule(beginHold, remaining);
      else return beginHold();
      return true;
    },

    resumeSpin() {
      if (state === 'spinning' && holdTimer) {
        clearHoldTimer();
        return true;
      }
      if (state !== 'holding' || !reel.resumeSpin()) return false;
      setState('spinning');
      return true;
    },

    reveal(winner = config.winner) {
      const selectedWinner = typeof winner === 'string' ? winner.trim() : '';
      if (!selectedWinner || state === 'decelerating' || state === 'reveal') return false;

      config.winner = selectedWinner;
      reel.setNames(getParticipants(selectedWinner));

      const stopReel = () => {
        if (state !== 'spinning' && state !== 'holding') return;
        clearHoldTimer();
        if (reel.decelerate(selectedWinner)) setState('decelerating');
      };

      if (state === 'idle') {
        if (!api.start()) return false;
      }

      afterSpinUp(stopReel);
      return true;
    },

    showWinner(winner, participants) {
      const selectedWinner = typeof winner === 'string' ? winner.trim() : '';
      if (!selectedWinner) return false;

      clearScheduled();
      spinStartedAt = 0;
      effects.reset();
      if (Array.isArray(participants)) config.participants = participants;
      config.winner = selectedWinner;
      reel.setNames(getParticipants(selectedWinner));
      reel.showWinner(selectedWinner);
      setState('reveal');
      return true;
    },

    returnToIdle() {
      if (state !== 'reveal') return false;

      clearScheduled();
      spinStartedAt = 0;
      effects.reset();
      reel.release();
      setState('idle');
      return true;
    },

    reset() {
      clearScheduled();
      spinStartedAt = 0;
      effects.reset();
      reel.reset();
      reel.setNames(getParticipants());
      setState('idle');
      return true;
    },

    setParticipants(participants, winner = '') {
      if (!Array.isArray(participants)) {
        throw new TypeError('participants must be an array of names');
      }

      config.participants = participants;
      config.winner = typeof winner === 'string' ? winner.trim() : '';
      return api.reset();
    },

    updateParticipants(participants) {
      if (!Array.isArray(participants)) {
        throw new TypeError('participants must be an array of names');
      }

      config.participants = participants;
      config.winner = '';
      reel.setNames(getParticipants(''));
      return true;
    },

    setWinner(winner) {
      if (typeof winner !== 'string' || !winner.trim()) return false;
      config.winner = winner.trim();
      reel.setNames(getParticipants());
      return true;
    },

    getState() {
      return state;
    }
  };

  window.GiveawaySlot = api;

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.data?.channel !== 'giveaway-slot') return;

    const { type, winner, participants } = event.data;
    try {
      switch (type) {
        case 'start':
          api.start();
          break;
        case 'hold':
          api.easeToHold();
          break;
        case 'resume':
          api.resumeSpin();
          break;
        case 'reveal':
          api.reveal(winner);
          break;
        case 'show-winner':
          api.showWinner(winner, participants);
          break;
        case 'reset':
          if (Array.isArray(participants)) api.setParticipants(participants);
          else api.reset();
          break;
        case 'update-participants':
          api.updateParticipants(participants);
          break;
        default:
          return;
      }
    } catch (error) {
      console.error('[GiveawaySlot] Could not process StreamView command:', error);
    }
  });

  window.parent.postMessage({ channel: 'giveaway-slot', type: 'ready' }, '*');

  function handleKeydown(event) {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target;
    if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;

    switch (event.key.toLowerCase()) {
      case 's': api.start(); break;
      case 'w': api.reveal(); break;
      case 'i': api.returnToIdle(); break;
      case 'r': api.reset(); break;
    }
  }

  if (!config.devControls || query.has('obs')) {
    devPanel?.remove();
  } else {
    byId('bStart')?.addEventListener('click', api.start);
    byId('bReveal')?.addEventListener('click', () => api.reveal());
    byId('bIdle')?.addEventListener('click', api.returnToIdle);
    byId('bReset')?.addEventListener('click', api.reset);
    window.addEventListener('keydown', handleKeydown);
  }

  window.addEventListener('resize', fitStage, { passive: true });
  fitStage();
  setState('idle');
})();
