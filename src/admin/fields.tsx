/**
 * Kleine, abhängigkeitsfreie Eingabe-Bausteine (aus dem Design-System-Plugin übernommen, Präfix fd-).
 */
import * as React from "react";
import type { FieldWidth } from "./field-view";
import { InfoButton } from "./ui";

let uid = 0;
export const useId = () => React.useMemo(() => `fd-${++uid}`, []);

export function Select<T extends string>(props: {
	id?: string;
	value: T;
	options: Array<{ value: T; label: string; disabled?: boolean }>;
	onChange: (v: T) => void;
	disabled?: boolean;
	label?: string;
	describedBy?: string;
}) {
	return (
		<select
			aria-describedby={props.describedBy}
			id={props.id}
			aria-label={props.label}
			className="fd-input fd-select"
			value={props.value}
			disabled={props.disabled}
			onChange={(e) => {
				const opt = props.options.find((o) => o.value === e.target.value);
				if (opt) props.onChange(opt.value);
			}}
		>
			{props.options.map((o) => (
				<option key={o.value} value={o.value} disabled={o.disabled}>
					{o.label}
				</option>
			))}
		</select>
	);
}

/**
 * Feld mit Beschriftung wie LabeledField der gemeinsamen Bausteine, aber mit fester id (Direktlinks), Breite nach
 * Inhalt, „optional“ und dem Hinweis auf eine fehlende Pflichtangabe.
 */
export function Field(props: {
	id: string;
	label: string;
	optional?: boolean;
	hint?: string;
	info?: React.ReactNode;
	error?: string;
	/** Hinweis auf eine fehlende Pflichtangabe mit Rechtsgrundlage */
	missing?: string;
	width?: FieldWidth;
	/** Direkt hinter dem Eingabefeld, etwa Kopieren */
	actions?: React.ReactNode;
	/** Unter dem Hinweis, etwa ein Vorschlag */
	after?: React.ReactNode;
	children: (describedBy: string | undefined) => React.ReactNode;
}) {
	const { id, error, missing } = props;
	const hint = error ?? props.hint;
	const describedBy = [missing ? `${id}-fehlt` : "", hint ? `${id}-help` : ""].filter(Boolean).join(" ") || undefined;
	return (
		<div className={`eda-field fd-w--${props.width ?? "l"}${error ? " eda-field--error" : ""}`}>
			<div className="eda-label-row">
				<label className="eda-label" htmlFor={id}>
					{props.label}
					{props.optional ? <span className="fd-optional"> optional</span> : null}
				</label>
				{props.info ? <InfoButton label={`Mehr zu ${props.label}`}>{props.info}</InfoButton> : null}
			</div>
			<div className="fd-field__row">
				{props.children(describedBy)}
				{props.actions}
			</div>
			{missing ? (
				<p className="fd-missing" id={`${id}-fehlt`}>
					{missing}
				</p>
			) : null}
			{hint ? (
				<p className={error ? "eda-error" : "eda-help"} id={`${id}-help`}>
					{hint}
				</p>
			) : null}
			{props.after}
		</div>
	);
}

/** Schalter mit Titel, kurzer Erklärung und wahlweise mehr hinter dem Info-Button. */
export function Toggle(props: { checked: boolean; onChange: (v: boolean) => void; label: string; help?: React.ReactNode; info?: React.ReactNode; disabled?: boolean; id?: string }) {
	const auto = React.useId();
	const id = props.id ?? auto;
	return (
		<div className="fd-toggle">
			<input
				id={id}
				type="checkbox"
				role="switch"
				className="fd-switch"
				checked={props.checked}
				disabled={props.disabled}
				aria-describedby={props.help ? `${id}-help` : undefined}
				onChange={(e) => props.onChange(e.target.checked)}
			/>
			<div className="fd-toggle__text">
				<div className="eda-label-row">
					<label htmlFor={id} className="fd-toggle__title">
						{props.label}
					</label>
					{props.info ? <InfoButton label={`Mehr zu ${props.label}`}>{props.info}</InfoButton> : null}
				</div>
				{props.help ? (
					<span className="fd-help" id={`${id}-help`}>
						{props.help}
					</span>
				) : null}
			</div>
		</div>
	);
}

export function Section(props: { title: string; intro?: React.ReactNode; children: React.ReactNode; actions?: React.ReactNode; id?: string }) {
	return (
		<section className="fd-card" id={props.id}>
			<header className="fd-card__head">
				<div>
					<h3>{props.title}</h3>
					{props.intro ? <p className="fd-intro">{props.intro}</p> : null}
				</div>
				{props.actions ? <div className="fd-actions">{props.actions}</div> : null}
			</header>
			{props.children}
		</section>
	);
}

/** Kopiert Text in die Zwischenablage und zeigt kurz „Kopiert“. */
export function CopyTag(props: { text: string; label: string }) {
	const [done, setDone] = React.useState(false);
	return (
		<button
			type="button"
			className="fd-tag"
			title={`${props.label} kopieren`}
			aria-label={`Platzhalter kopieren: ${props.label}`}
			onClick={async () => {
				try {
					await navigator.clipboard.writeText(props.text);
					setDone(true);
					window.setTimeout(() => setDone(false), 1400);
				} catch {
					/* Zwischenablage nicht verfügbar */
				}
			}}
		>
			{done ? "Kopiert" : props.text}
		</button>
	);
}
