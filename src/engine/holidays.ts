/**
 * Gesetzliche Feiertage je Bundesland (Port von UNDT_Holidays).
 *
 * Nur Feiertage, die im ganzen Land gelten. Was nur in einzelnen Gemeinden gilt, fehlt bewusst
 * (Mariä Himmelfahrt in Bayern, Fronleichnam in Teilen Sachsens und Thüringens, Augsburger
 * Friedensfest). Einmalige Feiertage passen in keine Regel und fehlen ebenfalls.
 * Stand Oktober 2026, wie im WP-Plugin.
 *
 * Feiertage werden nicht bei jedem Aufruf berechnet: Die Admin-Seite trägt sie auf Knopfdruck als
 * Sondertermine ein.
 */
import { addDays } from "./hours";
import { isDate } from "./sanitize";
import { STATES } from "./register";

type Rule = [when: string | number, states: readonly string[]];

/** Regel: „MM-DD“ fest, Zahl = Tage ab Ostersonntag, „bbt“ = Buß- und Bettag. Leere Liste = alle Länder. */
const RULES: Record<string, Rule> = {
	neujahr: ["01-01", []],
	heilige_drei_koenige: ["01-06", ["BW", "BY", "ST"]],
	frauentag: ["03-08", ["BE", "MV"]],
	karfreitag: [-2, []],
	ostersonntag: [0, ["BB"]],
	ostermontag: [1, []],
	tag_der_arbeit: ["05-01", []],
	christi_himmelfahrt: [39, []],
	pfingstsonntag: [49, ["BB"]],
	pfingstmontag: [50, []],
	fronleichnam: [60, ["BW", "BY", "HE", "NW", "RP", "SL"]],
	mariae_himmelfahrt: ["08-15", ["SL"]],
	weltkindertag: ["09-20", ["TH"]],
	tag_der_deutschen_einheit: ["10-03", []],
	reformationstag: ["10-31", ["BB", "HB", "HH", "MV", "NI", "SN", "ST", "SH", "TH"]],
	allerheiligen: ["11-01", ["BW", "BY", "NW", "RP", "SL"]],
	buss_und_bettag: ["bbt", ["SN"]],
	weihnachten_1: ["12-25", []],
	weihnachten_2: ["12-26", []],
};

const LABELS: Record<string, string> = {
	neujahr: "Neujahr",
	heilige_drei_koenige: "Heilige Drei Könige",
	frauentag: "Internationaler Frauentag",
	karfreitag: "Karfreitag",
	ostersonntag: "Ostersonntag",
	ostermontag: "Ostermontag",
	tag_der_arbeit: "Tag der Arbeit",
	christi_himmelfahrt: "Christi Himmelfahrt",
	pfingstsonntag: "Pfingstsonntag",
	pfingstmontag: "Pfingstmontag",
	fronleichnam: "Fronleichnam",
	mariae_himmelfahrt: "Mariä Himmelfahrt",
	weltkindertag: "Weltkindertag",
	tag_der_deutschen_einheit: "Tag der Deutschen Einheit",
	reformationstag: "Reformationstag",
	allerheiligen: "Allerheiligen",
	buss_und_bettag: "Buß- und Bettag",
	weihnachten_1: "1. Weihnachtstag",
	weihnachten_2: "2. Weihnachtstag",
};

const pad = (n: number) => String(n).padStart(2, "0");

/** Ostersonntag (anonymer gregorianischer Algorithmus) als YYYY-MM-DD. */
export function easter(year: number): string {
	const a = year % 19;
	const b = Math.floor(year / 100);
	const c = year % 100;
	const d = Math.floor(b / 4);
	const e = b % 4;
	const f = Math.floor((b + 8) / 25);
	const g = Math.floor((b - f + 1) / 3);
	const h = (19 * a + b - d - g + 15) % 30;
	const i = Math.floor(c / 4);
	const k = c % 4;
	const l = (32 + 2 * e + 2 * i - h - k) % 7;
	const m = Math.floor((a + 11 * h + 22 * l) / 451);
	const month = Math.floor((h + l - 7 * m + 114) / 31);
	const day = ((h + l - 7 * m + 114) % 31) + 1;
	return `${year}-${pad(month)}-${pad(day)}`;
}

/** Mittwoch vor dem 23. November (zwischen dem 16. und dem 22.). */
function bussUndBettag(year: number): string {
	const nov23 = new Date(Date.UTC(year, 10, 23)).getUTCDay(); // 0 = Sonntag, 3 = Mittwoch
	const back = ((nov23 - 3 + 7) % 7) || 7;
	return addDays(`${year}-11-23`, -back);
}

export function isState(state: string): state is keyof typeof STATES {
	return Object.hasOwn(STATES, state);
}

/** Feiertage eines Landes in einem Jahr, nach Datum sortiert. */
export function forState(state: string, year: number): { date: string; label: string }[] {
	const s = state.toUpperCase();
	if (!isState(s)) return [];
	const e = easter(year);
	const out: { date: string; label: string }[] = [];
	for (const [key, [when, states]] of Object.entries(RULES)) {
		if (states.length && !states.includes(s)) continue;
		const date = typeof when === "number" ? addDays(e, when) : when === "bbt" ? bussUndBettag(year) : `${year}-${when}`;
		out.push({ date, label: LABELS[key]! });
	}
	return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Feiertage der nächsten zwölf Monate ab einem Tag (einschließlich). */
export function upcomingHolidays(state: string, from: string): { date: string; label: string }[] {
	if (!isDate(from)) return [];
	const year = Number(from.slice(0, 4));
	const until = `${year + 1}${from.slice(4)}`;
	return [...forState(state, year), ...forState(state, year + 1)].filter((h) => h.date >= from && h.date < until);
}
