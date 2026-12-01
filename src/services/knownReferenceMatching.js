import { loadCandidateImageAsBase64 } from './geminiService';

export function meanPixelDifference(a, b) {
  if (!a?.length || a.length !== b?.length) return Infinity;
  let total = 0;
  for (let i = 0; i < a.length; i++) total += Math.abs(a[i] - b[i]);
  return total / a.length / 255;
}

// Preserve geometry while allowing ordinary exposure/contrast changes to the same frame.
export function frameCorrelation(a, b) {
  if (!a?.length || a.length !== b?.length || a.length % 4) return -1;
  let sumA = 0, sumB = 0, count = 0;
  for (let i = 0; i < a.length; i++) {
    if (i % 4 === 3) continue;
    sumA += a[i]; sumB += b[i]; count++;
  }
  const meanA = sumA / count, meanB = sumB / count;
  let varianceA = 0, varianceB = 0, covariance = 0;
  for (let i = 0; i < a.length; i++) {
    if (i % 4 === 3) continue;
    const x = a[i] - meanA, y = b[i] - meanB;
    varianceA += x * x; varianceB += y * y; covariance += x * y;
  }
  if (varianceA / count < 144 || varianceB / count < 144) return -1;
  return covariance / Math.sqrt(varianceA * varianceB);
}

function pixels(url) {
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => resolve(null);
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 48;
        const ctx = canvas.getContext('2d');
        // Exclude the GPS/date overlay; never infer location from a fabricated stamp.
        ctx.drawImage(img, 0, 0, img.naturalWidth, Math.round(img.naturalHeight * .78), 0, 0, 64, 48);
        resolve(ctx.getImageData(0, 0, 64, 48).data);
      } catch { resolve(null); }
    };
    img.src = url;
  });
}

const referenceSamples = new Map();
function referencePixels(url) {
  if (!referenceSamples.has(url)) {
    if (referenceSamples.size >= 80) referenceSamples.delete(referenceSamples.keys().next().value);
    const pending = loadCandidateImageAsBase64(url).then(data => data ? pixels(data) : null);
    referenceSamples.set(url, pending);
    pending.then(sample => { if (!sample) referenceSamples.delete(url); });
  }
  return referenceSamples.get(url);
}

// Only explicitly curated references are trusted; arbitrary audit history may contain wrong matches.
export async function matchKnownReferencePhoto(image, sites) {
  if (typeof Image === 'undefined') return null;
  const references = sites.flatMap((site, index) => String(site.ReferenceImages || '')
    .split(/[\n,]/).map(url => ({ site, index, url: url.trim() }))
    .filter(ref => /^https:\/\//.test(ref.url))).slice(0, 80);
  if (!references.length) return null;
  const live = await pixels(image);
  if (!live) return null;
  const results = [];
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(4, references.length) }, async () => {
    while (cursor < references.length) {
      const ref = references[cursor++];
      const sample = await referencePixels(ref.url);
      if (!sample) continue;
      const difference = meanPixelDifference(live, sample);
      if (difference < .018 || (difference < .15 && frameCorrelation(live, sample) > .995)) {
        results.push({ ...ref, difference });
      }
    }
  }));
  if (new Set(results.map(ref => ref.index)).size !== 1) return null;
  const selected = results.sort((a, b) => a.difference - b.difference)[0];
  const site = selected.site;
  return {
    site, matchedIndex: selected.index, sl: String(site.SL || ''),
    matchedLocation: site['Locality Site Location'] || site['Location '] || site.Location,
    matchedSiteId: site._SiteID || site.UniqueID || '', facing: site.Facing || '',
    confidence: 100, referenceVerified: true, gpsCoord: null, distanceM: null, twinCandidates: null,
    reasoning: 'Matched a near-identical, curated inventory reference frame; no GPS was inferred.'
  };
}
