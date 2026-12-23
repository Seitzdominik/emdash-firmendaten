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
		const route = url.split("/firmendaten/")[1] ?? url;
		server.calls.push({ route, body: init?.body ? JSON.parse(init.body) : null });
		return { route };
	},
	parseApiResponse: async (res: { route: string }) => {
		const answer = server.answers[res.route];
		if (answer instanceof Error) throw answer;
		return answer;
	},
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
const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => !b.closest("dialog") && b.textContent === label)!;
const dialog = () => document.querySelector<HTMLElement>("dialog[open]");
const dialogButton = (label: string) => [...dialog()!.querySelectorAll("button")].find((b) => b.textContent === label)!;
const chip = () => document.querySelector(".fd .eda-chip")?.textContent;
const type = (el: HTMLInputElement, value: string) =>
	act(async () => {
		Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
		el.dispatchEvent(new Event("input", { bubbles: true }));
	});

const section = (k: string) => document.getElementById(`fd-s-${k}`)!;
const isOpen = (k: string) => !section(k).querySelector<HTMLElement>(".eda-group__cardbody")!.hidden;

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
		expect(document.activeElement?.id).toBe("fd-s-bank");
	});
	it("#bereich= klappt eine vollständige Card auf und fokussiert ihren Kopf", async () => {
		const data = company();
		data.company = { ...data.company, vat_id: "DE123456789" };
		await open({ data, hash: "#bereich=tax" });
		const head = section("tax").querySelector<HTMLElement>("button.eda-group__headbtn")!;
		expect(head.getAttribute("aria-expanded")).toBe("true");
		expect(document.activeElement).toBe(head);
	});
	it("#feld= klappt die Card auf, auch bei seltenen Feldern", async () => {
		await open({ hash: "#feld=dpo_name" });
		expect(document.activeElement?.id).toBe("fd-f-dpo_name");
		expect(section("privacy").querySelector("details")!.open).toBe(true);
		expect(isOpen("privacy")).toBe(true);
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
		expect(document.querySelector('[aria-label="Zu korrigieren"] .eda-arow .eda-sr')?.textContent).toBe("Fehler: ");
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

describe("Abschnitte auf Firma", () => {
	const filled = () => {
		const data = company();
		data.company = { ...data.company, vat_id: "DE123456789", representatives: "Erika Muster" };
		return data;
	};
	it("mit Lücken offen und mit Hinweis, vollständig zu und mit Zusammenfassung", async () => {
		await open({ data: filled(), hash: "#bereich=steuer" });
		await goTo("Firma");
		await act(async () => document.getElementById("fd-firma-tab-tax")!.click());
		expect(isOpen("register")).toBe(true);
		expect(section("register").textContent).toContain("2 Pflichtangaben fehlen");
		expect(isOpen("tax")).toBe(false);
		expect(section("tax").querySelector(".eda-group__summary")!.textContent).toContain("USt-IdNr. DE123456789");
	});
	it("bleiben offen, während man die letzte Pflichtangabe einträgt", async () => {
		await open({ hash: "#feld=vat_id" });
		await type(document.getElementById("fd-f-vat_id") as HTMLInputElement, "DE123456789");
		expect(isOpen("tax")).toBe(true);
	});
	it("lassen sich mit einem Prüffehler nicht schließen", async () => {
		await open({ data: filled(), hash: "#feld=tax_number" });
		await type(document.getElementById("fd-f-tax_number") as HTMLInputElement, "xx");
		expect(section("tax").querySelector("button.eda-group__headbtn")).toBeNull();
		expect(section("tax").textContent).toContain("1 Angabe prüfen");
		const input = document.getElementById("fd-f-tax_number")!;
		expect(input.getAttribute("aria-invalid")).toBe("true");
		expect(document.getElementById(input.getAttribute("aria-describedby")!.split(" ").at(-1)!)?.className).toBe("eda-error");
	});
	it("Tabs per Tastatur", async () => {
		await open({ hash: "#bereich=address" });
		const first = document.getElementById("fd-firma-tab-address")!;
		await act(async () => void first.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
		const next = document.getElementById("fd-firma-tab-contact")!;
		expect(document.activeElement).toBe(next);
		expect(next.getAttribute("aria-selected")).toBe("true");
		expect(first.tabIndex).toBe(-1);
	});
});

describe("Bereiche", () => {
	it("Zeilen hinzufügen, verschieben und ohne Nachfrage entfernen", async () => {
		const data = company();
		data.modules.prices.items = [
			{ group: "", label: "Eins", price: "1 €", note: "" },
			{ group: "", label: "Zwei", price: "2 €", note: "" },
		];
		await open({ data });
		await goTo("Preise");
		const names = () => [...document.querySelectorAll<HTMLInputElement>(".fd-price input:nth-child(2)")].map((i) => i.value);
		const tool = (label: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
		await act(async () => tool("Eins nach unten").click());
		expect(names()).toEqual(["Zwei", "Eins"]);
		await act(async () => tool("Zwei entfernen").click());
		expect(dialog()).toBeNull();
		await act(async () => button("Position hinzufügen").click());
		expect(names()).toEqual(["Eins", ""]);
	});
	it("Infobanner zeigt seinen Stand in der Kopfzeile", async () => {
		const data = company();
		await open({ data });
		await goTo("Infobanner");
		expect(chip()).toBe("Aus");
		await act(async () => document.querySelector<HTMLInputElement>(".fd-page .eda-switch")!.click());
		expect(chip()).toBe("Ohne Text");
	});
	it("ein Fehler in einer Zeile ist vom Speichern aus erreichbar", async () => {
		const data = company();
		data.modules.social.items = [{ platform: "other", label: "", url: "https://example.com" }];
		await open({ data });
		await goTo("Social Media");
		await type(document.querySelector<HTMLInputElement>(".fd-social input")!, "falsch");
		await goTo("Übersicht");
		await act(async () => button("Speichern").click());
		expect(document.querySelector(".fd-page")?.getAttribute("aria-label")).toBe("Social Media");
		expect(document.activeElement?.getAttribute("aria-invalid")).toBe("true");
	});
	it("Einstellungen: ein Bereich weniger ändert Zusammenfassung und Menü", async () => {
		await open();
		await goTo("Einstellungen");
		expect(document.querySelector(".fd-sum")!.textContent).toBe("6 von 6 eingeschaltet");
		await act(async () => document.querySelector<HTMLInputElement>('.eda-switch[aria-label="FAQ"]')!.click());
		expect(document.querySelector(".fd-sum")!.textContent).toBe("5 von 6 eingeschaltet");
		expect(navLabels()).not.toContain("FAQ");
	});
});

describe("Einbinden", () => {
	const page = (o: object) => ({ key: "page_imprint", label: "Impressum", block: "undt-imprint", slug: "impressum", needed: true, path: "", state: "unset", findings: [], ...o });
	const status = (...list: object[]) => ({ pages: list, issues: [], createIn: { collection: "pages", pattern: "/pages/{slug}" } });
	async function embed(answer: unknown) {
		await open();
		server.answers["legal/status"] = answer;
		await goTo("Einbinden");
		await act(async () => button("Erneut prüfen").click());
	}
	const rows = () => [...document.querySelector(".fd-page .eda-rows")!.querySelectorAll<HTMLElement>(".eda-row")];

	it("eine gefundene Seite öffnet den Editor, ein Badge steht nur bei Abweichung", async () => {
		await embed(status(page({ path: "/pages/impressum", state: "block", collection: "pages", id: "p1" }), page({ key: "page_privacy", label: "Datenschutzerklärung", state: "draft", path: "/pages/datenschutz", collection: "pages", id: "p2" })));
		expect(rows().map((r) => r.getAttribute("href"))).toEqual(["/_emdash/admin/content/pages/p1", "/_emdash/admin/content/pages/p2"]);
		expect(rows().map((r) => r.querySelector(".eda-chip")?.textContent)).toEqual([undefined, "Nicht veröffentlicht"]);
	});
	it("fehlende Seiten: genau ein primärer Button", async () => {
		await embed(status(page({}), page({ key: "page_privacy", label: "Datenschutzerklärung", slug: "datenschutz" }), page({ key: "page_terms", label: "AGB", block: undefined, needed: false })));
		expect(document.querySelectorAll(".fd-page .eda-btn--primary")).toHaveLength(1);
		expect(rows()[2]!.textContent).toContain("nicht nötig");
		expect(rows()[2]!.querySelector("button")).toBeNull();
	});
	it("gibt es den Pfad schon, steht der Weg zum Verknüpfen auf Deutsch da", async () => {
		await embed(status(page({})));
		server.answers["/_emdash/api/content/pages"] = new Error("Slug 'impressum' already exists in collection 'pages'");
		await act(async () => rows()[0]!.querySelector("button")!.click());
		expect(document.querySelector(".fd-msg--error")!.textContent).toContain("/pages/impressum");
	});
	it("Suche in den Platzhaltern lässt die Adresse unberührt", async () => {
		await embed(status());
		await type(document.querySelector<HTMLInputElement>('.fd-page input[type="search"], .fd-page .eda-toolbar input, .fd-page input')!, "iban");
		expect(document.querySelector(".fd-page .eda-groupstack")!.textContent).toContain("{undt.bank_iban}");
		expect(document.querySelector(".fd-page .eda-groupstack")!.textContent).not.toContain("{undt.company_name}");
		expect(window.location.hash).toBe("");
	});
});

describe("Sichern & Übertragen", () => {
	it("Rückgängig machen fragt vorher nach", async () => {
		await open();
		server.answers["transfer/backup"] = { backup: { at: "2026-12-20T10:00:00Z", source: "Sicherung" } };
		await goTo("Sichern");
		await act(async () => button("Rückgängig machen").click());
		expect(dialog()!.textContent).toContain("geht verloren");
		await act(async () => dialogButton("Abbrechen").click());
		expect(server.calls.some((c) => c.route === "transfer/undo")).toBe(false);
		server.answers["transfer/undo"] = { ok: true, revision: "r3", data: company() };
		await act(async () => button("Rückgängig machen").click());
		await act(async () => dialogButton("Rückgängig machen").click());
		expect(server.calls.find((c) => c.route === "transfer/undo")!.body).toEqual({ revision: "r1" });
	});
});

describe("Pflichtangaben", () => {
	it("dieselbe Zahl in Kopfzeile, Menü, Kennzahl, Fortschritt und Tabs, auch für den zweiten Kommunikationsweg", async () => {
		const data = company();
		// Es fehlen die Straße und Telefon bzw. Kontaktformular
		data.company = { ...data.company, postal_code: "10000", city: "Stadt", register_court: "Berlin", register_number: "HRB 1", representatives: "Erika Muster", vat_id: "DE123456788", email: "a@example.test" };
		await open({ data });
		const stat = [...document.querySelectorAll(".eda-stat")].find((s) => s.textContent!.includes("Pflichtangaben fehlen"))!;
		expect(stat.querySelector("dd")!.textContent).toBe("2");
		expect(chip()).toContain("2 Pflichtangaben fehlen");
		expect(document.querySelector(".fd-page")!.textContent).not.toContain("Blockiert den Betrieb");
		const badge = () => nav().find((b) => b.textContent!.startsWith("Firma"))!.querySelector(".eda-badge")?.textContent;
		expect(badge()).toBe("2");
		const bar = document.querySelector(".eda-progress__bar")!;
		expect(Number(bar.getAttribute("aria-valuemax")) - Number(bar.getAttribute("aria-valuenow"))).toBe(2);

		await goTo("Firma");
		const tabBadges = () => [...document.querySelectorAll('[role="tab"]')].map((t) => t.querySelector(".eda-badge [aria-hidden]")?.textContent ?? "0");
		expect(tabBadges().map(Number).reduce((a, b) => a + b, 0)).toBe(2);
		await act(async () => [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find((t) => t.textContent!.startsWith("Kontakt"))!.click());
		expect(section("contact").textContent).toContain("Pflichtangabe fehlt (Telefon oder Kontaktformular)");
		await type(document.querySelector<HTMLInputElement>("#fd-f-contact_form_url")!, "https://example.test/kontakt");
		expect(section("contact").textContent).not.toContain("Pflichtangabe fehlt");
		expect(badge()).toBe("1");
		expect(chip()).toContain("1 Pflichtangabe fehlt");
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
