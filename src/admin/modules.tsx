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
import { Section, Select, Toggle } from "./fields";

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

/** Feldzeile wie auf der Seite Firma: Bezeichnung links, Eingabe rechts. */
function FRow(props: { label: string; htmlFor?: string; optional?: boolean; basis?: string; help?: React.ReactNode; error?: string; children: React.ReactNode }) {
	return (
		<div className="fd-frow">
			<div className="fd-frow__label">
				{props.htmlFor ? (
					<label className="fd-frow__title" htmlFor={props.htmlFor}>
						{props.label} {props.optional ? <span className="fd-frow__optional">optional</span> : null}
					</label>
				) : (
					<span className="fd-frow__title">{props.label}</span>
				)}
				{props.basis ? <span className="fd-basis">{props.basis}</span> : null}
			</div>
			<div className="fd-frow__input">
				{props.children}
				{props.error ? <p className="fd-error">{props.error}</p> : props.help ? <p className="fd-help">{props.help}</p> : null}
			</div>
		</div>
	);
}

function Seg<T extends string>(props: { value: T; options: Record<T, string>; onChange: (v: T) => void; label: string }) {
	return (
		<div className="fd-seg" role="radiogroup" aria-label={props.label}>
			{(Object.keys(props.options) as T[]).map((k) => (
				<button key={k} type="button" role="radio" aria-checked={props.value === k} className={props.value === k ? "is-active" : undefined} onClick={() => props.onChange(k)}>
					{props.options[k]}
				</button>
			))}
		</div>
	);
}

