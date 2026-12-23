/**
 * Admin-Seiten der Inhaltsbereiche: Öffnungszeiten, Preise & Leistungen, Social Media, FAQ, Infobanner,
 * Suchmaschinen und Einstellungen. Bearbeitet wird der Entwurf; Vorschau und Prüfung rechnen mit der
 * Engine, die auch der Server nutzt. Vorschauen bauen das Markup in React, ohne innerHTML.
 */
import * as React from "react";
import { BANNER_CSS, bannerPhase } from "../engine/banner";
import { pricesNote } from "../engine/content";
import { upcomingHolidays } from "../engine/holidays";
import { DAY_KEYS, dateLabel, dayFor, dayLabels, isOpenAt, nowInZone, slotText, type DayHours, type DayKey, type Slot, type SpecialRow } from "../engine/hours";
import { BANNER_TYPES, detectPlatform, EDITOR_ROLE_KEYS, EDITOR_ROLES, MODULE_FIELDS, MODULE_KEYS, MODULES, PLATFORMS, SCHEMA_TYPES, type EditorRole, type ModuleKey, type Modules } from "../engine/modules";
import { ICON_SVG_ATTRS, platformIcon } from "../engine/icons";
import { schemaTypeFor } from "../engine/professions";
import { STATES } from "../engine/register";
import type { FirmendatenData } from "../engine/schema";
import { buildSnapshot } from "../engine/snapshot";
import { createStore } from "../engine/store";
import { Field, Preview, Select, Switch, Toggle } from "./fields";
import type { FieldWidth } from "./field-view";
import { PAGES } from "./pages";
import { Button, Card, Chip, ListEmpty, ListGroup, ListRow, MainAside, Segmented, type ChipTone } from "./ui";

export interface ModuleProps<K extends ModuleKey> {
	/** Entwurf des Bereichs */
	value: Modules[K];
	set: (patch: Partial<Modules[K]>) => void;
	/** Fehler mit Pfad relativ zum Bereich, etwa „days.mon.slots.0“ */
	errors: Record<string, string>;
	/** Geprüfter Stand (für Vorschau), sonst der Entwurf */
	data: FirmendatenData;
	timeZone: string;
}

const EMPTY_SLOT: Slot = { from: "", to: "" };
const info = <K extends ModuleKey>(k: K, f: string) => MODULE_FIELDS[k][f] ?? { label: f };

/** Merkmale einer Eingabe mit Fehler: rot, für Screenreader ungültig und Ziel des Sprungs aus der Fehlerliste */
const invalid = (error: string | undefined) => (error ? { "aria-invalid": true as const } : {});

/** Textfeld eines Bereichs mit Beschriftung, Hinweis und Fehler */
function TextField(props: {
	id: string;
	label: string;
	value: string;
	onChange: (v: string) => void;
	width?: FieldWidth;
	optional?: boolean;
	hint?: string;
	info?: React.ReactNode;
	error?: string;
	rows?: number;
	maxLength: number;
	placeholder?: string;
	type?: "text" | "date";
	min?: string;
	mono?: boolean;
	inputMode?: "decimal";
	after?: React.ReactNode;
}) {
	const cls = `fd-input${props.mono ? " fd-mono" : ""}${props.type === "date" ? " fd-date" : ""}`;
	return (
		<Field id={props.id} label={props.label} optional={props.optional} hint={props.hint} info={props.info} error={props.error} width={props.width ?? (props.rows ? "full" : "l")} after={props.after}>
			{(describedBy) => {
				const common = { id: props.id, className: cls, value: props.value, placeholder: props.placeholder, "aria-describedby": describedBy, ...invalid(props.error) };
				return props.rows ? (
					<textarea {...common} rows={props.rows} maxLength={props.maxLength} onChange={(e) => props.onChange(e.target.value)} />
				) : (
					<input
						{...common}
						type={props.type ?? "text"}
						maxLength={props.type === "date" ? undefined : props.maxLength}
						min={props.min}
						inputMode={props.inputMode}
						spellCheck={props.mono ? false : undefined}
						onChange={(e) => props.onChange(e.target.value)}
					/>
				);
			}}
		</Field>
	);
}

/** Auswahl aus wenigen Werten nebeneinander, mit sichtbarer Beschriftung */
function Choice<T extends string>(props: { label: string; value: T; options: Record<T, string>; onChange: (v: T) => void }) {
	return (
		<div className="eda-field">
			<span className="eda-label" aria-hidden="true">
				{props.label}
			</span>
			<Segmented label={props.label} value={props.value} options={(Object.keys(props.options) as T[]).map((k) => ({ value: k, label: props.options[k] }))} onChange={props.onChange} />
		</div>
	);
}

/** Umschalter mit den Texten aus dem Register: kurze Erklärung darunter, lange hinter dem Info-Button */
function ModuleToggle<K extends ModuleKey>(props: { module: K; field: string; checked: boolean; onChange: (v: boolean) => void }) {
	const { label, help, basis } = info(props.module, props.field) as { label: string; help?: string; basis?: string };
	const short = !help || help.length <= 90;
	return (
		<Toggle
			checked={props.checked}
			onChange={props.onChange}
			label={label}
			help={short ? help : undefined}
			info={
				!short || basis ? (
					<>
						{short ? null : <p>{help}</p>}
						{basis ? <p className="fd-basis">{basis}</p> : null}
					</>
				) : undefined
			}
		/>
	);
}

/** Werkzeuge einer Listenzeile: hoch, runter, entfernen. */
function RowTools(props: { index: number; count: number; label: string; onMove: (from: number, to: number) => void; onRemove: () => void }) {
	const { index: i, count } = props;
	return (
		<div className="fd-rep__tools">
			<Button variant="icon" size="sm" icon="arrowUp" disabled={i === 0} label={`${props.label} nach oben`} title="Nach oben" onClick={() => props.onMove(i, i - 1)} />
			<Button variant="icon" size="sm" icon="arrowDown" disabled={i === count - 1} label={`${props.label} nach unten`} title="Nach unten" onClick={() => props.onMove(i, i + 1)} />
			<Button variant="icon" size="sm" icon="trash" label={`${props.label} entfernen`} title="Entfernen" onClick={props.onRemove} />
		</div>
	);
}

