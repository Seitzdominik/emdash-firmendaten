/**
 * Sichern & Übertragen (Port von UNDT_Transfer): Sicherung als JSON, Einspielen eigener Sicherungen und
 * des Exports aus dem WordPress-Plugin „Unternehmensdaten“, mit Vorschau je Bereich.
 *
 * Alles läuft durch dieselbe Zod-Prüfung wie das Speichern. Was nicht passt, wird verworfen und im Bericht
 * genannt: einzelne Listeneinträge, einzelne Angaben oder Einstellungen fallen auf den Standard zurück.
 * Seiten-IDs aus WordPress gelten nur dort; verknüpfte Seiten werden deshalb nicht übernommen.
 */
import { EDITOR_ROLE_KEYS, EDITOR_ROLES, MODULE_FIELDS, MODULE_KEYS, MODULES, defaultModules, defaultSettings, detectPlatform, moduleSchemas, PLATFORMS, type EditorRole, type ModuleKey } from "./modules";
import { FIELD_KEYS, FIELDS, PROFILE_DEFAULTS, PROFILE_QUESTIONS, type FieldDef, type FieldKey, type Profile } from "./register";
import { companySchema, migrate, profileSchema, SCHEMA_VERSION, validateData, type FirmendatenData } from "./schema";

export const FORMAT = "firmendaten";
export const WP_FORMAT = "unternehmensdaten";
/** Größte Datei, die eingespielt wird (wie im WP-Plugin). */
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

export type AreaKey = "company" | ModuleKey | "settings";

export const AREAS: { key: AreaKey; label: string }[] = [
	{ key: "company", label: "Firma und Rechtsform" },
	...MODULE_KEYS.map((k) => ({ key: k as AreaKey, label: MODULES[k].label })),
	{ key: "settings", label: "Einstellungen" },
];

const AREA_KEYS = AREAS.map((a) => a.key);
export const isAreaKey = (v: unknown): v is AreaKey => typeof v === "string" && (AREA_KEYS as string[]).includes(v);

// ------------------------------------------------------------------ Sichern

export interface ExportPayload {
	format: typeof FORMAT;
	schema: number;
	exported: string;
	site: string;
	data: FirmendatenData;
}

export function exportPayload(data: FirmendatenData, site: string, now = new Date()): ExportPayload {
	return { format: FORMAT, schema: SCHEMA_VERSION, exported: now.toISOString(), site, data };
}

/** Etwa firmendaten-muster-werkstatt-2026-12-06.json */
export function exportFilename(data: FirmendatenData, host: string, now = new Date()): string {
	const slug = (s: string) =>
		s
			.toLowerCase()
			.replace(/ä/g, "ae")
			.replace(/ö/g, "oe")
			.replace(/ü/g, "ue")
			.replace(/ß/g, "ss")
			.normalize("NFKD")
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "")
			.slice(0, 60);
	const name = slug(data.company.company_name ?? "") || slug(host) || "export";
	const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
	return `firmendaten-${name}-${date}.json`;
}

// ------------------------------------------------------------------ Einlesen

/** Was eine Datei für die einzelnen Bereiche liefert, bereits geprüft. */
export interface ParsedImport {
	source: "emdash" | "wordpress";
	site: string;
	exported: string;
	parts: {
		company?: { profile: Profile; company: FirmendatenData["company"] };
		modules: Partial<FirmendatenData["modules"]>;
		settings?: FirmendatenData["settings"];
	};
	/** Verworfene Angaben: Bereich → Beschreibungen */
	dropped: Partial<Record<AreaKey, string[]>>;
	/** Bereiche, die sich nicht übernehmen lassen, mit Grund */
	invalid: Partial<Record<AreaKey, string>>;
}

export type ParseResult = { ok: true; parsed: ParsedImport } | { ok: false; message: string };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Wahrheitswerte wie in WordPress: 1, "1", true, "on", "yes". */
function bool(v: unknown): boolean {
	return v === true || v === 1 || v === "1" || v === "on" || v === "yes" || v === "true";
}

