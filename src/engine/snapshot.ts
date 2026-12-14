/**
 * Öffentlicher Schnappschuss: wird beim Speichern einmal berechnet und in ctx.settings "public" abgelegt.
 * Website, Hook und Blöcke lesen nur diesen einen Wert; pro Seitenaufruf wird nichts mehr gerechnet.
 *
 * Enthält nur, was öffentlich ist und bei der Rechtsform gilt: Platzhalterwerte, Rohwerte für Komponenten,
 * das fertige Impressum als Struktur (kein HTML), Datenschutz-Bausteine, Footer und JSON-LD.
 */
import { FIELD_KEYS, FIELDS, isPublic, registerLabel, type FieldDef } from "./register";
import type { FirmendatenData } from "./schema";
import { buildContent, faqEntities, orgExtras, type ContentSnapshot } from "./content";
import { buildSeller, type InvoiceSeller } from "./seller";
import { createStore, type Store } from "./store";

/**
 * Version des Formats. Neue Schlüssel kommen optional hinzu (ältere Stände bleiben lesbar);
 * erhöht wird nur, wenn sich Bestehendes ändert.
 */
export const SNAPSHOT_VERSION = 3;

/** Ein Stück Text oder ein Link. Links sind beim Bauen geprüft (tel:, mailto:, http(s), Pfad). */
export type Inline = string | { href: string; text: string };
export type Line = Inline[];
export type Block =
	| { t: "h"; text: string }
	| { t: "address"; lines: Line[] }
	| { t: "p"; lines: Line[]; address?: true }
	| { t: "dl"; rows: { label: string; lines: Line[] }[] }
	| { t: "ul"; items: string[] };

export interface Section {
	title: string;
	body: Block[];
}

export interface PublicSnapshot {
	v: typeof SNAPSHOT_VERSION;
	/** Flache Werte für Platzhalter {undt.key}; jeder öffentliche Schlüssel ist enthalten, auch leer. */
	values: Record<string, string>;
	/** Rohwerte (mehrzeilig) der geltenden öffentlichen Felder, für eigene Komponenten. */
	fields: Record<string, string>;
	imprint: Block[];
	privacy: { controller: Section | null; dpo: Section | null; authority: Section | null };
	footer: { address: string; company: string; legal: { key: string; label: string; href: string }[] };
	/** JSON-LD ohne Ursprung; @id und url ergänzt der Hook mit der aktuellen Domain. */
	org: Record<string, unknown> | null;
	/** FAQPage-Einträge (leer, wenn die Auszeichnung aus ist) */
	faqLd: Record<string, unknown>[];
	/** Inhaltsbereiche (Öffnungszeiten, Preise, Social, FAQ, Banner) */
	content: ContentSnapshot;
	/** Verkäuferangaben für Rechnungen (seit 0.2.0; fehlt in Ständen, die 0.1.x gespeichert hat). */
	seller?: InvoiceSeller;
	updatedAt: string;
}

const SAFE_HREF = /^(https?:\/\/|mailto:|tel:|\/(?!\/))/i;

function link(href: string, text: string): Inline {
	return SAFE_HREF.test(href) ? { href, text } : text;
}

export function telHref(number: string): string {
	const digits = number.replace(/[^0-9+]/g, "");
	return digits ? `tel:${digits}` : "";
}

function telLine(number: string): Line {
	const href = telHref(number);
	return [href ? link(href, number) : number];
}

function emailLine(email: string): Line {
	return [link(`mailto:${email}`, email)];
}

function urlLine(url: string): Line {
	return [link(url, url)];
}

function textLines(value: string): Line[] {
	return value
		.split("\n")
		.map((l) => l.trim())
		.filter(Boolean)
		.map((l) => [l]);
}

function dl(rows: [string, Line[]][]): Block | null {
	const kept = rows.filter(([, lines]) => lines.some((l) => l.some((i) => (typeof i === "string" ? i.trim() : i.text) !== "")));
	return kept.length ? { t: "dl", rows: kept.map(([label, lines]) => ({ label, lines })) } : null;
}

