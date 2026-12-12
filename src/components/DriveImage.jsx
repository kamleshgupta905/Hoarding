import React from 'react';

import { driveFileId, drivePreview } from '../core/drivePreview';
import { recordIssue } from '../services/issueMonitor';

const PLACEHOLDER = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400" fill="%230f172a"><rect width="600" height="400" fill="%231e293b"/><rect x="70" y="55" width="460" height="230" rx="8" fill="%23334155" stroke="%23475569" stroke-width="3"/><path d="M210 365 L210 285 M390 365 L390 285" stroke="%23475569" stroke-width="8" stroke-linecap="round"/><text x="300" y="155" font-family="system-ui,-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif" font-size="20" font-weight="700" fill="%23f8fafc" text-anchor="middle">Heera Advertising</text><text x="300" y="195" font-family="system-ui,-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif" font-size="14" font-weight="500" fill="%2394a3b8" text-anchor="middle">Live Site Photo In Processing</text></svg>';

export default function DriveImage({
  src,
  alt = '',
  thumbnailSize = 'w600',
  previewWidth,
  placeholder = PLACEHOLDER,
  onFinalError,
  ...imgProps
}) {
  const initial = drivePreview(src, previewWidth);
  const retryRef = React.useRef(null);

  React.useEffect(() => () => clearTimeout(retryRef.current), [initial]);

  const handleError = (event) => {
    const el = event.target;
    const currentSrc = el.src || '';
    const fileId = driveFileId(src);
    if (fileId && previewWidth && !el.dataset.triedSmall) {
      el.dataset.triedSmall = 'true';
      el.dataset.triedThumb = 'true';
      el.src = 'https://lh3.googleusercontent.com/d/' + fileId + '=w' + previewWidth;
      return;
    }
    if (fileId && previewWidth && !el.dataset.triedOriginal) {
      el.dataset.triedOriginal = 'true';
      if (src !== initial) {
        el.src = src;
        return;
      }
    }

    // 1. Drive thumbnail endpoint
    if (fileId && !el.dataset.triedThumb) {
      el.dataset.triedThumb = 'true';
      el.src = `https://drive.google.com/thumbnail?id=${fileId}&sz=${thumbnailSize}`;
      return;
    }

    // 2. Drive direct view endpoint
    if (fileId && !el.dataset.triedView) {
      el.dataset.triedView = 'true';
      el.src = `https://drive.google.com/uc?export=view&id=${fileId}`;
      return;
    }

    // 3. Google user-content CDN
    if (fileId && !el.dataset.triedLh3) {
      el.dataset.triedLh3 = 'true';
      el.src = `https://lh3.googleusercontent.com/d/${fileId}`;
      return;
    }

    // 4. One delayed retry for transient failures / rate limiting
    if (!el.dataset.retriedOnce) {
      el.dataset.retriedOnce = 'true';
      const retryUrl = currentSrc;
      retryRef.current = setTimeout(() => {
        el.src = retryUrl.includes('?')
          ? `${retryUrl}&_r=${Date.now()}`
          : `${retryUrl}?_r=${Date.now()}`;
      }, 1200);
      return;
    }

    // 5. Give up — show a placeholder rather than a broken image icon
    if (!el.dataset.usedPlaceholder) {
      el.dataset.usedPlaceholder = 'true';
      recordIssue('image');
      el.src = placeholder;
      if (typeof onFinalError === 'function') onFinalError(event);
    }
  };

  return (
    <img
      key={initial}
      src={initial}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={handleError}
      {...imgProps}
    />
  );
}
