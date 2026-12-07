# Automatic Apps Script deployment

Push or merge changes to `google_apps_script/Code.gs` on `main`. The **Deploy Apps Script** GitHub Actions workflow runs lint, all application tests, deployment recovery tests, architecture checks and a production build. When they pass, it saves the code, creates an immutable version, and edits the existing web app deployment to select that version. The `/exec` URL stays the same. Frontend-only pushes do not deploy the backend. To redeploy manually, run this workflow from GitHub Actions on `main`.

## One-time connection

The fixed project and deployment IDs are in `.github/apps-script.json`. This project is `Hoardings_Master`. Enable the Apps Script API in the OAuth client's Google Cloud project and at <https://script.google.com/home/usersettings>.

Use a Google Desktop OAuth client and the Google account that owns the existing deployment:

```powershell
npm run script:setup -- "C:\path\to\client_secret_downloaded.json" --github
```

Complete Google sign-in and consent in your own browser. Setup requests only Apps Script project and deployment scopes. It checks the project/deployment before saving the credentials as GitHub Actions secrets `GOOGLE_APPS_SCRIPT_OAUTH` and `APPS_SCRIPT_BACKUP_KEY`. The GitHub CLI must be signed in with permission to manage this repository's secrets. Credentials and the recovery key stay in the ignored `.apps-script-sync` folder locally; they must never be committed. Setup can resume with `npm run script:setup -- --reuse --github`.

For an account used only by its owner, prefer a separate **Personal mode** project through [Google's Personal mode onboarding](https://console.cloud.google.com/auth/overview/personal). Select Desktop app and name the client `Hoarding GitHub Deploy`. Personal mode is bound to the creator's Google Account and does not have the seven-day test-token expiration or require app verification. Complete the Google policy agreement yourself, download the client JSON and enable the Apps Script API in this new project. Keep the existing Apps Script project and deployment IDs unchanged; the new Cloud project supplies OAuth credentials only.

If using an External OAuth project, its publishing status must be **In production**, rather than **Testing**, for unattended use. Google issues seven-day refresh tokens for testing apps requesting these scopes. After changing the publishing status or selecting a new Personal client, run setup again to obtain a fresh token and update GitHub Secrets. Revoking the connection or removing account access will require reconnecting. Existing External projects cannot be converted to Personal mode.

## Deployment safeguards

- Only `main` deploys; pull requests never receive Google secrets. Runs are serialized and a superseded commit is skipped before deployment.
- The configured existing deployment must be a versioned web app in the configured project. Other deployments are not changed.
- Only the explicitly listed files are managed. Remote-only files, the existing manifest, Script Properties, deployment access settings and triggers are preserved. Pending edits to unmanaged files stop deployment, so they are not accidentally published.
- A complete encrypted backup of editor files and deployment configuration is written before any change. GitHub retains it as an Actions artifact for 30 days. Encryption uses AES-256-GCM with `APPS_SCRIPT_BACKUP_KEY`.
- Editor and deployment are rechecked before writing. Saved source and immutable version contents are verified. Identical editor and deployed content skips version creation.
- After selecting the new version, the workflow confirms the version and URL and calls the live service health endpoint. On failure it restores the previous source and live version. Recovery does not overwrite a detected concurrent external edit; an error calls out any manual recovery needed. A runner termination or Google outage can prevent rollback; retain the backup key for recovery.

For a read-only preflight use `npm run script:check`. For a local deployment use `npm run script:push` after reviewing and testing the current checkout. GitHub deployment failures are visible in Actions; the workflow summary shows the result and version. No website, Sheet records, secrets or API keys are changed by the deployment script itself.

## Backup recovery

The encrypted artifact contains `iv`, `tag` and `ciphertext` in base64. Decrypt it using AES-256-GCM and the 32-byte base64 recovery key saved in `.apps-script-sync/backup.key` (the same value stored as `APPS_SCRIPT_BACKUP_KEY`). The decrypted object contains `files`, `deployment`, `config` and the GitHub revision. Keep plaintext recovery files local. To restore the live app manually, use Apps Script **Manage deployments → Edit** and select the previous `deployment.deploymentConfig.versionNumber`. Do not create a new deployment.

Google API references: [update project content](https://developers.google.com/apps-script/api/reference/rest/v1/projects/updateContent), [create a version](https://developers.google.com/apps-script/api/reference/rest/v1/projects.versions/create), [update an existing deployment](https://developers.google.com/apps-script/api/reference/rest/v1/projects.deployments/update), [OAuth refresh token expiration](https://developers.google.com/identity/protocols/oauth2#expiration).
