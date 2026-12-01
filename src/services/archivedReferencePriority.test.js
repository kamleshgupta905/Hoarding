import { expect, it, vi } from 'vitest';
import { analyzeHoardingImage } from './aiService';
import { matchKnownReferencePhoto } from './knownReferenceMatching';
vi.mock('./knownReferenceMatching', () => ({ matchKnownReferencePhoto: vi.fn() }));
it('uses a verified frame before nearby GPS can select another pole', async () => {
  const sites = [{ SL: '211', Location: 'Nearby board' }, { SL: '210', Location: 'Exact face' }];
  const reference = { site: sites[1], sl: '210', matchedIndex: 1, referenceVerified: true };
  matchKnownReferencePhoto.mockResolvedValue(reference);
  expect(await analyzeHoardingImage('proof', sites, null, { liveGps: { lat: 29.049, lng: 77.707 } }))
    .toBe(reference);
});
