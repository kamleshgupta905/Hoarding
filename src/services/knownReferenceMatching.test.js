import {afterEach,expect,it,vi} from 'vitest';
import {meanPixelDifference,matchKnownReferencePhoto} from './knownReferenceMatching';
import {loadCandidateImageAsBase64} from './geminiService';
vi.mock('./geminiService',()=>({loadCandidateImageAsBase64:vi.fn()}));
afterEach(()=>{vi.unstubAllGlobals();vi.resetAllMocks();});
it('does not consider different frames a near-identical reference',()=>{
 expect(meanPixelDifference(new Uint8Array([0,0,0]),new Uint8Array([255,255,255]))).toBe(1);
 expect(meanPixelDifference([],[])).toBe(Infinity);
});
it('matches an archived master without inventing GPS and refuses ambiguous row ownership',async()=>{
 const sample=new Uint8ClampedArray([50,60,70,255]);
 vi.stubGlobal('Image',class {set src(_url){this.naturalWidth=100;this.naturalHeight=100;queueMicrotask(()=>this.onload());}});
 vi.stubGlobal('document',{createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:sample})})})});
 loadCandidateImageAsBase64.mockResolvedValue('data:image/jpeg;base64,aA==');
 const sites=[{SL:'11',Location:'Abulane Entrance',Facing:'Zero Mile',ReferenceImages:'https://example.com/archived.jpg'}];
 const result=await matchKnownReferencePhoto('data:image/jpeg;base64,aA==',sites);
 expect(result.sl).toBe('11');expect(result.gpsCoord).toBeNull();expect(result.referenceVerified).toBe(true);
 expect(await matchKnownReferencePhoto('proof',[...sites,{SL:'12',ReferenceImages:'https://example.com/same.jpg'}])).toBeNull();
});
it('allows exposure changes only when detailed frame geometry is nearly identical',async()=>{
 const {frameCorrelation}=await import('./knownReferenceMatching');
 const original=new Uint8ClampedArray([20,50,80,255,100,130,160,255,50,120,170,255]);
 const brighter=new Uint8ClampedArray(original.map((value,index)=>index%4===3?255:value*1.2+10));
 expect(frameCorrelation(original,brighter)).toBeGreaterThan(.995);
 expect(frameCorrelation(original,new Uint8ClampedArray([...brighter].reverse()))).toBeLessThan(.995);
 expect(frameCorrelation(new Uint8ClampedArray(12).fill(128),new Uint8ClampedArray(12).fill(150))).toBe(-1);
});
