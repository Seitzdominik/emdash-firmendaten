/**
 * Verkäuferangaben für Rechnungen: eine feste, typisierte Sicht auf die Firmendaten.
 * Wird beim Speichern mit dem Schnappschuss berechnet (gleiche Rechtsform-Logik wie das Impressum)
 * und von anderen Plugins über `emdash-firmendaten/server` gelesen.
 *
 * Bewusst nicht enthalten: Rechnungsnummern, Zahlungsziele, Belegadresse. Das gehört zum Shop.
 */
import { compactBic, compactIban, formatIban } from "./checks";
import { LEGAL_FORMS, registerLabel, type LegalFormKey, type Profile, type RegisterType } from "./register";
import type { Store } from "./store";

/**
 * 1 (0.2.0): erste Fassung.
 * 2 (0.3.0): tax.euKuId, tax.chVatId, tax.chTaxRep und profile.sellsToConsumers ergänzt, sonst unverändert.
 */
export const SELLER_VERSION = 2;

export interface InvoiceRegister {
	/** hra, hrb, gsr, pr, gnr, vr, stift */
	type: Exclude<RegisterType, "">;
	/** Handelsregister B … */
	label: string;
	court: string;
	number: string;
}

export interface InvoiceMissing {
	/** Feldschlüssel aus dem Register; "tax_id" steht für Steuernummer oder USt-IdNr. */
	key: string;
	label: string;
	basis: string;
}

export interface InvoiceSeller {
	v: typeof SELLER_VERSION;
	/** Firma bzw. Name, genau wie eingetragen */
	name: string;
	/** Inhaber bei Einzelunternehmen, Freiberuflern und e.K., sonst leer */
	owner: string;
	/** Geschäftsführer, Vorstand, Gesellschafter …, je Eintrag eine Person */
	representatives: string[];
	/** Bezeichnung passend zur Rechtsform, etwa „Geschäftsführer“ */
	representativesLabel: string;
	/** Vorsitzender des Aufsichtsrats (AG, SE, eG), sonst leer */
	boardChair: string;
	address: {
		/** Fertige Zeilen ohne Namen: Zusatz, Straße, PLZ Ort, Land (nur Ausland) */
		lines: string[];
		street: string;
		addition: string;
		postalCode: string;
		city: string;
		/** Leer = Deutschland */
		country: string;
		/** ISO-Code, Deutschland = DE */
		countryCode: string;
	};
	contact: { email: string; phone: string; fax: string; website: string };
	legalForm: { key: LegalFormKey; label: string };
	register: InvoiceRegister | null;
	/** Komplementär-GmbH bei der GmbH & Co. KG */
	complementary: { name: string; register: InvoiceRegister | null } | null;
	/** Gesellschaft in Abwicklung (Zusatz „i. L.“ auf Geschäftsbriefen) */
	liquidating: boolean;
	tax: {
		vatStatus: Profile["vat_status"];
		/** Nur bei Regelbesteuerung, sonst leer */
		vatId: string;
		taxNumber: string;
		businessId: string;
		/** Nur bei Kleinunternehmern, sonst leer */
		smallBusinessNote: string;
		/** EU-Kleinunternehmer-Identifikationsnummer (§ 19a UStG), nur bei Kleinunternehmern, sonst leer */
		euKuId: string;
		/** Schweizer MWST-Nummer, CHE-123.456.789 MWST, sonst leer */
		chVatId: string;
		/** Steuervertreter in der Schweiz, Name und Anschrift mit Zeilenumbrüchen; leer ohne MWST-Nummer */
		chTaxRep: string;
	};
	/** Antworten aus der Rechtsform-Karte, die ein Shop braucht */
	profile: {
		/**
		 * „Schließt du Verträge mit Verbrauchern?“ aus der Rechtsform-Karte (Streitschlichtung, Widerruf).
		 * null = unbekannt: noch nichts gespeichert oder ein Stand aus 0.2.x, der noch nicht neu berechnet ist.
		 * Gespeicherte Stände sind immer true oder false (die Frage hat die Voreinstellung „nein“).
		 */
		sellsToConsumers: boolean | null;
	};
	/** null, solange keine IBAN eingetragen ist */
	bank: { accountHolder: string; iban: string; ibanCompact: string; bic: string; name: string } | null;
	/** Fehlende Pflichtangaben für eine Rechnung; leer = vollständig */
	missing: InvoiceMissing[];
	ready: boolean;
}

const UST_1 = "§ 14 Abs. 4 Nr. 1 UStG";
const BRIEF = "Angaben auf Geschäftsbriefen (§ 37a HGB, § 35a GmbHG, § 80 AktG, § 125a HGB)";

