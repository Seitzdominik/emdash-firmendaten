/**
 * Übersicht: Einrichtung, Kennzahlen und Bereiche im Hauptteil, „Zu erledigen“ in der Seitenspalte. Jede Zeile führt
 * dorthin, wo man die Angabe einträgt; geändert wird hier nichts.
 */
import * as React from "react";
import { auditCounts, type AuditIssue } from "../engine/audit";
import { SCHEMA_TYPES, type ModuleKey } from "../engine/modules";
import type { FirmendatenData } from "../engine/schema";
import type { CompanyState } from "../engine/store";
import { ACTION_LABELS, type Step, type TodoItem } from "../engine/todo";
import type { PageDef, PageId } from "./pages";
import { ActionList, Button, Card, MainAside, Progress, Shortcuts, sortByTone, StatGrid, type ActionRowProps, type ActionTone } from "./ui";

/** Kurzer Stand eines Bereichs für die Übersicht. */
export function moduleStatus(k: ModuleKey, d: FirmendatenData): string {
	const m = d.modules;
	const n = (count: number, one: string, many: string) => (count === 0 ? `Noch keine ${many}` : count === 1 ? `1 ${one}` : `${count} ${many}`);
	switch (k) {
		case "hours": {
			const open = Object.values(m.hours.days).filter((x) => !x.closed && x.slots.some((s) => s.from)).length;
			return open ? `${open} Tag${open === 1 ? "" : "e"} geöffnet · ${n(m.hours.special.length, "Sondertermin", "Sondertermine")}` : "Noch keine Zeiten";
		}
		case "prices":
			return n(m.prices.items.length, "Position", "Positionen");
		case "social":
			return n(m.social.items.length, "Profil", "Profile");
		case "faq":
			return n(m.faq.items.length, "Frage", "Fragen");
		case "banner":
			return m.banner.enabled && m.banner.text.trim() ? `An · ${m.banner.date_to ? `bis ${m.banner.date_to.split("-").reverse().join(".")}` : "ohne Enddatum"}` : "Aus";
		case "seo":
			return m.seo.output_mode === "never" ? "Keine Ausgabe" : (SCHEMA_TYPES[m.seo.schema_type] ?? m.seo.schema_type);
	}
}

const TONE: Record<AuditIssue["level"], ActionTone> = { error: "error", warning: "warn", notice: "info" };

/** Ein Punkt aus „Zu erledigen“ als Klickzeile; ohne Recht zum Ändern bleibt die Zeile ohne Ziel. */
export function todoRow(i: TodoItem, open: (i: TodoItem) => void): ActionRowProps {
	const row: ActionRowProps = {
		tone: TONE[i.level],
		// Standard wäre „Blockiert den Betrieb“; die Website läuft auch mit Lücken
		toneLabel: i.level === "error" ? "Pflichtangabe" : undefined,
		title: i.title,
		// Bei mehreren fehlenden Angaben steht dort, welche; sonst genügt die Rechtsgrundlage
		meta: [i.action === "complete" || !i.law ? i.desc : "", i.law, i.adminOnly ? "Nur Administratoren" : ""].filter(Boolean).join(" · "),
	};
	if (i.adminOnly) return row;
	if (i.action === "edit_page" && i.edit) return { ...row, href: i.edit, actionLabel: ACTION_LABELS.edit_page };
	return { ...row, onClick: () => open(i), actionLabel: i.action === "apply" ? "Vorschlag ansehen" : ACTION_LABELS[i.action] };
}

const SHOWN = 5;

export function OverviewPage(props: {
	issues: AuditIssue[];
	state: CompanyState;
	manage: boolean;
	data: FirmendatenData;
	pages: PageDef[];
	onPage: (id: PageId) => void;
	todo: TodoItem[];
	onTodo: (item: TodoItem) => void;
	onLegalForm: () => void;
	steps: Step[] | null;
	onStep: (step: Step) => void;
	onSkip: () => void;
}) {
	const counts = auditCounts(props.issues);
	const { missing, required } = props.state;
	const [all, setAll] = React.useState(false);
	const rows = sortByTone(props.todo.map((i) => todoRow(i, props.onTodo)));
	const modules = props.pages.filter((p) => p.module);
	return (
		<MainAside
			asideLabel="Zu erledigen"
			asideWidth="minmax(280px,1fr)"
			aside={
				<Card title="Zu erledigen">
					<p className="fd-formline">
						<span>
							<strong>{props.state.title}</strong> · {props.state.summary}
						</span>
						{props.manage ? (
							<Button variant="link" size="sm" onClick={props.onLegalForm} label="Rechtsform ändern">
								Ändern
							</Button>
						) : null}
					</p>
					<ActionList
						label="Zu erledigen"
						progress={required ? { done: required - missing.length, total: required, label: "Pflichtangaben" } : undefined}
						items={all ? rows : rows.slice(0, SHOWN)}
						empty="Alles erledigt. Impressum und Datenschutz-Bausteine sind vollständig."
					/>
					{rows.length > SHOWN ? (
						<Button size="sm" className="fd-start" aria-expanded={all} onClick={() => setAll(!all)}>
							{all ? "Weniger anzeigen" : `Alle anzeigen (${rows.length})`}
						</Button>
					) : null}
				</Card>
			}
		>
			{props.steps ? <Onboarding steps={props.steps} onStep={props.onStep} onSkip={props.onSkip} /> : null}
			<StatGrid
				stats={[
					{ label: "Pflichtangaben fehlen", value: missing.length, tone: missing.length ? "error" : undefined },
					{ label: "Wichtige Hinweise", value: counts.warning, tone: counts.warning ? "warn" : undefined },
					{ label: "Weitere Hinweise", value: counts.notice },
				]}
			/>
			{modules.length ? (
				<section className="fd-areas-nav" aria-labelledby="fd-areas-title">
					<h3 id="fd-areas-title">Bereiche</h3>
					<Shortcuts items={modules.map((p) => ({ icon: p.icon, title: p.label, text: moduleStatus(p.module!, props.data), onClick: () => props.onPage(p.id) }))} />
				</section>
			) : null}
		</MainAside>
	);
}

/** Erststart in vier Schritten; der aktuelle Schritt hat den Button. */
function Onboarding(props: { steps: Step[]; onStep: (step: Step) => void; onSkip: () => void }) {
	const done = props.steps.filter((s) => s.state === "done").length;
	return (
		<Card
			title="Einrichtung"
			className="fd-onb"
			actions={
				<Button size="sm" onClick={props.onSkip}>
					Einrichtung überspringen
				</Button>
			}
		>
			<Progress done={done} total={props.steps.length} label="Schritte erledigt" />
			<ol className="fd-onb__steps">
				{props.steps.map((s, n) => (
					<li key={s.key} className={`fd-onb__step fd-onb__step--${s.state}`} aria-current={s.state === "current" ? "step" : undefined}>
						<span className="fd-onb__num" aria-hidden="true">
							{s.state === "done" ? "✓" : n + 1}
						</span>
						<div>
							<strong>
								{s.title}
								{s.state === "done" ? <span className="eda-sr"> (erledigt)</span> : null}
							</strong>
							<p>{s.desc}</p>
						</div>
						{s.state === "current" ? (
							<Button variant="primary" size="sm" onClick={() => props.onStep(s)}>
								{s.button}
							</Button>
						) : null}
					</li>
				))}
			</ol>
		</Card>
	);
}
