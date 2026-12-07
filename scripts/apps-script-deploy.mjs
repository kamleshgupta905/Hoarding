import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const fingerprint = files => crypto.createHash('sha256').update(JSON.stringify(files.map(({name, type, source}) => ({name, type, source})).sort((a,b) => (a.name + a.type).localeCompare(b.name + b.type)))).digest('hex');
export const cleanFiles = files => files.map(({name, type, source}) => ({name, type, source}));
export const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

export function loadFiles(config, root = ROOT) {
  if (!config.scriptId || !config.deploymentId || !config.files?.length) throw new Error('Script, deployment and managed files must be explicitly configured.');
  return config.files.map(filename => {
    if (!/^[\w-]+\.(gs|html|json)$/.test(filename)) throw new Error('Invalid managed file name.');
    const ext = path.extname(filename);
    const source = fs.readFileSync(path.join(root, 'google_apps_script', filename), 'utf8');
    const type = ext === '.gs' ? 'SERVER_JS' : ext === '.html' ? 'HTML' : 'JSON';
    if (!source.trim()) throw new Error('Refusing an empty managed file: ' + filename);
    if (type === 'SERVER_JS') new vm.Script(source, {filename});
    if (type === 'JSON') JSON.parse(source);
    return {name: path.basename(filename, ext), type, source};
  });
}

export function mergeFiles(remote, managed) {
  if (!remote.some(f => f.name === 'appsscript' && f.type === 'JSON')) throw new Error('Remote manifest missing.');
  const result = cleanFiles(remote);
  for (const file of managed) {
    const index = result.findIndex(f => f.name === file.name && f.type === file.type);
    if (index < 0) result.push(file); else result[index] = file;
  }
  return result;
}

export function encryptBackup(data, key) {
  const bytes = Buffer.from(key || '', 'base64');
  if (bytes.length !== 32) throw new Error('APPS_SCRIPT_BACKUP_KEY must be a base64 encoded 32-byte key.');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', bytes, iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  return {format: 'apps-script-backup-v1', iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), ciphertext: ciphertext.toString('base64')};
}

export async function refreshAccess(credentials, fetcher = fetch) {
  if (!credentials.client_id || !credentials.client_secret || !credentials.refresh_token) throw new Error('Google OAuth credentials are incomplete. Run script:setup.');
  const response = await fetcher('https://oauth2.googleapis.com/token', {
    method: 'POST', signal: AbortSignal.timeout(30000),
    body: new URLSearchParams({...credentials, grant_type: 'refresh_token'}),
  });
  const result = await response.json();
  if (!response.ok || !result.access_token) throw new Error('Google authorization failed (' + (result.error || response.status) + '). Reconnect with script:setup.');
  return result.access_token;
}

export function googleApi(scriptId, accessToken, fetcher = fetch) {
  return async (suffix, method = 'GET', body) => {
    const response = await fetcher('https://script.googleapis.com/v1/projects/' + encodeURIComponent(scriptId) + suffix, {
      method, signal: AbortSignal.timeout(60000), cache: 'no-store',
      headers: {Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json', 'Cache-Control': 'no-cache, no-store', Pragma: 'no-cache'},
      ...(body === undefined ? {} : {body: JSON.stringify(body)}),
    });
    const data = await response.json();
    if (!response.ok || data.error) throw new Error('Apps Script ' + method + ' ' + suffix + ' failed (' + (data.error?.status || response.status) + '). Check API enablement and Google access.');
    return data;
  };
}

export function webUrl(deployment, config) {
  if (deployment.deploymentId !== config.deploymentId || deployment.deploymentConfig?.scriptId !== config.scriptId || !Number.isInteger(deployment.deploymentConfig?.versionNumber)) throw new Error('Target is not the configured versioned deployment.');
  const entry = deployment.entryPoints?.find(e => e.entryPointType === 'WEB_APP');
  const url = new URL(entry?.webApp?.url || 'https://invalid.example');
  if (url.origin !== 'https://script.google.com' || url.pathname !== '/macros/s/' + config.deploymentId + '/exec') throw new Error('Target is not the configured web app.');
  return url.toString();
}

export async function healthCheck(url, fetcher = fetch, sleep = delay) {
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const response = await fetcher(url + '?deployCheck=' + Date.now(), {signal: AbortSignal.timeout(20000)});
      const data = await response.json();
      if (response.ok && data.success === true && data.service === 'AdHoardings Sync API') return;
    } catch { /* A new deployment can take several seconds to propagate. */ }
    if (attempt < 5) await sleep(5000);
  }
  throw new Error('Deployed web app health check failed.');
}

export async function confirmDeployment(api, config, expectedVersion, sleep = delay) {
  let actual;
  for (let attempt = 0; attempt < 8; attempt++) {
    actual = await api('/deployments/' + config.deploymentId);
    if (actual.deploymentConfig?.versionNumber === expectedVersion) return actual;
    if (attempt < 7) await sleep(2000);
  }
  throw new Error('Deployment version read-back failed: expected ' + expectedVersion + ', received ' + actual.deploymentConfig?.versionNumber + '.');
}

