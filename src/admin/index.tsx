/**
 * Firmendaten – Admin-Seite im gemeinsamen Rahmen der EmDash-Plugins (src/admin/ui): Kopfzeile, linke Navigation,
 * Inhalt. Alle Seiten bearbeiten denselben Entwurf; „Speichern“ in der Kopfzeile sichert ihn mit Revision.
 *
 * Rechte: Die Seite fragt beim Laden ab, was die Rolle darf (data/get → rights). Freigegebene Rollen
 * (Einstellungen › Wer darf die Angaben pflegen?) sehen nur die Kontaktangaben und die Rechtsform als Text;
 * andere bekommen nur einen Hinweis. Der Server prüft jede Route und jede Änderung trotzdem selbst.
 * Zustand, Zähler, Vorschläge, Prüfung und Vorschau rechnet die Seite mit derselben Engine wie der Server.
 */
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import * as React from "react";
import { audit } from "../engine/audit";
import { parseDeepLink } from "../engine/deeplink";
import type { EditorRole, ModuleKey, Modules } from "../engine/modules";
import { COMPANY_TABS, FIELD_KEYS, FIELDS, tabOf, type CompanyTab, type FieldDef, type FieldKey, type Profile, type SectionKey } from "../engine/register";
import { validateData, type FirmendatenData, type ValidationIssue } from "../engine/schema";
import { companyState, createStore, suggestions } from "../engine/store";
import { onboardingSteps, todoItems } from "../engine/todo";
import { CompanyPage, type OpenSections } from "./company";
import { EmbedPage, ImprintPreview } from "./embed";
import { LegalPagesSection, type LegalStatus } from "./legal";
import { BannerPage, BannerStatus, FaqPage, HoursPage, HoursStatus, PricesPage, SeoPage, SettingsPage, SocialPage, type ModuleProps } from "./modules";
import { OverviewPage } from "./overview";
import { issueTarget, issueText, visiblePages, type Jump, type PageId, type Rights } from "./pages";
import { ADMIN_CSS } from "./styles";
import { TransferPage } from "./transfer";
import { ActionList, AdminShell, Button, Chip, MainAside, PageHeader, SaveStatus, SectionHead, UI_CSS, type Crumb } from "./ui";

const API = "/_emdash/api/plugins/firmendaten";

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

const key = (d: FirmendatenData) => JSON.stringify(d);
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** Zum Seitenanfang. Im EmDash-Admin scrollt nicht das Fenster, sondern ein Element um die Plugin-Seite. */
function scrollToTop(): void {
	for (let el = document.querySelector<HTMLElement>(".fd"); el; el = el.parentElement) el.scrollTop = 0;
	window.scrollTo?.({ top: 0 });
}

/** Ziel auf der gerade gezeigten Seite in Sicht holen und fokussieren (Direktlink, „Zu erledigen“, Prüffehler) */
function jumpTo(jump: Jump, root: HTMLElement | null): void {
	if (jump.kind === "field") {
		const el = document.getElementById(`fd-f-${jump.field}`);
		if (!el) return;
		// Seltene Felder stehen in einer zugeklappten Gruppe
		const group = el.closest("details");
		if (group && !group.open) group.open = true;
		el.scrollIntoView({ block: "center" });
		el.focus({ preventScroll: true });
	} else if (jump.kind === "section") {
		const el = document.getElementById(`fd-s-${jump.section}`);
		el?.scrollIntoView({ block: "start" });
		(el?.querySelector<HTMLElement>("button.eda-group__headbtn") ?? el)?.focus({ preventScroll: true });
	} else if (jump.kind === "question" || jump.kind === "legal") {
		// Gilt die Frage gerade nicht (etwa Streitschlichtung ohne Verbraucher), bleibt es bei der Card.
		const question = jump.kind === "question" ? document.getElementById(`fd-p-${jump.question}`) : null;
		if (question) {
			question.scrollIntoView({ block: "center" });
			question.focus({ preventScroll: true });
		} else {
			const card = document.getElementById("rechtsform");
			card?.scrollIntoView({ block: "start" });
			card?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
		}
	} else {
		const el = root?.querySelector<HTMLElement>('[aria-invalid="true"]');
		el?.scrollIntoView({ block: "center" });
		el?.focus({ preventScroll: true });
	}
}

