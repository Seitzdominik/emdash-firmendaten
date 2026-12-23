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
import { fieldTexts, fieldWidth, sectionSummary, type FieldTexts } from "./field-view";
import { Field, Select, Toggle } from "./fields";
import type { Rights } from "./pages";
import { ChamberBox, PermitHelper, ProfessionInput } from "./professions";
import { panelId, TabBar, tabId } from "./tabs";
import { Button, Card, Chip, CopyButton, ListGroup, ListGroupStack } from "./ui";

/** Von Hand auf- oder zugeklappte Abschnitte; ohne Eintrag entscheidet der Inhalt. Gilt, bis die Seite neu lädt. */
export type OpenSections = Partial<Record<SectionKey, boolean>>;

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
	openSections: OpenSections;
	setSectionOpen: (section: SectionKey, open: boolean) => void;
	setProfile: <K extends keyof Profile>(k: K, v: Profile[K]) => void;
}

const TABS = "fd-firma";

export function CompanyPage(props: CompanyProps) {
	const { state, rights } = props;
	const tabs = (Object.keys(COMPANY_TABS) as CompanyTab[]).filter((t) => state.tabs[t].visible && (rights.manage || t === "contact"));
	const active = tabs.includes(props.tab) ? props.tab : (tabs[0] ?? "contact");
	const sections = (COMPANY_TABS[active].sections as readonly SectionKey[]).filter((s) => fieldsOf(s, state).length);
	return (
		<>
			<LegalFormCard data={props.data} state={state} manage={rights.manage} setProfile={props.setProfile} open={props.legalOpen} setOpen={props.setLegalOpen} />
			<TabBar
				prefix={TABS}
				label="Angaben"
				active={active}
				onChange={props.setTab}
				tabs={tabs.map((t) => {
					const n = state.tabs[t].count;
					return { id: t, label: state.tabs[t].label, badge: n, badgeLabel: missingText(n) };
				})}
			/>
			<div role="tabpanel" id={panelId(TABS)} aria-labelledby={tabId(TABS, active)} className="fd-stack">
				{!rights.manage ? <p className="fd-help">Du kannst die Kontaktangaben ändern. Alles andere pflegen Administratoren.</p> : null}
				<ListGroupStack>
					{sections.map((section) => (
						<SectionCard key={section} section={section} single={sections.length === 1} {...props} />
					))}
				</ListGroupStack>
			</div>
		</>
	);
}

const missingText = (n: number) => (n === 1 ? "1 Pflichtangabe fehlt" : `${n} Pflichtangaben fehlen`);

const fieldsOf = (section: SectionKey, state: CompanyState) => FIELD_KEYS.filter((k) => FIELDS[k].section === section && state.applies[k] && !(FIELDS[k] as FieldDef).hidden);

/** Erklärung und Rechtsgrundlage für den Info-Button */
const infoText = (i: FieldTexts["info"]) =>
	i ? (
		<>
			{i.help ? <p>{i.help}</p> : null}
			{i.basis ? <p className="fd-basis">{i.basis}</p> : null}
		</>
	) : undefined;

/** Bis zu dieser Länge steht die Erklärung einer Frage direkt darunter, sonst hinter dem Info-Button */
const SHORT_QUESTION = 90;

