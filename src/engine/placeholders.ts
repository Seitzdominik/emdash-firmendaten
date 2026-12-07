/**
 * Platzhalter-Engine. Ersetzt nur Text, nie HTML: Werte landen als Text in Strings bzw.
 * Portable-Text-Spans und werden vom Renderer escapt.
 *
 *   {undt.key}              Wert aus dem Schnappschuss
 *   [wenn:key] …            Absatz nur, wenn key befüllt ist (am Absatzanfang)
 *   [wenn:a|b] …            wenn mindestens einer befüllt ist
 *   [wenn:key=Text] …       wenn der Wert mit „Text“ beginnt
 *
 * Unbekannte Schlüssel bleiben stehen (Tippfehler fallen auf). Absätze, deren Platzhalter
 * alle leer sind, entfallen.
 */

export type Values = Record<string, string>;

const PLACEHOLDER = /\{undt\.([a-z0-9_]+)\}/g;
const HAS_PLACEHOLDER = /\{undt\.[a-z0-9_]+\}/;
const CONDITION = /^\s*\[wenn:([^\]]{1,200})\]\s*/;
const SAFE_URL = /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i;

export function hasPlaceholder(text: unknown): text is string {
	return typeof text === "string" && text.includes("{undt.") && HAS_PLACEHOLDER.test(text);
}

/** Ersetzt Platzhalter in einem String. Zählt gefundene und befüllte Platzhalter. */
export function resolveText(text: string, values: Values): { text: string; found: number; filled: number } {
	let found = 0;
	let filled = 0;
	const out = text.replace(PLACEHOLDER, (match, key: string) => {
		if (!Object.hasOwn(values, key)) return match;
		found++;
		const v = values[key] ?? "";
		if (v) filled++;
		return v;
	});
	return { text: out, found, filled };
}

export function resolveString(text: string, values: Values): string {
	return hasPlaceholder(text) ? resolveText(text, values).text : text;
}

function conditionMet(expr: string, values: Values): boolean {
	return expr.split("|").some((part) => {
		const [key, expected] = part.split("=").map((x) => x.trim());
		const value = (key && Object.hasOwn(values, key) ? values[key] : "") ?? "";
		if (expected === undefined) return value !== "";
		return value.toLowerCase().startsWith(expected.toLowerCase());
	});
}

type Span = { _type?: string; text?: unknown; [k: string]: unknown };
type MarkDef = { _type?: string; href?: unknown; [k: string]: unknown };
type PTBlock = { _type?: string; children?: Span[]; markDefs?: MarkDef[]; [k: string]: unknown };

/**
 * Portable Text: Platzhalter in Text-Spans und Link-Adressen ersetzen, Bedingungen auswerten.
 * Andere Blocktypen (auch Plugin-Blöcke) werden rekursiv über ihre String-Felder aufgelöst.
 * Gibt eine neue Struktur zurück, das Original bleibt unverändert.
 */
export function resolvePortableText<T>(value: T, values: Values): T {
	if (!Array.isArray(value)) return value;
	const out: unknown[] = [];
	for (const raw of value as unknown[]) {
		const block = raw as PTBlock;
		if (!block || typeof block !== "object") {
			out.push(raw);
			continue;
		}
		if (block._type !== "block" || !Array.isArray(block.children)) {
			out.push(resolveDeep(block, values));
			continue;
		}

		const children = block.children.map((c) => ({ ...c }));
		const first = children.find((c) => typeof c.text === "string");
		if (first && typeof first.text === "string") {
			const m = CONDITION.exec(first.text);
			if (m) {
				if (!conditionMet(m[1] ?? "", values)) continue;
				first.text = first.text.slice(m[0].length);
			}
		}

		let found = 0;
		let filled = 0;
		for (const child of children) {
			if (!hasPlaceholder(child.text)) continue;
			const r = resolveText(child.text, values);
			child.text = r.text;
			found += r.found;
			filled += r.filled;
		}
		if (found > 0 && filled === 0) continue;

		const markDefs = Array.isArray(block.markDefs)
			? block.markDefs.map((d) => {
					if (!hasPlaceholder(d.href)) return d;
					const href = resolveText(d.href, values).text.trim();
					return { ...d, href: SAFE_URL.test(href) ? href : "#" };
				})
			: block.markDefs;

		out.push({ ...block, children, markDefs });
	}
	return out as T;
}

/** Alle Strings in einem Wert (Blockdaten, Sektionen) rekursiv auflösen. Tiefe begrenzt. */
export function resolveDeep<T>(value: T, values: Values, depth = 0): T {
	if (depth > 12) return value;
	if (typeof value === "string") return resolveString(value, values) as T;
	if (Array.isArray(value)) {
		const isPortableText = value.some((v) => v && typeof v === "object" && (v as PTBlock)._type === "block");
		if (isPortableText) return resolvePortableText(value, values);
		return value.map((v) => resolveDeep(v, values, depth + 1)) as T;
	}
	if (value && typeof value === "object") {
		const o: Record<string, unknown> = {};
		for (const [k, v] of Object.entries(value)) o[k] = k.startsWith("_") ? v : resolveDeep(v, values, depth + 1);
		return o as T;
	}
	return value;
}
