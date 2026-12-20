/**
 * Kleine, abhängigkeitsfreie Eingabe-Bausteine (aus dem Design-System-Plugin übernommen, Präfix fd-).
 */
import * as React from "react";

let uid = 0;
export const useId = () => React.useMemo(() => `fd-${++uid}`, []);

export function Select<T extends string>(props: {
	id?: string;
	value: T;
	options: Array<{ value: T; label: string; disabled?: boolean }>;
	onChange: (v: T) => void;
	disabled?: boolean;
	label?: string;
}) {
	return (
		<select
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

/** Schalter mit Titel und optionaler Erklärung. */
export function Toggle(props: { checked: boolean; onChange: (v: boolean) => void; label: React.ReactNode; help?: React.ReactNode; disabled?: boolean; id?: string }) {
	const auto = useId();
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
				onChange={(e) => props.onChange(e.target.checked)}
			/>
			<label htmlFor={id}>
				<span className="fd-toggle__title">{props.label}</span>
				{props.help ? <span className="fd-help">{props.help}</span> : null}
			</label>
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
