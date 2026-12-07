/**
 * Phase 3 (Komfort): Berufsdaten und Kammer-Vorschlag, Prüfung der Rechtsseiten, „Zu erledigen“ und Erststart,
 * Sichern & Übertragen samt Import aus dem WP-Plugin, Rollen. Fälle nach test-berufe.php, test-overview.php
 * und test-transfer.php des WP-Plugins.
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { audit, type AuditIssue } from "../audit";
import { LEGAL_PAGES, legalIssues, legalNeeded, normalizePath, pageStatus, readContent, targetsFor, type FoundPage, type LegalPageStatus } from "../legal";
import { DEFAULT_ROLES, EDITOR_ROLES, MIN_EDITOR_LEVEL, roleMayEdit } from "../modules";
import { canApplyChamber, chamberSuggestion, chamberValues, chambers, professionFor, rules, schemaTypeFor, titleGroups } from "../professions";
import { FIELDS, tabOf } from "../register";
import { emptyData, validateData, type FirmendatenData } from "../schema";
import { createStore } from "../store";
import { onboardingSteps, todoItems } from "../todo";
import { applyImport, exportPayload, MAX_IMPORT_BYTES, parseImport, preview, type ParsedImport } from "../transfer";

function data(patch: (d: FirmendatenData) => void = () => undefined): FirmendatenData {
	const d = emptyData();
	patch(d);
	return d;
}

// ------------------------------------------------------------------ Berufe

describe("Berufsdaten", () => {
	it("die erzeugte Datei entspricht data/berufe.json", () => {
		const script = fileURLToPath(new URL("../../../scripts/build-berufe.mjs", import.meta.url));
		expect(() => execFileSync(process.execPath, [script, "--check"], { stdio: "pipe" })).not.toThrow();
	});

	it("erkennt Bezeichnungen in beiden Formen", () => {
		expect(professionFor("Ärztin")).toBe("arzt");
		expect(professionFor(" Zahnarzt ")).toBe("zahnarzt");
		expect(professionFor("Gärtner")).toBe("");
		const all = titleGroups().flatMap((g) => g.titles);
		expect(all).toContain("Rechtsanwältin");
		expect(new Set(all).size).toBe(all.length);
	});

	it("Landeskammern erst mit Bundesland", () => {
		expect(chambers("arzt", "")).toEqual({});
		const by = chambers("arzt", "BY");
		expect(Object.keys(by).length).toBeGreaterThan(0);
		for (const k of Object.values(by)) expect(k.laender).toContain("BY");
	});

	it("Regelungen ohne Doppelte, mit Kammer ergänzt", () => {
		const bund = rules("arzt");
		expect(bund.map((r) => r.text)).toContain("Bundesärzteordnung (BÄO)");
		const id = Object.keys(chambers("arzt", "BY"))[0]!;
		const mit = rules("arzt", id);
		expect(mit.length).toBeGreaterThan(bund.length);
		expect(new Set(mit.map((r) => r.text)).size).toBe(mit.length);
		const values = chamberValues("arzt", id);
		expect(values.chamber_ref).toBe(id);
		expect(values.chamber_name).toBeTruthy();
		expect(values.prof_rules.split("\n")).toHaveLength(mit.length);
	});

	it("Vorschlag merkt Übernahme und spätere Änderungen", () => {
		const id = Object.keys(chambers("arzt", "BY"))[0]!;
		const values = chamberValues("arzt", id);
		const s = chamberSuggestion({ job_title: "Arzt", state: "BY", ...values });
		expect(s.applied).toBe(id);
		expect(s.changed).toEqual({});
		const changed = chamberSuggestion({ job_title: "Arzt", state: "BY", ...values, chamber_name: "Andere Kammer" });
		expect(changed.changed.chamber_name).toBe(values.chamber_name);
		// Nach Umzug passt die übernommene Kammer nicht mehr
		expect(chamberSuggestion({ job_title: "Arzt", state: "HH", ...values }).applied).toBe("");
		expect(canApplyChamber(s, id)).toBe(true);
		expect(canApplyChamber(s, "gibt-es-nicht")).toBe(false);
		expect(canApplyChamber(chamberSuggestion({ job_title: "Gärtner" }), "")).toBe(false);
	});

	it("schema.org-Typ aus dem Beruf", () => {
		expect(schemaTypeFor("Zahnärztin")).toBe("Dentist");
		expect(schemaTypeFor("Steuerberater")).toBe("AccountingService");
		expect(schemaTypeFor("Gärtner")).toBe("");
	});
});

// ------------------------------------------------------------------ Rechtsseiten

const COLLECTIONS = [
	{ slug: "pages", urlPattern: "/pages/{slug}" },
	{ slug: "posts", urlPattern: "/posts/{slug}" },
	{ slug: "rechtliches", urlPattern: null },
];

function found(over: Partial<FoundPage> & { text?: string; blocks?: string[] }): FoundPage {
	return {
		collection: "pages",
		id: "p1",
		title: over.title ?? "Seite",
		status: over.status ?? "published",
		content: { text: over.text ?? "", blocks: new Set(over.blocks ?? []) },
	};
}

const imprintDef = LEGAL_PAGES.find((p) => p.key === "page_imprint")!;
const withImprint = (path: string) => data((d) => (d.company.page_imprint = path));

describe("Rechtsseiten", () => {
	it("Pfade nur von dieser Website", () => {
		expect(normalizePath("/impressum/?x=1#a")).toBe("/impressum");
		expect(normalizePath("//evil.test/x")).toBeNull();
		expect(normalizePath("https://example.test/")).toBeNull();
		expect(normalizePath("/")).toBe("/");
	});

	it("Pfad zu Collection und Slug, auch ohne URL-Muster", () => {
		expect(targetsFor("/pages/impressum", COLLECTIONS)).toEqual([{ collection: "pages", slug: "impressum" }]);
		expect(targetsFor("/rechtliches/impressum", COLLECTIONS)).toEqual([{ collection: "rechtliches", slug: "impressum" }]);
		expect(targetsFor("/impressum", COLLECTIONS)).toEqual([]);
		expect(targetsFor("/pages/a/b", COLLECTIONS)).toEqual([]);
	});

	it("liest Text und Bausteine aus Portable Text", () => {
		const c = readContent([
			{ _type: "block", _key: "a", children: [{ _type: "span", text: "Angaben gemäß § 5 TMG" }] },
			{ _type: "undt-imprint", _key: "b" },
		]);
		expect(c.text).toContain("§ 5 TMG");
		expect(c.blocks.has("undt-imprint")).toBe(true);
		expect(c.text).not.toContain("_key");
	});

	it("Zustände einer verknüpften Seite", () => {
		expect(pageStatus(imprintDef, data(), null).state).toBe("unset");
		expect(pageStatus(imprintDef, withImprint("https://example.test/impressum"), null).state).toBe("external");
		expect(pageStatus(imprintDef, withImprint("/pages/impressum"), null).state).toBe("not_found");
		expect(pageStatus(imprintDef, withImprint("/pages/impressum"), found({ status: "draft" })).state).toBe("draft");
		expect(pageStatus(imprintDef, withImprint("/pages/impressum"), found({ blocks: ["undt-imprint"] })).state).toBe("block");
		expect(pageStatus(imprintDef, withImprint("/pages/impressum"), found({ title: "Impressum" })).state).toBe("text");
		expect(pageStatus(imprintDef, withImprint("/pages/kontakt"), found({ title: "Kontakt", text: "Schreib uns" })).state).toBe("wrong");
	});

	it("findet veraltete Inhalte", () => {
		const s = pageStatus(
			imprintDef,
			withImprint("/pages/impressum"),
			found({ title: "Impressum", text: "Angaben gemäß § 5 TMG. Plattform: https://ec.europa.eu/consumers/odr/ und § 55 Abs. 2 RStV" }),
		);
		expect(s.findings.sort()).toEqual(["odr", "rstv", "tmg"]);
	});

	it("Barrierefreiheit nur bei Verbrauchern ohne Ausnahme", () => {
		expect(legalNeeded("page_accessibility", data())).toBe(false);
		expect(legalNeeded("page_accessibility", data((d) => (d.profile.sells_to_consumers = true)))).toBe(true);
		expect(legalNeeded("page_accessibility", data((d) => Object.assign(d.profile, { sells_to_consumers: true, bfsg_exempt: true })))).toBe(false);
	});

	it("Einträge für „Zu erledigen“, veraltete Inhalte nur einmal", () => {
		const d = withImprint("/pages/impressum");
		const a = pageStatus(imprintDef, d, found({ status: "draft", text: "§ 5 TMG" }));
		const privacy = LEGAL_PAGES.find((p) => p.key === "page_privacy")!;
		const b = pageStatus(privacy, data((x) => (x.company.page_privacy = "/pages/datenschutz")), found({ title: "Datenschutz", text: "§ 5 TMG" }));
		const issues = legalIssues([a, b], (p: LegalPageStatus) => `/edit/${p.id}`);
		expect(issues.filter((i) => i.title.includes("nicht veröffentlicht"))).toHaveLength(1);
		expect(issues.filter((i) => i.title.includes("TMG"))).toHaveLength(1);
		expect(issues.every((i) => i.edit?.startsWith("/edit/"))).toBe(true);
	});
});

// ------------------------------------------------------------------ Zu erledigen und Erststart

describe("Zu erledigen", () => {
	const ctx = (over: Partial<Parameters<typeof todoItems>[1]> = {}) => ({
		canEdit: () => true,
		has: () => false,
		suggestion: () => undefined,
		manage: true,
		...over,
	});

	it("fasst fehlende Angaben je Abschnitt zusammen", () => {
		const d = data((x) => (x.profile.legal_form = "gmbh"));
		const issues = audit(d);
		const items = todoItems(issues, ctx());
		const missing = issues.filter((i) => i.kind === "missing").length;
		expect(missing).toBeGreaterThan(2);
		expect(items.length).toBeLessThan(issues.length);
		const bundled = items.find((i) => i.action === "complete");
		expect(bundled?.title).toMatch(/^\d+ .* fehlen$/);
	});

	it("Aktionen: Seite bearbeiten, Übernehmen, nur Administratoren", () => {
		const issue: AuditIssue = { level: "warning", title: "T", detail: "D. Mehr", basis: "", field: "page_imprint", tab: tabOf(FIELDS.page_imprint.section), edit: "/x" };
		expect(todoItems([issue], ctx())[0]!.action).toBe("edit_page");
		expect(todoItems([issue], ctx({ manage: false }))[0]!.action).toBe("choose_page");
		const vat: AuditIssue = { ...issue, field: "vat_id", tab: tabOf(FIELDS.vat_id.section), edit: undefined };
		expect(todoItems([vat], ctx({ suggestion: () => ({ label: "x" }) }))[0]!.action).toBe("apply");
		const item = todoItems([vat], ctx({ canEdit: () => false, has: () => true }))[0]!;
		expect(item.action).toBe("check");
		expect(item.adminOnly).toBe(true);
		expect(item.desc).toBe("D.");
	});

	it("Erststart: Schritte der Reihe nach", () => {
		const fresh = onboardingSteps({ setUp: false, missing: 5, formLabel: "", imprintEmbedded: false });
		expect(fresh.map((s) => s.state)).toEqual(["current", "open", "open", "open"]);
		const half = onboardingSteps({ setUp: true, missing: 2, formLabel: "GmbH", imprintEmbedded: false });
		expect(half.map((s) => s.state)).toEqual(["done", "done", "current", "open"]);
		expect(half[0]!.desc).toBe("GmbH");
		const done = onboardingSteps({ setUp: true, missing: 0, formLabel: "GmbH", imprintEmbedded: true });
		expect(done.every((s) => s.state === "done")).toBe(true);
	});
});

// ------------------------------------------------------------------ Sichern & Übertragen

/** Export des WP-Plugins mit den Beispieldaten aus dev/seed.php (Wahrheitswerte als 1/0, Seiten als IDs). */
function wpExport(): Record<string, unknown> {
	const slots = [
		{ from: "09:00", to: "12:30" },
		{ from: "14:00", to: "18:00" },
	];
	const days: Record<string, unknown> = {};
	for (const d of ["mon", "tue", "wed", "thu", "fri"]) days[d] = { closed: 0, slots };
	days.sat = { closed: 0, slots: [{ from: "10:00", to: "14:00" }] };
	days.sun = { closed: 1, slots: [] };
	return {
		format: "unternehmensdaten",
		schema: 1,
		plugin_version: "0.6.1",
		exported: "2026-11-30T10:00:00+00:00",
		site: "https://playground.test",
		options: {
			undt_profile: { legal_form: "gmbh", vat_status: "standard", sells_to_consumers: 1, vsbg_participation: "no", has_editorial: 1 },
			undt_company: {
				company_name: "Playground GmbH",
				street: "Teststraße 7",
				postal_code: "10115",
				city: "Berlin",
				email: "info@playground.test",
				phone: "+49 30 1234567",
				register_court: "Amtsgericht Berlin-Charlottenburg",
				register_number: "HRB 123456 B",
				representatives: "Erika Mustermann\nMax Mustermann",
				vat_id: "DE123456789",
				editorial_name: "Erika Mustermann",
				page_imprint: 12,
				page_privacy: "0",
			},
			undt_hours: {
				days,
				suffix: "Uhr",
				closed_label: "geschlossen",
				note: "Termine außerhalb der Öffnungszeiten nach Vereinbarung.",
				special: [
					{ date: "2026-12-24", closed: 1, from: "", to: "", note: "Heiligabend" },
					{ date: "2026-12-31", closed: 0, from: "09:00", to: "13:00", note: "Silvester" },
					{ date: "kein-datum", closed: 1, from: "", to: "", note: "kaputt" },
				],
			},
			undt_prices: {
				items: [
					{ group: "Beratung", label: "Erstgespräch", price: "kostenfrei", note: "bis 30 Minuten" },
					{ group: "Workshops", label: "Tagesworkshop", price: "750,00 €", note: "bis 8 Personen" },
				],
				intro: "Ein Auszug aus unserem Leistungsangebot.",
				footnote: "Alle Preise inklusive Umsatzsteuer.",
			},
			undt_social: {
				items: [
					{ platform: "linkedin", label: "", url: "https://example.test/company/playground" },
					{ platform: "mastodon", label: "Mastodon", url: "https://example.test/@playground" },
				],
				rel_me: 1,
				new_tab: 0,
			},
			undt_faq: {
				items: [{ group: "Allgemein", question: "Wie erreiche ich Sie?", answer: "Telefonisch oder per E-Mail." }],
				style: "details",
				open_first: 1,
				schema: 0,
			},
			undt_banner: { enabled: 1, type: "warning", text: "Vom 24.12. bis zum 02.01. geschlossen.", link_text: "", link_url: "", dismissible: 1, auto_output: 1 },
			undt_seo: { output_mode: "auto", schema_type: "ProfessionalService", price_range: "€€", geo_lat: "52.520008", geo_lng: "13.404954", with_hours: 1, with_social: 1 },
			undt_settings: { modules: { hours: 1, prices: 1, social: 1, faq: 0, banner: 1, seo: 1 }, keep_data: 1, roles: ["editor", "shop_manager"] },
		},
	};
}

