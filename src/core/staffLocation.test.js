import { expect, it, vi } from 'vitest';
import { isRecentStaffFix, requestStaffFix, staffLocationIssue } from './staffLocation';

const position = (timestamp = Date.now()) => ({ coords: { latitude: 28.98, longitude: 77.7, accuracy: 10 }, timestamp });

it('uses a recent device fix without asking the GPS provider to start fresh', async () => {
    const getCurrentPosition = vi.fn(success => success(position()));
    const result = await requestStaffFix({ getCurrentPosition });
    expect(result.fix).toMatchObject({ latitude: 28.98, longitude: 77.7, accuracy: 10 });
    expect(getCurrentPosition.mock.calls[0][2]).toMatchObject({ maximumAge: 15000, timeout: 0 });
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
});

it('allows a slow fresh GPS fix and uses a longer fallback if it times out', async () => {
    const getCurrentPosition = vi.fn()
        .mockImplementationOnce((_, error) => error({ code: 3 }))
        .mockImplementationOnce((_, error) => error({ code: 3 }))
        .mockImplementationOnce(success => success(position()));
    const result = await requestStaffFix({ getCurrentPosition });
    expect(result.fix.accuracy).toBe(10);
    expect(getCurrentPosition.mock.calls.slice(1).map(call => call[2])).toEqual([
        { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 },
        { enableHighAccuracy: false, maximumAge: 10000, timeout: 8000 },
    ]);
});

it('reports a denied permission separately and avoids asking again in that request', async () => {
    const getCurrentPosition = vi.fn((_, error) => error({ code: 1 }));
    await expect(requestStaffFix({ getCurrentPosition })).resolves.toEqual({ issue: 'permission' });
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(staffLocationIssue({ code: 3 })).toBe('timeout');
    expect(staffLocationIssue({ code: 2 })).toBe('unavailable');
});

it('does not treat an old location or invalid coordinates as a fresh GPS fix', async () => {
    const stale = position(Date.now() - 31000);
    const getCurrentPosition = vi.fn(success => success(stale));
    await expect(requestStaffFix({ getCurrentPosition })).resolves.toEqual({ issue: 'stale' });
    expect(isRecentStaffFix({ latitude: 101, longitude: 77, fixedAt: Date.now() })).toBe(false);
});