/** Pflichtangaben aus dem Register, die auch auf Rechnungen bzw. Geschäftsbriefen stehen müssen. */
const INVOICE_FIELDS: [key: string, label: string, basis: string][] = [
	["company_name", "Firma / Name", UST_1],
	["owner_name", "Inhaber / Inhaberin", UST_1],
	["street", "Straße und Hausnummer", UST_1],
	["postal_code", "Postleitzahl", UST_1],
	["city", "Ort", UST_1],
	["register_court", "Registergericht", BRIEF],
	["register_number", "Registernummer", BRIEF],
	["complementary_name", "Firma der Komplementär-GmbH", BRIEF],
	["register_court_2", "Registergericht der Komplementär-GmbH", BRIEF],
	["register_number_2", "Registernummer der Komplementär-GmbH", BRIEF],
];

function register(type: RegisterType, court: string, number: string): InvoiceRegister | null {
	if (!type || !number) return null;
	return { type, label: registerLabel(type), court, number };
}

export function buildSeller(s: Store, countryCode: (value: string) => string): InvoiceSeller {
	const t = (key: string) => s.get(key).trim();
	const form = s.form;
	const p = s.profile;
	const formKey = (Object.hasOwn(LEGAL_FORMS, p.legal_form) ? p.legal_form : "sole") as LegalFormKey;

	const addressLines = [t("address_addition"), t("street"), `${t("postal_code")} ${t("city")}`.trim(), t("country")].filter(Boolean);
	const iban = t("bank_iban");

	const missing: InvoiceMissing[] = [];
	for (const [key, label, basis] of INVOICE_FIELDS) {
		if (s.applies(key) && !s.has(key)) missing.push({ key, label, basis });
	}
	// Geschäftsführer bzw. Vorstand: Kapitalgesellschaften und Genossenschaften
	if ((form.capital || form.board) && s.applies("representatives") && !s.lines("representatives").length) {
		missing.push({ key: "representatives", label: form.repLabel, basis: BRIEF });
	}
	if (!s.has("tax_number") && !s.has("vat_id")) {
		missing.push({ key: "tax_id", label: "Steuernummer oder USt-IdNr.", basis: "§ 14 Abs. 4 Nr. 2 UStG" });
	}
	if (p.vat_status === "small_business" && !s.has("small_business_note")) {
		missing.push({ key: "small_business_note", label: "Kleinunternehmer-Hinweis", basis: "§ 34a UStDV" });
	}

	return {
		v: SELLER_VERSION,
		name: t("company_name"),
		owner: t("owner_name"),
		representatives: s.lines("representatives"),
		representativesLabel: form.repLabel,
		boardChair: t("board_chair"),
		address: {
			lines: addressLines,
			street: t("street"),
			addition: t("address_addition"),
			postalCode: t("postal_code"),
			city: t("city"),
			country: t("country"),
			countryCode: countryCode(t("country")),
		},
		contact: { email: t("email"), phone: t("phone"), fax: t("fax"), website: t("website") },
		legalForm: { key: formKey, label: form.label },
		register: register(form.register, t("register_court"), t("register_number")),
		complementary: s.applies("complementary_name")
			? { name: t("complementary_name"), register: register(form.second, t("register_court_2"), t("register_number_2")) }
			: null,
		liquidating: p.is_liquidating,
		tax: {
			vatStatus: p.vat_status,
			vatId: t("vat_id"),
			taxNumber: t("tax_number"),
			businessId: t("business_id"),
			smallBusinessNote: p.vat_status === "small_business" ? t("small_business_note") : "",
			euKuId: t("eu_ku_id"),
			chVatId: t("ch_vat_id"),
			chTaxRep: s.lines("ch_tax_rep").join("\n"),
		},
		profile: { sellsToConsumers: p.sells_to_consumers },
		bank: iban
			? {
					accountHolder: t("bank_account_holder") || t("company_name"),
					iban: formatIban(iban),
					ibanCompact: compactIban(iban),
					bic: compactBic(t("bank_bic")),
					name: t("bank_name"),
				}
			: null,
		missing,
		ready: missing.length === 0,
	};
}

/**
 * Stand aus 0.2.x (Version 1) auf die aktuelle Form bringen. Die neuen Steuerfelder gab es damals
 * nicht, sie sind also wirklich leer. Ob an Verbraucher verkauft wird, stand nicht in der Sicht:
 * bis zum nächsten Seitenaufruf, der den Schnappschuss neu berechnet, ist es null (unbekannt).
 */
/** Form von Version 1, wie sie in Schnappschüssen aus 0.2.x steht. */
type SellerV1 = Omit<InvoiceSeller, "v" | "profile" | "tax"> & {
	v: number;
	tax: Omit<InvoiceSeller["tax"], "euKuId" | "chVatId" | "chTaxRep">;
};

export function upgradeSeller(seller: InvoiceSeller | SellerV1): InvoiceSeller | null {
	if (seller.v === SELLER_VERSION) return seller as InvoiceSeller;
	if (seller.v !== 1) return null;
	const old = seller as SellerV1;
	return {
		...old,
		v: SELLER_VERSION,
		tax: { ...old.tax, euKuId: "", chVatId: "", chTaxRep: "" },
		profile: { sellsToConsumers: null },
	};
}