function parsedOf(payload: unknown): ParsedImport {
	const res = parseImport(payload);
	if (!res.ok) throw new Error(res.message);
	return res.parsed;
}

describe("Import aus dem WP-Plugin", () => {
	it("liest alle Bereiche, Wahrheitswerte aus 1/0", () => {
		const p = parsedOf(wpExport());
		expect(p.source).toBe("wordpress");
		expect(p.parts.company?.profile.sells_to_consumers).toBe(true);
		expect(p.parts.company?.company.company_name).toBe("Playground GmbH");
		expect(p.parts.modules.hours?.days.sun.closed).toBe(true);
		expect(p.parts.modules.social?.rel_me).toBe(true);
		expect(p.parts.modules.banner?.enabled).toBe(true);
		expect(p.parts.settings?.modules.faq).toBe(false);
	});

	it("Seiten-IDs werden nicht übernommen, sondern gemeldet", () => {
		const p = parsedOf(wpExport());
		expect(p.parts.company?.company.page_imprint).toBeUndefined();
		expect(p.dropped.company).toContain("Seite: Impressum: neu verknüpfen");
		expect(p.dropped.company?.some((x) => x.includes("Datenschutz"))).toBe(false);
	});

	it("ungültige Einträge fallen weg, der Rest bleibt", () => {
		const p = parsedOf(wpExport());
		expect(p.parts.modules.hours?.special).toHaveLength(2);
		expect(p.dropped.hours?.length).toBeGreaterThan(0);
	});

	it("Rollen: nur solche, die es hier gibt", () => {
		const p = parsedOf(wpExport());
		expect(p.parts.settings?.roles).toEqual(["editor"]);
		expect(p.dropped.settings).toEqual(["Rolle Shop-Manager: gibt es hier nicht"]);
		const none = wpExport();
		(none.options as Record<string, Record<string, unknown>>).undt_settings!.roles = [];
		expect(parsedOf(none).parts.settings?.roles).toEqual([]);
	});

	it("Vorschau und Einspielen; verknüpfte Seiten bleiben", () => {
		const current = data((d) => {
			d.company.page_imprint = "/pages/impressum";
			d.company.company_name = "Alt GmbH";
		});
		const p = parsedOf(wpExport());
		const pv = preview(current, p);
		const company = pv.find((a) => a.key === "company")!;
		expect(company.state).toBe("change");
		expect(company.diff.length).toBeLessThanOrEqual(3);
		expect(pv.find((a) => a.key === "settings")!.diff.some((d) => d.k === "Wer pflegen darf")).toBe(false);
		const res = applyImport(current, p, ["company", "hours", "settings"]);
		expect(res.ok).toBe(true);
		if (!res.ok) return;
		expect(res.data.company.company_name).toBe("Playground GmbH");
		expect(res.data.company.page_imprint).toBe("/pages/impressum");
		expect(res.data.modules.prices).toEqual(current.modules.prices);
		expect(res.data.settings.modules.faq).toBe(false);
	});

	it("lehnt fremde und neuere Dateien ab", () => {
		expect(parseImport({ format: "etwas" }).ok).toBe(false);
		expect(parseImport({ ...wpExport(), schema: 2 }).ok).toBe(false);
		expect(parseImport({ format: "unternehmensdaten", schema: 1, options: {} }).ok).toBe(false);
		expect(parseImport({ format: "firmendaten", schema: 99, data: {} }).ok).toBe(false);
		expect(MAX_IMPORT_BYTES).toBe(2 * 1024 * 1024);
	});
});

