/**
 * Zod-Prüfung, erzeugt aus dem Register. Jede Eingabe (Admin, MCP, Import) läuft hier durch.
 *
 * - Unbekannte Schlüssel werden abgelehnt (strict).
 * - Längen begrenzt, Formate geprüft (E-Mail, Telefon, URL nur http/https, Muster aus dem Register).
 * - Kein HTML in Angaben: Tags werden entfernt, Steuerzeichen ebenso.
 */
import { z } from "zod";
import {
	FIELD_KEYS,
	FIELDS,
	LEGAL_FORM_KEYS,
	PROFILE_DEFAULTS,
	VAT_STATUS,
	VSBG_PARTICIPATION,
	type FieldDef,
	type FieldKey,
	type Profile,
} from "./register";
import { defaultModules, defaultSettings, MODULE_KEYS, modulesSchema, rolesSchema, settingsSchema } from "./modules";
import { compactBic, compactEuKuId, compactTaxNumber, formatChVatId, formatIban, isValidBic, isValidChVatId, isValidEuKuId, isValidIban, isValidTaxNumber } from "./checks";
import { plain, SAFE_PATH, url } from "./sanitize";

export const SCHEMA_VERSION = 3;
/** Obergrenze für die gespeicherten Angaben insgesamt (JSON), damit niemand den Speicher füllt. */
export const MAX_BYTES = 256 * 1024;

const CHECKS: Record<NonNullable<FieldDef["check"]>, [normalize: (v: string) => string, valid: (v: string) => boolean, message: string]> = {
	iban: [formatIban, isValidIban, "Die IBAN stimmt nicht: Länge oder Prüfziffer passen nicht."],
	bic: [compactBic, isValidBic, "Die BIC hat 8 oder 11 Zeichen, etwa COBADEFFXXX."],
	tax_number: [compactTaxNumber, isValidTaxNumber, "Das Format stimmt nicht, etwa 12/345/67890 oder die 13-stellige Form."],
	eu_ku_id: [compactEuKuId, isValidEuKuId, "Das Format stimmt nicht: DE, neun Ziffern und EX, etwa DE123456789EX."],
	ch_vat_id: [formatChVatId, isValidChVatId, "Die MWST-Nummer stimmt nicht: Format CHE-123.456.789 MWST oder die Prüfziffer passt nicht."],
};

function fieldSchema(def: FieldDef): z.ZodType<string, string> {
	const multiline = def.type === "textarea" || def.type === "list";
	const max = def.max ?? (multiline ? 2000 : 300);
	const base = z.string().transform((v) => plain(v, multiline));

	if (def.check) {
		const [normalize, valid, message] = CHECKS[def.check];
		return base.pipe(
			z
				.string()
				.max(max, `Höchstens ${max} Zeichen`)
				.refine((v) => v === "" || valid(v), message)
				.transform((v) => (v === "" ? "" : normalize(v))),
		);
	}

	switch (def.type) {
		case "email": {
			const email = z.email().max(200);
			return base.pipe(z.string().refine((v) => v === "" || email.safeParse(v).success, "Die E-Mail-Adresse ist ungültig."));
		}
		case "url":
			return url() as z.ZodType<string, string>;
		case "tel":
			return base.pipe(z.string().max(40).regex(/^[0-9+()/ .-]*$/, "Nur Ziffern, Leerzeichen und + ( ) / - ."));
		case "select":
			return base.pipe(z.enum(["", ...Object.keys(def.choices ?? {})] as [string, ...string[]], "Unbekannte Auswahl"));
		case "page": {
			const msg = "Ein Pfad wie /impressum oder eine Adresse mit https://";
			const link = z.url({ protocol: /^https?$/, hostname: z.regexes.domain }).max(500);
			return base.pipe(z.string().refine((v) => v === "" || (v.length <= 500 && SAFE_PATH.test(v)) || link.safeParse(v).success, msg));
		}
		default: {
			let s = z.string().max(max, `Höchstens ${max} Zeichen`);
			if (def.pattern) {
				const re = new RegExp(def.pattern, "i");
				s = s.refine((v) => v === "" || re.test(v), def.patternHint ?? "Das Format stimmt nicht.");
			}
			return base.pipe(s);
		}
	}
}

export const companySchema = z
	.object(Object.fromEntries(FIELD_KEYS.map((k) => [k, fieldSchema(FIELDS[k]).optional()])) as Record<FieldKey, z.ZodOptional<z.ZodType<string, string>>>)
	.strict();

