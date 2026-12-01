import { afterEach, expect, it, vi } from 'vitest';
import { loadCandidateImageAsBase64 } from './geminiService';
afterEach(() => vi.unstubAllGlobals());
it('identifies JPEG references served as generic binary files', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true, headers: { get: () => 'application/octet-stream' },
    arrayBuffer: async () => new Uint8Array([0xff, 0xd8, 0xff, 0xd9]).buffer
  }));
  expect(await loadCandidateImageAsBase64('https://example.com/photo.jfif'))
    .toBe('data:image/jpeg;base64,/9j/2Q==');
});
