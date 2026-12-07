/**
 * Register der Inhaltsbereiche (Port von UNDT_Modules): Öffnungszeiten, Preise, Social, FAQ, Infobanner,
 * Suchmaschinen. Schlüssel wie im WP-Plugin, damit ein späterer Import billig bleibt.
 *
 * Aus diesem Register entstehen Zod-Prüfung, Voreinstellungen, Formular-Texte und die MCP-Beschreibung.
 * Jede Eingabe läuft durch moduleSchemas: Längen und Anzahl begrenzt, kein HTML, Zeiten und Daten geprüft.
 */
import { z } from "zod";
import { DAY_KEYS, emptyWeek, SLOTS, window, type DayKey, type WeekHours } from "./hours";
import { date, link, multiline, requiredDate, requiredUrl, text, time } from "./sanitize";

export const MODULE_KEYS = ["hours", "prices", "social", "faq", "banner", "seo"] as const;
export type ModuleKey = (typeof MODULE_KEYS)[number];

export interface ModuleMeta {
	label: string;
	intro: string;
	/** Redakteure dürfen den Bereich pflegen (Suchmaschinen nur Administratoren) */
	editor: boolean;
	/** Beschreibung in den Einstellungen */
	desc: string;
}

export const MODULES: Record<ModuleKey, ModuleMeta> = {
	hours: { label: "Öffnungszeiten", intro: "Reguläre Zeiten, Feiertage und Urlaub.", editor: true, desc: "Zeiten mit Mittagspause, Feiertage, Jetzt geöffnet" },
	prices: { label: "Preise & Leistungen", intro: "Preisliste mit Gruppen und Hinweis zur Umsatzsteuer.", editor: true, desc: "Preisliste mit Hinweis nach § 3 PAngV" },
	social: { label: "Social Media", intro: "Profile für Footer, Kontaktseite und Suchmaschinen.", editor: true, desc: "Profile mit rel=\"me\" und für sameAs" },
	faq: { label: "FAQ", intro: "Häufige Fragen, aufklappbar oder ausgeschrieben.", editor: true, desc: "Fragen und Antworten, aufklappbar" },
	banner: { label: "Infobanner", intro: "Ein Hinweis am Seitenanfang, mit Zeitraum und schließbar.", editor: true, desc: "Hinweis am Seitenanfang mit Zeitraum" },
	seo: { label: "Suchmaschinen", intro: "Name, Anschrift, Öffnungszeiten und Profile als strukturierte Daten.", editor: false, desc: "Strukturierte Daten (JSON-LD) für Google" },
};

/** Redakteure dürfen diese Bereiche ändern. */
export const EDITOR_MODULES: readonly ModuleKey[] = MODULE_KEYS.filter((k) => MODULES[k].editor);

// ------------------------------------------------------------------ Listen

export const PLATFORMS: Record<string, string> = {
	facebook: "Facebook",
	instagram: "Instagram",
	linkedin: "LinkedIn",
	x: "X",
	youtube: "YouTube",
	tiktok: "TikTok",
	pinterest: "Pinterest",
	xing: "Xing",
	whatsapp: "WhatsApp",
	threads: "Threads",
	bluesky: "Bluesky",
	mastodon: "Mastodon",
	github: "GitHub",
	spotify: "Spotify",
	telegram: "Telegram",
	vimeo: "Vimeo",
	kununu: "kununu",
	other: "Andere",
};
const PLATFORM_KEYS = Object.keys(PLATFORMS) as [string, ...string[]];

/** Rechnernamen je Plattform; der Rechner selbst und jede Subdomain passen. */
export const PLATFORM_HOSTS: Record<string, string[]> = {
	facebook: ["facebook.com", "fb.com", "fb.me"],
	instagram: ["instagram.com", "instagr.am"],
	linkedin: ["linkedin.com", "lnkd.in"],
	x: ["x.com", "twitter.com"],
	youtube: ["youtube.com", "youtu.be"],
	tiktok: ["tiktok.com"],
	pinterest: ["pinterest.com", "pinterest.de", "pin.it"],
	xing: ["xing.com"],
	whatsapp: ["whatsapp.com", "wa.me"],
	threads: ["threads.net", "threads.com"],
	bluesky: ["bsky.app"],
	mastodon: ["mastodon.social", "mastodon.online", "mstdn.social"],
	github: ["github.com"],
	spotify: ["spotify.com"],
	telegram: ["t.me", "telegram.me", "telegram.org"],
	vimeo: ["vimeo.com"],
	kununu: ["kununu.com"],
};

