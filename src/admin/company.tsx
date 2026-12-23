/** Seite „Firma“: Rechtsform-Card, Tabs und Abschnitte mit den Feldern aus dem Register. */
import * as React from "react";
import {
	applies,
	COMPANY_TABS,
	COUNTRY_CHOICES,
	FIELD_KEYS,
	FIELDS,
	isPublic,
	MORE_GROUPS,
	PROFILE_ORDER,
	PROFILE_QUESTIONS,
	SECTIONS,
	STATES,
	type CompanyTab,
	type FieldDef,
	type FieldKey,
	type Profile,
	type SectionKey,
} from "../engine/register";
import type { FirmendatenData } from "../engine/schema";
import { createStore, type CompanyState } from "../engine/store";
import { CopyTag, Section, Select, Toggle } from "./fields";
import type { Rights } from "./pages";
import { ChamberBox, PermitHelper, ProfessionInput } from "./professions";

export interface CompanyProps {
	data: FirmendatenData;
	effective: FirmendatenData;
	state: CompanyState;
	rights: Rights;
	tab: CompanyTab;
	setTab: (t: CompanyTab) => void;
	errors: Record<string, string>;
	suggestions: Partial<Record<FieldKey, { value: string; label: string }>>;
	setCompany: (k: FieldKey, v: string) => void;
	applyValues: (values: Record<string, string>) => void;
	legalOpen: boolean;
	setLegalOpen: (open: boolean) => void;
	setProfile: <K extends keyof Profile>(k: K, v: Profile[K]) => void;
}

export function CompanyPage(props: CompanyProps) {
	const { state, rights } = props;
	const tabs = (Object.keys(COMPANY_TABS) as CompanyTab[]).filter((t) => state.tabs[t].visible && (rights.manage || t === "contact"));
	const active = tabs.includes(props.tab) ? props.tab : (tabs[0] ?? "contact");
	return (
		<>
			<LegalFormCard data={props.data} state={state} manage={rights.manage} setProfile={props.setProfile} open={props.legalOpen} setOpen={props.setLegalOpen} />
			<div className="fd-tabs" role="tablist" aria-label="Angaben">
				{tabs.map((t) => (
					<button key={t} type="button" role="tab" id={`fd-tab-${t}`} aria-selected={active === t} aria-controls={`fd-panel-${t}`} onClick={() => props.setTab(t)}>
						{state.tabs[t].label}
						{state.tabs[t].count ? (
							<span className="fd-badge" aria-label={`${state.tabs[t].count} Pflichtangaben fehlen`}>
								{state.tabs[t].count}
							</span>
						) : null}
					</button>
				))}
			</div>
			<div role="tabpanel" id={`fd-panel-${active}`} aria-labelledby={`fd-tab-${active}`} className="fd-stack">
				{!rights.manage ? <p className="fd-help">Du kannst die Kontaktangaben ändern. Alles andere pflegen Administratoren.</p> : null}
				{(COMPANY_TABS[active].sections as readonly SectionKey[]).map((section) => (
					<SectionCard key={section} section={section} {...props} />
				))}
			</div>
		</>
	);
}

