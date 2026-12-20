import { describe, expect, it } from "vitest";
import { audit } from "../engine/audit";
import { formatIban, isValidBic, isValidIban, isValidTaxNumber } from "../engine/checks";
import { createFirmendaten } from "../engine/reader";
import { emptyData, validateData, type FirmendatenData } from "../engine/schema";
import { buildSnapshot, type PublicSnapshot } from "../engine/snapshot";
import { readFirmendaten, sellerForInvoice } from "../server";

function data(company: FirmendatenData["company"], profile: Partial<FirmendatenData["profile"]> = {}): FirmendatenData {
	const d = emptyData();
	return { ...d, profile: { ...d.profile, ...profile }, company };
}

const GMBH = data(
	{
		company_name: "Muster GmbH",
		street: "Hauptstr. 1",
		postal_code: "86150",
		city: "Augsburg",
		email: "info@muster.de",
		phone: "0821 123",
		register_court: "Amtsgericht Augsburg",
		register_number: "HRB 12345",
		representatives: "Erika Muster\nMax Muster",
		vat_id: "DE123456789",
	},
	{ legal_form: "gmbh", vat_status: "standard" },
);

const BANK = { bank_iban: "de89370400440532013000", bank_bic: "cobadeffxxx", bank_name: "Commerzbank", tax_number: "123/456/78901" };

describe("Prüfungen", () => {
	it("IBAN mit Prüfziffer", () => {
		expect(isValidIban("DE89 3704 0044 0532 0130 00")).toBe(true);
		expect(isValidIban("de89370400440532013000")).toBe(true);
		expect(isValidIban("AT61 1904 3002 3457 3201")).toBe(true);
		expect(isValidIban("DE89 3704 0044 0532 0130 01")).toBe(false);
		expect(isValidIban("DE89 3704 0044 0532 0130")).toBe(false);
		expect(isValidIban("DE12")).toBe(false);
		expect(formatIban("de89370400440532013000")).toBe("DE89 3704 0044 0532 0130 00");
	});
	it("BIC mit 8 oder 11 Zeichen", () => {
		expect(isValidBic("COBADEFFXXX")).toBe(true);
		expect(isValidBic("cobadeff")).toBe(true);
		expect(isValidBic("COBADEFFXX")).toBe(false);
		expect(isValidBic("12345678")).toBe(false);
	});
	it("Steuernummer in Länder-, Bundes- und österreichischer Form", () => {
		for (const ok of ["12/345/67890", "123/456/78901", "93815/08152", "2181508150", "1121081508150", "12 345/6789", "133/8150/8159"]) {
			expect(isValidTaxNumber(ok), ok).toBe(true);
		}
		for (const bad of ["DE123456789", "12/34", "123//456/78901", "/123/456/78901", "12345678901234", "abc"]) {
			expect(isValidTaxNumber(bad), bad).toBe(false);
		}
	});
});

describe("Speichern", () => {
	it("normalisiert IBAN, BIC und Steuernummer", () => {
		const r = validateData(data({ ...BANK, tax_number: "  123/456/78901 " }));
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		expect(r.data.company.bank_iban).toBe("DE89 3704 0044 0532 0130 00");
		expect(r.data.company.bank_bic).toBe("COBADEFFXXX");
		expect(r.data.company.tax_number).toBe("123/456/78901");
	});
	it("lehnt falsche IBAN, BIC und Steuernummer ab", () => {
		const r = validateData(data({ bank_iban: "DE89370400440532013001", bank_bic: "XX", tax_number: "DE123456789" }));
		expect(r.ok).toBe(false);
		if (r.ok) return;
		expect(r.issues.map((i) => i.path).sort()).toEqual(["company.bank_bic", "company.bank_iban", "company.tax_number"]);
	});
	it("Stände ohne die neuen Felder bleiben gültig", () => {
		expect(validateData(GMBH).ok).toBe(true);
		expect(validateData({ ...GMBH, company: { ...GMBH.company, bank_iban: "" } }).ok).toBe(true);
	});
});

