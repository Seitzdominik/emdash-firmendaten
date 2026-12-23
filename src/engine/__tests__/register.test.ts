/**
 * Fälle aus dem WP-Plugin (dev/tests/test-stammdaten.php, test-firma.php), auf EmDash übertragen.
 */
import { describe, expect, it } from "vitest";
import { audit, auditCounts } from "../audit";
import { authorityText, AUTHORITIES } from "../authorities";
import { blocksToHtml } from "../html";
import { EDITOR_FIELDS, field, FIELDS, LEGAL_FORMS, PROFILE_DEFAULTS, PROFILE_QUESTIONS, STATES, type Profile } from "../register";
import { emptyData, migrate, validateData, validatePatch, type FirmendatenData } from "../schema";
import { buildSnapshot } from "../snapshot";
import { companyState, createStore, suggestions } from "../store";

function seed(profile: Partial<Profile>, company: Record<string, string>): FirmendatenData {
	const result = validateData({ schemaVersion: 2, profile: { ...PROFILE_DEFAULTS, ...profile }, company });
	if (!result.ok) throw new Error(JSON.stringify(result.issues));
	return result.data;
}

const count = (haystack: string, needle: string) => haystack.split(needle).length - 1;

describe("Impressum: GmbH & Co. KG mit zwei Registereinträgen", () => {
	const data = seed(
		{ legal_form: "gmbhcokg", sells_to_consumers: true, vsbg_participation: "no", vat_status: "standard" },
		{
			company_name: "Muster Handels GmbH & Co. KG",
			street: "Musterstraße 1",
			postal_code: "12345",
			city: "Musterstadt",
			email: "info@example.test",
			phone: "+49 30 1234567",
			register_court: "Amtsgericht Musterstadt",
			register_number: "HRA 1234",
			complementary_name: "Muster Verwaltungs GmbH",
			register_court_2: "Amtsgericht Musterstadt",
			register_number_2: "HRB 5678",
			representatives: "Erika Mustermann\nMax Mustermann",
			vat_id: "DE123456789",
			owner_name: "Sollte verschwinden",
		},
	);
	const html = blocksToHtml(buildSnapshot(data).imprint, 2);

	it("nennt beide Registereinträge mit abgeleiteter Registerart", () => {
		expect(html).toContain("HRA 1234");
		expect(html).toContain("HRB 5678");
		expect(html).toContain("Handelsregister A");
		expect(html).toContain("Handelsregister B");
	});
	it("nennt beide Vertretungsberechtigten", () => expect(html).toContain("Erika Mustermann<br />Max Mustermann"));
	it("unterdrückt den Inhaber bei der KG", () => expect(html).not.toContain("Sollte verschwinden"));
	it("ohne OS-Plattform und TMG, mit DDG", () => {
		expect(html.toLowerCase()).not.toContain("ec.europa.eu");
		expect(html).not.toContain("TMG");
		expect(html).toContain("§ 5 DDG");
	});
	it("genau ein address-Element", () => expect(count(html, "<address")).toBe(1));
	it("VSBG-Hinweis vorhanden", () => expect(html).toContain("nicht bereit und nicht verpflichtet"));
	it("Telefon als Link", () => expect(html).toContain('href="tel:+49301234567"'));
});