/**
 * Plattform an der Adresse erkennen. Mastodon läuft auf vielen Servern: /@name auf einem sonst
 * unbekannten Rechner gilt als Mastodon. Leer ohne Adresse, „other“ wenn unbekannt.
 */
export function detectPlatform(raw: string): string {
	let value = raw.trim();
	if (!value) return "";
	if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) value = `https://${value}`;
	let host = "";
	let path = "";
	try {
		const u = new URL(value);
		host = u.hostname.toLowerCase().replace(/^(www|m|mobile)\./, "");
		path = u.pathname;
	} catch {
		return "other";
	}
	for (const [platform, hosts] of Object.entries(PLATFORM_HOSTS)) {
		if (hosts.some((h) => host === h || host.endsWith(`.${h}`))) return platform;
	}
	if (host && /^\/@[A-Za-z0-9_.]+\/?$/.test(path)) return "mastodon";
	return "other";
}

/** Schema.org-Typen; die ersten sieben decken die meisten Kunden ab. */
export const SCHEMA_TYPES: Record<string, string> = {
	Organization: "Organisation (allgemein)",
	LocalBusiness: "Geschäft oder Büro vor Ort",
	Physician: "Arztpraxis",
	Dentist: "Zahnarztpraxis",
	VeterinaryCare: "Tierarztpraxis",
	Attorney: "Kanzlei",
	NGO: "Verein oder gemeinnützige Organisation",
	ProfessionalService: "Dienstleistung",
	MedicalClinic: "Praxis mit mehreren Ärzten, MVZ",
	Pharmacy: "Apotheke",
	LegalService: "Rechtsdienstleistung",
	AccountingService: "Steuerberatung",
	Restaurant: "Restaurant oder Café",
	Store: "Einzelhandel",
	HomeAndConstructionBusiness: "Handwerk",
	HealthAndBeautyBusiness: "Salon oder Kosmetik",
	SportsActivityLocation: "Studio oder Sportstätte",
	EducationalOrganization: "Bildung",
};
const SCHEMA_TYPE_KEYS = Object.keys(SCHEMA_TYPES) as [string, ...string[]];

export const BANNER_TYPES = { neutral: "Neutral", info: "Info", warning: "Warnung" } as const;

// ------------------------------------------------------------------ Hilfen

const bool = () => z.boolean();
const MAX = { special: 100, prices: 200, social: 30, faq: 100 } as const;

/** Zeitfenster prüfen: beide Zeiten oder keine, gleiche Zeiten nur 00:00 (rund um die Uhr). */
const slotSchema = z
	.object({ from: time(), to: time() })
	.strict()
	.superRefine((s, ctx) => {
		if ((s.from === "") !== (s.to === "")) ctx.addIssue({ code: "custom", message: "Bitte Beginn und Ende angeben." });
		else if (s.from && s.from === s.to && s.from !== "00:00") ctx.addIssue({ code: "custom", message: "Beginn und Ende sind gleich." });
	})
	.transform((s) => window(s.from, s.to) ?? { from: "", to: "" });

const daySchema = z
	.object({ closed: bool(), slots: z.array(slotSchema).max(SLOTS) })
	.strict()
	.transform((d) => ({ closed: d.closed, slots: Array.from({ length: SLOTS }, (_, i) => d.slots[i] ?? { from: "", to: "" }) }));

const weekSchema = z
	.object(Object.fromEntries(DAY_KEYS.map((d) => [d, daySchema])) as Record<DayKey, typeof daySchema>)
	.strict() as unknown as z.ZodType<WeekHours>;

const specialSchema = z
	.object({ date: requiredDate(), closed: bool(), from: time(), to: time(), note: text(120) })
	.strict()
	.superRefine((s, ctx) => {
		if (s.closed) return;
		if ((s.from === "") !== (s.to === "")) ctx.addIssue({ code: "custom", path: ["to"], message: "Bitte Beginn und Ende angeben oder „Geschlossen“ wählen." });
		else if (s.from && s.from === s.to && s.from !== "00:00") ctx.addIssue({ code: "custom", path: ["to"], message: "Beginn und Ende sind gleich." });
	})
	.transform((s) => {
		const w = s.closed ? null : window(s.from, s.to);
		// Ohne Uhrzeiten gilt der Tag als geschlossen; so zeigt die Admin-Seite, was die Website ausgibt.
		return w ? { ...s, closed: false, from: w.from, to: w.to } : { ...s, closed: true, from: "", to: "" };
	});

