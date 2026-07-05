const RPO_BASE = 'https://api.statistics.sk/rpo/v1';

interface TimedValue<T> {
	value: T;
	validTo?: string;
}

interface RpoAddress {
	street?: string;
	regNumber?: number;
	buildingNumber?: string;
	postalCodes?: string[];
	municipality?: { value?: string };
	country?: { code?: string };
	validTo?: string;
}

interface RpoEntity {
	fullNames?: TimedValue<string>[];
	addresses?: RpoAddress[];
	legalForms?: TimedValue<{ value?: string }>[];
}

export interface IcoLookupResult {
	ico: string;
	name: string;
	street: string;
	zip: string;
	city: string;
	country: string;
	legalForm: string;
}

function current<T extends { validTo?: string }>(values: T[] | undefined): T | undefined {
	return values?.find((value) => !value.validTo) ?? values?.at(-1);
}

async function getJson<T>(url: string, fetcher: typeof fetch): Promise<T> {
	let response: Response;
	try {
		response = await fetcher(url, {
			headers: { accept: 'application/json' },
			signal: AbortSignal.timeout(5_000)
		});
	} catch (error) {
		throw new Error('Register is temporarily unavailable', { cause: error });
	}
	if (!response.ok) {
		if (response.status === 404) throw new Error('Company not found');
		throw new Error('Register is temporarily unavailable');
	}
	return (await response.json()) as T;
}

export async function lookupIco(ico: string, fetcher: typeof fetch = fetch): Promise<IcoLookupResult> {
	const normalized = ico.replace(/\s/g, '');
	if (!/^\d{8}$/.test(normalized)) throw new Error('IČO must contain exactly 8 digits');

	const search = await getJson<{ results?: { id: number }[] }>(
		`${RPO_BASE}/search?identifier=${encodeURIComponent(normalized)}`,
		fetcher
	);
	const id = search.results?.[0]?.id;
	if (!id) throw new Error('Company not found');
	const entity = await getJson<RpoEntity>(`${RPO_BASE}/entity/${id}`, fetcher);
	const address = current(entity.addresses);
	const name = current(entity.fullNames)?.value ?? '';
	const building = address?.buildingNumber || (address?.regNumber ? String(address.regNumber) : '');

	return {
		ico: normalized,
		name,
		street: [address?.street, building].filter(Boolean).join(' '),
		zip: address?.postalCodes?.[0] ?? '',
		city: address?.municipality?.value ?? '',
		country: address?.country?.code === '703' ? 'SK' : '',
		legalForm: current(entity.legalForms)?.value.value ?? ''
	};
}