function listOps<T>(items: readonly T[], set: (items: T[]) => void) {
	return {
		update: (i: number, patch: Partial<T>) => set(items.map((row, n) => (n === i ? { ...row, ...patch } : row))),
		remove: (i: number) => set(items.filter((_, n) => n !== i)),
		move: (from: number, to: number) => {
			if (to < 0 || to >= items.length) return;
			const next = [...items];
			const [row] = next.splice(from, 1);
			next.splice(to, 0, row!);
			set(next);
		},
		add: (row: T) => set([...items, row]),
	};
}

function useToday(timeZone: string) {
	const [now, setNow] = React.useState(() => nowInZone(timeZone));
	React.useEffect(() => {
		const t = window.setInterval(() => setNow(nowInZone(timeZone)), 60_000);
		return () => window.clearInterval(t);
	}, [timeZone]);
	return now;
}

// ------------------------------------------------------------------ Status für die Kopfzeile

/** Öffnungszeiten: gerade offen oder zu, nach dem geprüften Stand */
export function HoursStatus(props: { data: FirmendatenData; timeZone: string }) {
	const now = useToday(props.timeZone);
	const { days, special } = props.data.modules.hours;
	const open = isOpenAt(days, special, now.date, now.time);
	return <Chip tone={open ? "ok" : "neutral"}>{open ? "Jetzt geöffnet" : "Jetzt geschlossen"}</Chip>;
}

/** Stand des Infobanners: kurz für die Kopfzeile, als Satz für die Seite */
function bannerState(v: Modules["banner"], data: FirmendatenData, today: string): { chip: string; tone: ChipTone; text: string } {
	if (!v.enabled) return { chip: "Aus", tone: "neutral", text: "Aus. Die Angaben bleiben gespeichert." };
	if (!v.text.trim()) return { chip: "Ohne Text", tone: "warn", text: "Ohne Text erscheint kein Banner." };
	const snap = buildSnapshot(data).content.banner;
	if (!snap) return { chip: "Bitte prüfen", tone: "warn", text: "Bitte prüfe die markierten Angaben." };
	const where = snap.auto ? "am Seitenanfang" : "dort, wo der Baustein „Infobanner“ steht";
	switch (bannerPhase(snap, today)) {
		case "ended":
			return { chip: "Abgelaufen", tone: "warn", text: `Abgelaufen am ${dateLabel(snap.to, "de")}. Auf der Website erscheint nichts mehr.` };
		case "before":
			return { chip: "Geplant", tone: "info", text: `Erscheint ab ${dateLabel(snap.from, "de")} ${where}.` };
		default:
			return { chip: "Wird angezeigt", tone: "ok", text: `Wird angezeigt ${where}${snap.to ? `, bis einschließlich ${dateLabel(snap.to, "de")}` : ""}.` };
	}
}

export function BannerStatus(props: { value: Modules["banner"]; data: FirmendatenData; timeZone: string }) {
	const now = useToday(props.timeZone);
	const s = bannerState(props.value, props.data, now.date);
	return <Chip tone={s.tone}>{s.chip}</Chip>;
}

// ------------------------------------------------------------------ Öffnungszeiten

const slotAt = (day: DayHours | undefined, i: number): Slot => day?.slots[i] ?? EMPTY_SLOT;

