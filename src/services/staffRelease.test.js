import { expect,it } from 'vitest';
import { parseStaffRelease,freshStaffDownloadUrl } from './staffRelease';
it('uses the APK version and asset identity rather than the parent app version',()=>{
 const r=parseStaffRelease({assets:[{id:555,name:'heera-staff-camera.apk',label:'v1.8.67-staff.203',updated_at:'2026-12-01T00:00:00Z',browser_download_url:'https://github.com/example/releases/download/staff-apk-latest/heera-staff-camera.apk'}]});
 expect(r.version).toBe('1.8.67-staff.203');expect(r.downloadUrl).toContain('build=555');
});
it('uses a fresh stable latest-release URL on each download',()=>{expect(freshStaffDownloadUrl(123)).toContain('staff-apk-latest/heera-staff-camera.apk?download=123');expect(freshStaffDownloadUrl(124)).not.toBe(freshStaffDownloadUrl(123));});
it('ignores incomplete unpublished releases',()=>{expect(parseStaffRelease({draft:true,assets:[]})).toBeNull();expect(parseStaffRelease({assets:[{name:'other.zip'}]})).toBeNull();});
