import { describe, expect, it, vi } from 'vitest';
import { createDesktopApi, UPDATE_CHECK_CHANNEL } from './preload-runtime';

describe('desktop preload API', () => {
	it('is frozen and exposes no privileged capabilities beyond the update check', () => {
		const api = createDesktopApi(async () => ({}));
		expect(Object.keys(api)).toEqual(['checkForUpdates']);
		expect(Object.isFrozen(api)).toBe(true);
		expect('process' in api).toBe(false);
		expect('require' in api).toBe(false);
		expect('invoke' in api).toBe(false);
	});

	it('invokes only the update channel and passes no renderer-supplied arguments', async () => {
		const invoke = vi.fn().mockResolvedValue({ currentVersion: '0.1.1', state: 'up-to-date' });
		const api = createDesktopApi(invoke);

		await expect(api.checkForUpdates()).resolves.toEqual({ currentVersion: '0.1.1', state: 'up-to-date' });
		expect(invoke).toHaveBeenCalledWith(UPDATE_CHECK_CHANNEL);
		expect(invoke.mock.calls[0]).toHaveLength(1);
	});
});
