/**
 * Sichern & Übertragen: Sicherung herunterladen; eine Sicherung oder den Export des WordPress-Plugins
 * „Unternehmensdaten“ in drei Schritten einspielen (Datei wählen, Bereiche prüfen, einspielen), vorher
 * automatische Sicherung und „Rückgängig machen“.
 */
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import * as React from "react";
import type { FirmendatenData, ValidationIssue } from "../engine/schema";
import { AREAS, exportFilename, exportPayload, MAX_IMPORT_BYTES, type AreaKey, type AreaPreview } from "../engine/transfer";
import { Button, buttonClass, Card, useConfirm } from "./ui";

const API = "/_emdash/api/plugins/firmendaten";

interface BackupInfo {
	at: string;
	source: string;
}
type PreviewResponse =
	| { ok: true; source: "emdash" | "wordpress"; site: string; exported: string; areas: AreaPreview[]; backup: BackupInfo | null }
	| { ok: false; error: string; message?: string };
type ImportResponse =
	| { ok: true; revision: string; data: FirmendatenData; imported: AreaKey[]; dropped: Partial<Record<AreaKey, string[]>>; backup: BackupInfo }
	| { ok: false; error: string; message?: string; issues?: ValidationIssue[] };
type UndoResponse = { ok: true; revision: string; data: FirmendatenData } | { ok: false; error: string; message?: string };

const when = (iso: string) => {
	const d = new Date(iso);
	return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" });
};
const label = (k: AreaKey) => AREAS.find((a) => a.key === k)?.label ?? k;

function errorText(res: { error: string; message?: string }): string {
	if (res.message) return res.message;
	if (res.error === "CONFLICT") return "Die Angaben wurden inzwischen geändert. Lade die Seite neu und versuche es noch einmal.";
	return "Das hat nicht geklappt.";
}

