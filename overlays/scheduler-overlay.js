(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.SchedulerOverlay = api;
})(globalThis, function () {
  'use strict';

  const CHAT_COUNTDOWN_SECONDS = 4;

  function willRollWinner(data) {
    if (data.autoRoll !== true) return false;

    const winnersPerLoop = Number(data.winnersPerLoop);
    const existingWinners = Number(data.existingWinners);
    return (
      !Number.isFinite(winnersPerLoop) ||
      !Number.isFinite(existingWinners) ||
      existingWinners < winnersPerLoop
    );
  }

  function estimateSeconds(data, now) {
    if (
      !data ||
      data.runtimeSeconds == null ||
      data.runtimeStartedAt == null ||
      data.connected === false ||
      data.enabled !== true ||
      data.schedulerState !== 'RUNNING' ||
      data.giveawayState !== 'RUNNING'
    ) {
      return null;
    }

    const runtimeSeconds = Number(data.runtimeSeconds);
    const runtimeStartedAt = Number(data.runtimeStartedAt);
    const minEntries = Number(data.minEntries);
    const entryCount = Number(data.entryCount);
    const extensionSeconds = Number(data.extensionSeconds);
    const lockAfterSeconds = Number(data.lockAfterSeconds);

    if (
      !Number.isFinite(runtimeSeconds) ||
      !Number.isFinite(runtimeStartedAt) ||
      !Number.isFinite(now)
    ) {
      return null;
    }

    let remaining = runtimeSeconds - (now - runtimeStartedAt);
    const belowMinimum =
      Number.isFinite(minEntries) &&
      Number.isFinite(entryCount) &&
      entryCount < minEntries;

    if (data.borrowedTime === true) {
      if (
        !belowMinimum &&
        Number.isFinite(lockAfterSeconds) &&
        lockAfterSeconds > 0
      ) {
        remaining = Math.min(remaining, lockAfterSeconds);
      }
    } else if (
      remaining <= 0 &&
      belowMinimum &&
      Number.isFinite(extensionSeconds) &&
      extensionSeconds > 0
    ) {
      remaining += extensionSeconds;
    }

    if (data.autoRoll === true && !willRollWinner(data)) {
      return null;
    }

    if (willRollWinner(data)) {
      remaining += CHAT_COUNTDOWN_SECONDS;
    }

    return Math.max(0, Math.ceil(remaining));
  }

  return { estimateSeconds, willRollWinner };
});