function LegalFormCard(props: { data: FirmendatenData; state: CompanyState; manage: boolean; setProfile: CompanyProps["setProfile"]; open: boolean; setOpen: (open: boolean) => void }) {
	const { open, setOpen } = props;
	const profile = props.data.profile;
	return (
		<section className="fd-card" id="rechtsform" aria-label="Rechtsform">
			<div className="fd-card__head" style={{ marginBottom: 0 }}>
				<div>
					<div className="fd-legal__title">
						<strong>{props.state.title}</strong>
					</div>
					<div className="fd-legal__sum">{props.state.summary}</div>
				</div>
				{props.manage ? (
					<button type="button" className="fd-btn fd-btn--sm" aria-expanded={open} aria-controls="fd-legal-body" onClick={() => setOpen(!open)}>
						{open ? "Fertig" : "Ändern"}
					</button>
				) : null}
			</div>
			{props.manage && open ? (
				<div className="fd-questions" id="fd-legal-body">
					{PROFILE_ORDER.map((k) => {
						const q = PROFILE_QUESTIONS[k];
						if (q.when && !applies(q.when, profile)) return null;
						const nested = !!q.when && k !== "is_liquidating";
						const help = (
							<>
								{q.help}
								{q.basis ? <span className="fd-basis"> · {q.basis}</span> : null}
							</>
						);
						if (q.type === "select") {
							return (
								<div key={k} className={`fd-field${nested ? " fd-q--nested" : ""}`}>
									<label className="fd-label" htmlFor={`fd-p-${k}`}>
										{q.label}
									</label>
									<Select
										id={`fd-p-${k}`}
										value={String(profile[k])}
										options={Object.entries(q.choices ?? {}).map(([value, label]) => ({ value, label }))}
										onChange={(v) => props.setProfile(k, v as never)}
									/>
									{q.help || q.basis ? <p className="fd-help">{help}</p> : null}
								</div>
							);
						}
						return (
							<div key={k} className={nested ? "fd-q--nested" : undefined}>
								<Toggle id={`fd-p-${k}`} checked={Boolean(profile[k])} onChange={(v) => props.setProfile(k, v as never)} label={q.label} help={q.help || q.basis ? help : undefined} />
							</div>
						);
					})}
				</div>
			) : null}
		</section>
	);
}

/** Felder eines Abschnitts in Zeilen: Paare teilen sich eine Zeile, seltene Felder stehen zugeklappt am Ende. */
function SectionCard(props: CompanyProps & { section: SectionKey }) {
	const keys = FIELD_KEYS.filter((k) => FIELDS[k].section === props.section && props.state.applies[k] && !(FIELDS[k] as FieldDef).hidden);
	if (!keys.length) return null;
	const main = keys.filter((k) => !(FIELDS[k] as FieldDef).more);
	const more = new Map<string, FieldKey[]>();
	for (const k of keys) {
		const g = (FIELDS[k] as FieldDef).more;
		if (g) more.set(g, [...(more.get(g) ?? []), k]);
	}
	return (
		<Section title={SECTIONS[props.section]} id={`fd-s-${props.section}`}>
			{props.section === "chamber" ? (
				<ChamberBox company={props.effective.company} editable={props.rights.manage} apply={props.applyValues} />
			) : null}
			{props.section === "authority" ? <PermitHelper editable={props.rights.manage} apply={props.applyValues} /> : null}
			<div className="fd-rows">
				{rows(main).map((r) => (
					<Row key={r.join("-")} keys={r} {...props} />
				))}
				{[...more.entries()].map(([group, groupKeys]) => {
					const g = MORE_GROUPS[group as keyof typeof MORE_GROUPS];
					const filled = groupKeys.some((k) => (props.data.company[k] ?? "") !== "");
					return (
						<details key={group} className="fd-details" open={filled}>
							<summary>
								{g.summary} <small>· {g.note} · optional</small>
							</summary>
							<div className="fd-rows" style={{ paddingTop: 12 }}>
								{rows(groupKeys).map((r) => (
									<Row key={r.join("-")} keys={r} {...props} />
								))}
							</div>
						</details>
					);
				})}
			</div>
		</Section>
	);
}

function rows(keys: FieldKey[]): FieldKey[][] {
	const out: FieldKey[][] = [];
	for (const k of keys) {
		const pair = (FIELDS[k] as FieldDef).pair;
		const last = out[out.length - 1];
		if (pair && last && (FIELDS[last[0]!] as FieldDef).pair === pair) last.push(k);
		else out.push([k]);
	}
	return out;
}

function Row(props: CompanyProps & { keys: FieldKey[] }) {
	const defs = props.keys.map((k) => FIELDS[k] as FieldDef);
	const first = defs[0]!;
	const title = props.keys.length > 1 ? (first.pairLabel ?? first.label) : first.label;
	const required = defs.some((d) => d.required);
	const quiet = defs.some((d) => d.quiet);
	const missing = props.keys.filter((k) => props.state.missing.includes(k));
	const basis = missing.length ? (FIELDS[missing[0]!] as FieldDef).basis : undefined;
	const pairClass = props.keys.length > 1 && first.pair ? ` fd-frow__inputs--pair-${first.pair}` : "";
	return (
		<div className={`fd-frow${missing.length ? " is-missing" : ""}`} data-row={props.keys.join(" ")}>
			<div className="fd-frow__label">
				<span className="fd-frow__title">
					{title} {!required && !quiet ? <span className="fd-frow__optional">optional</span> : null}
				</span>
				{missing.length ? <p className="fd-missing">Pflichtangabe fehlt{basis ? ` · ${basis}` : ""}</p> : null}
			</div>
			<div className={`fd-frow__inputs${pairClass}`}>
				{props.keys.map((k) => (
					<FieldInput key={k} k={k} sub={props.keys.length > 1} {...props} />
				))}
			</div>
		</div>
	);
}

