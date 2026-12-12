import { getAdminSession, getStaffTokenFromLocation, postDirect } from './secureApi';

export const issueLabels = Object.freeze({
    runtime: 'App error',
    promise: 'Background task failed',
    screen: 'Screen failed to render',
    module: 'App files failed to load',
    camera: 'Live camera unavailable',
    gps: 'GPS fix failed during capture',
    save: 'Photo could not be saved',
    worker: 'Photo processor used fallback',
    sync: 'Photo sync failed after retries',
    sites: 'Site list refresh failed',
    image: 'Photo preview unavailable',
    settings: 'Camera settings unavailable',
    match: 'Site verification unavailable',
});

const KEY = 'adh_issues_v1';
const WEEK = 7 * 86400000;
const sources = ['staff', 'desktop', 'web'];
let source = 'web';
let timer, sending = false;
let entries = [];
const listeners = new Set();

export const subscribeIssues = listener => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};
export const localIssues = () => entries;
export const validIssue = row => row && sources.includes(row.source)
    && typeof row.code === 'string' && Object.hasOwn(issueLabels, row.code) && Number.isSafeInteger(row.last)
    && row.last > Date.now() - WEEK && row.last <= Date.now() + 300000;

function persist(next) {
    entries = next.filter(validIssue).slice(0, 32);
    try { localStorage.setItem(KEY, JSON.stringify(entries)); } catch { /* Session only. */ }
    listeners.forEach(listener => listener());
}

// Never collect exception text, stack traces, resource URLs or user identifiers.
export function recordIssue(code) {
    if (typeof window === 'undefined' || typeof code !== 'string' || !Object.hasOwn(issueLabels, code)) return;
    const last = Date.now();
    const previous = entries.find(item => item.code === code && item.source === source);
    if (previous && last - previous.last < 60000) return;
    persist([{ code, source, last, pending: true }, ...entries.filter(item => item !== previous)]);
    schedule();
}

function schedule() {
    if (timer || !navigator.onLine || !entries.some(item => item.pending && item.source === source)) return;
    timer = setTimeout(flush, 2500);
}

async function flush() {
    timer = null;
    if (sending || !navigator.onLine) return;
    const batch = entries.filter(row => row.pending && row.source === source && validIssue(row));
    if (!batch.length) return;
    sending = true;
    try {
        const auth = source === 'staff' ? { staffToken: getStaffTokenFromLocation() } : { sessionToken: getAdminSession() };
        if (!auth.staffToken && !auth.sessionToken) return;
        const response = await postDirect({
            action: 'reportAppIssues', ...auth, source, codes: batch.map(row => row.code),
        }, 10000);
        if (!response?.success) throw new Error();
        persist(entries.map(row => batch.includes(row) ? { ...row, pending: false } : row));
        schedule();
    } catch {
        // Diagnostics must not disrupt a capture, sign-in or an upload.
        if (!timer) timer = setTimeout(flush, 300000);
    } finally { sending = false; }
}

export function installIssueMonitor(staff) {
    source = staff ? 'staff' : window.electronAPI?.isElectron ? 'desktop' : 'web';
    try {
        const saved = JSON.parse(localStorage.getItem(KEY) || '[]');
        entries = saved.filter(validIssue).slice(0, 32).map(({ code, source, last, pending }) =>
            ({ code, source, last, pending: pending === true }));
    } catch { entries = []; }
    window.addEventListener('error', () => recordIssue('runtime'));
    window.addEventListener('unhandledrejection', () => recordIssue('promise'));
    window.addEventListener('vite:preloadError', () => recordIssue('module'));
    window.addEventListener('online', schedule);
    window.addEventListener('admin:session-changed', schedule);
    schedule();
}

export async function loadIssueSummary() {
    const sessionToken = getAdminSession();
    if (!sessionToken) throw new Error('Sign in required');
    const data = await postDirect({ action: 'appIssueSummary', sessionToken }, 10000);
    if (!data?.success || !Array.isArray(data.issues)) throw new Error('Unavailable');
    return data.issues.filter(validIssue);
}
