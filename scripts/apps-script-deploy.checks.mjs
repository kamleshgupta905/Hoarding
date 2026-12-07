import {test} from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {authUrl, receiveCode, SCOPES} from './apps-script-setup.mjs';
import {confirmDeployment, deploy, encryptBackup, fingerprint, googleApi, healthCheck, mergeFiles, refreshAccess} from './apps-script-deploy.mjs';

const config = {scriptId: 'project', deploymentId: 'existing'};
const code = source => ({name: 'Code', type: 'SERVER_JS', source});
const manifest = {name: 'appsscript', type: 'JSON', source: '{"timeZone":"Asia/Kolkata"}'};
const helper = {name: 'RemoteHelper', type: 'SERVER_JS', source: 'function helper() {}'};
const url = 'https://script.google.com/macros/s/existing/exec';

function fixture({fail, editorChanged, liveChanged, healthFails} = {}) {
  let files = [manifest, code('old'), helper];
  let deploymentConfig = {scriptId: 'project', versionNumber: 153, manifestFileName: 'appsscript', description: 'previous'};
  const versions = new Map([[153, structuredClone(files)]]);
  const writes = [];
  let reads = 0;
  let backup;
  let failed = false;
  const api = async (suffix, method = 'GET', body) => {
    if (method !== 'GET') writes.push({suffix, method, body: structuredClone(body)});
    if (suffix === '/content' && method === 'GET') {
      reads++;
      if (editorChanged && reads === 2) files[1] = code('external edit');
      return {files: structuredClone(files)};
    }
    if (suffix.startsWith('/content?versionNumber=')) return {files: structuredClone(versions.get(Number(suffix.split('=').pop())))};
    if (suffix === '/content' && method === 'PUT') {files = structuredClone(body.files); return {};}
    if (suffix === '/versions') {
      if (fail === 'version') throw new Error('Version creation failed');
      versions.set(154, structuredClone(files));
      return {versionNumber: 154};
    }
    if (suffix === '/deployments/existing') {
      if (method === 'PUT') {
        deploymentConfig = structuredClone(body.deploymentConfig);
        if (fail === 'deployment-timeout' && !failed) {failed = true; throw new Error('Response timed out');}
      }
      return {deploymentId: 'existing', deploymentConfig: structuredClone(deploymentConfig), entryPoints: [{entryPointType: 'WEB_APP', webApp: {url}}]};
    }
    throw new Error('Unexpected request ' + suffix);
  };
  if (liveChanged) versions.set(153, [manifest, code('older live code'), helper]);
  return {api, writes, versions, get files() {return files;}, get version() {return deploymentConfig.versionNumber;},
    get backup() {return backup;},
    run: (options = {}) => deploy({config, managed: [code('new')], api, apply: true,
      backup: async data => {backup = data;}, health: async () => {if (healthFails) throw new Error('Health failed');}, ...options})};
}

test('publishes one version to the same deployment, preserving unmanaged files and configuration', async () => {
  const f = fixture();
  const result = await f.run();
  assert.equal(result.version, 154);
  assert.equal(result.url, url);
  assert.deepEqual(f.files, [manifest, code('new'), helper]);
  assert.equal(f.backup.deployment.deploymentConfig.versionNumber, 153);
  assert.deepEqual(f.backup.files, [manifest, code('old'), helper]);
  const update = f.writes.find(w => w.suffix.startsWith('/deployments/'));
  assert.equal(update.body.deploymentConfig.manifestFileName, 'appsscript');
  assert.equal(f.writes.filter(w => w.suffix === '/versions').length, 1);
});

test('default validation makes no writes and needs no backup', async () => {
  const f = fixture();
  assert.equal((await f.run({apply: false})).status, 'validated');
  assert.equal(f.writes.length, 0);
  assert.equal(f.backup, undefined);
});

test('identical editor and live code do not consume a new version', async () => {
  const f = fixture();
  assert.equal((await f.run({managed: [code('old')]})).status, 'unchanged');
  assert.equal(f.writes.length, 0);
});

test('unchanged deployment still requires a healthy live endpoint', async () => {
  const f = fixture({healthFails: true});
  await assert.rejects(f.run({managed: [code('old')]}), /Health failed/);
  assert.equal(f.writes.length, 0);
});

test('matching editor code still deploys when live code is older', async () => {
  const f = fixture({liveChanged: true});
  assert.equal((await f.run({managed: [code('old')]})).status, 'deployed');
});

test('backup failure stops before any writes', async () => {
  const f = fixture();
  await assert.rejects(f.run({backup: async () => {throw new Error('Backup failed');}}), /Backup failed/);
  assert.equal(f.writes.length, 0);
});

test('concurrent editor changes stop the deploy without overwriting the edit', async () => {
  const f = fixture({editorChanged: true});
  await assert.rejects(f.run(), /Remote changed/);
  assert.equal(f.writes.length, 0);
  assert.equal(f.files[1].source, 'external edit');
});

