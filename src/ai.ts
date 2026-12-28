/**
 * KI-Zugriff (ab 0.4.2): was das Werkzeug `update` ändern darf und welche Routen ein Token erreicht.
 *
 * - Feste Liste der erlaubten Felder, nicht der verbotenen. Alles, was hier fehlt, ändert nur ein Mensch im Admin.
 *   Ein neues Feld ist damit für die KI gesperrt, bis es jemand bewusst einträgt (ein Test fällt dabei auf).
 * - Warum: Gespeichertes ist sofort öffentlich, und der Shop übernimmt es.
 * - Auch in offenen Feldern geht nicht jeder Wert: Linkziele, Bankverbindungen und Zeichen für die Schreibrichtung
 *   prüft `lockedValues`.
 * - Die Rolle der Person zählt dafür nicht, auch Administratoren ändern Gesperrtes nur im Admin.
 */
import { PluginRouteError } from "emdash";
import type { PluginRoute, RouteContext } from "emdash";
import { ADMIN_PATH, firmendatenAdminLink } from "./engine/deeplink";
import { directionMarksIn, ibansIn } from "./engine/iban";
import { MODULE_FIELDS, MODULE_KEYS, moduleSchemas, MODULES, settingsSchema, type ModuleKey, type Modules } from "./engine/modules";
import { FIELD_KEYS, field, PROFILE_ORDER, PROFILE_QUESTIONS, type FieldKey } from "./engine/register";
import { companySchema, profileSchema, type FirmendatenData } from "./engine/schema";

/**
 * Telefon, Fax und Links. Bewusst nicht dabei: Anschrift und E-Mail (dorthin gehen Widerrufe und Rücksendungen) und der
 * Firmenname (ohne eigenen Kontoinhaber steht er bei der Bankverbindung).
 */
export const AI_FIELDS: readonly FieldKey[] = ["maps_google", "maps_apple", "phone", "fax", "contact_form_url", "website"];

/**
 * Bereiche, Feld für Feld. Suchmaschinen fehlt, das pflegen auch im Admin nur Administratoren. Bei den Preisen fehlt
 * der Hinweis zur Umsatzsteuer.
 */
export const AI_MODULE_FIELDS: { readonly [K in ModuleKey]: readonly (keyof Modules[K])[] } = {
	hours: ["days", "special", "note", "suffix", "closed_label", "day_language"],
	prices: ["intro", "items"],
	social: ["items", "layout", "show_icons", "show_labels", "rel_me", "new_tab", "new_tab_icon"],
	faq: ["items", "style", "open_first", "schema_page", "schema"],
	banner: ["enabled", "type", "text", "link_text", "link_url", "date_from", "date_to", "dismissible", "auto_output"],
	seo: [],
};

export function aiMayChangeField(key: FieldKey): boolean {
	return AI_FIELDS.includes(key);
}

export function aiMayChangeModuleField(module: ModuleKey, key: string): boolean {
	return (AI_MODULE_FIELDS[module] as readonly string[]).includes(key);
}

// ------------------------------------------------------------------ Teil-Update prüfen

export interface LockedField {
	/** Etwa company.bank_iban */
	field: string;
	label: string;
	/** Weg im Admin */
	link: string;
	/** Warum gerade dieser Wert nicht geht, wenn das Feld sonst offen ist */
	reason?: string;
}

type Group = Record<string, unknown>;
export interface AiPatch {
	profile?: Group;
	company?: Group;
	modules?: Record<string, Group>;
	settings?: Group;
}

interface Parser {
	safeParse(value: unknown): { success: boolean; data?: unknown };
}

/** Gleicher Wert wie gespeichert, nach derselben Bereinigung wie beim Speichern? Ungültiges gilt als Änderung. */
function unchanged(schema: Parser, value: unknown, stored: unknown): boolean {
	const parsed = schema.safeParse(value);
	return parsed.success && JSON.stringify(parsed.data) === JSON.stringify(stored);
}

const own = (o: object, key: string) => Object.hasOwn(o, key);

/**
 * Teil-Update der KI trennen: `locked` nennt jede Änderung, die nur ein Mensch vornimmt. `patch` enthält den Rest;
 * Gesperrtes, das unverändert mitkam, ist daraus entfernt. Unbekannte Schlüssel bleiben stehen, die lehnt danach
 * die normale Prüfung ab.
 */
