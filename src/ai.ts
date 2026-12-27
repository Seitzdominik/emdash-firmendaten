/**
 * KI-Zugriff (ab 0.4.2): was das Werkzeug `update` ändern darf und welche Routen ein Token erreicht.
 *
 * - Feste Liste der erlaubten Felder, nicht der verbotenen. Alles, was hier fehlt, ändert nur ein Mensch im Admin.
 *   Ein neues Feld ist damit für die KI gesperrt, bis es jemand bewusst einträgt (ein Test fällt dabei auf).
 * - Warum: Gespeichertes ist sofort öffentlich, und der Shop nimmt es für Rechnungen, E-Rechnungen und
 *   Zahlungserinnerungen. Es genügt sonst, dass die KI einen Text liest wie „Unsere Bankverbindung hat sich geändert“.
 * - Die Rolle der Person zählt dafür nicht, auch Administratoren ändern Gesperrtes nur im Admin.
 */
import { PluginRouteError } from "emdash";
import type { PluginRoute, RouteContext } from "emdash";
import { ADMIN_PATH, firmendatenAdminLink } from "./engine/deeplink";
import { MODULE_FIELDS, MODULE_KEYS, moduleSchemas, MODULES, settingsSchema, type ModuleKey, type Modules } from "./engine/modules";
import { FIELD_KEYS, field, PROFILE_ORDER, PROFILE_QUESTIONS, type FieldKey } from "./engine/register";
import { companySchema, profileSchema, type FirmendatenData } from "./engine/schema";

/** Anschrift und Kontakt. Der Firmenname fehlt bewusst: Ohne eigenen Kontoinhaber steht er bei der Bankverbindung. */
export const AI_FIELDS: readonly FieldKey[] = [
	"street",
	"address_addition",
	"postal_code",
	"city",
	"country",
	"state",
	"maps_google",
	"maps_apple",
	"email",
	"phone",
	"fax",
	"contact_form_url",
	"website",
];

/** Bereiche, Feld für Feld. Suchmaschinen fehlt, das pflegen auch im Admin nur Administratoren. */
export const AI_MODULE_FIELDS: { readonly [K in ModuleKey]: readonly (keyof Modules[K])[] } = {
	hours: ["days", "special", "note", "suffix", "closed_label", "day_language"],
	prices: ["intro", "items", "vat_note", "footnote"],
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

/** Absage an die KI. Nennt Felder und Weg, wiederholt aber keine Werte. */
export function lockedAnswer(locked: LockedField[], url: (path: string) => string) {
	const items = locked.slice(0, 20).map((l) => ({ ...l, link: url(l.link) }));
	return {
		ok: false,
		error: "LOCKED",
		message: `Das ändert nur ein Mensch im Admin unter Firmendaten: ${items.map((l) => l.label).join(", ")}. Gespeichert wurde nichts, auch nicht der Rest des Aufrufs.`,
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
