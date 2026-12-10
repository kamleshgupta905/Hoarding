import { afterEach, expect, it, vi } from 'vitest';
import { matchStaffDailyPhoto, verifyDailyFacing } from './dailyFacingVerification';
import { analyzeHoardingImage } from './aiService';
import { compareFacingPair, verifyFacingCandidates } from './pairwiseFacingVerification';
vi.mock('./aiService', () => ({ analyzeHoardingImage: vi.fn() }));
vi.mock('./pairwiseFacingVerification',()=>({compareFacingPair:vi.fn(),verifyFacingCandidates:vi.fn()}));
afterEach(()=>vi.resetAllMocks());
const site = (sl,facing)=>({SL:String(sl),Facing:facing,Location:`Site ${sl}`,_SiteID:`site-${sl}`});
it('passes device GPS into Daily Updates matching and requires a reference for a distant candidate', async () => {
  const sites = [site(166, 'Meerut')];
  const gps = { latitude: 28.98, longitude: 77.7 };
  analyzeHoardingImage.mockResolvedValue({ site: sites[0], distanceM: 175 });
  compareFacingPair.mockResolvedValueOnce(null).mockResolvedValueOnce({ score: 95 });
  await expect(matchStaffDailyPhoto('proof', sites, gps, 300)).resolves.toBeNull();
  await expect(matchStaffDailyPhoto('proof', sites, gps, 300)).resolves.toEqual({
    siteId: 'site-166', referenceVerified: true, comparedSiteIds: ['site-166'],
  });
  expect(analyzeHoardingImage).toHaveBeenCalledWith('proof', sites, null, { liveGps: gps });
});

it('does not accept even a reference match that falls outside 300 m', async () => {
  const sites = [site(166, 'Meerut')];
  analyzeHoardingImage.mockResolvedValue({ site: sites[0], distanceM: 301, referenceVerified: true });
  await expect(matchStaffDailyPhoto('proof', sites, {}, 300)).resolves.toBeNull();
});
it.each([
  {ids:[196,197,198],wrong:196,correct:198,facings:['Modipuram','Begum Bridge','Modipuram'],distances:[159,219,219]},
  {ids:[100,101,102],wrong:102,correct:100,facings:['Tej Garhi','Tej Garhi','PVS Mall'],distances:[16,240,240]}
])('verifies all nearby references before syncing screenshot case $wrong → $correct',async({ids,wrong,correct,facings,distances})=>{
 const sites=ids.map((id,i)=>site(id,facings[i]));
 const twins=sites.map((s,index)=>({index,sl:s.SL,facing:s.Facing,distanceM:distances[index]}));
 verifyFacingCandidates.mockImplementation(async(_img,candidates)=>({candidate:candidates.find(c=>c.site.SL===String(correct)),score:96,reasoning:'Physical wall and road perspective match'}));
 const result=await verifyDailyFacing('data:image/jpeg;base64,proof',{site:sites[ids.indexOf(wrong)],twinCandidates:twins,clusterMatches:[{site:sites[ids.indexOf(wrong)]}]},sites);
 expect(result.sl).toBe(String(correct));
 expect(result.site).toBe(sites[ids.indexOf(correct)]);
 expect(result.referenceVerified).toBe(true);
 expect(result.clusterMatches[0].site).toBe(result.site);
 expect(verifyFacingCandidates.mock.calls[0][1]).toHaveLength(3);
 expect(verifyFacingCandidates.mock.calls[0][2]).toBe(ids.indexOf(wrong));
});
it.each([null,{score:40,candidate:{}}])('does not auto-sync a guessed fallback when verification fails',async reply=>{
 verifyFacingCandidates.mockResolvedValue(reply);
 const sites=[site(196,'Modipuram'),site(198,'Modipuram')];
 const result=await verifyDailyFacing('proof',{site:sites[0],matchedIndex:0,matchedLocation:'Wrong',sl:'196',twinCandidates:sites.map((s,index)=>({index,sl:s.SL,facing:s.Facing}))},sites);
 expect(result.site).toBeNull(); expect(result.matchedIndex).toBe(-1);expect(result.matchedLocation).toBeNull();
});
it('keeps a provider outage distinct from evidence of a mismatched site',async()=>{
 verifyFacingCandidates.mockRejectedValue(new Error('signal aborted'));
 const sites=[site(166,'Metro Plaza'),site(169,'Metro Plaza')];
 const result=await verifyDailyFacing('proof',{site:sites[0],matchedIndex:0,twinCandidates:sites.map((s,index)=>({sl:s.SL,index}))},sites);
 expect(result.verificationUnavailable).toBe(true);
 expect(result.reasoning).toContain('temporarily unavailable');
 expect(result.site).toBeNull();expect(result.matchedIndex).toBe(-1);
});
