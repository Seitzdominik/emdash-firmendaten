/**
 * Prüfung „Zu erledigen“ (wie UNDT_Audit): fehlende Pflichtangaben und strukturelle Regeln,
 * jeweils mit Rechtsgrundlage. Der Inhalts-Scan der Rechtsseiten (OS-Plattform, § 5 TMG …) steht in
 * legal.ts und läuft in der Route legal/status, weil er die Seiteninhalte lesen muss.
 */
import { FIELD_KEYS, FIELDS, tabOf, type CompanyTab, type FieldKey } from "./register";
import type { FirmendatenData } from "./schema";
import { createStore } from "./store";

export interface AuditIssue {
	level: "error" | "warning" | "notice";
	title: string;
	detail: string;
	basis: string;
	field: FieldKey;
	tab: CompanyTab;
	kind?: "missing";
	/** Link zum Bearbeiten eines Inhalts (Prüfung der Rechtsseiten) */
	edit?: string;
}

export function audit(data: FirmendatenData): AuditIssue[] {
	const s = createStore(data);
	const issues: AuditIssue[] = [];
	const issue = (i: Omit<AuditIssue, "tab">) => issues.push({ ...i, tab: tabOf(FIELDS[i.field].section) });

	for (const key of FIELD_KEYS) {
		const def = FIELDS[key];
		if (!("required" in def && def.required) || !s.applies(key) || s.has(key)) continue;
		issue({
			level: "error",
			title: `${def.label} fehlt`,
			detail: "help" in def ? def.help : "",
			basis: "basis" in def ? def.basis : "",
			field: key,
			kind: "missing",
		});
	}

	if (s.has("email") && !s.has("phone") && !s.has("contact_form_url")) {
		issue({
			level: "error",
			title: "Zweiter Kommunikationsweg fehlt",
			detail: "Neben der E-Mail-Adresse ist ein weiterer, unmittelbarer Kommunikationsweg erforderlich. Üblicherweise eine Telefonnummer, ersatzweise ein Kontaktformular mit zugesagter Antwort binnen 60 Minuten.",
			basis: "§ 5 Abs. 1 Nr. 2 DDG, EuGH C-649/17",
			field: "phone",
		});
	}

	if (s.profile.legal_form === "ug" && s.has("company_name") && !/haftungsbeschr/i.test(s.get("company_name"))) {
		issue({
			level: "warning",
			title: "Rechtsformzusatz der UG unvollständig",
			detail: "Der Zusatz muss als „UG (haftungsbeschränkt)“ ausgeschrieben werden. Die Abkürzung allein genügt nicht und kann zur persönlichen Haftung führen.",
			basis: "§ 5a Abs. 1 GmbHG",
			field: "company_name",
		});
	}

	// Rechnungen: Steuernummer oder USt-IdNr. Bei Regelbesteuerung meldet das fehlende Pflichtfeld USt-IdNr. das schon.
	if (!s.has("tax_number") && !s.has("vat_id") && !s.applies("vat_id")) {
		issue({
			level: s.profile.vat_status === "small_business" ? "warning" : "notice",
			title: "Steuernummer für Rechnungen fehlt",
			detail: "Jede Rechnung muss die Steuernummer oder die USt-IdNr. nennen. Kleinunternehmer haben meist nur die Steuernummer. Sie erscheint nicht im Impressum.",
			basis: "§ 14 Abs. 4 Nr. 2 UStG",
			field: "tax_number",
		});
	}

	if (s.profile.vat_status === "small_business" && !s.has("small_business_note")) {
		issue({
			level: "warning",
			title: "Kleinunternehmer-Hinweis fehlt",
			detail: "Rechnungen von Kleinunternehmern müssen auf die Steuerbefreiung hinweisen, etwa „Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.“",
			basis: "§ 34a UStDV",
			field: "small_business_note",
		});
	}

	if (s.has("share_capital") && !s.has("outstanding_contributions")) {
		issue({
			level: "notice",
			title: "Ausstehende Einlagen prüfen",
			detail: "Sobald das Stammkapital genannt wird, muss auch der Gesamtbetrag der ausstehenden Einlagen angegeben werden, falls nicht alle in Geld zu leistenden Einlagen eingezahlt sind. Sind alle Einlagen voll eingezahlt, kann dieser Punkt ignoriert werden.",
			basis: "§ 5 Abs. 1 Nr. 1 DDG",
			field: "outstanding_contributions",
		});
	}

	if (!s.profile.bfsg_exempt && s.profile.sells_to_consumers && !s.has("page_accessibility")) {
		issue({
			level: "warning",
			title: "Erklärung zur Barrierefreiheit fehlt",
			detail: "Das BFSG gilt seit dem 28.06.2025. Für Dienstleistungen an Verbraucher ist eine Erklärung zur Barrierefreiheit erforderlich, sofern die Kleinstunternehmen-Ausnahme nicht greift. Sie ist eine eigene, dauerhaft erreichbare Seite neben Impressum und Datenschutz.",
			basis: "Anlage 3 zu §§ 14, 28 BFSG",
			field: "page_accessibility",
		});
	}

	if (!s.has("privacy_authority")) {
		issue({
			level: "notice",
			title: "Datenschutz-Aufsichtsbehörde nicht hinterlegt",
			detail: "Für den Hinweis auf das Beschwerderecht in der Datenschutzerklärung wird die zuständige Landesbehörde benötigt.",
			basis: "Art. 13 Abs. 2 lit. d, Art. 77 DSGVO",
			field: "privacy_authority",
		});
	}

	for (const [key, label] of [
		["page_imprint", "Impressum"],
		["page_privacy", "Datenschutzerklärung"],
	] as const) {
		if (!s.has(key)) {
			issue({
				level: "notice",
				title: `Seite „${label}“ nicht verknüpft`,
				detail: "Ohne verknüpfte Seite fehlt der Link im Footer und in den Rechtslinks.",
				basis: "§ 5 Abs. 1 DDG",
				field: key,
			});
		}
	}

	return issues;
}

export function auditCounts(issues: AuditIssue[]): Record<AuditIssue["level"], number> {
	const counts = { error: 0, warning: 0, notice: 0 };
	for (const i of issues) counts[i.level]++;
	return counts;
}