function val(s: Store, key: string): Line[] {
	return s.has(key) ? [[s.get(key).trim()]] : [];
}

/** Anschrift als Zeilen (wie UNDT_Render::postal_address). */
export function postalLines(s: Store, withName = true): Line[] {
	const parts: string[] = [];
	if (withName) {
		if (s.has("company_name")) parts.push(s.get("company_name"));
		if (s.has("owner_name")) parts.push(s.get("owner_name"));
	}
	if (s.has("address_addition")) parts.push(s.get("address_addition"));
	if (s.has("street")) parts.push(s.get("street"));
	const locality = `${s.get("postal_code")} ${s.get("city")}`.trim();
	if (locality) parts.push(locality);
	if (s.has("country")) parts.push(s.get("country"));
	return parts.map((p) => [p.trim()]);
}

/** Das vollständige Impressum als Struktur (wie UNDT_Render::imprint). */
export function buildImprint(s: Store): Block[] {
	const out: Block[] = [];
	const push = (...blocks: (Block | null)[]) => {
		for (const b of blocks) if (b) out.push(b);
	};
	const h = (text: string): Block => ({ t: "h", text });

	// 1. Anbieterkennzeichnung
	const address = postalLines(s);
	if (address.length) push(h("Angaben gemäß § 5 DDG"), { t: "address", lines: address });

	// 2. Vertretung
	const reps = s.lines("representatives");
	if (reps.length) push(h("Vertreten durch"), { t: "p", lines: reps.map((r) => [r]) });
	if (s.has("board_chair")) push(h("Vorsitzender des Aufsichtsrats"), { t: "p", lines: val(s, "board_chair") });

	// 3. Kontakt
	const contact = dl([
		["Telefon", s.has("phone") ? [telLine(s.get("phone"))] : []],
		["Telefax", val(s, "fax")],
		["E-Mail", s.has("email") ? [emailLine(s.get("email"))] : []],
		["Kontaktformular", s.has("contact_form_url") ? [urlLine(s.get("contact_form_url"))] : []],
	]);
	if (contact) push(h("Kontakt"), contact);

	// 4. Registereintrag
	if (s.has("register_number")) {
		const label = registerLabel(s.form.register);
		push(
			h("Registereintrag"),
			dl([
				["Register", label ? [[label]] : []],
				["Registergericht", val(s, "register_court")],
				["Registernummer", val(s, "register_number")],
			]),
		);
	}

	// 4b. Zweiter Registereintrag, etwa die Komplementär-GmbH
	if (s.has("register_number_2")) {
		const label = registerLabel(s.form.second);
		push(
			h("Persönlich haftende Gesellschafterin"),
			dl([
				["Firma", val(s, "complementary_name")],
				["Register", label ? [[label]] : []],
				["Registergericht", val(s, "register_court_2")],
				["Registernummer", val(s, "register_number_2")],
			]),
		);
	}

	// 5. Kapital
	const capital = dl([
		["Stammkapital", val(s, "share_capital")],
		["Ausstehende Einlagen", val(s, "outstanding_contributions")],
	]);
	if (capital) push(h("Kapital der Gesellschaft"), capital);

	// 6. Abwicklung
	const liquidators = s.lines("liquidator");
	if (liquidators.length) {
		push(h("Abwicklung"), { t: "p", lines: [["Die Gesellschaft befindet sich in Liquidation."]] }, { t: "p", lines: liquidators.map((l) => [l]) });
	}

	// 7. Steuerliche Angaben
	const tax = dl([
		["Umsatzsteuer-Identifikationsnummer", val(s, "vat_id")],
		["Wirtschafts-Identifikationsnummer", val(s, "business_id")],
	]);
	if (tax) push(h("Steuerliche Angaben"), tax);
	if (s.has("small_business_note")) push({ t: "p", lines: textLines(s.get("small_business_note")) });

	// 8. Aufsichtsbehörde (kein address-Element: das steht für den Anbieter selbst)
	if (s.has("authority_name")) {
		push(h("Zuständige Aufsichtsbehörde"));
		if (s.has("permit_note")) push({ t: "p", lines: val(s, "permit_note") });
		push({ t: "p", address: true, lines: [[s.get("authority_name")], ...textLines(s.get("authority_address"))] });
		if (s.has("authority_url")) push({ t: "p", lines: [urlLine(s.get("authority_url"))] });
	}

	// 9. Reglementierter Beruf
	if (s.has("job_title")) {
		const chamber: Line[] = s.has("chamber_name")
			? [[s.get("chamber_name")], ...textLines(s.get("chamber_address")), ...(s.has("chamber_url") ? [urlLine(s.get("chamber_url"))] : [])]
			: [];
		push(
			h("Berufsbezeichnung und berufsrechtliche Regelungen"),
			dl([
				["Berufsbezeichnung", val(s, "job_title")],
				["Verliehen in", val(s, "job_title_country")],
				["Facharztbezeichnung", val(s, "specialist_title")],
				["Zuständige Kammer", chamber],
				["Kassenärztliche Vereinigung", val(s, "kv_name")],
				["Ärztliche Leitung", val(s, "medical_director")],
			]),
		);
		const rules = s.lines("prof_rules");
		if (rules.length) push({ t: "p", lines: [["Es gelten die folgenden berufsrechtlichen Regelungen:"]] }, { t: "ul", items: rules });
		if (s.has("prof_rules_url")) {
			const url = s.get("prof_rules_url");
			push({ t: "p", lines: [["Die Regelungen sind einsehbar unter ", link(url, url)]] });
		}
	}

	// 10. Berufshaftpflichtversicherung
	if (s.has("insurer_name")) {
		push(
			h("Berufshaftpflichtversicherung"),
			dl([
				["Versicherer", val(s, "insurer_name")],
				["Anschrift", textLines(s.get("insurer_address"))],
				["Räumlicher Geltungsbereich", val(s, "insurance_scope")],
			]),
		);
	}

	// 11. Redaktionelle Verantwortung
	if (s.has("editorial_name")) {
		const where = s.has("editorial_address") ? textLines(s.get("editorial_address")) : postalLines(s, false);
		push(h("Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV"), { t: "address", lines: [[s.get("editorial_name")], ...where] });
	}

	// 12. Verbraucherstreitbeilegung. Bewusst ohne Verweis auf die OS-Plattform der EU (seit 20.07.2025 abgeschaltet).
	const p = s.profile;
	if (p.sells_to_consumers && !(p.vsbg_exempt && p.vsbg_participation === "no")) {
		const text = {
			obliged: "Wir sind gesetzlich verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.",
			voluntary: "Wir sind bereit, an einem Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.",
			no: "Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.",
		}[p.vsbg_participation];
		push(h("Verbraucherstreitbeilegung"), { t: "p", lines: [[text]] });
		if (s.has("vsbg_authority")) push({ t: "p", address: true, lines: textLines(s.get("vsbg_authority")) });
	}

	return out;
}

