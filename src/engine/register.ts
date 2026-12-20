/**
 * Das Register: einzige Quelle für Felder, Rechtsformen und Profilfragen.
 * Schlüssel, Texte und Bedingungen wie im WP-Plugin „Unternehmensdaten“ (UNDT_Schema, 0.6.1),
 * damit Platzhalter und ein späterer WP-Import ohne Umschlüsseln funktionieren.
 *
 * Daraus entstehen: Zod-Prüfung (schema.ts), Formular (admin), Prüfung (audit.ts),
 * Platzhalterliste und Schnappschuss (snapshot.ts), MCP-Beschreibung.
 */

// ------------------------------------------------------------------ Listen

export const STATES = {
	BW: "Baden-Württemberg",
	BY: "Bayern",
	BE: "Berlin",
	BB: "Brandenburg",
	HB: "Bremen",
	HH: "Hamburg",
	HE: "Hessen",
	MV: "Mecklenburg-Vorpommern",
	NI: "Niedersachsen",
	NW: "Nordrhein-Westfalen",
	RP: "Rheinland-Pfalz",
	SL: "Saarland",
	SN: "Sachsen",
	ST: "Sachsen-Anhalt",
	SH: "Schleswig-Holstein",
	TH: "Thüringen",
} as const;

export type RegisterType = "" | "hra" | "hrb" | "gsr" | "pr" | "gnr" | "vr" | "stift";

export const REGISTER_TYPES: Record<Exclude<RegisterType, "">, string> = {
	hra: "Handelsregister A",
	hrb: "Handelsregister B",
	gsr: "Gesellschaftsregister",
	pr: "Partnerschaftsregister",
	gnr: "Genossenschaftsregister",
	vr: "Vereinsregister",
	stift: "Stiftungsverzeichnis",
};

export function registerLabel(key: RegisterType): string {
	return key ? REGISTER_TYPES[key] : "";
}

export interface LegalForm {
	label: string;
	register: RegisterType;
	rep: boolean;
	capital: boolean;
	board: boolean;
	second: RegisterType;
	repLabel: string;
}

function form(label: string, register: RegisterType, rep: boolean, capital: boolean, extra: Partial<LegalForm> = {}): LegalForm {
	return { label, register, rep, capital, board: false, second: "", repLabel: "Vertretungsberechtigte", ...extra };
}

export const LEGAL_FORMS = {
	sole: form("Einzelunternehmen (nicht im Register)", "", false, false),
	freelancer: form("Freiberufler / Freiberuflerin", "", false, false),
	ek: form("Eingetragener Kaufmann (e.K. / e.Kfm. / e.Kfr.)", "hra", false, false),
	gbr: form("GbR (nicht eingetragen)", "", true, false, { repLabel: "Gesellschafter" }),
	egbr: form("eGbR (eingetragene GbR, Gesellschaftsregister)", "gsr", true, false, { repLabel: "Vertretungsberechtigte Gesellschafter" }),
	partg: form("Partnerschaftsgesellschaft (PartG)", "pr", true, false, { repLabel: "Partner" }),
	partgmbb: form("PartG mbB (mit beschränkter Berufshaftung)", "pr", true, false, { repLabel: "Partner" }),
	ohg: form("OHG", "hra", true, false, { repLabel: "Vertretungsberechtigte Gesellschafter" }),
	kg: form("KG", "hra", true, false, { repLabel: "Komplementäre" }),
	gmbhcokg: form("GmbH & Co. KG", "hra", true, false, { second: "hrb", repLabel: "Geschäftsführer der Komplementär-GmbH" }),
	gmbh: form("GmbH", "hrb", true, true, { repLabel: "Geschäftsführer" }),
	ggmbh: form("gGmbH (gemeinnützig)", "hrb", true, true, { repLabel: "Geschäftsführer" }),
	ug: form("UG (haftungsbeschränkt)", "hrb", true, true, { repLabel: "Geschäftsführer" }),
	ag: form("AG", "hrb", true, true, { board: true, repLabel: "Vorstand" }),
	se: form("SE (Europäische Gesellschaft)", "hrb", true, true, { board: true, repLabel: "Vorstand" }),
	eg: form("eG (Genossenschaft)", "gnr", true, false, { board: true, repLabel: "Vorstand" }),
	ev: form("e. V. (eingetragener Verein)", "vr", true, false, { repLabel: "Vertretungsberechtigter Vorstand" }),
	stiftung: form("Stiftung", "stift", true, false, { repLabel: "Vorstand" }),
	mvz: form("MVZ (Medizinisches Versorgungszentrum)", "hrb", true, true, { repLabel: "Geschäftsführer" }),
	koer: form("Körperschaft des öffentlichen Rechts", "", true, false, { repLabel: "Vertretungsberechtigte" }),
} as const satisfies Record<string, LegalForm>;

