/**
 * Übergang für Rechtstexte aus der Zeit der Collection "stammdaten".
 *
 * Alte Texte nutzen Platzhalter ohne Präfix ({firma}, {strasse} …) und Bedingungen wie
 * [wenn:vertreten_durch]. Diese Datei bildet die alten Schlüssel auf die Firmendaten ab und
 * lässt dann die Engine des Plugins arbeiten (gleiche Regeln: nur Text, leere Absätze entfallen).
 *
 * Neue Texte schreiben {undt.key}; dafür reicht <FirmendatenText>. Einbinden über
 * `import { resolveLegacyPortableText } from "emdash-firmendaten/legacy"`, nur in Projekten, die vom
 * Baustein „stammdaten-recht“ kommen. Sobald alle Rechtstexte umgestellt sind, wird es nicht mehr gebraucht.
 */
import type { Firmendaten } from "./astro/data";
import { resolvePortableText } from "./engine/placeholders";

type Get = (key: string) => string;
const join = (sep: string, ...parts: string[]) => parts.filter(Boolean).join(sep);

/** Alter Schlüssel → Wert aus den Firmendaten. */
const LEGACY: Record<string, (get: Get) => string> = {
	firma: (g) => g("company_name"),
	name: (g) => g("company_name"),
	markenname: () => "",
	rechtsform: (g) => g("legal_form"),
	vertreten_durch: (g) => g("representatives") || g("owner_name"),
	strasse: (g) => g("street"),
	plz: (g) => g("postal_code"),
	ort: (g) => g("city"),
	land: (g) => g("country"),
	adresse: (g) => join(", ", g("street"), join(" ", g("postal_code"), g("city"))),
	telefon: (g) => g("phone"),
	email: (g) => g("email"),
	registergericht: (g) => g("register_court"),
	registernummer: (g) => g("register_number"),
	ust_id: (g) => g("vat_id"),
	wirtschafts_id: (g) => g("business_id"),
	berufsbezeichnung: (g) => g("job_title"),
	verleihungsstaat: (g) => g("job_title_country"),
	kammer: (g) => g("chamber_name"),
	berufsrecht: (g) => join(", ", g("prof_rules"), g("prof_rules_url")),
	aufsichtsbehoerde: (g) => g("authority_name"),
	inhalt_verantwortlich: (g) => join(", ", g("editorial_name"), g("editorial_address")),
	streitschlichtung: (g) => (g("vsbg_authority") ? "Bereit bzw. verpflichtet" : "Nicht bereit und nicht verpflichtet"),
	schlichtungsstelle: (g) => g("vsbg_authority"),
	dsb: (g) => join(", ", g("dpo_name"), g("dpo_email")),
	maps_url: (g) => g("maps_google"),
};

const LEGACY_TOKEN = /\{([a-z_]{2,30})\}/g;

type Span = { text?: unknown; [k: string]: unknown };
type Block = { _type?: string; children?: Span[]; [k: string]: unknown };

/** {firma} → {undt.firma}, nur für bekannte alte Schlüssel. Gibt eine Kopie zurück. */
function prefixLegacy(value: unknown): unknown {
	if (!Array.isArray(value)) return value;
	return value.map((raw) => {
		const block = raw as Block;
		if (!block || block._type !== "block" || !Array.isArray(block.children)) return raw;
		return {
			...block,
			children: block.children.map((c) =>
				typeof c.text === "string"
					? { ...c, text: c.text.replace(LEGACY_TOKEN, (m, key: string) => (Object.hasOwn(LEGACY, key) ? `{undt.${key}}` : m)) }
					: c,
			),
		};
	});
}

/** Portable Text mit alten und neuen Platzhaltern auflösen. */
export function resolveLegacyPortableText<T>(value: T, fd: Firmendaten): T {
	const get: Get = (key) => fd.get(key);
	const values: Record<string, string> = { ...fd.values };
	for (const [key, fn] of Object.entries(LEGACY)) {
		if (!Object.hasOwn(values, key)) values[key] = fn(get);
	}
	return resolvePortableText(prefixLegacy(value), values) as T;
}
