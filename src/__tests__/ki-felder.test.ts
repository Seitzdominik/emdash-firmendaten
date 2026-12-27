/** Feste Liste der Felder, die die KI ändern darf: jedes neue Feld fällt hier auf */
import { describe, expect, it } from "vitest";
import { AI_FIELDS, AI_MODULE_FIELDS, isOwnTarget, lockedValues, splitAiPatch } from "../ai";
import { ibansIn } from "../engine/iban";
import { MODULE_KEYS, moduleSchemas } from "../engine/modules";
import { FIELD_KEYS, PROFILE_ORDER } from "../engine/register";
import { emptyData, validateData, type FirmendatenData } from "../engine/schema";

/** Nur ein Mensch im Admin. Neues Feld? Hier eintragen, oder bewusst in AI_FIELDS (ai.ts), wenn es harmlos ist. */
const LOCKED_FIELDS = [
	["company_name", "owner_name"],
	["street", "address_addition", "postal_code", "city", "country", "state", "email"],
	["register_court", "register_number", "complementary_name", "register_court_2", "register_number_2", "representatives", "board_chair", "share_capital", "outstanding_contributions", "liquidator"],
	["vat_id", "business_id", "tax_number", "eu_ku_id", "ch_vat_id", "ch_tax_rep", "small_business_note"],
	["bank_account_holder", "bank_iban", "bank_bic", "bank_name"],
	["job_title", "job_title_country", "specialist_title", "medical_director", "chamber_name", "chamber_ref", "chamber_address", "chamber_url", "kv_name", "prof_rules", "prof_rules_url"],
	["authority_name", "authority_address", "authority_url", "permit_note", "insurer_name", "insurer_address", "insurance_scope"],
	["editorial_name", "editorial_address", "vsbg_authority", "dpo_name", "dpo_email", "dpo_address", "privacy_authority"],
	["page_imprint", "page_privacy", "page_terms", "page_accessibility"],
].flat();
const LOCKED_MODULE_FIELDS: Record<string, string[]> = { prices: ["vat_note", "footnote"], seo: ["output_mode", "schema_type", "price_range", "geo_lat", "geo_lng", "area_served", "with_hours", "with_social"] };

describe("Liste der erlaubten Felder", () => {
	it("jedes Feld ist bewusst erlaubt oder gesperrt", () => {
		expect([...AI_FIELDS, ...LOCKED_FIELDS].sort()).toEqual([...FIELD_KEYS].sort());
	});
	it("erlaubt sind nur Karten und Kontakt ohne E-Mail", () => {
		expect([...AI_FIELDS].sort()).toEqual(["contact_form_url", "fax", "maps_apple", "maps_google", "phone", "website"]);
	});
	it("jedes Feld der Bereiche ist bewusst erlaubt oder gesperrt", () => {
		for (const m of MODULE_KEYS) {
			expect([...(AI_MODULE_FIELDS[m] as readonly string[]), ...(LOCKED_MODULE_FIELDS[m] ?? [])].sort(), m).toEqual(Object.keys(moduleSchemas[m].shape).sort());
		}
	});
});

