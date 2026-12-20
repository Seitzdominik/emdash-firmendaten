/**
 * Firmendaten – Admin-Seite. Rahmen wie im Design-System: Entwurf lokal bearbeiten, „Speichern“ mit Revision.
 *
 * Rechte: Die Seite fragt beim Laden ab, was die Rolle darf (data/get → rights). Freigegebene Rollen
 * (Einstellungen › Wer darf die Angaben pflegen?) sehen nur die Kontaktangaben und die Rechtsform als Text;
 * andere bekommen nur einen Hinweis. Der Server prüft jede Route und jede Änderung trotzdem selbst.
 * Zustand, Zähler, Vorschläge, Prüfung und Vorschau rechnet die Seite mit derselben Engine wie der Server.
 */
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import * as React from "react";
import { BLOCKS } from "../blocks";
import { audit, auditCounts, type AuditIssue } from "../engine/audit";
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
	tabOf,
	type CompanyTab,
	type FieldDef,
	type FieldKey,
	type Profile,
	type SectionKey,
} from "../engine/register";
import { MODULE_KEYS, MODULES, SCHEMA_TYPES, type EditorRole, type ModuleKey, type Modules } from "../engine/modules";
import { validateData, type FirmendatenData, type ValidationIssue } from "../engine/schema";
import { buildSnapshot, type Block, type Line } from "../engine/snapshot";
import { companyState, createStore, suggestions, type CompanyState } from "../engine/store";
import { parseDeepLink } from "../engine/deeplink";
import { CopyTag, Section, Select, Toggle } from "./fields";
import { LegalPagesSection, type LegalStatus } from "./legal";
import { TransferPage } from "./transfer";
import { ChamberBox, PermitHelper, ProfessionInput } from "./professions";
import { BannerPage, FaqPage, HoursPage, PricesPage, SeoPage, SettingsPage, SocialPage, type ModuleProps } from "./modules";
import { ADMIN_CSS } from "./styles";
import { ACTION_LABELS, onboardingSteps, todoItems, type Step, type TodoItem } from "../engine/todo";

const API = "/_emdash/api/plugins/firmendaten";

interface Rights {
	manage: boolean;
	edit: boolean;
	fields: string[];
	modules: ModuleKey[];
}
interface Onboarding {
	skipped: boolean;
	done: boolean;
}
interface LoadResponse {
	ok?: true;
	data: FirmendatenData;
	revision: string | null;
	rights: Rights;
	timeZone: string;
	onboarding?: Onboarding;
}
type SaveResponse =
	| { ok: true; revision: string; data: FirmendatenData }
	| { ok: false; error: "INVALID"; issues: ValidationIssue[] }
	| { ok: false; error: "CONFLICT" }
	| { ok: false; error: "FORBIDDEN"; fields: string[]; message: string };

const ICONS = {
	uebersicht: "M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10",
	firma: "M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M8 7h4M8 11h4M8 15h4M3 21h18",
	hours: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0",
	prices: "M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8zM7 7h.01",
	social: "M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4",
	faq: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01",
	banner: "M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0",
	einbinden: "M16 18l6-6-6-6M8 6l-6 6 6 6",
	seo: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
	sichern: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3",
	einstellungen: "M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6",
};

type PageId = keyof typeof ICONS;
interface PageDef {
	id: PageId;
	label: string;
	intro: string;
	group: "Einrichten" | "Verwenden" | "Mehr";
	/** Bereich: nur sichtbar, wenn eingeschaltet und für die Rolle erlaubt */
	module?: ModuleKey;
	/** Nur Administratoren */
	admin?: boolean;
}
const mod = (k: ModuleKey, group: PageDef["group"]): PageDef => ({ id: k, label: MODULES[k].label, intro: MODULES[k].intro, group, module: k });

const PAGES: PageDef[] = [
	{ id: "uebersicht", label: "Übersicht", intro: "Was noch fehlt, mit Rechtsgrundlage.", group: "Einrichten" },
	{ id: "firma", label: "Firma", intro: "Pflichtangaben für Impressum, Datenschutz und Suchmaschinen.", group: "Einrichten" },
	mod("hours", "Einrichten"),
	mod("prices", "Einrichten"),
	mod("social", "Einrichten"),
	mod("faq", "Einrichten"),
	mod("banner", "Einrichten"),
	{ id: "einbinden", label: "Einbinden", intro: "Rechtsseiten, Bausteine für den Editor und Platzhalter für Texte und SEO.", group: "Verwenden", admin: true },
	mod("seo", "Mehr"),
	{ id: "sichern", label: "Sichern & Übertragen", intro: "Sicherung herunterladen, eine Sicherung oder den WordPress-Export einspielen.", group: "Mehr", admin: true },
	{ id: "einstellungen", label: "Einstellungen", intro: "Bereiche ein- und ausschalten.", group: "Mehr", admin: true },
];

