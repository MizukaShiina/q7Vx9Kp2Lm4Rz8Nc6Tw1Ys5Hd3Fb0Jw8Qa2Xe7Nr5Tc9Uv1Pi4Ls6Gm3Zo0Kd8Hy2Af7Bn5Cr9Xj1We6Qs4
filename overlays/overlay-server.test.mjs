import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createRequire } from 'node:module';
import net from 'node:net';
import WebSocket from 'ws';

const require = createRequire(import.meta.url);
const overlayServer = require('../../overlayServer.js');

async function findAvailablePort() {
  const probe = net.createServer();
  await new Promise((resolve, reject) => {
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', resolve);
  });
  const { port } = probe.address();
  await new Promise((resolve, reject) => {
    probe.close((error) => (error ? reject(error) : resolve()));
  });
  return port;
}

test('scheduler overlay receives the latest scheduler state on connect', async () => {
  const port = await findAvailablePort();
  let client;

  try {
    await overlayServer.start({ port });
    const snapshot = {
      event: 'scheduler_state',
      timestamp: 123,
      data: { enabled: true, schedulerState: 'RUNNING' },
    };
    overlayServer.broadcast(snapshot);

    client = new WebSocket(
      `ws://127.0.0.1:${port}/?source=%2Fscheduler.html`
    );
    const message = once(client, 'message');
    await once(client, 'open');

    const [raw] = await message;
    assert.deepEqual(JSON.parse(raw.toString()), snapshot);
  } finally {
    if (client && client.readyState !== WebSocket.CLOSED) {
      client.close();
      await once(client, 'close');
    }
    await overlayServer.stop();
  }
});