/** Datenbausteine für die Datenschutzerklärung (kein Volltext, wie UNDT_Render::privacy_block). */
export function buildPrivacy(s: Store): PublicSnapshot["privacy"] {
	const address = postalLines(s);
	const contact = dl([
		["Telefon", s.has("phone") ? [telLine(s.get("phone"))] : []],
		["E-Mail", s.has("email") ? [emailLine(s.get("email"))] : []],
	]);
	const controller: Section | null = address.length
		? { title: "Verantwortlicher im Sinne der DSGVO", body: [{ t: "address", lines: address }, ...(contact ? [contact] : [])] }
		: null;

	const dpo: Section | null =
		s.has("dpo_name") || s.has("dpo_email")
			? {
					title: "Datenschutzbeauftragter",
					body: [
						{
							t: "address",
							lines: [
								...(s.has("dpo_name") ? [[s.get("dpo_name")]] : []),
								...textLines(s.get("dpo_address")),
								...(s.has("dpo_email") ? [emailLine(s.get("dpo_email"))] : []),
							],
						},
					],
				}
			: null;

	// Die Behörde ist nicht der Verantwortliche, deshalb kein address-Element.
	const authority: Section | null = s.has("privacy_authority")
		? { title: "Zuständige Aufsichtsbehörde", body: [{ t: "p", address: true, lines: textLines(s.get("privacy_authority")) }] }
		: null;

	return { controller, dpo, authority };
}

