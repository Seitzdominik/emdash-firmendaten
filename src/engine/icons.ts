/**
 * Eigene Liniensymbole für die Social-Plattformen (Ersatz für den Social-Icons-Block von WordPress).
 *
 * Vereinfachte, selbst gezeichnete Zeichen im Raster 24 × 24, Strich in currentColor: Sie übernehmen
 * Farbe und Größe der Vorlage. Keine offiziellen Logos. Gespeichert als Elementliste statt HTML-Text,
 * damit Admin (React) und Website (Astro) sie ohne innerHTML ausgeben.
 */
type Attrs = Record<string, string | number>;
export type IconElement = ["path" | "rect" | "circle", Attrs];

const p = (d: string): IconElement => ["path", { d }];

export const PLATFORM_ICONS: Record<string, IconElement[]> = {
	facebook: [p("M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z")],
	instagram: [["rect", { x: 2, y: 2, width: 20, height: 20, rx: 5 }], ["circle", { cx: 12, cy: 12, r: 4 }], p("M17.5 6.5h.01")],
	linkedin: [p("M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z"), ["rect", { x: 2, y: 9, width: 4, height: 12 }], ["circle", { cx: 4, cy: 4, r: 2 }]],
	x: [p("M4 4h4.5L20 20h-4.5z"), p("M20 4l-6.6 7.2M4 20l6.6-7.2")],
	youtube: [["rect", { x: 2, y: 5, width: 20, height: 14, rx: 4 }], p("M10 9l5 3-5 3z")],
	tiktok: [p("M9 12a4 4 0 1 0 4 4V3a5 5 0 0 0 5 5")],
	pinterest: [["circle", { cx: 12, cy: 12, r: 10 }], p("M9.4 14.5C7 13.5 7.2 7.5 12.5 7.2c4-.2 5.5 3 4.6 5.6-.8 2.4-3.2 3.3-4.8 2.1M11.7 10 8.8 21")],
	xing: [p("M6 7l2.5 4.5L5.5 16M18 3l-6.5 11.5L15.5 21")],
	whatsapp: [p("M3 21l1.6-4.8A9 9 0 1 1 7.9 19.6z"), p("M9.5 8.5c-.5 3 3 6.5 6 6l.5-1.7-2-.8-.9.9a5 5 0 0 1-2.5-2.5l.9-.9-.8-2z")],
	threads: [p("M19 7.5C17.6 4.7 15.1 3 12 3 6.9 3 4 6.6 4 12s2.9 9 8 9c4 0 7-2.2 7-5.5 0-3.2-3-4.5-6-4.5-2.2 0-3.5 1-3.5 2.5S10.8 16 12.2 16c2.6 0 3.8-2 3.8-5 0-2.5-1.5-4-4-4-1.7 0-3 .8-3.6 2")],
	bluesky: [p("M12 11C10 7 6.5 4 4 4c-1.5 0-2 1-2 3 0 1.5.5 5 3 5.5-2.5.5-3 2.5-1.5 4S7.5 18 9.5 15.5L12 12l2.5 3.5c2 2.5 3.5 2.5 5 1S22 13 19 12.5c2.5-.5 3-4 3-5.5 0-2-.5-3-2-3-2.5 0-6 3-8 7z")],
	mastodon: [
		p("M21 9.5C21 5 18 3 12 3S3 5 3 9.5v3C3 18 6 20 11 20c1.5 0 3-.2 4-.6v-2c-1 .3-2.5.5-4 .5-2 0-3.5-.6-3.8-2.4 3 .7 7.5.7 9.8 0 2.5-.5 4-2 4-4.5z"),
		p("M8 13V9a2 2 0 0 1 4 0v3m0 0V9a2 2 0 0 1 4 0v4"),
	],
	github: [
		p("M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.1-1.3-.3-2.5-1-3.5.3-1.2.3-2.4 0-3.5 0 0-1 0-3 1.5a19 19 0 0 0-8 0C6 2 5 2 5 2c-.3 1.2-.3 2.4 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.8 1-1.1 2.2-1 3.5v4"),
		p("M9 18c-4.5 2-5-2-7-2"),
	],
	spotify: [["circle", { cx: 12, cy: 12, r: 10 }], p("M7 9.5c3.5-1 7.5-.6 10.5 1M7.5 12.8c3-.8 6-.4 8.5 1M8 16c2.3-.6 4.6-.3 6.5.8")],
	telegram: [p("M21.5 3.5 2.5 11 9 13.5 18 7l-7 7.5V20l3.5-3.5 4 3z")],
	vimeo: [p("M2 8.5l1.2 1.3S5 8 5.6 9.2c.6 1.2 2.4 8.1 3 9.3.6 1.3 2.2 1.2 3.4-.3C13.8 15.8 19 11 21 6.5 22.2 3.6 19 2.2 15.5 5c2.5-1 3.3.9 2 3-1.2 2.3-2.8 4-3.5 4-.8 0-1.5-3.7-2.3-7C11 2.5 9 3 7.6 4.2z")],
	kununu: [["rect", { x: 3, y: 3, width: 18, height: 18, rx: 5 }], p("M9 7v10M15 8l-5 4.5L15 17")],
	other: [p("M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"), p("M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7")],
};

/** Gemeinsame Attribute des <svg>-Elements. */
export const ICON_SVG_ATTRS = {
	viewBox: "0 0 24 24",
	fill: "none",
	stroke: "currentColor",
	"stroke-width": 1.75,
	"stroke-linecap": "round",
	"stroke-linejoin": "round",
	"aria-hidden": "true",
	focusable: "false",
} as const;

/** Symbol einer Plattform; unbekannte bekommen das Link-Zeichen. */
export function platformIcon(platform: string): IconElement[] {
	return Object.hasOwn(PLATFORM_ICONS, platform) ? PLATFORM_ICONS[platform]! : PLATFORM_ICONS.other!;
}