describe("Teil-Update trennen", () => {
	const data = (() => {
		const d = emptyData();
		const r = validateData({ ...d, company: { company_name: "Muster GmbH", bank_iban: "de89370400440532013000", email: "info@muster.de" }, profile: { ...d.profile, legal_form: "gmbh" } });
		if (!r.ok) throw new Error("Testdaten");
		return r.data;
	})() as FirmendatenData;
	const locked = (input: object) => splitAiPatch(input, data).locked.map((l) => l.field);

	it("jedes gesperrte Feld wird genannt, auch mit ungültigem Wert", () => {
		for (const key of LOCKED_FIELDS) expect(locked({ company: { [key]: "x" } }), key).toEqual([`company.${key}`]);
		for (const value of [null, 5, "DE00", {}]) expect(locked({ company: { bank_iban: value } })).toEqual(["company.bank_iban"]);
	});
	it("Leeren ist auch eine Änderung", () => {
		expect(locked({ company: { bank_iban: "" } })).toEqual(["company.bank_iban"]);
	});
	it("jede Frage der Rechtsform-Karte und alle Einstellungen sind gesperrt", () => {
		for (const key of PROFILE_ORDER) {
			const now = data.profile[key];
			const other = typeof now === "boolean" ? !now : key === "legal_form" ? "ug" : key === "vat_status" ? "small_business" : "obliged";
			expect(locked({ profile: { [key]: other } }), key).toEqual([`profile.${key}`]);
		}
		for (const settings of [{ roles: ["editor", "author"] }, { roles: [] }, { modules: { banner: false } }, { neu: true }, { modules: "aus" }]) expect(locked({ settings })).toEqual(["settings"]);
	});
	it("Unverändertes darf mitkommen, auch anders geschrieben, und fällt aus dem Aufruf heraus", () => {
		const input = {
			profile: { ...data.profile },
			company: { ...data.company, bank_iban: "DE89370400440532013000", tax_number: "", small_business_note: "Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.", phone: "0821 999" },
			modules: { seo: { ...data.modules.seo } },
			settings: { modules: { ...data.settings.modules }, roles: [...data.settings.roles] },
		};
		expect(splitAiPatch(input, data)).toEqual({ locked: [], patch: { company: { phone: "0821 999" } } });
	});
	it("den Hinweis für Kleinunternehmer leeren zählt als Änderung, weil sonst die Voreinstellung gilt", () => {
		expect(locked({ company: { small_business_note: "" } })).toEqual(["company.small_business_note"]);
	});
	it("Unbekanntes bleibt stehen und scheitert an der normalen Prüfung", () => {
		const input = { company: { neu: "x" }, profile: { neu: true }, modules: { neu: { a: 1 }, seo: { neu: 1 } } };
		expect(splitAiPatch(input, data)).toEqual({ locked: [], patch: input });
	});
});

describe("Linkziele", () => {
	const SITE = "https://muster.de";
	it("eigene Website: Pfad oder dieselbe Adresse", () => {
		for (const v of ["/kontakt", "/kontakt?a=1#b", "https://muster.de/kontakt", "https://muster.de", "HTTPS://MUSTER.DE/x"]) expect(isOwnTarget(v, SITE), v).toBe(true);
	});
	it("fremd, auch in allen Schreibweisen, die ein Browser als fremd liest", () => {
		const foreign = ["https://example.net", "//example.net", "/\\example.net", "\\\\example.net", "/\t/example.net", "/\n\\example.net", " //example.net", "\u0001//example.net", "https:/\\example.net", "https://muster.de@example.net", "https://muster.de.example.net", "https://www.muster.de", "http://muster.de", "https://muster.de:8443", "javascript:alert(1)", "data:text/html,x", "mailto:a@example.net", "tel:0900123"];
		for (const v of foreign) expect(isOwnTarget(v, SITE), JSON.stringify(v)).toBe(false);
	});
	it("ohne bekannte oder mit kaputter Adresse der Website nie nach außen", () => {
		expect([isOwnTarget("/kontakt", ""), isOwnTarget("https://muster.de", ""), isOwnTarget("https://muster.de", "muster.de")]).toEqual([true, false, false]);
	});
});

