'use strict';

// Registers this game with the Usion service registry. Nothing is added to the
// usionthemobile repo: the platform picks the game up from its registry entry.
//
//   USION_SERVICE_ID   the service id created in the Usion creator flow
//   USION_SERVICE_URL  https origin the game is deployed on
//   USION_SERVICE_IMAGE  optional public PNG used as the service image
//   USION_API_TOKEN    scoped creator token (usion_sk_…), never committed

const API_ORIGIN = 'https://mobile.mongolai.mn';

const SERVICE = Object.freeze({
  name: 'Bloxorz',
  description: 'The original 33 Bloxorz stages. Roll the block and drop it into the hole.',
  leaderboard: Object.freeze({ enabled: true, order: 'desc', metric: 'level' }),
});

function readSettings(env = process.env, { requireToken = true } = {}) {
  const id = String(env.USION_SERVICE_ID || '').trim();
  const url = String(env.USION_SERVICE_URL || '').trim().replace(/\/+$/, '');
  const image = String(env.USION_SERVICE_IMAGE || '').trim();
  const token = String(env.USION_API_TOKEN || '').trim();

  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{2,}$/.test(id)) {
    throw new Error('Set USION_SERVICE_ID to the service id from the Usion creator flow.');
  }
  if (!/^https:\/\/[^\s/]+$/.test(url)) {
    throw new Error('Set USION_SERVICE_URL to the https origin the game is deployed on.');
  }
  if (image && !/^https:\/\/\S+\.png$/i.test(image)) {
    throw new Error('USION_SERVICE_IMAGE must be a public https PNG url.');
  }
  if (requireToken && !/^usion_sk_[A-Za-z0-9_-]{20,}$/.test(token)) {
    throw new Error('Set a valid USION_API_TOKEN environment variable before publishing.');
  }
  return { id, url, image, token };
}

function servicePayload(settings) {
  const payload = {
    name: SERVICE.name,
    description: SERVICE.description,
    iframe_url: `${settings.url}/`,
    leaderboard: { ...SERVICE.leaderboard },
  };
  if (settings.image) payload.image = settings.image;
  return payload;
}

async function expectJson(response, action) {
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    throw new Error(`${action} failed (${response.status}): ${detail || response.statusText}`);
  }
  return response.json();
}

async function publishService({ env = process.env, fetchImpl = fetch, argv = process.argv } = {}) {
  const dryRun = argv.includes('--dry-run');
  const settings = readSettings(env, { requireToken: !dryRun });
  const payload = servicePayload(settings);
  if (dryRun) return { ...payload, id: settings.id, dryRun: true };

  const response = await fetchImpl(`${API_ORIGIN}/registry/services/my/${settings.id}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${settings.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });
  await expectJson(response, `Updating ${SERVICE.name}`);

  const services = await expectJson(
    await fetchImpl(`${API_ORIGIN}/registry/services`, { signal: AbortSignal.timeout(20000) }),
    'Public registry verification',
  );
  const published = services.find((item) => item.id === settings.id);
  if (
    !published
    || published.iframe_url !== payload.iframe_url
    || published.leaderboard?.enabled !== true
    || published.leaderboard?.metric !== 'level'
  ) {
    throw new Error('The public registry has not returned the new Bloxorz entry yet.');
  }
  return published;
}

if (require.main === module) {
  publishService()
    .then((service) => console.log(`${service.dryRun ? 'Ready' : 'Published'} ${SERVICE.name}: ${service.iframe_url}`))
    .catch((error) => { console.error(error.message); process.exitCode = 1; });
}

module.exports = { API_ORIGIN, SERVICE, publishService, readSettings, servicePayload };