/** Seite, auf der eine Angabe mit diesem Prüfpfad steht. */
function pageOfPath(path: string): PageId {
	const m = /^modules\.(\w+)/.exec(path);
	if (m && (MODULE_KEYS as readonly string[]).includes(m[1]!)) return m[1] as ModuleKey;
	if (path.startsWith("settings")) return "einstellungen";
	return "firma";
}

const key = (d: FirmendatenData) => JSON.stringify(d);

function FirmendatenPage() {
	const [load, setLoad] = React.useState<{ status: "loading" } | { status: "error" | "denied"; message: string } | { status: "ready" }>({ status: "loading" });
	const [draft, setDraft] = React.useState<FirmendatenData | null>(null);
	const [saved, setSaved] = React.useState<{ data: FirmendatenData; revision: string | null } | null>(null);
	const [rights, setRights] = React.useState<Rights>({ manage: false, edit: false, fields: [], modules: [] });
	const [timeZone, setTimeZone] = React.useState("Europe/Berlin");
	const [page, setPage] = React.useState<PageId>("firma");
	const [tab, setTab] = React.useState<CompanyTab>("address");
	const [focus, setFocus] = React.useState<FieldKey | null>(null);
	const [focusSection, setFocusSection] = React.useState<SectionKey | null>(null);
	const [focusQuestion, setFocusQuestion] = React.useState<keyof Profile | null>(null);
	/** Zuletzt ausgewerteter Hash: ein Direktlink springt genau einmal je Hash-Wechsel. */
	const handledHash = React.useRef<string | null>(null);
	const [hashTick, setHashTick] = React.useState(0);
	const [busy, setBusy] = React.useState(false);
	const [message, setMessage] = React.useState<{ kind: "ok" | "error" | "warn"; text: string; list?: string[] } | null>(null);
	const [legal, setLegal] = React.useState<{ status: LegalStatus | null; loading: boolean; error: string }>({ status: null, loading: false, error: "" });
	const [onboarding, setOnboarding] = React.useState<Onboarding>({ skipped: false, done: true });
	const [legalOpen, setLegalOpen] = React.useState(false);

	/** Rechtsseiten prüfen (liest die verknüpften Inhalte, nur auf Anfrage). */
	const checkLegal = React.useCallback(async () => {
		setLegal((l) => ({ ...l, loading: true, error: "" }));
		try {
			const status = await parseApiResponse<LegalStatus>(await apiFetch(`${API}/legal/status`), "Die Rechtsseiten konnten nicht geprüft werden");
			setLegal({ status, loading: false, error: "" });
		} catch (err) {
			setLegal((l) => ({ ...l, loading: false, error: err instanceof Error ? err.message : String(err) }));
		}
	}, []);

	const reload = React.useCallback(async () => {
		setLoad({ status: "loading" });
		try {
			const res = await parseApiResponse<LoadResponse | { ok: false; error: string; message?: string }>(
				await apiFetch(`${API}/data/get`),
				"Firmendaten konnten nicht geladen werden",
			);
			if (res.ok === false) {
				setLoad({ status: "denied", message: res.message ?? "Du darfst die Firmendaten nicht pflegen." });
				return;
			}
			setDraft(res.data);
			setSaved({ data: res.data, revision: res.revision });
			setRights({ ...res.rights, modules: res.rights.modules ?? [] });
			setTimeZone(res.timeZone || "Europe/Berlin");
			if (!res.rights.manage) setTab("contact");
			const onb = res.onboarding ?? { skipped: false, done: true };
			setOnboarding(onb);
			if (res.rights.manage && !onb.skipped && !onb.done) setPage("uebersicht");
			setLoad({ status: "ready" });
			void checkLegal();
		} catch (err) {
			setLoad({ status: "error", message: err instanceof Error ? err.message : String(err) });
		}
	}, [checkLegal]);
	React.useEffect(() => void reload(), [reload]);

	const dirty = !!draft && !!saved && key(draft) !== key(saved.data);
	React.useEffect(() => {
		if (!dirty) return;
		const warn = (e: BeforeUnloadEvent) => e.preventDefault();
		window.addEventListener("beforeunload", warn);
		return () => window.removeEventListener("beforeunload", warn);
	}, [dirty]);

	// Zum Feld springen (aus der Übersicht, der Rechtsseiten-Prüfung oder einem Direktlink)
	React.useEffect(() => {
		if (!focus || page !== "firma") return;
		const el = document.getElementById(`fd-f-${focus}`);
		if (el) {
			// Seltene Felder stehen in einer zugeklappten Gruppe
			const group = el.closest("details");
			if (group && !group.open) group.open = true;
			el.scrollIntoView({ block: "center", behavior: "smooth" });
			(el as HTMLElement).focus({ preventScroll: true });
			setFocus(null);
		}
	}, [focus, page, tab]);

	// Zum Abschnitt springen (Direktlink #bereich=…)
	React.useEffect(() => {
		if (!focusSection || page !== "firma") return;
		const el = document.getElementById(`fd-s-${focusSection}`);
		if (el) {
			el.scrollIntoView({ block: "start", behavior: "smooth" });
			setFocusSection(null);
		}
	}, [focusSection, page, tab]);

	// Zur Frage der Rechtsform-Karte springen (Direktlink #feld=vat_status)
	React.useEffect(() => {
		if (!focusQuestion || page !== "firma" || !legalOpen) return;
		const el = document.getElementById(`fd-p-${focusQuestion}`);
		// Gilt die Frage gerade nicht (etwa Streitschlichtung ohne Verbraucher), bleibt es bei der Karte.
		const target = el ?? document.getElementById("rechtsform");
		if (!target) return;
		target.scrollIntoView({ block: el ? "center" : "start", behavior: "smooth" });
		if (el) el.focus({ preventScroll: true });
		setFocusQuestion(null);
	}, [focusQuestion, page, legalOpen]);

	// Direktlinks anderer Plugins: …/plugins/firmendaten#feld=vat_id oder #bereich=tax
	React.useEffect(() => {
		const onHash = () => setHashTick((t) => t + 1);
		window.addEventListener("hashchange", onHash);
		return () => window.removeEventListener("hashchange", onHash);
	}, []);

	const validation = React.useMemo(() => (draft ? validateData(draft) : null), [draft]);
	const issueList = React.useMemo(() => (validation && !validation.ok ? validation.issues : []), [validation]);
	/** Fehler je Bereich bzw. Firma, Pfade relativ zum Bereich */
	const errorsBy = React.useMemo(() => {
		const out: Record<string, Record<string, string>> = { company: {} };
		for (const i of issueList) {
			const m = /^modules\.(\w+)\.?(.*)$/.exec(i.path);
			if (m) (out[m[1]!] ??= {})[m[2]!] ??= i.message;
			else out.company![i.path.replace(/^company\./, "")] ??= i.message;
		}
		return out;
	}, [issueList]);
	const fieldErrors = errorsBy.company!;
	const effective = validation?.ok ? validation.data : draft;
	const state = React.useMemo(() => (effective ? companyState(effective) : null), [effective]);
	const ready = load.status === "ready" && !!state;
	React.useEffect(() => {
		if (!ready || !state) return;
		const hash = window.location.hash;
		if (hash === handledHash.current) return;
		handledHash.current = hash;
		const link = parseDeepLink(hash);
		if (!link) return;
		// Ohne Administratorrechte gibt es nur die Kontaktangaben.
		if (link.kind === "profile") {
			// Die Rechtsform-Karte kann nur bearbeiten, wer die Firmendaten verwalten darf.
			if (!rights.manage) return;
			setPage("firma");
			setLegalOpen(true);
			setFocusQuestion(link.question);
			return;
		}
		if (!rights.manage && link.tab !== "contact") return;
		setPage("firma");
		setTab(link.tab);
		if (link.kind === "field") {
			// Gilt das Feld gerade nicht (Rechtsform, Profil), bleibt es beim Öffnen der Karte.
			if (state.applies[link.field]) setFocus(link.field);
		} else if (link.section) {
			setFocusSection(link.section);
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps -- nur bei neuem Hash bzw. nach dem Laden
	}, [ready, hashTick]);
	const sugg = React.useMemo(() => (effective ? suggestions(effective) : {}), [effective]);
	const issues = React.useMemo(() => (effective ? [...audit(effective), ...(legal.status?.issues ?? [])] : []), [effective, legal.status]);

	const setCompany = React.useCallback((k: FieldKey, v: string) => setDraft((d) => (d ? { ...d, company: { ...d.company, [k]: v } } : d)), []);
	const todo = React.useMemo(() => {
		if (!effective) return [];
		const s = createStore(effective);
		return todoItems(issues, {
			canEdit: (f) => rights.fields.includes(f),
			has: (f) => s.has(f),
			suggestion: (f) => sugg[f],
			manage: rights.manage,
		});
	}, [issues, effective, rights, sugg]);
	const imprintEmbedded = legal.status?.pages.some((p) => p.key === "page_imprint" && (p.state === "block" || p.state === "text")) ?? false;
	const steps = React.useMemo(() => {
		if (!rights.manage || onboarding.skipped || onboarding.done || !state || !saved) return null;
		return onboardingSteps({ setUp: saved.revision !== null, missing: state.missing.length, formLabel: state.title, imprintEmbedded });
	}, [rights.manage, onboarding, state, saved, imprintEmbedded]);
	const markOnboarding = React.useCallback(async (what: "skipped" | "done") => {
		setOnboarding((o) => ({ ...o, [what]: true }));
		try {
			await apiFetch(`${API}/onboarding/mark`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ what }) });
		} catch {
			/* Nur ein Hinweis; beim nächsten Laden erscheint der Erststart erneut. */
		}
	}, []);
	// Alle Schritte erledigt: Erststart abschließen (gespeichert, nicht nur im Entwurf).
	const allStepsDone = !!steps && !dirty && steps.every((x) => x.state === "done");
	React.useEffect(() => {
		if (allStepsDone) void markOnboarding("done");
	}, [allStepsDone, markOnboarding]);
	/** Mehrere Angaben auf einmal (Vorschläge übernehmen); nur bekannte Felder. */
	const applyValues = React.useCallback(
		(values: Record<string, string>) =>
			setDraft((d) => (d ? { ...d, company: { ...d.company, ...Object.fromEntries(Object.entries(values).filter(([k]) => Object.hasOwn(FIELDS, k))) } } : d)),
		[],
	);
	const setProfile = React.useCallback(<K extends keyof Profile>(k: K, v: Profile[K]) => setDraft((d) => (d ? { ...d, profile: { ...d.profile, [k]: v } } : d)), []);
	const setModule = React.useCallback(
		<K extends ModuleKey>(k: K, patch: Partial<Modules[K]>) => setDraft((d) => (d ? { ...d, modules: { ...d.modules, [k]: { ...d.modules[k], ...patch } } } : d)),
		[],
	);
	const setRoles = React.useCallback((roles: EditorRole[]) => setDraft((d) => (d ? { ...d, settings: { ...d.settings, roles } } : d)), []);
	const setSetting = React.useCallback(
		(k: ModuleKey, on: boolean) => setDraft((d) => (d ? { ...d, settings: { ...d.settings, modules: { ...d.settings.modules, [k]: on } } } : d)),
		[],
	);

	const save = async () => {
		if (!draft || !saved || !validation?.ok) return;
		setBusy(true);
		setMessage(null);
		try {
			const res = await apiFetch(`${API}/data/save`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ data: draft, revision: saved.revision }),
			});
			const data = await parseApiResponse<SaveResponse>(res, "Speichern fehlgeschlagen");
			if (data.ok) {
				setSaved({ data: data.data, revision: data.revision });
				setDraft(data.data);
				void checkLegal();
				const missing = audit(data.data).filter((i) => i.level === "error").length;
				setMessage(
					missing
						? { kind: "warn", text: `Gespeichert, die Website zeigt die neuen Angaben. Es fehlen noch ${missing} Pflichtangabe${missing === 1 ? "" : "n"}.` }
						: { kind: "ok", text: "Gespeichert, die Website zeigt die neuen Angaben." },
				);
			} else if (data.error === "CONFLICT") {
				setMessage({ kind: "error", text: "Die Angaben wurden inzwischen woanders geändert, etwa über Claude. Lade die Seite neu, bevor du speicherst." });
			} else if (data.error === "FORBIDDEN") {
				setMessage({ kind: "error", text: data.message });
			} else {
				setMessage({ kind: "error", text: "Nicht gespeichert. Bitte prüfe die markierten Angaben." });
			}
		} catch (err) {
			setMessage({ kind: "error", text: err instanceof Error ? err.message : String(err) });
		}
		setBusy(false);
	};

	if (load.status !== "ready" || !draft || !saved || !state || !effective) {
		return (
			<div className="fd">
				<style>{ADMIN_CSS}</style>
				{load.status === "denied" ? (
					<div className="fd-msg fd-msg--warn" role="status">
						{load.message}
					</div>
				) : load.status === "error" ? (
					<div className="fd-msg fd-msg--error">
						{load.message}{" "}
						<button type="button" className="fd-btn fd-btn--sm" onClick={reload}>
							Erneut versuchen
						</button>
					</div>
				) : (
					<p className="fd-loading">Lädt …</p>
				)}
			</div>
		);
	}

	const errorCount = issueList.length;
	const missingTotal = state.missing.length;
	const visible = PAGES.filter((p) => (!p.admin || rights.manage) && (!p.module || (draft.settings.modules[p.module] && rights.modules.includes(p.module))));
	const current = visible.find((p) => p.id === page) ?? visible.find((p) => p.id === "firma")!;
	const errorPages = [...new Set(issueList.map((i) => pageOfPath(i.path)))].filter((id) => id !== current.id);
	const mprops = <K extends ModuleKey>(k: K): ModuleProps<K> => ({
		value: draft.modules[k],
		set: (patch) => setModule(k, patch),
		errors: errorsBy[k] ?? {},
		data: effective,
		timeZone,
	});
	const goTo = (i: Pick<AuditIssue, "field" | "tab">) => {
		setPage("firma");
		setTab(i.tab);
		setFocus(i.field);
	};

	return (
		<div className="fd">
			<style>{ADMIN_CSS}</style>
			<header className="fd-head">
				<div>
					<h2>Firmendaten</h2>
					<p>{saved.revision ? `${state.title} · ${missingTotal ? `${missingTotal} Pflichtangabe${missingTotal === 1 ? "" : "n"} fehlen` : "alle Pflichtangaben vorhanden"}` : "Noch nichts gespeichert."}</p>
				</div>
				<div className="fd-actions">
					<span className={`fd-status${dirty ? " fd-status--dirty" : ""}`} role="status">
						{dirty ? "Ungespeicherte Änderungen" : "Alles gespeichert"}
					</span>
					<button type="button" className="fd-btn" disabled={!dirty || busy} onClick={() => (setDraft(saved.data), setMessage(null))}>
						Verwerfen
					</button>
					<button type="button" className="fd-btn fd-btn--primary" disabled={!dirty || busy || errorCount > 0} onClick={save}>
						{busy ? "Speichert …" : "Speichern"}
					</button>
				</div>
			</header>
			<div className="fd-shell">
				<nav className="fd-nav" aria-label="Bereiche">
					{visible.map((p, i) => (
						<React.Fragment key={p.id}>
							{i > 0 && visible[i - 1]!.group !== p.group ? <div className="fd-nav__sep" /> : null}
							<button type="button" aria-current={current.id === p.id ? "page" : undefined} onClick={() => setPage(p.id)}>
								<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
									<path d={ICONS[p.id]} />
								</svg>
								{p.label}
								{issueList.some((x) => pageOfPath(x.path) === p.id) ? (
									<span className="fd-badge fd-badge--error" aria-label="Enthält Fehler">
										!
									</span>
								) : p.id === "firma" && missingTotal ? (
									<span className="fd-badge" aria-label={`${missingTotal} Pflichtangaben fehlen`}>
										{missingTotal}
									</span>
								) : null}
							</button>
						</React.Fragment>
					))}
				</nav>
				<main className="fd-main">
					<div className="fd-pagehead">
						<h2>{current.label}</h2>
						<p>{current.intro}</p>
					</div>
					{message ? (
						<div className={`fd-msg fd-msg--${message.kind}`} role="status">
							{message.text}
						</div>
					) : null}
					{errorCount ? (
						<div className="fd-msg fd-msg--error" role="alert">
							Bitte korrigiere {errorCount === 1 ? "eine Angabe" : `${errorCount} Angaben`}, dann kannst du speichern.
							{errorPages.length ? (
								<>
									{" "}
									Betroffen:{" "}
									{errorPages.map((id, n) => (
										<React.Fragment key={id}>
											{n ? ", " : ""}
											<button type="button" className="fd-linkbtn" style={{ padding: 0 }} onClick={() => setPage(id)}>
												{PAGES.find((p) => p.id === id)?.label ?? id}
											</button>
										</React.Fragment>
									))}
								</>
							) : null}
						</div>
					) : null}
					{current.id === "uebersicht" ? (
						<OverviewPage
							issues={issues}
							state={state}
							rights={rights}
							data={effective}
							pages={visible}
							onPage={setPage}
							todo={todo}
							onTodo={(item) => {
								const s = sugg[item.field];
								if (item.action === "apply" && s) {
									setCompany(item.field, s.value);
									setMessage({ kind: "ok", text: `Übernommen: ${(FIELDS[item.field] as FieldDef).label}. Speichern nicht vergessen.` });
									return;
								}
								goTo(item);
							}}
							steps={steps}
							onStep={(step) => {
								if (step.key === "form" || step.key === "questions") {
									setPage("firma");
									setLegalOpen(true);
									window.setTimeout(() => document.getElementById("rechtsform")?.scrollIntoView({ block: "start", behavior: "smooth" }), 50);
								} else if (step.key === "required") {
									const first = state.missing[0];
									if (first) goTo({ field: first, tab: tabOf(FIELDS[first].section) });
									else setPage("firma");
								} else setPage("einbinden");
							}}
							onSkip={() => void markOnboarding("skipped")}
						/>
					) : null}
					{current.id === "firma" ? (
						<CompanyPage
							data={draft}
							effective={effective}
							state={state}
							rights={rights}
							tab={tab}
							setTab={setTab}
							errors={fieldErrors}
							suggestions={sugg}
							setCompany={setCompany}
							applyValues={applyValues}
							legalOpen={legalOpen}
							setLegalOpen={setLegalOpen}
							setProfile={setProfile}
						/>
					) : null}
					{current.id === "hours" ? (
						<HoursPage
							key={saved.revision ?? "neu"}
							{...mprops("hours")}
							onGoCompany={() => {
								setPage("firma");
								setTab("address");
								setFocus("state" as FieldKey);
							}}
						/>
					) : null}
					{current.id === "prices" ? <PricesPage {...mprops("prices")} /> : null}
					{current.id === "social" ? <SocialPage {...mprops("social")} /> : null}
					{current.id === "faq" ? <FaqPage {...mprops("faq")} /> : null}
					{current.id === "banner" ? <BannerPage {...mprops("banner")} /> : null}
					{current.id === "seo" ? <SeoPage {...mprops("seo")} /> : null}
					{current.id === "sichern" ? (
						<TransferPage
							saved={saved}
							dirty={dirty}
							onReplaced={(data, revision) => {
								setSaved({ data, revision });
								setDraft(data);
								setMessage(null);
								void checkLegal();
							}}
						/>
					) : null}
					{current.id === "einstellungen" ? <SettingsPage value={draft.settings.modules} set={setSetting} roles={draft.settings.roles} setRoles={setRoles} /> : null}
					{current.id === "einbinden" ? (
						<>
							<LegalPagesSection
								status={legal.status}
								loading={legal.loading}
								error={legal.error}
								dirty={dirty}
								canEdit={rights.manage}
								onRefresh={checkLegal}
								onLink={(k, path) => setCompany(k as FieldKey, path)}
								onGoField={(k) => {
									setPage("firma");
									setTab(tabOf(FIELDS[k as FieldKey].section));
									setFocus(k as FieldKey);
								}}
							/>
							<EmbedPage data={effective} />
						</>
					) : null}
				</main>
			</div>
		</div>
	);
}

