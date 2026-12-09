import assert from 'node:assert/strict';
import test from 'node:test';
import { WebSocketBridge } from './websocketbridge.js';

class FakeWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static instances = [];

  constructor(url) {
    this.url = url;
    this.readyState = FakeWebSocket.CONNECTING;
    FakeWebSocket.instances.push(this);
  }

  open() {
    this.readyState = FakeWebSocket.OPEN;
    this.onopen?.();
  }

  close() {
    this.readyState = FakeWebSocket.CLOSED;
    this.onclose?.();
  }
}

test('connect is idempotent while its socket is opening or open', () => {
  const originalWebSocket = globalThis.WebSocket;
  FakeWebSocket.instances = [];
  globalThis.WebSocket = FakeWebSocket;

  try {
    const bridge = new WebSocketBridge('ws://localhost:61000');
    bridge.connect();
    bridge.connect();

    assert.equal(FakeWebSocket.instances.length, 1);
    bridge.disconnect();
  } finally {
    globalThis.WebSocket = originalWebSocket;
  }
});

test('a late close event from an old socket cannot clear the current connection', () => {
  const originalWebSocket = globalThis.WebSocket;
  FakeWebSocket.instances = [];
  globalThis.WebSocket = FakeWebSocket;

  try {
    const bridge = new WebSocketBridge('ws://localhost:61000');
    bridge.connect();
    const oldSocket = FakeWebSocket.instances[0];
    oldSocket.open();

    const currentSocket = new FakeWebSocket('ws://localhost:61000');
    bridge.socket = currentSocket;
    oldSocket.close();

    assert.equal(bridge.socket, currentSocket);
    assert.equal(bridge.connected, true);
    bridge.disconnect();
  } finally {
    globalThis.WebSocket = originalWebSocket;
  }
});

test('a failed authenticated health check closes the stale socket', async () => {
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  let healthCheck;
  globalThis.setTimeout = (callback) => {
    healthCheck = callback;
    return 1;
  };
  globalThis.clearTimeout = () => {};

  try {
    const bridge = new WebSocketBridge('ws://localhost:61000');
    const socket = new FakeWebSocket('ws://localhost:61000');
    bridge.socket = socket;
    bridge.connected = true;
    bridge.authenticated = true;
    bridge.sendWithResponse = async () => {
      throw new Error('Timeout');
    };

    bridge._scheduleConnectionHealthCheck();
    await healthCheck();

    assert.equal(socket.readyState, FakeWebSocket.CLOSED);
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
});

test('disconnect emits the disconnected state immediately', () => {
  const originalWebSocket = globalThis.WebSocket;
  FakeWebSocket.instances = [];
  globalThis.WebSocket = FakeWebSocket;

  try {
    const bridge = new WebSocketBridge('ws://localhost:61000');
    const states = [];
    bridge.onConnectionStateChange((state) => states.push(state));
    bridge.connect();
    FakeWebSocket.instances[0].open();
    bridge.disconnect();

    assert.equal(bridge.connected, false);
    assert.equal(states.at(-1).status, 'disconnected');
  } finally {
    globalThis.WebSocket = originalWebSocket;
  }
});

test('Spotify state pushes are cached and delivered to subscribers', () => {
  const bridge = new WebSocketBridge('ws://localhost:61000');
  const state = { is_playing: true, item: { name: 'Song' } };
  const received = [];
  const unsubscribe = bridge.onSpotifyStateUpdate((value) => received.push(value));

  bridge.handleMessage(JSON.stringify({
    type: 'spotify_state_update',
    state,
  }));
  bridge.onSpotifyStateUpdate((value) => received.push(value), true);

  assert.deepEqual(received, [state, state]);
  assert.deepEqual(bridge.getSpotifyState(), state);
  unsubscribe();
});

test('Spotify queue pushes are cached and delivered to subscribers', () => {
  const bridge = new WebSocketBridge('ws://localhost:61000');
  const queue = { current_playing: null, queue: [{ uri: 'spotify:track:track-1' }] };
  const received = [];
  const unsubscribe = bridge.onSpotifyQueueUpdate((value) => received.push(value));

  bridge.handleMessage(JSON.stringify({
    type: 'spotify_queue_update',
    device_id: 'device-1',
    queue,
  }));
  bridge.onSpotifyQueueUpdate((value) => received.push(value), true);

  assert.deepEqual(received, [queue, queue]);
  assert.deepEqual(bridge.getSpotifyQueue('device-1'), queue);
  assert.equal(bridge.getSpotifyQueue('device-2'), undefined);
  unsubscribe();
});

test('Spotify queue responses are cached for the selected device', () => {
  const bridge = new WebSocketBridge('ws://localhost:61000');
  const queue = { current_playing: null, queue: [] };

  bridge.handleMessage(JSON.stringify({
    type: 'response',
    request_id: 'select-request',
    command: 'spotify_select_device',
    ok: true,
    result: { device_id: 'device-1' },
  }));
  bridge.handleMessage(JSON.stringify({
    type: 'response',
    request_id: 'queue-request',
    command: 'spotify_get_queue',
    ok: true,
    result: queue,
  }));

  assert.deepEqual(bridge.getSpotifyQueue('device-1'), queue);
});
