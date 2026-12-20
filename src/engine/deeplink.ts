/**
 * Direktlinks in die Firmendaten, etwa aus einem Shop: „USt-IdNr. fehlt → hier eintragen“.
 *
 *   /_emdash/admin/plugins/firmendaten#feld=vat_id    öffnet Firma › Steuer, Feld in Sicht und mit Fokus
 *   /_emdash/admin/plugins/firmendaten#bereich=tax    öffnet Firma › Steuer am Abschnitt
 *   /_emdash/admin/plugins/firmendaten#feld=vat_status  öffnet die Rechtsform-Karte, Frage mit Fokus
 *
 * Erlaubt sind nur Schlüssel aus dem Register (Felder ohne `hidden`, Fragen der Rechtsform-Karte, Abschnitte,
 * Karten der Seite „Firma“).
 * Alles andere wird ignoriert. Aus dem Hash gelangt nichts ins DOM: verwendet wird nur der Schlüssel aus
 * dem Register, auf den der Wert passt.
 */
import { COMPANY_TABS, FIELDS, PROFILE_QUESTIONS, SECTIONS, tabOf, type CompanyTab, type FieldDef, type FieldKey, type Profile, type SectionKey } from "./register";

export const ADMIN_PATH = "/_emdash/admin/plugins/firmendaten";

export type DeepLink =
	| { kind: "field"; field: FieldKey; section: SectionKey; tab: CompanyTab }
	/** Frage der Rechtsform-Karte (über den Karten der Seite „Firma“) */
	| { kind: "profile"; question: keyof Profile }
	| { kind: "section"; section: SectionKey | null; tab: CompanyTab };

/** Längere Hashes sind nie ein gültiger Direktlink. */
const MAX_HASH = 120;

function isField(key: string): key is FieldKey {
	return Object.hasOwn(FIELDS, key) && !(FIELDS[key as FieldKey] as FieldDef).hidden;
}

function isQuestion(key: string): key is keyof Profile {
	return Object.hasOwn(PROFILE_QUESTIONS, key);
}

function isSection(key: string): key is SectionKey {
	return Object.hasOwn(SECTIONS, key);
}

function isTab(key: string): key is CompanyTab {
	return Object.hasOwn(COMPANY_TABS, key);
}

/** Hash (mit oder ohne „#“) lesen; null, wenn er kein gültiger Direktlink ist. */
export function parseDeepLink(hash: string | null | undefined): DeepLink | null {
	if (!hash) return null;
	const raw = hash.startsWith("#") ? hash.slice(1) : hash;
	if (!raw || raw.length > MAX_HASH) return null;
	let params: URLSearchParams;
	try {
		params = new URLSearchParams(raw);
	} catch {
		return null;
	}
	const feld = params.get("feld");
	if (feld !== null) {
		if (isQuestion(feld)) return { kind: "profile", question: feld };
		if (!isField(feld)) return null;
		const section = FIELDS[feld].section as SectionKey;
		return { kind: "field", field: feld, section, tab: tabOf(section) };
	}
	const bereich = params.get("bereich");
	if (bereich !== null) {
		if (isSection(bereich)) return { kind: "section", section: bereich, tab: tabOf(bereich) };
		if (isTab(bereich)) return { kind: "section", section: null, tab: bereich };
	}
	return null;
}

/** Feld aus dem Register, Frage der Rechtsform-Karte (etwa vat_status) oder Abschnitt bzw. Karte. */
export type AdminLinkTarget = { field: FieldKey | keyof Profile } | { section: SectionKey | CompanyTab };

/**
 * Link auf ein Feld oder einen Bereich der Firmendaten, für andere Plugins.
 * Wirft bei unbekannten Schlüsseln, damit Tippfehler im aufrufenden Plugin früh auffallen.
 */
export function firmendatenAdminLink(target: AdminLinkTarget, base: string = ADMIN_PATH): string {
	if ("field" in target) {
		if (!isField(target.field) && !isQuestion(target.field)) throw new Error(`Unbekanntes Firmendaten-Feld: ${String(target.field)}`);
		return `${base}#feld=${target.field}`;
	}
	if (!isSection(target.section) && !isTab(target.section)) throw new Error(`Unbekannter Firmendaten-Bereich: ${String(target.section)}`);
	return `${base}#bereich=${target.section}`;
}