// ------------------------------------------------------------------ Übersicht

/** Kurzer Stand eines Bereichs für die Übersicht. */
function moduleStatus(k: ModuleKey, d: FirmendatenData): string {
	const m = d.modules;
	const n = (count: number, one: string, many: string) => (count === 0 ? `Noch keine ${many}` : count === 1 ? `1 ${one}` : `${count} ${many}`);
	switch (k) {
		case "hours": {
			const open = Object.values(m.hours.days).filter((x) => !x.closed && x.slots.some((s) => s.from)).length;
			return open ? `${open} Tag${open === 1 ? "" : "e"} geöffnet · ${n(m.hours.special.length, "Sondertermin", "Sondertermine")}` : "Noch keine Zeiten";
		}
		case "prices":
			return n(m.prices.items.length, "Position", "Positionen");
		case "social":
			return n(m.social.items.length, "Profil", "Profile");
		case "faq":
			return n(m.faq.items.length, "Frage", "Fragen");
		case "banner":
			return m.banner.enabled && m.banner.text.trim() ? `An · ${m.banner.date_to ? `bis ${m.banner.date_to.split("-").reverse().join(".")}` : "ohne Enddatum"}` : "Aus";
		case "seo":
			return m.seo.output_mode === "never" ? "Keine Ausgabe" : (SCHEMA_TYPES[m.seo.schema_type] ?? m.seo.schema_type);
	}
}

