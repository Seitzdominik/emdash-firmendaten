/** Darstellung der Firmenfelder, Tab-Leiste und Ziele von Prüffehlern (ohne Browser). */
import { describe, expect, it } from "vitest";
import { FIELD_KEYS, FIELDS, type FieldDef, type FieldKey } from "../../engine/register";
import { fieldTexts, fieldWidth, sectionSummary } from "../field-view";
import { issueTarget, PAGES, visiblePages } from "../pages";
import { tabEdges, tabKeyTarget, tabScrollLeft } from "../ui/tabs";
import { defaultSettings } from "../../engine/modules";

describe("Feldbreiten", () => {
	it("passen zum Inhalt", () => {
		expect(fieldWidth("postal_code")).toBe("xs");
		expect(fieldWidth("bank_iban")).toBe("m");
		expect(fieldWidth("vat_id")).toBe("s");
		expect(fieldWidth("company_name")).toBe("l");
		for (const k of FIELD_KEYS) {
			const type = (FIELDS[k] as FieldDef).type;
			expect(fieldWidth(k) === "full", k).toBe(type === "textarea" || type === "list");
		}
	});
});

describe("Hinweise", () => {
	it("unter dem Feld steht nur ein kurzer Satz, der Rest hinter dem Info-Button", () => {
		for (const k of FIELD_KEYS) {
			const def = FIELDS[k] as FieldDef;
			const { hint, info } = fieldTexts(k);
			expect((hint ?? "").length, k).toBeLessThanOrEqual(75);
			// Nichts geht verloren: Hilfetext steht unter dem Feld oder im Info-Fenster
			if (def.help) expect([hint, info?.help], k).toContain(def.help);
			expect(info?.basis, k).toBe(def.basis);
		}
	});
});

describe("Zusammenfassung", () => {
	const of = (v: Partial<Record<FieldKey, string>>) => (k: FieldKey) => v[k] ?? "";
	it("nennt die wichtigsten Angaben", () => {
		expect(sectionSummary("address", of({ street: "Hauptstr. 1", postal_code: "10115", city: "Berlin" }))).toBe("Hauptstr. 1, 10115 Berlin");
		expect(sectionSummary("representation", of({ representatives: "A. Muster\n\n B. Muster" }))).toBe("A. Muster, B. Muster");
		expect(sectionSummary("pages", of({ page_imprint: "/impressum", page_terms: "/agb" }))).toBe("Impressum, AGB verknüpft");
	});
	it("kürzt die IBAN", () => {
		expect(sectionSummary("bank", of({ bank_iban: "DE89 3704 0044 0532 0130 00", bank_name: "Musterbank" }))).toBe("DE89 … 3000 · Musterbank");
	});
	it("ohne Angaben", () => {
		expect(sectionSummary("bank", of({}))).toBe("Noch leer");
	});
});

describe("Tab-Leiste", () => {
	it("zeigt den Verlauf nur an abgeschnittenen Seiten", () => {
		expect(tabEdges(0, 300, 300)).toEqual({ start: false, end: false });
		expect(tabEdges(0, 300, 500)).toEqual({ start: false, end: true });
		expect(tabEdges(200, 300, 500)).toEqual({ start: true, end: false });
	});
	it("holt den gewählten Tab ganz ins Bild", () => {
		expect(tabScrollLeft(0, 300, 280, 80)).toBe(76);
		expect(tabScrollLeft(200, 300, 100, 80)).toBe(84);
		expect(tabScrollLeft(0, 300, 100, 80)).toBe(0);
	});
	it("Tasten laufen im Kreis", () => {
		expect(tabKeyTarget("ArrowLeft", 0, 4)).toBe(3);
		expect(tabKeyTarget("ArrowRight", 3, 4)).toBe(0);
		expect(tabKeyTarget("End", 0, 4)).toBe(3);
		expect(tabKeyTarget("a", 0, 4)).toBeNull();
	});
});

describe("Ziele von Prüffehlern", () => {
	it("Firma, Bereiche und Einstellungen", () => {
		expect(issueTarget("company.vat_id")).toMatchObject({ page: "firma", tab: "tax", jump: { kind: "field", field: "vat_id" }, where: "Firma › Steuer" });
		expect(issueTarget("modules.prices.items.2.label")).toMatchObject({ page: "prices", label: "Position 3" });
		expect(issueTarget("modules.hours.days.mon.slots.0")).toMatchObject({ page: "hours", label: "Montag" });
		expect(issueTarget("settings.roles")).toMatchObject({ page: "einstellungen" });
		expect(issueTarget("")).toMatchObject({ page: "firma" });
	});
	it("höchstens zwei Seiten unter der Trennlinie, Einstellungen zuletzt", () => {
		expect(PAGES.filter((p) => p.bottom)).toHaveLength(2);
		expect(PAGES.at(-1)!.id).toBe("einstellungen");
		expect(visiblePages({ manage: false, modules: [] }, defaultSettings().modules).map((p) => p.id)).toEqual(["uebersicht", "firma"]);
	});
});
