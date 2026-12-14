/**
 * Prüfungen mit Normalisierung für Steuernummer, IBAN und BIC.
 * Gespeichert wird die normalisierte Form (IBAN in Vierergruppen, BIC in Großbuchstaben ohne Leerzeichen).
 */

/** IBAN-Längen im SEPA-Raum; andere Länder: 15 bis 34 Zeichen. */
const IBAN_LENGTH: Record<string, number> = {
	AD: 24, AT: 20, BE: 16, BG: 22, CH: 21, CY: 28, CZ: 24, DE: 22, DK: 18, EE: 20, ES: 24, FI: 18, FR: 27, GB: 22, GI: 23,
	GR: 27, HR: 21, HU: 28, IE: 22, IS: 26, IT: 27, LI: 21, LT: 20, LU: 20, LV: 21, MC: 27, MT: 31, NL: 18, NO: 15, PL: 28,
	PT: 25, RO: 24, SE: 24, SI: 19, SK: 24, SM: 27, VA: 22,
};

/** Ohne Leerzeichen, Bindestriche und Punkte, in Großbuchstaben. */
export function compactIban(value: string): string {
	return value.replace(/[\s.-]/g, "").toUpperCase();
}

/** Prüfziffer nach ISO 13616 (Modulo 97). */
export function isValidIban(value: string): boolean {
	const iban = compactIban(value);
	if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
	const expected = IBAN_LENGTH[iban.slice(0, 2)];
	if (expected !== undefined && iban.length !== expected) return false;
	const rearranged = iban.slice(4) + iban.slice(0, 4);
	let rest = 0;
	for (const ch of rearranged) {
		const code = ch.charCodeAt(0);
		const digits = code >= 65 ? String(code - 55) : ch;
		for (const d of digits) rest = (rest * 10 + (d.charCodeAt(0) - 48)) % 97;
	}
	return rest === 1;
}

/** Vierergruppen, wie auf Rechnungen üblich: DE89 3704 0044 0532 0130 00 */
export function formatIban(value: string): string {
	return compactIban(value).replace(/(.{4})(?=.)/g, "$1 ");
}

export function compactBic(value: string): string {
	return value.replace(/\s/g, "").toUpperCase();
}

/** 4 Buchstaben Bank, 2 Buchstaben Land, 2 Zeichen Ort, optional 3 Zeichen Filiale. */
export function isValidBic(value: string): boolean {
	return /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(compactBic(value));
}

/** Land der IBAN bzw. BIC, für den Abgleich (leer, wenn nicht erkennbar). */
export function ibanCountry(value: string): string {
	const iban = compactIban(value);
	return /^[A-Z]{2}/.test(iban) ? iban.slice(0, 2) : "";
}

export function bicCountry(value: string): string {
	const bic = compactBic(value);
	return bic.length >= 6 ? bic.slice(4, 6) : "";
}

/** Mehrfache Leerzeichen zusammenfassen, Ränder entfernen. */
export function compactTaxNumber(value: string): string {
	return value.replace(/\s+/g, " ").trim();
}

/**
 * Steuernummer: Ziffern mit Schrägstrich, Leerzeichen oder Bindestrich.
 * Länderformat (10 bzw. 11 Ziffern, etwa 12/345/67890 oder 123/456/78901), bundeseinheitlich (13 Ziffern)
 * oder österreichisch (9 Ziffern, 12 345/6789). Keine Buchstaben: eine USt-IdNr. gehört in ihr eigenes Feld.
 */
export function isValidTaxNumber(value: string): boolean {
	const v = compactTaxNumber(value);
	if (!/^[0-9](?:[0-9]|[ /-](?=[0-9]))*$/.test(v)) return false;
	const digits = v.replace(/[^0-9]/g, "").length;
	return digits >= 9 && digits <= 13;
}
