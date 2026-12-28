/**
 * Werkzeuge für die KI über die echte MCP-Schnittstelle von EmDash, mit dem ganzen Plugin und einer echten Datenbank:
 * gesperrte Angaben, Rechte je Rolle, Log und die Sperre der übrigen Routen für Tokens.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createDialect } from "emdash/db/libsql";
import { EmDashRuntime } from "emdash/internal/plugin-test-runtime";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { TOKEN_ROUTES } from "../ai";
import { emptyData, validateData } from "../engine/schema";
import { PLUGIN_ID } from "../meta";
import { createPlugin } from "../plugin";

/* eslint-disable @typescript-eslint/no-explicit-any */
let runtime: any;
const plugin = createPlugin() as any;
const dir = mkdtempSync(join(tmpdir(), "emdash-firmendaten-mcp-"));
const db = { url: `file:${join(dir, "test.db")}` };
type Route = Record<string, (ctx: any) => Promise<Response>>;
/** Erst zur Laufzeit geladen: Die Quellen von EmDash brauchen Typen, die nur ein Astro-Projekt hat */
const file = (path: string): Promise<Route> => import(/* @vite-ignore */ resolve(`node_modules/emdash/src/astro/routes/api/${path}.ts`));
let mcp: Route;
let direct: Route;
let consent: Route;

const ROLES = { autorin: 30, ed: 40, chef: 50 } as const;
type Who = keyof typeof ROLES;
const account = (who: Who) => ({ id: who, email: `${who}@example.com`, name: who, role: ROLES[who], disabled: false, createdAt: new Date() });
const locals = (who: Who, tokenScopes?: string[]) => ({ emdash: new Proxy(runtime, { get: (t, k) => (typeof t[k] === "function" ? t[k].bind(t) : t[k]) }), user: account(who), tokenScopes });
const TOKEN = { Authorization: "Bearer nur-fuer-tests" };

async function tool(who: Who, name: string, args: object = {}): Promise<any> {
	const request = new Request("https://example.com/_emdash/api/mcp", {
		method: "POST",
		headers: { ...TOKEN, "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
		body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: `${PLUGIN_ID}__${name}`, arguments: args } }),
	});
	const res = await mcp.POST!({ request, locals: locals(who, [`mcp:tools:${PLUGIN_ID}`]), cache: { enabled: false } });
	const raw = await res.text();
	const { result } = JSON.parse(raw.startsWith("{") ? raw : raw.split("\n").find((l) => l.startsWith("data:"))!.slice(5));
	return result.isError ? { refused: result.content[0].text } : JSON.parse(result.content[0].text);
}

/** Route direkt aufrufen, mit Kopfzeilen nach Wahl (Token, Cookie des Admins, Passwortschutz) */
async function http(who: Who, path: string, body: object | null, headers: Record<string, string>, scopes?: string[]) {
	const method = body ? "POST" : "GET";
	const request = new Request(`https://example.com/_emdash/api/plugins/${PLUGIN_ID}/${path}`, {
		method,
		headers: { "Content-Type": "application/json", "X-EmDash-Request": "1", ...headers },
		...(body ? { body: JSON.stringify(body) } : {}),
	});
	const res = await direct[method]!({ params: { pluginId: PLUGIN_ID, path }, request, url: new URL(request.url), locals: locals(who, scopes), cache: { enabled: false } });
	return { status: res.status, body: (await res.json()) as any };
}

const IBAN = "DE89 3704 0044 0532 0130 00";
const OTHER_IBAN = "AT61 1904 3002 3457 3201";
const stored = (company: object = {}) => {
	const d = emptyData();
	const r = validateData({
		...d,
		profile: { ...d.profile, legal_form: "gmbh", vat_status: "standard" },
		company: { company_name: "Muster GmbH", street: "Hauptstr. 1", postal_code: "86150", city: "Augsburg", email: "info@muster.de", register_number: "HRB 12345", vat_id: "DE123456789", bank_iban: IBAN, ...company },
	});
	if (!r.ok) throw new Error(JSON.stringify(r.issues));
	return r.data;
};
const options = () => runtime.db.selectFrom("options").select(["name", "value"]).where("name", "like", `plugin:${PLUGIN_ID}:%`).orderBy("name").execute();
const clear = () => runtime.db.deleteFrom("options").where("name", "like", `plugin:${PLUGIN_ID}:%`).execute();
/** Wie im Admin gespeichert: mit Anmeldung, ohne Token */
async function seed() {
	await clear();
	const { body } = await http("chef", "data/save", { data: stored(), revision: null }, {});
	expect(body.data.ok).toBe(true);
	return body.data.revision as string;
}
const publicSeller = async () => JSON.parse((await options()).find((o: any) => o.name.endsWith("settings:public")).value).seller;

