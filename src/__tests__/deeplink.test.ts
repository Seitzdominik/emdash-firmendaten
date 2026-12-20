import { describe, expect, it } from "vitest";
import { ADMIN_PATH, firmendatenAdminLink, parseDeepLink } from "../engine/deeplink";
import { FIELDS, PROFILE_QUESTIONS } from "../engine/register";
import { firmendatenAdminLink as fromServer } from "../server";

describe("Direktlink lesen", () => {
	it("Feld öffnet Karte und Abschnitt des Felds", () => {
		expect(parseDeepLink("#feld=vat_id")).toEqual({ kind: "field", field: "vat_id", section: "tax", tab: "tax" });
		expect(parseDeepLink("feld=bank_iban")).toEqual({ kind: "field", field: "bank_iban", section: "bank", tab: "bank" });
		expect(parseDeepLink("#feld=ch_tax_rep")).toMatchObject({ tab: "tax" });
		expect(parseDeepLink("#feld=email")).toMatchObject({ tab: "contact" });
	});
	it("Fragen der Rechtsform-Karte", () => {
		expect(parseDeepLink("#feld=vat_status")).toEqual({ kind: "profile", question: "vat_status" });
		expect(parseDeepLink("#feld=sells_to_consumers")).toEqual({ kind: "profile", question: "sells_to_consumers" });
		expect(parseDeepLink("#feld=legal_form")?.kind).toBe("profile");
	});
	it("alle Schlüssel, auf die Commerce verlinkt", () => {
		const fields = { vat_id: "tax", tax_number: "tax", eu_ku_id: "tax", ch_vat_id: "tax", ch_tax_rep: "tax", bank_iban: "bank" } as const;
		for (const [key, tab] of Object.entries(fields)) expect(parseDeepLink(`#feld=${key}`), key).toMatchObject({ kind: "field", field: key, tab });
		for (const key of ["vat_status", "sells_to_consumers"]) expect(parseDeepLink(`#feld=${key}`), key).toEqual({ kind: "profile", question: key });
	});
	it("Feld- und Fragenschlüssel überschneiden sich nicht", () => {
		for (const k of Object.keys(PROFILE_QUESTIONS)) expect(Object.hasOwn(FIELDS, k), k).toBe(false);
	});
	it("Bereich: Abschnitt oder Karte", () => {
		expect(parseDeepLink("#bereich=tax")).toEqual({ kind: "section", section: "tax", tab: "tax" });
		expect(parseDeepLink("#bereich=register")).toEqual({ kind: "section", section: "register", tab: "tax" });
		expect(parseDeepLink("#bereich=profession")).toEqual({ kind: "section", section: "profession", tab: "profession" });
		expect(parseDeepLink("#bereich=content")).toEqual({ kind: "section", section: null, tab: "content" });
	});
	it("feld hat Vorrang vor bereich", () => {
		expect(parseDeepLink("#bereich=bank&feld=vat_id")?.kind).toBe("field");
	});
	it("ignoriert alles, was nicht im Register steht", () => {
		for (const bad of [
			"",
			"#",
			"#feld=",
			"#feld=unbekannt",
			"#feld=__proto__",
			"#feld=constructor",
			"#feld=toString",
			"#feld=vat_id%22%3E%3Cimg",
			"#feld=<img src=x onerror=alert(1)>",
			"#bereich=hasOwnProperty",
			"#bereich=oeffnungszeiten",
			"#feld=chamber_ref",
			"#anderes=vat_id",
			`#feld=${"a".repeat(200)}`,
			null,
			undefined,
		]) {
			expect(parseDeepLink(bad as string), String(bad)).toBeNull();
		}
	});
});

describe("Direktlink bauen", () => {
	it("für Felder und Bereiche", () => {
		expect(firmendatenAdminLink({ field: "vat_id" })).toBe(`${ADMIN_PATH}#feld=vat_id`);
		expect(firmendatenAdminLink({ section: "tax" })).toBe("/_emdash/admin/plugins/firmendaten#bereich=tax");
		expect(firmendatenAdminLink({ field: "eu_ku_id" }, "https://example.org/_emdash/admin/plugins/firmendaten")).toBe(
			"https://example.org/_emdash/admin/plugins/firmendaten#feld=eu_ku_id",
		);
		expect(firmendatenAdminLink({ field: "vat_status" })).toBe(`${ADMIN_PATH}#feld=vat_status`);
		expect(firmendatenAdminLink({ field: "sells_to_consumers" })).toBe(`${ADMIN_PATH}#feld=sells_to_consumers`);
		expect(fromServer).toBe(firmendatenAdminLink);
	});
	it("wirft bei Tippfehlern", () => {
		expect(() => firmendatenAdminLink({ field: "vat" as never })).toThrow(/Unbekanntes/);
		expect(() => firmendatenAdminLink({ section: "steuer" as never })).toThrow(/Unbekannter/);
	});
	it("was gebaut wird, lässt sich wieder lesen", () => {
		const url = firmendatenAdminLink({ field: "tax_number" });
		expect(parseDeepLink(url.slice(url.indexOf("#")))?.kind).toBe("field");
	});
});