describe("Impressum: Arztpraxis, reglementierter Heilberuf", () => {
	const data = seed(
		{ legal_form: "freelancer", is_regulated: true, is_medical: true, has_liability_ins: true, has_editorial: true, vat_status: "small_business" },
		{
			company_name: "Praxis Dr. med. Anna Beispiel",
			owner_name: "Dr. med. Anna Beispiel",
			street: "Praxisweg 7",
			postal_code: "54321",
			city: "Beispielheim",
			email: "praxis@example.test",
			phone: "030 7654321",
			job_title: "Ärztin",
			job_title_country: "Bundesrepublik Deutschland",
			specialist_title: "Fachärztin für Innere Medizin",
			chamber_name: "Landesärztekammer Musterland",
			chamber_url: "https://example.test/kammer",
			kv_name: "Kassenärztliche Vereinigung Musterland",
			prof_rules: "Berufsordnung der Landesärztekammer Musterland\nHeilberufe-Kammergesetz Musterland",
			prof_rules_url: "https://example.test/berufsordnung",
			insurer_name: "Muster Versicherung AG",
			insurer_address: "Versicherungsplatz 1\n11111 Versicherungsstadt",
			insurance_scope: "Deutschland",
			editorial_name: "Dr. med. Anna Beispiel",
			register_number: "Darf nicht erscheinen",
		},
	);
	const html = blocksToHtml(buildSnapshot(data).imprint, 3);

	it("übernimmt die Überschriftenebene", () => {
		expect(html).toContain("<h3");
		expect(html).not.toContain("<h2");
	});
	it("Beruf, Facharzt, KV, Regelungen", () => {
		expect(html).toContain("Bundesrepublik Deutschland");
		expect(html).toContain("Fachärztin für Innere Medizin");
		expect(html).toContain("Kassenärztliche Vereinigung");
		expect(count(html, "<li>")).toBe(2);
		expect(html).toContain("berufsordnung");
	});
	it("DL-InfoV und MStV", () => {
		expect(html).toContain("Räumlicher Geltungsbereich");
		expect(html).toContain("18 Abs. 2 MStV");
	});
	it("Kleinunternehmer-Hinweis aus der Voreinstellung", () => expect(html).toContain("§ 19 UStG"));
	it("Registerfeld beim Freiberufler unterdrückt", () => expect(html).not.toContain("Darf nicht erscheinen"));
	it("kein VSBG-Block ohne Verbrauchergeschäft", () => expect(html).not.toContain("Verbraucherstreitbeilegung"));
	it("verantwortliche Person mit Anschrift des Unternehmens", () => expect(html).toMatch(/<address class="undt-address">Dr\. med\. Anna Beispiel<br \/>Praxisweg 7/));

	it("Platzhalter: geltendes Feld befüllt, nicht geltendes leer, unbekanntes fehlt", () => {
		const { values } = buildSnapshot(data);
		expect(values.company_name).toBe("Praxis Dr. med. Anna Beispiel");
		expect(values.register_number).toBe("");
		expect(Object.hasOwn(values, "admin_email")).toBe(false);
		expect(values.phone_link).toBe("tel:0307654321");
		expect(values.fax).toBe("");
		expect(values.prof_rules).toBe("Berufsordnung der Landesärztekammer Musterland, Heilberufe-Kammergesetz Musterland");
		expect(Object.hasOwn(values, "state")).toBe(false);
	});
});

