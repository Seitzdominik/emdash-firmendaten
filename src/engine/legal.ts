/**
 * Prüfung der Rechtsseiten (Port von UNDT_Audit::content_scan und wrong_imprint_page, dazu der Status je
 * Seite für „Einbinden“). Reine Funktionen; das Laden der Inhalte macht die Route legal/status.
 *
 * - Aus dem Pfad (/pages/impressum) wird über die URL-Muster der Collections Collection und Slug.
 * - Gesucht wird nur in den verknüpften Rechtsseiten, nur beim Aufruf der Prüfung, nie auf der Website.
 */
import type { AuditIssue } from "./audit";
import { tabOf, FIELDS, type FieldKey } from "./register";
import type { FirmendatenData } from "./schema";

export type LegalKey = "page_imprint" | "page_privacy" | "page_terms" | "page_accessibility";

export interface LegalPageDef {
	key: LegalKey;
	label: string;
	/** Baustein, der die Seite vollständig macht */
	block?: string;
	/** Slug für „Seite anlegen“ */
	slug: string;
	/** Erkennt die Seite am Text, auch ohne Baustein */
	recognize?: RegExp;
}

export const LEGAL_PAGES: readonly LegalPageDef[] = [
	{ key: "page_imprint", label: "Impressum", block: "undt-imprint", slug: "impressum", recognize: /impressum|§\s*5\s*(DDG|TMG)|Angaben\s+gemäß/iu },
	{ key: "page_privacy", label: "Datenschutzerklärung", block: "undt-privacy", slug: "datenschutz", recognize: /datenschutz|DSGVO|DS-GVO|privacy/iu },
	{ key: "page_terms", label: "AGB", slug: "agb" },
	{ key: "page_accessibility", label: "Erklärung zur Barrierefreiheit", slug: "barrierefreiheit" },
];

/** Veraltete Inhalte (wie im WP-Plugin). */
export const OUTDATED: readonly { id: string; test: RegExp; title: string; detail: string; basis: string }[] = [
	{
		id: "odr",
		test: /ec\.europa\.eu\/consumers\/odr/i,
		title: "Veralteter Link zur OS-Plattform gefunden",
		detail:
			"Die EU-Plattform zur Online-Streitbeilegung wurde am 20.07.2025 abgeschaltet und die zugrunde liegende ODR-Verordnung aufgehoben. Der Link führt ins Leere und sollte aus Impressum, AGB, Footer und E-Mail-Signaturen entfernt werden.",
		basis: "Verordnung (EU) 2024/3228",
	},
	{
		id: "tmg",
		test: /§\s*5\s*TMG/i,
		title: "Veraltete Rechtsgrundlage „§ 5 TMG“",
		detail: "Das Telemediengesetz wurde am 14.05.2024 durch das Digitale-Dienste-Gesetz abgelöst. Die Überschrift sollte „Angaben gemäß § 5 DDG“ lauten.",
		basis: "§ 5 DDG",
	},
	{
		id: "rstv",
		test: /§\s*55\s*(Abs\.?\s*2\s*)?RStV/i,
		title: "Veraltete Rechtsgrundlage „§ 55 RStV“",
		detail: "Der Rundfunkstaatsvertrag wurde 2020 durch den Medienstaatsvertrag abgelöst. Die korrekte Angabe lautet „§ 18 Abs. 2 MStV“.",
		basis: "§ 18 Abs. 2 MStV",
	},
	{
		id: "ttdsg",
		test: /TTDSG/,
		title: "Veraltete Bezeichnung „TTDSG“",
		detail: "Das Gesetz heißt seit dem 14.05.2024 TDDDG. Die Cookie-Vorschrift ist weiterhin § 25.",
		basis: "§ 25 TDDDG",
	},
];

// ------------------------------------------------------------------ Pfad → Collection und Slug

export interface CollectionRoute {
	slug: string;
	urlPattern: string | null;
}

export interface PathTarget {
	collection: string;
	/** Slug oder ID, je nach Muster */
	slug?: string;
	id?: string;
}

