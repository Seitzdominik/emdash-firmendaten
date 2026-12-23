/**
 * Darstellung der Firmenfelder: Breite nach Inhalt, kurzer Hinweis unter dem Feld, Erklärung hinter dem Info-Button
 * und die Zusammenfassung eines Abschnitts. Nur Oberfläche; Regeln und Texte der Felder stehen in engine/register.ts.
 */
import { FIELD_KEYS, FIELDS, type FieldDef, type FieldKey, type SectionKey } from "../engine/register";

/** Breitenstufen in Zeichen (siehe .fd-w--* in styles.ts) */
export type FieldWidth = "xs" | "s" | "m" | "l" | "full";

const WIDTHS: Partial<Record<FieldKey, FieldWidth>> = {
	postal_code: "xs",
	bank_iban: "m",
	ch_vat_id: "m",
	city: "m",
	country: "m",
	state: "m",
	register_court: "m",
	register_court_2: "m",
	register_number: "s",
	register_number_2: "s",
	share_capital: "s",
	outstanding_contributions: "s",
	job_title: "m",
	job_title_country: "m",
	insurance_scope: "m",
};

export function fieldWidth(k: FieldKey): FieldWidth {
	const def = FIELDS[k] as FieldDef;
	if (WIDTHS[k]) return WIDTHS[k];
	if (def.type === "textarea" || def.type === "list") return "full";
	if (def.type === "tel") return "s";
	if (def.type === "email" || def.type === "select") return "m";
	if (def.max !== undefined && def.max <= 20) return "s";
	return "l";
}

/** Kurzer Satz zum Format, wo der Hilfetext im Register länger ist */
const HINTS: Partial<Record<FieldKey, string>> = {
	company_name: "Genau wie im Register, mit Rechtsformzusatz.",
	owner_name: "Vor- und Nachname.",
	country: "Leer lassen, wenn das Land nicht ausgegeben werden soll.",
	maps_google: "Leer: Suche nach Firma und Anschrift.",
	maps_apple: "Leer: Link zur Anschrift.",
	register_number_2: "Etwa HRB 123456.",
	representatives: "Eine Person pro Zeile, alle Vertretungsberechtigten.",
	vat_id: "Format DE123456789.",
	business_id: "Format DE123456789-00001.",
	tax_number: "Vom Finanzamt vergeben, etwa 12/345/67890.",
	eu_ku_id: "Format DE123456789EX.",
	ch_vat_id: "Format CHE-123.456.789 MWST.",
	ch_tax_rep: "Name und Anschrift, je Angabe eine Zeile.",
	prof_rules: "Eine Regelung pro Zeile.",
	editorial_name: "Eine natürliche Person.",
	vsbg_authority: "Name, Anschrift und Website der Stelle.",
};

/** Bis zu dieser Länge steht der Hilfetext direkt unter dem Feld */
const SHORT = 75;

export interface FieldTexts {
	/** Unter dem Feld */
	hint?: string;
	/** Hinter dem Info-Button: Erklärung und Rechtsgrundlage */
	info?: { help?: string; basis?: string };
}

export function fieldTexts(k: FieldKey): FieldTexts {
	const def = FIELDS[k] as FieldDef;
	const short = def.help !== undefined && def.help.length <= SHORT;
	const hint = HINTS[k] ?? (short ? def.help : undefined);
	const help = def.help !== hint ? def.help : undefined;
	return { hint, info: help || def.basis ? { help, basis: def.basis } : undefined };
}

/** IBAN gekürzt: Anfang und die letzten vier Stellen */
const shortIban = (v: string): string => {
	const c = v.replace(/\s/g, "");
	return c.length > 8 ? `${c.slice(0, 4)} … ${c.slice(-4)}` : v;
};

const PAGE_NAMES: Partial<Record<FieldKey, string>> = { page_imprint: "Impressum", page_privacy: "Datenschutz", page_terms: "AGB", page_accessibility: "Barrierefreiheit" };

/**
 * Was in einem Abschnitt steht, in einer Zeile für die Kopfzeile der Card. `value` liefert nur Angaben, die gerade
 * gelten, sonst einen leeren Text.
 */
export function sectionSummary(section: SectionKey, value: (k: FieldKey) => string): string {
	const v = (k: FieldKey) => value(k).trim();
	const line = (k: FieldKey) => v(k).split(/\r?\n/)[0]!.trim();
	const join = (parts: string[], sep = " · ") => parts.filter(Boolean).join(sep);
	const named = (label: string, k: FieldKey) => (v(k) ? `${label} ${v(k)}` : "");
	const text = ((): string => {
		switch (section) {
			case "identity":
				return v("company_name").includes(v("owner_name")) ? v("company_name") : join([v("company_name"), v("owner_name")]);
			case "address":
				return join([v("street"), join([v("postal_code"), v("city")], " "), v("country")], ", ");
			case "contact":
				return join([v("email"), v("phone")]);
			case "register":
				return join([v("register_court"), v("register_number")], " ");
			case "register2":
				return v("complementary_name");
			case "representation":
				return v("representatives")
					.split(/\r?\n/)
					.map((l) => l.trim())
					.filter(Boolean)
					.join(", ");
			case "capital":
				return join([v("share_capital"), named("Abwicklung:", "liquidator").replace(/\r?\n/g, ", ")]);
			case "tax":
				return join([named("USt-IdNr.", "vat_id"), named("W-IdNr.", "business_id"), named("Steuernummer", "tax_number"), v("small_business_note") ? "Kleinunternehmer" : "", named("MWST", "ch_vat_id")]);
			case "bank":
				return join([v("bank_iban") ? shortIban(v("bank_iban")) : "", v("bank_name")]);
			case "profession":
				return join([v("job_title"), v("specialist_title")]);
			case "chamber":
				return v("chamber_name");
			case "authority":
				return v("authority_name");
			case "insurance":
				return v("insurer_name");
			case "editorial":
				return v("editorial_name");
			case "vsbg":
				return line("vsbg_authority");
			case "privacy":
				return join([line("privacy_authority"), v("dpo_name")]);
			case "pages": {
				const linked = FIELD_KEYS.filter((k) => PAGE_NAMES[k] && v(k)).map((k) => PAGE_NAMES[k]!);
				return linked.length ? `${linked.join(", ")} verknüpft` : "";
			}
		}
	})();
	return text || "Noch leer";
}
