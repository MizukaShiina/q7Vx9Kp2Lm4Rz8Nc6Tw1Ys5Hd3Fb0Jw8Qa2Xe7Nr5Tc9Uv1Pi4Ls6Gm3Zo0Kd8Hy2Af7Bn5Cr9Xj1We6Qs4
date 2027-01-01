import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { estimateSeconds } = require('./scheduler-overlay.js');

const baseState = {
  enabled: true,
  schedulerState: 'RUNNING',
  giveawayState: 'RUNNING',
  runtimeStartedAt: 100,
  runtimeSeconds: 3600,
  minEntries: 5,
  entryCount: 8,
  extensionSeconds: 120,
  lockAfterSeconds: 30,
  borrowedTime: false,
  autoRoll: true,
  winnersPerLoop: 1,
  existingWinners: 0,
};

test('estimates roll time from the running scheduler timer', () => {
  assert.equal(estimateSeconds(baseState, 3600), 104);
});

test('includes overtime when the runtime expires below minimum entries', () => {
  assert.equal(
    estimateSeconds({ ...baseState, entryCount: 4 }, 3800),
    24
  );
});

test('caps borrowed time after minimum entries are reached', () => {
  assert.equal(
    estimateSeconds(
      { ...baseState, borrowedTime: true },
      3400
    ),
    34
  );
});

test('hides estimates unless the scheduler and giveaway are running', () => {
  assert.equal(
    estimateSeconds({ ...baseState, enabled: false }, 3500),
    null
  );
  assert.equal(
    estimateSeconds({ ...baseState, schedulerState: 'IDLE' }, 3500),
    null
  );
  assert.equal(
    estimateSeconds({ ...baseState, giveawayState: 'ROLLING' }, 3500),
    null
  );
});

test('does not estimate a roll when the scheduled winner count is complete', () => {
  assert.equal(
    estimateSeconds(
      { ...baseState, existingWinners: 1 },
      3500
    ),
    null
  );
});

test('does not estimate from missing scheduler timestamps', () => {
  assert.equal(
    estimateSeconds({ ...baseState, runtimeStartedAt: null }, 3500),
    null
  );
});