// ------------------------------------------------------------------ Bereiche

export const hoursSchema = z
	.object({
		days: weekSchema,
		special: z.array(specialSchema).max(MAX.special, `Höchstens ${MAX.special} Termine`),
		note: multiline(1000),
		suffix: text(20),
		closed_label: text(40),
		day_language: z.enum(["de", "site"]),
	})
	.strict();

const priceItem = z.object({ group: text(100), label: text(200), price: text(60), note: text(200) }).strict();
export const pricesSchema = z
	.object({
		intro: multiline(2000),
		items: z
			.array(priceItem)
			.max(MAX.prices, `Höchstens ${MAX.prices} Positionen`)
			.transform((rows) => rows.filter((r) => r.label !== "" || r.price !== "")),
		vat_note: bool(),
		footnote: multiline(1000),
	})
	.strict();

const socialItem = z.object({ platform: z.enum(PLATFORM_KEYS, "Unbekannte Plattform"), label: text(80), url: requiredUrl() }).strict();
export const socialSchema = z
	.object({
		items: z.array(socialItem).max(MAX.social, `Höchstens ${MAX.social} Profile`),
		layout: z.enum(["list", "row"]),
		show_icons: bool(),
		show_labels: bool(),
		rel_me: bool(),
		new_tab: bool(),
		new_tab_icon: bool(),
	})
	.strict();

