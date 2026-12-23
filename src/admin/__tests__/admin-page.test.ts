// @vitest-environment happy-dom
/**
 * Admin-Seite als Ganzes: Navigation nach Rechten, Direktlinks anderer Plugins, ein Entwurf über alle Seiten,
 * Speichern mit Fehlern. Der Server ist durch vorgegebene Antworten ersetzt.
 */
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MODULE_KEYS } from "../../engine/modules";
import { EDITOR_FIELDS, FIELD_KEYS } from "../../engine/register";
import { emptyData, type FirmendatenData } from "../../engine/schema";

const server = vi.hoisted(() => ({ answers: {} as Record<string, unknown>, calls: [] as { route: string; body: unknown }[] }));
vi.mock("emdash/plugin-utils", () => ({
	apiFetch: async (url: string, init?: { body?: string }) => {
		const route = url.split("/firmendaten/")[1]!;
		server.calls.push({ route, body: init?.body ? JSON.parse(init.body) : null });
		return { route };
	},
	parseApiResponse: async (res: { route: string }) => server.answers[res.route],
}));

import { pages } from "../index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;

const ADMIN = { manage: true, edit: true, fields: [...FIELD_KEYS] as string[], modules: [...MODULE_KEYS] as string[] };
const EDITOR = { manage: false, edit: true, fields: [...EDITOR_FIELDS] as string[], modules: ["hours", "prices", "social", "faq", "banner"] };

function company(): FirmendatenData {
	const d = emptyData();
	d.profile = { ...d.profile, legal_form: "gmbh", vat_status: "standard" };
	d.company = { ...d.company, company_name: "Muster GmbH" };
	return d;
}

async function open(o: { hash?: string; data?: FirmendatenData; rights?: typeof ADMIN; revision?: string | null; skipped?: boolean } = {}) {
	server.calls.length = 0;
	server.answers = {
		"data/get": { data: o.data ?? company(), revision: o.revision === undefined ? "r1" : o.revision, rights: o.rights ?? ADMIN, timeZone: "Europe/Berlin", onboarding: { skipped: o.skipped ?? true, done: false } },
		"legal/status": { pages: [], issues: [] },
	};
	window.history.replaceState(null, "", `/_emdash/admin/plugins/firmendaten${o.hash ?? ""}`);
	const main = document.body.appendChild(document.createElement("main"));
	root = createRoot(main.appendChild(document.createElement("div")));
	await act(async () => root.render(React.createElement(pages["/"])));
}
afterEach(async () => {
	await act(async () => root?.unmount());
	document.body.innerHTML = "";
	window.history.replaceState(null, "", "/");
});

const nav = () => [...document.querySelectorAll<HTMLElement>(".eda-nav button, .eda-nav a")];
const navLabels = () => nav().map((b) => b.querySelector("span:not([class*=badge])")?.textContent ?? b.textContent);
const goTo = (label: string) => act(async () => nav().find((b) => b.textContent!.startsWith(label))!.click());
const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === label)!;
const type = (el: HTMLInputElement, value: string) =>
	act(async () => {
		Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
		el.dispatchEvent(new Event("input", { bubbles: true }));
	});

describe("Navigation", () => {
	it("Administratoren erreichen jede Seite", async () => {
		await open();
		const labels = navLabels();
		expect(labels).toEqual(["Übersicht", "Firma", "Öffnungszeiten", "Preise & Leistungen", "Social Media", "FAQ", "Infobanner", "Einbinden", "Suchmaschinen", "Sichern & Übertragen", "Einstellungen"]);
		for (const label of labels) {
			await goTo(label!);
			expect(document.querySelector(".fd-page")?.getAttribute("aria-label")).toBe(label);
		}
	});
	it("Redakteure sehen nur, was sie pflegen dürfen", async () => {
		await open({ rights: EDITOR });
		expect(navLabels()).toEqual(["Übersicht", "Firma", "Öffnungszeiten", "Preise & Leistungen", "Social Media", "FAQ", "Infobanner"]);
	});
	it("abgeschaltete Bereiche fehlen", async () => {
		const data = company();
		data.settings.modules.faq = false;
		await open({ data });
		expect(navLabels()).not.toContain("FAQ");
	});
});