export type LegalFormKey = keyof typeof LEGAL_FORMS;
export const LEGAL_FORM_KEYS = Object.keys(LEGAL_FORMS) as [LegalFormKey, ...LegalFormKey[]];

export function legalForm(key: string | undefined): LegalForm {
	return key && Object.hasOwn(LEGAL_FORMS, key) ? LEGAL_FORMS[key as LegalFormKey] : LEGAL_FORMS.sole;
}

// ------------------------------------------------------------------ Profil (Rechtsform-Fragen)

export const VAT_STATUS = ["none", "standard", "small_business"] as const;
export const VSBG_PARTICIPATION = ["no", "voluntary", "obliged"] as const;

export interface Profile {
	legal_form: LegalFormKey;
	is_regulated: boolean;
	is_medical: boolean;
	needs_authority: boolean;
	sells_to_consumers: boolean;
	has_editorial: boolean;
	vat_status: (typeof VAT_STATUS)[number];
	has_liability_ins: boolean;
	is_liquidating: boolean;
	vsbg_participation: (typeof VSBG_PARTICIPATION)[number];
	vsbg_exempt: boolean;
	bfsg_exempt: boolean;
}

export const PROFILE_DEFAULTS: Profile = {
	legal_form: "sole",
	is_regulated: false,
	is_medical: false,
	needs_authority: false,
	sells_to_consumers: false,
	has_editorial: false,
	vat_status: "none",
	has_liability_ins: false,
	is_liquidating: false,
	vsbg_participation: "no",
	vsbg_exempt: false,
	bfsg_exempt: false,
};

/** Bedingung: UND über die Schlüssel, ODER innerhalb einer Liste. `_…` wird aus der Rechtsform abgeleitet. */
export type When = Partial<{
	legal_form: readonly LegalFormKey[];
	vat_status: readonly Profile["vat_status"][];
	vsbg_participation: readonly Profile["vsbg_participation"][];
	is_regulated: boolean;
	is_medical: boolean;
	needs_authority: boolean;
	sells_to_consumers: boolean;
	has_editorial: boolean;
	has_liability_ins: boolean;
	is_liquidating: boolean;
	_has_register: boolean;
	_needs_rep: boolean;
	_has_capital: boolean;
	_has_board: boolean;
}>;

export interface ProfileQuestion {
	label: string;
	type: "select" | "checkbox";
	choices?: Record<string, string>;
	help?: string;
	basis?: string;
	when?: When;
	full?: boolean;
}

const COMPANIES: readonly LegalFormKey[] = LEGAL_FORM_KEYS.filter((k) => !["sole", "freelancer", "ek"].includes(k));

