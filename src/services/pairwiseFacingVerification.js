import { callGeminiVision, loadCandidateImageAsBase64, parseBase64, safeJsonParse } from './geminiService';

export function confirmedPair(result) {
  return result?.sameFace === true && Number(result.score) >= 85 &&
    Array.isArray(result.matchingLandmarks) && result.matchingLandmarks.length >= 2;
}

const PAIR_PROMPT = 'Compare IMAGE A (new daily audit) with IMAGE B (inventory reference). Are they the SAME PHYSICAL BILLBOARD FACE viewed from the SAME ROAD DIRECTION? Ignore the advertiser and flex artwork because campaigns change. Check which side the median divider lies on, the buildings/palm tree/transformer/scaffolding, the skyline, and the physical pole. Do not call two different poles on the same road a match. Return JSON {"sameFace":true|false,"score":0-100,"matchingLandmarks":[],"differences":[],"reasoning":"..."}. Match only with independently visible permanent landmarks. If red brackets mark a target in IMAGE A, compare that target only.';
const CONFIRM_PROMPT = `Independently verify an inventory match. IMAGE B is the inventory reference and IMAGE A is the new photo. First describe IMAGE B, then IMAGE A. Never copy a landmark visible only in A into your description of B. Compare the exact physical billboard face and road direction; ignore advertiser/flex changes and GPS overlays. Describe the median side, buildings, distinctive trees, utility infrastructure and support in each view separately. Generic roads, poles and wires alone are insufficient. A distinctive tree, facade, transformer or street layout must actually be visible in BOTH views. Different poles and opposite faces are different inventory items. If red brackets mark a board, consider only that board. Missing or ambiguous evidence means sameFace:false.
Return JSON {"referenceScene":{"medianSide":"...","left":"...","right":"...","support":"..."},"newScene":{"medianSide":"...","left":"...","right":"...","support":"..."},"sameFace":true|false,"score":0-100,"matchingLandmarks":[],"differences":[],"reasoning":"..."}. Require at least two distinctive shared permanent landmarks.`;

async function compareViews(live, ref, confirm) {
  const liveParts = [{ text: 'IMAGE A: new daily audit' }, { inline_data: { mime_type: live.mimeType, data: live.base64 } }];
  const refParts = [{ text: 'IMAGE B: inventory reference' }, { inline_data: { mime_type: ref.mimeType, data: ref.base64 } }];
  const text = await callGeminiVision({
    timeoutMs: 60000,
    contents: [{ parts: [
      { text: confirm ? CONFIRM_PROMPT : PAIR_PROMPT },
      ...(confirm ? [...refParts, ...liveParts] : [...liveParts, ...refParts])
    ] }], generationConfig: { temperature: 0, maxOutputTokens: 1900 }
  });
  return safeJsonParse(text);
}

export async function compareFacingPair(image, candidate) {
  const curatedUrl = String(candidate.site.ReferenceImages || '').split(/[\n,]/)
    .map(url => url.trim()).filter(url => /^https:\/\//.test(url)).at(-1);
  const reference = await loadCandidateImageAsBase64(curatedUrl || candidate.site.ImageURL || candidate.imageUrl || '');
  if (!reference) return null;
  const live = parseBase64(image), ref = parseBase64(reference);
  if (!live || !ref) return null;
  const result = await compareViews(live, ref, false);
  if (!confirmedPair(result)) return null;
  // Reverse image order and inspect each scene independently to catch copied landmarks.
  const confirmation = await compareViews(live, ref, true);
  if (!confirmedPair(confirmation)) return null;
  return { ...confirmation, score: Math.min(Number(result.score), Number(confirmation.score)), candidate };
}

export async function verifyFacingCandidates(image, candidates, initialIndex) {
  const initial = candidates.find(c => c.index === initialIndex);
  const alternatives = initial ? [initial, ...candidates.filter(c => c !== initial)] : candidates;
  const results = [];
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(2, alternatives.length) }, async () => {
    while (cursor < alternatives.length) {
      const result = await compareFacingPair(image, alternatives[cursor++]);
      if (result) results.push(result);
    }
  }));
  results.sort((a, b) => Number(b.score) - Number(a.score));
  if (!results.length || (results[1] && Number(results[0].score) - Number(results[1].score) < 10)) return null;
  return results[0];
}