export function HoursPage(props: ModuleProps<"hours"> & { onGoCompany: () => void }) {
	const v = props.value;
	const now = useToday(props.timeZone);
	const labels = dayLabels("de");
	const [second, setSecond] = React.useState<Set<DayKey>>(() => new Set(DAY_KEYS.filter((d) => slotAt(v.days[d], 1).from || slotAt(v.days[d], 1).to)));
	const [notice, setNotice] = React.useState("");
	const [display, setDisplay] = React.useState(false);
	const styleErrors = !!(props.errors.suffix || props.errors.closed_label);

	const setDay = (d: DayKey, day: DayHours) => props.set({ days: { ...v.days, [d]: day } });
	const setSlot = (d: DayKey, i: number, edge: keyof Slot, value: string) => {
		const day = v.days[d];
		const slots = [0, 1].map((n) => (n === i ? { ...slotAt(day, n), [edge]: value } : slotAt(day, n)));
		setDay(d, { ...day, slots });
	};
	const toggleDay = (d: DayKey, open: boolean) => {
		const day = v.days[d];
		const first = slotAt(day, 0);
		// Beim Öffnen eines leeren Tags ein übliches Fenster vorschlagen.
		const slots = open && !first.from && !first.to ? [{ from: "09:00", to: "17:00" }, slotAt(day, 1)] : [first, slotAt(day, 1)];
		setDay(d, { closed: !open, slots });
	};
	const removeSecond = (d: DayKey) => {
		setDay(d, { ...v.days[d], slots: [slotAt(v.days[d], 0), EMPTY_SLOT] });
		setSecond((s) => new Set([...s].filter((x) => x !== d)));
	};
	const copyMonday = () => {
		const mon = v.days.mon;
		const days = { ...v.days };
		for (const d of ["tue", "wed", "thu", "fri"] as const) days[d] = { closed: mon.closed, slots: [slotAt(mon, 0), slotAt(mon, 1)].map((s) => ({ ...s })) };
		props.set({ days });
		setSecond((s) => {
			const next = new Set(s);
			for (const d of ["tue", "wed", "thu", "fri"] as const) (s.has("mon") ? next.add(d) : next.delete(d));
			return next;
		});
	};

	// Sondertermine
	const special = v.special;
	const ops = listOps<SpecialRow>(special, (items) => props.set({ special: items }));
	const past = special.filter((s) => s.date && s.date < now.date).length;
	const state = props.data.company.state ?? "";
	const stateLabel = (STATES as Record<string, string>)[state];
	const holidays = React.useMemo(() => (stateLabel ? upcomingHolidays(state, now.date) : []), [state, stateLabel, now.date]);
	const missingHolidays = holidays.filter((h) => !special.some((s) => s.date === h.date));
	const addHolidays = () => {
		const room = Math.max(0, 100 - special.length);
		const add = missingHolidays.slice(0, room).map((h) => ({ date: h.date, closed: true, from: "", to: "", note: h.label }));
		props.set({ special: [...special, ...add].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) });
		setNotice(add.length === 1 ? "Ein Feiertag eingetragen." : `${add.length} Feiertage eingetragen.`);
	};

	// Vorschau und Status aus dem geprüften Stand
	const checked = props.data.modules.hours;
	const snap = React.useMemo(() => buildSnapshot(props.data).content.hours, [props.data]);
	const today = dayFor(checked.days, checked.special, now.date);
	const todayLabel = labels[DAY_KEYS[(new Date(`${now.date}T12:00:00Z`).getUTCDay() + 6) % 7]!].long;
	const suffix = checked.suffix.trim();

	const holidayInfo = (
		<>
			<p>Vergangene Termine erscheinen nicht mehr auf der Website.</p>
			<p>Eingetragen werden die Feiertage der nächsten zwölf Monate, die im ganzen Land gelten. Feiertage einzelner Gemeinden trägst du selbst ein.</p>
		</>
	);

	return (
			<MainAside
				asideLabel="Vorschau"
				asideWidth="minmax(300px,2fr)"
				aside={
					<Preview note="Tage mit gleichen Zeiten werden zusammengefasst. Schrift und Farben übernimmt die Website.">
						<p className="fd-pv-today">
							Heute, {todayLabel}: {today.closed || !today.slots.length ? checked.closed_label || "geschlossen" : today.slots.map((x) => slotText(x, suffix)).join(", ")}
							{today.special ? ` · Sondertermin${today.note ? `: ${today.note}` : ""}` : ""}
							<span className="fd-help">Zeitzone {props.timeZone}</span>
						</p>
						{snap?.grouped.length ? (
							<dl className="fd-pv-hours">
								{snap.grouped.map((r) => (
									<div key={r.short}>
										<dt>{r.short}</dt>
										<dd>{r.closed || !r.times.length ? snap.closedLabel : r.times.map((t) => <div key={t}>{t}</div>)}</dd>
									</div>
								))}
							</dl>
						) : (
							<p className="fd-help">Noch keine Zeiten.</p>
						)}
						{snap ? <UpcomingSpecial rows={snap.specialOut} today={now.date} closedLabel={snap.closedLabel} /> : null}
						{snap?.note ? <p className="fd-pv-note">{snap.note}</p> : null}
					</Preview>
				}
			>
				<Card title="Reguläre Zeiten" intro="Zwei Zeitfenster je Tag sind möglich, etwa für eine Mittagspause." info={<p>{info("hours", "days").help}</p>}>
					<div className="fd-days">
						{DAY_KEYS.map((d) => {
							const day = v.days[d];
							const open = !day.closed;
							const showSecond = open && (second.has(d) || !!slotAt(day, 1).from || !!slotAt(day, 1).to);
							return (
								<div key={d} className={`fd-day${open ? " is-open" : ""}`}>
									<input
										type="checkbox"
										role="switch"
										className="fd-switch"
										checked={open}
										aria-label={`${labels[d].long} geöffnet`}
										onChange={(e) => toggleDay(d, e.target.checked)}
									/>
									<div>
										<span className="fd-day__name">{labels[d].long}</span>
										<span className="fd-day__state">{!open ? "geschlossen" : slotAt(day, 0).from || slotAt(day, 1).from ? "geöffnet" : "ohne Zeiten"}</span>
									</div>
									<div className="fd-day__slots">
										{open
											? [0, 1].map((i) =>
													i === 1 && !showSecond ? null : (
														<div key={i} className="fd-slot">
															{i === 1 ? <span className="fd-and">und</span> : null}
															<TimeInput error={props.errors[`days.${d}.slots.${i}`]} label={`${labels[d].long}${i ? ", zweites Zeitfenster" : ""} von`} value={slotAt(day, i).from} onChange={(x) => setSlot(d, i, "from", x)} />
															<span aria-hidden>–</span>
															<TimeInput error={props.errors[`days.${d}.slots.${i}`]} label={`${labels[d].long}${i ? ", zweites Zeitfenster" : ""} bis`} value={slotAt(day, i).to} onChange={(x) => setSlot(d, i, "to", x)} />
															{i === 1 ? (
																<Button variant="icon" size="sm" icon="trash" label={`Zweites Zeitfenster am ${labels[d].long} entfernen`} title="Zweites Zeitfenster entfernen" onClick={() => removeSecond(d)} />
															) : null}
														</div>
													),
												)
											: null}
										{open && !showSecond ? (
											<Button size="sm" icon="plus" label={`Pause am ${labels[d].long} hinzufügen`} onClick={() => setSecond((s) => new Set(s).add(d))}>
												Pause
											</Button>
										) : null}
										{props.errors[`days.${d}.slots.0`] || props.errors[`days.${d}.slots.1`] ? (
											<p className="fd-error fd-day__error">{props.errors[`days.${d}.slots.0`] ?? props.errors[`days.${d}.slots.1`]}</p>
										) : null}
									</div>
								</div>
							);
						})}
					</div>
					<Button size="sm" icon="copy" className="fd-start" onClick={copyMonday}>
						Montag auf Dienstag bis Freitag übertragen
					</Button>
					<TextField id="fd-hours-note" label={info("hours", "note").label} optional rows={2} maxLength={1000} placeholder="Etwa: Termine auch außerhalb der Zeiten nach Vereinbarung" value={v.note} error={props.errors.note} onChange={(x) => props.set({ note: x })} />
				</Card>

				<Card title="Feiertage und Urlaub" intro="Haben an diesem Tag Vorrang. Ohne Uhrzeiten gilt der Tag als geschlossen." info={holidayInfo}>
				{special.length === 0 ? <ListEmpty text="Noch keine Termine." /> : null}
				<div className="fd-rep">
					{special.map((row, i) => {
						const isPast = !!row.date && row.date < now.date;
						const err = (f: string) => props.errors[`special.${i}.${f}`];
						const name = row.date ? dateLabel(row.date, "de") : `Termin ${i + 1}`;
						return (
							<div key={i} className={`fd-rep__row fd-special${isPast ? " is-past" : ""}`}>
								<input
									type="date"
									className="fd-input fd-date"
									aria-label={`Datum, Termin ${i + 1}`}
									{...invalid(err("date"))}
									value={row.date}
									onChange={(e) => ops.update(i, { date: e.target.value })}
								/>
								<Select
									label={`Art, ${name}`}
									value={row.closed ? "closed" : "open"}
									options={[
										{ value: "closed", label: "Geschlossen" },
										{ value: "open", label: "Geöffnet" },
									]}
									onChange={(x) => ops.update(i, x === "closed" ? { closed: true, from: "", to: "" } : { closed: false })}
								/>
								<div className="fd-slot">
									{row.closed ? null : (
										<>
											<TimeInput label={`${name} von`} value={row.from} onChange={(x) => ops.update(i, { from: x })} />
											<span aria-hidden>–</span>
											<TimeInput error={err("to")} label={`${name} bis`} value={row.to} onChange={(x) => ops.update(i, { to: x })} />
										</>
									)}
								</div>
								<input
									className="fd-input"
									aria-label={`Hinweis, ${name}`}
									placeholder="Hinweis, etwa Heiligabend"
									maxLength={120}
									{...invalid(err("note"))}
									value={row.note}
									onChange={(e) => ops.update(i, { note: e.target.value })}
								/>
								<div className="fd-rep__tools">
									{isPast ? <Chip>vergangen</Chip> : null}
									<Button variant="icon" size="sm" icon="trash" label={`${name} entfernen`} title="Entfernen" onClick={() => ops.remove(i)} />
								</div>
								{err("date") || err("to") || err("note") ? <p className="fd-error fd-rep__error">{err("date") ?? err("to") ?? err("note")}</p> : null}
							</div>
						);
					})}
				</div>
				<div className="fd-actions">
					<Button size="sm" icon="plus" disabled={special.length >= 100} onClick={() => (ops.add({ date: "", closed: true, from: "", to: "", note: "" }), setNotice(""))}>
						Termin hinzufügen
					</Button>
					{stateLabel ? (
						<Button size="sm" disabled={!missingHolidays.length || special.length >= 100} title={missingHolidays.length ? undefined : "Alle Feiertage stehen schon in der Liste."} onClick={addHolidays}>
							Feiertage in {stateLabel} eintragen
						</Button>
					) : (
						<Button size="sm" onClick={props.onGoCompany}>
							Bundesland für Feiertage wählen
						</Button>
					)}
					{past ? (
						<Button size="sm" onClick={() => props.set({ special: special.filter((s) => !s.date || s.date >= now.date) })}>
							Vergangene entfernen ({past})
						</Button>
					) : null}
					<span className="fd-help" role="status">
						{notice}
					</span>
				</div>
				</Card>

				<ListGroup
					variant="card"
					plain
					title="Darstellung"
					summary={[v.suffix, v.closed_label, v.day_language === "de" ? "Deutsch" : "Sprache der Website"].filter(Boolean).join(" · ")}
					open={display || styleErrors}
					onToggle={styleErrors ? undefined : () => setDisplay(!display)}
				>
					<div className="fd-fields">
						<TextField id="fd-hours-suffix" label={info("hours", "suffix").label} width="s" maxLength={20} value={v.suffix} error={props.errors.suffix} onChange={(x) => props.set({ suffix: x })} />
						<TextField id="fd-hours-closed" label={info("hours", "closed_label").label} width="s" maxLength={40} value={v.closed_label} error={props.errors.closed_label} onChange={(x) => props.set({ closed_label: x })} />
						<Field id="fd-hours-lang" label={info("hours", "day_language").label} hint={info("hours", "day_language").help} width="m">
							{(describedBy) => (
								<Select
									id="fd-hours-lang"
									describedBy={describedBy}
									value={v.day_language}
									options={[
										{ value: "de", label: "Immer Deutsch" },
										{ value: "site", label: "Sprache der Website" },
									]}
									onChange={(x) => props.set({ day_language: x })}
								/>
							)}
						</Field>
					</div>
				</ListGroup>
			</MainAside>
	);
}

