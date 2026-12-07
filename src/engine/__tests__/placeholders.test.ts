import { describe, expect, it } from "vitest";
import { hasPlaceholder, resolveDeep, resolvePortableText, resolveString, resolveText } from "../placeholders";

const values = { company_name: "Muster GmbH", phone: "0821 123", phone_link: "tel:0821123", fax: "", website: "", legal_form: "GmbH" };

function block(text: string, markDefs: unknown[] = [], marks: string[] = []) {
	return { _type: "block", _key: text.slice(0, 8), style: "normal", markDefs, children: [{ _type: "span", text, marks }] };
}

describe("Text", () => {
	it("ersetzt bekannte Schlüssel, lässt unbekannte stehen", () => {
		expect(resolveString("Ruf {undt.company_name} an: {undt.phone}", values)).toBe("Ruf Muster GmbH an: 0821 123");
		expect(resolveString("{undt.tippfehler}", values)).toBe("{undt.tippfehler}");
	});
	it("leere bekannte Schlüssel werden zu nichts", () => expect(resolveString("Fax: {undt.fax}", values)).toBe("Fax: "));
	it("zählt gefundene und befüllte", () => expect(resolveText("{undt.fax}{undt.phone}{undt.x}", values)).toMatchObject({ found: 2, filled: 1 }));
	it("erkennt Platzhalter nur in Strings", () => {
		expect(hasPlaceholder("a {undt.phone}")).toBe(true);
		expect(hasPlaceholder(null)).toBe(false);
		expect(hasPlaceholder("{undt.Phone}")).toBe(false);
	});
	it("Werte werden nicht als Platzhalter erneut ausgewertet", () => {
		expect(resolveString("{undt.a}", { a: "{undt.b}", b: "X" })).toBe("{undt.b}");
	});
	it("HTML im Wert bleibt Text (escapt der Renderer)", () => {
		expect(resolveString("{undt.a}", { a: "<script>" })).toBe("<script>");
	});
});

describe("Portable Text", () => {
	it("ersetzt in Spans und lässt das Original unverändert", () => {
		const input = [block("Tel. {undt.phone}")];
		const out = resolvePortableText(input, values);
		expect(out[0]?.children[0]?.text).toBe("Tel. 0821 123");
		expect(input[0]?.children[0]?.text).toBe("Tel. {undt.phone}");
	});
	it("Absatz mit nur leeren Platzhaltern entfällt", () => {
		expect(resolvePortableText([block("Fax: {undt.fax}"), block("bleibt")], values)).toHaveLength(1);
	});
	it("Bedingungen am Absatzanfang", () => {
		const out = resolvePortableText(
			[block("[wenn:website] Web: {undt.website}"), block("[wenn:fax|phone] Erreichbar"), block("[wenn:legal_form=gmbh] Haftung beschränkt"), block("[wenn:legal_form=AG] nein")],
			values,
		);
		expect(out.map((b) => b.children[0]?.text)).toEqual(["Erreichbar", "Haftung beschränkt"]);
	});
	it("Link-Adressen werden ersetzt und geprüft", () => {
		const out = resolvePortableText(
			[
				block("Anrufen", [{ _key: "l", _type: "link", href: "{undt.phone_link}" }], ["l"]),
				block("Böse", [{ _key: "m", _type: "link", href: "{undt.x}javascript:alert(1)" }], ["m"]),
				block("Böse 2", [{ _key: "n", _type: "link", href: "{undt.a}" }], ["n"]),
			],
			{ ...values, a: "javascript:alert(1)" },
		);
		expect(out[0]?.markDefs[0]).toMatchObject({ href: "tel:0821123" });
		expect(out[1]?.markDefs[0]).toMatchObject({ href: "#" });
		expect(out[2]?.markDefs[0]).toMatchObject({ href: "#" });
	});
	it("Plugin-Blöcke werden über ihre Strings aufgelöst, _-Schlüssel bleiben", () => {
		const out = resolvePortableText([{ _type: "x", _key: "{undt.phone}", title: "{undt.company_name}" }], values);
		expect(out[0]).toEqual({ _type: "x", _key: "{undt.phone}", title: "Muster GmbH" });
	});
});

describe("resolveDeep", () => {
	it("löst verschachtelte Werte auf, mit Tiefengrenze", () => {
		expect(resolveDeep({ a: ["{undt.phone}", { b: "{undt.company_name}" }] }, values)).toEqual({ a: ["0821 123", { b: "Muster GmbH" }] });
		let deep: unknown = "{undt.phone}";
		for (let i = 0; i < 20; i++) deep = { d: deep };
		expect(JSON.stringify(resolveDeep(deep, values))).toContain("{undt.phone}");
	});
});