/** Pfad ohne Abfrage, Anker und Schrägstrich am Ende; nur eigene Pfade. */
export function normalizePath(value: string): string | null {
	const v = value.trim();
	if (!v.startsWith("/") || v.startsWith("//")) return null;
	let path = v.replace(/[?#].*$/, "");
	if (path.length > 1) path = path.replace(/\/+$/, "");
	try {
		path = decodeURI(path);
	} catch {
		return null;
	}
	return path;
}

const SPECIAL = /[.*+?^${}()|[\]\\]/g;

/** URL-Muster wie /pages/{slug} in einen Ausdruck; je Abschnitt höchstens ein Platzhalter. */
function patternRegex(pattern: string): { re: RegExp; names: string[] } | null {
	const names: string[] = [];
	let src = "";
	let last = 0;
	for (const m of pattern.matchAll(/\{(\w+)\}/g)) {
		const literal = pattern.slice(last, m.index);
		if (/[{}]/.test(literal) || (names.length && !literal.includes("/"))) return null;
		src += literal.replace(SPECIAL, "\\$&") + "([^/]+)";
		names.push(m[1]!);
		last = m.index! + m[0].length;
	}
	const tail = pattern.slice(last);
	if (/[{}]/.test(tail)) return null;
	src += tail.replace(SPECIAL, "\\$&");
	return { re: new RegExp(`^${src.replace(/\/+$/, "") || "/"}$`), names };
}

/**
 * Mögliche Inhalte zu einem Pfad: zuerst über das URL-Muster jeder Collection, dann nach der Konvention
 * /{collection}/{slug} (Collections ohne Muster, etwa „rechtliches“ mit eigener Astro-Route).
 */
export function targetsFor(path: string, collections: readonly CollectionRoute[]): PathTarget[] {
	const out: PathTarget[] = [];
	for (const c of collections) {
		if (!c.urlPattern) continue;
		const compiled = patternRegex(c.urlPattern);
		const m = compiled?.re.exec(path);
		if (!compiled || !m) continue;
		const params = Object.fromEntries(compiled.names.map((n, i) => [n, m[i + 1]!]));
		if (params.slug) out.push({ collection: c.slug, slug: params.slug });
		else if (params.id) out.push({ collection: c.slug, id: params.id });
	}
	const parts = path.split("/").filter(Boolean);
	if (parts.length === 2) {
		const c = collections.find((x) => x.slug === parts[0]);
		if (c && !out.some((t) => t.collection === c.slug)) out.push({ collection: c.slug, slug: parts[1] });
	}
	return out;
}

// ------------------------------------------------------------------ Inhalt lesen

const MAX_TEXT = 200_000;

/** Text und Bausteine eines Inhalts (Portable Text oder beliebige Felder), begrenzt. */
export function readContent(value: unknown): { text: string; blocks: Set<string> } {
	const parts: string[] = [];
	const blocks = new Set<string>();
	let size = 0;
	const walk = (v: unknown, depth: number) => {
		if (size > MAX_TEXT || depth > 12) return;
		if (typeof v === "string") {
			parts.push(v);
			size += v.length;
		} else if (Array.isArray(v)) {
			for (const x of v) walk(x, depth + 1);
		} else if (v && typeof v === "object") {
			const o = v as Record<string, unknown>;
			if (typeof o._type === "string") blocks.add(o._type);
			for (const [k, x] of Object.entries(o)) if (k !== "_key" && k !== "_type") walk(x, depth + 1);
		}
	};
	walk(value, 0);
	return { text: parts.join(" ").replace(/ /g, " ").slice(0, MAX_TEXT), blocks };
}

// ------------------------------------------------------------------ Status

export type LegalState =
	/** Keine Seite eingetragen */
	| "unset"
	/** Eigene Adresse (https://…), von hier nicht prüfbar */
	| "external"
	/** Kein Inhalt zum Pfad (vielleicht eine Seite der Vorlage) */
	| "not_found"
	/** Gefunden, aber nicht veröffentlicht */
	| "draft"
	/** Enthält den Baustein */
	| "block"
	/** Eigener Text, als passende Seite erkannt */
	| "text"
	/** Verknüpft (Seiten ohne eigenen Baustein) */
	| "linked"
	/** Impressum verknüpft, auf der Seite steht aber keines */
	| "wrong";

export interface FoundPage {
	collection: string;
	id: string;
	title: string;
	status: string;
	content: { text: string; blocks: Set<string> };
}

export interface LegalPageStatus {
	key: LegalKey;
	label: string;
	path: string;
	state: LegalState;
	/** Ob die Seite bei diesen Angaben nötig ist */
	needed: boolean;
	title?: string;
	collection?: string;
	id?: string;
	/** Veraltete Inhalte auf dieser Seite */
	findings: string[];
	/** Für „Seite anlegen“ */
	block?: string;
	slug: string;
}

/** Ob eine Rechtsseite bei diesen Angaben nötig ist. */
export function legalNeeded(key: LegalKey, data: FirmendatenData): boolean {
	if (key === "page_imprint" || key === "page_privacy") return true;
	if (key === "page_accessibility") return data.profile.sells_to_consumers && !data.profile.bfsg_exempt;
	return false;
}

export function pageStatus(def: LegalPageDef, data: FirmendatenData, found: FoundPage | null): LegalPageStatus {
	const path = (data.company[def.key] ?? "").trim();
	const base = { key: def.key, label: def.label, path, needed: legalNeeded(def.key, data), findings: [] as string[], block: def.block, slug: def.slug };
	if (!path) return { ...base, state: "unset" };
	if (/^https?:\/\//i.test(path)) return { ...base, state: "external" };
	if (!found) return { ...base, state: "not_found" };
	const page = { ...base, title: found.title, collection: found.collection, id: found.id };
	const haystack = `${found.title} ${found.content.text}`;
	page.findings = OUTDATED.filter((o) => o.test.test(haystack)).map((o) => o.id);
	if (found.status !== "published") return { ...page, state: "draft" };
	if (def.block && found.content.blocks.has(def.block)) return { ...page, state: "block" };
	if (def.recognize) {
		if (def.recognize.test(haystack)) return { ...page, state: "text" };
		if (def.key === "page_imprint") return { ...page, state: "wrong" };
	}
	return { ...page, state: "linked" };
}

/** Einträge für „Zu erledigen“ aus dem Status der Rechtsseiten. */
export function legalIssues(pages: readonly LegalPageStatus[], editUrl: (p: LegalPageStatus) => string = () => ""): AuditIssue[] {
	const issues: AuditIssue[] = [];
	const issue = (field: LegalKey, i: Omit<AuditIssue, "tab" | "field">) => issues.push({ ...i, field: field as FieldKey, tab: tabOf(FIELDS[field].section) });
	const seen = new Set<string>();
	for (const p of pages) {
		if (p.state === "draft" && (p.key === "page_imprint" || p.key === "page_privacy")) {
			issue(p.key, {
				level: "warning",
				title: `Seite „${p.label}“ ist nicht veröffentlicht`,
				detail: "Die Angaben müssen ständig verfügbar sein. Eine Seite im Entwurfsstatus ist auf der Website nicht erreichbar.",
				basis: "§ 5 Abs. 1 DDG",
				edit: editUrl(p),
			});
		}
		if (p.state === "wrong") {
			issue(p.key, {
				level: "warning",
				title: `Impressum ist mit der Seite „${p.title}“ verknüpft`,
				detail: "Auf dieser Seite steht kein Impressum. Wähle die richtige Seite aus oder füge den Baustein „Impressum“ ein.",
				basis: "",
				edit: editUrl(p),
			});
		}
		if (p.state === "not_found" && p.needed) {
			issue(p.key, {
				level: "notice",
				title: `Seite „${p.label}“ nicht gefunden`,
				detail: `Unter ${p.path} gibt es keinen Inhalt in EmDash. Stimmt der Pfad? Eine Seite, die die Vorlage selbst ausgibt, kann hier nicht geprüft werden.`,
				basis: "",
			});
		}
		for (const id of p.findings) {
			if (seen.has(id)) continue;
			seen.add(id);
			const o = OUTDATED.find((x) => x.id === id)!;
			issue(p.key, { level: "warning", title: o.title, detail: `${o.detail} Gefunden auf der Seite „${p.title ?? p.label}“.`, basis: o.basis, edit: editUrl(p) });
		}
	}
	return issues;
}
