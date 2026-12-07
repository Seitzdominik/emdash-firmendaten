/**
 * Vorschläge für Kammer, berufsrechtliche Regelungen, Erlaubnis und Schema-Typ nach dem Beruf
 * (Port von UNDT_Professions). Daten aus berufe.data.ts, erzeugt aus data/berufe.json.
 *
 * Übernommene Vorschläge werden als Kopie in die Angaben geschrieben, nicht verknüpft.
 * chamber_ref merkt sich, welche Kammer übernommen wurde, damit spätere Datenänderungen auffallen.
 */
import { BERUFE } from "./berufe.data";

export interface Regelwerk {
	name: string;
	kurz: string;
	url: string;
	ok: boolean;
}
export interface Kammer {
	name: string;
	url: string;
	gruppen: string[];
	laender: string[];
	bundesweit: boolean;
	hilfe: string;
	regeln: ({ ref: string } | { name: string; ok: boolean })[];
	regeln_url: string;
	ok: boolean;
}
export interface Beruf {
	titel: [string, string][];
	gruppe: string;
	kammer_gruppe: string;
	regeln_bund: string[];
	regeln_url: string;
}
export interface BerufeData {
	stand: string;
	regelwerke: Record<string, Regelwerk>;
	kammern: Record<string, Kammer>;
	verzeichnisse: Record<string, string>;
	berufe: Record<string, Beruf>;
	erlaubnis: Record<string, { titel: [string, string]; aufsicht: string; register: string }>;
	handwerk: { verzeichnis: string };
}

export const BERUFE_STAND = BERUFE.stand;

const GROUP_LABELS: Record<string, string> = {
	heilberufe: "Heilberufe",
	gesundheitsfachberufe: "Gesundheitsfachberufe",
	rechtsberatung: "Recht",
	steuer_wirtschaft: "Steuern und Wirtschaftsprüfung",
	planung: "Planen und Bauen",
	handwerk: "Gesundheitshandwerk",
};

/** schema.org-Typ je Beruf (für den Vorschlag unter Suchmaschinen). */
const SCHEMA_TYPES: Record<string, string> = {
	arzt: "Physician",
	zahnarzt: "Dentist",
	tierarzt: "VeterinaryCare",
	apotheker: "Pharmacy",
	rechtsanwalt: "Attorney",
	notar: "Attorney",
	patentanwalt: "Attorney",
	steuerberater: "AccountingService",
	wirtschaftspruefer: "AccountingService",
	architekt: "ProfessionalService",
	beratender_ingenieur: "ProfessionalService",
};

const has = <T>(o: Record<string, T>, k: string): k is string => k !== "" && Object.hasOwn(o, k);

/** Berufsbezeichnungen für die Auswahl, nach Gruppe (weibliche und männliche Form). */
export function titleGroups(): { group: string; titles: string[] }[] {
	const out = new Map<string, string[]>();
	for (const beruf of Object.values(BERUFE.berufe)) {
		const group = GROUP_LABELS[beruf.gruppe] ?? beruf.gruppe;
		const list = out.get(group) ?? [];
		for (const pair of beruf.titel) for (const t of new Set(pair)) list.push(t);
		out.set(group, list);
	}
	return [...out].map(([group, titles]) => ({ group, titles }));
}

/** Beruf zu einer Bezeichnung (genaue Übereinstimmung), sonst "". */
export function professionFor(title: string): string {
	const t = title.trim();
	if (!t) return "";
	for (const [id, beruf] of Object.entries(BERUFE.berufe)) {
		if (beruf.titel.some((pair) => pair.includes(t))) return id;
	}
	return "";
}

export function profession(id: string): Beruf | null {
	return has(BERUFE.berufe, id) ? BERUFE.berufe[id]! : null;
}

export function chamber(id: string): Kammer | null {
	return has(BERUFE.kammern, id) ? BERUFE.kammern[id]! : null;
}

/**
 * Passende Kammern: landesweite für das Bundesland, sonst bundesweite. Gibt es für die Gruppe Landeskammern,
 * aber kein Bundesland, ist die Liste leer (erst das Bundesland wählen).
 */
export function chambers(professionId: string, state: string): Record<string, Kammer> {
	const beruf = profession(professionId);
	if (!beruf || !beruf.kammer_gruppe) return {};
	const land: Record<string, Kammer> = {};
	const bund: Record<string, Kammer> = {};
	let local = false;
	for (const [id, kammer] of Object.entries(BERUFE.kammern)) {
		if (!kammer.gruppen.includes(beruf.kammer_gruppe)) continue;
		if (kammer.bundesweit) {
			bund[id] = kammer;
			continue;
		}
		local = true;
		if (state && kammer.laender.includes(state)) land[id] = kammer;
	}
	return local ? land : bund;
}

function ruleLine(r: Regelwerk): string {
	return r.kurz && !r.name.includes(r.kurz) ? `${r.name} (${r.kurz})` : r.name;
}

export interface RuleLine {
	text: string;
	/** An der Quelle geprüft; sonst „Bezeichnung noch prüfen“ */
	ok: boolean;
}

