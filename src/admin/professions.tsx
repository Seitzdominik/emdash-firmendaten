/**
 * Beruf, Kammer und Erlaubnis auf der Seite Firma (wie UNDT_Company_View::profession_control, chamber_box,
 * permit_helper). Vorschläge werden als Kopie in die Angaben übernommen; nichts bleibt verknüpft.
 */
import * as React from "react";
import { STATES } from "../engine/register";
import { BERUFE_STAND, canApplyChamber, chamberSuggestion, chamberValues, permits, professionFor, rules, titleGroups, type RuleLine } from "../engine/professions";

const OTHER = "__other";
const GROUPS = titleGroups();

/** Auswahl der gesetzlichen Berufsbezeichnung, mit „Andere Bezeichnung …“ als freies Feld. */
export function ProfessionInput(props: { id: string; value: string; disabled: boolean; onChange: (v: string) => void; describedBy?: string; invalid?: boolean }) {
	const known = professionFor(props.value) !== "";
	const [other, setOther] = React.useState(props.value !== "" && !known);
	const showText = other || (props.value !== "" && !known);
	return (
		<div className="fd-profession">
			<select
				id={showText ? `${props.id}-choice` : props.id}
				className="fd-input fd-select"
				aria-label="Gesetzliche Berufsbezeichnung"
				disabled={props.disabled}
				value={showText ? OTHER : props.value}
				onChange={(e) => {
					const v = e.target.value;
					if (v === OTHER) {
						setOther(true);
						if (known) props.onChange("");
					} else {
						setOther(false);
						props.onChange(v);
					}
				}}
			>
				<option value="">— auswählen —</option>
				{GROUPS.map((g) => (
					<optgroup key={g.group} label={g.group}>
						{g.titles.map((t) => (
							<option key={t} value={t}>
								{t}
							</option>
						))}
					</optgroup>
				))}
				<option value={OTHER}>Andere Bezeichnung …</option>
			</select>
			{showText ? (
				<input
					id={props.id}
					className="fd-input"
					type="text"
					value={props.value}
					maxLength={300}
					readOnly={props.disabled}
					placeholder="Deine gesetzliche Berufsbezeichnung"
					aria-label="Eigene Berufsbezeichnung"
					aria-describedby={props.describedBy}
					aria-invalid={props.invalid || undefined}
					onChange={(e) => props.onChange(e.target.value)}
				/>
			) : null}
		</div>
	);
}

function Rules({ lines }: { lines: RuleLine[] }) {
	return (
		<ul className="fd-csuggest__rules">
			{lines.map((l) => (
				<li key={l.text}>
					{l.text}
					{l.ok ? null : <span className="fd-csuggest__check"> Bezeichnung noch prüfen</span>}
				</li>
			))}
		</ul>
	);
}

