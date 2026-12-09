import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getAdminSession, getJson, postDirect } from './secureApi';
import { removePhotoModeUploads } from './staffCameraSettings';

vi.mock('./secureApi', () => ({ getAdminSession: vi.fn(), getJson: vi.fn(), postDirect: vi.fn(), postOpaque: vi.fn() }));
beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('window', {});
    getAdminSession.mockReturnValue('admin-session');
});
afterEach(() => vi.unstubAllGlobals());

it('verifies removal against the live list if the POST response is lost after commit', async () => {
    postDirect.mockRejectedValue(new Error('Connection lost'));
    getJson.mockResolvedValue({ success: true, uploads: [{ UploadId: 'new-photo' }] });
    await expect(removePhotoModeUploads(['deleted-photo'])).resolves.toEqual(['deleted-photo']);
    expect(postDirect.mock.calls[0][0]).toMatchObject({ action: 'removePhotoModeUploads', sessionToken: 'admin-session' });
});

it('reports failure when a photo is still present after a lost response', async () => {
    postDirect.mockRejectedValue(new Error('Connection lost'));
    getJson.mockResolvedValue({ success: true, uploads: [{ UploadId: 'still-present' }] });
    await expect(removePhotoModeUploads(['still-present'])).rejects.toThrow('Connection lost');
});
