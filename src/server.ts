/**
 * Firmendaten ohne Astro lesen: für andere Plugins im Worker (Routen, Webhooks, Cron, PDF-Erzeugung).
 *
 *   import { readFirmendaten, sellerForInvoice } from "emdash-firmendaten/server";
 *
 *   const fd = await readFirmendaten();
 *   fd.get("company_name")  fd.text("Danke, {undt.company_name}")
 *   const seller = sellerForInvoice(fd);
 *   if (!seller.ready) … seller.missing …
 *
 * Gleiche Logik wie getFirmendaten(Astro): derselbe Schnappschuss, dieselben Rechtsform-Regeln,
 * dieselbe Platzhalterauflösung. Gelesen wird über getPluginSetting() aus "emdash"; das nimmt die
 * Datenbank der laufenden Anfrage oder, ohne Anfrage (Cron), die konfigurierte Datenbank des Workers.
 * Ein PluginContext reicht dafür nicht: ctx.settings sieht nur die Einstellungen des eigenen Plugins.
 */
import { createFirmendaten, DEFAULT_TIME_ZONE, isSnapshot, type Firmendaten } from "./engine/reader";
import { SELLER_VERSION, upgradeSeller, type InvoiceSeller } from "./engine/seller";
import type { PublicSnapshot } from "./engine/snapshot";
import { PLUGIN_ID } from "./meta";

export type { Firmendaten, QueryName, QueryResult } from "./engine/reader";
export type { InvoiceMissing, InvoiceRegister, InvoiceSeller } from "./engine/seller";
export type { PublicSnapshot } from "./engine/snapshot";
export {
	bicCountry,
	compactBic,
	compactEuKuId,
	compactIban,
	formatChVatId,
	formatIban,
	ibanCountry,
	isValidBic,
	isValidChVatId,
	isValidEuKuId,
	isValidIban,
	isValidTaxNumber,
} from "./engine/checks";
export { firmendatenAdminLink, type AdminLinkTarget } from "./engine/deeplink";
export { PLUGIN_ID } from "./meta";
/**
 * Text des Infobanner-Skripts für eine Content-Security-Policy mit Hash, derselbe wie in "emdash-firmendaten/astro".
 * Von hier laden Middleware und Hilfsdateien ihn ohne Komponenten.
 */
export { BANNER_SCRIPT } from "./engine/banner";

export interface ReadOptions {
	/** Schnappschuss direkt übergeben (Tests, eigene Quelle). Ohne Angabe wird er gelesen. */
	snapshot?: unknown;
	/** Zeitzone für Öffnungszeiten; ohne Angabe die der Website, sonst Europe/Berlin. */
	timeZone?: string;
}

/**
 * Firmendaten lesen. Wirft, wenn die Datenbank nicht erreichbar ist (ein Rechnungslauf soll dann
 * abbrechen und später erneut laufen, statt mit leeren Angaben weiterzumachen).
 * Ist noch nichts gespeichert, ist fd.snapshot null und sellerForInvoice(fd).ready false.
 */
export async function readFirmendaten(options: ReadOptions = {}): Promise<Firmendaten> {
	if ("snapshot" in options) return createFirmendaten(options.snapshot, { timeZone: options.timeZone });
	// Erst hier laden: so bleibt das Modul ohne EmDash-Laufzeit importierbar (Tests, Typen).
	const { getPluginSetting, getSiteSettings } = await import("emdash");
	const [snapshot, site] = await Promise.all([
		getPluginSetting<PublicSnapshot>(PLUGIN_ID, "public"),
		options.timeZone ? null : getSiteSettings().catch(() => null),
	]);
	return createFirmendaten(snapshot, { timeZone: options.timeZone || site?.timezone || DEFAULT_TIME_ZONE });
}

/** Leere Verkäuferangaben mit einem Grund, warum nichts da ist. */
function emptySeller(label: string): InvoiceSeller {
	return {
		v: SELLER_VERSION,
		name: "",
		owner: "",
		representatives: [],
		representativesLabel: "",
		boardChair: "",
		address: { lines: [], street: "", addition: "", postalCode: "", city: "", country: "", countryCode: "DE" },
		contact: { email: "", phone: "", fax: "", website: "" },
		legalForm: { key: "sole", label: "" },
		register: null,
		complementary: null,
		liquidating: false,
		tax: { vatStatus: "none", vatId: "", taxNumber: "", businessId: "", smallBusinessNote: "", euKuId: "", chVatId: "", chTaxRep: "" },
		profile: { sellsToConsumers: null },
		bank: null,
		missing: [{ key: "firmendaten", label, basis: "§ 14 Abs. 4 UStG" }],
		ready: false,
	};
}

/**
 * Verkäuferangaben für eine Rechnung. Immer ein vollständiges Objekt; ob alles Nötige da ist,
 * sagen `ready` und `missing`. Platzhalter in den Texten sind aufgelöst.
 */
export function sellerForInvoice(source: Firmendaten | PublicSnapshot | null | undefined): InvoiceSeller {
	const fd = !source ? null : "snapshot" in source && typeof (source as Firmendaten).resolve === "function" ? (source as Firmendaten) : null;
	const snapshot = fd ? fd.snapshot : isSnapshot(source) ? source : null;
	if (!snapshot) return emptySeller("Firmendaten sind noch nicht gespeichert");
	// Stand aus 0.1.x (ohne seller): wird beim nächsten Seitenaufruf oder Öffnen der Firmendaten nachgezogen.
	// Stand aus 0.2.x (Version 1): wird hier ergänzt, damit ein Rechnungslauf ohne Seitenaufruf nicht hängt.
	const seller = snapshot.seller ? upgradeSeller(structuredClone(snapshot.seller)) : null;
	if (!seller) return emptySeller("Firmendaten einmal öffnen oder speichern (Stand vor 0.2.0)");
	const copy = seller;
	return fd ? fd.resolve(copy) : copy;
}