export const PROFILE_QUESTIONS: Record<keyof Profile, ProfileQuestion> = {
	legal_form: {
		label: "Welche Rechtsform hat das Unternehmen?",
		type: "select",
		choices: Object.fromEntries(LEGAL_FORM_KEYS.map((k) => [k, LEGAL_FORMS[k].label])),
		help: "Steuert, welche Register-, Vertretungs- und Kapitalangaben verlangt werden.",
		full: true,
	},
	is_regulated: {
		label: "Wird ein reglementierter Beruf ausgeübt?",
		type: "checkbox",
		help: "Ärzte, Zahnärzte, Apotheker, Tierärzte, Psychotherapeuten, Rechtsanwälte, Steuerberater, Wirtschaftsprüfer, Architekten, Notare, beratende Ingenieure. Schaltet Kammer, Berufsbezeichnung und berufsrechtliche Regelungen frei.",
		basis: "§ 5 Abs. 1 Nr. 5 DDG",
	},
	is_medical: {
		label: "Heilberuf (Arzt, Zahnarzt, Psychotherapeut, MVZ)?",
		type: "checkbox",
		help: "Ergänzt Facharztbezeichnung, Kassenärztliche Vereinigung und ärztliche Leitung.",
		when: { is_regulated: true },
	},
	needs_authority: {
		label: "Ist die Tätigkeit erlaubnispflichtig?",
		type: "checkbox",
		help: "Makler (§ 34c GewO), Versicherungsvermittler (§ 34d), Finanzanlagenvermittler (§ 34f), Bewachung (§ 34a), Gastronomie, zulassungspflichtiges Handwerk. Schaltet die Aufsichtsbehörde frei.",
		basis: "§ 5 Abs. 1 Nr. 3 DDG",
	},
	sells_to_consumers: {
		label: "Werden Verträge mit Verbrauchern geschlossen?",
		type: "checkbox",
		help: "Schaltet den Hinweis zur Verbraucherstreitbeilegung frei.",
		basis: "§ 36 VSBG",
	},
	vsbg_exempt: {
		label: "Zum 31.12. des Vorjahres zehn oder weniger Personen beschäftigt?",
		type: "checkbox",
		help: "Befreit von der allgemeinen Informationspflicht nach § 36 VSBG. Die Pflicht aus § 37 VSBG im konkreten Streitfall bleibt davon unberührt.",
		when: { sells_to_consumers: true },
	},
	vsbg_participation: {
		label: "Teilnahme an der Verbraucherschlichtung",
		type: "select",
		choices: { no: "Nicht bereit und nicht verpflichtet", voluntary: "Freiwillig bereit", obliged: "Gesetzlich verpflichtet" },
		when: { sells_to_consumers: true },
	},
	has_editorial: {
		label: "Gibt es journalistisch-redaktionelle Inhalte (Blog, Magazin, News)?",
		type: "checkbox",
		help: "Verlangt einen Verantwortlichen für den Inhalt mit Name und Anschrift. Wird sehr häufig vergessen.",
		basis: "§ 18 Abs. 2 MStV",
	},
	vat_status: {
		label: "Umsatzsteuerlicher Status",
		type: "select",
		choices: {
			none: "Keine Angabe / nicht zutreffend",
			standard: "Regelbesteuert, USt-IdNr. vorhanden",
			small_business: "Kleinunternehmer nach § 19 UStG",
		},
	},
	has_liability_ins: {
		label: "Besteht eine Berufshaftpflichtversicherung?",
		type: "checkbox",
		help: "Dienstleister müssen dann Name, Anschrift des Versicherers und den räumlichen Geltungsbereich angeben.",
		basis: "§ 2 Abs. 1 Nr. 11 DL-InfoV",
	},
	is_liquidating: {
		label: "Befindet sich die Gesellschaft in Abwicklung oder Liquidation?",
		type: "checkbox",
		// Einzelunternehmen, Freiberufler und e.K. werden nicht abgewickelt.
		when: { legal_form: COMPANIES },
		basis: "§ 5 Abs. 1 Nr. 7 DDG",
	},
	bfsg_exempt: {
		label: "Kleinstunternehmen im Sinne des BFSG?",
		type: "checkbox",
		help: "Weniger als 10 Beschäftigte UND höchstens 2 Mio. Euro Jahresumsatz oder Bilanzsumme. Beides muss gleichzeitig zutreffen, und die Ausnahme gilt nur für Dienstleistungen, nicht für in Verkehr gebrachte Produkte.",
		basis: "§ 3 Abs. 3 BFSG",
	},
};

/** Reihenfolge der Fragen auf der Rechtsform-Karte (wie WP). */
export const PROFILE_ORDER = Object.keys(PROFILE_QUESTIONS) as (keyof Profile)[];

// ------------------------------------------------------------------ Bedingungen

/**
 * Profil, in dem Antworten auf Fragen, die gerade nicht gelten, auf die Voreinstellung zurückfallen.
 * Beispiel: „Heilberuf“ bleibt gespeichert, zählt aber nicht, solange kein reglementierter Beruf gewählt ist.
 */
export function effectiveProfile(profile: Profile): Profile {
	const out = { ...profile };
	for (const key of PROFILE_ORDER) {
		const q = PROFILE_QUESTIONS[key];
		if (q.when && !applies(q.when, out)) (out as Record<string, unknown>)[key] = PROFILE_DEFAULTS[key];
	}
	return out;
}

export function applies(when: When | undefined, profile: Profile): boolean {
	if (!when) return true;
	const lf = legalForm(profile.legal_form);
	for (const [key, expected] of Object.entries(when)) {
		let actual: unknown;
		switch (key) {
			case "_has_register":
				actual = lf.register !== "";
				break;
			case "_needs_rep":
				actual = lf.rep;
				break;
			case "_has_capital":
				actual = lf.capital;
				break;
			case "_has_board":
				actual = lf.board;
				break;
			default:
				actual = (profile as unknown as Record<string, unknown>)[key];
		}
		if (Array.isArray(expected)) {
			if (!expected.includes(String(actual))) return false;
		} else if (typeof expected === "boolean") {
			if (Boolean(actual) !== expected) return false;
		}
	}
	return true;
}

// ------------------------------------------------------------------ Abschnitte und Karten

export const SECTIONS = {
	identity: "Wer du bist",
	address: "Anschrift",
	contact: "So erreicht man dich",
	register: "Registereintrag",
	register2: "Zweiter Registereintrag",
	representation: "Vertretung",
	capital: "Kapital und Abwicklung",
	tax: "Steuerliche Angaben",
	bank: "Bankverbindung",
	profession: "Dein Beruf",
	chamber: "Kammer und Berufsrecht",
	authority: "Aufsichtsbehörde",
	insurance: "Berufshaftpflichtversicherung",
	editorial: "Verantwortlich für Inhalte",
	vsbg: "Verbraucherstreitbeilegung",
	privacy: "Datenschutz",
	pages: "Rechtsseiten",
} as const;

