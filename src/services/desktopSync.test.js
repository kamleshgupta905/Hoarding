import { afterEach, expect, it, vi } from 'vitest';
import { fetchHoardings, isPendingSiteEdit, normalizeHoarding } from './dataService';
vi.mock('./firebaseService', () => ({
  fetchRealtimeServerState: vi.fn().mockResolvedValue({}),
  getCachedRealtimeServerState: () => ({}),
  publishRealtimeMutation: vi.fn(),
  reconcileRealtimeDeletedKeys: vi.fn(),
}));
const storage = () => {
  const values = new Map();
  return { getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,String(v)), removeItem:k=>values.delete(k) };
};
afterEach(() => vi.unstubAllGlobals());
it('does not let an older device edit replace a newer Sheet row', () => {
  const now = Date.now();
  expect(isPendingSiteEdit({ _UpdatedAt: new Date(now).toISOString() }, { updatedAt: now - 1000 })).toBe(false);
  expect(isPendingSiteEdit({ _UpdatedAt: new Date(now - 1000).toISOString() }, { updatedAt: now })).toBe(true);
  expect(isPendingSiteEdit({}, { updatedAt: now - 16 * 60000 })).toBe(false);
});
it('normalization retains the newer master photo despite an older local photo', () => {
  vi.stubGlobal('window', {});
  vi.stubGlobal('localStorage', storage());
  vi.stubGlobal('sessionStorage', storage());
  const row = { _SiteID:'site-a', Location:'Example', City:'Meerut', Facing:'Zero Mile', ImageURL:'https://example.com/new.jpg', _UpdatedAt:new Date().toISOString() };
  localStorage.setItem('adh_local_site_edits',JSON.stringify({'site-a':{updatedAt:Date.now()-2000,ImageURL:'https://example.com/old.jpg'}}));
  expect(normalizeHoarding(row).ImageURL).toBe(row.ImageURL);
});
it('reads the authenticated Sheet on a second device without forceFresh and shares overlapping requests', async () => {
  vi.stubGlobal('localStorage', storage());
  vi.stubGlobal('sessionStorage', storage());
  sessionStorage.setItem('adh_admin_session','test-session');
  const ipc = vi.fn().mockResolvedValue({ ok:true, json:async()=>({success:true,headers:['Location','ImageURL','_SiteID'],rows:[['Example','https://example.com/latest.jpg','site-a']]}) });
  vi.stubGlobal('fetch', ipc);
  vi.stubGlobal('window', { setTimeout, clearTimeout });
  const a=fetchHoardings();
  const b=fetchHoardings();
  expect(a).toBe(b);
  const result=await a;
  expect(result[0].ImageURL).toBe('https://example.com/latest.jpg');
  expect(ipc).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(ipc.mock.calls[0])).toContain('pullChanges');
  expect(JSON.stringify(ipc.mock.calls[0])).toContain('test-session');
});