function FirmendatenPage() {
	const [load, setLoad] = React.useState<{ status: "loading" } | { status: "error" | "denied"; message: string } | { status: "ready" }>({ status: "loading" });
	const [draft, setDraft] = React.useState<FirmendatenData | null>(null);
	const [saved, setSaved] = React.useState<{ data: FirmendatenData; revision: string | null } | null>(null);
	const [rights, setRights] = React.useState<Rights>({ manage: false, edit: false, fields: [], modules: [] });
	const [timeZone, setTimeZone] = React.useState("Europe/Berlin");
	const [page, setPage] = React.useState<PageId>("uebersicht");
	const [tab, setTab] = React.useState<CompanyTab>("address");
	const [jump, setJump] = React.useState<Jump | null>(null);
	const content = React.useRef<HTMLDivElement>(null);
	/** Zuletzt ausgewerteter Hash: ein Direktlink springt genau einmal je Hash-Wechsel. */
	const handledHash = React.useRef<string | null>(null);
	const [hashTick, setHashTick] = React.useState(0);
	const [busy, setBusy] = React.useState(false);
	const [message, setMessage] = React.useState<{ kind: "ok" | "error" | "warn"; text: string } | null>(null);
	/** Speichern mit Fehlern versucht: Dann steht über der Seite, was zu korrigieren ist (nicht schon beim Tippen). */
	const [tried, setTried] = React.useState(false);
	const [rejected, setRejected] = React.useState<ValidationIssue[]>([]);
	const [legal, setLegal] = React.useState<{ status: LegalStatus | null; loading: boolean; error: string }>({ status: null, loading: false, error: "" });
	const [onboarding, setOnboarding] = React.useState<Onboarding>({ skipped: false, done: true });
	const [legalOpen, setLegalOpen] = React.useState(false);
	const [openSections, setOpenSections] = React.useState<OpenSections>({});
	const setSectionOpen = React.useCallback((section: SectionKey, open: boolean) => setOpenSections((s) => (s[section] === open ? s : { ...s, [section]: open })), []);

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
	React.useEffect(() => {
		if (!issueList.length) setTried(false);
	}, [issueList]);
	const effective = validation?.ok ? validation.data : draft;
	const state = React.useMemo(() => (effective ? companyState(effective) : null), [effective]);
	const ready = load.status === "ready" && !!state;

	/** Seite zeigen, wahlweise mit Tab und Sprungziel. Der Entwurf gilt für alle Seiten, deshalb keine Nachfrage. */
	const show = React.useCallback((id: PageId, to: { tab?: CompanyTab; jump?: Jump } = {}) => {
		setPage(id);
		if (to.tab) setTab(to.tab);
		if (to.jump?.kind === "question" || to.jump?.kind === "legal") setLegalOpen(true);
		if (to.jump?.kind === "field") setSectionOpen(FIELDS[to.jump.field].section, true);
		if (to.jump?.kind === "section") setSectionOpen(to.jump.section, true);
		setJump(to.jump ?? null);
		if (!to.jump) scrollToTop();
	}, [setSectionOpen]);
	/** Wechsel durch die Person: Meldung und Direktlink in der Adresse sind damit erledigt. */
	const go = React.useCallback(
		(id: PageId, to?: { tab?: CompanyTab; jump?: Jump }) => {
			setMessage(null);
			if (parseDeepLink(window.location.hash)) {
				window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
				handledHash.current = "";
			}
			show(id, to);
		},
		[show],
	);
	// Sprungziel: genau einmal, direkt nach dem Rendern der Seite
	React.useEffect(() => {
		if (!jump) return;
		jumpTo(jump, content.current);
		setJump(null);
	}, [jump]);
	// Neue Seite, und der auslösende Button ist mit der alten verschwunden: Fokus auf den Inhalt
	const shownPage = React.useRef<PageId | null>(null);
	React.useEffect(() => {
		if (!ready) return;
		const first = shownPage.current === null;
		shownPage.current = page;
		if (!first && (!document.activeElement || document.activeElement === document.body)) content.current?.focus({ preventScroll: true });
	}, [ready, page]);

	React.useEffect(() => {
		if (!ready || !state) return;
		const hash = window.location.hash;
		if (hash === handledHash.current) return;
		handledHash.current = hash;
		const link = parseDeepLink(hash);
		if (!link) return;
		// Ohne Administratorrechte gibt es nur die Kontaktangaben.
		if (link.kind === "profile") {
			// Die Rechtsform-Card kann nur bearbeiten, wer die Firmendaten verwalten darf.
			if (rights.manage) show("firma", { jump: { kind: "question", question: link.question } });
			return;
		}
		if (!rights.manage && link.tab !== "contact") return;
		if (link.kind === "field") {
			// Gilt das Feld gerade nicht (Rechtsform, Profil), bleibt es beim Öffnen des Tabs.
			show("firma", { tab: link.tab, jump: state.applies[link.field] ? { kind: "field", field: link.field } : undefined });
		} else {
			show("firma", { tab: link.tab, jump: link.section ? { kind: "section", section: link.section } : undefined });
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

	const visible = draft ? visiblePages(rights, draft.settings.modules) : [];
	const openIssue = (i: ValidationIssue) => {
		const t = issueTarget(i.path);
		// Der Bereich ist inzwischen abgeschaltet: dort einschalten, wo man es kann
		if (!visible.some((p) => p.id === t.page)) return go("einstellungen");
		go(t.page, { tab: t.tab, jump: t.jump });
	};
	const save = async () => {
		if (!draft || !saved) return;
		if (!validation?.ok) {
			setTried(true);
			if (issueList[0]) openIssue(issueList[0]);
			return;
		}
		setRejected([]);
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
				setRejected(data.issues);
				setMessage({ kind: "error", text: "Nicht gespeichert. Bitte prüfe die genannten Angaben." });
			}
		} catch (err) {
			setMessage({ kind: "error", text: err instanceof Error ? err.message : String(err) });
		}
		setBusy(false);
	};

	const style = <style>{UI_CSS + ADMIN_CSS}</style>;
	if (load.status !== "ready" || !draft || !saved || !state || !effective) {
		return (
			<div className="fd eda">
				{style}
				{load.status === "denied" ? (
					<div className="fd-msg fd-msg--warn" role="status">
						{load.message}
					</div>
				) : load.status === "error" ? (
					<div className="fd-msg fd-msg--error" role="alert">
						<p>{load.message}</p>
						<Button size="sm" icon="refresh" onClick={reload}>
							Erneut versuchen
						</Button>
					</div>
				) : (
					<p className="fd-loading" role="status">
						Lädt …
					</p>
				)}
			</div>
		);
	}

	const errorCount = issueList.length;
	const missingTotal = state.missing.length;
	const current = visible.find((p) => p.id === page) ?? visible.find((p) => p.id === "firma")!;
	const listed = tried ? issueList : rejected;
	const mprops = <K extends ModuleKey>(k: K): ModuleProps<K> => ({
		value: draft.modules[k],
		set: (patch) => setModule(k, patch),
		errors: errorsBy[k] ?? {},
		data: effective,
		timeZone,
	});

	const crumbs: Crumb[] = [{ label: "Firmendaten", onClick: () => go("uebersicht") }, { label: current.label, onClick: () => go("firma", { tab: rights.manage ? "address" : "contact" }) }];
	if (current.id === "firma" && rights.manage) crumbs.push({ label: state.tabs[state.tabs[tab].visible ? tab : "address"].label });
	const onCompany = current.id === "uebersicht" || current.id === "firma";
	const status = errorCount ? (
		<Chip tone="error" onClick={() => openIssue(issueList[0]!)} label="Zur ersten markierten Angabe">
			{errorCount} {plural(errorCount, "Angabe", "Angaben")} prüfen
		</Chip>
	) : current.id === "hours" ? (
		<HoursStatus data={effective} timeZone={timeZone} />
	) : current.id === "banner" ? (
		<BannerStatus value={draft.modules.banner} data={effective} timeZone={timeZone} />
	) : !onCompany ? null : !saved.revision ? (
		<Chip>Noch nicht eingerichtet</Chip>
	) : missingTotal ? (
		<Chip tone="warn" onClick={current.id === "firma" ? () => go("uebersicht") : undefined} label="Zur Übersicht">
			{missingTotal} {plural(missingTotal, "Pflichtangabe fehlt", "Pflichtangaben fehlen")}
		</Chip>
	) : (
		<Chip tone="ok">Alle Pflichtangaben vorhanden</Chip>
	);

	return (
		<div className="fd eda">
			{style}
			<AdminShell
				navLabel="Bereiche der Firmendaten"
				active={current.id}
				onNavigate={(id) => go(id)}
				items={visible.map((p) => ({
					id: p.id,
					label: p.label,
					icon: p.icon,
					bottom: p.bottom,
					badge: issueList.filter((i) => issueTarget(i.path).page === p.id).length || (p.id === "firma" ? missingTotal : 0),
				}))}
			>
				{/* Ohne `dirty`: Der Entwurf gilt für alle Seiten, ein Wechsel verwirft nichts (siehe beforeunload oben) */}
				<PageHeader
					crumbs={crumbs}
					title={current.id === "uebersicht" ? "Firmendaten" : current.label}
					status={status}
					extra={<SaveStatus dirty={dirty} />}
					secondary={[
						{
							label: "Verwerfen",
							disabled: !dirty || busy,
							onClick: () => {
								setDraft(saved.data);
								setMessage(null);
								setRejected([]);
							},
						},
					]}
					primary={{ label: "Speichern", disabled: !dirty, busy, busyText: "Speichert …", onClick: () => void save() }}
				/>
				<div className="fd-page" ref={content} tabIndex={-1} role="group" aria-label={current.label}>
					<SectionHead title={current.label} intro={current.intro} />
					{message ? (
						<div className={`fd-msg fd-msg--${message.kind}`} role={message.kind === "error" ? "alert" : "status"}>
							{message.text}
						</div>
					) : null}
					{listed.length ? (
						<section className="eda-card" role="alert" aria-label="Zu korrigieren">
							<p className="fd-listhead">Bitte korrigiere {plural(listed.length, "eine Angabe", `${listed.length} Angaben`)}, dann kannst du speichern.</p>
							<ActionList items={listed.map((i) => ({ tone: "error", title: issueText(i), meta: issueTarget(i.path).where, onClick: () => openIssue(i), actionLabel: "Zur Angabe" }))} />
						</section>
					) : null}
					{current.id === "uebersicht" ? (
						<OverviewPage
							issues={issues}
							state={state}
							manage={rights.manage}
							data={effective}
							pages={visible}
							required={FIELD_KEYS.filter((k) => state.applies[k] && (FIELDS[k] as FieldDef).required).length}
							onPage={(id) => go(id)}
							todo={todo}
							onTodo={(item) => go("firma", { tab: item.tab, jump: { kind: "field", field: item.field } })}
							onLegalForm={() => go("firma", { jump: { kind: "legal" } })}
							steps={steps}
							onStep={(step) => {
								if (step.key === "form") go("firma", { jump: { kind: "question", question: "legal_form" } });
								else if (step.key === "questions") go("firma", { jump: { kind: "legal" } });
								else if (step.key === "required") {
									const first = state.missing[0];
									go("firma", first ? { tab: tabOf(FIELDS[first].section), jump: { kind: "field", field: first } } : undefined);
								} else go("einbinden");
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
							errors={errorsBy.company!}
							suggestions={sugg}
							setCompany={setCompany}
							applyValues={applyValues}
							legalOpen={legalOpen}
							setLegalOpen={setLegalOpen}
							openSections={openSections}
							setSectionOpen={setSectionOpen}
							setProfile={setProfile}
						/>
					) : null}
					{current.id === "hours" ? <HoursPage key={saved.revision ?? "neu"} {...mprops("hours")} onGoCompany={() => go("firma", { tab: "address", jump: { kind: "field", field: "state" } })} /> : null}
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
						<MainAside asideLabel="Vorschau" asideWidth="minmax(300px,2fr)" aside={<ImprintPreview data={effective} />}>
							<LegalPagesSection
								status={legal.status}
								loading={legal.loading}
								error={legal.error}
								dirty={dirty}
								canEdit={rights.manage}
								onRefresh={checkLegal}
								onLink={(k, path) => setCompany(k as FieldKey, path)}
								onGoField={(k) => go("firma", { tab: tabOf(FIELDS[k as FieldKey].section), jump: { kind: "field", field: k as FieldKey } })}
							/>
							<EmbedPage data={effective} />
						</MainAside>
					) : null}
				</div>
			</AdminShell>
		</div>
	);
}

export const pages = { "/": FirmendatenPage };