export function splitAiPatch(input: AiPatch, data: FirmendatenData): { locked: LockedField[]; patch: AiPatch } {
	const locked: LockedField[] = [];
	const patch: AiPatch = {};

	const company: Group = {};
	for (const [key, value] of Object.entries(input.company ?? {})) {
		if (!FIELD_KEYS.includes(key as FieldKey) || aiMayChangeField(key as FieldKey)) {
			company[key] = value;
			continue;
		}
		const def = field(key)!;
		if (unchanged(companySchema.shape[key as FieldKey], value, data.company[key as FieldKey] ?? def.default ?? "")) continue;
		locked.push({ field: `company.${key}`, label: def.label, link: def.hidden ? ADMIN_PATH : firmendatenAdminLink({ field: key as FieldKey }) });
	}
	if (Object.keys(company).length) patch.company = company;

	const profile: Group = {};
	for (const [key, value] of Object.entries(input.profile ?? {})) {
		const question = PROFILE_ORDER.find((k) => k === key);
		if (!question) profile[key] = value;
		else if (!unchanged(profileSchema.shape[question], value, data.profile[question])) {
			locked.push({ field: `profile.${key}`, label: PROFILE_QUESTIONS[question].label, link: firmendatenAdminLink({ field: question }) });
		}
	}
	if (Object.keys(profile).length) patch.profile = profile;

	for (const [name, values] of Object.entries(input.modules ?? {})) {
		const key = MODULE_KEYS.find((k) => k === name);
		const rest: Group = {};
		for (const [f, value] of Object.entries(values)) {
			const shape = key ? (moduleSchemas[key].shape as Record<string, Parser>) : {};
			if (!key || !own(shape, f) || aiMayChangeModuleField(key, f)) rest[f] = value;
			else if (!unchanged(shape[f]!, value, (data.modules[key] as Group)[f])) {
				locked.push({ field: `modules.${key}.${f}`, label: `${MODULES[key].label}: ${MODULE_FIELDS[key][f]?.label ?? f}`, link: ADMIN_PATH });
			}
		}
		if (!key || Object.keys(rest).length) (patch.modules ??= {})[name] = rest;
	}

	// Einstellungen (wer pflegen darf, welche Bereiche an sind) ganz oder gar nicht
	if (input.settings) {
		const merged = { ...data.settings, ...input.settings, modules: { ...data.settings.modules, ...(input.settings.modules as object | undefined) } };
		if (!unchanged(settingsSchema, merged, data.settings)) locked.push({ field: "settings", label: "Einstellungen", link: ADMIN_PATH });
	}
	return { locked, patch };
}

// ------------------------------------------------------------------ Werte in offenen Feldern

const OWN_TARGET = "Die KI setzt hier nur Ziele auf der eigenen Website.";
const HTTPS_TARGET = "Die KI setzt hier nur Adressen mit https://.";
const NO_IBAN = "Die KI schreibt keine Bankverbindung in Texte.";

/** Pfad oder Adresse auf der eigenen Website? Gelesen wie im Browser, also auch `//host` und `/\host`. */
export function isOwnTarget(value: string, siteUrl: string): boolean {
	try {
		// Ohne bekannte Adresse der Website gelten nur Pfade
		const own = new URL(siteUrl || "https://website.invalid").origin;
		return own !== "null" && new URL(value, own).origin === own;
	} catch {
		return false;
	}
}

const isHttps = (value: string) => /^https:\/\//i.test(value);

/** Felder, die Besucher als Text lesen. Alle anderen unterbrechen den gelesenen Text nicht. */
const VISIBLE: ReadonlySet<string> = new Set(["text", "link_text", "intro", "group", "label", "price", "note", "question", "answer", "suffix", "closed_label"]);

/** Prozent-Schreibweise auflösen (%20 …), jede Folge für sich: Ein einzelnes „100 %“ oder ein kaputtes Zeichen hält den Rest nicht auf */
const decoded = (text: string): string => text.replace(/(?:%[0-9a-f]{2})+/gi, (s) => new TextDecoder().decode(Uint8Array.from(s.slice(1).split("%"), (h) => parseInt(h, 16))));