/**
 * Wert in die Form der Vorlage bringen: Zahlen werden Text, 0/1 werden Wahrheitswerte, unbekannte Schlüssel
 * fallen weg. Listen bekommen die Form ihres Vorlage-Eintrags.
 */
function coerce(template: unknown, value: unknown, item?: Record<string, unknown>): unknown {
	if (typeof template === "boolean") return value === undefined ? template : bool(value);
	if (typeof template === "string") return typeof value === "string" ? value : typeof value === "number" && Number.isFinite(value) ? String(value) : template;
	if (Array.isArray(template)) {
		if (!Array.isArray(value)) return template;
		return value.filter(isObj).map((v) => coerce(item ?? {}, v));
	}
	if (isObj(template)) {
		if (!isObj(value)) return template;
		const out: Record<string, unknown> = {};
		for (const [k, t] of Object.entries(template)) out[k] = coerce(t, value[k], ITEM_TEMPLATES[k]);
		return out;
	}
	return template;
}

/** Vorlagen für Listeneinträge (Schlüssel der Liste → Eintrag). */
const ITEM_TEMPLATES: Record<string, Record<string, unknown>> = {
	slots: { from: "", to: "" },
	special: { date: "", closed: false, from: "", to: "", note: "" },
};
const LIST_ITEMS: Record<ModuleKey, Record<string, unknown> | undefined> = {
	hours: undefined,
	prices: { group: "", label: "", price: "", note: "" },
	social: { platform: "", label: "", url: "" },
	faq: { group: "", question: "", answer: "" },
	banner: undefined,
	seo: undefined,
};

function moduleTemplate(k: ModuleKey): Record<string, unknown> {
	return defaultModules()[k] as unknown as Record<string, unknown>;
}

/** Einen Bereich prüfen; was nicht passt, verwerfen oder auf den Standard setzen. Höchstens 20 Runden. */
function cleanModule(k: ModuleKey, raw: unknown, dropped: string[]): { ok: true; value: unknown } | { ok: false; message: string } {
	const template = moduleTemplate(k);
	const item = LIST_ITEMS[k];
	let value = coerce(template, raw) as Record<string, unknown>;
	if (item && Array.isArray((raw as Record<string, unknown> | undefined)?.items)) {
		value.items = ((raw as Record<string, unknown>).items as unknown[]).filter(isObj).map((v) => coerce(item, v));
	}
	if (k === "social" && Array.isArray(value.items)) {
		// Plattformen, die es hier nicht gibt, werden aus der Adresse erkannt.
		value.items = (value.items as Record<string, unknown>[]).map((i) =>
			Object.hasOwn(PLATFORMS, String(i.platform)) ? i : { ...i, platform: detectPlatform(String(i.url ?? "")) || "other" },
		);
	}
	const schema = moduleSchemas[k];
	for (let round = 0; round < 20; round++) {
		const res = schema.safeParse(value);
		if (res.success) return { ok: true, value: res.data };
		const issue = res.error.issues[0]!;
		const [top, index] = issue.path;
		if (typeof top !== "string") return { ok: false, message: issue.message };
		const list = value[top];
		if (Array.isArray(list) && typeof index === "number") {
			const label = (list[index] as Record<string, unknown>)?.label || (list[index] as Record<string, unknown>)?.question || (list[index] as Record<string, unknown>)?.date || `Eintrag ${index + 1}`;
			dropped.push(`${String(label)} (${issue.message})`);
			value = { ...value, [top]: list.filter((_, i) => i !== index) };
		} else if (Object.hasOwn(template, top)) {
			dropped.push(`${top}: ${issue.message}, Standard verwendet`);
			value = { ...value, [top]: template[top] };
		} else return { ok: false, message: issue.message };
	}
	return { ok: false, message: "Zu viele ungültige Angaben." };
}

