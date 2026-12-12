import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import ErrorBoundary from './components/ErrorBoundary'
import { disableInspect } from './disableInspect'
import { isStaffLaunch } from './core/staffLaunch'
import { installIssueMonitor } from './services/issueMonitor'

// Auto-reload on Vite chunk preload errors when a new deployment invalidates chunk hashes
window.addEventListener('vite:preloadError', (event) => {
  event?.preventDefault?.();
  const lastReload = parseInt(sessionStorage.getItem('last_chunk_reload') || '0', 10);
  const now = Date.now();
  if (now - lastReload > 8000) {
    sessionStorage.setItem('last_chunk_reload', String(now));
    window.location.reload();
  }
});

// Activate Protection
disableInspect();

// 🛡️ Register Service Worker for offline resilience & instant caching in mobile/PWA
if (typeof window !== 'undefined' && 'serviceWorker' in navigator && !window.electronAPI?.isElectron) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('[SW Registration Notice]:', err);
    });
  });
}

// Keep the desktop inventory, router and realtime listeners out of the camera entry.
const staff = isStaffLaunch(window);
installIssueMonitor(staff);
if (staff) {
  document.title = 'Heera Staff Camera';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#101112');
  document.documentElement.style.backgroundColor = '#101112';
} else {
  const fonts = document.createElement('link');
  fonts.rel = 'stylesheet';
  fonts.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Mona+Sans:wght@400;600;700;800&display=swap';
  document.head.appendChild(fonts);
}
const App = lazy(staff ? () => import('./StaffApp.jsx') : () => import('./App.jsx'));
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <Suspense fallback={null}><App /></Suspense>
    </ErrorBoundary>
  </StrictMode>,
)
