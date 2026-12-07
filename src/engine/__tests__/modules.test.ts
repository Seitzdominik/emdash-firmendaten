/**
 * Inhaltsbereiche: Fälle aus test-bereiche.php, test-inhaltsbereiche.php und test-audit-findings.php
 * des WP-Plugins, dazu die Prüfung der Eingaben und der Schnappschuss.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { bannerHtml, bannerPhase } from "../banner";
import { faqEntities, faqTargetMatches, groupRows, shortHash } from "../content";
import { LIVE_SCRIPT, liveData } from "../live";
import { easter, forState, upcomingHolidays } from "../holidays";
import { dayFor, emptyWeek, grouped, isOpenAt, nowInZone, openingHoursSpecification, upcomingSpecial, weekdayOf, type WeekHours } from "../hours";
import { defaultModules, detectPlatform, hoursSchema, socialSchema, bannerSchema, seoSchema, faqSchema } from "../modules";
import { emptyData, migrate, validateData, type FirmendatenData } from "../schema";
import { buildSnapshot } from "../snapshot";

function week(): WeekHours {
	const w = emptyWeek();
	for (const d of ["mon", "tue", "wed", "thu", "fri"] as const) {
		w[d] = { closed: false, slots: [{ from: "09:00", to: "12:30" }, { from: "14:00", to: "18:00" }] };
	}
	w.sat = { closed: false, slots: [{ from: "10:00", to: "14:00" }, { from: "", to: "" }] };
	w.sun = { closed: true, slots: [{ from: "", to: "" }, { from: "", to: "" }] };
	return w;
}
const special = [
	{ date: "2020-12-24", closed: true, from: "", to: "", note: "Vergangen" },
	{ date: "2026-12-31", closed: false, from: "09:00", to: "13:00", note: "Silvester" },
	{ date: "2026-12-24", closed: true, from: "", to: "", note: "Heiligabend" },
];

describe("Feiertage", () => {
	it("Ostersonntag nach der Osterformel", () => {
		expect([easter(2024), easter(2026), easter(2027)]).toEqual(["2024-03-31", "2026-04-05", "2027-03-28"]);
	});
	it("je Land die Zahl der landesweiten Feiertage", () => {
		const counts: Record<string, number> = { BW: 12, BY: 12, SL: 12, BB: 12, NW: 11, RP: 11, BE: 10, HE: 10, HB: 10, HH: 10, NI: 10, SH: 10, SN: 11, ST: 11, TH: 11, MV: 11 };
		for (const [state, n] of Object.entries(counts)) expect([state, forState(state, 2026).length]).toEqual([state, n]);
	});
	it("Bayern, Saarland, Sachsen, Thüringen, Mecklenburg-Vorpommern", () => {
		const by = forState("BY", 2026).map((h) => h.date);
		expect(by).toEqual(expect.arrayContaining(["2026-04-03", "2026-05-14", "2026-06-04", "2026-11-01"]));
		expect(by).not.toContain("2026-08-15");
		expect(forState("SL", 2026).map((h) => h.date)).toContain("2026-08-15");
		expect(forState("SN", 2026).find((h) => h.date === "2026-11-18")?.label).toBe("Buß- und Bettag");
		expect(forState("SN", 2023).map((h) => h.date)).toContain("2023-11-22");
		expect(forState("TH", 2026).map((h) => h.date)).toContain("2026-09-20");
		expect(forState("MV", 2026).map((h) => h.date)).toContain("2026-03-08");
	});
	it("unbekanntes Land: keine Feiertage", () => {
		expect(forState("XX", 2026)).toEqual([]);
		expect(forState("", 2026)).toEqual([]);
	});
	it("die nächsten zwölf Monate", () => {
		const up = upcomingHolidays("BY", "2026-10-06");
		expect(up[0]).toEqual({ date: "2026-11-01", label: "Allerheiligen" });
		expect(up[up.length - 1]!.date).toBe("2027-10-03");
		expect(up).toHaveLength(12);
	});
});

describe("Öffnungszeiten", () => {
	it("fasst gleiche Tage zusammen", () => {
		const g = grouped(week());
		expect(g).toHaveLength(3);
		expect(g[0]!.days).toHaveLength(5);
		expect(g[0]!.slots).toHaveLength(2);
		expect(g[2]!.closed).toBe(true);
	});
	it("vergangene Sondertermine fallen weg, der Rest ist sortiert", () => {
		const up = upcomingSpecial(special, "2026-09-10");
		expect(up.map((s) => s.date)).toEqual(["2026-12-24", "2026-12-31"]);
	});
	it("Wochentage", () => {
		expect(weekdayOf("2026-09-10")).toBe("thu");
		expect(weekdayOf("2026-09-13")).toBe("sun");
	});
	it("Geöffnet-Status mit Mittagspause und Sonderterminen", () => {
		const w = week();
		expect(isOpenAt(w, special, "2026-09-10", "10:30")).toBe(true);
		expect(isOpenAt(w, special, "2026-09-10", "13:00")).toBe(false);
		expect(isOpenAt(w, special, "2026-09-13", "11:00")).toBe(false);
		expect(isOpenAt(w, special, "2026-12-24", "10:00")).toBe(false);
		expect(isOpenAt(w, special, "2026-12-31", "10:00")).toBe(true);
		expect(dayFor(w, special, "2026-12-31")).toMatchObject({ special: true, note: "Silvester", slots: [{ from: "09:00", to: "13:00" }] });
	});
	it("Fenster über Mitternacht und rund um die Uhr", () => {
		const w = emptyWeek();
		w.fri = { closed: false, slots: [{ from: "22:00", to: "02:00" }, { from: "", to: "" }] };
		expect(isOpenAt(w, [], "2026-09-11", "23:30")).toBe(true); // Freitag
		expect(isOpenAt(w, [], "2026-09-12", "01:00")).toBe(true); // Samstag früh
		expect(isOpenAt(w, [], "2026-09-12", "02:00")).toBe(false);
		expect(isOpenAt(w, [], "2026-09-11", "01:00")).toBe(false);
		const allDay = emptyWeek();
		allDay.mon = { closed: false, slots: [{ from: "00:00", to: "23:59" }, { from: "", to: "" }] };
		expect(isOpenAt(allDay, [], "2026-09-07", "23:59")).toBe(true);
		const night = [{ date: "2026-09-11", closed: false, from: "20:00", to: "03:00", note: "" }];
		expect(isOpenAt(emptyWeek(), night, "2026-09-12", "02:30")).toBe(true);
	});
	it("Zeitzone der Website", () => {
		// 2026-09-10 22:30 UTC ist in Berlin schon der 11.
		expect(nowInZone("Europe/Berlin", new Date("2026-09-10T22:30:00Z"))).toEqual({ date: "2026-09-11", time: "00:30" });
		expect(nowInZone("Kein/Ort", new Date("2026-09-10T22:30:00Z")).date).toBe("2026-09-11");
	});
	it("openingHoursSpecification fasst gleiche Fenster zusammen", () => {
		const spec = openingHoursSpecification(week());
		expect(spec).toHaveLength(3);
		expect(spec[0]).toMatchObject({ opens: "09:00", closes: "12:30", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"] });
	});
});

describe("Prüfung der Bereiche", () => {
	const hours = () => structuredClone(defaultModules().hours);
	it("halbe oder gleiche Zeiten sind Fehler, 00:00–00:00 heißt rund um die Uhr", () => {
		const h = hours();
		h.days.mon.slots[0] = { from: "09:00", to: "" };
		expect(hoursSchema.safeParse(h).success).toBe(false);
		h.days.mon.slots[0] = { from: "09:00", to: "09:00" };
		expect(hoursSchema.safeParse(h).success).toBe(false);
		h.days.mon.slots[0] = { from: "00:00", to: "00:00" };
		const ok = hoursSchema.parse(h);
		expect(ok.days.mon.slots[0]).toEqual({ from: "00:00", to: "23:59" });
		h.days.mon.slots[0] = { from: "25:00", to: "26:00" };
		expect(hoursSchema.safeParse(h).success).toBe(false);
	});
	it("Sondertermin ohne Uhrzeiten gilt als geschlossen, ungültiges Datum wird abgelehnt", () => {
		const h = hours();
		h.special = [{ date: "2026-12-24", closed: false, from: "", to: "", note: "Heiligabend" }];
		expect(hoursSchema.parse(h).special[0]!.closed).toBe(true);
		h.special = [{ date: "2026-02-30", closed: true, from: "", to: "", note: "" }];
		expect(hoursSchema.safeParse(h).success).toBe(false);
	});
	it("Social: nur http(s), Plattform aus der Liste", () => {
		const s = structuredClone(defaultModules().social);
		s.items = [{ platform: "instagram", label: "", url: "javascript:alert(1)" }];
		expect(socialSchema.safeParse(s).success).toBe(false);
		s.items = [{ platform: "myspace", label: "", url: "https://myspace.com/x" }];
		expect(socialSchema.safeParse(s).success).toBe(false);
		s.items = [{ platform: "instagram", label: "<b>Insta</b>", url: "https://instagram.com/praxis" }];
		expect(socialSchema.parse(s).items[0]!.label).toBe("Insta");
	});
	it("Banner: alte Arten, Zeitraum, Link", () => {
		const b = { ...defaultModules().banner, type: "urgent" as never, text: "Hallo" };
		expect(bannerSchema.parse(b).type).toBe("warning");
		expect(bannerSchema.safeParse({ ...b, date_from: "2026-09-10", date_to: "2026-09-01" }).success).toBe(false);
		expect(bannerSchema.safeParse({ ...b, link_url: "//evil.example" }).success).toBe(false);
		expect(bannerSchema.safeParse({ ...b, link_url: "/kontakt" }).success).toBe(true);
	});
	it("Suchmaschinen: Koordinaten mit Komma, Bereich geprüft", () => {
		const s = defaultModules().seo;
		expect(seoSchema.parse({ ...s, geo_lat: "47,9312", geo_lng: "12.6458" }).geo_lat).toBe("47.9312");
		expect(seoSchema.safeParse({ ...s, geo_lat: "120" }).success).toBe(false);
		expect(seoSchema.safeParse({ ...s, schema_type: "Spaceship" }).success).toBe(false);
	});
	it("FAQ: Ziel der Auszeichnung", () => {
		const f = defaultModules().faq;
		expect(faqSchema.safeParse({ ...f, schema_page: "/fragen" }).success).toBe(true);
		expect(faqSchema.safeParse({ ...f, schema_page: "//evil" }).success).toBe(false);
	});
	it("unbekannte Schlüssel werden abgelehnt", () => {
		expect(hoursSchema.safeParse({ ...hours(), extra: 1 }).success).toBe(false);
	});
});

describe("Social", () => {
	it("erkennt die Plattform an der Adresse", () => {
		const cases: Record<string, string> = {
			"https://www.instagram.com/praxis": "instagram",
			"instagram.com/praxis": "instagram",
			"https://m.facebook.com/praxis": "facebook",
			"https://twitter.com/praxis": "x",
			"https://youtu.be/abc": "youtube",
			"https://de.linkedin.com/company/x": "linkedin",
			"https://chaos.social/@praxis": "mastodon",
			"https://bsky.app/profile/praxis.de": "bluesky",
			"https://wa.me/4986112345": "whatsapp",
			"https://example.org/team": "other",
			"": "",
		};
		for (const [url, expected] of Object.entries(cases)) expect([url, detectPlatform(url)]).toEqual([url, expected]);
		expect(detectPlatform("https://notfacebook.com/x")).not.toBe("facebook");
	});
});

describe("Banner", () => {
	const b = { type: "info" as const, text: "Betriebsferien\n<script>x</script>", linkText: "Mehr", linkUrl: "/urlaub", from: "2026-09-01", to: "2026-09-10", dismissible: true, auto: true, key: shortHash("x") };
	it("Zeitraum einschließlich beider Grenzen", () => {
		expect(bannerPhase(b, "2026-08-31")).toBe("before");
		expect(bannerPhase(b, "2026-09-01")).toBe("active");
		expect(bannerPhase(b, "2026-09-10")).toBe("active");
		expect(bannerPhase(b, "2026-09-11")).toBe("ended");
	});
	it("escapt den Text, gibt vor dem Beginn hidden aus und nach dem Ende nichts", () => {
		const html = bannerHtml(b, { today: "2026-09-05", timeZone: "Europe/Berlin" });
		expect(html).toContain("Betriebsferien<br>&lt;script&gt;x&lt;/script&gt;");
		expect(html).toContain('href="/urlaub"');
		expect(html).toContain("data-undt-banner-close");
		expect(html).not.toContain(" hidden");
		expect(bannerHtml(b, { today: "2026-08-20", timeZone: "Europe/Berlin" })).toContain(" hidden");
		expect(bannerHtml(b, { today: "2026-09-11", timeZone: "Europe/Berlin" })).toBe("");
	});
	it("Kennung nur hex und abhängig vom Inhalt", () => {
		expect(shortHash("a")).toMatch(/^[0-9a-f]{12}$/);
		expect(shortHash("a")).not.toBe(shortHash("b"));
	});
});

describe("Daten und Schnappschuss", () => {
	function sample(): FirmendatenData {
		const d = emptyData();
		d.company = { company_name: "Muster GmbH", street: "Hauptstraße 1", postal_code: "83278", city: "Traunstein", maps_google: "" };
		d.profile.legal_form = "gmbh";
		d.profile.vat_status = "small_business";
		d.modules.hours.days = week();
		d.modules.hours.special = special.slice(1);
		d.modules.social.items = [{ platform: "instagram", label: "", url: "https://instagram.com/muster" }];
		d.modules.faq.items = [
			{ group: "Termine", question: "Wie buche ich?", answer: "Telefonisch." },
			{ group: "", question: "Ohne Antwort", answer: "" },
		];
		d.modules.faq.schema = true;
		d.modules.prices.items = [{ group: "", label: "Beratung", price: "80 €", note: "" }];
		d.modules.seo.schema_type = "LocalBusiness";
		d.modules.seo.geo_lat = "47.9";
		d.modules.seo.geo_lng = "12.6";
		return d;
	}
	it("v2 wird auf v3 gehoben", () => {
		const v2 = { schemaVersion: 2, profile: emptyData().profile, company: { company_name: "Alt" } };
		const r = validateData(v2);
		expect(r.ok).toBe(true);
		if (r.ok) expect(r.data.modules.hours.suffix).toBe("Uhr");
		expect((migrate(v2) as { schemaVersion: number }).schemaVersion).toBe(3);
	});
	it("Organization mit Typ, Geo, Öffnungszeiten und sameAs", () => {
		const r = validateData(sample());
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		const snap = buildSnapshot(r.data);
		expect(snap.org).toMatchObject({
			"@type": "LocalBusiness",
			geo: { latitude: 47.9, longitude: 12.6 },
			sameAs: ["https://instagram.com/muster"],
		});
		expect((snap.org!.openingHoursSpecification as unknown[]).length).toBe(3);
		expect(snap.content.prices?.footnote).toBe("Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.");
		expect(snap.content.social?.items[0]).toMatchObject({ label: "Instagram", platform: "instagram" });
		expect(snap.content.hours?.grouped[0]).toMatchObject({ short: "Mo – Fr", times: ["09:00 – 12:30 Uhr", "14:00 – 18:00 Uhr"] });
		expect(snap.content.hours?.specialOut.map((s) => [s.label, s.time])).toEqual([
			["24. Dezember 2026", ""],
			["31. Dezember 2026", "09:00 – 13:00 Uhr"],
		]);
		expect(snap.faqLd).toHaveLength(1);
		expect(faqEntities(snap.content.faq)).toHaveLength(1);
	});
	it("abgeschaltete Bereiche verschwinden aus der Ausgabe, die Daten bleiben", () => {
		const d = sample();
		d.settings.modules.hours = false;
		d.settings.modules.seo = false;
		const r = validateData(d);
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		const snap = buildSnapshot(r.data);
		expect(snap.content.hours).toBeNull();
		expect(snap.org).toBeNull();
		expect(r.data.modules.hours.days.mon.slots[0]!.from).toBe("09:00");
	});
	it("Gruppen in Reihenfolge der ersten Nennung", () => {
		expect(groupRows([{ group: "B" }, { group: "A" }, { group: "B" }]).map((g) => [g.name, g.items.length])).toEqual([
			["B", 2],
			["A", 1],
		]);
	});
	it("zu große Angaben werden abgelehnt", () => {
		const d = sample();
		d.modules.prices.intro = "x".repeat(300_000);
		expect(validateData(d).ok).toBe(false);
	});
});

describe("FAQ-Ziel", () => {
	it("Startseite, Pfad, block", () => {
		expect(faqTargetMatches("front", "/")).toBe(true);
		expect(faqTargetMatches("front", "/fragen")).toBe(false);
		expect(faqTargetMatches("/fragen/", "/fragen")).toBe(true);
		expect(faqTargetMatches("block", "/")).toBe(false);
		expect(faqTargetMatches(null, "/")).toBe(false);
	});
});

describe("Live-Skript (Heute / Jetzt geöffnet)", () => {
	afterEach(() => vi.useRealTimers());

	type El = { attrs: Record<string, string>; textContent: string; className: string; children: unknown[]; getAttribute(k: string): string | null; appendChild(c: unknown): void };
	function el(attrs: Record<string, string>): El {
		return {
			attrs,
			textContent: "",
			className: "",
			children: [],
			getAttribute(k) {
				return Object.hasOwn(this.attrs, k) ? this.attrs[k]! : null;
			},
			appendChild(c) {
				this.children.push(c);
			},
		};
	}
	function run(at: string, extra: Record<string, string>) {
		vi.useFakeTimers();
		vi.setSystemTime(new Date(at));
		const r = validateData({ ...emptyData(), modules: { ...emptyData().modules, hours: { ...emptyData().modules.hours, days: week(), special: special.slice(1) } } });
		if (!r.ok) throw new Error("ungültig");
		const hours = buildSnapshot(r.data).content.hours!;
		const data = liveData(hours, "2026-09-10");
		const e = el({ "data-tz": "Europe/Berlin", "data-week": data.week, "data-special": data.special, "data-suffix": "Uhr", "data-closed-text": "geschlossen", "data-open-text": "Jetzt geöffnet", ...extra });
		const doc = {
			querySelectorAll: () => [e],
			createElement: () => ({ className: "", textContent: "" }),
			createTextNode: (t: string) => ({ text: t }),
		};
		new Function("document", LIVE_SCRIPT)(doc);
		return e;
	}
	it("Jetzt geöffnet rechnet in der Zeitzone der Website", () => {
		// 08:30 UTC = 10:30 Berlin (Sommerzeit), Donnerstag
		expect(run("2026-09-10T08:30:00Z", { "data-undt-live": "open", "data-closed-text": "Zu" })).toMatchObject({ textContent: "Jetzt geöffnet", className: "undt-open undt-open--yes" });
		// 11:00 UTC = 13:00 Berlin, Mittagspause
		expect(run("2026-09-10T11:00:00Z", { "data-undt-live": "open", "data-closed-text": "Zu" })).toMatchObject({ textContent: "Zu", className: "undt-open undt-open--no" });
		// Heiligabend geschlossen
		expect(run("2026-12-24T09:00:00Z", { "data-undt-live": "open", "data-closed-text": "Zu" }).textContent).toBe("Zu");
	});
	it("Heute mit Sondertermin und Hinweis", () => {
		const e = run("2026-12-31T08:00:00Z", { "data-undt-live": "today", "data-prefix": "Heute:" });
		expect(e.textContent).toBe("Heute: 09:00 \u2013 13:00 Uhr");
		expect(e.children).toHaveLength(2);
		expect(run("2026-09-13T10:00:00Z", { "data-undt-live": "today" })).toMatchObject({ textContent: "geschlossen", className: "undt-hours-today undt-hours-today--closed" });
	});
	it("kaputte Daten lassen das Element unverändert", () => {
		const e = run("2026-09-10T08:30:00Z", { "data-undt-live": "open", "data-week": "{kaputt" });
		expect(e.textContent).toBe("");
	});
});

describe("Fehlertexte", () => {
	it("deutsche Hinweise statt „Invalid input“", () => {
		const b = { ...defaultModules().banner, link_url: "javascript:alert(1)" };
		const r = bannerSchema.safeParse(b);
		expect(r.success).toBe(false);
		if (!r.success) expect(r.error.issues[0]!.message).toBe("Ein Pfad wie /kontakt oder eine Adresse mit https://");
		const h = structuredClone(defaultModules().hours);
		h.days.mon.slots[0] = { from: "25:00", to: "10:00" };
		const t = hoursSchema.safeParse(h);
		expect(t.success).toBe(false);
		if (!t.success) expect(t.error.issues.map((i) => i.message)).toContain("Uhrzeit als HH:MM");
		const d = emptyData();
		d.company.email = "kein-at";
		d.company.website = "ftp://x.de";
		const v = validateData(d);
		expect(v.ok).toBe(false);
		if (!v.ok) {
			expect(v.issues.find((i) => i.path === "company.email")?.message).toBe("Die E-Mail-Adresse ist ungültig.");
			expect(v.issues.find((i) => i.path === "company.website")?.message).toBe("Nur Adressen mit https:// oder http://");
		}
	});
});

describe("Social-Symbole", () => {
	it("jede Plattform hat ein Symbol, unbekannte das Link-Zeichen", async () => {
		const { PLATFORM_ICONS, platformIcon } = await import("../icons");
		const { PLATFORMS } = await import("../modules");
		for (const k of Object.keys(PLATFORMS)) expect([k, (PLATFORM_ICONS[k] ?? []).length > 0]).toEqual([k, true]);
		expect(platformIcon("__proto__")).toBe(PLATFORM_ICONS.other);
		// nur Formelemente mit Zahlen und Pfadbefehlen, nichts Ausführbares
		for (const els of Object.values(PLATFORM_ICONS))
			for (const [tag, attrs] of els) {
				expect(["path", "rect", "circle"]).toContain(tag);
				for (const v of Object.values(attrs)) expect(String(v)).toMatch(/^[0-9MmLlHhVvCcSsQqTtAaZz.,\s-]+$/);
			}
	});
	it("ohne Symbole bleiben die Namen sichtbar", () => {
		const d = emptyData();
		d.modules.social.items = [{ platform: "instagram", label: "", url: "https://instagram.com/x" }];
		d.modules.social.show_icons = false;
		d.modules.social.show_labels = false;
		expect(buildSnapshot(d).content.social).toMatchObject({ icons: false, labels: true });
		d.modules.social.show_icons = true;
		d.modules.social.new_tab = true;
		expect(buildSnapshot(d).content.social).toMatchObject({ icons: true, labels: false, arrow: false });
	});
});