function cleanProfile(raw: unknown, dropped: string[]): Profile {
	const r = isObj(raw) ? raw : {};
	const out = { ...PROFILE_DEFAULTS } as Record<string, unknown>;
	for (const [k, def] of Object.entries(PROFILE_DEFAULTS)) {
		if (!(k in r)) continue;
		const v = typeof def === "boolean" ? bool(r[k]) : typeof r[k] === "string" ? r[k] : def;
		const shape = (profileSchema.shape as Record<string, { safeParse: (x: unknown) => { success: boolean } }>)[k]!;
		if (shape.safeParse(v).success) out[k] = v;
		else dropped.push(`${PROFILE_QUESTIONS[k as keyof Profile]?.label ?? k}: unbekannter Wert`);
	}
	return out as unknown as Profile;
}

function cleanCompany(raw: unknown, dropped: string[], fromWordPress: boolean): FirmendatenData["company"] {
	const r = isObj(raw) ? raw : {};
	const out: FirmendatenData["company"] = {};
	const shape = companySchema.shape as Record<string, { safeParse: (x: unknown) => { success: boolean; data?: unknown; error?: { issues: { message: string }[] } } }>;
	for (const key of FIELD_KEYS) {
		if (!(key in r)) continue;
		const def = FIELDS[key] as FieldDef;
		let v = r[key];
		if (def.type === "page" && fromWordPress) {
			// Eine Zahl ist eine Seiten-ID der anderen Website; eine Adresse ist dort ebenfalls eine andere Domain.
			if (v !== "" && v !== 0 && v !== "0" && v !== null) dropped.push(`${def.label}: neu verknüpfen`);
			continue;
		}
		if (typeof v === "number" && Number.isFinite(v)) v = String(v);
		if (typeof v !== "string") continue;
		const res = shape[key]!.safeParse(v);
		if (res.success) {
			if (res.data !== "") out[key as FieldKey] = res.data as string;
		} else dropped.push(`${def.label}: ${res.error?.issues[0]?.message ?? "ungültig"}`);
	}
	return out;
}

/** WP-Rollen ohne Gegenstück in EmDash (etwa shop_manager, contributor) werden gemeldet, nicht übernommen. */
const ROLE_NAMES: Record<string, string> = { contributor: "Mitarbeiter", shop_manager: "Shop-Manager", subscriber: "Abonnent" };

function cleanSettings(raw: unknown, dropped: string[]): FirmendatenData["settings"] {
	const r = isObj(raw) ? raw : {};
	const mods = isObj(r.modules) ? r.modules : {};
	const base = defaultSettings();
	for (const k of MODULE_KEYS) if (k in mods) base.modules[k] = bool(mods[k]);
	if (Array.isArray(r.roles)) {
		const roles: EditorRole[] = [];
		for (const role of r.roles.slice(0, 20)) {
			if (typeof role !== "string") continue;
			if ((EDITOR_ROLE_KEYS as string[]).includes(role)) {
				if (!roles.includes(role as EditorRole)) roles.push(role as EditorRole);
			} else dropped.push(`Rolle ${ROLE_NAMES[role] ?? role.slice(0, 40)}: gibt es hier nicht`);
		}
		base.roles = roles;
	}
	return base;
}

function emptyParsed(source: ParsedImport["source"], payload: Record<string, unknown>): ParsedImport {
	return {
		source,
		site: typeof payload.site === "string" ? payload.site.slice(0, 300) : "",
		exported: typeof payload.exported === "string" ? payload.exported.slice(0, 40) : "",
		parts: { modules: {} },
		dropped: {},
		invalid: {},
	};
}

