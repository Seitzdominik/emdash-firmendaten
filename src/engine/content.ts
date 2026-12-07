/**
 * Schnappschuss der Inhaltsbereiche: beim Speichern vorberechnet, damit Blöcke und Komponenten nur noch
 * ausgeben. Nur Datumsvergleiche („Termin schon vorbei?“, „Banner im Zeitraum?“) passieren beim Aufruf,
 * weil sie vom Tag abhängen.
 */
import {
	DAY_KEYS,
	dateLabel,
	dayLabels,
	dayRange,
	grouped,
	hasData,
	openingHoursSpecification,
	perDay,
	slotText,
	type DayKey,
	type HoursGroup,
	type Slot,
	type SpecialRow,
} from "./hours";
import { MODULE_KEYS, PLATFORMS, type ModuleKey, type Modules } from "./modules";
import type { FirmendatenData } from "./schema";
import type { Store } from "./store";

export interface HoursRow {
	short: string;
	long: string;
	closed: boolean;
	times: string[];
}
export interface SpecialOut {
	date: string;
	label: string;
	closed: boolean;
	time: string;
	note: string;
}
export interface HoursSnapshot {
	/** Fenster je Tag (geschlossen = leer), für Heute und Jetzt geöffnet */
	week: Record<DayKey, Slot[]>;
	/** Sondertermine, aufsteigend; vergangene filtert die Ausgabe nach Datum */
	special: SpecialRow[];
	specialOut: SpecialOut[];
	grouped: HoursRow[];
	perDay: HoursRow[];
	note: string;
	suffix: string;
	closedLabel: string;
}

export interface PricesSnapshot {
	intro: string;
	groups: { name: string; items: { label: string; price: string; note: string }[] }[];
	footnote: string;
}

export interface SocialSnapshot {
	items: { platform: string; label: string; url: string }[];
	layout: "list" | "row";
	rel: string;
	newTab: boolean;
	arrow: boolean;
	/** Symbole zeigen (engine/icons.ts) */
	icons: boolean;
	/** Namen sichtbar; ohne Symbole immer */
	labels: boolean;
}

export interface FaqSnapshot {
	groups: { name: string; items: { question: string; answer: string }[] }[];
	style: "details" | "dl";
	openFirst: boolean;
	/** FAQPage-Auszeichnung: null = aus; sonst front, block oder ein Pfad */
	schemaPage: string | null;
}

export interface BannerSnapshot {
	type: "neutral" | "info" | "warning";
	text: string;
	linkText: string;
	linkUrl: string;
	from: string;
	to: string;
	dismissible: boolean;
	auto: boolean;
	/** Ändert sich mit Text, Art und Link; weggeklickt bleibt es nur für diesen Stand aus. */
	key: string;
}

export interface ContentSnapshot {
	active: Record<ModuleKey, boolean>;
	hours: HoursSnapshot | null;
	prices: PricesSnapshot | null;
	social: SocialSnapshot | null;
	faq: FaqSnapshot | null;
	banner: BannerSnapshot | null;
}

/** Zeilen mit gleicher Gruppe zusammenfassen, Reihenfolge der ersten Nennung. */
export function groupRows<T extends { group: string }>(rows: readonly T[]): { name: string; items: T[] }[] {
	const map = new Map<string, T[]>();
	for (const row of rows) {
		const name = row.group.trim();
		const list = map.get(name) ?? [];
		list.push(row);
		map.set(name, list);
	}
	return [...map.entries()].map(([name, items]) => ({ name, items }));
}