function DirectoryLink({ href }: { href: string }) {
	if (!/^https:\/\//.test(href)) return null;
	return (
		<a className="fd-linkbtn" href={href} target="_blank" rel="noopener noreferrer">
			Zuständige Kammer prüfen<span className="eda-sr"> (öffnet in neuem Tab)</span>
		</a>
	);
}

/** Vorschlag für Kammer und berufsrechtliche Regelungen nach Beruf und Bundesland. */
export function ChamberBox(props: { company: Partial<Record<string, string>>; editable: boolean; apply: (values: Record<string, string>) => void }) {
	const s = chamberSuggestion(props.company);
	const [choice, setChoice] = React.useState("");
	if (!s.profession) return null;
	const title = props.company.job_title ?? "";
	const land = STATES[s.state as keyof typeof STATES] ?? "";
	const apply = (id: string) => {
		if (canApplyChamber(s, id)) props.apply(chamberValues(s.profession, id));
	};
	const button = (id: string, label: string, disabled = false) =>
		props.editable ? (
			<button type="button" className="fd-btn fd-btn--sm" disabled={disabled} onClick={() => apply(id)}>
				{label}
			</button>
		) : null;

	let body: React.ReactNode;
	if (s.applied && (props.company.chamber_name ?? "") !== "") {
		const open = rules(s.profession, s.applied).filter((l) => !l.ok);
		const changed = Object.entries(s.changed);
		body = (
			<>
				<p className="fd-csuggest__text">Kammer und Regelungen stammen aus den Kammerdaten des Plugins, Stand {BERUFE_STAND}. Gespeichert ist eine Kopie, die du anpassen kannst.</p>
				{changed.length ? (
					<>
						<p className="fd-amber">
							Die Kammerdaten haben sich geändert. {changed.map(([f, v]) => `${f === "chamber_name" ? "Name" : "Website"}: ${v}`).join(" · ")}
						</p>
						<div className="fd-csuggest__actions">
							{button(s.applied, "Neue Angaben übernehmen")}
							<DirectoryLink href={s.directory} />
						</div>
					</>
				) : (
					<>
						{open.length ? (
							<>
								<p className="fd-csuggest__text">Diese Bezeichnungen sind nicht an der Quelle geprüft:</p>
								<Rules lines={open} />
							</>
						) : null}
						<div className="fd-csuggest__actions">
							<DirectoryLink href={s.directory} />
						</div>
					</>
				)}
			</>
		);
	} else if (s.free) {
		body = (
			<>
				<p className="fd-csuggest__text">
					{s.free === "none"
						? `Für ${title} gibt es keine Kammer. Vorschlag für die berufsrechtlichen Regelungen:`
						: "Die Handwerkskammer trägst du selbst ein; sie richtet sich nach dem Kreis deines Betriebs. Vorschlag für die berufsrechtlichen Regelungen:"}
				</p>
				<Rules lines={rules(s.profession)} />
				<div className="fd-csuggest__actions">
					{button("", "Regelungen übernehmen")}
					<DirectoryLink href={s.directory} />
				</div>
			</>
		);
	} else {
		const list = Object.entries(s.chambers);
		if (!list.length) {
			body = (
				<>
					<p className="fd-csuggest__text">Wähle unter „Anschrift“ dein Bundesland, dann schlagen wir Kammer und Regelungen vor.</p>
					<div className="fd-csuggest__actions">
						<DirectoryLink href={s.directory} />
					</div>
				</>
			);
		} else if (list.length === 1) {
			const [id, k] = list[0]!;
			body = (
				<>
					<p className="fd-csuggest__text">
						{k.bundesweit ? `Zuständig ist bundesweit die ${k.name}. Sie bringt diese Regelungen mit:` : `Für ${land} passt die ${k.name}. Sie bringt diese Regelungen mit:`}
					</p>
					<Rules lines={rules(s.profession, id)} />
					<div className="fd-csuggest__actions">
						{button(id, "Übernehmen")}
						<DirectoryLink href={s.directory} />
					</div>
				</>
			);
		} else {
			const picked = Object.hasOwn(s.chambers, choice) ? choice : "";
			body = (
				<>
					<p className="fd-csuggest__text">In {land} gibt es mehrere Kammern. Maßgeblich ist der Ort deiner Niederlassung.</p>
					<label className="fd-label" htmlFor="fd-chamber-choice">
						Deine Kammer
					</label>
					<select id="fd-chamber-choice" className="fd-input fd-select" value={picked} onChange={(e) => setChoice(e.target.value)}>
						<option value="">— auswählen —</option>
						{list.map(([id, k]) => (
							<option key={id} value={id}>
								{k.name} – {k.hilfe}
							</option>
						))}
					</select>
					{picked ? <Rules lines={rules(s.profession, picked)} /> : null}
					<div className="fd-csuggest__actions">
						{button(picked, "Übernehmen", !picked)}
						<DirectoryLink href={s.directory} />
					</div>
				</>
			);
		}
	}
	return (
		<div className="fd-csuggest" aria-label="Vorschlag für Kammer und Berufsrecht" role="group">
			<strong className="fd-csuggest__title">Vorschlag: Kammer und Berufsrecht</strong>
			{body}
		</div>
	);
}

const PERMITS = permits();

/** Hilfe für erlaubnispflichtige Tätigkeiten: zeigt die zuständige Stelle und füllt „Erlaubnis nach“. */
export function PermitHelper(props: { editable: boolean; apply: (values: Record<string, string>) => void }) {
	const [choice, setChoice] = React.useState("");
	const permit = PERMITS.find((p) => p.id === choice);
	if (!props.editable) return null;
	return (
		<div className="fd-csuggest" role="group" aria-label="Erlaubnispflichtige Tätigkeit">
			<label className="fd-label" htmlFor="fd-permit-choice">
				Deine Tätigkeit <span className="fd-frow__optional">optional</span>
			</label>
			<select id="fd-permit-choice" className="fd-input fd-select" value={choice} onChange={(e) => setChoice(e.target.value)}>
				<option value="">— auswählen —</option>
				{PERMITS.map((p) => (
					<option key={p.id} value={p.id}>
						{p.label}
					</option>
				))}
			</select>
			{permit ? <p className="fd-csuggest__text">Zuständig ist: {permit.authority}. Name und Anschrift der Stelle trägst du unten ein.</p> : null}
			<div className="fd-csuggest__actions">
				<button type="button" className="fd-btn fd-btn--sm" disabled={!permit?.note} onClick={() => permit?.note && props.apply({ permit_note: permit.note })}>
					In „Erlaubnis nach“ übernehmen
				</button>
			</div>
		</div>
	);
}