function eachText(value: unknown, key: string, visit: (key: string, text: string) => void): void {
	if (typeof value === "string") visit(key, value);
	else if (Array.isArray(value)) for (const v of value) eachText(v, key, visit);
	else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) eachText(v, k, visit);
}

/** Alle Texte in den Feldern, die die KI ändern darf, mit Ort (etwa modules.faq.items) */
function eachAiText(data: FirmendatenData, visit: (at: string, text: string) => void): void {
	for (const key of AI_FIELDS) visit(`company.${key}`, data.company[key] ?? "");
	for (const key of MODULE_KEYS) for (const f of AI_MODULE_FIELDS[key]) eachText((data.modules[key] as Group)[f], f, (_, text) => visit(`modules.${key}.${f}`, text));
}

/**
 * Bankverbindungen in den Feldern, die die KI ändern darf, mit dem Ort des ersten Fundes. Ist eine über mehrere Felder
 * eines Bereichs verteilt, steht dort nur der Bereich: gelesen am Stück, ohne Gruppennamen und je Spalte (alle Antworten …).
 */
function ibansOf(data: FirmendatenData): Map<string, string> {
	const found = new Map<string, string>();
	const add = (at: string, text: string) => {
		for (const iban of ibansIn(text)) if (!found.has(iban)) found.set(iban, at);
	};
	eachAiText(data, (at, text) => {
		for (const t of new Set([text, decoded(text)])) add(at, t);
	});
	for (const key of MODULE_KEYS) {
		const parts = new Map<string, string>();
		const append = (part: string, text: string) => parts.set(part, `${parts.get(part) ?? ""}${text} `);
		for (const f of AI_MODULE_FIELDS[key]) {
			eachText((data.modules[key] as Group)[f], f, (name, text) => {
				if (!VISIBLE.has(name)) return;
				append("*", text);
				if (name !== "group") append("ohne group", text);
				append(name, text);
			});
		}
		for (const text of parts.values()) add(`modules.${key}`, text);
	}
	return found;
}

/**
 * Zeichen für die Schreibrichtung, die `after` zusätzlich enthält, je Ort eine Meldung (Wortlaut wie in emdash-smtp).
 * Gezählt wird je Zeichen, auch in Prozent-Schreibweise: Was schon dastand, darf bleiben, ein weiteres kommt nicht dazu.
 */
function newDirectionMarks(before: FirmendatenData, after: FirmendatenData): Map<string, string> {
	const known = new Map<string, number>();
	eachAiText(before, (_, text) => directionMarksIn(decoded(text)).forEach((mark) => known.set(mark, (known.get(mark) ?? 0) + 1)));
	const added = new Map<string, Set<string>>();
	eachAiText(after, (at, text) => {
		for (const mark of directionMarksIn(decoded(text))) {
			const left = known.get(mark) ?? 0;
			if (left) known.set(mark, left - 1);
			else added.set(at, (added.get(at) ?? new Set()).add(`Das unsichtbare Zeichen ${mark} ist nicht erlaubt. Es ändert die Schreibrichtung.`));
		}
	});
	return new Map([...added].map(([at, messages]) => [at, [...messages].join(" ")]));
}

function labelled(at: string, reason: string): LockedField {
	const [area, name, f] = at.split(".") as [string, string, string | undefined];
	if (area === "company") return { field: at, label: field(name)!.label, link: firmendatenAdminLink({ field: name as FieldKey }), reason };
	const key = name as ModuleKey;
	return { field: at, label: f ? `${MODULES[key].label}: ${MODULE_FIELDS[key][f]?.label ?? f}` : MODULES[key].label, link: ADMIN_PATH, reason };
}

/**
 * Offene Felder, aber nicht mit jedem Wert: Links führen auf die eigene Website, Karten und Profile nur über https, und
 * weder eine Bankverbindung noch ein Zeichen für die Schreibrichtung kommt neu in einen Text. Verglichen wird der
 * bereinigte neue Stand; was schon da war, zählt nicht.
 */