export type SectionKey = keyof typeof SECTIONS;

/** Registerkarten der Seite „Firma“ (wie UNDT_Company_View::tabs). */
export const COMPANY_TABS = {
	address: { label: "Anschrift", sections: ["identity", "address"] },
	contact: { label: "Kontakt", sections: ["contact"] },
	tax: { label: "Steuer", sections: ["register", "register2", "representation", "capital", "tax"] },
	bank: { label: "Bank", sections: ["bank"] },
	profession: { label: "Beruf", sections: ["profession", "chamber", "authority", "insurance"] },
	content: { label: "Inhalte & Datenschutz", sections: ["editorial", "vsbg", "privacy", "pages"] },
} as const satisfies Record<string, { label: string; sections: readonly SectionKey[] }>;

export type CompanyTab = keyof typeof COMPANY_TABS;

export function tabOf(section: SectionKey): CompanyTab {
	for (const [tab, def] of Object.entries(COMPANY_TABS)) {
		if ((def.sections as readonly string[]).includes(section)) return tab as CompanyTab;
	}
	return "address";
}

/** Aufklappbare Gruppen für seltene Felder. */
export const MORE_GROUPS = {
	maps: { summary: "Kartenlinks", note: "Werden aus der Anschrift erzeugt" },
	contact: { summary: "Weitere Kontaktwege", note: "Telefax, Website" },
	chamber: { summary: "Mehr zur Kammer", note: "Anschrift, Website, KV" },
	dpo: { summary: "Datenschutzbeauftragter", note: "Ab 20 Personen, die mit Daten arbeiten" },
} as const;

// ------------------------------------------------------------------ Felder

export type FieldType = "text" | "textarea" | "list" | "email" | "tel" | "url" | "select" | "page";

export interface FieldDef {
	label: string;
	type: FieldType;
	section: SectionKey;
	required?: boolean;
	basis?: string;
	help?: string;
	when?: When;
	default?: string;
	/** Als Platzhalter und auf der Website verfügbar (WP: shortcode). */
	public?: boolean;
	choices?: Record<string, string>;
	/** Felder mit gleichem pair teilen sich eine Formularzeile. */
	pair?: string;
	pairLabel?: string;
	/** Seltene Felder in einer aufklappbaren Gruppe. */
	more?: keyof typeof MORE_GROUPS;
	/** Ohne den Hinweis „optional“, obwohl keine Pflicht. */
	quiet?: boolean;
	/** Eigene Darstellung: country (Auswahl, gespeichert als Text), profession (Auswahl der Berufe oder eigener Text). */
	control?: "country" | "profession";
	/** Nur intern gespeichert (etwa die übernommene Kammer), kein Formularfeld und kein Platzhalter. */
	hidden?: boolean;
	/** Erwartetes Format (ohne Groß-/Kleinschreibung), mit Hinweis bei Abweichung. */
	pattern?: string;
	patternHint?: string;
	/** Leerer Wert wird aus anderen Angaben gebildet. */
	derived?: "maps";
	/** Eigene Prüfung mit Normalisierung (checks.ts), statt pattern. */
	check?: "iban" | "bic" | "tax_number" | "eu_ku_id" | "ch_vat_id";
	/** Gilt nur, wenn dieses andere Feld befüllt ist (etwa der Steuervertreter zur MWST-Nummer). */
	requires?: string;
	/** Höchstlänge; Standard 300, mehrzeilig 2000. */
	max?: number;
}

const DDG_1 = "§ 5 Abs. 1 Nr. 1 DDG";
const DDG_4 = "§ 5 Abs. 1 Nr. 4 DDG";
const DDG_5 = "§ 5 Abs. 1 Nr. 5 DDG";
const DL_INFOV = "§ 2 Abs. 1 Nr. 11 DL-InfoV";
const REGULATED: When = { is_regulated: true };

