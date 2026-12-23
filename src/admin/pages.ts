/**
 * Seiten der Firmendaten: Navigation, Sichtbarkeit nach Rechten und eingeschalteten Bereichen, und wohin ein
 * Prüfpfad (etwa „modules.prices.items.0.label“) gehört. Ohne React, damit es sich ohne Browser testen lässt.
 */
import { MODULE_FIELDS, MODULE_KEYS, MODULES, type ModuleKey } from "../engine/modules";
import { DAY_KEYS, dayLabels, type DayKey } from "../engine/hours";
import { COMPANY_TABS, FIELDS, PROFILE_QUESTIONS, tabOf, type CompanyTab, type FieldDef, type FieldKey, type Profile, type SectionKey } from "../engine/register";
import type { ValidationIssue } from "../engine/schema";
import type { IconName } from "./ui/icons";

export interface Rights {
	manage: boolean;
	edit: boolean;
	fields: string[];
	modules: ModuleKey[];
}

export type PageId = "uebersicht" | "firma" | ModuleKey | "einbinden" | "sichern" | "einstellungen";

export interface PageDef {
	id: PageId;
	label: string;
	intro: string;
	icon: IconName;
	/** Unter der Trennlinie (höchstens zwei, Einstellungen ganz unten) */
	bottom?: boolean;
	/** Bereich: nur sichtbar, wenn eingeschaltet und für die Rolle erlaubt */
	module?: ModuleKey;
	/** Nur Administratoren */
	admin?: boolean;
}

const mod = (k: ModuleKey, icon: IconName): PageDef => ({ id: k, label: MODULES[k].label, intro: MODULES[k].intro, icon, module: k });

export const PAGES: readonly PageDef[] = [
	{ id: "uebersicht", label: "Übersicht", intro: "Was noch fehlt, mit Rechtsgrundlage.", icon: "dashboard" },
	{ id: "firma", label: "Firma", intro: "Pflichtangaben für Impressum, Datenschutz und Suchmaschinen.", icon: "building" },
	mod("hours", "clock"),
	mod("prices", "euro"),
	mod("social", "link"),
	mod("faq", "info"),
	mod("banner", "notice"),
	{ id: "einbinden", label: "Einbinden", intro: "Rechtsseiten, Bausteine für den Editor und Platzhalter für Texte und SEO.", icon: "copy", admin: true },
	mod("seo", "search"),
	{ id: "sichern", label: "Sichern & Übertragen", intro: "Sicherung herunterladen, eine Sicherung oder den WordPress-Export einspielen.", icon: "refresh", admin: true, bottom: true },
	{ id: "einstellungen", label: "Einstellungen", intro: "Bereiche ein- und ausschalten, Rollen freigeben.", icon: "settings", admin: true, bottom: true },
];

/** Was die Person sieht: Seiten für Administratoren und Bereiche nur, wenn erlaubt und eingeschaltet. */
export function visiblePages(rights: Pick<Rights, "manage" | "modules">, on: Record<ModuleKey, boolean>): PageDef[] {
	return PAGES.filter((p) => (!p.admin || rights.manage) && (!p.module || (on[p.module] && rights.modules.includes(p.module))));
}

/** Ziel innerhalb einer Seite: Feld, Abschnitt oder Frage auf „Firma“, sonst die erste markierte Eingabe. */
export type Jump = { kind: "field"; field: FieldKey } | { kind: "section"; section: SectionKey } | { kind: "question"; question: keyof Profile } | { kind: "legal" } | { kind: "invalid" };

export interface IssueTarget {
	page: PageId;
	tab?: CompanyTab;
	jump: Jump;
	/** Name der Angabe, etwa „Postleitzahl“ oder „Position 3“ */
	label: string;
	/** Wo sie steht, etwa „Firma › Anschrift“ */
	where: string;
}

const pageLabel = (id: PageId) => PAGES.find((p) => p.id === id)!.label;

/** Name einer Angabe in einem Bereich, aus ihrem Pfad (relativ zum Bereich) */
function moduleLabel(k: ModuleKey, rest: string): string {
	const [head = "", index = ""] = rest.split(".");
	if (k === "hours" && head === "days" && (DAY_KEYS as readonly string[]).includes(index)) return dayLabels("de")[index as DayKey].long;
	const n = Number(index);
	if (index !== "" && Number.isInteger(n)) {
		const one: Partial<Record<ModuleKey, string>> = { hours: "Termin", prices: "Position", social: "Profil", faq: "Frage" };
		return `${one[k] ?? "Eintrag"} ${n + 1}`;
	}
	return MODULE_FIELDS[k][head]?.label ?? MODULES[k].label;
}

/** Wohin ein Prüfpfad führt. Unbekannte Pfade landen auf „Firma“. */
export function issueTarget(path: string): IssueTarget {
	const m = /^modules\.(\w+)\.?(.*)$/.exec(path);
	if (m && (MODULE_KEYS as readonly string[]).includes(m[1]!)) {
		const k = m[1] as ModuleKey;
		return { page: k, jump: { kind: "invalid" }, label: moduleLabel(k, m[2]!), where: pageLabel(k) };
	}
	if (path.startsWith("settings")) return { page: "einstellungen", jump: { kind: "invalid" }, label: "Einstellung", where: pageLabel("einstellungen") };
	const [head = "", field = ""] = path.split(".");
	if (head === "company" && Object.hasOwn(FIELDS, field)) {
		const def = FIELDS[field as FieldKey] as FieldDef;
		const tab = tabOf(def.section);
		return { page: "firma", tab, jump: { kind: "field", field: field as FieldKey }, label: def.label, where: `${pageLabel("firma")} › ${COMPANY_TABS[tab].label}` };
	}
	if (head === "profile" && Object.hasOwn(PROFILE_QUESTIONS, field)) {
		return { page: "firma", jump: { kind: "question", question: field as keyof Profile }, label: PROFILE_QUESTIONS[field as keyof Profile].label, where: `${pageLabel("firma")} › Rechtsform` };
	}
	return { page: "firma", jump: { kind: "invalid" }, label: "Angabe", where: pageLabel("firma") };
}

/** Prüffehler als „Name: Satz“ */
export const issueText = (i: ValidationIssue): string => `${issueTarget(i.path).label}: ${i.message}`;