/** Werkzeuge einer Listenzeile: hoch, runter, entfernen. */
function RowTools(props: { index: number; count: number; label: string; onMove: (from: number, to: number) => void; onRemove: () => void }) {
	const { index: i, count } = props;
	return (
		<div className="fd-rep__tools">
			<button type="button" className="fd-btn fd-btn--ghost fd-btn--icon" disabled={i === 0} aria-label={`${props.label} nach oben`} title="Nach oben" onClick={() => props.onMove(i, i - 1)}>
				↑
			</button>
			<button type="button" className="fd-btn fd-btn--ghost fd-btn--icon" disabled={i === count - 1} aria-label={`${props.label} nach unten`} title="Nach unten" onClick={() => props.onMove(i, i + 1)}>
				↓
			</button>
			<button type="button" className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--danger" aria-label={`${props.label} entfernen`} title="Entfernen" onClick={props.onRemove}>
				×
			</button>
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

// ------------------------------------------------------------------ Öffnungszeiten

const slotAt = (day: DayHours | undefined, i: number): Slot => day?.slots[i] ?? EMPTY_SLOT;

export function HoursPage(props: ModuleProps<"hours"> & { onGoCompany: () => void }) {
	const v = props.value;
	const now = useToday(props.timeZone);
	const labels = dayLabels("de");
	const [second, setSecond] = React.useState<Set<DayKey>>(() => new Set(DAY_KEYS.filter((d) => slotAt(v.days[d], 1).from || slotAt(v.days[d], 1).to)));
	const [notice, setNotice] = React.useState("");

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
	const openNow = isOpenAt(checked.days, checked.special, now.date, now.time);
	const todayLabel = labels[DAY_KEYS[(new Date(`${now.date}T12:00:00Z`).getUTCDay() + 6) % 7]!].long;
	const suffix = checked.suffix.trim();

	return (
		<>
			<div className="fd-card fd-today" role="status">
				<span className={`fd-dot${openNow ? " fd-dot--open" : ""}`} aria-hidden />
				<div>
					<strong>{openNow ? "Jetzt geöffnet" : "Jetzt geschlossen"}</strong>
					<span className="fd-help">
						Heute, {todayLabel}: {today.closed || !today.slots.length ? checked.closed_label || "geschlossen" : today.slots.map((s) => slotText(s, suffix)).join(", ")}
						{today.special ? ` · Sondertermin${today.note ? `: ${today.note}` : ""}` : ""} · Zeitzone {props.timeZone}
					</span>
				</div>
			</div>
			<div className="fd-mgrid">
				<Section title="Reguläre Zeiten" intro={info("hours", "days").help}>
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
															<TimeInput label={`${labels[d].long}${i ? ", zweites Zeitfenster" : ""} von`} value={slotAt(day, i).from} onChange={(x) => setSlot(d, i, "from", x)} />
															<span aria-hidden>–</span>
															<TimeInput label={`${labels[d].long}${i ? ", zweites Zeitfenster" : ""} bis`} value={slotAt(day, i).to} onChange={(x) => setSlot(d, i, "to", x)} />
															{i === 1 ? (
																<button type="button" className="fd-btn fd-btn--ghost fd-btn--icon" aria-label={`Zweites Zeitfenster am ${labels[d].long} entfernen`} title="Zweites Zeitfenster entfernen" onClick={() => removeSecond(d)}>
																	×
																</button>
															) : null}
														</div>
													),
												)
											: null}
										{open && !showSecond ? (
											<button type="button" className="fd-linkbtn" onClick={() => setSecond((s) => new Set(s).add(d))}>
												+ Pause
											</button>
										) : null}
										{props.errors[`days.${d}.slots.0`] || props.errors[`days.${d}.slots.1`] ? (
											<p className="fd-error fd-day__error">{props.errors[`days.${d}.slots.0`] ?? props.errors[`days.${d}.slots.1`]}</p>
										) : null}
									</div>
								</div>
							);
						})}
					</div>
					<div className="fd-card__foot">
						<button type="button" className="fd-btn fd-btn--sm" onClick={copyMonday}>
							Montag auf Dienstag bis Freitag übertragen
						</button>
					</div>
					<div className="fd-field" style={{ marginTop: 16 }}>
						<label className="fd-label" htmlFor="fd-hours-note">
							{info("hours", "note").label} <span className="fd-frow__optional">optional</span>
						</label>
						<textarea
							id="fd-hours-note"
							className="fd-input"
							rows={2}
							maxLength={1000}
							placeholder="Etwa: Termine auch außerhalb der Zeiten nach Vereinbarung"
							value={v.note}
							onChange={(e) => props.set({ note: e.target.value })}
						/>
						{props.errors.note ? <p className="fd-error">{props.errors.note}</p> : null}
					</div>
				</Section>
				<aside className="fd-card fd-side">
					<h3>So sieht es aus</h3>
					<div className="fd-preview" style={{ marginTop: 12 }}>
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
					</div>
					<p className="fd-help" style={{ marginTop: 10 }}>
						Tage mit gleichen Zeiten werden zusammengefasst. Auf der Website übernimmt die Liste Schrift und Farben der Seite.
					</p>
				</aside>
			</div>

			<Section title="Feiertage und Urlaub" intro="Haben an diesem Tag Vorrang vor den regulären Zeiten. Ohne Uhrzeiten gilt der Tag als geschlossen.">
				<div className="fd-rep">
					{special.length === 0 ? <p className="fd-empty">Noch keine Termine.</p> : null}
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
									aria-invalid={err("date") ? true : undefined}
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
											<TimeInput label={`${name} bis`} value={row.to} onChange={(x) => ops.update(i, { to: x })} />
										</>
									)}
								</div>
								<input
									className="fd-input"
									aria-label={`Hinweis, ${name}`}
									placeholder="Hinweis, etwa Heiligabend"
									maxLength={120}
									value={row.note}
									onChange={(e) => ops.update(i, { note: e.target.value })}
								/>
								<div className="fd-rep__tools">
									{isPast ? <span className="fd-chip">vergangen</span> : null}
									<button type="button" className="fd-btn fd-btn--ghost fd-btn--icon fd-btn--danger" aria-label={`${name} entfernen`} title="Entfernen" onClick={() => ops.remove(i)}>
										×
									</button>
								</div>
								{err("date") || err("to") || err("note") ? <p className="fd-error fd-rep__error">{err("date") ?? err("to") ?? err("note")}</p> : null}
							</div>
						);
					})}
				</div>
				<div className="fd-card__foot">
					<button
						type="button"
						className="fd-btn fd-btn--sm"
						disabled={special.length >= 100}
						onClick={() => (ops.add({ date: "", closed: true, from: "", to: "", note: "" }), setNotice(""))}
					>
						+ Termin hinzufügen
					</button>
					{stateLabel ? (
						<button type="button" className="fd-btn fd-btn--sm" disabled={!missingHolidays.length || special.length >= 100} title={missingHolidays.length ? undefined : "Alle Feiertage stehen schon in der Liste."} onClick={addHolidays}>
							Feiertage in {stateLabel} eintragen
						</button>
					) : null}
					{past ? (
						<button type="button" className="fd-btn fd-btn--sm fd-btn--ghost" onClick={() => props.set({ special: special.filter((s) => !s.date || s.date >= now.date) })}>
							Vergangene entfernen ({past})
						</button>
					) : null}
					{notice ? (
						<span className="fd-help" role="status">
							{notice}
						</span>
					) : null}
				</div>
				<p className="fd-help" style={{ marginTop: 10 }}>
					Vergangene Termine erscheinen nicht mehr auf der Website.{" "}
					{stateLabel ? (
						"Eingetragen werden die Feiertage der nächsten zwölf Monate, die im ganzen Land gelten; Feiertage einzelner Gemeinden trägst du selbst ein."
					) : (
						<>
							Trägst du unter{" "}
							<button type="button" className="fd-linkbtn" style={{ padding: 0 }} onClick={props.onGoCompany}>
								Firma
							</button>{" "}
							das Bundesland ein, kannst du die Feiertage mit einem Klick übernehmen.
						</>
					)}
				</p>
			</Section>

			<section className="fd-card">
				<details className="fd-more" style={{ borderTop: 0, marginTop: 0, paddingTop: 0 }}>
					<summary>Darstellung · „Uhr“, „geschlossen“, Sprache</summary>
					<div className="fd-more__body fd-rows">
						<FRow label={info("hours", "suffix").label} htmlFor="fd-hours-suffix" error={props.errors.suffix}>
							<input id="fd-hours-suffix" className="fd-input" style={{ maxWidth: 160 }} maxLength={20} value={v.suffix} onChange={(e) => props.set({ suffix: e.target.value })} />
						</FRow>
						<FRow label={info("hours", "closed_label").label} htmlFor="fd-hours-closed" error={props.errors.closed_label}>
							<input id="fd-hours-closed" className="fd-input" style={{ maxWidth: 240 }} maxLength={40} value={v.closed_label} onChange={(e) => props.set({ closed_label: e.target.value })} />
						</FRow>
						<FRow label={info("hours", "day_language").label} htmlFor="fd-hours-lang" help={info("hours", "day_language").help}>
							<Select
								id="fd-hours-lang"
								value={v.day_language}
								options={[
									{ value: "de", label: "Immer Deutsch" },
									{ value: "site", label: "Sprache der Website" },
								]}
								onChange={(x) => props.set({ day_language: x })}
							/>
						</FRow>
					</div>
				</details>
			</section>
		</>
	);
}