describe("Sanitisierung", () => {
	it("verwirft javascript:-URLs, ungültige E-Mail, unbekannte Schlüssel", () => {
		const bad = validateData({
			schemaVersion: 2,
			profile: PROFILE_DEFAULTS,
			company: { website: "javascript:alert(1)" },
		});
		expect(bad.ok).toBe(false);
		expect(validateData({ schemaVersion: 2, profile: PROFILE_DEFAULTS, company: { email: "not-an-email" } }).ok).toBe(false);
		expect(validateData({ schemaVersion: 2, profile: PROFILE_DEFAULTS, company: { evil_key: "x" } }).ok).toBe(false);
		expect(validateData({ schemaVersion: 2, profile: PROFILE_DEFAULTS, company: { phone: "+49 30 abc" } }).ok).toBe(false);
		expect(seed({}, { phone: "+49 (30) 12-34 <script>" }).company.phone).toBe("+49 (30) 12-34");
	});
	it("entfernt HTML aus Textfeldern, trimmt E-Mails", () => {
		const data = seed({}, { company_name: "<b>Fett</b> & Co", email: "  a@example.test ", chamber_url: "https://example.test/ok" });
		expect(data.company.company_name).toBe("Fett & Co");
		expect(data.company.email).toBe("a@example.test");
		expect(data.company.chamber_url).toBe("https://example.test/ok");
	});
	it("Rechtsseiten: nur Pfad oder http(s)", () => {
		expect(seed({}, { page_imprint: "/impressum" }).company.page_imprint).toBe("/impressum");
		expect(validateData({ schemaVersion: 2, profile: PROFILE_DEFAULTS, company: { page_imprint: "//evil.test" } }).ok).toBe(false);
		expect(validateData({ schemaVersion: 2, profile: PROFILE_DEFAULTS, company: { page_imprint: "javascript:x" } }).ok).toBe(false);
	});
	it("Formatprüfung W-IdNr. und Bundesland", () => {
		const ok = (company: Record<string, string>) => validateData({ schemaVersion: 2, profile: PROFILE_DEFAULTS, company }).ok;
		expect(ok({ business_id: "DE123456789" })).toBe(true);
		expect(ok({ business_id: "DE123456789-00001" })).toBe(true);
		expect(ok({ business_id: "DE12345" })).toBe(false);
		expect(ok({ business_id: "123456789" })).toBe(false);
		expect(ok({ state: "BY" })).toBe(true);
		expect(ok({ state: "XX" })).toBe(false);
	});
	it("Rechtsform nur aus der Liste", () => {
		expect(validateData({ schemaVersion: 2, profile: { ...PROFILE_DEFAULTS, legal_form: "llc" }, company: {} }).ok).toBe(false);
	});
	it("Teil-Update prüft genauso", () => {
		expect(validatePatch({ company: { email: "x" } }).ok).toBe(false);
		expect(validatePatch({ company: { city: "Neustadt" } }).ok).toBe(true);
		expect(validatePatch({ other: 1 }).ok).toBe(false);
	});
	it("hebt den Stand aus Phase 0 an", () => {
		const migrated = validateData(migrate({ schemaVersion: 1, firma: { company_name: "Alt", country: "DE", description: "x" } }));
		expect(migrated.ok && migrated.data.company).toEqual({ company_name: "Alt", country: "" });
	});
});

describe("Footer und Rechtslinks", () => {
	const data = seed({ legal_form: "gmbh" }, { company_name: "Beispiel GmbH", street: "Weg 2", postal_code: "10000", city: "Stadt", page_imprint: "/impressum" });
	const snap = buildSnapshot(data);
	it("einzeilige Anschrift mit „ · “", () => expect(snap.footer.address).toBe("Beispiel GmbH · Weg 2 · 10000 Stadt"));
	it("nur verknüpfte Seiten", () => expect(snap.footer.legal).toEqual([{ key: "page_imprint", label: "Impressum", href: "/impressum" }]));
});

describe("Prüfung", () => {
	it("erkennt UG-Zusatz, zweiten Kontaktweg und Registernummer", () => {
		const data = seed(
			{ legal_form: "ug", sells_to_consumers: true, vsbg_participation: "no" },
			{ company_name: "Beispiel UG", street: "Weg 2", postal_code: "10000", city: "Stadt", email: "a@example.test" },
		);
		const titles = audit(data).map((i) => i.title).join(" | ");
		expect(titles).toContain("Rechtsformzusatz der UG");
		expect(titles).toContain("Zweiter Kommunikationsweg");
		expect(titles).toContain("Registernummer");
		expect(titles).toContain("Barrierefreiheit");
	});
	it("korrekter UG-Zusatz erzeugt keine Warnung", () => {
		const titles = audit(seed({ legal_form: "ug" }, { company_name: "Beispiel UG (haftungsbeschränkt)" })).map((i) => i.title).join(" | ");
		expect(titles).not.toContain("Rechtsformzusatz der UG");
	});
	it("Barrierefreiheit verschwindet mit verknüpfter Seite", () => {
		const titles = audit(seed({ legal_form: "gmbh", sells_to_consumers: true }, { company_name: "X", page_accessibility: "/barrierefreiheit" }))
			.map((i) => i.title)
			.join(" | ");
		expect(titles).not.toContain("Barrierefreiheit");
	});
	it("jede Meldung nennt Feld und Karte", () => {
		for (const i of audit(emptyData())) {
			expect(field(i.field)).toBeDefined();
			expect(i.tab).toBeTruthy();
		}
	});
});