function LegalFormCard(props: { data: FirmendatenData; state: CompanyState; manage: boolean; setProfile: CompanyProps["setProfile"]; open: boolean; setOpen: (open: boolean) => void }) {
	const { open, setOpen } = props;
	const profile = props.data.profile;
	return (
		<Card
			id="rechtsform"
			title={props.state.title}
			intro={props.state.summary}
			actions={
				props.manage ? (
					<Button size="sm" aria-expanded={open} aria-controls="fd-legal-body" aria-label={open ? "Rechtsform: Fertig" : "Rechtsform ändern"} onClick={() => setOpen(!open)}>
						{open ? "Fertig" : "Ändern"}
					</Button>
				) : undefined
			}
		>
			{props.manage && open ? (
				<div className="fd-questions" id="fd-legal-body">
					{PROFILE_ORDER.map((k) => {
						const q = PROFILE_QUESTIONS[k];
						if (q.when && !applies(q.when, profile)) return null;
						const nested = !!q.when && k !== "is_liquidating";
						const short = q.help !== undefined && q.help.length <= SHORT_QUESTION;
						const hint = short ? q.help : undefined;
						const info = infoText((q.help && !short) || q.basis ? { help: short ? undefined : q.help, basis: q.basis } : undefined);
						return (
							<div key={k} className={nested ? "fd-q--nested" : undefined}>
								{q.type === "select" ? (
									<Field id={`fd-p-${k}`} label={q.label} hint={hint} info={info} width="l">
										{(describedBy) => (
											<Select
												id={`fd-p-${k}`}
												describedBy={describedBy}
												value={String(profile[k])}
												options={Object.entries(q.choices ?? {}).map(([value, label]) => ({ value, label }))}
												onChange={(v) => props.setProfile(k, v as never)}
											/>
										)}
									</Field>
								) : (
									<Toggle id={`fd-p-${k}`} checked={Boolean(profile[k])} onChange={(v) => props.setProfile(k, v as never)} label={q.label} help={hint} info={info} />
								)}
							</div>
						);
					})}
				</div>
			) : null}
		</Card>
	);
}

/**
 * Felder eines Abschnitts als Card: Die Kopfzeile fasst zusammen, was drinsteht. Beim Öffnen des Tabs sind Abschnitte
 * mit fehlenden Pflichtangaben offen; mit einem Prüffehler bleibt die Card offen, bis er behoben ist.
 */
function SectionCard(props: CompanyProps & { section: SectionKey; single: boolean }) {
	const { section, state } = props;
	const keys = fieldsOf(section, state);
	const missing = keys.filter((k) => state.missing.includes(k)).length;
	const errors = keys.filter((k) => props.errors[k]).length;
	// Nur einmal bestimmen: Sonst ginge die Card zu, während man die letzte Pflichtangabe tippt
	const [initial] = React.useState(missing > 0);
	const open = props.openSections[section] ?? initial;
	// Behobener Fehler: Card nicht unter der Eingabe zuklappen
	const { setSectionOpen } = props;
	React.useEffect(() => {
		if (errors) setSectionOpen(section, true);
	}, [errors > 0, section, setSectionOpen]);

	const main = keys.filter((k) => !(FIELDS[k] as FieldDef).more);
	const more = new Map<keyof typeof MORE_GROUPS, FieldKey[]>();
	for (const k of keys) {
		const g = (FIELDS[k] as FieldDef).more;
		if (g) more.set(g, [...(more.get(g) ?? []), k]);
	}
	const store = createStore(props.effective);
	const summary = errors ? (
		<Chip tone="error">{errors === 1 ? "1 Angabe prüfen" : `${errors} Angaben prüfen`}</Chip>
	) : missing ? (
		<Chip tone="warn">{missingText(missing)}</Chip>
	) : props.single ? undefined : (
		sectionSummary(section, (k) => (state.applies[k] ? store.get(k) : ""))
	);
	return (
		<ListGroup variant="card" plain title={SECTIONS[section]} anchor={`fd-s-${section}`} summary={summary} open={open} onToggle={props.single || errors ? undefined : () => setSectionOpen(section, !open)}>
			<div className="fd-fields">
				{section === "chamber" ? <ChamberBox company={props.effective.company} editable={props.rights.manage} apply={props.applyValues} /> : null}
				{section === "authority" ? <PermitHelper editable={props.rights.manage} apply={props.applyValues} /> : null}
				<FieldRows keys={main} {...props} />
				{[...more.entries()].map(([group, groupKeys]) => (
					<MoreFields key={group} group={group} keys={groupKeys} {...props} />
				))}
			</div>
		</ListGroup>
	);
}

/** Seltene Felder, zugeklappt, solange nichts darin steht */
function MoreFields(props: CompanyProps & { group: keyof typeof MORE_GROUPS; keys: FieldKey[] }) {
	const g = MORE_GROUPS[props.group];
	const invalid = props.keys.some((k) => props.errors[k]);
	const [open, setOpen] = React.useState(() => props.keys.some((k) => (props.data.company[k] ?? "") !== ""));
	return (
		<details className="fd-details" open={open || invalid} onToggle={(e) => setOpen(e.currentTarget.open)}>
			<summary>
				{g.summary} <small>· {g.note} · optional</small>
			</summary>
			<div className="fd-fields">
				<FieldRows {...props} />
			</div>
		</details>
	);
}

