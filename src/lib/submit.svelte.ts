import type { SubmitFunction } from '@sveltejs/kit';

/**
 * For `use:enhance`: a rejected form keeps what the user typed, and a second click while the
 * first request is running is ignored, so one invoice or payment is never recorded twice.
 * Unbound inputs in such forms need `defaultValue`/`defaultChecked`: with `value={…}` any
 * re-render writes the original value back over what the user typed.
 */
export function createSubmit() {
	let busy = $state(false);
	const enhance: SubmitFunction = ({ cancel }) => {
		if (busy) return cancel();
		busy = true;
		return async ({ update }) => {
			try {
				await update({ reset: false });
			} finally {
				busy = false;
			}
		};
	};
	return {
		get busy() {
			return busy;
		},
		enhance
	};
}