const faqItem = z.object({ group: text(100), question: text(300).pipe(z.string().min(1, "Bitte eine Frage eintragen.")), answer: multiline(3000) }).strict();
/** front (Startseite), block (nur wo der Baustein steht) oder ein Pfad wie /fragen */
const faqTarget = z
	.string()
	.transform((v) => v.trim())
	.pipe(z.string().refine((v) => v === "front" || v === "block" || (v.length <= 300 && /^\/(?!\/)[^\s<>"'`\\]*$/.test(v)), "front, block oder ein Pfad wie /fragen"));
export const faqSchema = z
	.object({
		items: z.array(faqItem).max(MAX.faq, `Höchstens ${MAX.faq} Fragen`),
		style: z.enum(["details", "dl"]),
		open_first: bool(),
		schema_page: faqTarget,
		schema: bool(),
	})
	.strict();

/** Frühere Arten aus dem WP-Plugin: success wird info, urgent wird warning. */
const bannerType = z.preprocess((v) => (v === "success" ? "info" : v === "urgent" ? "warning" : v), z.enum(["neutral", "info", "warning"]));
export const bannerSchema = z
	.object({
		enabled: bool(),
		type: bannerType,
		text: multiline(500),
		link_text: text(80),
		link_url: link(),
		date_from: date(),
		date_to: date(),
		dismissible: bool(),
		auto_output: bool(),
	})
	.strict()
	.superRefine((b, ctx) => {
		if (b.date_from && b.date_to && b.date_to < b.date_from) ctx.addIssue({ code: "custom", path: ["date_to"], message: "„Bis“ liegt vor „Ab“." });
	});

const coordinate = (max: number) =>
	z
		.string()
		.transform((v) => v.trim().replace(",", "."))
		.pipe(
			z.string().superRefine((v, ctx) => {
				if (v === "") return;
				if (!/^-?\d{1,3}(\.\d{1,8})?$/.test(v)) ctx.addIssue({ code: "custom", message: "Eine Zahl wie 47.9312" });
				else if (Math.abs(Number(v)) > max) ctx.addIssue({ code: "custom", message: `Zwischen -${max} und ${max}` });
			}),
		);
export const seoSchema = z
	.object({
		output_mode: z.enum(["auto", "always", "never"]),
		schema_type: z.enum(SCHEMA_TYPE_KEYS, "Unbekannter Typ"),
		price_range: text(20),
		geo_lat: coordinate(90),
		geo_lng: coordinate(180),
		area_served: text(200),
		with_hours: bool(),
		with_social: bool(),
	})
	.strict();

export const moduleSchemas = {
	hours: hoursSchema,
	prices: pricesSchema,
	social: socialSchema,
	faq: faqSchema,
	banner: bannerSchema,
	seo: seoSchema,
} as const;

export const modulesSchema = z.object(moduleSchemas).strict();
export type Modules = z.infer<typeof modulesSchema>;
export type HoursModule = Modules["hours"];
export type PricesModule = Modules["prices"];
export type SocialModule = Modules["social"];
export type FaqModule = Modules["faq"];
export type BannerModule = Modules["banner"];
export type SeoModule = Modules["seo"];

/**
 * Rollen, die neben Administratoren die Angaben pflegen dürfen (EmDash-Rollenstufen aus @emdash-cms/auth).
 * Nur Rollen, die selbst veröffentlichen dürfen: Gespeichertes ist sofort auf der Website. Mitarbeitende
 * (Contributor) und Abonnenten stehen deshalb nicht zur Wahl, Administratoren dürfen ohnehin alles.
 */
export const EDITOR_ROLES = {
	editor: { label: "Redakteure", level: 40 },
	author: { label: "Autoren", level: 30 },
} as const;
export type EditorRole = keyof typeof EDITOR_ROLES;
export const EDITOR_ROLE_KEYS = Object.keys(EDITOR_ROLES) as EditorRole[];
/** Niedrigste wählbare Stufe; danach richtet sich das Mindestrecht der Routen. */
export const MIN_EDITOR_LEVEL = Math.min(...EDITOR_ROLE_KEYS.map((k) => EDITOR_ROLES[k].level));
export const DEFAULT_ROLES: EditorRole[] = ["editor"];

export const rolesSchema = z
	.array(z.enum(EDITOR_ROLE_KEYS as [EditorRole, ...EditorRole[]]))
	.max(EDITOR_ROLE_KEYS.length)
	.refine((a) => new Set(a).size === a.length, "Jede Rolle nur einmal");

/** Darf eine Person mit dieser Rollenstufe die Angaben pflegen? Verglichen wird die genaue Stufe, wie die Rolle in WP. */
export function roleMayEdit(level: number, roles: readonly EditorRole[]): boolean {
	return roles.some((r) => EDITOR_ROLES[r].level === level);
}

export const settingsSchema = z
	.object({
		modules: z.object(Object.fromEntries(MODULE_KEYS.map((k) => [k, bool()])) as Record<ModuleKey, z.ZodBoolean>).strict(),
		/** Fehlt in Daten vor Phase 3: dann wie bisher Redakteure. */
		roles: rolesSchema.default(() => [...DEFAULT_ROLES]),
	})
	.strict();
export type Settings = z.infer<typeof settingsSchema>;

/** Voreinstellungen wie im WP-Register. */
export function defaultModules(): Modules {
	return {
		hours: { days: emptyWeek(), special: [], note: "", suffix: "Uhr", closed_label: "geschlossen", day_language: "de" },
		prices: { intro: "", items: [], vat_note: true, footnote: "" },
		social: { items: [], layout: "list", show_icons: false, show_labels: true, rel_me: true, new_tab: false, new_tab_icon: true },
		faq: { items: [], style: "details", open_first: false, schema_page: "front", schema: false },
		banner: { enabled: false, type: "neutral", text: "", link_text: "", link_url: "", date_from: "", date_to: "", dismissible: true, auto_output: true },
		seo: { output_mode: "always", schema_type: "Organization", price_range: "", geo_lat: "", geo_lng: "", area_served: "", with_hours: true, with_social: true },
	};
}

export function defaultSettings(): Settings {
	return { modules: Object.fromEntries(MODULE_KEYS.map((k) => [k, true])) as Record<ModuleKey, boolean>, roles: [...DEFAULT_ROLES] };
}

// ------------------------------------------------------------------ Beschreibung (Formular, MCP)

export interface ModuleFieldInfo {
	label: string;
	help?: string;
	basis?: string;
}

/** Bezeichnungen und Hilfetexte der Bereichsfelder (aus dem WP-Register). */
export const MODULE_FIELDS: Record<ModuleKey, Record<string, ModuleFieldInfo>> = {
	hours: {
		days: {
			label: "Reguläre Zeiten",
			help: "Pro Tag sind zwei Zeitfenster möglich, etwa für eine Mittagspause. Ein Fenster über Mitternacht, etwa 22:00 bis 02:00, gehört zu dem Tag, an dem es beginnt. Rund um die Uhr geöffnet ist 00:00 bis 23:59.",
		},
		special: {
			label: "Feiertage und Urlaub",
			help: "Ein Eintrag überschreibt an diesem Datum die reguläre Zeit, ohne Uhrzeiten gilt der Tag als geschlossen. Vergangene Termine werden nicht ausgegeben.",
		},
		note: { label: "Hinweis unter den Zeiten", help: "Etwa „Termine nach Vereinbarung“." },
		suffix: { label: "Zusatz hinter der Uhrzeit" },
		closed_label: { label: "Text für geschlossen" },
		day_language: { label: "Sprache für Tage und Monate", help: "Deutsch bleibt Deutsch, auch wenn die Website auf Englisch eingestellt ist." },
	},
	prices: {
		intro: { label: "Einleitung" },
		items: { label: "Positionen", help: "Positionen mit derselben Gruppe stehen unter einer gemeinsamen Überschrift. Ohne Gruppe entsteht eine einfache Liste." },
		vat_note: { label: "Hinweis zur Umsatzsteuer darunter zeigen", basis: "§ 3 PAngV", help: "Der Hinweis kommt aus Firma › Steuer, du musst ihn nicht zweimal pflegen." },
		footnote: { label: "Eigener Text für den Hinweis", help: "Leer bleibt der Hinweis aus Firma › Steuer." },
	},
	social: {
		items: { label: "Profile", help: "Die Plattform erkennen wir an der Adresse. Die Profile fließen auch in die Angaben für Suchmaschinen ein." },
		layout: { label: "Anordnung" },
		show_icons: { label: "Symbole anzeigen", help: "Schlichte Liniensymbole in der Textfarbe deiner Website." },
		show_labels: { label: "Plattformnamen anzeigen", help: "Aus: nur Symbole. Screenreader lesen den Namen trotzdem vor." },
		rel_me: { label: "Als eigene Profile auszeichnen (rel=\"me\")", help: "Bestätigt gegenüber Mastodon und ähnlichen Diensten, dass Website und Profil zusammengehören." },
		new_tab: { label: "In neuem Tab öffnen", help: "Setzt zusätzlich rel=\"noopener\". Screenreader erfahren über den Namen des Links, dass sich ein neuer Tab öffnet." },
		new_tab_icon: { label: "Pfeil für neuen Tab", help: "Ein kleiner Pfeil hinter dem Namen zeigt, dass sich ein neuer Tab öffnet." },
	},
	faq: {
		items: { label: "Fragen", help: "Fragen mit derselben Gruppe erscheinen unter einer gemeinsamen Überschrift." },
		style: { label: "Darstellung" },
		open_first: { label: "Erste Frage aufgeklappt zeigen" },
		schema: {
			label: "Als FAQ für Google auszeichnen",
			help: "Standardmäßig aus: Google zeigt für FAQ-Auszeichnungen seit Mai 2026 keine Zusatzanzeige mehr. Gültiges schema.org bleibt es trotzdem.",
		},
		schema_page: {
			label: "Auszeichnung auf",
			help: "Wo der FAQ-Baustein steht, kommt die Auszeichnung immer mit. Zusätzlich hier: front für die Startseite, ein Pfad wie /fragen oder block für nur dort, wo der Baustein steht.",
		},
	},
	banner: {
		enabled: { label: "Banner anzeigen" },
		type: { label: "Art" },
		text: { label: "Text" },
		link_text: { label: "Linktext" },
		link_url: { label: "Ziel", help: "Ein Pfad wie /kontakt oder eine Adresse mit https://" },
		date_from: { label: "Ab" },
		date_to: { label: "Bis einschließlich", help: "Ohne Datum bleibt das Banner sichtbar, bis du es ausschaltest." },
		dismissible: { label: "Wegklicken erlauben", help: "Weggeklickt bleibt es aus, bis du den Text änderst. Gespeichert wird das nur im Browser des Besuchers." },
		auto_output: { label: "Automatisch am Seitenanfang", help: "Aus: Das Banner erscheint nur dort, wo der Baustein „Infobanner“ steht." },
	},
	seo: {
		output_mode: { label: "Strukturierte Daten ausgeben" },
		schema_type: { label: "Art der Firma", help: "LocalBusiness und die davon abgeleiteten Typen setzen eine Anschrift voraus, an der Kundschaft empfangen wird." },
		price_range: { label: "Preisniveau", help: "Etwa €€. Nur bei Geschäften vor Ort sinnvoll." },
		geo_lat: { label: "Breitengrad" },
		geo_lng: { label: "Längengrad" },
		area_served: { label: "Einzugsgebiet", help: "Etwa „Berlin und Brandenburg“." },
		with_hours: { label: "Öffnungszeiten mit ausgeben" },
		with_social: { label: "Social-Profile mit ausgeben" },
	},
};
