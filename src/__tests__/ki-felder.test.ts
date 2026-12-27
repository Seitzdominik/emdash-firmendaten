/** Feste Liste der Felder, die die KI ändern darf: jedes neue Feld fällt hier auf */
import { describe, expect, it } from "vitest";
import { AI_FIELDS, AI_MODULE_FIELDS, splitAiPatch } from "../ai";
import { MODULE_KEYS, moduleSchemas } from "../engine/modules";
import { FIELD_KEYS, FIELDS, PROFILE_ORDER } from "../engine/register";
import { emptyData, validateData, type FirmendatenData } from "../engine/schema";

/** Nur ein Mensch im Admin. Neues Feld? Hier eintragen, oder bewusst in AI_FIELDS (ai.ts), wenn es harmlos ist. */
const LOCKED_FIELDS = [
	["company_name", "owner_name"],
	["register_court", "register_number", "complementary_name", "register_court_2", "register_number_2", "representatives", "board_chair", "share_capital", "outstanding_contributions", "liquidator"],
	["vat_id", "business_id", "tax_number", "eu_ku_id", "ch_vat_id", "ch_tax_rep", "small_business_note"],
	["bank_account_holder", "bank_iban", "bank_bic", "bank_name"],
	["job_title", "job_title_country", "specialist_title", "medical_director", "chamber_name", "chamber_ref", "chamber_address", "chamber_url", "kv_name", "prof_rules", "prof_rules_url"],
	["authority_name", "authority_address", "authority_url", "permit_note", "insurer_name", "insurer_address", "insurance_scope"],
	["editorial_name", "editorial_address", "vsbg_authority", "dpo_name", "dpo_email", "dpo_address", "privacy_authority"],
	["page_imprint", "page_privacy", "page_terms", "page_accessibility"],
].flat();
const LOCKED_MODULE_FIELDS: Record<string, string[]> = { seo: ["output_mode", "schema_type", "price_range", "geo_lat", "geo_lng", "area_served", "with_hours", "with_social"] };

describe("Liste der erlaubten Felder", () => {
	it("jedes Feld ist bewusst erlaubt oder gesperrt", () => {
		expect([...AI_FIELDS, ...LOCKED_FIELDS].sort()).toEqual([...FIELD_KEYS].sort());
	});
	it("erlaubt sind nur Anschrift und Kontakt", () => {
		expect([...new Set(AI_FIELDS.map((k) => FIELDS[k].section))]).toEqual(["address", "contact"]);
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
			company: { ...data.company, bank_iban: "DE89370400440532013000", tax_number: "", small_business_note: "Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.", email: "neu@muster.de" },
			modules: { seo: { ...data.modules.seo } },
			settings: { modules: { ...data.settings.modules }, roles: [...data.settings.roles] },
		};
		expect(splitAiPatch(input, data)).toEqual({ locked: [], patch: { company: { email: "neu@muster.de" } } });
	});
	it("den Hinweis für Kleinunternehmer leeren zählt als Änderung, weil sonst die Voreinstellung gilt", () => {
		expect(locked({ company: { small_business_note: "" } })).toEqual(["company.small_business_note"]);
	});
	it("Unbekanntes bleibt stehen und scheitert an der normalen Prüfung", () => {
		const input = { company: { neu: "x" }, profile: { neu: true }, modules: { neu: { a: 1 }, seo: { neu: 1 } } };
		expect(splitAiPatch(input, data)).toEqual({ locked: [], patch: input });
	});
});