function fill(parsed: ParsedImport, input: { profile?: unknown; company?: unknown; modules: Partial<Record<ModuleKey, unknown>>; settings?: unknown }, wp: boolean) {
	if (input.profile !== undefined || input.company !== undefined) {
		const dropped: string[] = [];
		parsed.parts.company = { profile: cleanProfile(input.profile, dropped), company: cleanCompany(input.company, dropped, wp) };
		if (dropped.length) parsed.dropped.company = dropped;
	}
	for (const k of MODULE_KEYS) {
		if (input.modules[k] === undefined) continue;
		const dropped: string[] = [];
		const res = cleanModule(k, input.modules[k], dropped);
		if (res.ok) parsed.parts.modules[k] = res.value as never;
		else parsed.invalid[k] = res.message;
		if (dropped.length) parsed.dropped[k] = dropped;
	}
	if (input.settings !== undefined) {
		const dropped: string[] = [];
		parsed.parts.settings = cleanSettings(input.settings, dropped);
		if (dropped.length) parsed.dropped.settings = dropped;
	}
}

/** Inhalt einer Datei lesen: eigene Sicherung oder Export des WP-Plugins. */
export function parseImport(payload: unknown): ParseResult {
	if (!isObj(payload) || (payload.format !== FORMAT && payload.format !== WP_FORMAT)) {
		return { ok: false, message: "Die Datei stammt nicht aus Firmendaten oder dem WordPress-Plugin „Unternehmensdaten“." };
	}
	if (payload.format === WP_FORMAT) {
		if (typeof payload.schema === "number" && payload.schema > 1) return { ok: false, message: "Die Datei stammt aus einer neueren Fassung des WordPress-Plugins." };
		const options = isObj(payload.options) ? payload.options : {};
		if (!Object.keys(options).length) return { ok: false, message: "Die Datei enthält keine Angaben." };
		const parsed = emptyParsed("wordpress", payload);
		fill(
			parsed,
			{
				profile: options.undt_profile,
				company: options.undt_company,
				modules: Object.fromEntries(MODULE_KEYS.map((k) => [k, options[`undt_${k}`]])),
				settings: options.undt_settings,
			},
			true,
		);
		return { ok: true, parsed };
	}
	if (typeof payload.schema === "number" && payload.schema > SCHEMA_VERSION) {
		return { ok: false, message: "Die Datei stammt aus einer neueren Fassung des Plugins. Aktualisiere es zuerst." };
	}
	const data = migrate(payload.data);
	if (!isObj(data)) return { ok: false, message: "Die Datei enthält keine Angaben." };
	const parsed = emptyParsed("emdash", payload);
	const modules = isObj(data.modules) ? data.modules : {};
	fill(
		parsed,
		{
			profile: data.profile,
			company: data.company,
			modules: Object.fromEntries(MODULE_KEYS.filter((k) => k in modules).map((k) => [k, modules[k]])),
			settings: data.settings,
		},
		false,
	);
	return { ok: true, parsed };
}

// ------------------------------------------------------------------ Vorschau

export interface AreaPreview {
	key: AreaKey;
	label: string;
	state: "missing" | "same" | "change" | "invalid";
	summary: string;
	diff: { k: string; old: string; new: string }[];
	dropped: string[];
}

function shown(v: unknown): string {
	if (v === undefined || v === null || v === "") return "—";
	if (typeof v === "boolean") return v ? "ja" : "nein";
	if (Array.isArray(v)) return v.length === 1 ? "1 Eintrag" : `${v.length} Einträge`;
	if (typeof v === "object") return "geändert";
	const s = String(v).replace(/\s+/g, " ");
	return s.length > 60 ? `${s.slice(0, 57)}…` : s;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Auswahlwerte (Rechtsform, Land …) mit Bezeichnung statt Schlüssel zeigen. */
function choiceLabel(k: string, v: unknown): unknown {
	if (typeof v !== "string" || !v) return v;
	const choices = PROFILE_QUESTIONS[k as keyof Profile]?.choices ?? (FIELDS as Record<string, FieldDef>)[k]?.choices;
	return choices && Object.hasOwn(choices, v) ? choices[v] : v;
}

function diffObject(before: Record<string, unknown>, after: Record<string, unknown>, label: (k: string) => string) {
	const out: AreaPreview["diff"] = [];
	for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
		if (same(before[k] ?? "", after[k] ?? "")) continue;
		out.push({ k: label(k), old: shown(choiceLabel(k, before[k])), new: shown(choiceLabel(k, after[k])) });
	}
	return out;
}

