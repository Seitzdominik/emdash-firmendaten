#!/usr/bin/env node
/**
 * Erzeugt src/engine/berufe.data.ts aus data/berufe.json (Port von dev/build-berufe.php des WP-Plugins).
 *
 * Die JSON-Datei ist die Quelle, mit Quellenangabe je Eintrag. Die erzeugte Datei nicht von Hand ändern.
 *
 *   node scripts/build-berufe.mjs          schreibt die Datei (npm run berufe)
 *   node scripts/build-berufe.mjs --check  prüft, ob sie zur JSON passt
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "data", "berufe.json");
const target = join(root, "src", "engine", "berufe.data.ts");

const json = JSON.parse(readFileSync(source, "utf8"));
if (!json || typeof json !== "object" || !Array.isArray(json.berufe) || !json.berufe.length) {
	console.error("berufe.json fehlt oder ist kein gültiges JSON");
	process.exit(1);
}

const str = (v) => (v === undefined || v === null ? "" : String(v));
const laender = json.laender ?? {};

function hilfe(kammer) {
	if (kammer.gebiet_hilfe) return str(kammer.gebiet_hilfe);
	const gebiet = kammer.gebiet && typeof kammer.gebiet === "object" ? kammer.gebiet : {};
	if (gebiet.bundesweit) return "Ganz Deutschland";
	if (Array.isArray(gebiet.regierungsbezirke) && gebiet.regierungsbezirke.length) {
		return (gebiet.regierungsbezirke.length === 1 ? "Regierungsbezirk " : "Regierungsbezirke ") + gebiet.regierungsbezirke.join(", ");
	}
	if (gebiet.olg) return "OLG-Bezirk " + (Array.isArray(gebiet.olg) ? gebiet.olg.join(", ") : gebiet.olg);
	if (gebiet.teil) return str(gebiet.teil);
	return [].concat(gebiet.laender ?? []).map((l) => laender[l] ?? l).join(", ");
}

const data = {
	stand: str(json.stand),
	regelwerke: {},
	kammern: {},
	verzeichnisse: {},
	berufe: {},
	erlaubnis: {},
	handwerk: { verzeichnis: str(json.handwerkskammern?.verzeichnis) },
};

for (const [id, r] of Object.entries(json.regelwerke)) {
	data.regelwerke[id] = { name: str(r.name), kurz: str(r.kurz), url: str(r.url), ok: !!r.verifiziert };
}

const quellen = {};
for (const [id, k] of Object.entries(json.kammern)) {
	const regeln = [];
	for (const regel of k.regeln ?? []) {
		if (regel.ref !== undefined) regeln.push({ ref: str(regel.ref) });
		else if (regel.name !== undefined) regeln.push({ name: str(regel.name), ok: regel.titel_exakt === undefined || !!regel.titel_exakt });
	}
	const gruppen = [].concat(k.gruppe ?? []).map(str);
	data.kammern[id] = {
		name: str(k.name),
		url: str(k.url),
		gruppen,
		laender: [].concat(k.gebiet?.laender ?? []).map(str),
		bundesweit: !!k.gebiet?.bundesweit,
		hilfe: hilfe(k),
		regeln,
		regeln_url: str(k.regeln_url),
		ok: !!k.verifiziert,
	};
	// Das Verzeichnis einer Gruppe ist die Liste der Bundeskammer, an der die Kammern geprüft wurden.
	const quelle = Array.isArray(k.quelle) ? str(k.quelle[0]) : str(k.quelle);
	if (!quelle) continue;
	for (const g of gruppen) {
		quellen[g] ??= new Map();
		quellen[g].set(quelle, (quellen[g].get(quelle) ?? 0) + 1);
	}
}
for (const [g, urls] of Object.entries(quellen)) {
	// Häufigste Quelle; bei Gleichstand die zuerst gesehene (wie arsort in PHP, stabil).
	let best = "";
	let count = -1;
	for (const [url, n] of urls) if (n > count) [best, count] = [url, n];
	data.verzeichnisse[g] = best;
}

for (const b of json.berufe) {
	const titel = [[str(b.bezeichnung.w), str(b.bezeichnung.m)]];
	for (const alt of b.alt_bezeichnungen ?? []) titel.push([str(alt.w), str(alt.m)]);
	data.berufe[str(b.id)] = {
		titel,
		gruppe: str(b.gruppe),
		kammer_gruppe: str(b.kammer_gruppe),
		regeln_bund: [...(b.regeln_bund ?? [])].map(str),
		regeln_url: str(b.regeln_url),
	};
}

for (const e of json.erlaubnispflichtig) {
	data.erlaubnis[str(e.id)] = {
		titel: [str(e.bezeichnung.w), str(e.bezeichnung.m)],
		aufsicht: str(e.aufsicht),
		register: str(e.register),
	};
}

const out =
	"/**\n" +
	" * Berufe, Kammern und Regelwerke für die Vorschläge auf der Seite Firma.\n" +
	" *\n" +
	" * Erzeugt von scripts/build-berufe.mjs aus data/berufe.json (Quelle mit Quellenangabe je Eintrag,\n" +
	" * übernommen aus dem WP-Plugin). Nicht von Hand ändern.\n" +
	" */\n" +
	"/* eslint-disable */\n" +
	'import type { BerufeData } from "./professions";\n\n' +
	`export const BERUFE: BerufeData = ${JSON.stringify(data, null, "\t")};\n`;

if (process.argv.includes("--check")) {
	const current = existsSync(target) ? readFileSync(target, "utf8") : "";
	if (current !== out) {
		console.error("src/engine/berufe.data.ts passt nicht zu data/berufe.json. scripts/build-berufe.mjs ausführen.");
		process.exit(1);
	}
	console.log("berufe.data.ts passt zur JSON");
	process.exit(0);
}

writeFileSync(target, out);
console.log(`geschrieben: src/engine/berufe.data.ts, ${out.length} Zeichen`);