/** Paare wie Postleitzahl und Ort stehen nebeneinander. */
function FieldRows(props: CompanyProps & { keys: FieldKey[] }) {
	return rows(props.keys).map((r) =>
		r.length > 1 ? (
			<div key={r.join("-")} className="fd-pair">
				{r.map((k) => (
					<CompanyField key={k} k={k} {...props} />
				))}
			</div>
		) : (
			<CompanyField key={r[0]} k={r[0]!} {...props} />
		),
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

/** Beispielpfade für die Rechtsseiten (nur Platzhaltertext im Feld). */
const PAGE_PLACEHOLDER: Partial<Record<string, string>> = {
	page_imprint: "/impressum",
	page_privacy: "/datenschutz",
	page_terms: "/agb",
	page_accessibility: "/barrierefreiheit",
};

function CompanyField(props: CompanyProps & { k: FieldKey }) {
	const { k } = props;
	const def = FIELDS[k] as FieldDef;
	const stored = props.data.company[k];
	const value = stored ?? def.default ?? "";
	const editable = props.rights.fields.includes(k);
	const error = props.errors[k];
	const id = `fd-f-${k}`;
	const set = (v: string) => props.setCompany(k, v);
	const derived = def.derived ? createStore(props.effective).get(k) : "";
	const suggestion = props.suggestions[k];

	const missing = props.state.missing.includes(k);
	const { hint, info } = fieldTexts(k);

	const input = (describedBy: string | undefined): React.ReactNode => {
		const common = { id, className: "fd-input", readOnly: !editable, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy };
		if (def.control === "profession") return <ProfessionInput id={id} value={value} disabled={!editable} onChange={set} describedBy={describedBy} invalid={!!error} />;
		if (def.control === "country") {
			const choices = { ...COUNTRY_CHOICES, ...(value && !(value in COUNTRY_CHOICES) ? { [value]: value } : {}) };
			return <Select id={id} describedBy={describedBy} value={value} disabled={!editable} options={Object.entries(choices).map(([v, label]) => ({ value: v, label }))} onChange={set} />;
		}
		if (def.type === "select") {
			const options = [{ value: "", label: "— auswählen —" }, ...Object.entries(def.choices ?? STATES).map(([v, label]) => ({ value: v, label }))];
			return <Select id={id} describedBy={describedBy} value={value} disabled={!editable} options={options} onChange={set} />;
		}
		if (def.type === "textarea" || def.type === "list") return <textarea {...common} rows={def.type === "list" ? 3 : 4} value={value} maxLength={def.max ?? 2000} onChange={(e) => set(e.target.value)} />;
		const type = def.type === "email" || def.type === "tel" || def.type === "url" ? def.type : "text";
		return (
			<input
				{...common}
				type={type}
				value={value}
				maxLength={def.max ?? 500}
				placeholder={derived && !stored ? derived : def.type === "page" ? PAGE_PLACEHOLDER[k] : undefined}
				autoComplete="off"
				spellCheck={def.type === "text" ? undefined : false}
				onChange={(e) => set(e.target.value)}
			/>
		);
	};

	return (
		<Field
			id={id}
			label={def.label}
			optional={!def.required && !def.quiet}
			hint={hint}
			info={infoText(info)}
			error={error}
			missing={missing ? `Pflichtangabe fehlt${k === "phone" ? " (Telefon oder Kontaktformular)" : ""}${def.basis ? ` · ${def.basis}` : ""}` : undefined}
			width={fieldWidth(k)}
			actions={props.rights.manage && isPublic(def) ? <CopyButton text={`{undt.${k}}`} label={`Platzhalter {undt.${k}} kopieren`} /> : undefined}
			after={
				suggestion && editable && !stored ? (
					<Button size="sm" className="fd-start" onClick={() => set(suggestion.value)}>
						{suggestion.label}
					</Button>
				) : undefined
			}
		>
			{input}
		</Field>
	);
}
