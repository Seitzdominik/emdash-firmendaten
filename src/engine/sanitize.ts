/**
 * Gemeinsame Bausteine der Eingabeprüfung (Firma und Bereiche).
 * Kein HTML in Angaben: Tags und Steuerzeichen werden entfernt, Längen begrenzt.
 */
import { z } from "zod";

// Steuerzeichen außer Zeilenumbruch und Tab
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const TAGS = /<\/?[a-z!][^>]*>/gi;

export function plain(value: string, multiline: boolean): string {
	let v = value.replace(CONTROL, "").replace(TAGS, "");
	v = v.replace(/\r\n?/g, "\n");
	if (!multiline) return v.replace(/\s*\n\s*/g, " ").trim();
	return v
		.split("\n")
		.map((line) => line.trim())
		.join("\n")
		.replace(/\n{3,}/g, "\n\n")
		.trim();
}

/** Relativer Pfad auf derselben Website, ohne // am Anfang. */
export const SAFE_PATH = /^\/(?!\/)[^\s<>"'`\\]*$/;

export const text = (max = 300) => z.string().transform((v) => plain(v, false)).pipe(z.string().max(max, `Höchstens ${max} Zeichen`));
export const multiline = (max = 2000) => z.string().transform((v) => plain(v, true)).pipe(z.string().max(max, `Höchstens ${max} Zeichen`));

const httpUrl = (message: string) => z.url({ protocol: /^https?$/, hostname: z.regexes.domain, error: message }).max(500);
const HTTP_URL = httpUrl("x");
const isHttpUrl = (v: string) => HTTP_URL.safeParse(v).success;

/*
 * „Leer oder …“ als Einzelprüfung mit refine statt z.union: Bei einer Union meldet Zod nur
 * „Invalid input“, hier soll der deutsche Hinweis beim Feld stehen.
 */

/** Leer oder Adresse mit http(s). */
export const url = () =>
	z
		.string()
		.transform((v) => plain(v, false))
		.pipe(z.string().refine((v) => v === "" || isHttpUrl(v), "Nur Adressen mit https:// oder http://"));

/** Pflicht-Adresse mit http(s). */
export const requiredUrl = () =>
	z
		.string()
		.transform((v) => plain(v, false))
		.pipe(httpUrl("Nur Adressen mit https:// oder http://"));

/** Leer, Pfad wie /kontakt oder Adresse mit http(s). */
export const link = () =>
	z
		.string()
		.transform((v) => plain(v, false))
		.pipe(z.string().refine((v) => v === "" || (v.length <= 500 && SAFE_PATH.test(v)) || isHttpUrl(v), "Ein Pfad wie /kontakt oder eine Adresse mit https://"));

const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
/** Leer oder HH:MM */
export const time = () =>
	z
		.string()
		.transform((v) => v.trim())
		.pipe(z.string().refine((v) => v === "" || TIME.test(v), "Uhrzeit als HH:MM"));

export function isDate(value: string): boolean {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
	if (!m) return false;
	const y = Number(m[1]);
	const mo = Number(m[2]);
	const d = Number(m[3]);
	const dt = new Date(Date.UTC(y, mo - 1, d));
	return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** Leer oder gültiges Datum YYYY-MM-DD */
export const date = () =>
	z
		.string()
		.transform((v) => v.trim())
		.pipe(z.string().refine((v) => v === "" || isDate(v), "Datum als JJJJ-MM-TT"));

/** Pflicht-Datum YYYY-MM-DD */
export const requiredDate = () =>
	z
		.string()
		.transform((v) => v.trim())
		.pipe(z.string().refine(isDate, "Bitte ein Datum angeben"));