describe("Direktlinks", () => {
	it("#feld= öffnet den Tab und fokussiert das Feld", async () => {
		await open({ hash: "#feld=vat_id" });
		expect(document.activeElement?.id).toBe("fd-f-vat_id");
	});
	it("#feld= mit einer Frage zur Rechtsform öffnet die Card", async () => {
		await open({ hash: "#feld=sells_to_consumers" });
		expect(document.activeElement?.id).toBe("fd-p-sells_to_consumers");
	});
	it("#bereich= zeigt den Abschnitt", async () => {
		await open({ hash: "#bereich=bank" });
		expect(document.getElementById("fd-s-bank")).not.toBeNull();
	});
	it("Redakteure landen nicht auf fremden Feldern", async () => {
		await open({ hash: "#feld=vat_id", rights: EDITOR });
		expect(document.getElementById("fd-f-vat_id")).toBeNull();
	});
	it("nach dem Wechseln steht der Direktlink nicht mehr in der Adresse", async () => {
		await open({ hash: "#feld=vat_id" });
		await goTo("Übersicht");
		expect(window.location.hash).toBe("");
	});
});

describe("Entwurf und Speichern", () => {
	it("ein Seitenwechsel verwirft nichts und fragt nicht nach", async () => {
		await open({ hash: "#feld=company_name" });
		await type(document.getElementById("fd-f-company_name") as HTMLInputElement, "Neue GmbH");
		await goTo("Übersicht");
		expect(document.querySelector("dialog[open]")).toBeNull();
		await goTo("Firma");
		expect((document.getElementById("fd-f-company_name") as HTMLInputElement).value).toBe("Neue GmbH");
	});
	it("mit Fehlern wird nicht gespeichert, sondern das Feld gezeigt", async () => {
		await open({ hash: "#feld=email" });
		await type(document.getElementById("fd-f-email") as HTMLInputElement, "falsch");
		await goTo("Übersicht");
		await act(async () => button("Speichern").click());
		expect(server.calls.some((c) => c.route === "data/save")).toBe(false);
		expect(document.activeElement?.id).toBe("fd-f-email");
		expect(document.querySelector('[aria-label="Zu korrigieren"]')?.textContent).toContain("Firma › Kontakt");
	});
	it("speichert mit Revision", async () => {
		await open({ hash: "#feld=company_name" });
		await type(document.getElementById("fd-f-company_name") as HTMLInputElement, "Neue GmbH");
		const data = company();
		data.company.company_name = "Neue GmbH";
		server.answers["data/save"] = { ok: true, revision: "r2", data };
		await act(async () => button("Speichern").click());
		const save = server.calls.find((c) => c.route === "data/save")!.body as { revision: string; data: FirmendatenData };
		expect(save.revision).toBe("r1");
		expect(save.data.company.company_name).toBe("Neue GmbH");
		expect(document.querySelector(".fd-msg--ok, .fd-msg--warn")?.textContent).toContain("Gespeichert");
	});
});

describe("Einrichtung", () => {
	it("steht bei einer neuen Website auf der Übersicht und lässt sich überspringen", async () => {
		await open({ data: emptyData(), revision: null, skipped: false });
		expect(document.querySelectorAll(".fd-onb__step")).toHaveLength(4);
		server.answers["onboarding/mark"] = { ok: true };
		await act(async () => button("Einrichtung überspringen").click());
		expect(document.querySelector(".fd-onb")).toBeNull();
		expect(server.calls.at(-1)).toEqual({ route: "onboarding/mark", body: { what: "skipped" } });
	});
});
