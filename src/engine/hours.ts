/**
 * Logik der Öffnungszeiten (Port von UNDT_Hours).
 *
 * Je Tag ein Schalter für geschlossen und zwei Zeitfenster. Ein Fenster, das vor seinem Beginn endet,
 * reicht über Mitternacht (22:00 bis 02:00) und gehört zu dem Tag, an dem es beginnt. 00:00 bis 00:00
 * bedeutet rund um die Uhr und wird als 00:00 bis 23:59 gespeichert.
 *
 * Alles hier ist rein: Daten rein, Ergebnis raus. „Heute“ kommt immer als Datum in der Zeitzone der
 * Website von außen (nowInZone), damit Server und Tests dasselbe rechnen.
 */

export const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type DayKey = (typeof DAY_KEYS)[number];

export interface Slot {
	from: string;
	to: string;
}
export interface DayHours {
	closed: boolean;
	slots: Slot[];
}
export type WeekHours = Record<DayKey, DayHours>;

export interface SpecialRow {
	date: string;
	closed: boolean;
	from: string;
	to: string;
	note: string;
}

export const SLOTS = 2;

const GERMAN: Record<DayKey, [string, string]> = {
	mon: ["Montag", "Mo"],
	tue: ["Dienstag", "Di"],
	wed: ["Mittwoch", "Mi"],
	thu: ["Donnerstag", "Do"],
	fri: ["Freitag", "Fr"],
	sat: ["Samstag", "Sa"],
	sun: ["Sonntag", "So"],
};
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const SCHEMA_DAYS: Record<DayKey, string> = {
	mon: "Monday",
	tue: "Tuesday",
	wed: "Wednesday",
	thu: "Thursday",
	fri: "Friday",
	sat: "Saturday",
	sun: "Sunday",
};

export function emptyDay(): DayHours {
	return { closed: false, slots: Array.from({ length: SLOTS }, () => ({ from: "", to: "" })) };
}
export function emptyWeek(): WeekHours {
	return Object.fromEntries(DAY_KEYS.map((d) => [d, emptyDay()])) as WeekHours;
}

/**
 * Ein Zeitfenster aus zwei Uhrzeiten (bereits als HH:MM geprüft).
 * null: halb ausgefüllt oder gleiche Uhrzeiten (außer 00:00, das heißt rund um die Uhr).
 */
export function window(from: string, to: string): Slot | null {
	if (!from || !to) return null;
	if (from === to) {
		if (from !== "00:00") return null;
		return { from, to: "23:59" };
	}
	return { from, to };
}

/** Die belegten Fenster eines Tages; leer, wenn geschlossen. */
export function slotsOf(day: DayHours | undefined): Slot[] {
	if (!day || day.closed) return [];
	return day.slots.filter((s) => s.from && s.to);
}

export function hasData(week: WeekHours): boolean {
	return DAY_KEYS.some((d) => week[d].closed || week[d].slots.some((s) => s.from !== ""));
}

/** Tagesbezeichnungen: Deutsch fest, sonst über Intl in der Sprache der Website. */
export function dayLabels(lang: "de" | "site", locale = "de"): Record<DayKey, { long: string; short: string }> {
	if (lang === "de") return Object.fromEntries(DAY_KEYS.map((d) => [d, { long: GERMAN[d][0], short: GERMAN[d][1] }])) as Record<DayKey, { long: string; short: string }>;
	// 2024-01-01 war ein Montag
	const out = {} as Record<DayKey, { long: string; short: string }>;
	DAY_KEYS.forEach((d, i) => {
		const dt = new Date(Date.UTC(2024, 0, 1 + i, 12));
		let long = GERMAN[d][0];
		let short = GERMAN[d][1];
		try {
			long = new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(dt);
			short = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(dt).replace(/\.$/, "");
		} catch {
			/* unbekannte Sprache: Deutsch */
		}
		out[d] = { long, short };
	});
	return out;
}

/** „24. Dezember 2026“ (Deutsch) bzw. lange Datumsform der Website-Sprache. */
export function dateLabel(date: string, lang: "de" | "site", locale = "de"): string {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
	if (!m) return "";
	const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
	if (lang === "de") return `${d}. ${MONTHS[mo - 1]} ${y}`;
	try {
		return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(Date.UTC(y, mo - 1, d, 12)));
	} catch {
		return `${d}. ${MONTHS[mo - 1]} ${y}`;
	}
}

export interface HoursGroup {
	days: DayKey[];
	closed: boolean;
	slots: Slot[];
}

