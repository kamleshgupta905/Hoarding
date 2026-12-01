import {afterEach,expect,it,vi} from 'vitest';
import {verifyFacingCandidates,confirmedPair} from './pairwiseFacingVerification';
import {callGeminiVision,loadCandidateImageAsBase64} from './geminiService';
vi.mock('./geminiService',async original=>({...await original(),callGeminiVision:vi.fn(),loadCandidateImageAsBase64:vi.fn()}));
afterEach(()=>vi.resetAllMocks());
const candidates=[166,167,168,169].map((sl,index)=>({index,site:{SL:String(sl),ImageURL:`https://example.com/${sl}`}}));
function mockPairs(scores) {
 loadCandidateImageAsBase64.mockImplementation(async url=>`data:image/jpeg;base64,${Buffer.from(url.split('/').at(-1)).toString('base64')}`);
 callGeminiVision.mockImplementation(async payload=>{
  const sl=Buffer.from(payload.contents[0].parts[payload.contents[0].parts[1].text.includes('IMAGE B')?2:4].inline_data.data,'base64').toString();
  const score=scores[sl]||10;
  return JSON.stringify({sameFace:score>=85,score,matchingLandmarks:score>=85?['Palm tree beside the right-hand building','Transformer on left side of the carriageway']:[],reasoning:'Compared the two actual views.'});
 });
}
it('rejects the nearest wrong face and chooses the independently verified alternative',async()=>{
 mockPairs({169:100});const result=await verifyFacingCandidates('data:image/jpeg;base64,aA==',candidates,0);
 expect(result.candidate.site.SL).toBe('169');expect(callGeminiVision).toHaveBeenCalledTimes(5);
 for(const [request] of callGeminiVision.mock.calls)expect(request.contents[0].parts.filter(p=>p.inline_data)).toHaveLength(2);
});
it('keeps multiple equally plausible faces pending instead of guessing',async()=>{
 mockPairs({168:95,169:95});expect(await verifyFacingCandidates('data:image/jpeg;base64,aA==',candidates,0)).toBeNull();
});
it('requires positive physical-landmark evidence',()=>{
 expect(confirmedPair({sameFace:false,score:100,matchingLandmarks:['a','b']})).toBe(false);
 expect(confirmedPair({sameFace:true,score:90,matchingLandmarks:[]})).toBe(false);
});

it('rejects a positive first comparison when independent reversed views contradict it',async()=>{
 mockPairs({169:100});
 const original=callGeminiVision.getMockImplementation();
 callGeminiVision.mockImplementation(async payload=>payload.contents[0].parts[1].text.includes('IMAGE B')?JSON.stringify({sameFace:false,score:10,matchingLandmarks:[]}):original(payload));
 expect(await verifyFacingCandidates('data:image/jpeg;base64,aA==',candidates,0)).toBeNull();
});