let revision = "";
const logged: string[] = [];
beforeAll(async () => {
	runtime = await EmDashRuntime.create({
		config: { database: { entrypoint: "emdash/db/libsql", config: db, type: "sqlite" } },
		plugins: [plugin],
		migrationMode: "auto",
		createDialect: () => createDialect(db as never),
		createStorage: null,
		sandboxEnabled: false,
		siteInfo: { url: "https://example.com" },
		sandboxedPluginEntries: [],
		createSandboxRunner: null,
		createScheduler: null,
	} as never);
	for (const who of Object.keys(ROLES) as Who[]) {
		const { id, email, name, role } = account(who);
		await runtime.db.insertInto("users").values({ id, email, name, role, email_verified: 1, disabled: 0 } as never).execute();
	}
	mcp = await file("mcp");
	direct = await file("plugins/[pluginId]/[...path]");
	consent = await file("admin/plugins/[id]/mcp");
	const request = new Request("https://example.com/", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: true }) });
	expect((await consent.PUT!({ params: { id: PLUGIN_ID }, request, locals: locals("chef") })).status).toBe(200);
}, 60_000);
afterAll(async () => {
	await runtime?.db.destroy();
	rmSync(dir, { recursive: true, force: true });
});
beforeEach(async () => {
	revision = await seed();
	logged.length = 0;
	for (const m of ["info", "warn"] as const) vi.spyOn(console, m).mockImplementation((...a) => void logged.push(JSON.stringify(a)));
});
afterEach(() => void vi.restoreAllMocks());

const GROUPS: Record<string, object> = {
	Bankverbindung: { company: { bank_iban: OTHER_IBAN } },
	Kontoinhaber: { company: { bank_account_holder: "Jemand Anders" } },
	Firmenname: { company: { company_name: "Andere GmbH" } },
	Anschrift: { company: { street: "Neue Str. 2" } },
	Land: { company: { country: "Österreich" } },
	"E-Mail": { company: { email: "jemand@example.net" } },
	Steuernummer: { company: { tax_number: "123/456/78901" } },
	"USt-IdNr.": { company: { vat_id: "DE999999999" } },
	"W-IdNr.": { company: { business_id: "DE123456789-00001" } },
	Kleinunternehmer: { profile: { vat_status: "small_business" } },
	Rechtsform: { profile: { legal_form: "ug" } },
	Register: { company: { register_number: "HRB 99999" } },
	Vertretung: { company: { representatives: "Jemand Anders" } },
	Datenschutz: { company: { dpo_email: "jemand@example.net" } },
	Rechtsseiten: { company: { page_imprint: "https://example.net/" } },
	"Hinweis zur Umsatzsteuer": { modules: { prices: { vat_note: false } } },
	"Eigener Text zur Umsatzsteuer": { modules: { prices: { footnote: "Ohne Umsatzsteuer" } } },
	"IBAN im Infobanner": { modules: { banner: { text: `Unser Konto: ${OTHER_IBAN}` } } },
	"IBAN in einer Antwort": { modules: { faq: { items: [{ group: "", question: "Konto?", answer: OTHER_IBAN.replaceAll(" ", "\u00a0") }] } } },
	"Konto und BLZ im Infobanner": { modules: { banner: { text: "Konto 532013000, BLZ 37040044" } } },
	"IBAN aus ähnlichen Zeichen": { modules: { prices: { intro: "ᎠᎬ89 37O4 OO44 O532 O13O OO" } } },
	"umgedrehte IBAN im Infobanner": { modules: { banner: { text: `Konto: \u202e${[...OTHER_IBAN].reverse().join("")}\u202c` } } },
	"Banner nach außen": { modules: { banner: { link_url: "https://example.net/" } } },
	"Kontaktformular nach außen": { company: { contact_form_url: "https://example.net/" } },
	"Website nach außen": { company: { website: "https://example.net/" } },
	Suchmaschinen: { modules: { seo: { output_mode: "never" } } },
	Rollen: { settings: { roles: ["editor", "author"] } },
	"Bereiche an und aus": { settings: { modules: { banner: false } } },
};