function TimeInput(props: { label: string; value: string; error?: string; onChange: (v: string) => void }) {
	return <input type="time" className="fd-input fd-time" {...invalid(props.error)} aria-label={props.label} value={props.value} onChange={(e) => props.onChange(e.target.value)} />;
}

function UpcomingSpecial(props: { rows: { date: string; label: string; closed: boolean; time: string; note: string }[]; today: string; closedLabel: string }) {
	const rows = props.rows.filter((r) => r.date >= props.today).slice(0, 6);
	if (!rows.length) return null;
	return (
		<>
			<h4>Abweichende Zeiten</h4>
			<dl className="fd-pv-hours">
				{rows.map((r) => (
					<div key={r.date}>
						<dt>{r.label}</dt>
						<dd>
							{r.closed ? props.closedLabel : r.time}
							{r.note ? <span className="fd-help">{r.note}</span> : null}
						</dd>
					</div>
				))}
			</dl>
		</>
	);
}

// ------------------------------------------------------------------ Preise & Leistungen

export function PricesPage(props: ModuleProps<"prices">) {
	const v = props.value;
	const ops = listOps(v.items, (items) => props.set({ items }));
	const fallback = React.useMemo(() => {
		const d = props.data;
		return pricesNote({ ...d, modules: { ...d.modules, prices: { ...d.modules.prices, vat_note: true, footnote: "" } } }, createStore(d));
	}, [props.data]);
	const snap = React.useMemo(() => buildSnapshot(props.data).content.prices, [props.data]);
	return (
		<MainAside
			asideLabel="Vorschau"
			aside={
				<Preview>
					{snap ? (
						<>
							{snap.intro ? <p>{snap.intro}</p> : null}
							{snap.groups.map((g) => (
								<React.Fragment key={g.name || "-"}>
									{g.name ? <h4>{g.name}</h4> : null}
									<dl className="fd-pv-prices">
										{g.items.map((it, n) => (
											<div key={n}>
												<dt>
													{it.label}
													{it.note ? <span className="fd-help">{it.note}</span> : null}
												</dt>
												<dd>{it.price}</dd>
											</div>
										))}
									</dl>
								</React.Fragment>
							))}
							{snap.footnote ? <p className="fd-pv-note">{snap.footnote}</p> : null}
						</>
					) : (
						<p className="fd-help">Noch keine Positionen.</p>
					)}
				</Preview>
			}
		>
				<Card title="Positionen" intro="Gleiche Gruppe, gemeinsame Überschrift." info={<p>{info("prices", "items").help}</p>}>
					{v.items.length === 0 ? <ListEmpty text="Noch keine Positionen." /> : null}
					<div className="fd-rep">
						{v.items.map((row, i) => {
							const name = row.label || `Position ${i + 1}`;
							const err = props.errors[`items.${i}.label`] ?? props.errors[`items.${i}.price`] ?? props.errors[`items.${i}.group`] ?? props.errors[`items.${i}.note`];
							return (
								<div key={i} className="fd-rep__row fd-price">
									<input className="fd-input" aria-label={`Gruppe, ${name}`} placeholder="Gruppe" maxLength={100} value={row.group} {...invalid(props.errors[`items.${i}.group`])} onChange={(e) => ops.update(i, { group: e.target.value })} />
									<input className="fd-input" {...invalid(props.errors[`items.${i}.label`])} aria-label={`Leistung, Position ${i + 1}`} placeholder="Leistung" maxLength={200} value={row.label} onChange={(e) => ops.update(i, { label: e.target.value })} />
									<input className="fd-input fd-price__price" {...invalid(props.errors[`items.${i}.price`])} aria-label={`Preis, ${name}`} placeholder="Preis, etwa ab 80 €" maxLength={60} value={row.price} onChange={(e) => ops.update(i, { price: e.target.value })} />
									<input className="fd-input fd-price__note" {...invalid(props.errors[`items.${i}.note`])} aria-label={`Hinweis, ${name}`} placeholder="Hinweis (optional), etwa pro Stunde" maxLength={200} value={row.note} onChange={(e) => ops.update(i, { note: e.target.value })} />
									<RowTools index={i} count={v.items.length} label={name} onMove={ops.move} onRemove={() => ops.remove(i)} />
									{err ? <p className="fd-error fd-rep__error">{err}</p> : null}
								</div>
							);
						})}
					</div>
					<Button size="sm" icon="plus" className="fd-start" disabled={v.items.length >= 200} onClick={() => ops.add({ group: v.items[v.items.length - 1]?.group ?? "", label: "", price: "", note: "" })}>
						Position hinzufügen
					</Button>
				</Card>
				<Card title="Texte">
					<div className="fd-fields">
						<TextField id="fd-prices-intro" label={info("prices", "intro").label} optional rows={3} maxLength={2000} value={v.intro} error={props.errors.intro} onChange={(x) => props.set({ intro: x })} />
						<ModuleToggle module="prices" field="vat_note" checked={v.vat_note} onChange={(x) => props.set({ vat_note: x })} />
						{v.vat_note ? (
							<TextField
								id="fd-prices-foot"
								label={info("prices", "footnote").label}
								optional
								rows={2}
								maxLength={1000}
								hint={fallback ? `Leer gilt: ${fallback}` : "Unter Firma › Steuer ist noch nichts eingetragen."}
								placeholder={fallback}
								value={v.footnote}
								error={props.errors.footnote}
								onChange={(x) => props.set({ footnote: x })}
							/>
						) : null}
					</div>
				</Card>
		</MainAside>
	);
}

