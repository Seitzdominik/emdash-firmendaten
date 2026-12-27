/**
 * src/admin/ui ist eine unveränderte Kopie der Bausteine aus emdash-smtp (Mail-Pilot nach UI-Leitfaden). Jede Datei
 * hat eine Kopfzeile mit Quelle; der Rest muss Byte für Byte dem Stand im Pilot entsprechen. Neue Fassung: im Pilot
 * ändern, neu kopieren und die Prüfsummen hier bewusst nachziehen.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SOURCE = "emdash-smtp 974330d (Branch vorlage-0.5.9)";
/** Einzelne Blöcke aus einem neueren Stand. controls.tsx: nur das useLayoutEffect im Popover, der Kopier-Button bleibt */
const PATCHED: Record<string, string> = { "controls.tsx": ", Fensterposition im Popover aus f98d6ad" };
/** SHA-256 der Dateien im Pilot (git show 974330d:src/admin/ui/<datei>); bei PATCHED mit dem ersetzten Block */
const PILOT: Record<string, string> = {
	"actions.tsx": "f7d4514ded5ef46f1dcb3fff4ef9e24b50b2d86781db8ac6d3bf012a1405cef0",
	"button.tsx": "70addec01bc21c9b2234d74bb60bc2b1632703b1f8da7cc1044930a3516e931e",
	"confirm.tsx": "4053bd4ae579d94197c32dc0bab7e894573fa4a42e4048e68d121f90b83f0389",
	"controls.tsx": "6b3e5456b1d665917e46ac64ef1e76c4c80b38f517c2268041cfaa18a98c559d",
	"dashboard.tsx": "cdffe4cc595680dde0cb0bfc5c55941a2881bd19b287bd056d1f7c2b9979dcbf",
	"icons.tsx": "847fa3c33a85b568d727080c9bf89326611d740df817a16d5163124856841009",
	"index.ts": "467502f02d7fa356a25793e5423080966716e18dd85ddd4e22a007bb48db57c3",
	"info.tsx": "4007aa7834a1795da0af63632351d8fc23d8604a86ad9054f8778fab24c97eab",
	"layout.tsx": "ca7c08fcb0397355069c25ddf32a7d96990f28fad0daa634c67af20817258b87",
	"list.tsx": "3df92bed805fe79c53bb3e932bc340a64240b8444e5eb89055f9b9d381e3e524",
	"shell.tsx": "5fb33763fe6d8c8e6c7f498f5d9e156c057e9bfba57e8637630c674a8dc93f2e",
	"styles.ts": "5483bb204453eeda4053cb1d54572774b677f509cc91d96310264461d8b2fab0",
	"tabs.tsx": "8f93d0cb3b34ef693662d49c98440a6295341d545a7f4e348c88fc4aecf40ff0",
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
			expect(raw.subarray(0, nl).toString("utf8"), name).toBe(`// Kopie aus ${SOURCE}${PATCHED[name] ?? ""}, src/admin/ui/${name}. Nicht hier ändern: Änderungen über den Mail-Pilot, dann neu kopieren.`);
			expect(createHash("sha256").update(raw.subarray(nl + 1)).digest("hex"), name).toBe(sha);
		}
	});
});
