import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import {spawn, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {ROOT, googleApi, refreshAccess, webUrl} from './apps-script-deploy.mjs';

export const SCOPES = ['https://www.googleapis.com/auth/script.projects', 'https://www.googleapis.com/auth/script.deployments'];
const REPO = 'kamleshgupta905/Hoarding';

export async function receiveCode(expectedState, timeoutMs = 600000) {
  let accept, reject, timer;
  const code = new Promise((resolve, fail) => { accept = resolve; reject = fail; });
  const server = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const url = new URL(req.url, 'http://127.0.0.1');
    if (req.method !== 'GET' || url.pathname !== '/') {res.writeHead(404); res.end('Not found.'); return;}
    const actual = Buffer.from(url.searchParams.get('state') || '');
    const expected = Buffer.from(expectedState);
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) {res.writeHead(400); res.end('Invalid login state.'); return;}
    if (url.searchParams.has('error')) {
      res.writeHead(400); res.end('Google authorization was not completed.');
      clearTimeout(timer); server.close(); reject(new Error('Google consent was declined.')); return;
    }
    const value = url.searchParams.get('code');
    if (!value) {res.writeHead(400); res.end('Missing authorization code.'); return;}
    res.end('Google authorization received. Return to Codex for verification. You may close this tab.');
    clearTimeout(timer); server.close(); accept(value);
  });
  await new Promise((resolve, fail) => {server.once('error', fail); server.listen(0, '127.0.0.1', resolve);});
  timer = setTimeout(() => {server.close(); reject(new Error('Google sign-in timed out. Run setup again.'));}, timeoutMs);
  return {code, redirectUri: 'http://127.0.0.1:' + server.address().port + '/', close() {clearTimeout(timer); server.close();}};
}

export function authUrl(client, redirectUri, state, verifier) {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({client_id: client.client_id, redirect_uri: redirectUri,
    response_type: 'code', scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent',
    state, code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256'}).toString();
  return url.toString();
}

function setSecret(name, value) {
  const result = spawnSync('gh', ['secret', 'set', name, '--repo', REPO], {input: value, encoding: 'utf8', windowsHide: true});
  if (result.status !== 0) throw new Error('Could not save GitHub secret ' + name + '. Check gh authentication.');
  console.log('Saved GitHub secret: ' + name);
}

async function main() {
  const args = process.argv.slice(2);
  const dir = path.join(ROOT, '.apps-script-sync');
  fs.mkdirSync(dir, {recursive: true});
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, '.github/apps-script.json'), 'utf8'));
  const tokenFile = path.join(dir, 'oauth.json');
  let credentials;
  if (args.includes('--reuse')) {
    credentials = JSON.parse(fs.readFileSync(tokenFile, 'utf8'));
  } else {
    const filename = args.find(a => !a.startsWith('--'));
    if (!filename) throw new Error('Pass the downloaded Google Desktop OAuth client JSON path.');
    const client = JSON.parse(fs.readFileSync(filename, 'utf8').replace(/^\uFEFF/, '')).installed;
    if (!client?.client_id || !client.client_secret) throw new Error('A Google Desktop OAuth client JSON is required.');
    const verifier = crypto.randomBytes(48).toString('base64url');
    const state = crypto.randomBytes(32).toString('base64url');
    const callback = await receiveCode(state);
    try {
      const url = authUrl(client, callback.redirectUri, state, verifier);
      const opener = process.platform === 'win32' ? ['rundll32.exe', ['url.dll,FileProtocolHandler', url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
      const child = spawn(opener[0], opener[1], {detached: true, stdio: 'ignore', windowsHide: true});
      child.on('error', () => console.log('Browser could not open. Run setup from a desktop session.'));
      child.unref();
      console.log('Waiting for Google sign-in and consent in your browser. Requested permissions: Apps Script projects and deployments only.');
      const code = await callback.code;
      const response = await fetch('https://oauth2.googleapis.com/token', {method: 'POST', signal: AbortSignal.timeout(30000),
        body: new URLSearchParams({code, client_id: client.client_id, client_secret: client.client_secret,
          redirect_uri: callback.redirectUri, grant_type: 'authorization_code', code_verifier: verifier})});
      const data = await response.json();
      if (!response.ok || !data.refresh_token || SCOPES.some(scope => !(data.scope || '').split(' ').includes(scope))) throw new Error('Google did not grant persistent Apps Script access.');
      credentials = {client_id: client.client_id, client_secret: client.client_secret, refresh_token: data.refresh_token};
      // Retain locally before checking API enablement, so setup can resume without another consent.
      fs.writeFileSync(tokenFile, JSON.stringify(credentials), {mode: 0o600});
    } finally {callback.close();}
  }
  const access = await refreshAccess(credentials);
  const api = googleApi(config.scriptId, access);
  const project = await api('');
  const deployment = await api('/deployments/' + config.deploymentId);
  webUrl(deployment, config);
  console.log('Verified project: ' + project.title + '; existing live version: ' + deployment.deploymentConfig.versionNumber);
  const keyFile = path.join(dir, 'backup.key');
  if (!fs.existsSync(keyFile)) fs.writeFileSync(keyFile, crypto.randomBytes(32).toString('base64'), {mode: 0o600});
  if (args.includes('--github')) {
    setSecret('GOOGLE_APPS_SCRIPT_OAUTH', JSON.stringify(credentials));
    setSecret('APPS_SCRIPT_BACKUP_KEY', fs.readFileSync(keyFile, 'utf8').trim());
    console.log('GitHub secrets configured. Setup did not change Apps Script code or its live version.');
  } else console.log('Local connection ready. Use --reuse --github to configure GitHub secrets.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => {console.error(error.message); process.exitCode = 1;});
