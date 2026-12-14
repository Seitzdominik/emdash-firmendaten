/**
 * „Zu erledigen“ für die Übersicht (Port von UNDT_Todo): fehlende Angaben eines Abschnitts werden zu
 * einem Eintrag gebündelt, alles andere einzeln nach Dringlichkeit. Jeder Eintrag hat genau eine Aktion.
 * Dazu der Erststart in vier Schritten (UNDT_Overview::steps).
 */
import type { AuditIssue } from "./audit";
import { FIELDS, SECTIONS, type FieldDef, type FieldKey, type SectionKey } from "./register";

/** Abschnitte, deren fehlende Angaben gemeinsam gezählt werden. */
const BUNDLE: Partial<Record<SectionKey, SectionKey>> = { chamber: "profession" };

const PHRASES: Partial<Record<SectionKey, string>> = {
	identity: "Angaben zu deiner Firma",
	address: "Angaben zur Anschrift",
	contact: "Kontaktangaben",
	register: "Angaben zum Registereintrag",
	register2: "Angaben zur Komplementär-GmbH",
	representation: "Angaben zur Vertretung",
	capital: "Angaben zur Abwicklung",
	tax: "steuerliche Angaben",
	bank: "Angaben zur Bankverbindung",
	profession: "Angaben zu deinem Beruf",
	authority: "Angaben zur Aufsichtsbehörde",
	insurance: "Angaben zur Berufshaftpflicht",
	editorial: "Angaben zur redaktionellen Verantwortung",
};

const SINGLE_TITLES: Partial<Record<FieldKey, string>> = { editorial_name: "Verantwortliche Person für Inhalte fehlt" } as Partial<Record<FieldKey, string>>;

export type TodoAction = "enter" | "complete" | "edit_page" | "choose_page" | "check" | "apply";

export const ACTION_LABELS: Record<TodoAction, string> = {
	enter: "Eintragen",
	complete: "Ergänzen",
	edit_page: "Seite bearbeiten",
	choose_page: "Seite wählen",
	check: "Prüfen",
	apply: "Übernehmen",
};

export interface TodoItem {
	id: string;
	/** open: zu tun, notice: Hinweis */
	tone: "open" | "notice";
	level: AuditIssue["level"];
	title: string;
	desc: string;
	law: string;
	action: TodoAction;
	/** Feld, zu dem die Aktion springt (bzw. dessen Vorschlag sie übernimmt) */
	field: FieldKey;
	tab: AuditIssue["tab"];
	/** Link zum Bearbeiten eines Inhalts */
	edit?: string;
	/** Nur Administratoren können das erledigen */
	adminOnly: boolean;
}

export interface TodoContext {
	/** Darf die Person diese Angabe ändern? */
	canEdit: (field: FieldKey) => boolean;
	/** Ist die Angabe befüllt? */
	has: (field: FieldKey) => boolean;
	/** Gibt es einen Vorschlag zum Übernehmen? */
	suggestion: (field: FieldKey) => { label: string } | undefined;
	/** Darf die Person Seiten bearbeiten (Links zu Inhalten)? */
	manage: boolean;
}

function firstSentence(text: string): string {
	const m = /^(.+?[.!?])\s+\p{Lu}/u.exec(text.trim());
	return m ? m[1]! : text.trim();
}

function join(parts: string[]): string {
	if (parts.length < 2) return parts[0] ?? "";
	return `${parts.slice(0, -1).join(", ")} und ${parts[parts.length - 1]}`;
}

export function todoItems(issues: readonly AuditIssue[], ctx: TodoContext): TodoItem[] {
	const missing = new Map<SectionKey, AuditIssue[]>();
	const other: AuditIssue[] = [];
	for (const i of issues) {
		if (i.kind === "missing") {
			const section = (FIELDS[i.field] as FieldDef).section;
			const key = BUNDLE[section] ?? section;
			missing.set(key, [...(missing.get(key) ?? []), i]);
		} else other.push(i);
	}

	const items: TodoItem[] = [];
	for (const [section, group] of missing) {
		const first = group[0]!;
		const bases = [...new Set(group.map((g) => g.basis).filter(Boolean))];
		const adminOnly = !group.some((g) => ctx.canEdit(g.field));
		const base = { tone: "open" as const, level: "error" as const, law: bases[0] ?? "", field: first.field, tab: first.tab, adminOnly };
		if (group.length === 1) {
			items.push({ ...base, id: `missing-${first.field}`, title: SINGLE_TITLES[first.field] ?? first.title, desc: firstSentence(first.detail), action: "enter" });
		} else {
			const phrase = PHRASES[section] ?? `Angaben im Abschnitt „${SECTIONS[section]}“`;
			const labels = group.map((g) => (FIELDS[g.field] as FieldDef).label);
			const sentence = join(labels);
			items.push({
				...base,
				id: `missing-${section}`,
				title: `${group.length} ${phrase} fehlen`,
				desc: /[.!?]$/.test(sentence) ? sentence : `${sentence}.`,
				action: "complete",
			});
		}
	}

	for (const level of ["error", "warning", "notice"] as const) {
		for (const i of other) {
			if (i.level !== level) continue;
			const section = (FIELDS[i.field] as FieldDef | undefined)?.section;
			let action: TodoAction;
			if (i.edit && ctx.manage) action = "edit_page";
			else if (section === "pages") action = "choose_page";
			else if (ctx.suggestion(i.field)) action = "apply";
			else action = ctx.has(i.field) ? "check" : "enter";
			items.push({
				id: `${i.field}-${i.title}`,
				tone: level === "notice" ? "notice" : "open",
				level,
				title: i.title,
				desc: firstSentence(i.detail),
				law: i.basis,
				action,
				field: i.field,
				tab: i.tab,
				edit: i.edit,
				adminOnly: action === "edit_page" ? false : !ctx.canEdit(i.field),
			});
		}
	}
	return items;
}

// ------------------------------------------------------------------ Erststart

export type StepKey = "form" | "questions" | "required" | "imprint";
export interface Step {
	key: StepKey;
	title: string;
	desc: string;
	button: string;
	state: "done" | "current" | "open";
}

export function onboardingSteps(input: { setUp: boolean; missing: number; formLabel: string; imprintEmbedded: boolean }): Step[] {
	const done: Record<StepKey, boolean> = {
		form: input.setUp,
		questions: input.setUp,
		required: input.setUp && input.missing === 0,
		imprint: input.imprintEmbedded,
	};
	const defs: Omit<Step, "state">[] = [
		{ key: "form", title: "Rechtsform wählen", desc: input.setUp ? input.formLabel : "Davon hängt ab, welche Angaben für dich Pflicht sind.", button: "Rechtsform wählen" },
		{
			key: "questions",
			title: "Ein paar Fragen beantworten",
			desc: "Etwa ob du einen reglementierten Beruf ausübst oder einen Blog hast. Danach siehst du nur die Angaben, die du wirklich brauchst.",
			button: "Fragen beantworten",
		},
		{ key: "required", title: "Pflichtangaben eintragen", desc: "Name, Anschrift, Kontakt und was für deine Rechtsform dazugehört.", button: "Angaben eintragen" },
		{ key: "imprint", title: "Impressum einbinden", desc: "Den fertigen Baustein auf deiner Impressum-Seite einfügen.", button: "Rechtsseiten ansehen" },
	];
	let current = false;
	return defs.map((d) => {
		if (done[d.key]) return { ...d, state: "done" };
		if (!current) {
			current = true;
			return { ...d, state: "current" };
		}
		return { ...d, state: "open" };
	});
}
