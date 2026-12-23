/**
 * Lesezugriff auf die Angaben mit Rechtsform-Logik (wie UNDT_Store und UNDT_Company_View).
 *
 * - get() liefert "" für Felder, die bei der aktuellen Rechtsform nicht gelten. So rutscht nach einem
 *   Rechtsformwechsel kein alter Wert durch; gespeichert bleibt er trotzdem (hin und zurück verliert nichts).
 * - Die Voreinstellung gilt nur für ein Feld, das nie gespeichert wurde. Ein bewusst geleertes Feld bleibt leer.
 * - Ein leeres Feld mit `derived` wird aus anderen Angaben gebildet (Kartenlinks).
 */
import { authorityFor, authorityText } from "./authorities";
import {
	applies,
	COMPANY_TABS,
	effectiveProfile,
	field,
	FIELD_KEYS,
	FIELDS,
	legalForm,
	tabOf,
	type CompanyTab,
	type FieldKey,
	type LegalForm,
	type Profile,
} from "./register";
import type { FirmendatenData } from "./schema";

export interface Store {
	readonly profile: Profile;
	readonly form: LegalForm;
	applies(key: string): boolean;
	get(key: string): string;
	has(key: string): boolean;
	lines(key: string): string[];
	addressParts(): string[];
}

export function createStore(data: FirmendatenData): Store {
	const profile = effectiveProfile(data.profile);
	const form = legalForm(profile.legal_form);
	const company = data.company as Record<string, string | undefined>;

	const appliesKey = (key: string): boolean => {
		const def = field(key);
		if (!def || !applies(def.when, profile)) return false;
		// Abhängiges Feld (Steuervertreter zur MWST-Nummer): gilt nur, solange das andere befüllt ist.
		return !def.requires || raw(def.requires).trim() !== "";
	};

	const raw = (key: string): string => {
		const def = field(key);
		if (!def || !appliesKey(key)) return "";
		const stored = company[key];
		return stored !== undefined ? stored : (def.default ?? "");
	};

	const store: Store = {
		profile,
		form,
		applies: appliesKey,
		get(key) {
			const value = raw(key);
			if (value.trim() === "" && field(key)?.derived === "maps") return mapsLink(key);
			return value;
		},
		has(key) {
			return store.get(key).trim() !== "";
		},
		lines(key) {
			return store
				.get(key)
				.split(/\r?\n/)
				.map((l) => l.trim())
				.filter(Boolean);
		},
		addressParts() {
			return [raw("company_name").trim(), raw("street").trim(), `${raw("postal_code")} ${raw("city")}`.trim()].filter(Boolean);
		},
	};

	function mapsLink(key: string): string {
		const street = raw("street").trim();
		const locality = `${raw("postal_code")} ${raw("city")}`.trim();
		if (!street || !locality) return "";
		let address = `${street}, ${locality}`;
		const country = raw("country").trim();
		const name = raw("company_name").trim();
		if (country) address += `, ${country}`;
		if (key === "maps_apple") {
			const q = new URLSearchParams({ address });
			if (name) q.set("q", name);
			return `https://maps.apple.com/?${q.toString().replace(/\+/g, "%20")}`;
		}
		const q = new URLSearchParams({ api: "1", query: name ? `${name}, ${address}` : address });
		return `https://www.google.com/maps/search/?${q.toString().replace(/\+/g, "%20")}`;
	}

	return store;
}

// ------------------------------------------------------------------ Zustand der Seite „Firma“

export interface TabState {
	visible: boolean;
	label: string;
	count: number;
}

/**
 * Pflichtangaben, die gerade gelten, und welche davon fehlen. Einzige Quelle für jede Zahl dazu (Prüfung, Übersicht,
 * Kopfzeile, Menü, Tabs, Einrichtung).
 *
 * `phone` steht für den zweiten Kommunikationsweg neben der E-Mail-Adresse (§ 5 Abs. 1 Nr. 2 DDG): Telefon oder
 * ersatzweise ein Kontaktformular.
 */
export function requiredFields(s: Store): { all: FieldKey[]; missing: FieldKey[] } {
	const all = FIELD_KEYS.filter((k) => s.applies(k) && (k === "phone" || field(k)?.required));
	return { all, missing: all.filter((k) => !s.has(k) && !(k === "phone" && s.has("contact_form_url"))) };
}

export interface CompanyState {
	applies: Record<FieldKey, boolean>;
	/** Anzahl der Pflichtangaben, die gerade gelten */
	required: number;
	missing: FieldKey[];
	tabs: Record<CompanyTab, TabState>;
	title: string;
	summary: string;
}

/** Was für die aktuelle Rechtsform gilt: Felder, Karten, Zähler, Titel (wie UNDT_Company_View::state). */
export function companyState(data: FirmendatenData): CompanyState {
	const s = createStore(data);
	const applied = {} as Record<FieldKey, boolean>;
	const required = requiredFields(s);
	const tabs = {} as Record<CompanyTab, TabState>;

	for (const tab of Object.keys(COMPANY_TABS) as CompanyTab[]) tabs[tab] = { visible: false, label: COMPANY_TABS[tab].label, count: 0 };
	const registerish = new Set<CompanyTab>();

	for (const key of FIELD_KEYS) {
		const def = FIELDS[key];
		const on = s.applies(key);
		applied[key] = on;
		if (!on) continue;
		const tab = tabOf(def.section);
		tabs[tab].visible = true;
		if (tab === "tax" && def.section !== "tax") registerish.add(tab);
	}
	for (const key of required.missing) tabs[tabOf(FIELDS[key].section)].count++;
	// Mit Register oder Vertretung heißt die Karte „Register & Steuer“.
	if (registerish.has("tax")) tabs.tax.label = "Register & Steuer";

	return { applies: applied, required: required.all.length, missing: required.missing, tabs, title: s.form.label, summary: summary(s.profile) };
}

export function summary(profile: Profile): string {
	const parts: string[] = [];
	if (profile.is_regulated) parts.push(profile.is_medical ? "Heilberuf" : "Reglementierter Beruf");
	if (profile.needs_authority) parts.push("erlaubnispflichtig");
	if (profile.has_editorial) parts.push("redaktionelle Inhalte");
	if (profile.sells_to_consumers) parts.push("Verträge mit Verbrauchern");
	if (profile.vat_status === "small_business") parts.push("Kleinunternehmer nach § 19 UStG");
	if (profile.vat_status === "standard") parts.push("umsatzsteuerpflichtig");
	return parts.length ? parts.join(" · ") : "Keine besonderen Angaben";
}

export interface Suggestion {
	value: string;
	label: string;
}

/** Vorschläge, die ein Klick in ein leeres Feld übernimmt. */
export function suggestions(data: FirmendatenData): Partial<Record<FieldKey, Suggestion>> {
	const s = createStore(data);
	const out: Partial<Record<FieldKey, Suggestion>> = {};
	const owner = s.get("owner_name").trim();
	if (owner && s.applies("editorial_name") && !s.has("editorial_name")) {
		out.editorial_name = { value: owner, label: `Inhaber übernehmen: ${owner}` };
	}
	const state = s.get("state");
	const authority = authorityFor(state);
	if (authority && !s.has("privacy_authority")) {
		out.privacy_authority = { value: authorityText(state), label: `Übernehmen: ${authority.name}` };
	}
	return out;
}
