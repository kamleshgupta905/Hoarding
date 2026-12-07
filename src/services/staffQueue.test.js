import { afterEach, expect, it, vi } from 'vitest';
import { retryStaffPhotoUpload } from './staffQueue';

afterEach(() => vi.useRealTimers());

it('retries twice and keeps the original upload ID until the server confirms', async () => {
    vi.useFakeTimers();
    const send = vi.fn()
        .mockRejectedValueOnce(new Error('Network interrupted'))
        .mockRejectedValueOnce(new Error('Upload confirmation timed out'))
        .mockResolvedValueOnce({ success: true });
    const capture = { clientUploadId: 'original-photo-id' };
    const result = retryStaffPhotoUpload(() => send(capture), () => true);
    await vi.runAllTimersAsync();
    await expect(result).resolves.toBe(true);
    expect(send.mock.calls).toEqual([[capture], [capture], [capture]]);
});

it('stops after three attempts and surfaces the failure for manual retry', async () => {
    vi.useFakeTimers();
    const send = vi.fn().mockRejectedValue(new Error('Network interrupted'));
    const result = expect(retryStaffPhotoUpload(send, () => true)).rejects.toThrow('Network interrupted');
    await vi.runAllTimersAsync();
    await result;
    expect(send).toHaveBeenCalledTimes(3);
});

it('preserves a queued photo when the device loses its connection before the retry', async () => {
    vi.useFakeTimers();
    const send = vi.fn().mockRejectedValue(new Error('Network interrupted'));
    const canSync = vi.fn().mockReturnValueOnce(true).mockReturnValue(false);
    const result = retryStaffPhotoUpload(send, canSync);
    await vi.runAllTimersAsync();
    await expect(result).resolves.toBe(false);
    expect(send).toHaveBeenCalledTimes(1);
});

it('does not repeat an upload explicitly rejected by a camera rule', async () => {
    const send = vi.fn().mockRejectedValue(Object.assign(new Error('Staff Camera disabled'), { retryable: false }));
    await expect(retryStaffPhotoUpload(send, () => true)).rejects.toThrow('Staff Camera disabled');
    expect(send).toHaveBeenCalledTimes(1);
});
