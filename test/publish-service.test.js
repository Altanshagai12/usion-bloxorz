'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { API_ORIGIN, publishService, readSettings, servicePayload } = require('../scripts/publish-service.js');

const env = {
  USION_SERVICE_ID: 'bloxorz-33',
  USION_SERVICE_URL: 'https://bloxorz.example.com/',
  USION_API_TOKEN: 'usion_sk_0123456789abcdefghijklmno',
};

test('settings are validated before anything is sent', () => {
  assert.throws(() => readSettings({ ...env, USION_SERVICE_ID: '' }), /USION_SERVICE_ID/);
  assert.throws(() => readSettings({ ...env, USION_SERVICE_URL: 'http://insecure.example' }), /USION_SERVICE_URL/);
  assert.throws(() => readSettings({ ...env, USION_SERVICE_IMAGE: 'https://x.example/icon.gif' }), /PNG/);
  assert.throws(() => readSettings({ ...env, USION_API_TOKEN: 'nope' }), /USION_API_TOKEN/);
  assert.equal(readSettings(env).url, 'https://bloxorz.example.com');
});

test('the payload registers a leaderboard game at the deployed origin', () => {
  const payload = servicePayload(readSettings(env));
  assert.equal(payload.iframe_url, 'https://bloxorz.example.com/');
  assert.deepEqual(payload.leaderboard, { enabled: true, order: 'desc', metric: 'level' });
  assert.equal(payload.image, undefined);
  assert.match(payload.description, /33/);

  const withImage = servicePayload(readSettings({ ...env, USION_SERVICE_IMAGE: 'https://x.example/icon.png' }));
  assert.equal(withImage.image, 'https://x.example/icon.png');
});

test('a dry run needs no token and sends nothing', async () => {
  const calls = [];
  const result = await publishService({
    env: { ...env, USION_API_TOKEN: '' },
    fetchImpl: (...args) => { calls.push(args); throw new Error('should not fetch'); },
    argv: ['node', 'publish-service.js', '--dry-run'],
  });
  assert.equal(calls.length, 0);
  assert.equal(result.dryRun, true);
  assert.equal(result.id, 'bloxorz-33');
});

test('publishing puts the entry and then verifies the public registry', async () => {
  const seen = [];
  const entry = {
    id: 'bloxorz-33',
    iframe_url: 'https://bloxorz.example.com/',
    leaderboard: { enabled: true, order: 'desc', metric: 'level' },
  };
  const service = await publishService({
    env,
    argv: ['node', 'publish-service.js'],
    fetchImpl: async (url, options = {}) => {
      seen.push([url, options.method || 'GET']);
      const body = options.method === 'PUT' ? entry : [entry];
      return { ok: true, json: async () => body };
    },
  });
  assert.deepEqual(seen, [
    [`${API_ORIGIN}/registry/services/my/bloxorz-33`, 'PUT'],
    [`${API_ORIGIN}/registry/services`, 'GET'],
  ]);
  assert.equal(service.id, 'bloxorz-33');
});

test('a registry that has not caught up is reported as a failure', async () => {
  await assert.rejects(
    publishService({
      env,
      argv: ['node', 'publish-service.js'],
      fetchImpl: async (url, options = {}) => ({
        ok: true,
        json: async () => (options.method === 'PUT' ? {} : []),
      }),
    }),
    /has not returned/,
  );
});
