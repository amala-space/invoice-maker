import { describe, expect, it } from 'vitest';
import { desktopApi } from './preload-runtime';

describe('desktop preload API', () => {
	it('is frozen and exposes no privileged capabilities', () => {
		expect(desktopApi).toEqual({});
		expect(Object.isFrozen(desktopApi)).toBe(true);
		expect('process' in desktopApi).toBe(false);
		expect('require' in desktopApi).toBe(false);
	});
});
