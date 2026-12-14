import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { AddressInfo } from 'node:net';
import { createApp } from '../app.js';

describe('GET /api/health', () => {
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  let baseUrl: string;

  before(async () => {
    server = createApp().listen(0);
    await new Promise<void>(resolve => server.once('listening', resolve));
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  });

  it('returns the backend health status', async () => {
    const response = await fetch(`${baseUrl}/api/health`);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      status: 'ok',
      service: 'thrive-backend',
    });
  });

  it('returns JSON for unknown routes', async () => {
    const response = await fetch(`${baseUrl}/api/not-found`);
    const body = await response.json() as { error: { message: string } };

    assert.equal(response.status, 404);
    assert.match(body.error.message, /Route not found/);
  });

  it('returns v1 health with in-memory repository status', async () => {
    const response = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(response.status, 200);
    const body = await response.json() as { repository:string; cosmosEnabled:boolean };
    assert.equal(body.repository, 'in-memory');
    assert.equal(body.cosmosEnabled, false);
  });
});
