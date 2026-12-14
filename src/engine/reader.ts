/**
 * Gemeinsamer Kern der Abfrage-API: aus einem gelesenen Schnappschuss wird das Firmendaten-Objekt.
 * Genutzt von getFirmendaten(Astro) (Vorlagen) und readFirmendaten() (Server, ohne Astro).
 * Hier wird nichts gelesen: die Quelle entscheidet der Aufrufer.
 */
import type { ContentSnapshot, HoursRow, SpecialOut } from "./content";
import { dayFor, isOpenAt, nowInZone, slotText, upcomingSpecial, type DayResult } from "./hours";
import { resolveDeep, resolvePortableText, resolveString } from "./placeholders";
import { SNAPSHOT_VERSION, type PublicSnapshot } from "./snapshot";

export type QueryName = "hours" | "hours_grouped" | "hours_special" | "prices" | "faq" | "social";
export interface QueryResult {
	hours: HoursRow[];
	hours_grouped: HoursRow[];
	hours_special: SpecialOut[];
	prices: NonNullable<ContentSnapshot["prices"]>["groups"];
	faq: NonNullable<ContentSnapshot["faq"]>["groups"];
	social: NonNullable<ContentSnapshot["social"]>["items"];
}

export interface Firmendaten {
	/** Der ganze Schnappschuss (Impressum, Datenschutz, Footer), null solange nichts gespeichert ist. */
	readonly snapshot: PublicSnapshot | null;
	/** Platzhalterwerte (einzeilig) */
	readonly values: Readonly<Record<string, string>>;
	/** Wert eines Platzhalters; mehrzeilige Felder als Aufzählung */
	get(key: string, fallback?: string): string;
	has(key: string): boolean;
	/** Mehrzeiliges Feld als Zeilen (etwa representatives) */
	lines(key: string): string[];
	/** Platzhalter in einem String auflösen (Überschriften, Sektionen) */
	text(value: string | null | undefined): string;
	/** Wie text(), für <title> und Meta-Angaben (immer aufgelöst) */
	title(value: string | null | undefined): string;
	/** Für sichtbare, inline bearbeitbare Texte (H1): im Edit-Modus unverändert, damit beim Speichern der Platzhalter bleibt */
	heading(value: string | null | undefined): string;
	/** true im visuellen Edit-Modus von EmDash */
	readonly editing: boolean;
	/** Inhaltsbereiche aus dem Schnappschuss (abgeschaltete Bereiche sind null) */
	readonly content: ContentSnapshot | null;
	/** Zeitzone der Website (Einstellungen), sonst Europe/Berlin */
	readonly timeZone: string;
	/** Listen für eigene Ausgaben; group filtert nach Gruppe (Groß/klein egal), limit begrenzt */
	query<N extends QueryName>(name: N, opts?: { group?: string; limit?: number }): QueryResult[N];
	/** Jetzt geöffnet? Rechnet beim Aufruf in der Zeitzone der Website (im Seiten-Cache ggf. veraltet). */
	isOpen(): boolean;
	/** Die heute geltenden Zeiten, Sondertermine eingerechnet, mit fertigem Text */
	today(): (DayResult & { text: string }) | null;
	/** Portable Text auflösen (Spans, Links, Bedingungen) */
	portableText<T>(value: T): T;
	/** Alle Strings in einem Wert auflösen (Blockdaten) */
	resolve<T>(value: T): T;
}


export const DEFAULT_TIME_ZONE = "Europe/Berlin";

/** Nur ein Schnappschuss im aktuellen Format zählt; alles andere gilt als „noch nichts gespeichert“. */
export function isSnapshot(value: unknown): value is PublicSnapshot {
	return !!value && typeof value === "object" && (value as { v?: unknown }).v === SNAPSHOT_VERSION && typeof (value as { values?: unknown }).values === "object";
}

export function createFirmendaten(snap: unknown, options: { timeZone?: string; editing?: boolean } = {}): Firmendaten {
	const timeZone = options.timeZone || DEFAULT_TIME_ZONE;
	const editing = options.editing === true;
	const snapshot = isSnapshot(snap) ? snap : null;
	const values: Record<string, string> = snapshot?.values ?? {};
	const fields: Record<string, string> = snapshot?.fields ?? {};
	const text = (value: string | null | undefined) => (value ? resolveString(value, values) : "");
	const content = snapshot?.content ?? null;
	const hours = content?.hours ?? null;
	const byGroup = <T extends { name: string }>(groups: T[], group?: string) =>
		group ? groups.filter((g) => g.name.toLowerCase() === group.trim().toLowerCase()) : groups;
	const limit = <T,>(list: T[], n?: number) => (n && n > 0 ? list.slice(0, n) : list);
	const query = ((name: QueryName, opts: { group?: string; limit?: number } = {}) => {
		switch (name) {
			case "hours":
				return hours?.perDay ?? [];
			case "hours_grouped":
				return hours?.grouped ?? [];
			case "hours_special":
				return limit(hours ? upcomingSpecial(hours.specialOut, nowInZone(timeZone).date) : [], opts.limit);
			case "prices":
				return byGroup(content?.prices?.groups ?? [], opts.group);
			case "faq":
				return byGroup(content?.faq?.groups ?? [], opts.group);
			case "social":
				return limit(content?.social?.items ?? [], opts.limit);
		}
	}) as Firmendaten["query"];
	return {
		snapshot,
		editing,
		content,
		timeZone,
		query,
		isOpen: () => {
			if (!hours) return false;
			const now = nowInZone(timeZone);
			return isOpenAt(weekOf(hours.week), hours.special, now.date, now.time);
		},
		today: () => {
			if (!hours) return null;
			const day = dayFor(weekOf(hours.week), hours.special, nowInZone(timeZone).date);
			return { ...day, text: day.closed ? hours.closedLabel : day.slots.map((s) => slotText(s, hours.suffix)).join(", ") };
		},
		values,
		get: (key, fallback = "") => (Object.hasOwn(values, key) && values[key]) || fallback,
		has: (key) => Object.hasOwn(values, key) && values[key] !== "",
		lines: (key) =>
			Object.hasOwn(fields, key)
				? (fields[key] ?? "")
						.split("\n")
						.map((l) => l.trim())
						.filter(Boolean)
				: [],
		text,
		title: text,
		heading: (value) => (editing ? (value ?? "") : text(value)),
		portableText: (value) => resolvePortableText(value, values),
		resolve: (value) => resolveDeep(value, values),
	};
}

/** Schnappschuss-Woche (Fenster je Tag) in das Format der Engine. */
function weekOf(week: NonNullable<ContentSnapshot["hours"]>["week"]) {
	return Object.fromEntries(Object.entries(week).map(([d, slots]) => [d, { closed: slots.length === 0, slots }])) as Parameters<typeof dayFor>[0];
}