export function TransferPage(props: {
	saved: { data: FirmendatenData; revision: string | null };
	dirty: boolean;
	onReplaced: (data: FirmendatenData, revision: string) => void;
}) {
	const [file, setFile] = React.useState<{ name: string; payload: unknown } | null>(null);
	const [pv, setPv] = React.useState<Extract<PreviewResponse, { ok: true }> | null>(null);
	const [picked, setPicked] = React.useState<Set<AreaKey>>(new Set());
	const [busy, setBusy] = React.useState(false);
	const [error, setError] = React.useState("");
	const [report, setReport] = React.useState<Extract<ImportResponse, { ok: true }> | null>(null);
	const [backup, setBackup] = React.useState<BackupInfo | null>(null);
	const [undone, setUndone] = React.useState(false);
	const input = React.useRef<HTMLInputElement>(null);
	const [dialog, ask] = useConfirm();

	React.useEffect(() => {
		void (async () => {
			try {
				const res = await parseApiResponse<{ backup: BackupInfo | null }>(await apiFetch(`${API}/transfer/backup`), "");
				setBackup(res.backup);
			} catch {
				/* ohne Anzeige der letzten Sicherung */
			}
		})();
	}, []);

	const download = () => {
		const payload = exportPayload(props.saved.data, window.location.origin);
		const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = exportFilename(props.saved.data, window.location.host);
		document.body.appendChild(a);
		a.click();
		a.remove();
		window.setTimeout(() => URL.revokeObjectURL(url), 1000);
	};

	const reset = () => {
		setFile(null);
		setPv(null);
		setPicked(new Set());
		setError("");
		if (input.current) input.current.value = "";
	};

	const choose = async (f: File | undefined) => {
		setError("");
		setReport(null);
		setUndone(false);
		setPv(null);
		if (!f) return;
		if (f.size > MAX_IMPORT_BYTES) return setError("Die Datei ist zu groß (höchstens 2 MB).");
		let payload: unknown;
		try {
			payload = JSON.parse(await f.text());
		} catch {
			return setError("Die Datei ist kein gültiges JSON.");
		}
		setFile({ name: f.name, payload });
		setBusy(true);
		try {
			const res = await parseApiResponse<PreviewResponse>(
				await apiFetch(`${API}/transfer/preview`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ payload }) }),
				"Die Datei konnte nicht geprüft werden",
			);
			if (!res.ok) setError(errorText(res));
			else {
				setPv(res);
				setPicked(new Set(res.areas.filter((a) => a.state === "change").map((a) => a.key)));
				setBackup(res.backup);
			}
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
		}
		setBusy(false);
	};

	const run = async () => {
		if (!file || !pv || !picked.size) return;
		setBusy(true);
		setError("");
		try {
			const res = await parseApiResponse<ImportResponse>(
				await apiFetch(`${API}/transfer/import`, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ payload: file.payload, areas: [...picked], revision: props.saved.revision }),
				}),
				"Einspielen fehlgeschlagen",
			);
			if (!res.ok) {
				setError(errorText(res) + (res.issues?.length ? ` (${res.issues.slice(0, 3).map((i) => `${i.path}: ${i.message}`).join("; ")})` : ""));
			} else {
				props.onReplaced(res.data, res.revision);
				setReport(res);
				setBackup(res.backup);
				reset();
			}
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
		}
		setBusy(false);
	};

	const undo = async () => {
		setBusy(true);
		setError("");
		try {
			const res = await parseApiResponse<UndoResponse>(
				await apiFetch(`${API}/transfer/undo`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ revision: props.saved.revision }) }),
				"Wiederherstellen fehlgeschlagen",
			);
			if (!res.ok) setError(errorText(res));
			else {
				props.onReplaced(res.data, res.revision);
				setBackup(null);
				setReport(null);
				setUndone(true);
			}
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
		}
		setBusy(false);
	};

	const areas = (n: number) => `${n} ${n === 1 ? "Bereich" : "Bereiche"}`;
	const confirmRun = async () => {
		if (!pv || !picked.size) return;
		const names = pv.areas.filter((a) => picked.has(a.key)).map((a) => a.label);
		const ok = await ask({
			title: `${areas(picked.size)} einspielen?`,
			text: `Überschrieben ${names.length === 1 ? "wird" : "werden"}: ${names.join(", ")}. Der aktuelle Stand wird vorher gesichert, danach kannst du das Einspielen rückgängig machen. Die Website zeigt die neuen Angaben sofort.`,
			confirmLabel: `${areas(picked.size)} einspielen`,
			tone: "danger",
		});
		if (ok) await run();
	};
	const confirmUndo = async () => {
		if (!backup) return;
		const ok = await ask({
			title: "Einspielen rückgängig machen?",
			text: `Der Stand vom ${when(backup.at)} wird wiederhergestellt. Alles, was du danach gespeichert hast, geht verloren.`,
			confirmLabel: "Rückgängig machen",
			tone: "danger",
		});
		if (ok) await undo();
	};

	const toggle = (k: AreaKey, on: boolean) =>
		setPicked((p) => {
			const n = new Set(p);
			if (on) n.add(k);
			else n.delete(k);
			return n;
		});

	return (
		<>
			{dialog}
			<Card title="Sicherung herunterladen" intro="Alle Angaben als JSON-Datei, auch die abgeschalteter Bereiche. Damit überträgst du sie auf eine andere Website.">
				<div className="fd-actions">
					<Button variant="primary" onClick={download} disabled={!props.saved.revision}>
						Sicherung herunterladen
					</Button>
					{props.dirty ? <span className="fd-help">Enthält den gespeicherten Stand, nicht deine ungespeicherten Änderungen.</span> : null}
				</div>
			</Card>

			<Card
				title="Einspielen"
				intro="Eine Sicherung oder den WordPress-Export. Vorher siehst du, was sich ändert."
				info={<p>Den WordPress-Export lädst du im Plugin „Unternehmensdaten“ unter Sichern › Herunterladen. Verknüpfte Seiten werden daraus nicht übernommen, sie gelten nur auf der alten Website.</p>}
			>
				{props.dirty ? (
					<div className="fd-msg fd-msg--warn">Speichere oder verwirf zuerst deine Änderungen.</div>
				) : (
					<ol className="fd-steps3">
						<li>
							<strong>Datei wählen</strong>
							<div className="fd-file">
								<label className={buttonClass("secondary", "sm", busy ? "is-disabled" : "")}>
									<input
										ref={input}
										type="file"
										accept="application/json,.json"
										className="eda-sr"
										disabled={busy}
										onChange={(e) => void choose(e.target.files?.[0])}
									/>
									JSON-Datei wählen
								</label>
								<span className="fd-help">{file ? file.name : "Keine Datei gewählt"}</span>
							</div>
						</li>
						<li aria-disabled={!pv}>
							<strong>Bereiche prüfen</strong>
							{pv ? (
								<>
									<p className="fd-help">
										{pv.source === "wordpress" ? "Export aus dem WordPress-Plugin" : "Sicherung aus Firmendaten"}
										{pv.site ? ` von ${pv.site}` : ""}
										{pv.exported ? `, erstellt ${when(pv.exported)}` : ""}.
										{pv.source === "wordpress" ? " Verknüpfte Seiten werden nicht übernommen, sie gelten nur auf der alten Website." : ""}
									</p>
									<ul className="fd-areas">
										{pv.areas.map((a) => {
											const selectable = a.state === "change" || a.state === "same";
											return (
												<li key={a.key} className={`fd-area fd-area--${a.state}`}>
													<label>
														<input type="checkbox" disabled={!selectable || busy} checked={picked.has(a.key)} onChange={(e) => toggle(a.key, e.target.checked)} />
														<span>
															<strong>{a.label}</strong>
															<span className="fd-area__sum">{a.summary}</span>
														</span>
													</label>
													{a.diff.length ? (
														<ul className="fd-area__diff">
															{a.diff.map((d) => (
																<li key={d.k}>
																	{d.k}
																	{d.old || d.new ? (
																		<>
																			{/[?:]$/.test(d.k) ? " " : ": "}
																			<s>{d.old}</s> → {d.new}
																		</>
																	) : null}
																</li>
															))}
														</ul>
													) : null}
													{a.dropped.length ? (
														<p className="fd-area__dropped">
															Wird nicht übernommen: {a.dropped.slice(0, 4).join(" · ")}
															{a.dropped.length > 4 ? ` · und ${a.dropped.length - 4} weitere` : ""}
														</p>
													) : null}
												</li>
											);
										})}
									</ul>
								</>
							) : (
								<p className="fd-help">{busy ? "Prüft die Datei …" : "Nach der Auswahl der Datei."}</p>
							)}
						</li>
						<li aria-disabled={!pv}>
							<strong>Einspielen</strong>
							<p className="fd-help">Vorher wird der aktuelle Stand gesichert. Danach kannst du das Einspielen rückgängig machen.</p>
							<div className="fd-actions">
								<Button variant="danger" disabled={!pv || !picked.size} busy={busy && !!pv} busyText="Spielt ein …" onClick={() => void confirmRun()}>
									{picked.size ? `${areas(picked.size)} einspielen` : "Einspielen"}
								</Button>
								{file ? (
									<Button onClick={reset} disabled={busy}>
										Abbrechen
									</Button>
								) : null}
							</div>
						</li>
					</ol>
				)}
				{error ? (
					<div className="fd-msg fd-msg--error" role="alert">
						{error}
					</div>
				) : null}
				{report ? (
					<div className="fd-msg fd-msg--ok" role="status">
						Eingespielt: {report.imported.map(label).join(", ")}. Die Website zeigt die neuen Angaben.
						{Object.keys(report.dropped).length ? (
							<ul>
								{Object.entries(report.dropped).map(([k, list]) => (
									<li key={k}>
										{label(k as AreaKey)}: {list!.slice(0, 5).join(" · ")}
										{list!.length > 5 ? ` · und ${list!.length - 5} weitere` : ""}
									</li>
								))}
							</ul>
						) : null}
					</div>
				) : null}
				{undone ? (
					<div className="fd-msg fd-msg--ok" role="status">
						Rückgängig gemacht. Der Stand vor dem Einspielen ist wiederhergestellt.
					</div>
				) : null}
			</Card>

			{backup ? (
				<Card title="Automatische Sicherung" intro={`Vom ${when(backup.at)}, angelegt vor dem Einspielen (${backup.source}).`}>
					<div className="fd-actions">
						<Button disabled={busy || props.dirty} onClick={() => void confirmUndo()}>
							Rückgängig machen
						</Button>
						<span className="fd-help">{props.dirty ? "Speichere oder verwirf zuerst deine Änderungen." : "Stellt den Stand vor dem Einspielen wieder her."}</span>
					</div>
				</Card>
			) : null}
		</>
	);
}