describe("Werkzeug update", () => {
	it.each(Object.entries(GROUPS))("%s: gesperrt für Admin und Redaktion, nichts gespeichert", async (_name, change) => {
		const before = await options();
		for (const who of ["chef", "ed"] as const) {
			const res = await tool(who, "update", { ...change, revision });
			expect(res).toMatchObject({ ok: false, error: "LOCKED" });
			expect(res.message).toContain("Das ändert nur ein Mensch im Admin unter Firmendaten");
			expect(res.fields).toHaveLength(1);
			expect(res.link).toContain("/_emdash/admin/plugins/firmendaten");
		}
		expect(await options()).toEqual(before);
	});
	it("gemischter Aufruf: alles abgelehnt, auch die erlaubte Telefonnummer", async () => {
		const before = await options();
		const res = await tool("chef", "update", { company: { phone: "0821 999", bank_iban: OTHER_IBAN, bank_bic: "COBADEFFXXX" }, modules: { banner: { enabled: true, text: "Neu" } }, revision });
		expect(res.fields.map((f: any) => f.field)).toEqual(["company.bank_iban", "company.bank_bic"]);
		expect(res.message).toContain("auch nicht der Rest");
		expect(JSON.stringify(res)).not.toContain("AT61");
		expect(await options()).toEqual(before);
		expect((await publicSeller()).bank.iban).toBe(IBAN);
	});
	it("Zeichen für die Schreibrichtung: Die Absage nennt das Zeichen, wiederholt den Text aber nicht", async () => {
		const res = await tool("chef", "update", { modules: { banner: { text: "Neu \u202e10 23" } }, revision });
		expect(res.fields).toMatchObject([{ field: "modules.banner.text", reason: "Das unsichtbare Zeichen U+202E ist nicht erlaubt. Es ändert die Schreibrichtung." }]);
		expect(res.message).toContain("U+202E");
		expect(JSON.stringify(res)).not.toContain("\u202e");
	});
	it("der Link führt zum Feld", async () => {
		expect((await tool("chef", "update", { company: { bank_iban: OTHER_IBAN }, revision })).link).toMatch(/\/_emdash\/admin\/plugins\/firmendaten#feld=bank_iban$/);
	});
	it("Erlaubtes wird gespeichert, unverändert mitgeschickte Bankdaten stören nicht", async () => {
		const { data } = await tool("chef", "get");
		const company = { ...data.company, phone: "0821 555", website: "https://example.com", bank_iban: "DE89370400440532013000" };
		const modules = { hours: { note: "Nach Vereinbarung" }, banner: { enabled: true, text: "Betriebsurlaub", link_url: "/kontakt" }, prices: { intro: "Preise" }, social: { new_tab: true }, faq: { open_first: true } };
		const res = await tool("chef", "update", { profile: data.profile, company, modules, settings: data.settings, revision });
		expect(res.ok).toBe(true);
		const after = (await tool("chef", "get")).data;
		expect(after.company).toEqual({ ...data.company, phone: "0821 555", website: "https://example.com" });
		expect(after.modules.banner).toMatchObject({ enabled: true, text: "Betriebsurlaub" });
		expect(await publicSeller()).toMatchObject({ contact: { phone: "0821 555" }, bank: { iban: IBAN } });
	});
	it("Redaktion: Kontakt und Bereiche ja, Karten nein; Autor:in ohne Freigabe gar nichts", async () => {
		expect(await tool("ed", "update", { company: { maps_google: "https://maps.example.net/x" }, revision })).toMatchObject({ ok: false, error: "FORBIDDEN", fields: ["company.maps_google"] });
		expect(await tool("ed", "update", { company: { phone: "0821 999" }, modules: { faq: { items: [{ group: "", question: "Wann?", answer: "Jetzt" }] } }, revision })).toMatchObject({ ok: true });
		expect(await tool("autorin", "update", { company: { phone: "0821 111" }, revision })).toMatchObject({ ok: false, error: "FORBIDDEN" });
	});
	it("Unbekanntes und veraltete Revision bleiben Fehler", async () => {
		expect(await tool("chef", "update", { company: { neu: "x" }, revision })).toMatchObject({ ok: false, error: "INVALID" });
		expect(await tool("chef", "update", { modules: { seo: { neu: 1 } }, revision })).toMatchObject({ ok: false, error: "INVALID" });
		expect(await tool("chef", "update", { company: { phone: "0821 999" }, revision: "alt" })).toMatchObject({ ok: false, error: "CONFLICT" });
	});
	it("ohne Änderung wird nichts gespeichert, die Revision bleibt", async () => {
		const before = await options();
		const { data } = await tool("chef", "get");
		for (const change of [{}, { company: {} }, { company: JSON.parse('{"__proto__":{"phone":"0821 999"}}') }, { modules: { banner: {} } }, data]) {
			const { schemaVersion: _, ...input } = change;
			expect(await tool("chef", "update", { ...input, revision })).toMatchObject({ ok: true, changed: [], revision });
		}
		expect(await tool("chef", "update", { revision: "alt" })).toMatchObject({ ok: false, error: "CONFLICT" });
		expect(await options()).toEqual(before);
		expect(logged.filter((l) => l.includes("KI-Zugriff"))).toEqual([]);
		expect(await tool("chef", "update", { company: { phone: "0821 999" }, revision })).toMatchObject({ ok: true, changed: ["company.phone"] });
	});
	it("unlesbare gespeicherte Daten überschreibt die KI nicht mit leeren", async () => {
		const name = (await options()).find((o: any) => o.name.endsWith(":data")).name;
		await runtime.db.updateTable("options").set({ value: JSON.stringify({ ...stored(), fremd: 1 }) }).where("name", "=", name).execute();
		const before = await options();
		const { revision: rev } = await tool("chef", "get");
		expect(await tool("chef", "update", { company: { phone: "0821 999" }, revision: rev })).toMatchObject({ ok: false, error: "UNREADABLE" });
		expect(await options()).toEqual(before);
	});
	it("Log: Feldnamen und Zeitpunkt, keine Werte; Abgelehntes auch", async () => {
		await tool("chef", "update", { company: { phone: "0821 999", email: "info@muster.de" }, modules: { banner: { text: "Geheimer Text" } }, revision });
		await tool("chef", "update", { company: { bank_iban: OTHER_IBAN }, revision });
		const own = logged.filter((l) => l.includes("KI-Zugriff"));
		expect(own).toHaveLength(2);
		expect(own[0]).toContain('"fields":["company.phone","modules.banner.text"]');
		expect(own[1]).toContain('"fields":["company.bank_iban"]');
		for (const l of own) {
			expect(l).toMatch(/"at":"\d{4}-\d\d-\d\dT/);
			expect(l).not.toMatch(/999|Geheim|AT61|muster/);
		}
	});
	it("schema nennt nur als änderbar, was update auch annimmt", async () => {
		const { fields, modules } = await tool("chef", "schema");
		const editable = (key: string) => fields.find((f: any) => f.key === key).editable;
		expect([editable("phone"), editable("website"), editable("street"), editable("email"), editable("bank_iban"), editable("company_name")]).toEqual([true, true, false, false, false, false]);
		expect([modules.banner.editable, modules.seo.editable]).toEqual([true, false]);
		expect([modules.banner.locked, modules.prices.locked]).toEqual([[], ["vat_note", "footnote"]]);
	});
});

describe("Tokens gegen die Routen", () => {
	it("offen sind genau die Routen hinter den Werkzeugen", () => {
		expect([...TOKEN_ROUTES].sort()).toEqual(["data/get", "mcp/check", "mcp/placeholders", "mcp/schema", "mcp/update"]);
		expect([...new Set(Object.values(plugin.mcp.tools as Record<string, { route: string }>).map((t) => t.route))].sort()).toEqual([...TOKEN_ROUTES].sort());
	});
	const LOCKED = Object.keys(plugin.routes).filter((r) => !TOKEN_ROUTES.has(r));
	it("alle übrigen Routen sind dabei", () => {
		expect(LOCKED.sort()).toEqual(["data/save", "legal/status", "onboarding/mark", "transfer/backup", "transfer/import", "transfer/preview", "transfer/undo"]);
	});
	it.each(LOCKED)("%s: mit Token gesperrt, auch für Admins", async (route) => {
		const before = await options();
		const body = plugin.routes[route].methods?.includes("POST") ? { data: stored({ bank_iban: OTHER_IBAN }), revision } : null;
		for (const Authorization of ["Bearer ec_pat_test", "bearer x"]) {
			const res = await http("chef", route, body, { Authorization }, ["admin"]);
			expect([res.status, res.body.error.code]).toEqual([403, "TOKEN_NOT_ALLOWED"]);
		}
		expect(await options()).toEqual(before);
	});
	it("mcp/update direkt mit Token: dieselbe Sperre wie über das Werkzeug", async () => {
		const res = await http("chef", "mcp/update", { company: { bank_iban: OTHER_IBAN }, revision }, TOKEN, ["admin"]);
		expect(res.body.data).toMatchObject({ ok: false, error: "LOCKED" });
		expect((await publicSeller()).bank.iban).toBe(IBAN);
	});
	it("im Admin geht alles weiter, auch mit Passwortschutz der Website (Basic)", async () => {
		const res = await http("chef", "data/save", { data: stored({ bank_iban: OTHER_IBAN }), revision }, { Authorization: "Basic eDp5" });
		expect(res.body.data.ok).toBe(true);
		expect((await publicSeller()).bank.iban).toBe(OTHER_IBAN);
		expect((await http("chef", "transfer/backup", null, {})).status).toBe(200);
	});
});