describe("Schnappschuss", () => {
	it("Platzhalter für Steuernummer und Bank, aber nicht im Impressum", () => {
		const with_ = buildSnapshot({ ...GMBH, company: { ...GMBH.company, ...BANK } }, new Date(0));
		const without = buildSnapshot(GMBH, new Date(0));
		expect(with_.values.tax_number).toBe("123/456/78901");
		expect(with_.values.bank_iban).toBe("de89370400440532013000");
		expect(with_.values.bank_name).toBe("Commerzbank");
		expect(without.values.tax_number).toBe("");
		expect(with_.imprint).toEqual(without.imprint);
		expect(with_.org).toEqual(without.org);
		expect(with_.privacy).toEqual(without.privacy);
		expect(JSON.stringify(with_.imprint)).not.toMatch(/Steuernummer|IBAN|3704/);
	});
	it("bestehende Platzhalter bleiben unverändert", () => {
		const v = buildSnapshot(GMBH, new Date(0)).values;
		expect(v.company_name).toBe("Muster GmbH");
		expect(v.representatives).toBe("Erika Muster, Max Muster");
		expect(v.legal_form).toBe("GmbH");
		expect(v.address).toBe("Muster GmbH · Hauptstr. 1 · 86150 Augsburg");
	});
});

describe("Prüfung „Zu erledigen“", () => {
	const titles = (d: FirmendatenData) => audit(d).map((i) => `${i.level}:${i.title}`);
	it("Kleinunternehmer ohne Steuernummer: Warnung", () => {
		expect(titles(data({}, { vat_status: "small_business" }))).toContain("warning:Steuernummer für Rechnungen fehlt");
	});
	it("ohne Angabe zum Status: nur Hinweis", () => {
		expect(titles(data({}))).toContain("notice:Steuernummer für Rechnungen fehlt");
	});
	it("Regelbesteuert: das Pflichtfeld USt-IdNr. meldet es schon", () => {
		const t = titles(data({}, { vat_status: "standard" }));
		expect(t).not.toContain("notice:Steuernummer für Rechnungen fehlt");
		expect(t.some((x) => x.startsWith("error:Umsatzsteuer-Identifikationsnummer"))).toBe(true);
	});
	it("mit Steuernummer kein Hinweis", () => {
		expect(titles(data({ tax_number: "123/456/78901" }, { vat_status: "small_business" })).join()).not.toMatch(/Steuernummer/);
	});
	it("Kleinunternehmer-Hinweis bewusst geleert", () => {
		expect(titles(data({ small_business_note: "" }, { vat_status: "small_business" }))).toContain("warning:Kleinunternehmer-Hinweis fehlt");
		expect(titles(data({}, { vat_status: "small_business" }))).not.toContain("warning:Kleinunternehmer-Hinweis fehlt");
	});
});

