import type { PortableTextBlockConfig } from "emdash";

/**
 * Blöcke für das Slash-Menü (Kategorie „Firmendaten“), Ersatz für die Shortcodes des WP-Plugins.
 * Die Felder entsprechen den Shortcode-Attributen. Gerendert über astro/index.ts (blockComponents).
 */
const level = (initial: string) => ({
	type: "select" as const,
	action_id: "heading_level",
	label: "Überschriftenebene",
	initial_value: initial,
	options: ["2", "3", "4", "5", "6"].map((v) => ({ label: `H${v}`, value: v })),
});

export const BLOCKS: PortableTextBlockConfig[] = [
	{
		type: "undt-imprint",
		label: "Impressum",
		icon: "buildings",
		description: "Vollständiges Impressum aus den Firmendaten",
		category: "Firmendaten",
		fields: [level("2")],
	},
	{
		type: "undt-address",
		label: "Anschrift",
		icon: "buildings",
		description: "Firmenanschrift aus den Firmendaten",
		category: "Firmendaten",
		fields: [
			{ type: "toggle", action_id: "inline", label: "In einer Zeile" },
			{ type: "toggle", action_id: "name", label: "Firmenname anzeigen", initial_value: true },
		],
	},
	{
		type: "undt-footer",
		label: "Footer mit Rechtslinks",
		icon: "buildings",
		description: "Anschrift, Links zu Impressum und Datenschutz, Copyright",
		category: "Firmendaten",
		fields: [
			{ type: "toggle", action_id: "address", label: "Anschrift", initial_value: true },
			{ type: "toggle", action_id: "legal", label: "Rechtslinks", initial_value: true },
			{ type: "toggle", action_id: "copyright", label: "Copyright", initial_value: true },
		],
	},
	{
		type: "undt-legal-links",
		label: "Rechtslinks",
		icon: "link",
		description: "Links zu Impressum, Datenschutz, AGB und Barrierefreiheit",
		category: "Firmendaten",
		fields: [{ type: "toggle", action_id: "stack", label: "Untereinander" }],
	},
	{
		type: "undt-privacy",
		label: "Datenschutz-Baustein",
		icon: "buildings",
		description: "Verantwortlicher, Datenschutzbeauftragter oder Aufsichtsbehörde für die Datenschutzerklärung",
		category: "Firmendaten",
		fields: [
			{
				type: "select",
				action_id: "name",
				label: "Baustein",
				initial_value: "controller",
				options: [
					{ label: "Verantwortlicher", value: "controller" },
					{ label: "Datenschutzbeauftragter", value: "dpo" },
					{ label: "Aufsichtsbehörde", value: "authority" },
				],
			},
			level("3"),
			{ type: "toggle", action_id: "bare", label: "Ohne Überschrift" },
		],
	},
	{
		type: "undt-hours",
		label: "Öffnungszeiten",
		icon: "clock",
		description: "Wochenzeiten mit Mittagspause, Hinweis und abweichenden Zeiten",
		category: "Firmendaten",
		fields: [
			level("3"),
			{ type: "toggle", action_id: "short", label: "Tage abkürzen (Mo – Fr)", initial_value: true },
			{ type: "toggle", action_id: "group", label: "Gleiche Tage zusammenfassen", initial_value: true },
			{ type: "toggle", action_id: "special", label: "Abweichende Zeiten zeigen", initial_value: true },
			{ type: "toggle", action_id: "note", label: "Hinweis zeigen", initial_value: true },
		],
	},
	{
		type: "undt-hours-today",
		label: "Heutige Öffnungszeiten",
		icon: "clock",
		description: "Die heute geltenden Zeiten in einer Zeile, Feiertage eingerechnet",
		category: "Firmendaten",
		fields: [
			{ type: "text_input", action_id: "prefix", label: "Text davor", placeholder: "Heute:" },
			{ type: "text_input", action_id: "closed_text", label: "Text, wenn geschlossen", placeholder: "wie unter Öffnungszeiten eingestellt" },
		],
	},
	{
		type: "undt-open-now",
		label: "Jetzt geöffnet",
		icon: "clock",
		description: "Zeigt „Jetzt geöffnet“ oder „Zurzeit geschlossen“, auch auf gecachten Seiten aktuell",
		category: "Firmendaten",
		fields: [
			{ type: "text_input", action_id: "open_text", label: "Text, wenn geöffnet", placeholder: "Jetzt geöffnet" },
			{ type: "text_input", action_id: "closed_text", label: "Text, wenn geschlossen", placeholder: "Zurzeit geschlossen" },
		],
	},
	{
		type: "undt-prices",
		label: "Preisliste",
		icon: "tag",
		description: "Preise & Leistungen mit Hinweis zur Umsatzsteuer",
		category: "Firmendaten",
		fields: [
			level("3"),
			{ type: "text_input", action_id: "group", label: "Nur diese Gruppe", placeholder: "leer = alle" },
			{ type: "toggle", action_id: "intro", label: "Einleitung zeigen", initial_value: true },
			{ type: "toggle", action_id: "footnote", label: "Hinweis zur Umsatzsteuer zeigen", initial_value: true },
		],
	},
	{
		type: "undt-faq",
		label: "FAQ",
		icon: "question",
		description: "Häufige Fragen, aufklappbar oder ausgeschrieben",
		category: "Firmendaten",
		fields: [
			level("2"),
			{ type: "text_input", action_id: "group", label: "Nur diese Gruppe", placeholder: "leer = alle" },
			{
				type: "select",
				action_id: "style",
				label: "Darstellung",
				initial_value: "",
				options: [
					{ label: "Wie eingestellt", value: "" },
					{ label: "Aufklappbar", value: "details" },
					{ label: "Ausgeschrieben", value: "dl" },
				],
			},
		],
	},
	{
		type: "undt-social",
		label: "Social Media",
		icon: "share-network",
		description: "Links zu den Social-Media-Profilen",
		category: "Firmendaten",
		fields: [
			{ type: "text_input", action_id: "label", label: "Name für Screenreader", placeholder: "Social Media" },
			{
				type: "select",
				action_id: "layout",
				label: "Anordnung",
				initial_value: "",
				options: [
					{ label: "Wie eingestellt", value: "" },
					{ label: "Untereinander", value: "list" },
					{ label: "Nebeneinander", value: "row" },
				],
			},
		],
	},
	{
		type: "undt-banner",
		label: "Infobanner",
		icon: "megaphone",
		description: "Der Hinweis aus Firmendaten › Infobanner an dieser Stelle (wenn er nicht automatisch oben steht)",
		category: "Firmendaten",
	},
];