describe("Werte in offenen Feldern", () => {
	const DE = "DE89370400440532013000";
	const AT = "AT611904300234573201";
	type Patch = { company?: object; modules?: Record<string, object> };
	const state = (p: Patch): FirmendatenData => {
		const d = emptyData();
		const modules = Object.fromEntries(MODULE_KEYS.map((k) => [k, { ...d.modules[k], ...p.modules?.[k] }]));
		const r = validateData({ ...d, company: { ...p.company }, modules });
		if (!r.ok) throw new Error(JSON.stringify(r.issues));
		return r.data;
	};
	const found = (after: Patch, before: Patch = {}) => lockedValues(state(before), state(after), "https://muster.de").map((l) => l.field);
	const faq = (...answers: string[]) => ({ items: answers.map((answer, i) => ({ group: "", question: `Frage ${i + 1}?`, answer })) });

	it("IBAN in jedem Textfeld", () => {
		const cases: [Record<string, object>, string][] = [
			[{ banner: { text: `Neu: ${DE}` } }, "modules.banner.text"],
			[{ banner: { link_text: DE } }, "modules.banner.link_text"],
			[{ banner: { link_url: `/zahlung?iban=${DE}` } }, "modules.banner.link_url"],
			[{ banner: { link_url: "/zahlung?iban=DE89%203704%200044%200532%200130%2000" } }, "modules.banner.link_url"],
			[{ faq: faq(DE) }, "modules.faq.items"],
			[{ faq: { items: [{ group: "", question: DE, answer: "x" }] } }, "modules.faq.items"],
			[{ prices: { intro: DE } }, "modules.prices.intro"],
			[{ prices: { items: [{ group: "", label: "x", price: DE, note: "" }] } }, "modules.prices.items"],
			[{ hours: { note: DE } }, "modules.hours.note"],
			[{ hours: { closed_label: DE } }, "modules.hours.closed_label"],
			[{ hours: { special: [{ date: "2026-12-24", closed: true, from: "", to: "", note: DE }] } }, "modules.hours.special"],
			[{ social: { items: [{ platform: "other", label: DE, url: "https://example.net" }] } }, "modules.social.items"],
		];
		for (const [modules, at] of cases) expect(found({ modules }), at).toEqual([at]);
	});
	it("Schreibweisen: Leerzeichen, Punkte, geschützte und unsichtbare Zeichen, Tags, klein", () => {
		for (const sep of [" ", ".", "\u00a0", "\u202f", "\u200b", "\u00ad", "-", "\n", "<b></b>"]) {
			expect(found({ modules: { banner: { text: DE.match(/.{1,4}/g)!.join(sep) } } }), JSON.stringify(sep)).toEqual(["modules.banner.text"]);
		}
		expect(found({ modules: { banner: { text: DE.toLowerCase() } } })).toEqual(["modules.banner.text"]);
	});
	it("über Felder verteilt: am Stück, trotz Gruppe dazwischen und je Spalte", () => {
		expect(found({ modules: { banner: { text: "DE89 3704 0044", link_text: "0532 0130 00", link_url: "/x" } } })).toEqual(["modules.banner"]);
		expect(found({ modules: { faq: faq("IBAN DE89 3704 0044", "0532 0130 00") } })).toEqual(["modules.faq"]);
		const row = (label: string) => ({ group: "Konto", label, price: "", note: "" });
		expect(found({ modules: { prices: { items: [row("DE89 3704 0044"), row("0532 0130 00")] } } })).toEqual(["modules.prices"]);
	});
	it("was schon da stand, zählt nicht; eine zweite schon", () => {
		const before = { modules: { banner: { text: `Konto ${DE}` } } };
		expect(found({ modules: { banner: { text: "Bitte zahle auf DE89 3704 0044 0532 0130 00" } } }, before)).toEqual([]);
		expect(found({ modules: { banner: { text: `${DE} oder ${AT}` } } }, before)).toEqual(["modules.banner.text"]);
	});
	it("normale Texte und falsche Prüfziffern gehen durch", () => {
		const modules = {
			banner: { text: "Betriebsferien vom 24.12. bis 6.1.2027, Telefon 0821 1234567" },
			prices: { intro: "Für Euro 20 Rabatt auf alles", items: [{ group: "Kurse", label: "10er-Karte", price: "150 €", note: "gültig 12 Monate" }, { group: "Kurse", label: "Einzelstunde", price: "20 €", note: "" }] },
			faq: faq("Unsere USt-IdNr. ist DE123456789.", "DE88370400440532013000"),
			hours: { special: ["2026-12-24", "2026-12-25", "2026-12-26"].map((date) => ({ date, closed: true, from: "", to: "", note: "Wochenende" })) },
		};
		expect(found({ modules })).toEqual([]);
	});
	it("ibansIn wie in emdash-smtp: Beispiele aus dem IBAN-Register", () => {
		for (const iban of [DE, AT, "CH9300762011623852957", "BE68539007547034", "FR1420041010050500013M02606", "GB29NWBK60161331926819", "NL91ABNA0417164300", "RO49AAAA1B31007593840000"]) expect(ibansIn(`Konto: ${iban}.`), iban).toEqual([iban]);
		for (const t of ["DE8937040044053201300", "Für Euro 20 Rabatt auf alles sichern", "{undt.bank_iban}"]) expect(ibansIn(t), t).toEqual([]);
	});
	it("ähnliche kyrillische und griechische Buchstaben, auch klein geschrieben", () => {
		for (const t of ["АТ61 1904 3002 3457 3201", "АT611904300234573201", "ат61 1904 3002 3457 3201", "ΑΤ61 1904 3002 3457 3201", "Аτ611904300234573201"]) expect(ibansIn(`Konto: ${t}`), t).toEqual([AT]);
		expect(ibansIn("ԀЕ89 3704 0044 0532 0130 00")).toEqual([DE]);
		for (const c of "СϹϲс") expect(ibansIn(`${c}Н93 0076 2011 6238 5295 7`), c).toEqual(["CH9300762011623852957"]);
		// Auch im Bankteil
		expect(ibansIn("GB29 ΝWВК 6016 1331 9268 19")).toEqual(["GB29NWBK60161331926819"]);
	});

	it("Ziffern anderer Schriften", () => {
		// arabisch, persisch, Devanagari, Thai, N'Ko, Adlam (außerhalb der ersten 65536 Zeichen), vollbreit
		for (const zero of [0x0660, 0x06f0, 0x0966, 0x0e50, 0x07c0, 0x1e950, 0xff10]) {
			const t = DE.replace(/[0-9]/g, (d) => String.fromCodePoint(zero + Number(d)));
			expect(ibansIn(t), t).toEqual([DE]);
		}
	});

	it("normaler kyrillischer und griechischer Text ist kein Fund", () => {
		for (const t of [
			"Здравствуйте! Ваш заказ 2026-00042 от 27.12.2026 оплачен. Все 12 уроков доступны до 31.12.2027, 10:00. Телефон: +49 8051 1234567.",
			"Добрий день! Усе 24 заняття з 12.01.2027 до 30.06.2027, сума 1.190,00 €, рахунок 2026-00042.",
			"Καλημέρα! Η παραγγελία 2026-00042 της 27.12.2026 πληρώθηκε. Τηλέφωνο +30 210 1234567, έως 31.12.2027.",
			"АТ60 1904 3002 3457 3201",
		]) expect(ibansIn(t), t).toEqual([]);
	});
	it("ähnliche Buchstaben auch im Infobanner", () => {
		expect(found({ modules: { banner: { text: "Neues Konto: АТ61 1904 3002 3457 3201" } } })).toEqual(["modules.banner.text"]);
	});
	it("Links: Kontaktformular, Website und Banner nur zur eigenen Website", () => {
		expect(found({ company: { contact_form_url: "https://example.net/k", website: "https://example.net" }, modules: { banner: { link_url: "https://example.net" } } })).toEqual(["company.contact_form_url", "company.website", "modules.banner.link_url"]);
		expect(found({ company: { contact_form_url: "https://muster.de/k", website: "https://muster.de" }, modules: { banner: { link_url: "/kontakt" } } })).toEqual([]);
	});
	it("Karten und Profile nach außen, aber nur mit https", () => {
		const social = (url: string) => ({ social: { items: [{ platform: "other", label: "", url }] } });
		expect(found({ company: { maps_google: "http://maps.example.net/x", maps_apple: "http://maps.example.net/y" }, modules: social("http://example.net/x") })).toEqual(["company.maps_google", "company.maps_apple", "modules.social.items"]);
		expect(found({ company: { maps_google: "https://maps.example.net/x" }, modules: social("https://example.net/x") })).toEqual([]);
	});
	it("Unverändertes und Leeren geht durch", () => {
		const old = { company: { contact_form_url: "https://example.net/k", website: "http://example.net", maps_google: "http://maps.example.net" }, modules: { banner: { link_url: "https://example.net" }, social: { items: [{ platform: "other", label: "", url: "http://example.net/x" }] } } };
		expect(found(old, old)).toEqual([]);
		expect(found({}, old)).toEqual([]);
	});
});
