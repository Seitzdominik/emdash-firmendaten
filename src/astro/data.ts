/**
 * Abfrage-API für Astro-Vorlagen und Blöcke.
 *
 *   const fd = await getFirmendaten(Astro);
 *   fd.get("phone")  fd.has("email")  fd.lines("representatives")
 *   fd.text("Ruf an: {undt.phone}")  fd.title(seo.title)  fd.portableText(value)
 *   <h1 {...entry.edit.title}>{fd.heading(entry.data.title)}</h1>
 *   fd.query("hours_grouped")  fd.query("faq", { group: "Termine" })  fd.isOpen()  fd.today()
 *
 * Liest genau einen Wert (Plugin-Setting "public") und merkt ihn sich je Anfrage
 * (Schlüssel: Astro.locals), auch wenn mehrere Komponenten ihn brauchen.
 * Ohne Astro (Webhook, Cron, andere Plugins): readFirmendaten() aus "emdash-firmendaten/server".
 */
import { getPluginSetting, getRequestContext, getSiteSettings } from "emdash";
import { createFirmendaten, DEFAULT_TIME_ZONE, type Firmendaten } from "../engine/reader";
import type { PublicSnapshot } from "../engine/snapshot";
import { PLUGIN_ID } from "../meta";

export type { Firmendaten, QueryName, QueryResult } from "../engine/reader";

const memo = new WeakMap<object, Promise<Firmendaten>>();

async function load(): Promise<Firmendaten> {
	let snap: PublicSnapshot | undefined;
	let timeZone = DEFAULT_TIME_ZONE;
	try {
		const [setting, site] = await Promise.all([getPluginSetting<PublicSnapshot>(PLUGIN_ID, "public"), getSiteSettings().catch(() => null)]);
		snap = setting;
		if (site?.timezone) timeZone = site.timezone;
	} catch {
		snap = undefined;
	}
	let editing = false;
	try {
		editing = getRequestContext()?.editMode === true;
	} catch {
		editing = false;
	}
	return createFirmendaten(snap, { timeZone, editing });
}

export function getFirmendaten(astro: { locals: object }): Promise<Firmendaten> {
	let p = memo.get(astro.locals);
	if (!p) {
		p = load();
		memo.set(astro.locals, p);
	}
	return p;
}