describe("Eigene Sicherung", () => {
	it("Hin und zurück ohne Verlust", () => {
		const d = data((x) => {
			x.profile.legal_form = "gmbh";
			x.company.company_name = "Rund GmbH";
			x.company.page_imprint = "/pages/impressum";
			x.modules.faq.items = [{ group: "", question: "Frage?", answer: "Antwort." }];
			x.settings.roles = ["editor", "author"];
		});
		const p = parsedOf(JSON.parse(JSON.stringify(exportPayload(d, "https://a.test"))));
		expect(p.source).toBe("emdash");
		expect(preview(d, p).every((a) => a.state === "same")).toBe(true);
		const res = applyImport(emptyData(), p, ["company", "faq", "settings"]);
		expect(res.ok && res.data.company.page_imprint).toBe("/pages/impressum");
		expect(res.ok && res.data.settings.roles).toEqual(["editor", "author"]);
	});
});

// ------------------------------------------------------------------ Rollen

describe("Rollen", () => {
	it("Voreinstellung Redakteure, auch für ältere Daten", () => {
		expect(emptyData().settings.roles).toEqual(DEFAULT_ROLES);
		const old = JSON.parse(JSON.stringify(emptyData())) as { settings: Record<string, unknown> };
		delete old.settings.roles;
		const res = validateData(old);
		expect(res.ok && res.data.settings.roles).toEqual(["editor"]);
	});

	it("nur bekannte Rollen, jede einmal", () => {
		const bad = (roles: unknown) => validateData({ ...emptyData(), settings: { ...emptyData().settings, roles } }).ok;
		expect(bad(["admin"])).toBe(false);
		expect(bad(["editor", "editor"])).toBe(false);
		expect(bad([])).toBe(true);
	});

	it("genaue Stufe wie die Rolle in WP", () => {
		expect(roleMayEdit(EDITOR_ROLES.editor.level, ["editor"])).toBe(true);
		expect(roleMayEdit(EDITOR_ROLES.author.level, ["editor"])).toBe(false);
		expect(roleMayEdit(EDITOR_ROLES.author.level, ["editor", "author"])).toBe(true);
		expect(roleMayEdit(EDITOR_ROLES.editor.level, [])).toBe(false);
		// Mitarbeitende (20) und Abonnenten (10) nie
		expect(roleMayEdit(20, ["editor", "author"])).toBe(false);
		expect(MIN_EDITOR_LEVEL).toBe(30);
	});

	it("Store bleibt unberührt", () => {
		expect(createStore(emptyData()).has("company_name")).toBe(false);
	});
});