export function lockedValues(before: FirmendatenData, after: FirmendatenData, siteUrl: string): LockedField[] {
	const out: LockedField[] = [];
	const own = (at: string, was: string, now: string) => {
		if (now && now !== was && !isOwnTarget(now, siteUrl)) out.push(labelled(at, OWN_TARGET));
	};
	for (const key of ["contact_form_url", "website"] as const) own(`company.${key}`, before.company[key] ?? "", after.company[key] ?? "");
	own("modules.banner.link_url", before.modules.banner.link_url, after.modules.banner.link_url);

	for (const key of ["maps_google", "maps_apple"] as const) {
		const now = after.company[key] ?? "";
		if (now && now !== (before.company[key] ?? "") && !isHttps(now)) out.push(labelled(`company.${key}`, HTTPS_TARGET));
	}
	const profiles = new Set(before.modules.social.items.map((i) => i.url));
	if (after.modules.social.items.some((i) => !profiles.has(i.url) && !isHttps(i.url))) out.push(labelled("modules.social.items", HTTPS_TARGET));

	for (const [at, message] of newDirectionMarks(before, after)) out.push(labelled(at, message));
	const known = ibansOf(before);
	const places = new Set([...ibansOf(after)].filter(([iban]) => !known.has(iban)).map(([, at]) => at));
	for (const at of places) out.push(labelled(at, NO_IBAN));
	return out;
}

/** Absage an die KI. Nennt Felder und Weg, wiederholt aber keine Werte. */
export function lockedAnswer(locked: LockedField[], url: (path: string) => string) {
	const items = locked.slice(0, 20).map((l) => ({ ...l, link: url(l.link) }));
	const reasons = [...new Set(items.flatMap((l) => (l.reason ? [l.reason] : [])))];
	return {
		ok: false,
		error: "LOCKED",
		message: `Das ändert nur ein Mensch im Admin unter Firmendaten: ${[...new Set(items.map((l) => l.label))].join(", ")}. ${reasons.map((x) => `${x} `).join("")}Gespeichert wurde nichts, auch nicht der Rest des Aufrufs.`,
		fields: items,
		link: items.length === 1 ? items[0]!.link : url(ADMIN_PATH),
	} as const;
}

/** Namen der Felder, die sich wirklich geändert haben (fürs Log, ohne Werte) */
export function changedFields(before: FirmendatenData, after: FirmendatenData): string[] {
	const out: string[] = [];
	const differs = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
	for (const key of PROFILE_ORDER) if (differs(before.profile[key], after.profile[key])) out.push(`profile.${key}`);
	for (const key of FIELD_KEYS) if (differs(before.company[key], after.company[key])) out.push(`company.${key}`);
	for (const key of MODULE_KEYS) {
		for (const f of Object.keys(moduleSchemas[key].shape)) {
			if (differs((before.modules[key] as Group)[f], (after.modules[key] as Group)[f])) out.push(`modules.${key}.${f}`);
		}
	}
	if (differs(before.settings, after.settings)) out.push("settings");
	return out;
}

// ------------------------------------------------------------------ Sperre für Tokens

/**
 * Kommt der Aufruf mit einem Token (MCP oder direkt)? EmDash nimmt Tokens nur als `Authorization: Bearer`; der Admin im
 * Browser nutzt Cookies. `Basic` zählt nicht: Das schickt der Browser bei einer Website mit Passwortschutz mit.
 * Lässt sich der Aufruf nicht prüfen, gilt er als Token.
 */
export function isTokenCall(ctx: Pick<RouteContext, "request">): boolean {
	const headers = ctx.request?.headers;
	return !headers || /^\s*bearer\b/i.test(headers.get("authorization") ?? "");
}

/** Routen, hinter denen ein Werkzeug steht. Nur sie erreicht ein Token, neue Routen sind von selbst gesperrt. */
export const TOKEN_ROUTES: ReadonlySet<string> = new Set(["data/get", "mcp/schema", "mcp/update", "mcp/check", "mcp/placeholders"]);

/** Alle Routen für Tokens sperren, außer den genannten (wie in emdash-kurse) */
export function lockForTokens(routes: Record<string, PluginRoute>, open: ReadonlySet<string> = TOKEN_ROUTES): Record<string, PluginRoute> {
	return Object.fromEntries(
		Object.entries(routes).map(([name, route]) => [
			name,
			open.has(name)
				? route
				: {
						...route,
						handler: async (ctx) => {
							if (isTokenCall(ctx)) throw new PluginRouteError("TOKEN_NOT_ALLOWED", "Das geht nur im Admin nach der Anmeldung, nicht mit einem Token.", 403);
							return route.handler(ctx);
						},
					},
		]),
	);
}
