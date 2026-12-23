/**
 * src/admin/ui ist eine unveränderte Kopie der Bausteine aus emdash-smtp (Mail-Pilot nach UI-Leitfaden). Jede Datei
 * hat eine Kopfzeile mit Quelle; der Rest muss Byte für Byte dem Stand im Pilot entsprechen. Neue Fassung: im Pilot
 * ändern, neu kopieren und die Prüfsummen hier bewusst nachziehen.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SOURCE = "emdash-smtp a7cbf5a (Branch admin-scrollposition)";
/** SHA-256 der Dateien im Pilot (git show a7cbf5a:src/admin/ui/<datei>) */
const PILOT: Record<string, string> = {
	"actions.tsx": "a81c5335a0b1e1774a27aacfba14184df1866d1b5444c61094e4584619a06770",
	"button.tsx": "4e5f7594b7751dcf60e083c3d42ce36011470122245517e3a667ef6582efbcbe",
	"confirm.tsx": "b15926efa20acef70bb32f54f860163ca98e8225fa7c4ef0d7408c920591aad8",
	"controls.tsx": "2673e012531fe79c533c06a4e4a734ec52e3c3173b540ed3b50c1c048764d13b",
	"dashboard.tsx": "3cbc28142ede9e011f53d6f025dbaa5739741443ff04e0c7ab70c3dc91500128",
	"icons.tsx": "68490eb47f8b01b5c9da255dae79e891d14067a01b09bf9827601a754b167a26",
	"index.ts": "815ddb9273ece8b413e04e0439be43ddd5a0c9e54d882f6e63931086aef2a839",
	"info.tsx": "3e73ee7a7dff5fc7e26987a97d28938c47fd7c955f71c66fc0133e6e18bf17f7",
	"layout.tsx": "f08eec6852794e528446e5938d31b4cce23dbb57af8396efb0ef01891a1c0c6e",
	"list.tsx": "0e70b6c16ca95af606ead0b3890183980b5267a89e1c8833ced7e1cb6227123a",
	"shell.tsx": "18a1fe8234f27429c1632739c915f6f066bc96a9d73983f4601be6a30ddf59b6",
	"styles.ts": "ae76509374ce2b76f762bce429c76f559ab11d3216dae3b01bd6461be4bdd849",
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