/** Kurze, stabile Kennung (FNV-1a, 2 × 32 bit) für das Banner; nur Hex-Zeichen. */
export function shortHash(value: string): string {
	let a = 0x811c9dc5;
	let b = 0x01000193 ^ 0x5bd1e995;
	for (let i = 0; i < value.length; i++) {
		const c = value.charCodeAt(i);
		a = Math.imul(a ^ c, 0x01000193) >>> 0;
		b = Math.imul(b ^ c, 0x0100019d) >>> 0;
	}
	return (a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0")).slice(0, 12);
}

function hoursSnapshot(m: Modules["hours"], locale: string): HoursSnapshot | null {
	if (!hasData(m.days) && m.special.length === 0) return null;
	const labels = dayLabels(m.day_language, locale);
	const suffix = m.suffix.trim();
	const closedLabel = m.closed_label.trim() || "geschlossen";
	const row = (g: HoursGroup): HoursRow => ({
		short: dayRange(g.days, labels, true),
		long: dayRange(g.days, labels, false),
		closed: g.closed,
		times: g.slots.map((s) => slotText(s, suffix)),
	});
	const special = [...m.special].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
	return {
		week: Object.fromEntries(DAY_KEYS.map((d) => [d, m.days[d].closed ? [] : m.days[d].slots.filter((s) => s.from && s.to)])) as Record<DayKey, Slot[]>,
		special,
		specialOut: special.map((s) => ({
			date: s.date,
			label: dateLabel(s.date, m.day_language, locale),
			closed: s.closed,
			time: s.closed ? "" : slotText({ from: s.from, to: s.to }, suffix),
			note: s.note,
		})),
		grouped: hasData(m.days) ? grouped(m.days).map(row) : [],
		perDay: hasData(m.days) ? perDay(m.days).map(row) : [],
		note: m.note,
		suffix,
		closedLabel,
	};
}

/** Hinweis unter der Preisliste: eigener Text, sonst aus Firma › Steuer (§ 19 UStG bzw. Gesamtpreise). */
export function pricesNote(data: FirmendatenData, s: Store): string {
	const m = data.modules.prices;
	if (!m.vat_note) return "";
	if (m.footnote.trim()) return m.footnote.trim();
	if (data.profile.vat_status === "small_business") return s.get("small_business_note").trim() || "Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.";
	if (data.profile.vat_status === "standard") return "Alle Preise verstehen sich als Gesamtpreise inklusive der gesetzlichen Umsatzsteuer.";
	return "";
}

export function buildContent(data: FirmendatenData, s: Store, locale = "de"): ContentSnapshot {
	const on = data.settings.modules;
	const m = data.modules;
	const active = Object.fromEntries(MODULE_KEYS.map((k) => [k, on[k]])) as Record<ModuleKey, boolean>;

	const prices: PricesSnapshot | null =
		on.prices && m.prices.items.length
			? {
					intro: m.prices.intro,
					groups: groupRows(m.prices.items).map((g) => ({ name: g.name, items: g.items.map(({ label, price, note }) => ({ label, price, note })) })),
					footnote: pricesNote(data, s),
				}
			: null;

	const social: SocialSnapshot | null =
		on.social && m.social.items.length
			? {
					items: m.social.items.map((i) => ({ platform: i.platform, label: i.label.trim() || PLATFORMS[i.platform] || i.platform, url: i.url })),
					layout: m.social.layout,
					rel: [m.social.rel_me ? "me" : "", m.social.new_tab ? "noopener" : ""].filter(Boolean).join(" "),
					newTab: m.social.new_tab,
					// Ohne Symbole bleiben die Namen immer sichtbar, sonst stünde nichts da (wie im WP-Plugin).
					icons: m.social.show_icons,
					labels: !m.social.show_icons || m.social.show_labels,
					arrow: m.social.new_tab && m.social.new_tab_icon && (!m.social.show_icons || m.social.show_labels),
				}
			: null;

	const faq: FaqSnapshot | null =
		on.faq && m.faq.items.length
			? {
					groups: groupRows(m.faq.items).map((g) => ({ name: g.name, items: g.items.map(({ question, answer }) => ({ question, answer })) })),
					style: m.faq.style,
					openFirst: m.faq.open_first,
					schemaPage: m.faq.schema ? m.faq.schema_page : null,
				}
			: null;

	const b = m.banner;
	const banner: BannerSnapshot | null =
		on.banner && b.enabled && b.text.trim()
			? {
					type: b.type,
					text: b.text,
					linkText: b.link_text.trim() || "Mehr erfahren",
					linkUrl: b.link_url,
					from: b.date_from,
					to: b.date_to,
					dismissible: b.dismissible,
					auto: b.auto_output,
					key: shortHash([b.text, b.type, b.link_url, b.link_text].join("|")),
				}
			: null;

	return { active, hours: on.hours ? hoursSnapshot(m.hours, locale) : null, prices, social, faq, banner };
}

/** Ob die FAQPage-Auszeichnung auf diese Seite gehört (front = Startseite, sonst Pfad; block = nie über den Hook). */
export function faqTargetMatches(target: string | null, path: string): boolean {
	if (!target || target === "block") return false;
	if (target === "front") return path === "/";
	return (target.replace(/\/+$/, "") || "/") === path;
}

/** FAQPage-Einträge für JSON-LD (nur Fragen mit Antwort). */
export function faqEntities(faq: FaqSnapshot | null): Record<string, unknown>[] {
	if (!faq) return [];
	return faq.groups.flatMap((g) =>
		g.items
			.filter((i) => i.question.trim() && i.answer.trim())
			.map((i) => ({ "@type": "Question", name: i.question.trim(), acceptedAnswer: { "@type": "Answer", text: i.answer.trim() } })),
	);
}

/** Ergänzungen der Organization aus Suchmaschinen, Öffnungszeiten und Social. */
export function orgExtras(data: FirmendatenData, s: Store): { type: string; extra: Record<string, unknown> } | null {
	const on = data.settings.modules;
	const seo = data.modules.seo;
	if (!on.seo || seo.output_mode === "never") return null;
	const type = seo.schema_type;
	const extra: Record<string, unknown> = {};
	if (seo.geo_lat && seo.geo_lng) extra.geo = { "@type": "GeoCoordinates", latitude: Number(seo.geo_lat), longitude: Number(seo.geo_lng) };
	if (!["Organization", "NGO", "VeterinaryCare"].includes(type) && s.has("maps_google")) extra.hasMap = s.get("maps_google");
	if (seo.price_range.trim()) extra.priceRange = seo.price_range.trim();
	if (seo.area_served.trim()) extra.areaServed = seo.area_served.trim();
	if (seo.with_hours && on.hours) {
		const spec = openingHoursSpecification(data.modules.hours.days);
		if (spec.length) extra.openingHoursSpecification = spec;
	}
	if (seo.with_social && on.social) {
		const urls = [...new Set(data.modules.social.items.map((i) => i.url.trim()).filter(Boolean))];
		if (urls.length) extra.sameAs = urls;
	}
	return { type, extra };
}