export const FIELDS = {
	// ----------------------------------------------------------- Unternehmen
	company_name: {
		label: "Firma / Name",
		type: "text",
		section: "identity",
		required: true,
		basis: DDG_1,
		help: "Vollständiger Name einschließlich Rechtsformzusatz, genau wie im Register eingetragen.",
	},
	owner_name: {
		label: "Inhaber / Inhaberin",
		type: "text",
		section: "identity",
		required: true,
		basis: DDG_1,
		when: { legal_form: ["sole", "freelancer", "ek"] },
		help: "Vor- und Nachname der natürlichen Person. Bei Einzelunternehmen zwingend, ein Fantasiename allein genügt nicht.",
	},
	street: {
		label: "Straße und Hausnummer",
		type: "text",
		section: "address",
		required: true,
		basis: DDG_1,
		help: "Ladungsfähige Anschrift. Ein Postfach genügt nicht.",
	},
	address_addition: { label: "Adresszusatz", type: "text", section: "address", help: "Etwa c/o, Etage oder Gebäude." },
	postal_code: {
		label: "Postleitzahl",
		type: "text",
		section: "address",
		pair: "locality",
		pairLabel: "Postleitzahl und Ort",
		required: true,
		basis: DDG_1,
		pattern: "^[0-9A-Z -]{3,10}$",
		patternHint: "Die Postleitzahl sieht nicht richtig aus.",
		max: 10,
	},
	city: { label: "Ort", type: "text", section: "address", pair: "locality", required: true, basis: DDG_1 },
	country: {
		label: "Land",
		type: "text",
		section: "address",
		control: "country",
		quiet: true,
		max: 60,
		help: "Leer lassen, wenn die Anschrift im Inland liegt und das Land nicht ausgegeben werden soll.",
	},
	state: {
		label: "Bundesland",
		type: "select",
		section: "address",
		choices: STATES,
		quiet: true,
		// Steuert Vorschläge, etwa die Datenschutz-Aufsichtsbehörde. Keine Ausgabe auf der Website.
		public: false,
		help: "Davon hängen Vorschläge ab, etwa die zuständige Datenschutz-Aufsichtsbehörde.",
	},
	maps_google: {
		label: "Google Maps",
		type: "url",
		section: "address",
		more: "maps",
		pair: "maps",
		pairLabel: "Kartenlinks",
		derived: "maps",
		help: "Link zum Eintrag, etwa über „Teilen“ in Google Maps. Leer gelassen, entsteht eine Suche nach Firma und Anschrift.",
	},
	maps_apple: {
		label: "Apple Maps",
		type: "url",
		section: "address",
		more: "maps",
		pair: "maps",
		derived: "maps",
		help: "Link zum Eintrag in Apple Maps. Leer gelassen, zeigt der Link die Anschrift mit dem Firmennamen.",
	},

	// ----------------------------------------------------------- Kontakt
	email: {
		label: "E-Mail-Adresse",
		type: "email",
		section: "contact",
		required: true,
		basis: "§ 5 Abs. 1 Nr. 2 DDG",
		help: "Zwingend. Ein reines Kontaktformular ersetzt die E-Mail-Adresse nicht.",
	},
	phone: {
		// Teil des zweiten Kontaktwegs, deshalb ohne „optional“.
		label: "Telefon",
		type: "tel",
		section: "contact",
		quiet: true,
		basis: "§ 5 Abs. 1 Nr. 2 DDG",
		help: "Zweiter, schneller Kommunikationsweg. Alternativ genügt nach dem EuGH-Urteil C-649/17 ein Kontaktformular mit zugesagter Antwort binnen 60 Minuten.",
	},
	fax: { label: "Telefax", type: "tel", section: "contact", more: "contact" },
	contact_form_url: {
		label: "URL des Kontaktformulars",
		type: "url",
		section: "contact",
		help: "Kann den zweiten Kommunikationsweg abdecken, wenn keine Telefonnummer veröffentlicht wird.",
	},
	website: { label: "Website", type: "url", section: "contact", more: "contact" },

	// ----------------------------------------------------------- Register und Vertretung
	register_court: {
		label: "Registergericht",
		type: "text",
		section: "register",
		pair: "register",
		pairLabel: "Registergericht und Nummer",
		required: true,
		basis: DDG_4,
		when: { _has_register: true },
		help: "Etwa Amtsgericht München.",
	},
	register_number: {
		label: "Registernummer",
		type: "text",
		section: "register",
		pair: "register",
		required: true,
		basis: DDG_4,
		when: { _has_register: true },
		help: "Etwa HRB 123456.",
	},
	complementary_name: {
		label: "Name der Komplementär-GmbH",
		type: "text",
		section: "register2",
		required: true,
		basis: `${DDG_4}, § 125a HGB`,
		when: { legal_form: ["gmbhcokg"] },
	},
	register_court_2: {
		label: "Registergericht der Komplementär-GmbH",
		type: "text",
		section: "register2",
		required: true,
		basis: `${DDG_4}, § 125a HGB`,
		when: { legal_form: ["gmbhcokg"] },
	},
	register_number_2: {
		label: "Registernummer der Komplementär-GmbH",
		type: "text",
		section: "register2",
		required: true,
		basis: `${DDG_4}, § 125a HGB`,
		when: { legal_form: ["gmbhcokg"] },
		help: "Die KG steht im Handelsregister A, die Komplementär-GmbH zusätzlich im Handelsregister B. Beide Eintragungen gehören ins Impressum.",
	},
	representatives: {
		label: "Vertretungsberechtigte",
		type: "list",
		section: "representation",
		required: true,
		basis: `${DDG_1}, § 35a GmbHG, § 80 AktG`,
		when: { _needs_rep: true },
		help: "Eine Person pro Zeile. Es müssen alle Vertretungsberechtigten genannt werden, nicht nur eine Auswahl.",
	},
	board_chair: {
		label: "Vorsitzender des Aufsichtsrats",
		type: "text",
		section: "representation",
		basis: "§ 80 AktG",
		when: { _has_board: true },
	},
	share_capital: {
		label: "Stamm- bzw. Grundkapital",
		type: "text",
		section: "capital",
		pair: "capital",
		pairLabel: "Kapital und ausstehende Einlagen",
		basis: DDG_1,
		when: { _has_capital: true },
		help: "Freiwillig. Sobald das Kapital genannt wird, müssen auch ausstehende Einlagen angegeben werden.",
	},
	outstanding_contributions: {
		label: "Gesamtbetrag der ausstehenden Einlagen",
		type: "text",
		section: "capital",
		pair: "capital",
		basis: DDG_1,
		when: { _has_capital: true },
		help: "Nur auszufüllen, wenn nicht alle in Geld zu leistenden Einlagen eingezahlt sind.",
	},
	liquidator: {
		label: "Liquidator / Abwickler",
		type: "list",
		section: "capital",
		required: true,
		basis: "§ 5 Abs. 1 Nr. 7 DDG",
		when: { is_liquidating: true },
	},
	vat_id: {
		label: "Umsatzsteuer-Identifikationsnummer",
		type: "text",
		section: "tax",
		pair: "taxids",
		pairLabel: "Steuerliche Kennnummern",
		required: true,
		basis: "§ 5 Abs. 1 Nr. 6 DDG, § 27a UStG",
		when: { vat_status: ["standard"] },
		pattern: "^[A-Z]{2}[0-9A-Z+*. ]{2,13}$",
		patternHint: "Das Format stimmt nicht, etwa DE123456789.",
		max: 20,
		help: "Format DE123456789. Nur angeben, wenn tatsächlich vorhanden.",
	},
	business_id: {
		label: "Wirtschafts-Identifikationsnummer",
		type: "text",
		section: "tax",
		pair: "taxids",
		basis: "§ 5 Abs. 1 Nr. 6 DDG, § 139c AO",
		pattern: "^DE[0-9]{9}(-[0-9]{5})?$",
		patternHint: "Das Format stimmt nicht: DE, neun Ziffern und optional -00001.",
		max: 20,
		help: "Format DE123456789-00001. Seit November 2024 im Rollout. Das DDG nennt sie ausdrücklich als Alternative zur USt-IdNr.",
	},
	tax_number: {
		label: "Steuernummer",
		type: "text",
		section: "tax",
		basis: "§ 14 Abs. 4 Nr. 2 UStG",
		check: "tax_number",
		max: 20,
		help: "Vom Finanzamt vergeben, etwa 12/345/67890. Steht nicht im Impressum, nur auf Rechnungen. Dort ist sie Pflicht, wenn keine USt-IdNr. angegeben ist.",
	},
	eu_ku_id: {
		label: "EU-Kleinunternehmer-Identifikationsnummer",
		type: "text",
		section: "tax",
		basis: "§ 19a UStG",
		when: { vat_status: ["small_business"] },
		check: "eu_ku_id",
		max: 20,
		help: "Format DE123456789EX. Nur nötig, wenn du die Kleinunternehmerregelung auch in anderen EU-Ländern nutzt; das Bundeszentralamt für Steuern vergibt sie auf Antrag. Steht dann auf Rechnungen in diese Länder.",
	},
	ch_vat_id: {
		label: "Schweizer MWST-Nummer",
		type: "text",
		section: "tax",
		basis: "Art. 26 MWSTG",
		check: "ch_vat_id",
		max: 24,
		help: "Format CHE-123.456.789 MWST. Nur, wenn du in der Schweiz für die Mehrwertsteuer registriert bist, etwa für Lieferungen an Schweizer Privatkunden. Die Prüfziffer wird wie im UID-Register geprüft.",
	},
	ch_tax_rep: {
		label: "Steuervertreter in der Schweiz",
		type: "textarea",
		section: "tax",
		basis: "Art. 67 MWSTG",
		requires: "ch_vat_id",
		max: 500,
		help: "Name und Anschrift, je Angabe eine Zeile. Unternehmen ohne Sitz in der Schweiz brauchen für die MWST-Registrierung einen Vertreter dort.",
	},
	small_business_note: {
		label: "Kleinunternehmer-Hinweis",
		type: "textarea",
		section: "tax",
		quiet: true,
		when: { vat_status: ["small_business"] },
		default: "Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.",
	},
	bank_account_holder: {
		label: "Kontoinhaber",
		type: "text",
		section: "bank",
		max: 140,
		help: "Wie bei der Bank hinterlegt. Leer bedeutet: Firma / Name.",
	},
	bank_iban: {
		label: "IBAN",
		type: "text",
		section: "bank",
		pair: "bankids",
		pairLabel: "IBAN und BIC",
		check: "iban",
		max: 42,
		help: "Wird mit Prüfsumme geprüft und in Vierergruppen gespeichert.",
	},
	bank_bic: { label: "BIC", type: "text", section: "bank", pair: "bankids", check: "bic", max: 16, help: "Optional, innerhalb des SEPA-Raums nicht nötig." },
	bank_name: { label: "Name der Bank", type: "text", section: "bank", max: 140 },

	// ----------------------------------------------------------- Beruf und Aufsicht
	job_title: {
		label: "Gesetzliche Berufsbezeichnung",
		type: "text",
		section: "profession",
		pair: "jobtitle",
		pairLabel: "Berufsbezeichnung und Staat der Verleihung",
		control: "profession",
		required: true,
		basis: DDG_5,
		when: REGULATED,
		help: "Die Bezeichnung, die dir per Gesetz verliehen wurde, nicht ein Titel, den du dir selbst gibst.",
	},
	job_title_country: {
		label: "Staat der Verleihung",
		type: "text",
		section: "profession",
		pair: "jobtitle",
		required: true,
		basis: DDG_5,
		when: REGULATED,
		default: "Bundesrepublik Deutschland",
		help: "Wird regelmäßig vergessen, ist aber ausdrücklich vorgeschrieben.",
	},
	specialist_title: {
		label: "Facharztbezeichnung",
		type: "text",
		section: "profession",
		when: { is_medical: true },
		help: "Nach der Weiterbildungsordnung der zuständigen Landesärztekammer.",
	},
	medical_director: { label: "Ärztliche Leitung", type: "text", section: "profession", when: { legal_form: ["mvz"] } },
	chamber_name: { label: "Zuständige Kammer", type: "text", section: "chamber", required: true, basis: DDG_5, when: REGULATED },
	chamber_ref: { label: "Übernommene Kammer", type: "text", section: "chamber", hidden: true, max: 60, when: REGULATED },
	chamber_address: { label: "Anschrift der Kammer", type: "textarea", section: "chamber", more: "chamber", when: REGULATED },
	chamber_url: { label: "Website der Kammer", type: "url", section: "chamber", more: "chamber", when: REGULATED },
	kv_name: {
		label: "Kassenärztliche Vereinigung",
		type: "text",
		section: "chamber",
		more: "chamber",
		when: { is_medical: true },
		help: "Bei Vertragsärzten anzugeben.",
	},
	prof_rules: {
		label: "Berufsrechtliche Regelungen",
		type: "list",
		section: "chamber",
		required: true,
		basis: DDG_5,
		when: REGULATED,
		help: "Eine Regelung pro Zeile, etwa Berufsordnung der Landesärztekammer Bayern, Heilberufe-Kammergesetz Bayern.",
	},
	prof_rules_url: {
		label: "Wo sind die Regelungen zugänglich?",
		type: "url",
		section: "chamber",
		required: true,
		basis: DDG_5,
		when: REGULATED,
		help: "Das DDG verlangt nicht nur die Nennung der Regelungen, sondern auch die Angabe, wie sie zugänglich sind. Ein Link genügt.",
	},
	authority_name: {
		label: "Zuständige Aufsichtsbehörde",
		type: "text",
		section: "authority",
		required: true,
		basis: "§ 5 Abs. 1 Nr. 3 DDG",
		when: { needs_authority: true },
	},
	authority_address: { label: "Anschrift der Aufsichtsbehörde", type: "textarea", section: "authority", when: { needs_authority: true } },
	authority_url: { label: "Website der Aufsichtsbehörde", type: "url", section: "authority", when: { needs_authority: true } },
	permit_note: {
		label: "Erlaubnis nach",
		type: "text",
		section: "authority",
		when: { needs_authority: true },
		help: "Etwa: Erlaubnis nach § 34c Abs. 1 Satz 1 Nr. 1 GewO.",
	},
	insurer_name: {
		label: "Berufshaftpflicht: Versicherer",
		type: "text",
		section: "insurance",
		required: true,
		basis: DL_INFOV,
		when: { has_liability_ins: true },
	},
	insurer_address: {
		label: "Berufshaftpflicht: Anschrift des Versicherers",
		type: "textarea",
		section: "insurance",
		required: true,
		basis: DL_INFOV,
		when: { has_liability_ins: true },
	},
	insurance_scope: {
		label: "Räumlicher Geltungsbereich",
		type: "text",
		section: "insurance",
		required: true,
		basis: DL_INFOV,
		when: { has_liability_ins: true },
		default: "Deutschland",
		help: "Ausdrücklich vorgeschrieben. Einschränkungen des Versicherungsschutzes müssen erkennbar sein.",
	},

	// ----------------------------------------------------------- Recht und Verbraucher
	editorial_name: {
		label: "Verantwortlich für den Inhalt: Name",
		type: "text",
		section: "editorial",
		required: true,
		basis: "§ 18 Abs. 2 MStV",
		when: { has_editorial: true },
		help: "Muss eine natürliche Person sein, die ihren ständigen Aufenthalt im Inland oder in der EU hat.",
	},
	editorial_address: {
		label: "Verantwortlich für den Inhalt: Anschrift",
		type: "textarea",
		section: "editorial",
		basis: "§ 18 Abs. 2 MStV",
		when: { has_editorial: true },
		help: "Leer lassen, wenn die Anschrift des Unternehmens übernommen werden soll.",
	},
	vsbg_authority: {
		label: "Zuständige Verbraucherschlichtungsstelle",
		type: "textarea",
		section: "vsbg",
		basis: "§ 36 Abs. 1 Nr. 2 VSBG",
		when: { vsbg_participation: ["voluntary", "obliged"] },
		help: "Name, Anschrift und Website der Stelle. Nur erforderlich, wenn eine Teilnahme erfolgt, etwa Universalschlichtungsstelle des Bundes in Kehl.",
	},
	dpo_name: {
		label: "Datenschutzbeauftragter: Name",
		type: "text",
		section: "privacy",
		more: "dpo",
		basis: "Art. 13 Abs. 1 lit. b DSGVO",
		help: "Pflicht, wenn in der Regel mindestens 20 Personen ständig mit automatisierter Verarbeitung personenbezogener Daten beschäftigt sind (§ 38 BDSG).",
	},
	dpo_email: { label: "Datenschutzbeauftragter: E-Mail", type: "email", section: "privacy", more: "dpo", basis: "Art. 13 Abs. 1 lit. b DSGVO" },
	dpo_address: { label: "Datenschutzbeauftragter: Anschrift", type: "textarea", section: "privacy", more: "dpo" },
	privacy_authority: {
		label: "Zuständige Datenschutz-Aufsichtsbehörde",
		type: "textarea",
		section: "privacy",
		basis: "Art. 13 Abs. 2 lit. d, Art. 77 DSGVO",
		help: "Die Landesbehörde am Sitz des Unternehmens. Wird für den Hinweis auf das Beschwerderecht benötigt.",
	},
	page_imprint: { label: "Seite: Impressum", type: "page", section: "pages", help: "Pfad der Seite, etwa /impressum. Wird für die Links im Footer verwendet." },
	page_privacy: { label: "Seite: Datenschutzerklärung", type: "page", section: "pages" },
	page_terms: { label: "Seite: AGB", type: "page", section: "pages" },
	page_accessibility: {
		label: "Seite: Erklärung zur Barrierefreiheit",
		type: "page",
		section: "pages",
		basis: "Anlage 3 zu §§ 14, 28 BFSG",
		help: "Seit dem 28.06.2025 für B2C-Dienstleistungen erforderlich, sofern keine Kleinstunternehmen-Ausnahme greift.",
	},
} as const satisfies Record<string, FieldDef>;

export type FieldKey = keyof typeof FIELDS;
export const FIELD_KEYS = Object.keys(FIELDS) as FieldKey[];

export function field(key: string): FieldDef | undefined {
	return Object.hasOwn(FIELDS, key) ? (FIELDS as Record<string, FieldDef>)[key] : undefined;
}

export function isPublic(def: FieldDef): boolean {
	return def.public !== false && !def.hidden;
}

/** Was Redakteure ändern dürfen: die Kontaktangaben. Alles andere nur Administratoren. */
export const EDITOR_FIELDS: readonly FieldKey[] = FIELD_KEYS.filter((k) => FIELDS[k].section === "contact");

/** Länder für die Auswahl; gespeichert wird der Name (leer = Inland, nicht ausgeben). */
export const COUNTRY_CHOICES: Record<string, string> = {
	"": "Deutschland (nicht ausgeben)",
	Deutschland: "Deutschland",
	Österreich: "Österreich",
	Schweiz: "Schweiz",
};
