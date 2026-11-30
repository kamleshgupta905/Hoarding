export const STAFF_RELEASE_API = 'https://api.github.com/repos/kamleshgupta905/Hoarding/releases/tags/staff-apk-latest';
export const STAFF_APK_URL = 'https://github.com/kamleshgupta905/Hoarding/releases/download/staff-apk-latest/heera-staff-camera.apk';
export function parseStaffRelease(release) {
  if (release?.draft || release?.prerelease) return null;
  const apk = release?.assets?.find(asset => asset.name === 'heera-staff-camera.apk');
  if (!apk?.browser_download_url) return null;
  const version = apk.label?.match(/^v(.+)$/)?.[1] || 'Latest';
  const url = new URL(apk.browser_download_url);
  url.searchParams.set('build', String(apk.id || Date.parse(apk.updated_at)));
  return { version, downloadUrl: url.toString(), updatedAt: apk.updated_at, assetId: apk.id };
}
export async function fetchStaffRelease() {
  const response = await fetch(STAFF_RELEASE_API, { cache: 'no-store' });
  if (!response.ok) throw new Error('Staff release check failed');
  return parseStaffRelease(await response.json());
}
// The stable release tag resolves to the newest asset, even from an older desktop.
export const freshStaffDownloadUrl = (now = Date.now()) => `${STAFF_APK_URL}?download=${now}`;