function TimeInput(props: { label: string; value: string; onChange: (v: string) => void }) {
	return <input type="time" className="fd-input fd-time" aria-label={props.label} value={props.value} onChange={(e) => props.onChange(e.target.value)} />;
}

function UpcomingSpecial(props: { rows: { date: string; label: string; closed: boolean; time: string; note: string }[]; today: string; closedLabel: string }) {
	const rows = props.rows.filter((r) => r.date >= props.today).slice(0, 6);
	if (!rows.length) return null;
	return (
		<>
			<h4 style={{ margin: "14px 0 6px" }}>Abweichende Zeiten</h4>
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
		<div className="fd-mgrid">
			<div className="fd-stack">
				<Section title="Positionen" intro={info("prices", "items").help}>
					<div className="fd-rep">
						{v.items.length === 0 ? <p className="fd-empty">Noch keine Positionen.</p> : null}
						{v.items.map((row, i) => {
							const name = row.label || `Position ${i + 1}`;
							const err = props.errors[`items.${i}.label`] ?? props.errors[`items.${i}.price`] ?? props.errors[`items.${i}.group`] ?? props.errors[`items.${i}.note`];
							return (
								<div key={i} className="fd-rep__row fd-price">
									<input className="fd-input" aria-label={`Gruppe, ${name}`} placeholder="Gruppe (optional)" maxLength={100} value={row.group} onChange={(e) => ops.update(i, { group: e.target.value })} />
									<input className="fd-input" aria-label={`Leistung, Position ${i + 1}`} placeholder="Leistung" maxLength={200} value={row.label} onChange={(e) => ops.update(i, { label: e.target.value })} />
									<input className="fd-input" aria-label={`Preis, ${name}`} placeholder="Preis, etwa ab 80 €" maxLength={60} value={row.price} onChange={(e) => ops.update(i, { price: e.target.value })} />
									<input className="fd-input fd-price__note" aria-label={`Hinweis, ${name}`} placeholder="Hinweis (optional), etwa pro Stunde" maxLength={200} value={row.note} onChange={(e) => ops.update(i, { note: e.target.value })} />
									<RowTools index={i} count={v.items.length} label={name} onMove={ops.move} onRemove={() => ops.remove(i)} />
									{err ? <p className="fd-error fd-rep__error">{err}</p> : null}
								</div>
							);
						})}
					</div>
					<div className="fd-card__foot">
						<button type="button" className="fd-btn fd-btn--sm" disabled={v.items.length >= 200} onClick={() => ops.add({ group: v.items[v.items.length - 1]?.group ?? "", label: "", price: "", note: "" })}>
							+ Position hinzufügen
						</button>
					</div>
				</Section>
				<Section title="Texte">
					<div className="fd-rows">
						<FRow label={info("prices", "intro").label} htmlFor="fd-prices-intro" optional error={props.errors.intro}>
							<textarea id="fd-prices-intro" className="fd-input" rows={3} maxLength={2000} value={v.intro} onChange={(e) => props.set({ intro: e.target.value })} />
						</FRow>
						<FRow label="Umsatzsteuer" basis={info("prices", "vat_note").basis}>
							<Toggle checked={v.vat_note} onChange={(x) => props.set({ vat_note: x })} label={info("prices", "vat_note").label} help={info("prices", "vat_note").help} />
						</FRow>
						{v.vat_note ? (
							<FRow label={info("prices", "footnote").label} htmlFor="fd-prices-foot" optional help={fallback ? `Leer gilt: ${fallback}` : "Unter Firma › Steuer ist noch nichts eingetragen."} error={props.errors.footnote}>
								<textarea id="fd-prices-foot" className="fd-input" rows={2} maxLength={1000} placeholder={fallback} value={v.footnote} onChange={(e) => props.set({ footnote: e.target.value })} />
							</FRow>
						) : null}
					</div>
				</Section>
			</div>
			<aside className="fd-card fd-side">
				<h3>So sieht es aus</h3>
				<div className="fd-preview" style={{ marginTop: 12 }}>
					{snap ? (
						<>
							{snap.intro ? <p>{snap.intro}</p> : null}
							{snap.groups.map((g) => (
								<React.Fragment key={g.name || "-"}>
									{g.name ? <h4 style={{ margin: "12px 0 4px" }}>{g.name}</h4> : null}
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
				</div>
			</aside>
		</div>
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
		<div className="fd-mgrid">
			<div className="fd-stack">
				<Section title="Profile" intro={info("social", "items").help}>
					<div className="fd-rep">
						{v.items.length === 0 ? <p className="fd-empty">Noch keine Profile.</p> : null}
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
										aria-invalid={props.errors[`items.${i}.url`] ? true : undefined}
										placeholder="https://www.instagram.com/…"
										spellCheck={false}
										maxLength={500}
										value={row.url}
										onChange={(e) => setUrl(i, e.target.value)}
									/>
									<Select label={`Plattform, ${name}`} value={row.platform} options={PLATFORM_OPTIONS} onChange={(x) => ops.update(i, { platform: x })} />
									<input className="fd-input" aria-label={`Bezeichnung, ${name}`} placeholder={PLATFORMS[row.platform] ?? "Bezeichnung"} maxLength={80} value={row.label} onChange={(e) => ops.update(i, { label: e.target.value })} />
									<RowTools index={i} count={v.items.length} label={name} onMove={ops.move} onRemove={() => ops.remove(i)} />
									{err ? <p className="fd-error fd-rep__error">{err}</p> : null}
								</div>
							);
						})}
					</div>
					<div className="fd-card__foot">
						<button type="button" className="fd-btn fd-btn--sm" disabled={v.items.length >= 30} onClick={() => ops.add({ platform: "other", label: "", url: "" })}>
							+ Profil hinzufügen
						</button>
					</div>
				</Section>
				<Section title="Darstellung">
					<div className="fd-rows">
						<FRow label={info("social", "layout").label}>
							<Seg label={info("social", "layout").label} value={v.layout} options={{ list: "Untereinander", row: "Nebeneinander" }} onChange={(x) => props.set({ layout: x })} />
						</FRow>
						<FRow label="Links">
							<div className="fd-stack">
								<Toggle checked={v.rel_me} onChange={(x) => props.set({ rel_me: x })} label={info("social", "rel_me").label} help={info("social", "rel_me").help} />
								<Toggle checked={v.new_tab} onChange={(x) => props.set({ new_tab: x })} label={info("social", "new_tab").label} help={info("social", "new_tab").help} />
								{v.new_tab && (!v.show_icons || v.show_labels) ? <Toggle checked={v.new_tab_icon} onChange={(x) => props.set({ new_tab_icon: x })} label={info("social", "new_tab_icon").label} help={info("social", "new_tab_icon").help} /> : null}
								<Toggle checked={v.show_icons} onChange={(x) => props.set({ show_icons: x })} label={info("social", "show_icons").label} help={info("social", "show_icons").help} />
								{v.show_icons ? <Toggle checked={v.show_labels} onChange={(x) => props.set({ show_labels: x })} label={info("social", "show_labels").label} help={info("social", "show_labels").help} /> : null}
							</div>
						</FRow>
					</div>
				</Section>
			</div>
			<aside className="fd-card fd-side">
				<h3>So sieht es aus</h3>
				<div className="fd-preview" style={{ marginTop: 12 }}>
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
				</div>
			</aside>
		</div>
	);
}

// ------------------------------------------------------------------ FAQ

export function FaqPage(props: ModuleProps<"faq">) {
	const v = props.value;
	const ops = listOps(v.items, (items) => props.set({ items }));
	const snap = React.useMemo(() => buildSnapshot(props.data).content.faq, [props.data]);
	const unanswered = v.items.filter((i) => i.question.trim() && !i.answer.trim()).length;
	return (
		<div className="fd-mgrid">
			<div className="fd-stack">
				<Section title="Fragen" intro={info("faq", "items").help}>
					<div className="fd-rep">
						{v.items.length === 0 ? <p className="fd-empty">Noch keine Fragen.</p> : null}
						{v.items.map((row, i) => {
							const name = row.question || `Frage ${i + 1}`;
							const err = props.errors[`items.${i}.question`] ?? props.errors[`items.${i}.answer`] ?? props.errors[`items.${i}.group`];
							return (
								<div key={i} className="fd-rep__row fd-faq">
									<div className="fd-faq__head">
										<input className="fd-input" aria-label={`Frage ${i + 1}`} placeholder="Frage" maxLength={300} value={row.question} onChange={(e) => ops.update(i, { question: e.target.value })} />
										<input className="fd-input" aria-label={`Gruppe, ${name}`} placeholder="Gruppe (optional)" maxLength={100} value={row.group} onChange={(e) => ops.update(i, { group: e.target.value })} />
										<RowTools index={i} count={v.items.length} label={name} onMove={ops.move} onRemove={() => ops.remove(i)} />
									</div>
									<textarea className="fd-input" aria-label={`Antwort, ${name}`} placeholder="Antwort" rows={3} maxLength={3000} value={row.answer} onChange={(e) => ops.update(i, { answer: e.target.value })} />
									{err ? <p className="fd-error">{err}</p> : null}
								</div>
							);
						})}
					</div>
					<div className="fd-card__foot">
						<button type="button" className="fd-btn fd-btn--sm" disabled={v.items.length >= 100} onClick={() => ops.add({ group: v.items[v.items.length - 1]?.group ?? "", question: "", answer: "" })}>
							+ Frage hinzufügen
						</button>
						{unanswered ? <span className="fd-help">{unanswered === 1 ? "Eine Frage hat" : `${unanswered} Fragen haben`} noch keine Antwort.</span> : null}
					</div>
				</Section>
				<Section title="Darstellung und Suchmaschinen">
					<div className="fd-rows">
						<FRow label={info("faq", "style").label}>
							<Seg label={info("faq", "style").label} value={v.style} options={{ details: "Aufklappbar", dl: "Ausgeschrieben" }} onChange={(x) => props.set({ style: x })} />
						</FRow>
						{v.style === "details" ? (
							<FRow label="Aufklappen">
								<Toggle checked={v.open_first} onChange={(x) => props.set({ open_first: x })} label={info("faq", "open_first").label} />
							</FRow>
						) : null}
						<FRow label="Google">
							<Toggle checked={v.schema} onChange={(x) => props.set({ schema: x })} label={info("faq", "schema").label} help={info("faq", "schema").help} />
						</FRow>
						{v.schema ? (
							<FRow label={info("faq", "schema_page").label} htmlFor="fd-faq-target" help={info("faq", "schema_page").help} error={props.errors.schema_page}>
								<input id="fd-faq-target" className="fd-input fd-mono" style={{ maxWidth: 260 }} spellCheck={false} maxLength={300} value={v.schema_page} onChange={(e) => props.set({ schema_page: e.target.value })} />
							</FRow>
						) : null}
					</div>
				</Section>
			</div>
			<aside className="fd-card fd-side">
				<h3>So sieht es aus</h3>
				<div className="fd-preview fd-pv-faq" style={{ marginTop: 12 }}>
					{snap ? (
						snap.groups.map((g) => (
							<React.Fragment key={g.name || "-"}>
								{g.name ? <h4 style={{ margin: "12px 0 4px" }}>{g.name}</h4> : null}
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
				</div>
			</aside>
		</div>
	);
}

// ------------------------------------------------------------------ Infobanner

export function BannerPage(props: ModuleProps<"banner">) {
	const v = props.value;
	const now = useToday(props.timeZone);
	const snap = React.useMemo(() => buildSnapshot(props.data).content.banner, [props.data]);
	const length = [...v.text].length;
	let status: string;
	if (!v.enabled) status = "Aus. Die Angaben bleiben gespeichert.";
	else if (!v.text.trim()) status = "Ohne Text erscheint kein Banner.";
	else if (snap) {
		const phase = bannerPhase(snap, now.date);
		const where = snap.auto ? "am Seitenanfang" : "dort, wo der Baustein „Infobanner“ steht";
		status =
			phase === "ended"
				? `Abgelaufen am ${dateLabel(snap.to, "de")}. Auf der Website erscheint nichts mehr.`
				: phase === "before"
					? `Erscheint ab ${dateLabel(snap.from, "de")} ${where}.`
					: `Wird angezeigt ${where}${snap.to ? `, bis einschließlich ${dateLabel(snap.to, "de")}` : ""}.`;
	} else status = "Bitte prüfe die markierten Angaben.";

	return (
		<>
			<div className="fd-card fd-today" role="status">
				<span className={`fd-dot${v.enabled && snap && bannerPhase(snap, now.date) === "active" ? " fd-dot--open" : ""}`} aria-hidden />
				<div>
					<Toggle checked={v.enabled} onChange={(x) => props.set({ enabled: x })} label={info("banner", "enabled").label} help={status} />
				</div>
			</div>
			<Section title="Vorschau">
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
				<p className="fd-help" style={{ marginTop: 8 }}>
					Vorschau. Die Schrift übernimmt das Banner von deiner Website.
				</p>
			</Section>
			<Section title="Inhalt">
				<div className="fd-rows">
					<FRow label={info("banner", "type").label}>
						<Seg label={info("banner", "type").label} value={v.type} options={BANNER_TYPES} onChange={(x) => props.set({ type: x })} />
					</FRow>
					<FRow
						label={info("banner", "text").label}
						htmlFor="fd-banner-text"
						error={props.errors.text}
						help={
							<span id="fd-banner-count">
								{length} / 140 Zeichen{length > 140 ? " · Kurz bleibt besser lesbar, gerade auf dem Handy." : ""}
							</span>
						}
					>
						<textarea id="fd-banner-text" className="fd-input" rows={2} maxLength={500} aria-describedby="fd-banner-count" value={v.text} onChange={(e) => props.set({ text: e.target.value })} />
					</FRow>
					<FRow label="Link" optional>
						<div className="fd-frow__inputs">
							<div className="fd-frow__input">
								<label className="fd-frow__sub" htmlFor="fd-banner-lt">
									{info("banner", "link_text").label}
								</label>
								<input id="fd-banner-lt" className="fd-input" maxLength={80} placeholder="Mehr erfahren" value={v.link_text} onChange={(e) => props.set({ link_text: e.target.value })} />
							</div>
							<div className="fd-frow__input">
								<label className="fd-frow__sub" htmlFor="fd-banner-lu">
									{info("banner", "link_url").label}
								</label>
								<input
									id="fd-banner-lu"
									className="fd-input"
									spellCheck={false}
									maxLength={500}
									placeholder="/kontakt"
									aria-invalid={props.errors.link_url ? true : undefined}
									value={v.link_url}
									onChange={(e) => props.set({ link_url: e.target.value })}
								/>
								{props.errors.link_url ? <p className="fd-error">{props.errors.link_url}</p> : <p className="fd-help">{info("banner", "link_url").help}</p>}
							</div>
						</div>
					</FRow>
					<FRow label="Zeitraum" optional>
						<div className="fd-frow__inputs">
							<div className="fd-frow__input">
								<label className="fd-frow__sub" htmlFor="fd-banner-from">
									{info("banner", "date_from").label}
								</label>
								<input id="fd-banner-from" type="date" className="fd-input fd-date" value={v.date_from} onChange={(e) => props.set({ date_from: e.target.value })} />
								{props.errors.date_from ? <p className="fd-error">{props.errors.date_from}</p> : null}
							</div>
							<div className="fd-frow__input">
								<label className="fd-frow__sub" htmlFor="fd-banner-to">
									{info("banner", "date_to").label}
								</label>
								<input id="fd-banner-to" type="date" className="fd-input fd-date" min={v.date_from || undefined} value={v.date_to} onChange={(e) => props.set({ date_to: e.target.value })} />
								{props.errors.date_to ? <p className="fd-error">{props.errors.date_to}</p> : <p className="fd-help">{info("banner", "date_to").help}</p>}
							</div>
						</div>
					</FRow>
					<FRow label="Verhalten">
						<div className="fd-stack">
							<Toggle checked={v.dismissible} onChange={(x) => props.set({ dismissible: x })} label={info("banner", "dismissible").label} help={info("banner", "dismissible").help} />
							<Toggle checked={v.auto_output} onChange={(x) => props.set({ auto_output: x })} label={info("banner", "auto_output").label} help={info("banner", "auto_output").help} />
						</div>
					</FRow>
				</div>
			</Section>
		</>
	);
}

// ------------------------------------------------------------------ Suchmaschinen

const SCHEMA_OPTIONS = Object.entries(SCHEMA_TYPES).map(([value, label]) => ({ value, label }));

/** Art der Firma als Vorschlag aus der Berufsbezeichnung (etwa Zahnärztin → Zahnarztpraxis). */
function TypeSuggestion(props: { title: string; current: string; onApply: (type: string) => void }) {
	const type = schemaTypeFor(props.title);
	if (!type || type === props.current || !Object.hasOwn(SCHEMA_TYPES, type)) return null;
	return (
		<button type="button" className="fd-suggest" onClick={() => props.onApply(type)}>
			Vorschlag aus dem Beruf: {SCHEMA_TYPES[type]}
		</button>
	);
}

export function SeoPage(props: ModuleProps<"seo">) {
	const v = props.value;
	const org = React.useMemo(() => buildSnapshot(props.data).org, [props.data]);
	const on = v.output_mode !== "never";
	const active = props.data.settings.modules;
	return (
		<div className="fd-mgrid">
			<Section title="Strukturierte Daten" intro="Google liest Name, Anschrift, Kontakt, Öffnungszeiten und Profile aus einem JSON-LD-Block im Seitenkopf.">
				<div className="fd-rows">
					<FRow label={info("seo", "output_mode").label}>
						<Seg label={info("seo", "output_mode").label} value={on ? "always" : "never"} options={{ always: "Ausgeben", never: "Nicht ausgeben" }} onChange={(x) => props.set({ output_mode: x })} />
					</FRow>
					{on ? (
						<>
							<FRow label={info("seo", "schema_type").label} htmlFor="fd-seo-type" help={info("seo", "schema_type").help} error={props.errors.schema_type}>
								<Select id="fd-seo-type" value={v.schema_type} options={SCHEMA_OPTIONS} onChange={(x) => props.set({ schema_type: x })} />
								<TypeSuggestion title={props.data.company.job_title ?? ""} current={v.schema_type} onApply={(x) => props.set({ schema_type: x })} />
							</FRow>
							<FRow label={info("seo", "price_range").label} htmlFor="fd-seo-price" optional help={info("seo", "price_range").help} error={props.errors.price_range}>
								<input id="fd-seo-price" className="fd-input" style={{ maxWidth: 140 }} maxLength={20} value={v.price_range} onChange={(e) => props.set({ price_range: e.target.value })} />
							</FRow>
							<FRow label={info("seo", "area_served").label} htmlFor="fd-seo-area" optional help={info("seo", "area_served").help} error={props.errors.area_served}>
								<input id="fd-seo-area" className="fd-input" maxLength={200} value={v.area_served} onChange={(e) => props.set({ area_served: e.target.value })} />
							</FRow>
							<FRow label="Koordinaten" optional help="Mit Komma oder Punkt, etwa 47.9312. In Google Maps per Rechtsklick auf den Ort.">
								<div className="fd-frow__inputs">
									{(["geo_lat", "geo_lng"] as const).map((k) => (
										<div key={k} className="fd-frow__input">
											<label className="fd-frow__sub" htmlFor={`fd-seo-${k}`}>
												{info("seo", k).label}
											</label>
											<input
												id={`fd-seo-${k}`}
												className="fd-input fd-mono"
												inputMode="decimal"
												maxLength={14}
												aria-invalid={props.errors[k] ? true : undefined}
												value={v[k]}
												onChange={(e) => props.set({ [k]: e.target.value } as Partial<Modules["seo"]>)}
											/>
											{props.errors[k] ? <p className="fd-error">{props.errors[k]}</p> : null}
										</div>
									))}
								</div>
							</FRow>
							<FRow label="Mit ausgeben">
								<div className="fd-stack">
									<Toggle
										checked={v.with_hours}
										onChange={(x) => props.set({ with_hours: x })}
										label={info("seo", "with_hours").label}
										help={active.hours ? undefined : "Der Bereich Öffnungszeiten ist unter Einstellungen abgeschaltet."}
									/>
									<Toggle
										checked={v.with_social}
										onChange={(x) => props.set({ with_social: x })}
										label={info("seo", "with_social").label}
										help={active.social ? "Als sameAs, damit Google die Profile der Firma zuordnet." : "Der Bereich Social Media ist unter Einstellungen abgeschaltet."}
									/>
								</div>
							</FRow>
						</>
					) : null}
				</div>
			</Section>
			<aside className="fd-card fd-side">
				<h3>Ausgabe</h3>
				<p className="fd-help" style={{ margin: "4px 0 10px" }}>
					So steht es im Seitenkopf jeder Seite (mit gespeicherten und ungespeicherten Angaben).
				</p>
				{org ? <pre className="fd-json">{JSON.stringify({ "@context": "https://schema.org", ...org }, null, 2)}</pre> : <p className="fd-help">Keine Ausgabe.</p>}
			</aside>
		</div>
	);
}

// ------------------------------------------------------------------ Einstellungen

export function SettingsPage(props: {
	value: Record<ModuleKey, boolean>;
	set: (k: ModuleKey, on: boolean) => void;
	roles: readonly EditorRole[];
	setRoles: (roles: EditorRole[]) => void;
}) {
	const toggleRole = (r: EditorRole, on: boolean) => props.setRoles(EDITOR_ROLE_KEYS.filter((k) => (k === r ? on : props.roles.includes(k))));
	return (
		<>
		<Section title="Bereiche" intro="Abgeschaltete Bereiche verschwinden aus dem Menü und von der Website. Die Angaben bleiben erhalten und sind beim Einschalten wieder da.">
			<div className="fd-stack">
				{MODULE_KEYS.map((k) => (
					<div key={k} className="fd-toggle--boxed">
						<Toggle
							checked={props.value[k]}
							onChange={(x) => props.set(k, x)}
							label={MODULES[k].label}
							help={
								<>
									{MODULES[k].desc}
									{MODULES[k].editor ? " · auch für freigegebene Rollen" : " · nur Administratoren"}
								</>
							}
						/>
					</div>
				))}
			</div>
		</Section>
		<Section title="Wer darf die Angaben pflegen?" intro="Etwa deine Kundin oder ein Mitarbeiter, ohne Zugriff auf die Technik.">
			<div className="fd-stack">
				<div className="fd-toggle--boxed">
					<Toggle checked disabled onChange={() => undefined} label="Administratoren" help="Immer, mit allen Rechten" />
				</div>
				{EDITOR_ROLE_KEYS.map((r) => (
					<div key={r} className="fd-toggle--boxed">
						<Toggle
							checked={props.roles.includes(r)}
							onChange={(on) => toggleRole(r, on)}
							label={EDITOR_ROLES[r].label}
							help={r === "author" ? "Autoren veröffentlichen sonst nur eigene Beiträge." : undefined}
						/>
					</div>
				))}
			</div>
			<p className="fd-help">
				Diese Rollen sehen nur Übersicht, Firma (Kontaktangaben), Öffnungszeiten, Social Media und Infobanner, dazu Preise und FAQ, wenn sie
				eingeschaltet sind. Kopierknöpfe, Rechtsform, Einbinden, Suchmaschinen, Sichern und Einstellungen bleiben Administratoren vorbehalten.
				Mitarbeitende und Abonnenten stehen nicht zur Wahl, weil Gespeichertes sofort auf der Website erscheint.
			</p>
		</Section>
		</>
	);
}
