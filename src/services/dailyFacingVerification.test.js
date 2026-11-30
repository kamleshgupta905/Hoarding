import { afterEach, expect, it, vi } from 'vitest';
import { verifyDailyFacing } from './dailyFacingVerification';
import { resolveTwinSiteFacingWithGemini } from './geminiService';
vi.mock('./geminiService',()=>({resolveTwinSiteFacingWithGemini:vi.fn()}));
afterEach(()=>vi.resetAllMocks());
const site = (sl,facing)=>({SL:String(sl),Facing:facing,Location:`Site ${sl}`,_SiteID:`site-${sl}`});
it.each([
  {ids:[196,197,198],wrong:196,correct:198,facings:['Modipuram','Begum Bridge','Modipuram'],distances:[159,219,219]},
  {ids:[100,101,102],wrong:102,correct:100,facings:['Tej Garhi','Tej Garhi','PVS Mall'],distances:[16,240,240]}
])('verifies all nearby references before syncing screenshot case $wrong → $correct',async({ids,wrong,correct,facings,distances})=>{
 const sites=ids.map((id,i)=>site(id,facings[i]));
 const twins=sites.map((s,index)=>({index,sl:s.SL,facing:s.Facing,distanceM:distances[index]}));
 resolveTwinSiteFacingWithGemini.mockImplementation(async(_img,candidates)=>({matchedCandidate:candidates.find(c=>c.site.SL===String(correct)),confidence:.96,reasoning:'Physical wall and road perspective match'}));
 const result=await verifyDailyFacing('data:image/jpeg;base64,proof',{site:sites[ids.indexOf(wrong)],twinCandidates:twins,clusterMatches:[{site:sites[ids.indexOf(wrong)]}]},sites);
 expect(result.sl).toBe(String(correct));
 expect(result.site).toBe(sites[ids.indexOf(correct)]);
 expect(result.referenceVerified).toBe(true);
 expect(result.clusterMatches[0].site).toBe(result.site);
 expect(resolveTwinSiteFacingWithGemini.mock.calls[0][1]).toHaveLength(3);
 expect(resolveTwinSiteFacingWithGemini.mock.calls[0][2]).toMatchObject({rowVerification:true,dailyVerification:true});
});
it.each([null,{confidence:.4,sl:'198'}])('does not auto-sync a guessed fallback when verification fails',async reply=>{
 resolveTwinSiteFacingWithGemini.mockResolvedValue(reply);
 const sites=[site(196,'Modipuram'),site(198,'Modipuram')];
 const result=await verifyDailyFacing('proof',{site:sites[0],matchedIndex:0,matchedLocation:'Wrong',sl:'196',twinCandidates:sites.map((s,index)=>({index,sl:s.SL,facing:s.Facing}))},sites);
 expect(result.site).toBeNull(); expect(result.matchedIndex).toBe(-1);expect(result.matchedLocation).toBeNull();
});