export async function deploy({config, managed, api, backup, health, revision = 'manual', apply = false}) {
  const original = await api('/content');
  const previous = await api('/deployments/' + config.deploymentId);
  const url = webUrl(previous, config);
  const files = mergeFiles(original.files || [], managed);
  const before = fingerprint(original.files);
  const after = fingerprint(files);
  // A valid editor HEAD is not proof that the versioned /exec deployment is current.
  const live = await api('/content?versionNumber=' + previous.deploymentConfig.versionNumber);
  const managedKeys = new Set(managed.map(f => f.name + ':' + f.type));
  const unmanaged = list => list.filter(f => !managedKeys.has(f.name + ':' + f.type));
  if (fingerprint(unmanaged(original.files)) !== fingerprint(unmanaged(live.files))) throw new Error('Unmanaged editor files differ from the live version. Resolve those pending edits before deploying.');
  if (fingerprint(live.files) === after && before === after) {
    await health(url);
    return {status: 'unchanged', version: previous.deploymentConfig.versionNumber, url};
  }
  if (!apply) return {status: 'validated', previousVersion: previous.deploymentConfig.versionNumber, url};
  await backup({createdAt: new Date().toISOString(), revision, config, files: cleanFiles(original.files), deployment: previous});
  // Recheck immediately before mutation to avoid replacing edits made during validation.
  const fresh = await api('/content');
  const current = await api('/deployments/' + config.deploymentId);
  if (fingerprint(fresh.files) !== before || JSON.stringify(current.deploymentConfig) !== JSON.stringify(previous.deploymentConfig)) throw new Error('Remote changed during validation. No code was saved. Retry after checking the editor.');
  let sourceAttempted = false;
  let deploymentAttempted = false;
  let nextVersion;
  try {
    sourceAttempted = true;
    await api('/content', 'PUT', {files});
    if (fingerprint((await api('/content')).files) !== after) throw new Error('Saved source verification failed.');
    const version = await api('/versions', 'POST', {description: ('GitHub ' + revision).slice(0, 256)});
    nextVersion = version.versionNumber;
    if (!Number.isInteger(nextVersion) || nextVersion <= previous.deploymentConfig.versionNumber) throw new Error('Invalid new version.');
    // Another editor must not change HEAD while the immutable version is being created.
    if (fingerprint((await api('/content?versionNumber=' + nextVersion)).files) !== after) throw new Error('New version contains unexpected source.');
    const latest = await api('/deployments/' + config.deploymentId);
    if (JSON.stringify(latest.deploymentConfig) !== JSON.stringify(previous.deploymentConfig)) throw new Error('Deployment changed while version was being created.');
    deploymentAttempted = true;
    await api('/deployments/' + config.deploymentId, 'PUT', {deploymentConfig: {...previous.deploymentConfig, versionNumber: nextVersion, description: ('GitHub ' + revision).slice(0, 256)}});
    const confirmed = await confirmDeployment(api, config, nextVersion);
    if (webUrl(confirmed, config) !== url) throw new Error('Deployment URL changed unexpectedly.');
    await health(url);
    return {status: 'deployed', previousVersion: previous.deploymentConfig.versionNumber, version: nextVersion, url};
  } catch (error) {
    const failures = [];
    // A timed-out update may have succeeded. Read its state before restoring it.
    if (deploymentAttempted) {
      try {
        const actual = await api('/deployments/' + config.deploymentId);
        if (actual.deploymentConfig.versionNumber === nextVersion) {
          await api('/deployments/' + config.deploymentId, 'PUT', {deploymentConfig: previous.deploymentConfig});
          const restored = await confirmDeployment(api, config, previous.deploymentConfig.versionNumber);
          if (JSON.stringify(restored.deploymentConfig) !== JSON.stringify(previous.deploymentConfig)) throw new Error('Rollback verification failed');
        } else if (JSON.stringify(actual.deploymentConfig) !== JSON.stringify(previous.deploymentConfig)) throw new Error('Deployment was changed externally');
      } catch { failures.push('live deployment'); }
    }
    if (sourceAttempted) {
      try {
        const actual = await api('/content');
        const hash = fingerprint(actual.files);
        if (hash === after) {
          await api('/content', 'PUT', {files: cleanFiles(original.files)});
          if (fingerprint((await api('/content')).files) !== before) throw new Error('Source rollback verification failed');
        } else if (hash !== before) throw new Error('Source was changed externally');
      } catch { failures.push('editor source'); }
    }
    throw new Error(error.message + (failures.length ? ' Manual recovery needed for: ' + failures.join(', ') + '. Encrypted backup retained.' : ' Previous source and live version retained/restored.'));
  }
}

async function main() {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, '.github/apps-script.json'), 'utf8'));
  const managed = loadFiles(config);
  const credentials = JSON.parse(process.env.GOOGLE_APPS_SCRIPT_OAUTH || fs.readFileSync(path.join(ROOT, '.apps-script-sync/oauth.json'), 'utf8'));
  const access = await refreshAccess(credentials);
  const result = await deploy({config, managed, api: googleApi(config.scriptId, access),
    revision: process.env.GITHUB_SHA || 'local', apply: process.argv.includes('--deploy'), health: healthCheck,
    backup: async data => {
      const key = process.env.APPS_SCRIPT_BACKUP_KEY || fs.readFileSync(path.join(ROOT, '.apps-script-sync/backup.key'), 'utf8').trim();
      const output = path.join(ROOT, '.apps-script-sync/backups');
      fs.mkdirSync(output, {recursive: true});
      fs.writeFileSync(path.join(output, 'before-' + Date.now() + '.encrypted.json'), JSON.stringify(encryptBackup(data, key)), {mode: 0o600});
    },
  });
  console.log(JSON.stringify(result));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `Apps Script: **${result.status}**. Live version: **${result.version || result.previousVersion}**. Existing deployment URL preserved.\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error.message); process.exitCode = 1; });