/** Bundesrecht des Berufs plus die Regelungen der Kammer, ohne Doppelte. */
export function rules(professionId: string, chamberId = ""): RuleLine[] {
	const beruf = profession(professionId);
	if (!beruf) return [];
	const kammer = chamberId ? chamber(chamberId) : null;
	const out: RuleLine[] = [];
	for (const ref of beruf.regeln_bund) {
		const r = has(BERUFE.regelwerke, ref) ? BERUFE.regelwerke[ref]! : null;
		if (r) out.push({ text: ruleLine(r), ok: r.ok });
	}
	for (const regel of kammer?.regeln ?? []) {
		if ("ref" in regel) {
			const r = has(BERUFE.regelwerke, regel.ref) ? BERUFE.regelwerke[regel.ref]! : null;
			if (r) out.push({ text: ruleLine(r), ok: r.ok });
		} else {
			out.push({ text: regel.name, ok: regel.ok });
		}
	}
	const seen = new Set<string>();
	return out.filter((l) => (seen.has(l.text) ? false : (seen.add(l.text), true)));
}

/** Verzeichnis der Bundeskammer zum Nachprüfen. */
export function directory(professionId: string): string {
	const beruf = profession(professionId);
	if (!beruf) return "";
	if (beruf.kammer_gruppe === "handwerkskammern") return BERUFE.handwerk.verzeichnis;
	return BERUFE.verzeichnisse[beruf.kammer_gruppe] ?? "";
}

/** Werte, die „Übernehmen“ in die Angaben schreibt. */
export function chamberValues(professionId: string, chamberId: string): Record<string, string> {
	const beruf = profession(professionId);
	if (!beruf) return {};
	const kammer = chamberId ? chamber(chamberId) : null;
	const values: Record<string, string> = {
		prof_rules: rules(professionId, chamberId)
			.map((l) => l.text)
			.join("\n"),
		prof_rules_url: kammer && kammer.regeln_url ? kammer.regeln_url : beruf.regeln_url,
		chamber_ref: kammer ? chamberId : "",
	};
	if (kammer) {
		values.chamber_name = kammer.name;
		values.chamber_url = kammer.url;
	}
	return values;
}

export interface ChamberSuggestion {
	profession: string;
	state: string;
	/** Passende Kammern (leer: Bundesland fehlt, oder der Beruf hat keine Kammer) */
	chambers: Record<string, Kammer>;
	directory: string;
	/** Übernommene Kammer, sofern sie noch zu Beruf und Land passt */
	applied: string;
	/** Seit dem Übernehmen geänderte Kammerdaten: Feld → neuer Wert */
	changed: Record<string, string>;
	/** Kein Kammer-Vorschlag: keine Kammer (Hebamme) oder Handwerkskammer selbst eintragen */
	free: "" | "none" | "craft";
}

export function chamberSuggestion(company: Partial<Record<string, string>>): ChamberSuggestion {
	const prof = professionFor(company.job_title ?? "");
	const state = company.state ?? "";
	const ref = company.chamber_ref ?? "";
	const out: ChamberSuggestion = { profession: prof, state, chambers: {}, directory: "", applied: "", changed: {}, free: "" };
	if (!prof) return out;
	const beruf = profession(prof)!;
	out.free = beruf.kammer_gruppe === "" ? "none" : beruf.kammer_gruppe === "handwerkskammern" ? "craft" : "";
	out.chambers = chambers(prof, state);
	out.directory = directory(prof);
	const kammer = ref && Object.hasOwn(out.chambers, ref) ? chamber(ref) : null;
	if (kammer) {
		out.applied = ref;
		for (const [field, key] of [
			["chamber_name", "name"],
			["chamber_url", "url"],
		] as const) {
			const stored = (company[field] ?? "").trim();
			if (stored && stored !== kammer[key]) out.changed[field] = kammer[key];
		}
	}
	return out;
}

/** Ob eine Kammer (oder bei freien Berufen "") für diese Angaben übernommen werden darf. */
export function canApplyChamber(s: ChamberSuggestion, chamberId: string): boolean {
	if (!s.profession) return false;
	return s.free ? chamberId === "" : Object.hasOwn(s.chambers, chamberId);
}

/** schema.org-Typ für eine Berufsbezeichnung, sonst "". */
export function schemaTypeFor(title: string): string {
	return SCHEMA_TYPES[professionFor(title)] ?? "";
}

const PERMIT_NOTES: Record<string, string> = {
	heilpraktiker: "Erlaubnis nach § 1 Heilpraktikergesetz",
	versicherungsvermittler: "Erlaubnis nach § 34d GewO",
	finanzanlagenvermittler: "Erlaubnis nach § 34f GewO",
	immobilienmakler: "Erlaubnis nach § 34c GewO",
};

export interface Permit {
	id: string;
	label: string;
	note: string;
	authority: string;
	register: string;
}

/** Erlaubnispflichtige Tätigkeiten für die Hilfe bei der Aufsichtsbehörde. */
export function permits(): Permit[] {
	return Object.entries(BERUFE.erlaubnis).map(([id, p]) => ({
		id,
		label: `${p.titel[0]} / ${p.titel[1]}`,
		note: PERMIT_NOTES[id] ?? "",
		authority: p.aufsicht,
		register: p.register,
	}));
}