const LEGAL_PAGES = [
	["page_imprint", "Impressum"],
	["page_privacy", "Datenschutz"],
	["page_terms", "AGB"],
	["page_accessibility", "Barrierefreiheit"],
] as const;

/** Ländernamen → ISO-Code für schema.org (leer = Inland). */
export function countryCode(value: string): string {
	const v = value.trim();
	if (!v) return "DE";
	if (/^[A-Za-z]{2}$/.test(v)) return v.toUpperCase();
	const map: Record<string, string> = {
		deutschland: "DE",
		germany: "DE",
		österreich: "AT",
		oesterreich: "AT",
		austria: "AT",
		schweiz: "CH",
		switzerland: "CH",
		suisse: "CH",
		luxemburg: "LU",
		luxembourg: "LU",
		belgien: "BE",
		niederlande: "NL",
	};
	return map[v.toLowerCase()] ?? v;
}

function placeholderValue(s: Store, def: FieldDef, key: string): string {
	if (def.type === "list" || def.type === "textarea") return s.lines(key).join(", ");
	return s.get(key).trim();
}

export function buildSnapshot(data: FirmendatenData, now = new Date(), locale = "de"): PublicSnapshot {
	const s = createStore(data);
	const values: Record<string, string> = {};
	const fields: Record<string, string> = {};

	for (const key of FIELD_KEYS) {
		const def: FieldDef = FIELDS[key];
		if (!isPublic(def)) continue;
		values[key] = placeholderValue(s, def, key);
		if (s.has(key)) fields[key] = s.get(key);
		if (def.type === "tel") values[`${key}_link`] = s.has(key) ? telHref(s.get(key)) : "";
		if (def.type === "email") values[`${key}_link`] = s.has(key) ? `mailto:${s.get(key).trim()}` : "";
	}
	values.address = s.addressParts().join(" · ");
	values.legal_form = s.form.label;

	const legal = LEGAL_PAGES.filter(([key]) => s.has(key)).map(([key, label]) => ({ key, label, href: s.get(key).trim() }));

	let org: Record<string, unknown> | null = null;
	const extras = orgExtras(data, s);
	if (s.has("company_name") && extras) {
		org = clean({
			"@type": extras.type,
			name: s.get("company_name"),
			address:
				s.has("street") || s.has("city")
					? clean({
							"@type": "PostalAddress",
							streetAddress: s.get("street"),
							postalCode: s.get("postal_code"),
							addressLocality: s.get("city"),
							addressCountry: countryCode(s.get("country")),
						})
					: undefined,
			email: s.get("email"),
			telephone: s.get("phone"),
			faxNumber: s.get("fax"),
			vatID: s.get("vat_id"),
			...extras.extra,
		});
	}
	const content = buildContent(data, s, locale);

	return {
		v: SNAPSHOT_VERSION,
		values,
		fields,
		imprint: buildImprint(s),
		privacy: buildPrivacy(s),
		footer: { address: values.address ?? "", company: s.get("company_name").trim(), legal },
		org,
		faqLd: content.faq?.schemaPage ? faqEntities(content.faq) : [],
		content,
		seller: buildSeller(s, countryCode),
		updatedAt: now.toISOString(),
	};
}

function clean(o: Record<string, unknown>): Record<string, unknown> {
	return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ""));
}