describe("Firma: Karten, Zähler, Zustand", () => {
	it("Einzelunternehmen ohne Register", () => {
		const state = companyState(seed({ legal_form: "sole" }, { company_name: "Praxis Muster", owner_name: "Erika Muster", email: "info@praxis.test" }));
		expect(state.tabs.profession.visible).toBe(false);
		expect(state.tabs.tax.label).toBe("Steuer");
		expect(state.applies.register_court).toBe(false);
		expect(state.applies.owner_name).toBe(true);
		// phone: zweiter Kommunikationsweg neben der E-Mail-Adresse
		expect(state.missing).toEqual(["street", "postal_code", "city", "phone"]);
		expect(state.tabs.address.count).toBe(3);
		expect(state.tabs.contact.count).toBe(1);
		expect(state.title).toBe("Einzelunternehmen (nicht im Register)");
	});
	it("zweiter Kommunikationsweg: Telefon oder Kontaktformular, unabhängig von der E-Mail-Adresse", () => {
		const contact = (c: Record<string, string>) => {
			const s = companyState(seed({ legal_form: "sole" }, c));
			return [s.missing.filter((k) => k === "email" || k === "phone"), s.tabs.contact.count, s.required];
		};
		const all = contact({})[2];
		expect(contact({})).toEqual([["email", "phone"], 2, all]);
		expect(contact({ email: "a@example.test" })).toEqual([["phone"], 1, all]);
		expect(contact({ email: "a@example.test", phone: "+49 30 1" })).toEqual([[], 0, all]);
		expect(contact({ email: "a@example.test", contact_form_url: "https://example.test/kontakt" })).toEqual([[], 0, all]);
	});
	it("Prüfung und Zähler nennen dieselbe Zahl", () => {
		for (const legal_form of ["sole", "gmbh", "ug", "gmbhcokg"] as const) {
			for (const company of [{}, { email: "a@example.test" }, { company_name: "X", phone: "+49 30 1" }] as Record<string, string>[]) {
				const data = seed({ legal_form, vat_status: "standard", is_regulated: true }, company);
				const state = companyState(data);
				expect(auditCounts(audit(data)).error).toBe(state.missing.length);
				expect(Object.values(state.tabs).reduce((n, t) => n + t.count, 0)).toBe(state.missing.length);
				expect(state.required).toBeGreaterThanOrEqual(state.missing.length);
			}
		}
	});
	it("GmbH mit Heilberuf", () => {
		const state = companyState(seed({ legal_form: "gmbh", is_regulated: true, is_medical: true, has_editorial: true, vat_status: "small_business" }, { company_name: "Praxis GmbH" }));
		expect(state.tabs.profession.visible).toBe(true);
		expect(state.tabs.tax.label).toBe("Register & Steuer");
		expect(state.applies.owner_name).toBe(false);
		expect(state.applies.register_court).toBe(true);
		expect(state.applies.kv_name).toBe(true);
		expect(state.summary).toBe("Heilberuf · redaktionelle Inhalte · Kleinunternehmer nach § 19 UStG");
	});
	it("Heilberuf zählt nicht ohne reglementierten Beruf", () => {
		const s = createStore(seed({ is_regulated: false, is_medical: true }, { kv_name: "KV" }));
		expect(s.applies("kv_name")).toBe(false);
		expect(s.get("kv_name")).toBe("");
	});
	it("Rechtsformwechsel hin und zurück verliert nichts", () => {
		const data = seed({ legal_form: "gmbh" }, { register_number: "HRB 1" });
		expect(createStore({ ...data, profile: { ...data.profile, legal_form: "sole" } }).get("register_number")).toBe("");
		expect(createStore(data).get("register_number")).toBe("HRB 1");
	});
	it("geleertes Feld bleibt leer, nie gespeichertes nutzt die Voreinstellung", () => {
		expect(createStore(seed({ vat_status: "small_business" }, {})).get("small_business_note")).toContain("§ 19 UStG");
		expect(createStore(seed({ vat_status: "small_business" }, { small_business_note: "" })).get("small_business_note")).toBe("");
	});
	it("Kartenlinks aus der Anschrift", () => {
		const s = createStore(seed({}, { company_name: "X", street: "Weg 1", postal_code: "10115", city: "Berlin" }));
		expect(s.get("maps_google")).toBe("https://www.google.com/maps/search/?api=1&query=X%2C%20Weg%201%2C%2010115%20Berlin");
		expect(s.get("maps_apple")).toContain("https://maps.apple.com/?address=Weg%201");
	});
});

