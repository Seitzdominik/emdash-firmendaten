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
import { Button, Card, Chip, ListRow, MenuButton, type ChipTone, type RowHint } from "./ui";

export interface LegalStatus {
	pages: LegalPageStatus[];
	issues: import("../engine/audit").AuditIssue[];
	createIn: { collection: string; pattern: string } | null;
}

/** Zustand einer Seite: `chip` nur bei Abweichung, `text` steht unter dem Titel */
const STATE: Record<LegalState, { text: string; chip?: string; tone?: ChipTone }> = {
	unset: { text: "Keine Seite verknüpft", chip: "Fehlt", tone: "warn" },
	external: { text: "Eigene Adresse", chip: "Nicht prüfbar", tone: "neutral" },
	not_found: { text: "Kein Inhalt unter diesem Pfad", chip: "Nicht gefunden", tone: "warn" },
	draft: { text: "Entwurf", chip: "Nicht veröffentlicht", tone: "warn" },
	block: { text: "Enthält den Baustein" },
	text: { text: "Eigener Text" },
	linked: { text: "Verknüpft" },
	wrong: { text: "Auf dieser Seite steht kein Impressum", chip: "Falsche Seite", tone: "warn" },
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
				text: `Entwurf „${p.label}“ unter ${path} angelegt und verknüpft.`,
				href: `/_emdash/admin/content/${encodeURIComponent(target.collection)}/${encodeURIComponent(out.item.id)}`,
			});
		} catch (err) {
			const text = err instanceof Error ? err.message : String(err);
			// EmDash meldet einen vergebenen Slug auf Englisch; hier hilft der Pfad der vorhandenen Seite.
			const taken = /already exists/i.test(text);
			setNote({
				kind: "error",
				text: taken ? `Es gibt schon eine Seite mit dem Pfad ${target.pattern.replace("{slug}", p.slug)}. Trag ihn über „Vorhandene verknüpfen“ ein.` : text,
			});
		}
		setBusy("");
	};

	const list = props.status?.pages ?? [];
	const creatable = (p: LegalPageStatus) => (p.state === "unset" || (p.state === "not_found" && p.needed)) && !!p.block && !!props.status?.createIn && props.canEdit;
	// Der primäre Button steht nur einmal in der Card, bei der ersten nötigen Seite, die fehlt.
	const primary = list.find((p) => p.needed && creatable(p))?.key;

	return (
		<Card
			flush
			className="fd-flush"
			title="Rechtsseiten"
			intro="Welche Seite die Rechtstexte zeigt und ob dort alles stimmt."
			actions={
				<>
					<Button size="sm" icon="refresh" onClick={props.onRefresh} busy={props.loading} busyText="Prüft …">
						Erneut prüfen
					</Button>
					{props.canEdit && list.length ? (
						<MenuButton
							size="sm"
							icon="link"
							text="Vorhandene verknüpfen"
							label="Pfad einer vorhandenen Seite eintragen oder ändern"
							items={list.map((p) => ({ label: p.path ? `${p.label}: Pfad ändern` : `${p.label}: Pfad eintragen`, onSelect: () => props.onGoField(p.key) }))}
						/>
					) : null}
				</>
			}
		>
			{props.dirty || props.error || note || !props.status ? (
				<div className="fd-flush__notes">
					{props.dirty ? <p className="fd-help">Geprüft wird der gespeicherte Stand. Speichere zuerst, wenn du Pfade geändert hast.</p> : null}
					{props.error ? (
						<div className="fd-msg fd-msg--error" role="alert">
							{props.error}
						</div>
					) : null}
					{note ? (
						<div className={`fd-msg fd-msg--${note.kind}`} role={note.kind === "error" ? "alert" : "status"}>
							{note.text}{" "}
							{note.href ? (
								<>
									{props.dirty ? "Speichere die Firmendaten und veröffentliche die Seite." : "Jetzt noch die Seite veröffentlichen."} <a href={note.href}>Seite öffnen</a>
								</>
							) : null}
						</div>
					) : null}
					{!props.status ? <p className="fd-help">{props.loading ? "Prüft die verknüpften Seiten …" : "Noch nicht geprüft."}</p> : null}
				</div>
			) : null}
			{list.length ? (
				<ul className="eda-rows">
					{list.map((p) => {
						const s = STATE[p.state];
						const quiet = !p.needed && p.state === "unset";
						const title = p.title && p.state !== "block" && p.state !== "linked" ? `„${p.title}“` : "";
						const hints: RowHint[] = p.findings.map((id) => ({ tone: "warn", text: `Veraltet: ${OUTDATED.find((o) => o.id === id)?.title.replace(/ gefunden$/, "") ?? id}` }));
						const chip = !quiet && s.chip ? <Chip tone={s.tone}>{s.chip}</Chip> : null;
						const row = { icon: "link" as const, title: p.label, sub: quiet ? "Bei deinen Angaben nicht nötig" : [p.path, s.text, title].filter(Boolean).join(" · "), hints };
						return p.collection && p.id ? (
							<ListRow key={p.key} {...row} badges={chip} href={`/_emdash/admin/content/${encodeURIComponent(p.collection)}/${encodeURIComponent(p.id)}`} end="open" actionLabel="im Editor öffnen" />
						) : (
							<ListRow
								key={p.key}
								{...row}
								badges={
									<>
										{chip}
										{creatable(p) ? (
											<Button size="sm" variant={p.key === primary ? "primary" : "secondary"} icon="plus" label={`${p.label}: Seite anlegen`} disabled={!!busy} busy={busy === p.key} busyText="Legt an …" onClick={() => void create(p)}>
												Seite anlegen
											</Button>
										) : null}
									</>
								}
							/>
						);
					})}
				</ul>
			) : null}
		</Card>
	);
}