// ------------------------------------------------------------------ Social Media

const PLATFORM_OPTIONS = Object.entries(PLATFORMS).map(([value, label]) => ({ value, label }));

/** Symbol einer Plattform als React-Elemente (gleiche Daten wie auf der Website, ohne innerHTML). */
function PlatformIcon(props: { platform: string; className?: string }) {
	const a = ICON_SVG_ATTRS;
	return (
		<svg
			className={props.className}
			viewBox={a.viewBox}
			fill={a.fill}
			stroke={a.stroke}
			strokeWidth={a["stroke-width"]}
			strokeLinecap={a["stroke-linecap"]}
			strokeLinejoin={a["stroke-linejoin"]}
			aria-hidden
			focusable="false"
		>
			{platformIcon(props.platform).map(([tag, attrs], n) => React.createElement(tag, { key: n, ...attrs }))}
		</svg>
	);
}

export function SocialPage(props: ModuleProps<"social">) {
	const v = props.value;
	const ops = listOps(v.items, (items) => props.set({ items }));
	const snap = React.useMemo(() => buildSnapshot(props.data).content.social, [props.data]);
	const setUrl = (i: number, url: string) => {
		const row = v.items[i]!;
		const detected = detectPlatform(url);
		// Plattform nur nachziehen, wenn sie bisher automatisch gesetzt war.
		const auto = row.platform === "other" || row.platform === detectPlatform(row.url);
		ops.update(i, auto && detected ? { url, platform: detected } : { url });
	};
	return (
		<MainAside
			asideLabel="Vorschau"
			aside={
				<Preview>
					{snap ? (
						<ul className={`fd-pv-social fd-pv-social--${snap.layout}`}>
							{snap.items.map((it, n) => (
								<li key={n}>
									<a href={it.url} target="_blank" rel="noreferrer noopener" aria-label={snap.labels ? undefined : it.label} title={snap.labels ? undefined : it.label}>
										{snap.icons ? <PlatformIcon platform={it.platform} className="fd-pv-social__icon" /> : null}
										{snap.labels ? it.label : null}
										{snap.arrow ? <span aria-hidden> ↗</span> : null}
									</a>
								</li>
							))}
						</ul>
					) : (
						<p className="fd-help">Noch keine Profile.</p>
					)}
				</Preview>
			}
		>
				<Card title="Profile" intro="Die Plattform erkennen wir an der Adresse." info={<p>{info("social", "items").help}</p>}>
					{v.items.length === 0 ? <ListEmpty text="Noch keine Profile." /> : null}
					<div className="fd-rep">
						{v.items.map((row, i) => {
							const name = row.label || PLATFORMS[row.platform] || `Profil ${i + 1}`;
							const err = props.errors[`items.${i}.url`] ?? props.errors[`items.${i}.platform`] ?? props.errors[`items.${i}.label`];
							return (
								<div key={i} className="fd-rep__row fd-social">
									<PlatformIcon platform={row.platform} className="fd-social__icon" />
									<input
										className="fd-input"
										type="url"
										aria-label={`Adresse, Profil ${i + 1}`}
										{...invalid(props.errors[`items.${i}.url`])}
										placeholder="https://www.instagram.com/…"
										spellCheck={false}
										maxLength={500}
										value={row.url}
										onChange={(e) => setUrl(i, e.target.value)}
									/>
									<Select label={`Plattform, ${name}`} value={row.platform} options={PLATFORM_OPTIONS} onChange={(x) => ops.update(i, { platform: x })} />
									<input className="fd-input" {...invalid(props.errors[`items.${i}.label`])} aria-label={`Bezeichnung, ${name}`} placeholder={PLATFORMS[row.platform] ?? "Bezeichnung"} maxLength={80} value={row.label} onChange={(e) => ops.update(i, { label: e.target.value })} />
									<RowTools index={i} count={v.items.length} label={name} onMove={ops.move} onRemove={() => ops.remove(i)} />
									{err ? <p className="fd-error fd-rep__error">{err}</p> : null}
								</div>
							);
						})}
					</div>
					<Button size="sm" icon="plus" className="fd-start" disabled={v.items.length >= 30} onClick={() => ops.add({ platform: "other", label: "", url: "" })}>
						Profil hinzufügen
					</Button>
				</Card>
				<Card title="Darstellung">
					<div className="fd-fields">
						<Choice label={info("social", "layout").label} value={v.layout} options={{ list: "Untereinander", row: "Nebeneinander" }} onChange={(x) => props.set({ layout: x })} />
						<ModuleToggle module="social" field="show_icons" checked={v.show_icons} onChange={(x) => props.set({ show_icons: x })} />
						{v.show_icons ? <ModuleToggle module="social" field="show_labels" checked={v.show_labels} onChange={(x) => props.set({ show_labels: x })} /> : null}
						<ModuleToggle module="social" field="new_tab" checked={v.new_tab} onChange={(x) => props.set({ new_tab: x })} />
						{v.new_tab && (!v.show_icons || v.show_labels) ? <ModuleToggle module="social" field="new_tab_icon" checked={v.new_tab_icon} onChange={(x) => props.set({ new_tab_icon: x })} /> : null}
						<ModuleToggle module="social" field="rel_me" checked={v.rel_me} onChange={(x) => props.set({ rel_me: x })} />
					</div>
				</Card>
		</MainAside>
	);
}

