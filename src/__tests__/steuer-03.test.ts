import { describe, expect, it } from "vitest";
import { compactEuKuId, formatChVatId, isValidChUid, isValidChVatId, isValidEuKuId } from "../engine/checks";
import { FIELDS, field } from "../engine/register";
import { emptyData, validateData, type FirmendatenData } from "../engine/schema";
import { buildSnapshot, type PublicSnapshot } from "../engine/snapshot";
import { SELLER_VERSION, type InvoiceSeller } from "../engine/seller";
import { companyState, createStore } from "../engine/store";
import { readFirmendaten, sellerForInvoice } from "../server";

function data(company: FirmendatenData["company"], profile: Partial<FirmendatenData["profile"]> = {}): FirmendatenData {
	const d = emptyData();
	return { ...d, profile: { ...d.profile, ...profile }, company };
}

const BASE = { company_name: "Studio Muster", owner_name: "Erika Muster", street: "Weg 2", postal_code: "86150", city: "Augsburg", tax_number: "123/456/78901" };
// Prüfziffern selbst gerechnet (Gewichte 5 4 3 2 7 6 5 4): 168 mod 11 = 3 → 8; 11 mod 11 = 0 → 11 → 0
const UID_OK = "CHE-123.456.788";
const UID_ZERO = "CHE-100.001.000";

describe("Prüfungen 0.3", () => {
	it("EU-Kleinunternehmer-Identifikationsnummer: DE, neun Ziffern, EX", () => {
		for (const ok of ["DE123456789EX", "de123456789ex", "DE 123 456 789 EX", "DE-123456789-EX"]) expect(isValidEuKuId(ok), ok).toBe(true);
		for (const bad of ["DE123456789", "DE12345678EX", "AT123456789EX", "DE1234567890EX", "DE123456789XE", ""]) expect(isValidEuKuId(bad), bad).toBe(false);
		expect(compactEuKuId(" de 123 456 789 ex ")).toBe("DE123456789EX");
	});
	it("Schweizer UID-Prüfziffer", () => {
		expect(isValidChUid("123456788")).toBe(true);
		expect(isValidChUid("123456789")).toBe(false);
		expect(isValidChUid("100001000")).toBe(true);
		// Summe mod 11 = 1 ergäbe Prüfziffer 10: solche Nummern gibt es nicht
		for (let d = 0; d <= 9; d++) expect(isValidChUid(`10001000${d}`)).toBe(false);
	});
	it("Schweizer MWST-Nummer in allen Schreibweisen, normalisiert wie im UID-Register", () => {
		for (const ok of [`${UID_OK} MWST`, "CHE123456788MWST", "che-123.456.788 mwst", "CHE 123 456 788", `${UID_OK} TVA`, `${UID_ZERO} IVA`]) {
			expect(isValidChVatId(ok), ok).toBe(true);
		}
		for (const bad of ["CHE-123.456.789 MWST", "CH-123.456.788 MWST", "CHE-123.456.78 MWST", "CHE-123.456.788 VAT", "DE123456789"]) {
			expect(isValidChVatId(bad), bad).toBe(false);
		}
		expect(formatChVatId("che123456788mwst")).toBe("CHE-123.456.788 MWST");
		expect(formatChVatId("CHE 123 456 788")).toBe("CHE-123.456.788 MWST");
		expect(formatChVatId("CHE-100.001.000 TVA")).toBe("CHE-100.001.000 TVA");
	});
});

describe("Felder im Bereich Steuer", () => {
	it("alle drei mit Erklärung und Rechtsgrundlage im Abschnitt Steuer", () => {
		for (const k of ["eu_ku_id", "ch_vat_id", "ch_tax_rep"] as const) {
			expect(FIELDS[k].section).toBe("tax");
			expect(FIELDS[k].help.length).toBeGreaterThan(40);
			expect(FIELDS[k].basis).toBeTruthy();
		}
	});
	it("jede Abhängigkeit zeigt auf ein vorhandenes Feld", () => {
		for (const [key, def] of Object.entries(FIELDS)) {
			const req = (def as { requires?: string }).requires;
			if (req) expect(field(req), `${key} → ${req}`).toBeDefined();
		}
	});
	it("EU-KU-ID nur bei Kleinunternehmern", () => {
		expect(companyState(data({}, { vat_status: "small_business" })).applies.eu_ku_id).toBe(true);
		expect(companyState(data({}, { vat_status: "standard" })).applies.eu_ku_id).toBe(false);
		expect(companyState(data({})).applies.eu_ku_id).toBe(false);
		// Gespeichert bleibt der Wert, er gilt nur nicht
		expect(createStore(data({ eu_ku_id: "DE123456789EX" }, { vat_status: "standard" })).get("eu_ku_id")).toBe("");
	});
	it("MWST-Nummer immer, Steuervertreter nur mit MWST-Nummer", () => {
		const without = companyState(data({ ch_tax_rep: "Vertreter AG" }));
		expect(without.applies.ch_vat_id).toBe(true);
		expect(without.applies.ch_tax_rep).toBe(false);
		expect(createStore(data({ ch_tax_rep: "Vertreter AG" })).get("ch_tax_rep")).toBe("");
		const with_ = companyState(data({ ch_vat_id: `${UID_OK} MWST` }));
		expect(with_.applies.ch_tax_rep).toBe(true);
	});
	it("Speichern normalisiert und lehnt falsche Werte ab", () => {
		const ok = validateData(data({ eu_ku_id: "de 123456789 ex", ch_vat_id: "che123456788", ch_tax_rep: "Vertreter AG\nBahnhofstr. 1\n8001 Zürich" }, { vat_status: "small_business" }));
		expect(ok.ok).toBe(true);
		if (!ok.ok) return;
		expect(ok.data.company.eu_ku_id).toBe("DE123456789EX");
		expect(ok.data.company.ch_vat_id).toBe("CHE-123.456.788 MWST");
		const bad = validateData(data({ eu_ku_id: "DE123456789", ch_vat_id: "CHE-123.456.789 MWST" }));
		expect(bad.ok).toBe(false);
		if (bad.ok) return;
		expect(bad.issues.map((i) => i.path).sort()).toEqual(["company.ch_vat_id", "company.eu_ku_id"]);
	});
	it("Platzhalter ja, Impressum und JSON-LD unverändert", () => {
		const extra = { ch_vat_id: `${UID_OK} MWST`, ch_tax_rep: "Vertreter AG\n8001 Zürich", eu_ku_id: "DE123456789EX" };
		const a = buildSnapshot(data({ ...BASE, ...extra }, { vat_status: "small_business" }), new Date(0));
		const b = buildSnapshot(data(BASE, { vat_status: "small_business" }), new Date(0));
		expect(a.values.ch_vat_id).toBe("CHE-123.456.788 MWST");
		expect(a.values.eu_ku_id).toBe("DE123456789EX");
		expect(a.imprint).toEqual(b.imprint);
		expect(a.org).toEqual(b.org);
	});
});

