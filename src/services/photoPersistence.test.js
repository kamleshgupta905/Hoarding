import { afterEach, expect, it, vi } from 'vitest';
import { saveInventoryEdit, uploadStaffPhoto } from './dataService';
import { postStaffPhoto, submitAdminOperation } from './secureApi';

vi.mock('./secureApi', async (importOriginal) => ({
  ...await importOriginal(),
  submitAdminOperation: vi.fn(),
  postStaffPhoto: vi.fn(),
}));

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

it('sends the new file with the row update and returns the confirmed Drive URL', async () => {
  vi.stubGlobal('window', { dispatchEvent: vi.fn() });
  const url = 'https://lh3.googleusercontent.com/d/abcdefghijklmnopqrstuvwxyz';
  submitAdminOperation.mockResolvedValue({ status: 'COMPLETED', result: { imageUrl: url } });
  const fields = { ImageURL: 'blob:preview', Location: 'Example site' };
  expect(await saveInventoryEdit({ siteId: 'ADH-test', fields, fileData: 'photo' })).toContain('abcdefghijklmnopqrstuvwxyz');
  expect(submitAdminOperation.mock.calls[0][0].payload).toMatchObject({
    action: 'updateHoarding', siteId: 'ADH-test', fileData: 'photo', fields: { Location: 'Example site' }
  });
  expect(submitAdminOperation.mock.calls[0][0].payload.fields).not.toHaveProperty('ImageURL');
});

it.each([{ status: 'QUEUED' }, { status: 'COMPLETED', result: { imageUrl: '' } }])('requires photo confirmation', async (reply) => {
  vi.stubGlobal('window', { dispatchEvent: vi.fn() });
  submitAdminOperation.mockResolvedValue(reply);
  await expect(saveInventoryEdit({ fileData: 'photo' })).rejects.toThrow();
});

it('keeps an unconfirmed staff upload eligible for retry', async () => {
  postStaffPhoto.mockResolvedValue({ success: false, pending: true, error: 'Timed out' });
  await expect(uploadStaffPhoto({ clientUploadId: 'test' })).rejects.toThrow('Timed out');
});
