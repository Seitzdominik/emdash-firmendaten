/**
 * Rechtsseiten auf „Einbinden“: Status je Seite (enthält Baustein, eigener Text, falsche Seite, Entwurf …)
 * und „Seite anlegen“ als Entwurf mit dem Baustein.
 *
 * Angelegt wird über die normale Inhalts-API von EmDash mit den Rechten der angemeldeten Person; das Plugin
 * selbst hat keinen Schreibzugriff auf Inhalte. Veröffentlichen bleibt bei der Person.
 */
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import * as React from "react";
import { OUTDATED, type LegalPageStatus, type LegalState } from "../engine/legal";
import { Section } from "./fields";

export interface LegalStatus {
	pages: LegalPageStatus[];
	issues: import("../engine/audit").AuditIssue[];
	createIn: { collection: string; pattern: string } | null;
}

const STATE: Record<LegalState, { text: string; tone: "ok" | "warn" | "muted" }> = {
	unset: { text: "Keine Seite verknüpft", tone: "warn" },
	external: { text: "Eigene Adresse, nicht prüfbar", tone: "muted" },
	not_found: { text: "Kein Inhalt unter diesem Pfad", tone: "warn" },
	draft: { text: "Entwurf, nicht veröffentlicht", tone: "warn" },
	block: { text: "Enthält den Baustein", tone: "ok" },
	text: { text: "Eigener Text, als passende Seite erkannt", tone: "ok" },
	linked: { text: "Verknüpft", tone: "ok" },
	wrong: { text: "Auf dieser Seite steht kein Impressum", tone: "warn" },
};

function newKey(): string {
	const a = new Uint8Array(6);
	crypto.getRandomValues(a);
	return [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function LegalPagesSection(props: {
	status: LegalStatus | null;
	loading: boolean;
	error: string;
	dirty: boolean;
	canEdit: boolean;
	onRefresh: () => void;
	/** Pfad der neuen Seite in die Angaben schreiben (Entwurf der Firmendaten) */
	onLink: (key: string, path: string) => void;
	onGoField: (key: string) => void;
}) {
	const [busy, setBusy] = React.useState("");
	const [note, setNote] = React.useState<{ kind: "ok" | "error"; text: string; href?: string } | null>(null);

	const create = async (p: LegalPageStatus) => {
		const target = props.status?.createIn;
		if (!target || !p.block) return;
		setBusy(p.key);
		setNote(null);
		try {
			const res = await apiFetch(`/_emdash/api/content/${encodeURIComponent(target.collection)}`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ slug: p.slug, status: "draft", data: { title: p.label, content: [{ _type: p.block, _key: newKey() }] } }),
			});
			const out = await parseApiResponse<{ item: { id: string; slug: string | null } }>(res, "Die Seite konnte nicht angelegt werden");
			const path = target.pattern.replace("{slug}", out.item.slug ?? p.slug);
			props.onLink(p.key, path);
			setNote({
				kind: "ok",
				text: `Entwurf „${p.label}“ unter ${path} angelegt und verknüpft. Speichere die Firmendaten und veröffentliche die Seite.`,
				href: `/_emdash/admin/content/${encodeURIComponent(target.collection)}/${encodeURIComponent(out.item.id)}`,
			});
		} catch (err) {
			setNote({ kind: "error", text: err instanceof Error ? err.message : String(err) });
		}
		setBusy("");
	};

	return (
		<Section
			title="Rechtsseiten"
			intro="Welche Seite Impressum, Datenschutz und weitere Rechtstexte zeigt, und ob dort alles stimmt."
			actions={
				<button type="button" className="fd-btn fd-btn--sm" onClick={props.onRefresh} disabled={props.loading}>
					{props.loading ? "Prüft …" : "Erneut prüfen"}
				</button>
			}
		>
			{props.dirty ? <p className="fd-help">Geprüft wird der gespeicherte Stand. Speichere zuerst, wenn du Pfade geändert hast.</p> : null}
			{props.error ? <div className="fd-msg fd-msg--error">{props.error}</div> : null}
			{note ? (
				<div className={`fd-msg fd-msg--${note.kind}`} role="status">
					{note.text}{" "}
					{note.href ? (
						<a href={note.href} target="_top">
							Seite öffnen
						</a>
					) : null}
				</div>
			) : null}
			{!props.status ? (
				<p className="fd-help">{props.loading ? "Prüft die verknüpften Seiten …" : "Noch nicht geprüft."}</p>
			) : (
				<ul className="fd-legal-list">
					{props.status.pages.map((p) => {
						const s = STATE[p.state];
						const quiet = !p.needed && p.state === "unset";
						return (
							<li key={p.key} className="fd-legal-row">
								<div>
									<strong>{p.label}</strong>
									<span className="fd-legal-row__path">{p.path || (quiet ? "nicht nötig" : "—")}</span>
									<span className={`fd-legal-row__state fd-legal-row__state--${quiet ? "muted" : s.tone}`}>
										<span className="fd-dot" aria-hidden="true" />
										{quiet ? "Bei deinen Angaben nicht nötig" : s.text}
										{p.title && p.state !== "block" && p.state !== "linked" ? ` · „${p.title}“` : ""}
									</span>
									{p.findings.length ? (
										<span className="fd-legal-row__finding">
											Veraltet: {p.findings.map((id) => OUTDATED.find((o) => o.id === id)?.title.replace(/ gefunden$/, "") ?? id).join(", ")}
										</span>
									) : null}
								</div>
								<div className="fd-legal-row__actions">
									{p.collection && p.id ? (
										<a className="fd-btn fd-btn--sm" href={`/_emdash/admin/content/${encodeURIComponent(p.collection)}/${encodeURIComponent(p.id)}`} target="_top">
											Seite bearbeiten
										</a>
									) : null}
									{(p.state === "unset" || (p.state === "not_found" && p.needed)) && p.block && props.status?.createIn && props.canEdit ? (
										<button type="button" className="fd-btn fd-btn--sm" disabled={!!busy} onClick={() => create(p)}>
											{busy === p.key ? "Legt an …" : "Seite anlegen"}
										</button>
									) : null}
									{props.canEdit ? (
										<button type="button" className="fd-linkbtn" onClick={() => props.onGoField(p.key)}>
											{p.path ? "Pfad ändern" : "Pfad eintragen"}
										</button>
									) : null}
								</div>
							</li>
						);
					})}
				</ul>
			)}
		</Section>
	);
}
