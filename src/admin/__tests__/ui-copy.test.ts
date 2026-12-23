/**
 * src/admin/ui ist eine unveränderte Kopie der Bausteine aus emdash-smtp (Mail-Pilot nach UI-Leitfaden). Jede Datei
 * hat eine Kopfzeile mit Quelle; der Rest muss Byte für Byte dem Stand im Pilot entsprechen. Neue Fassung: im Pilot
 * ändern, neu kopieren und die Prüfsummen hier bewusst nachziehen.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SOURCE = "emdash-smtp 3eb6e58 (Branch admin-scrollposition)";
/** SHA-256 der Dateien im Pilot (git show 3eb6e58:src/admin/ui/<datei>) */
const PILOT: Record<string, string> = {
	"actions.tsx": "491a3d80bbae0e7fbc85c95db5882bba986e1697d01dfa919f43899c25691b82",
	"button.tsx": "70addec01bc21c9b2234d74bb60bc2b1632703b1f8da7cc1044930a3516e931e",
	"confirm.tsx": "4053bd4ae579d94197c32dc0bab7e894573fa4a42e4048e68d121f90b83f0389",
	"controls.tsx": "70a19097cfdd9f2d36c922f0917e1c729fc6bf35419bc672eabf0a6bb7f496bc",
	"dashboard.tsx": "5d9cd5c8f28687f5c06a6920388885aea09b79bf18418c54c4819516cd923f23",
	"icons.tsx": "3efd7409bc6293fd6ddb700a088d87f38a560ef4d1fed6db92fff71b34c8659c",
	"index.ts": "815ddb9273ece8b413e04e0439be43ddd5a0c9e54d882f6e63931086aef2a839",
	"info.tsx": "4007aa7834a1795da0af63632351d8fc23d8604a86ad9054f8778fab24c97eab",
	"layout.tsx": "ca7c08fcb0397355069c25ddf32a7d96990f28fad0daa634c67af20817258b87",
	"list.tsx": "3df92bed805fe79c53bb3e932bc340a64240b8444e5eb89055f9b9d381e3e524",
	"shell.tsx": "5fb33763fe6d8c8e6c7f498f5d9e156c057e9bfba57e8637630c674a8dc93f2e",
	"styles.ts": "6b11757ddb245e72f5d17637341b974091ccbbea752e65e3efbdc72253ad97a7",
	"toolbar.tsx": "781efa817af64e1dfae55ddff1a337183f1133cd413c9c886910af4da438a7d8",
};

const dir = join(__dirname, "..", "ui");

describe("Kopie der UI-Bausteine", () => {
	it("genau die Dateien des Pilots", () => {
		expect(readdirSync(dir).sort()).toEqual(Object.keys(PILOT).sort());
	});
	it("Kopfzeile mit Quelle, Inhalt unverändert", () => {
		for (const [name, sha] of Object.entries(PILOT)) {
			const raw = readFileSync(join(dir, name));
			const nl = raw.indexOf(10);
			expect(raw.subarray(0, nl).toString("utf8"), name).toBe(`// Kopie aus ${SOURCE}, src/admin/ui/${name}. Nicht hier ändern: Änderungen über den Mail-Pilot, dann neu kopieren.`);
			expect(createHash("sha256").update(raw.subarray(nl + 1)).digest("hex"), name).toBe(sha);
		}
	});
});
