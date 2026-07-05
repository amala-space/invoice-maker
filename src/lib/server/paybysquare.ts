import { CurrencyCode, encode, PaymentOptions } from 'bysquare/pay';
import QRCode from 'qrcode';

export interface PayBySquareInput {
	iban: string;
	amountCents: number;
	currency: string;
	variableSymbol: string;
	note: string;
	beneficiaryName: string;
	dueDate?: string;
}

export interface PayBySquareResult {
	payload: string;
	qrDataUri: string;
}

export async function createPayBySquare(input: PayBySquareInput): Promise<PayBySquareResult> {
	if (!input.iban.trim()) throw new Error('IBAN is required');
	if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
		throw new Error('Amount must be a positive number of cents');
	}
	if (input.currency !== CurrencyCode.EUR) throw new Error('Only EUR payments are supported');

	const payload = encode({
		payments: [
			{
				type: PaymentOptions.PaymentOrder,
				amount: input.amountCents / 100,
				currencyCode: CurrencyCode.EUR,
				variableSymbol: input.variableSymbol,
				paymentNote: input.note,
				paymentDueDate: input.dueDate?.replaceAll('-', ''),
				beneficiary: { name: input.beneficiaryName },
				bankAccounts: [{ iban: input.iban.replace(/\s/g, '') }]
			}
		]
	});
	const qrDataUri = await QRCode.toDataURL(payload, { errorCorrectionLevel: 'M', margin: 1, width: 320 });
	return { payload, qrDataUri };
}