/** Beispielpfade für die Rechtsseiten (nur Platzhaltertext im Feld). */
const PAGE_PLACEHOLDER: Partial<Record<string, string>> = {
	page_imprint: "/impressum",
	page_privacy: "/datenschutz",
	page_terms: "/agb",
	page_accessibility: "/barrierefreiheit",
};

function FieldInput(props: CompanyProps & { k: FieldKey; sub: boolean }) {
	const { k } = props;
	const def = FIELDS[k] as FieldDef;
	const stored = props.data.company[k];
	const value = stored ?? def.default ?? "";
	const editable = props.rights.fields.includes(k);
	const error = props.errors[k];
	const id = `fd-f-${k}`;
	const set = (v: string) => props.setCompany(k, v);
	const common = {
		id,
		className: "fd-input",
		readOnly: !editable,
		"aria-invalid": error ? true : undefined,
		"aria-describedby": def.help || error ? `${id}-help` : undefined,
	};
	const derived = def.derived ? createStore(props.effective).get(k) : "";
	const suggestion = props.suggestions[k];

	let input: React.ReactNode;
	if (def.control === "profession") {
		input = <ProfessionInput id={id} value={value} disabled={!editable} onChange={set} describedBy={common["aria-describedby"]} invalid={!!error} />;
	} else if (def.control === "country") {
		const choices = { ...COUNTRY_CHOICES, ...(value && !(value in COUNTRY_CHOICES) ? { [value]: value } : {}) };
		input = <Select id={id} value={value} disabled={!editable} options={Object.entries(choices).map(([v, label]) => ({ value: v, label }))} onChange={set} />;
	} else if (def.type === "select") {
		input = (
			<Select
				id={id}
				value={value}
				disabled={!editable}
				options={[{ value: "", label: "— auswählen —" }, ...Object.entries(def.choices ?? STATES).map(([v, label]) => ({ value: v, label }))]}
				onChange={set}
			/>
		);
	} else if (def.type === "textarea" || def.type === "list") {
		input = <textarea {...common} rows={def.type === "list" ? 3 : 4} value={value} maxLength={def.max ?? 2000} onChange={(e) => set(e.target.value)} />;
	} else {
		const type = def.type === "email" ? "email" : def.type === "tel" ? "tel" : def.type === "url" ? "url" : "text";
		const placeholder = derived && !stored ? derived : def.type === "page" ? PAGE_PLACEHOLDER[k] : undefined;
		input = (
			<input
				{...common}
				type={type}
				value={value}
				maxLength={def.max ?? 500}
				placeholder={placeholder}
				autoComplete="off"
				spellCheck={def.type === "text" ? undefined : false}
				onChange={(e) => set(e.target.value)}
			/>
		);
	}

	return (
		<div className="fd-frow__input">
			{props.sub ? (
				<label className="fd-frow__sub" htmlFor={id}>
					{def.label}
				</label>
			) : (
				<label className="eda-sr" htmlFor={id}>
					{def.label}
				</label>
			)}
			{input}
			{error ? (
				<p className="fd-error" id={`${id}-help`}>
					{error}
				</p>
			) : def.help ? (
				<p className="fd-help" id={`${id}-help`}>
					{def.help}
				</p>
			) : null}
			{suggestion && editable && !stored ? (
				<button type="button" className="fd-suggest" onClick={() => set(suggestion.value)}>
					{suggestion.label}
				</button>
			) : null}
			{isPublic(def) ? <CopyTag text={`{undt.${k}}`} label={def.label} /> : null}
		</div>
	);
}
