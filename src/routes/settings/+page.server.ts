import { fail } from '@sveltejs/kit';
import {
	getCompany,
	getInvoiceDefaults,
	getQuoteDefaults,
	saveCompany,
	saveInvoiceDefaults,
	saveQuoteDefaults
} from '$lib/server/repos/settings';
import { isValidIban, normalizeIban } from '$lib/domain/iban';
import { parseSequenceStart } from '$lib/domain/numbering';
import { todayISO } from '$lib/server/db';
import { checkbox, numberValue, text, vatMode } from '$lib/server/forms';
import { APP_VERSION } from '$lib/server/version';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	company: getCompany(),
	defaults: getInvoiceDefaults(),
	quoteDefaults: getQuoteDefaults(),
	appVersion: APP_VERSION
});

export const actions: Actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const name = text(data, 'name');
		if (!name) return fail(400, { message: 'Názov firmy je povinný.' });
		// An invalid IBAN silently kills the PAY by square QR at print time, so reject it here.
		const iban = normalizeIban(text(data, 'iban'));
		if (iban && !isValidIban(iban)) {
			return fail(400, { message: `IBAN „${iban}“ nie je platný. Skontrolujte dĺžku a kontrolné číslice.` });
		}
		const numberingScheme = text(data, 'numberingScheme') || 'YYYY####';
		const numberingStart = text(data, 'numberingStart');
		const year = Number(todayISO().slice(0, 4));
		if (numberingStart && parseSequenceStart(numberingScheme, year, numberingStart) === null) {
			return fail(400, {
				message: `Začiatok číslovania „${numberingStart}“ nesedí so schémou „${numberingScheme}“ pre rok ${year}.`
			});
		}
		// Both halves of the form are validated before either is written, so a rejected save changes nothing.
		saveCompany({
			name,
			ico: text(data, 'ico'),
			dic: text(data, 'dic'),
			icDph: text(data, 'icDph'),
			street: text(data, 'street'),
			city: text(data, 'city'),
			zip: text(data, 'zip'),
			country: text(data, 'country') || 'SK',
			email: text(data, 'email'),
			phone: text(data, 'phone'),
			iban,
			bic: text(data, 'bic'),
			register: text(data, 'register'),
			vatMode: vatMode(data)
		});
		saveInvoiceDefaults({
			numberingScheme,
			numberingStart,
			dueDays: numberValue(data, 'dueDays', 14),
			currency: text(data, 'currency') || 'EUR',
			defaultVatRate: numberValue(data, 'defaultVatRate', 23),
			defaultNote: text(data, 'defaultNote'),
			defaultUnit: text(data, 'defaultUnit') || 'ks',
			showBranding: checkbox(data, 'showBranding')
		});
		saveQuoteDefaults({
			numberingScheme: text(data, 'quoteNumberingScheme') || 'CP-YYYY/###',
			validityDays: numberValue(data, 'quoteValidityDays', 14)
		});
		return { success: true };
	}
};