describe("Register", () => {
	it("Telefon: keine Pflicht, aber ohne „optional“", () => {
		expect("required" in FIELDS.phone).toBe(false);
		expect(FIELDS.phone.quiet).toBe(true);
	});
	it("Bundesland: 16 Länder, nicht öffentlich", () => {
		expect(Object.keys(STATES)).toHaveLength(16);
		expect(FIELDS.state.public).toBe(false);
	});
	it("seltene Felder in Gruppen", () => {
		expect(FIELDS.maps_google.more).toBe("maps");
		expect(FIELDS.dpo_email.more).toBe("dpo");
		expect(FIELDS.kv_name.more).toBe("chamber");
	});
	it("Abwicklung nur bei Gesellschaften", () => {
		const forms = PROFILE_QUESTIONS.is_liquidating.when?.legal_form ?? [];
		expect(forms).not.toContain("sole");
		expect(forms).toContain("gmbh");
	});
	it("20 Rechtsformen", () => expect(Object.keys(LEGAL_FORMS)).toHaveLength(20));
	it("Redakteure: nur Kontaktangaben", () => expect([...EDITOR_FIELDS].sort()).toEqual(["contact_form_url", "email", "fax", "phone", "website"]));
});

describe("Aufsichtsbehörden und Vorschläge", () => {
	it("je Land eine vollständige Behörde", () => {
		expect(Object.keys(AUTHORITIES).sort()).toEqual(Object.keys(STATES).sort());
		for (const a of Object.values(AUTHORITIES)) {
			expect(a.name && a.street).toBeTruthy();
			expect(a.postal_code).toMatch(/^\d{5}$/);
			expect(a.url.startsWith("https://") && a.source.startsWith("https://")).toBe(true);
		}
	});
	it("Bayern: das Landesamt", () => {
		expect(authorityText("BY")).toBe("Bayerisches Landesamt für Datenschutzaufsicht\nPromenade 18\n91522 Ansbach\nhttps://www.lda.bayern.de");
		expect(authorityText("")).toBe("");
	});
	it("Vorschläge für verantwortliche Person und Behörde", () => {
		const data = seed({ legal_form: "sole", has_editorial: true }, { owner_name: "Erika Muster", state: "BY" });
		const s = suggestions(data);
		expect(s.editorial_name?.label).toBe("Inhaber übernehmen: Erika Muster");
		expect(s.privacy_authority?.label).toBe("Übernehmen: Bayerisches Landesamt für Datenschutzaufsicht");
		const filled = suggestions(seed({ legal_form: "sole", has_editorial: true }, { owner_name: "Erika Muster", state: "BY", privacy_authority: "X", editorial_name: "Y" }));
		expect(filled).toEqual({});
	});
});

describe("Schnappschuss", () => {
	const data = seed({ legal_form: "gmbh", vat_status: "standard" }, { company_name: "Muster GmbH", street: "Weg 1", postal_code: "86150", city: "Augsburg", country: "Österreich", vat_id: "DE123456789", email: "a@example.test" });
	const snap = buildSnapshot(data, new Date("2026-01-01T00:00:00Z"));
	it("JSON-LD Organization mit Ländercode", () => {
		expect(snap.org).toMatchObject({ "@type": "Organization", name: "Muster GmbH", vatID: "DE123456789", address: { addressCountry: "AT" } });
	});
	it("Datenschutz: Verantwortlicher ja, DSB und Behörde nein", () => {
		expect(snap.privacy.controller?.title).toBe("Verantwortlicher im Sinne der DSGVO");
		expect(snap.privacy.dpo).toBeNull();
		expect(snap.privacy.authority).toBeNull();
	});
	it("ohne Firmenname kein JSON-LD", () => expect(buildSnapshot(emptyData()).org).toBeNull());
	it("enthält keine nicht öffentlichen Felder", () => {
		const withState = buildSnapshot(seed({}, { state: "BY" }));
		expect(JSON.stringify(withState)).not.toContain('"state"');
	});
});