const MODULE_LABELS: Record<string, string> = { days: "Wochenzeiten", special: "Sondertermine", items: "Einträge" };

export function preview(current: FirmendatenData, parsed: ParsedImport): AreaPreview[] {
	return AREAS.map(({ key, label }) => {
		const dropped = parsed.dropped[key] ?? [];
		if (parsed.invalid[key]) return { key, label, state: "invalid", summary: `Nicht übernehmbar: ${parsed.invalid[key]}`, diff: [], dropped };
		let changes: AreaPreview["diff"] | null = null;
		if (key === "company" && parsed.parts.company) {
			const fieldLabel = (k: string) => (FIELDS as Record<string, FieldDef>)[k]?.label ?? PROFILE_QUESTIONS[k as keyof Profile]?.label ?? k;
			changes = [
				...diffObject(current.profile as unknown as Record<string, unknown>, parsed.parts.company.profile as unknown as Record<string, unknown>, fieldLabel),
				...diffObject(current.company, parsed.parts.company.company, fieldLabel),
			];
		} else if (key === "settings" && parsed.parts.settings) {
			changes = diffObject(current.settings.modules, parsed.parts.settings.modules, (k) => `Bereich ${MODULES[k as ModuleKey]?.label ?? k}`);
			const roles = (list: readonly EditorRole[]) => (list.length ? list.map((r) => EDITOR_ROLES[r].label).join(", ") : "nur Administratoren");
			if (!same([...current.settings.roles].sort(), [...parsed.parts.settings.roles].sort())) {
				changes.push({ k: "Wer pflegen darf", old: roles(current.settings.roles), new: roles(parsed.parts.settings.roles) });
			}
		} else if (key !== "company" && key !== "settings" && parsed.parts.modules[key]) {
			changes = diffObject(current.modules[key] as unknown as Record<string, unknown>, parsed.parts.modules[key] as unknown as Record<string, unknown>, (k) => MODULE_LABELS[k] ?? MODULE_FIELDS[key][k]?.label ?? k);
		}
		if (changes === null) return { key, label, state: "missing", summary: "Nicht in der Datei", diff: [], dropped };
		if (!changes.length) return { key, label, state: "same", summary: "Gleich wie hier", diff: [], dropped };
		const diff = changes.length > 3 ? [...changes.slice(0, 2), { k: `… und ${changes.length - 2} weitere`, old: "", new: "" }] : changes;
		return { key, label, state: "change", summary: changes.length === 1 ? "1 Angabe ändert sich" : `${changes.length} Angaben ändern sich`, diff, dropped };
	});
}

/** Gewählte Bereiche in die aktuellen Angaben übernehmen und das Ergebnis prüfen. */
export function applyImport(current: FirmendatenData, parsed: ParsedImport, areas: readonly AreaKey[]): ReturnType<typeof validateData> {
	const next: FirmendatenData = structuredClone(current);
	for (const area of areas) {
		if (parsed.invalid[area]) continue;
		if (area === "company" && parsed.parts.company) {
			// Verknüpfte Seiten bleiben, wenn die Datei keine liefert (WP-Seiten-IDs gelten hier nicht).
			const pages = Object.fromEntries(FIELD_KEYS.filter((k) => (FIELDS[k] as FieldDef).type === "page" && current.company[k]).map((k) => [k, current.company[k]]));
			next.profile = parsed.parts.company.profile;
			next.company = parsed.source === "wordpress" ? { ...parsed.parts.company.company, ...pages } : parsed.parts.company.company;
		} else if (area === "settings" && parsed.parts.settings) next.settings = parsed.parts.settings;
		else if (area !== "company" && area !== "settings" && parsed.parts.modules[area]) (next.modules as Record<string, unknown>)[area] = parsed.parts.modules[area];
	}
	return validateData(next);
}