describe("Verkäuferangaben", () => {
	it("GmbH vollständig", () => {
		const seller = sellerForInvoice(buildSnapshot({ ...GMBH, company: { ...GMBH.company, ...BANK } }));
		expect(seller.ready).toBe(true);
		expect(seller.missing).toEqual([]);
		expect(seller).toMatchObject({
			name: "Muster GmbH",
			owner: "",
			representatives: ["Erika Muster", "Max Muster"],
			representativesLabel: "Geschäftsführer",
			address: { lines: ["Hauptstr. 1", "86150 Augsburg"], postalCode: "86150", city: "Augsburg", countryCode: "DE" },
			legalForm: { key: "gmbh", label: "GmbH" },
			register: { type: "hrb", label: "Handelsregister B", court: "Amtsgericht Augsburg", number: "HRB 12345" },
			tax: { vatStatus: "standard", vatId: "DE123456789", taxNumber: "123/456/78901", smallBusinessNote: "" },
			bank: { accountHolder: "Muster GmbH", iban: "DE89 3704 0044 0532 0130 00", ibanCompact: "DE89370400440532013000", bic: "COBADEFFXXX", name: "Commerzbank" },
		});
	});
	it("Kleinunternehmer: Hinweis aus der Voreinstellung, USt-IdNr. gilt nicht", () => {
		const d = data(
			{ company_name: "Studio Muster", owner_name: "Erika Muster", street: "Weg 2", postal_code: "86150", city: "Augsburg", vat_id: "DE999999999", tax_number: "123/456/78901" },
			{ legal_form: "sole", vat_status: "small_business" },
		);
		const seller = sellerForInvoice(buildSnapshot(d));
		expect(seller.ready).toBe(true);
		expect(seller.owner).toBe("Erika Muster");
		expect(seller.register).toBeNull();
		expect(seller.tax).toEqual({
			vatStatus: "small_business",
			vatId: "",
			taxNumber: "123/456/78901",
			businessId: "",
			smallBusinessNote: "Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.",
			euKuId: "",
			chVatId: "",
			chTaxRep: "",
		});
		expect(seller.bank).toBeNull();
	});
	it("listet fehlende Pflichtangaben", () => {
		const seller = sellerForInvoice(buildSnapshot(data({ company_name: "Muster GmbH" }, { legal_form: "gmbh", vat_status: "small_business", is_liquidating: true })));
		expect(seller.ready).toBe(false);
		expect(seller.missing.map((m) => m.key)).toEqual(["street", "postal_code", "city", "register_court", "register_number", "representatives", "tax_id"]);
		expect(seller.liquidating).toBe(true);
	});
	it("GmbH & Co. KG mit Komplementärin", () => {
		const d = data(
			{ company_name: "Muster GmbH & Co. KG", complementary_name: "Muster Verwaltungs GmbH", register_court_2: "AG Augsburg", register_number_2: "HRB 1" },
			{ legal_form: "gmbhcokg" },
		);
		const seller = sellerForInvoice(buildSnapshot(d));
		expect(seller.name).toBe("Muster GmbH & Co. KG");
		expect(seller.complementary).toEqual({ name: "Muster Verwaltungs GmbH", register: { type: "hrb", label: "Handelsregister B", court: "AG Augsburg", number: "HRB 1" } });
	});
	it("noch nichts gespeichert", () => {
		const seller = sellerForInvoice(null);
		expect(seller.ready).toBe(false);
		expect(seller.missing[0]?.key).toBe("firmendaten");
	});
	it("Stand aus 0.1.x ohne seller", () => {
		const { seller: _s, ...old } = buildSnapshot(GMBH);
		const seller = sellerForInvoice(old as PublicSnapshot);
		expect(seller.ready).toBe(false);
		expect(seller.missing[0]?.label).toMatch(/vor 0\.2\.0/);
	});
});

describe("readFirmendaten ohne Astro", () => {
	it("gleiche Sicht wie in den Vorlagen", async () => {
		const snapshot = buildSnapshot({ ...GMBH, company: { ...GMBH.company, ...BANK } });
		const fd = await readFirmendaten({ snapshot });
		const astro = createFirmendaten(snapshot, { timeZone: "Europe/Berlin" });
		expect(fd.values).toEqual(astro.values);
		expect(fd.text("Rechnung von {undt.company_name}, St.-Nr. {undt.tax_number}")).toBe("Rechnung von Muster GmbH, St.-Nr. 123/456/78901");
		expect(fd.lines("representatives")).toEqual(["Erika Muster", "Max Muster"]);
		expect(fd.editing).toBe(false);
		expect(fd.timeZone).toBe("Europe/Berlin");
		expect(sellerForInvoice(fd).ready).toBe(true);
	});
	it("ohne gültigen Schnappschuss leer", async () => {
		const fd = await readFirmendaten({ snapshot: { v: 1 } });
		expect(fd.snapshot).toBeNull();
		expect(fd.get("company_name", "–")).toBe("–");
		expect(sellerForInvoice(fd).ready).toBe(false);
	});
	it("das Ergebnis ist eine Kopie", async () => {
		const snapshot = buildSnapshot(GMBH);
		const seller = sellerForInvoice(await readFirmendaten({ snapshot }));
		seller.representatives.push("X");
		expect(snapshot.seller?.representatives).toHaveLength(2);
	});
});
