import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CAPABILITIES, PLUGIN_ID, VERSION } from "../meta";

const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
	name: string;
	version: string;
	exports: Record<string, string>;
};

describe("Paket", () => {
	it("Version im Plugin entspricht package.json", () => {
		expect(VERSION).toBe(pkg.version);
	});
	it("Einträge im Descriptor zeigen auf vorhandene Exporte", async () => {
		const src = readFileSync(new URL("../index.ts", import.meta.url), "utf8");
		for (const m of src.matchAll(/"(emdash-firmendaten\/[a-z-]+)"/g)) {
			const sub = `./${m[1].split("/")[1]}`;
			expect(pkg.exports[sub], sub).toBeTruthy();
			expect(() => readFileSync(new URL(`../../${pkg.exports[sub]}`, import.meta.url))).not.toThrow();
		}
		expect(pkg.name).toBe("emdash-firmendaten");
		expect(PLUGIN_ID).toBe("firmendaten");
	});
	it("Server-Export ohne EmDash-Laufzeit beim Import", () => {
		expect(pkg.exports["./server"]).toBe("./src/server.ts");
		const src = readFileSync(new URL("../server.ts", import.meta.url), "utf8");
		expect(src).not.toMatch(/^import [^;]*from "emdash";/m);
		expect(src).not.toMatch(/from "astro/);
	});
	it("verlangt keine Schreibrechte auf Inhalte", () => {
		expect(CAPABILITIES).not.toContain("content:write");
		expect(CAPABILITIES).toContain("hooks.page-fragments:register");
	});
});