describe("Verkäuferangaben Version 2", () => {
	it("neue Steuerangaben und Verbraucher-Antwort", () => {
		const d = data(
			{ ...BASE, eu_ku_id: "DE123456789EX", ch_vat_id: "CHE-123.456.788 MWST", ch_tax_rep: "Vertreter AG\n  \nBahnhofstr. 1\n8001 Zürich" },
			{ vat_status: "small_business", sells_to_consumers: true },
		);
		const seller = sellerForInvoice(buildSnapshot(d));
		expect(seller.v).toBe(2);
		expect(seller.tax).toMatchObject({ euKuId: "DE123456789EX", chVatId: "CHE-123.456.788 MWST", chTaxRep: "Vertreter AG\nBahnhofstr. 1\n8001 Zürich" });
		expect(seller.profile).toEqual({ sellsToConsumers: true });
		expect(seller.ready).toBe(true);
	});
	it("leer bleibt leer, auch wenn die Angabe nicht gilt", () => {
		const d = data({ ...BASE, eu_ku_id: "DE123456789EX", ch_tax_rep: "Vertreter AG" }, { vat_status: "standard" });
		const seller = sellerForInvoice(buildSnapshot(d));
		expect(seller.tax.euKuId).toBe("");
		expect(seller.tax.chVatId).toBe("");
		expect(seller.tax.chTaxRep).toBe("");
		expect(seller.profile.sellsToConsumers).toBe(false);
	});
	it("Stand aus 0.2.x (Version 1) wird ergänzt statt verworfen", () => {
		const snap = buildSnapshot(data(BASE, { vat_status: "small_business" }));
		const { profile: _p, ...rest } = snap.seller!;
		const { euKuId: _e, chVatId: _c, chTaxRep: _r, ...tax } = rest.tax;
		const v1 = { ...snap, seller: { ...rest, v: 1, tax } as unknown as InvoiceSeller } as PublicSnapshot;
		const seller = sellerForInvoice(v1);
		expect(seller.v).toBe(SELLER_VERSION);
		expect(seller.ready).toBe(true);
		expect(seller.name).toBe("Studio Muster");
		expect(seller.tax).toMatchObject({ taxNumber: "123/456/78901", euKuId: "", chVatId: "", chTaxRep: "" });
		// Stand nicht in der alten Sicht: unbekannt, nicht „nein“
		expect(seller.profile).toEqual({ sellsToConsumers: null });
		// Der Schnappschuss selbst bleibt unverändert
		expect((v1.seller as unknown as { v: number }).v).toBe(1);
	});
	it("gespeichert ist die Verbraucher-Antwort immer true oder false, ohne Stand null", () => {
		expect(sellerForInvoice(buildSnapshot(data(BASE))).profile.sellsToConsumers).toBe(false);
		expect(sellerForInvoice(buildSnapshot(data(BASE, { sells_to_consumers: true }))).profile.sellsToConsumers).toBe(true);
		expect(sellerForInvoice(null).profile.sellsToConsumers).toBeNull();
		expect(sellerForInvoice(null).tax).toMatchObject({ euKuId: "", chVatId: "", chTaxRep: "" });
	});
	it("unbekannte künftige Version: leer mit Grund", () => {
		const snap = buildSnapshot(data(BASE));
		const seller = sellerForInvoice({ ...snap, seller: { ...snap.seller!, v: 99 as never } });
		expect(seller.ready).toBe(false);
		expect(seller.missing[0]?.key).toBe("firmendaten");
	});
	it("Platzhalter im Steuervertreter werden über readFirmendaten aufgelöst", async () => {
		const snap = buildSnapshot(data({ ...BASE, ch_vat_id: "CHE-123.456.788 MWST", ch_tax_rep: "Vertreter für {undt.company_name}" }));
		const seller = sellerForInvoice(await readFirmendaten({ snapshot: snap }));
		expect(seller.tax.chTaxRep).toBe("Vertreter für Studio Muster");
	});
});
