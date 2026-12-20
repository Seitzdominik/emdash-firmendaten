import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BANNER_SCRIPT } from "../engine/banner";

/**
 * Seiten mit Content-Security-Policy (etwa Kasse und Konto im Starter) erlauben das Infobanner-Skript per Hash.
 * Ändert sich der Text, ändert sich der Hash: dann bewusst hier nachziehen und im CHANGELOG melden, damit
 * die Seiten ihre CSP anpassen.
 */
const CSP_HASH = "sha256-Ixq8xYYNAIfBEFvUZBR9lw0TMM0fK1DEIs8h/2Iq+kg=";

const src = (p: string) => readFileSync(join(import.meta.dirname, "..", p), "utf8");

describe("Infobanner-Skript für CSP-Hash", () => {
	it("aus emdash-firmendaten/astro exportiert", () => {
		expect(src("astro/index.ts")).toMatch(/^export \{ BANNER_SCRIPT \} from "\.\.\/engine\/banner";$/m);
	});

	it("fester Text ohne „</“, Hash unverändert", () => {
		expect(BANNER_SCRIPT).not.toContain("</");
		expect(`sha256-${createHash("sha256").update(BANNER_SCRIPT, "utf8").digest("base64")}`).toBe(CSP_HASH);
	});

	it("Fragment und Baustein liefern genau diesen Text aus", () => {
		expect(src("plugin.ts")).toContain('kind: "inline-script", placement: "body:start", key: "firmendaten-banner-script", code: BANNER_SCRIPT }');
		expect(src("astro/Banner.astro")).toContain("<script is:inline set:html={BANNER_SCRIPT} />");
	});
});