function OverviewPage(props: {
	issues: AuditIssue[];
	state: CompanyState;
	rights: Rights;
	data: FirmendatenData;
	pages: PageDef[];
	onPage: (id: PageId) => void;
	todo: TodoItem[];
	onTodo: (item: TodoItem) => void;
	steps: Step[] | null;
	onStep: (step: Step) => void;
	onSkip: () => void;
}) {
	const counts = auditCounts(props.issues);
	const [all, setAll] = React.useState(false);
	const label = { error: "Pflicht", warning: "Wichtig", notice: "Hinweis" } as const;
	const shown = all ? props.todo : props.todo.slice(0, 4);
	const stepsDone = props.steps?.filter((s) => s.state === "done").length ?? 0;
	return (
		<>
			{props.steps ? (
				<section className="fd-card fd-onb" aria-labelledby="fd-onb-title">
					<header className="fd-card__head">
						<div>
							<h3 id="fd-onb-title">Einrichtung</h3>
							<p className="fd-intro">
								{stepsDone} von {props.steps.length} erledigt
							</p>
						</div>
						<div className="fd-actions">
							<button type="button" className="fd-linkbtn" onClick={props.onSkip}>
								Einrichtung überspringen
							</button>
						</div>
					</header>
					<div className="fd-onb__bar" role="progressbar" aria-label="Fortschritt der Einrichtung" aria-valuemin={0} aria-valuemax={props.steps.length} aria-valuenow={stepsDone}>
						<span style={{ width: `${(stepsDone / props.steps.length) * 100}%` }} />
					</div>
					<ol className="fd-onb__steps">
						{props.steps.map((s, n) => (
							<li key={s.key} className={`fd-onb__step fd-onb__step--${s.state}`} aria-current={s.state === "current" ? "step" : undefined}>
								<span className="fd-onb__num" aria-hidden="true">
									{s.state === "done" ? "✓" : n + 1}
								</span>
								<div>
									<strong>
										{s.title}
										{s.state === "done" ? <span className="fd-sr"> (erledigt)</span> : null}
									</strong>
									<p>{s.desc}</p>
								</div>
								{s.state === "current" ? (
									<button type="button" className="fd-btn fd-btn--primary fd-btn--sm" onClick={() => props.onStep(s)}>
										{s.button}
									</button>
								) : null}
							</li>
						))}
					</ol>
				</section>
			) : null}
			<div className="fd-stats">
				<div className="fd-stat">
					<b>{counts.error}</b>
					<span>Pflichtangaben fehlen</span>
				</div>
				<div className="fd-stat">
					<b>{counts.warning}</b>
					<span>Wichtige Hinweise</span>
				</div>
				<div className="fd-stat">
					<b>{counts.notice}</b>
					<span>Weitere Hinweise</span>
				</div>
			</div>
			<Section title="Zu erledigen" intro={`Rechtsform: ${props.state.title} · ${props.state.summary}`}>
				{props.todo.length === 0 ? (
					<p className="fd-help">Alles erledigt. Impressum und Datenschutz-Bausteine sind vollständig.</p>
				) : (
					<>
						<ul className="fd-issues">
							{shown.map((i) => (
								<li key={i.id} className="fd-issue">
									<span className={`fd-level fd-level--${i.level}`}>{label[i.level]}</span>
									<div>
										<strong>{i.title}</strong>
										{i.desc ? <p>{i.desc}</p> : null}
										{i.law ? <span className="fd-basis">{i.law}</span> : null}
									</div>
									{i.adminOnly ? (
										<span className="fd-help">Nur Administratoren</span>
									) : i.action === "edit_page" && i.edit ? (
										<a className="fd-btn fd-btn--sm" href={i.edit} target="_top">
											{ACTION_LABELS.edit_page}
										</a>
									) : (
										<button type="button" className="fd-btn fd-btn--sm" onClick={() => props.onTodo(i)}>
											{ACTION_LABELS[i.action]}
										</button>
									)}
								</li>
							))}
						</ul>
						{props.todo.length > 4 ? (
							<button type="button" className="fd-linkbtn" aria-expanded={all} onClick={() => setAll(!all)}>
								{all ? "Weniger anzeigen" : `Alle anzeigen (${props.todo.length})`}
							</button>
						) : null}
					</>
				)}
			</Section>
			{props.pages.some((p) => p.module) ? (
				<Section title="Bereiche" intro={props.rights.manage ? "Unter Einstellungen schaltest du Bereiche ab, die du nicht brauchst." : undefined}>
					<div className="fd-blocks">
						{props.pages
							.filter((p) => p.module)
							.map((p) => (
								<button key={p.id} type="button" className="fd-blockcard fd-blockcard--link" onClick={() => props.onPage(p.id)}>
									<strong>{p.label}</strong>
									<p>{moduleStatus(p.module!, props.data)}</p>
								</button>
							))}
					</div>
				</Section>
			) : null}
		</>
	);
}