// ------------------------------------------------------------------ FAQ

export function FaqPage(props: ModuleProps<"faq">) {
	const v = props.value;
	const ops = listOps(v.items, (items) => props.set({ items }));
	const snap = React.useMemo(() => buildSnapshot(props.data).content.faq, [props.data]);
	const unanswered = v.items.filter((i) => i.question.trim() && !i.answer.trim()).length;
	return (
		<MainAside
			asideLabel="Vorschau"
			aside={
				<Preview className="fd-pv-faq">
					{snap ? (
						snap.groups.map((g) => (
							<React.Fragment key={g.name || "-"}>
								{g.name ? <h4>{g.name}</h4> : null}
								{snap.style === "details" ? (
									g.items.map((it, n) => (
										<details key={n} open={snap.openFirst && n === 0 && g === snap.groups[0]}>
											<summary>{it.question}</summary>
											<p>{it.answer || "—"}</p>
										</details>
									))
								) : (
									<dl>
										{g.items.map((it, n) => (
											<React.Fragment key={n}>
												<dt>{it.question}</dt>
												<dd>{it.answer || "—"}</dd>
											</React.Fragment>
										))}
									</dl>
								)}
							</React.Fragment>
						))
					) : (
						<p className="fd-help">Noch keine Fragen.</p>
					)}
				</Preview>
			}
		>
				<Card title="Fragen" intro={info("faq", "items").help}>
					{v.items.length === 0 ? <ListEmpty text="Noch keine Fragen." /> : null}
					<div className="fd-rep">
						{v.items.map((row, i) => {
							const name = row.question || `Frage ${i + 1}`;
							const err = props.errors[`items.${i}.question`] ?? props.errors[`items.${i}.answer`] ?? props.errors[`items.${i}.group`];
							return (
								<div key={i} className="fd-rep__row fd-faq">
									<div className="fd-faq__head">
										<input className="fd-input" {...invalid(props.errors[`items.${i}.question`])} aria-label={`Frage ${i + 1}`} placeholder="Frage" maxLength={300} value={row.question} onChange={(e) => ops.update(i, { question: e.target.value })} />
										<input className="fd-input" {...invalid(props.errors[`items.${i}.group`])} aria-label={`Gruppe, ${name}`} placeholder="Gruppe (optional)" maxLength={100} value={row.group} onChange={(e) => ops.update(i, { group: e.target.value })} />
										<RowTools index={i} count={v.items.length} label={name} onMove={ops.move} onRemove={() => ops.remove(i)} />
									</div>
									<textarea className="fd-input" {...invalid(props.errors[`items.${i}.answer`])} aria-label={`Antwort, ${name}`} placeholder="Antwort" rows={3} maxLength={3000} value={row.answer} onChange={(e) => ops.update(i, { answer: e.target.value })} />
									{err ? <p className="fd-error">{err}</p> : null}
								</div>
							);
						})}
					</div>
					<div className="fd-actions">
						<Button size="sm" icon="plus" disabled={v.items.length >= 100} onClick={() => ops.add({ group: v.items[v.items.length - 1]?.group ?? "", question: "", answer: "" })}>
							Frage hinzufügen
						</Button>
						{unanswered ? <span className="fd-help">{unanswered === 1 ? "Eine Frage hat" : `${unanswered} Fragen haben`} noch keine Antwort.</span> : null}
					</div>
				</Card>
				<Card title="Darstellung und Suchmaschinen">
					<div className="fd-fields">
						<Choice label={info("faq", "style").label} value={v.style} options={{ details: "Aufklappbar", dl: "Ausgeschrieben" }} onChange={(x) => props.set({ style: x })} />
						{v.style === "details" ? <ModuleToggle module="faq" field="open_first" checked={v.open_first} onChange={(x) => props.set({ open_first: x })} /> : null}
						<ModuleToggle module="faq" field="schema" checked={v.schema} onChange={(x) => props.set({ schema: x })} />
						{v.schema ? (
							<TextField
								id="fd-faq-target"
								label={info("faq", "schema_page").label}
								width="m"
								mono
								maxLength={300}
								hint="front, block oder ein Pfad wie /fragen."
								info={<p>{info("faq", "schema_page").help}</p>}
								value={v.schema_page}
								error={props.errors.schema_page}
								onChange={(x) => props.set({ schema_page: x })}
							/>
						) : null}
					</div>
				</Card>
		</MainAside>
	);
}

