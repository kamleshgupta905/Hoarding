// Explicit, fail-closed Apps Script deployment. Never runs on ordinary GitHub pushes.
import fs from 'node:fs';
import { getValidAccessToken } from './google-client.js';

const scriptId = process.env.APPS_SCRIPT_ID || process.argv[2];
const deploymentId = process.env.APPS_SCRIPT_DEPLOYMENT_ID;
const deploy = process.argv.includes('--deploy');
if (!scriptId) throw new Error('APPS_SCRIPT_ID is required');
if (deploy && !deploymentId) throw new Error('APPS_SCRIPT_DEPLOYMENT_ID is required for --deploy');

const token = await getValidAccessToken();
async function api(path, method='GET', body) {
  const res = await fetch('https://script.googleapis.com/v1/projects/' + scriptId + path, {
    method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(method + ' ' + path + ': ' + (data.error?.message || res.status));
  return data;
}
const dir = 'google_apps_script';
const names = fs.readdirSync(dir).filter(n => /\.(gs|html|json)$/.test(n));
const files = names.map(filename => {
  const ext = filename.split('.').pop();
  return { name: filename.slice(0, -(ext.length + 1)),
    type: ext === 'json' ? 'JSON' : ext === 'html' ? 'HTML' : 'SERVER_JS',
    source: fs.readFileSync(dir + '/' + filename, 'utf8') };
});
if (!files.some(f => f.name === 'appsscript' && f.type === 'JSON')) throw new Error('Manifest missing');
if (!files.some(f => f.type === 'SERVER_JS')) throw new Error('No server code found');
JSON.parse(files.find(f => f.name === 'appsscript').source);

// PUT replaces the entire remote project: refuse to delete files not present locally.
const remote = await api('/content');
const localKeys = new Set(files.map(f => f.name + ':' + f.type));
const missing = (remote.files || []).filter(f => !localKeys.has(f.name + ':' + f.type));
if (missing.length) throw new Error('Refusing destructive push; remote-only files: ' + missing.map(f => f.name).join(', '));
console.log('Validated', files.length, 'files. Updating Apps Script source.');
await api('/content', 'PUT', { files });
console.log('Source push succeeded.');
if (!deploy) {
  console.log('Development mode: existing live deployment unchanged.');
} else {
  // Only update the explicitly selected deployment, never all deployments.
  const existing = await api('/deployments/' + deploymentId);
  if (!(existing.entryPoints || []).some(e => e.entryPointType === 'WEB_APP'))
    throw new Error('Target is not a web-app deployment');
  const version = await api('/versions', 'POST', { description: 'Approved deployment ' + new Date().toISOString() });
  if (!version.versionNumber) throw new Error('Version creation returned no version number');
  await api('/deployments/' + deploymentId, 'PUT', {
    deploymentConfig: { scriptId, versionNumber: version.versionNumber,
      manifestFileName: 'appsscript', description: 'Approved v' + version.versionNumber }
  });
  console.log('Live deployment updated to version', version.versionNumber);
}