test('unmanaged pending changes are not silently published', async () => {
  const f = fixture();
  f.versions.get(153)[2].source = 'old live helper';
  await assert.rejects(f.run(), /Unmanaged editor files/);
  assert.equal(f.writes.length, 0);
});

for (const scenario of [{fail: 'version'}, {fail: 'deployment-timeout'}, {healthFails: true}]) {
  test('restores editor and live version after ' + JSON.stringify(scenario), async () => {
    const f = fixture(scenario);
    await assert.rejects(f.run(), /retained\/restored/);
    assert.equal(f.version, 153);
    assert.deepEqual(f.files, [manifest, code('old'), helper]);
  });
}

test('does not replace an external edit during failed deployment recovery', async () => {
  const f = fixture();
  await assert.rejects(f.run({health: async () => {f.files[1].source = 'external edit'; throw new Error('Failed');}}), /Manual recovery needed for: editor source/);
  assert.equal(f.version, 153);
  assert.equal(f.files[1].source, 'external edit');
});

test('wrong deployment is rejected before writes', async () => {
  const f = fixture();
  await assert.rejects(f.run({config: {...config, scriptId: 'wrong'}}), /configured versioned deployment/);
  assert.equal(f.writes.length, 0);
});

test('backup encrypts and authenticates full remote source', () => {
  const key = crypto.randomBytes(32);
  const data = {files: [code('private source')], version: 153};
  const result = encryptBackup(data, key.toString('base64'));
  assert.ok(!JSON.stringify(result).includes('private source'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(result.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(result.tag, 'base64'));
  assert.deepEqual(JSON.parse(Buffer.concat([decipher.update(Buffer.from(result.ciphertext, 'base64')), decipher.final()]).toString()), data);
  assert.throws(() => encryptBackup(data, 'bad-key'));
});

test('manifest is required and file order does not affect fingerprint', () => {
  assert.throws(() => mergeFiles([code('old')], [code('new')]), /manifest/);
  assert.equal(fingerprint([manifest, helper]), fingerprint([helper, manifest]));
});

test('health check retries propagation failures and rejects non-service pages', async () => {
  let calls = 0;
  await healthCheck(url, async () => {calls++; return {ok: true, json: async () => calls < 2 ? {} : {success: true, service: 'AdHoardings Sync API'}};}, async () => {});
  assert.equal(calls, 2);
  await assert.rejects(healthCheck(url, async () => ({ok: true, json: async () => ({success: false})}), async () => {}), /health check failed/);
});

test('OAuth requests only Apps Script scopes with state and PKCE', () => {
  const url = new URL(authUrl({client_id: 'client'}, 'http://127.0.0.1:1234/', 'state', 'verifier'));
  assert.deepEqual(url.searchParams.get('scope').split(' '), SCOPES);
  assert.equal(url.searchParams.get('state'), 'state');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
});

test('OAuth callback rejects invalid state before accepting the code', async () => {
  const receiver = await receiveCode('expected', 5000);
  try {
    assert.equal((await fetch(receiver.redirectUri + '?state=wrong&code=bad')).status, 400);
    assert.equal((await fetch(receiver.redirectUri + '?state=expected&code=good')).status, 200);
    assert.equal(await receiver.code, 'good');
  } finally {receiver.close();}
});

test('refresh failures do not expose credentials or raw Google responses', async () => {
  await assert.rejects(refreshAccess({client_id: 'private', client_secret: 'private', refresh_token: 'private'}, async () => ({ok: false, status: 400, json: async () => ({error: 'invalid_grant', error_description: 'private'})})), error => error.message.includes('invalid_grant') && !error.message.includes('private'));
});

test('deployment verification waits for stale Google metadata to converge', async () => {
  let reads = 0;
  const actual = await confirmDeployment(async () => ({deploymentConfig: {versionNumber: ++reads < 3 ? 153 : 160}}), config, 160, async () => {});
  assert.equal(reads, 3);
  assert.equal(actual.deploymentConfig.versionNumber, 160);
});

test('deployment verification fails with expected and actual versions after bounded retries', async () => {
  let reads = 0;
  await assert.rejects(confirmDeployment(async () => {reads++; return {deploymentConfig: {versionNumber: 153}};}, config, 160, async () => {}), /expected 160, received 153/);
  assert.equal(reads, 8);
});

test('Google metadata requests explicitly bypass HTTP caches', async () => {
  const api = googleApi('project', 'secret', async (_url, options) => {
    assert.equal(options.cache, 'no-store');
    assert.equal(options.headers['Cache-Control'], 'no-cache, no-store');
    assert.equal(options.headers.Pragma, 'no-cache');
    return {ok: true, json: async () => ({deploymentConfig: {versionNumber: 161}})};
  });
  assert.equal((await api('/deployments/existing')).deploymentConfig.versionNumber, 161);
});