// ------------------------------------------------------------------ Infobanner

export function BannerPage(props: ModuleProps<"banner">) {
	const v = props.value;
	const now = useToday(props.timeZone);
	const snap = React.useMemo(() => buildSnapshot(props.data).content.banner, [props.data]);
	const length = [...v.text].length;
	return (
		<MainAside
			asideLabel="Vorschau"
			asideWidth="minmax(300px,2fr)"
			aside={
				<Card title="So sieht es aus" intro="Die Schrift übernimmt das Banner von deiner Website.">
					<style>{BANNER_CSS}</style>
					<div className="fd-pv-site">
					{snap && v.text.trim() ? (
						<div className={`undt-banner undt-banner--${snap.type}`} role="region" aria-label="Hinweis (Vorschau)">
							<div className="undt-banner__inner">
								<div className="undt-banner__text">
									{snap.text
										.trim()
										.split(/\n\s*\n/)
										.filter(Boolean)
										.map((p, n) => (
											<p key={n}>
												{p.split("\n").map((l, m) => (
													<React.Fragment key={m}>
														{m ? <br /> : null}
														{l}
													</React.Fragment>
												))}
											</p>
										))}
								</div>
								{snap.linkUrl ? (
									<a className="undt-banner__link" href={snap.linkUrl} target="_blank" rel="noreferrer noopener">
										{snap.linkText}
									</a>
								) : null}
								{snap.dismissible ? (
									<button type="button" className="undt-banner__close" aria-label="Hinweis schließen (Vorschau)" tabIndex={-1}>
										×
									</button>
								) : null}
							</div>
						</div>
					) : (
						<p className="fd-help" style={{ padding: 16 }}>
							Trag einen Text ein, dann siehst du hier das Banner.
						</p>
					)}
					<div className="fd-pv-site__page" aria-hidden />
					</div>
				</Card>
			}
		>
			<Card title="Banner">
				<Toggle checked={v.enabled} onChange={(x) => props.set({ enabled: x })} label={info("banner", "enabled").label} help={bannerState(v, props.data, now.date).text} />
			</Card>
			<Card title="Inhalt">
				<div className="fd-fields">
					<Choice label={info("banner", "type").label} value={v.type} options={BANNER_TYPES} onChange={(x) => props.set({ type: x })} />
					<TextField
						id="fd-banner-text"
						label={info("banner", "text").label}
						rows={2}
						maxLength={500}
						hint={`${length} / 140 Zeichen${length > 140 ? " · Kurz bleibt besser lesbar, gerade auf dem Handy." : ""}`}
						value={v.text}
						error={props.errors.text}
						onChange={(x) => props.set({ text: x })}
					/>
					<div className="fd-pair">
						<TextField id="fd-banner-lt" label={info("banner", "link_text").label} optional width="s" maxLength={80} placeholder="Mehr erfahren" value={v.link_text} error={props.errors.link_text} onChange={(x) => props.set({ link_text: x })} />
						<TextField id="fd-banner-lu" label={info("banner", "link_url").label} optional width="m" mono maxLength={500} placeholder="/kontakt" hint={info("banner", "link_url").help} value={v.link_url} error={props.errors.link_url} onChange={(x) => props.set({ link_url: x })} />
					</div>
					<div className="fd-pair">
						<TextField id="fd-banner-from" type="date" label={info("banner", "date_from").label} optional width="s" maxLength={10} value={v.date_from} error={props.errors.date_from} onChange={(x) => props.set({ date_from: x })} />
						<TextField id="fd-banner-to" type="date" label={info("banner", "date_to").label} optional width="s" maxLength={10} min={v.date_from || undefined} hint="Leer: bis du es ausschaltest." value={v.date_to} error={props.errors.date_to} onChange={(x) => props.set({ date_to: x })} />
					</div>
				</div>
			</Card>
			<Card title="Verhalten">
				<div className="fd-fields">
					<ModuleToggle module="banner" field="dismissible" checked={v.dismissible} onChange={(x) => props.set({ dismissible: x })} />
					<ModuleToggle module="banner" field="auto_output" checked={v.auto_output} onChange={(x) => props.set({ auto_output: x })} />
				</div>
			</Card>
		</MainAside>
	);
}

// ------------------------------------------------------------------ Suchmaschinen

const SCHEMA_OPTIONS = Object.entries(SCHEMA_TYPES).map(([value, label]) => ({ value, label }));

/** Art der Firma als Vorschlag aus der Berufsbezeichnung (etwa Zahnärztin → Zahnarztpraxis). */
function TypeSuggestion(props: { title: string; current: string; onApply: (type: string) => void }) {
	const type = schemaTypeFor(props.title);
	if (!type || type === props.current || !Object.hasOwn(SCHEMA_TYPES, type)) return null;
	return (
		<Button size="sm" className="fd-start" onClick={() => props.onApply(type)}>
			Vorschlag aus dem Beruf: {SCHEMA_TYPES[type]}
		</Button>
	);
}

