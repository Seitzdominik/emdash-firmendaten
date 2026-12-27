/**
 * Die Bausteine dürfen nicht davon abhängen, welche Datei eine Website zuerst lädt. EmDash liest die Liste der
 * Bausteine, sobald „emdash/ui“ lädt. Lädt etwas aus diesem Paket vorher (etwa die Middleware wegen des Banner-Skripts),
 * muss die Liste trotzdem vollständig sein. Sonst fehlt der Baustein auf der Website ohne sichtbaren Fehler.
 */
import { readFileSync } from "node:fs";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BLOCKS } from "../blocks";
import { emptyData, validateData } from "../engine/schema";
import { buildSnapshot } from "../engine/snapshot";

const TYPES = BLOCKS.map((b) => b.type).sort();

const d = emptyData();
const checked = validateData({
	...d,
	profile: { ...d.profile, legal_form: "gmbh", vat_status: "standard" },
	company: { company_name: "Muster GmbH", street: "Hauptstr. 1", postal_code: "86150", city: "Augsburg", email: "info@example.com" },
});
if (!checked.ok) throw new Error(JSON.stringify(checked.issues));
const snapshot = buildSnapshot(checked.data, new Date(0));

/** Nur das Lesen aus der Datenbank ist ersetzt */
vi.mock("emdash", async (original) => ({ ...(await original<object>()), getPluginSetting: async () => snapshot, getSiteSettings: async () => null }));

const ORDERS: Record<string, string[]> = {
	"emdash-firmendaten/astro zuerst": ["emdash-firmendaten/astro", "emdash/ui"],
	"emdash/ui zuerst": ["emdash/ui", "emdash-firmendaten/astro"],
	"nur die Liste der Bausteine zuerst": ["emdash-firmendaten/block-components", "emdash/ui"],
	"emdash-firmendaten/server zuerst": ["emdash-firmendaten/server", "emdash/ui"],
};

describe.each(Object.entries(ORDERS))("Bausteine: %s", (_, order) => {
	const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
	beforeEach(() => {
		vi.resetModules();
		warn.mockClear();
	});
	afterEach(() => vi.resetModules());

	it("EmDash kennt alle Bausteine und gibt Impressum und Datenschutz aus", async () => {
		for (const entry of order) await import(/* @vite-ignore */ entry);

		const { pluginBlockComponents } = (await import(/* @vite-ignore */ "virtual:emdash/block-components" as string)) as { pluginBlockComponents: Record<string, unknown> };
		expect(Object.keys(pluginBlockComponents).filter((t) => pluginBlockComponents[t]).sort()).toEqual(TYPES);

		const { PortableText } = (await import(/* @vite-ignore */ "emdash/ui" as string)) as { PortableText: Parameters<AstroContainer["renderToString"]>[0] };
		const container = await AstroContainer.create();
		const html = await container.renderToString(PortableText, { props: { value: TYPES.map((_type) => ({ _type, _key: _type })) } });
		expect(html).toContain("undt-imprint");
		expect(html).toContain("undt-privacy-block");
		expect(html).toContain("Muster GmbH");
		expect(html).not.toContain("is missing");
		expect(warn.mock.calls.flat().join("\n")).not.toContain("is missing");
	});
});

describe("BANNER_SCRIPT ohne Komponenten", () => {
	/** Alle Dateien, die beim Laden mitkommen (ohne reine Typen und ohne import() erst zur Laufzeit) */
	const graph = (file: URL, seen = new Set<string>()): Set<string> => {
		if (seen.has(file.href)) return seen;
		seen.add(file.href);
		for (const m of readFileSync(file, "utf8").matchAll(/^(?:import|export)\s(?!type\b)(?:[^;"]*?\sfrom\s+)?"([^"]+)";/gm)) {
			if (m[1].startsWith(".")) graph(new URL(/\.\w+$/.test(m[1]) ? m[1] : `${m[1]}.ts`, file), seen);
			else seen.add(m[1]);
		}
		return seen;
	};

	it("emdash-firmendaten/server lädt weder emdash/ui noch eine .astro-Datei", () => {
		const loaded = [...graph(new URL("../server.ts", import.meta.url))];
		expect(loaded.some((f) => f.endsWith("/engine/banner.ts"))).toBe(true);
		expect(loaded.filter((f) => /^emdash|^astro|\.astro$|\/src\/astro\//.test(f))).toEqual([]);
	});

	it("ist derselbe Text wie in emdash-firmendaten/astro", async () => {
		const server = await import("../server");
		const astro = await import("../astro/index");
		expect(server.BANNER_SCRIPT).toBe(astro.BANNER_SCRIPT);
		expect(server.BANNER_SCRIPT.length).toBeGreaterThan(100);
	});
});