export type Company = Partial<Record<FieldKey, string>>;

const yes = z.boolean();

export const profileSchema = z
	.object({
		legal_form: z.enum(LEGAL_FORM_KEYS, "Unbekannte Rechtsform"),
		is_regulated: yes,
		is_medical: yes,
		needs_authority: yes,
		sells_to_consumers: yes,
		has_editorial: yes,
		vat_status: z.enum(VAT_STATUS),
		has_liability_ins: yes,
		is_liquidating: yes,
		vsbg_participation: z.enum(VSBG_PARTICIPATION),
		vsbg_exempt: yes,
		bfsg_exempt: yes,
	})
	.strict() satisfies z.ZodType<Profile>;

export const dataSchema = z
	.object({
		schemaVersion: z.literal(SCHEMA_VERSION),
		profile: profileSchema,
		company: companySchema,
		modules: modulesSchema,
		settings: settingsSchema,
	})
	.strict();

export type FirmendatenData = z.infer<typeof dataSchema>;

export function emptyData(): FirmendatenData {
	return { schemaVersion: SCHEMA_VERSION, profile: { ...PROFILE_DEFAULTS }, company: {}, modules: defaultModules(), settings: defaultSettings() };
}

export type ValidationIssue = { path: string; message: string };

function issuesOf(error: z.ZodError): ValidationIssue[] {
	return error.issues.slice(0, 50).map((i) => ({ path: i.path.join("."), message: i.message }));
}

/**
 * Ältere Stände auf das aktuelle Format heben.
 * v1 (Phase 0): { schemaVersion: 1, firma: {…, country: "DE"|"AT"|"CH", description} }
 * v2 (Phase 1): ohne modules und settings
 */
export function migrate(input: unknown): unknown {
	if (!input || typeof input !== "object") return input;
	let raw = input as Record<string, unknown>;
	if (raw.schemaVersion === 1) raw = migrateV1(raw) as Record<string, unknown>;
	if (raw.schemaVersion === 2) raw = { ...raw, schemaVersion: SCHEMA_VERSION, modules: defaultModules(), settings: defaultSettings() };
	return raw;
}

function migrateV1(raw: Record<string, unknown>): unknown {
	if (raw.firma && typeof raw.firma === "object") {
		const { description: _d, country, ...rest } = raw.firma as Record<string, unknown>;
		const names: Record<string, string> = { DE: "", AT: "Österreich", CH: "Schweiz" };
		const company = Object.fromEntries(Object.entries(rest).filter(([k, v]) => Object.hasOwn(FIELDS, k) && typeof v === "string"));
		return {
			schemaVersion: 2,
			profile: { ...PROFILE_DEFAULTS },
			company: { ...company, country: typeof country === "string" ? (names[country] ?? country) : "" },
		};
	}
	return raw;
}

export function validateData(input: unknown): { ok: true; data: FirmendatenData } | { ok: false; issues: ValidationIssue[] } {
	if (JSON.stringify(input ?? null).length > MAX_BYTES) return { ok: false, issues: [{ path: "", message: "Die Angaben sind zu umfangreich." }] };
	const result = dataSchema.safeParse(migrate(input));
	if (result.success) return { ok: true, data: result.data };
	return { ok: false, issues: issuesOf(result.error) };
}

/** Teil-Update (MCP, Redakteure): nur übergebene Felder, gleiche Prüfung. */
export const patchSchema = z
	.object({
		profile: profileSchema.partial().optional(),
		company: companySchema.optional(),
		/** Je Bereich nur die übergebenen Felder; geprüft wird danach der ganze Bereich. */
		modules: z
			.object(Object.fromEntries(MODULE_KEYS.map((k) => [k, z.record(z.string(), z.unknown()).optional()])))
			.strict()
			.optional(),
		settings: z.object({ modules: z.record(z.string(), z.boolean()).optional(), roles: rolesSchema.optional() }).strict().optional(),
	})
	.strict();

export type FirmendatenPatch = z.infer<typeof patchSchema>;

export function validatePatch(input: unknown): { ok: true; patch: FirmendatenPatch } | { ok: false; issues: ValidationIssue[] } {
	const result = patchSchema.safeParse(input);
	if (result.success) return { ok: true, patch: result.data };
	return { ok: false, issues: issuesOf(result.error) };
}
