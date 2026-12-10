import { analyzeHoardingImage } from './aiService';
import { compareFacingPair, verifyFacingCandidates } from './pairwiseFacingVerification';
const slOf = site => String(site?.SL || site?.['S. No.'] || site?.['SL NO'] || '').trim();
const facingOf = site => site?.Facing || site?.['Traffic View'] || '';

export async function matchDailyPhoto(image, sites, file, options) {
  const match = await analyzeHoardingImage(image, sites, file, options);
  return verifyDailyFacing(image, match, sites);
}

export async function matchStaffDailyPhoto(image, sites, gps, radius) {
  const match = await matchDailyPhoto(image, sites, null, { liveGps: gps });
  const distance = Number(match?.distanceM);
  const siteId = String(match?.site?._SiteID || '').trim();
  if (!siteId || match.distanceM == null || !Number.isFinite(distance) || distance > radius || match.visibleCount > 1) return null;
  if (match.twinCandidates?.length > 10) return null;
  let referenceVerified = match.referenceVerified === true;
  if (!referenceVerified && distance > 50) {
    referenceVerified = Boolean(await compareFacingPair(image, { site: match.site }));
    if (!referenceVerified) return null;
  }
  const comparedSiteIds = match.twinCandidates?.length > 1
    ? match.twinCandidates.map(candidate => String(sites[candidate.index]?._SiteID || '').trim()).filter(Boolean)
    : [siteId];
  return { siteId, referenceVerified, comparedSiteIds };
}

// Run the same reference comparison as Re-Match Ref before a daily proof is synced.
export async function verifyDailyFacing(image, match, sites) {
  if (!Array.isArray(match?.twinCandidates) || match.twinCandidates.length < 2) return match;
  const candidates = match.twinCandidates.map(twin => {
    const bySL = sites.filter(site => slOf(site) === String(twin.sl || '').trim());
    const site = bySL.find(site => facingOf(site) === twin.facing) ||
      (bySL.length === 1 ? bySL[0] : sites[twin.index]);
    if (!site) return null;
    return { ...twin, site, index: sites.indexOf(site), siteName: site['Locality Site Location'] || site['Location '] || site.Location, facing: facingOf(site) };
  }).filter(Boolean).slice(0, 10);
  const unresolved = {
    ...match, site: null, sl: null, matchedIndex: -1, matchedLocation: null, matchedSiteId: null,
    clusterMatches: null, confidence: 0, referenceVerified: false, verificationUnavailable: false,
    reasoning: 'Nearby reference photos could not confirm the exact hoarding. Photo retained without syncing to a guessed site.'
  };
  if (candidates.length < 2) return unresolved;
  try {
    const pair = await verifyFacingCandidates(image, candidates, match.matchedIndex ?? sites.indexOf(match.site));
    const resolved = pair ? { matchedCandidate: pair.candidate, confidence: pair.score, reasoning: pair.reasoning } : null;
    const confidence = Number(resolved?.confidence || 0);
    const percent = confidence <= 1 ? confidence * 100 : confidence;
    if (!resolved || resolved.isHoardingPhoto === false || percent < 75) return unresolved;
    const selected = candidates.find(c => c === resolved.matchedCandidate || c.site === resolved.matchedSite || c.index === resolved.matchedCandidate?.index) ||
      candidates.find(c => slOf(c.site) === String(resolved.sl || '').trim());
    if (!selected) return unresolved;
    const site = selected.site;
    return {
      ...match, site, sl: slOf(site), matchedIndex: selected.index, matchedLocation: selected.siteName,
      matchedSiteId: site._SiteID || site.UniqueID || '', facing: facingOf(site),
      distanceM: selected.distanceM, confidence: percent, referenceVerified: true,
      clusterMatches: [selected],
      visibleCount: 1,
      reasoning: `Reference photos verified before sync: ${resolved.reasoning || selected.siteName}`
    };
  } catch {
    return { ...unresolved, verificationUnavailable: true,
      reasoning: 'AI verification is temporarily unavailable or timed out. Photo retained; retry when the service is available.' };
  }
}