// ------------------------------------------------------------------ Firma

interface CompanyProps {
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

function CompanyPage(props: CompanyProps) {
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
				<label className="fd-sr" htmlFor={id}>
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

// ------------------------------------------------------------------ Einbinden

function PreviewLine({ line }: { line: Line }) {
	return (
		<>
			{line.map((i, n) =>
				typeof i === "string" ? (
					<React.Fragment key={n}>{i}</React.Fragment>
				) : (
					<a key={n} href={i.href} target="_blank" rel="noreferrer noopener">
						{i.text}
					</a>
				),
			)}
		</>
	);
}

function PreviewLines({ lines }: { lines: Line[] }) {
	return (
		<>
			{lines.map((l, n) => (
				<React.Fragment key={n}>
					{n > 0 ? <br /> : null}
					<PreviewLine line={l} />
				</React.Fragment>
			))}
		</>
	);
}

/** Vorschau der Blöcke ohne innerHTML: dieselbe Struktur wie auf der Website. */
function BlocksPreview({ blocks }: { blocks: Block[] }) {
	return (
		<div className="fd-preview">
			{blocks.map((b, n) => {
				if (b.t === "h") return <h3 key={n}>{b.text}</h3>;
				if (b.t === "ul")
					return (
						<ul key={n}>
							{b.items.map((i) => (
								<li key={i}>{i}</li>
							))}
						</ul>
					);
				if (b.t === "dl")
					return (
						<dl key={n}>
							{b.rows.map((r) => (
								<div className="undt-dl__row" key={r.label}>
									<dt>{r.label}</dt>
									<dd>
										<PreviewLines lines={r.lines} />
									</dd>
								</div>
							))}
						</dl>
					);
				if (b.t === "address")
					return (
						<address key={n}>
							<PreviewLines lines={b.lines} />
						</address>
					);
				return (
					<p key={n}>
						<PreviewLines lines={b.lines} />
					</p>
				);
			})}
		</div>
	);
}

function EmbedPage(props: { data: FirmendatenData }) {
	const snap = React.useMemo(() => buildSnapshot(props.data), [props.data]);
	const [filter, setFilter] = React.useState("");
	const labels = FIELDS as Record<string, FieldDef>;
	const extra: Record<string, string> = { address: "Anschrift in einer Zeile", legal_form: "Rechtsform" };
	const rowsList = Object.entries(snap.values)
		.map(([k, v]) => ({ key: k, label: labels[k]?.label ?? extra[k] ?? (k.endsWith("_link") ? `${labels[k.slice(0, -5)]?.label ?? k} (Link)` : k), value: v }))
		.filter((r) => !filter || `${r.key} ${r.label} ${r.value}`.toLowerCase().includes(filter.toLowerCase()));
	return (
		<>
			<Section title="Bausteine im Editor" intro="Im Seiteneditor „/“ tippen und den Namen eingeben. Die Bausteine übernehmen die Angaben automatisch und bleiben aktuell.">
				<div className="fd-blocks">
					{BLOCKS.map((b) => (
						<div key={b.type} className="fd-blockcard">
							<strong>/{b.label}</strong>
							<p>{b.description}</p>
						</div>
					))}
				</div>
			</Section>
			<Section title="Vorschau: Impressum" intro="So erscheint der Baustein „Impressum“ mit den aktuellen Angaben (auch ungespeicherte).">
				{snap.imprint.length ? <BlocksPreview blocks={snap.imprint} /> : <p className="fd-help">Noch keine Angaben.</p>}
			</Section>
			<Section
				title="Platzhalter"
				intro="In Seitentexten, Überschriften und SEO-Feldern. Bedingung am Absatzanfang: [wenn:fax] nur, wenn ein Telefax eingetragen ist."
				actions={<input className="fd-input" style={{ width: 200 }} placeholder="Suchen …" aria-label="Platzhalter suchen" value={filter} onChange={(e) => setFilter(e.target.value)} />}
			>
				<table className="fd-table">
					<thead>
						<tr>
							<th>Platzhalter</th>
							<th>Angabe</th>
							<th>Aktueller Wert</th>
						</tr>
					</thead>
					<tbody>
						{rowsList.map((r) => (
							<tr key={r.key}>
								<td>
									<CopyTag text={`{undt.${r.key}}`} label={r.label} />
								</td>
								<td>{r.label}</td>
								<td>{r.value || "—"}</td>
							</tr>
						))}
					</tbody>
				</table>
			</Section>
			<Section title="Für Entwickler" intro="Astro-Komponenten und Abfrage-API für Vorlagen.">
				<details className="fd-details">
					<summary>Code anzeigen</summary>
					<pre className="fd-vars" style={{ whiteSpace: "pre-wrap" }}>{`import { getFirmendaten, Impressum, FirmendatenFooter, Oeffnungszeiten, JetztGeoeffnet, Preise, FAQ, SocialMedia } from "../plugins/firmendaten/astro"; // später: "emdash-firmendaten/astro"

const fd = await getFirmendaten(Astro);
fd.get("phone")                 // Wert, leer wenn nicht vorhanden
fd.has("vat_id")                // gilt und ist befüllt
fd.title(page.title)            // Platzhalter in Titeln
fd.query("hours_grouped")       // [{ short: "Mo – Fr", times: ["09:00 – 12:30 Uhr", …] }]
fd.query("hours_special", { limit: 3 })
fd.query("faq", { group: "Termine" })
fd.query("social")              // [{ platform, label, url }]
fd.isOpen()  fd.today()?.text   // beim Rendern; im Cache besser <JetztGeoeffnet />
<FirmendatenText value={page.content} />  // statt <PortableText>
<Impressum heading_level={2} />
<Oeffnungszeiten short={false} special={false} />
<JetztGeoeffnet open_text="Wir sind da" />
<Preise group="Massagen" />  <FAQ style="dl" />  <SocialMedia layout="row" />`}</pre>
				</details>
			</Section>
		</>
	);
}

export const pages = { "/": FirmendatenPage };