/** Aufeinanderfolgende Tage mit gleichen Zeiten zusammenfassen („Mo – Fr 09:00 – 18:00“). */
export function grouped(week: WeekHours, order: readonly DayKey[] = DAY_KEYS): HoursGroup[] {
	const out: (HoursGroup & { sig: string })[] = [];
	for (const day of order) {
		const slots = slotsOf(week[day]);
		const closed = slots.length === 0;
		const sig = closed ? "closed" : JSON.stringify(slots);
		const last = out[out.length - 1];
		if (last && last.sig === sig) {
			last.days.push(day);
			continue;
		}
		out.push({ sig, days: [day], closed, slots });
	}
	return out.map(({ sig: _s, ...g }) => g);
}

export function perDay(week: WeekHours, order: readonly DayKey[] = DAY_KEYS): HoursGroup[] {
	return order.map((day) => {
		const slots = slotsOf(week[day]);
		return { days: [day], closed: slots.length === 0, slots };
	});
}

const DASH = " – ";

/** „Mo“, „Mo, Di“ oder „Mo – Fr“ */
export function dayRange(days: readonly DayKey[], labels: Record<DayKey, { long: string; short: string }>, short = true): string {
	const name = (d: DayKey) => (short ? labels[d].short : labels[d].long);
	if (days.length === 0) return "";
	if (days.length === 1) return name(days[0]!);
	if (days.length === 2) return `${name(days[0]!)}, ${name(days[1]!)}`;
	return `${name(days[0]!)}${DASH}${name(days[days.length - 1]!)}`;
}

export function slotText(slot: Slot, suffix = ""): string {
	const t = `${slot.from}${DASH}${slot.to}`;
	return suffix ? `${t} ${suffix}` : t;
}

// ------------------------------------------------------------------ Kalender

/** Wochentag eines Datums YYYY-MM-DD. */
export function weekdayOf(date: string): DayKey {
	const [y, m, d] = date.split("-").map(Number) as [number, number, number];
	const js = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sonntag
	return DAY_KEYS[(js + 6) % 7]!;
}

export function addDays(date: string, days: number): string {
	const [y, m, d] = date.split("-").map(Number) as [number, number, number];
	return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Datum und Uhrzeit jetzt in einer Zeitzone (Europe/Berlin, wenn unbekannt). */
export function nowInZone(timeZone: string, at: Date = new Date()): { date: string; time: string } {
	const fmt = (tz: string) =>
		new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
	let f: Intl.DateTimeFormat;
	try {
		f = fmt(timeZone || "Europe/Berlin");
	} catch {
		f = fmt("Europe/Berlin");
	}
	const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
	return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

export interface DayResult {
	closed: boolean;
	slots: Slot[];
	note: string;
	special: boolean;
}

/** Die Fenster eines Kalendertags, Sonderregelungen eingerechnet. */
export function dayFor(week: WeekHours, special: readonly SpecialRow[], date: string): DayResult {
	const row = special.find((s) => s.date === date);
	if (row) {
		const w = row.closed ? null : window(row.from, row.to);
		const slots = w ? [w] : [];
		return { closed: slots.length === 0, slots, note: row.note, special: true };
	}
	const slots = slotsOf(week[weekdayOf(date)]);
	return { closed: slots.length === 0, slots, note: "", special: false };
}

/** Ob zu Datum und Uhrzeit geöffnet ist, einschließlich Fenstern über Mitternacht vom Vortag. */
export function isOpenAt(week: WeekHours, special: readonly SpecialRow[], date: string, time: string): boolean {
	for (const s of dayFor(week, special, addDays(date, -1)).slots) {
		if (s.to < s.from && time < s.to) return true;
	}
	for (const s of dayFor(week, special, date).slots) {
		if (s.to < s.from) {
			if (time >= s.from) return true;
			continue;
		}
		// 23:59 steht für das Tagesende
		if (time >= s.from && (time < s.to || s.to === "23:59")) return true;
	}
	return false;
}

/** Künftige Sondertermine ab heute, aufsteigend. */
export function upcomingSpecial<T extends { date: string }>(special: readonly T[], today: string): T[] {
	return special.filter((s) => s.date >= today).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** openingHoursSpecification: gleiche Fenster über alle Tage zusammengefasst. */
export function openingHoursSpecification(week: WeekHours): Record<string, unknown>[] {
	if (!hasData(week)) return [];
	const buckets = new Map<string, { opens: string; closes: string; days: string[] }>();
	for (const day of DAY_KEYS) {
		for (const s of slotsOf(week[day])) {
			const k = `${s.from}-${s.to}`;
			const b = buckets.get(k) ?? { opens: s.from, closes: s.to, days: [] };
			if (!b.days.includes(SCHEMA_DAYS[day])) b.days.push(SCHEMA_DAYS[day]);
			buckets.set(k, b);
		}
	}
	return [...buckets.values()].map((b) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: b.days, opens: b.opens, closes: b.closes }));
}