export function SeoPage(props: ModuleProps<"seo">) {
	const v = props.value;
	const org = React.useMemo(() => buildSnapshot(props.data).org, [props.data]);
	const on = v.output_mode !== "never";
	const active = props.data.settings.modules;
	return (
		<MainAside
			asideLabel="Ausgabe"
			asideWidth="minmax(300px,2fr)"
			aside={
				<Card title="Ausgabe" intro="So steht es im Seitenkopf jeder Seite, auch mit ungespeicherten Angaben.">
					{org ? (
						<pre className="fd-json" tabIndex={0} aria-label="Strukturierte Daten">
							{JSON.stringify({ "@context": "https://schema.org", ...org }, null, 2)}
						</pre>
					) : (
						<p className="fd-help">Keine Ausgabe.</p>
					)}
				</Card>
			}
		>
			<Card title="Strukturierte Daten" intro="Google liest Name, Anschrift, Zeiten und Profile aus dem Seitenkopf (JSON-LD).">
				<div className="fd-fields">
					<Choice label={info("seo", "output_mode").label} value={on ? "always" : "never"} options={{ always: "Ausgeben", never: "Nicht ausgeben" }} onChange={(x) => props.set({ output_mode: x })} />
					{on ? (
						<>
							<Field
								id="fd-seo-type"
								label={info("seo", "schema_type").label}
								info={<p>{info("seo", "schema_type").help}</p>}
								error={props.errors.schema_type}
								width="m"
								after={<TypeSuggestion title={props.data.company.job_title ?? ""} current={v.schema_type} onApply={(x) => props.set({ schema_type: x })} />}
							>
								{(describedBy) => <Select id="fd-seo-type" describedBy={describedBy} value={v.schema_type} options={SCHEMA_OPTIONS} onChange={(x) => props.set({ schema_type: x })} />}
							</Field>
							<TextField id="fd-seo-price" label={info("seo", "price_range").label} optional width="xs" maxLength={20} hint={info("seo", "price_range").help} value={v.price_range} error={props.errors.price_range} onChange={(x) => props.set({ price_range: x })} />
							<TextField id="fd-seo-area" label={info("seo", "area_served").label} optional maxLength={200} hint={info("seo", "area_served").help} value={v.area_served} error={props.errors.area_served} onChange={(x) => props.set({ area_served: x })} />
							<div className="fd-pair">
								<TextField
									id="fd-seo-geo_lat"
									label={info("seo", "geo_lat").label}
									optional
									width="s"
									mono
									inputMode="decimal"
									maxLength={14}
									hint="Etwa 47.9312."
									info={<p>Mit Komma oder Punkt. In Google Maps per Rechtsklick auf den Ort.</p>}
									value={v.geo_lat}
									error={props.errors.geo_lat}
									onChange={(x) => props.set({ geo_lat: x })}
								/>
								<TextField id="fd-seo-geo_lng" label={info("seo", "geo_lng").label} optional width="s" mono inputMode="decimal" maxLength={14} hint="Etwa 12.6432." value={v.geo_lng} error={props.errors.geo_lng} onChange={(x) => props.set({ geo_lng: x })} />
							</div>
							<Toggle checked={v.with_hours} onChange={(x) => props.set({ with_hours: x })} label={info("seo", "with_hours").label} help={active.hours ? undefined : "Der Bereich Öffnungszeiten ist unter Einstellungen abgeschaltet."} />
							<Toggle
								checked={v.with_social}
								onChange={(x) => props.set({ with_social: x })}
								label={info("seo", "with_social").label}
								help={active.social ? "Als sameAs, damit Google die Profile der Firma zuordnet." : "Der Bereich Social Media ist unter Einstellungen abgeschaltet."}
							/>
						</>
					) : null}
				</div>
			</Card>
		</MainAside>
	);
}

// ------------------------------------------------------------------ Einstellungen

const moduleIcon = (k: ModuleKey) => PAGES.find((p) => p.module === k)!.icon;

export function SettingsPage(props: {
	value: Record<ModuleKey, boolean>;
	set: (k: ModuleKey, on: boolean) => void;
	roles: readonly EditorRole[];
	setRoles: (roles: EditorRole[]) => void;
}) {
	const toggleRole = (r: EditorRole, on: boolean) => props.setRoles(EDITOR_ROLE_KEYS.filter((k) => (k === r ? on : props.roles.includes(k))));
	const count = MODULE_KEYS.filter((k) => props.value[k]).length;
	return (
		<>
			<Card flush className="fd-flush" title="Bereiche" intro="Abgeschaltet verschwinden sie aus dem Menü und von der Website. Die Angaben bleiben." actions={<span className="fd-sum">{`${count} von ${MODULE_KEYS.length} eingeschaltet`}</span>}>
				<ul className="eda-rows">
					{MODULE_KEYS.map((k) => (
						<ListRow
							key={k}
							icon={moduleIcon(k)}
							title={MODULES[k].label}
							sub={`${MODULES[k].desc}${MODULES[k].editor ? "" : " · nur Administratoren"}`}
							badges={<Switch checked={props.value[k]} onChange={(x) => props.set(k, x)} label={MODULES[k].label} />}
						/>
					))}
				</ul>
			</Card>
			<Card
				flush
				className="fd-flush"
				title="Wer darf die Angaben pflegen?"
				intro="Etwa deine Kundin oder ein Mitarbeiter, ohne Zugriff auf die Technik."
				infoLabel="Mehr zu den Rollen"
				info={
					<>
						<p>
							Diese Rollen sehen nur Übersicht, Firma (Kontaktangaben), Öffnungszeiten, Social Media und Infobanner, dazu Preise und FAQ, wenn sie eingeschaltet sind.
						</p>
						<p>Kopier-Buttons, Rechtsform, Einbinden, Suchmaschinen, Sichern und Einstellungen bleiben Administratoren vorbehalten.</p>
						<p>Mitarbeitende und Abonnenten stehen nicht zur Wahl, weil Gespeichertes sofort auf der Website erscheint.</p>
					</>
				}
				actions={<span className="fd-sum">{["Administratoren", ...EDITOR_ROLE_KEYS.filter((r) => props.roles.includes(r)).map((r) => EDITOR_ROLES[r].label)].join(", ")}</span>}
			>
				<ul className="eda-rows">
					<ListRow icon="users" title="Administratoren" sub="Immer, mit allen Rechten" badges={<Switch checked disabled onChange={() => undefined} label="Administratoren" />} />
					{EDITOR_ROLE_KEYS.map((r) => (
						<ListRow
							key={r}
							icon="users"
							title={EDITOR_ROLES[r].label}
							sub={r === "author" ? "Veröffentlichen sonst nur eigene Beiträge" : undefined}
							badges={<Switch checked={props.roles.includes(r)} onChange={(on) => toggleRole(r, on)} label={EDITOR_ROLES[r].label} />}
						/>
					))}
				</ul>
			</Card>
		</>
	);
}
