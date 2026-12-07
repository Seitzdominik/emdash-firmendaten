import { describe, expect, it } from "vitest";
import type { Firmendaten } from "../astro/data";
import { resolveLegacyPortableText } from "../legacy";

const values: Record<string, string> = {
	company_name: "Muster GmbH",
	owner_name: "",
	representatives: "Erika Muster",
	street: "Hauptstraße 1",
	postal_code: "83278",
	city: "Traunstein",
	country: "",
	email: "kontakt@example.com",
	phone: "+49 861 123456",
	register_court: "Amtsgericht Traunstein",
	register_number: "HRB 1",
	vat_id: "",
	business_id: "",
	vsbg_authority: "",
	dpo_name: "",
	dpo_email: "",
};
const fd = {
	values,
	get: (k: string) => values[k] ?? "",
} as unknown as Firmendaten;

const p = (text: string) => ({ _type: "block", _key: text.slice(0, 8), style: "normal", markDefs: [], children: [{ _type: "span", text }] });
const texts = (out: unknown) => (out as Array<{ children: Array<{ text: string }> }>).map((b) => b.children.map((c) => c.text).join(""));

describe("alte Stammdaten-Platzhalter", () => {
	it("ersetzt alte Schlüssel über die Firmendaten", () => {
		const out = resolveLegacyPortableText([p("{firma}"), p("{plz} {ort}"), p("Inhaber bzw. vertreten durch: {vertreten_durch}"), p("{adresse}")], fd);
		expect(texts(out)).toEqual(["Muster GmbH", "83278 Traunstein", "Inhaber bzw. vertreten durch: Erika Muster", "Hauptstraße 1, 83278 Traunstein"]);
	});

	it("wertet alte Bedingungen aus und blendet leere Absätze aus", () => {
		const out = resolveLegacyPortableText(
			[
				p("[wenn:registernummer] Registereintrag"),
				p("[wenn:ust_id|wirtschafts_id] Steuerliche Angaben"),
				p("[wenn:streitschlichtung=Nicht] Nicht bereit."),
				p("[wenn:streitschlichtung=Bereit] Bereit: {schlichtungsstelle}"),
				p("[wenn:dsb] Datenschutzbeauftragter"),
				p("USt-IdNr.: {ust_id}"),
			],
			fd,
		);
		expect(texts(out)).toEqual(["Registereintrag", "Nicht bereit."]);
	});

	it("lässt neue Platzhalter und Unbekanntes in Ruhe", () => {
		const out = resolveLegacyPortableText([p("{undt.phone} · {unbekannt} · {email}")], fd);
		expect(texts(out)).toEqual(["+49 861 123456 · {unbekannt} · kontakt@example.com"]);
	});

	it("verändert das Original nicht", () => {
		const input = [p("{firma}")];
		resolveLegacyPortableText(input, fd);
		expect(input[0]!.children[0]!.text).toBe("{firma}");
	});
});
