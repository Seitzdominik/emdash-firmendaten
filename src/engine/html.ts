/**
 * Blöcke als HTML-Text, für Tests, Vorschau im Admin und MCP. Die Website rendert die Blöcke
 * über Astro-Komponenten (astro/Blocks.astro) und braucht diesen Weg nicht.
 * Alles wird escapt; Links stammen aus dem Schnappschuss und sind dort bereits geprüft.
 */
import type { Block, Line } from "./snapshot";

export function esc(value: string): string {
	return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function line(l: Line): string {
	return l.map((i) => (typeof i === "string" ? esc(i) : `<a href="${esc(i.href)}">${esc(i.text)}</a>`)).join("");
}

function lines(ls: Line[]): string {
	return ls.map(line).join("<br />");
}

export function blocksToHtml(blocks: Block[], level = 2): string {
	const lv = Math.min(6, Math.max(2, Math.trunc(level) || 2));
	return blocks
		.map((b) => {
			switch (b.t) {
				case "h":
					return `<h${lv} class="undt-block__title">${esc(b.text)}</h${lv}>`;
				case "address":
					return `<address class="undt-address">${lines(b.lines)}</address>`;
				case "p":
					return `<p${b.address ? ' class="undt-address"' : ""}>${lines(b.lines)}</p>`;
				case "dl":
					return `<dl class="undt-dl">${b.rows.map((r) => `<div class="undt-dl__row"><dt>${esc(r.label)}</dt><dd>${lines(r.lines)}</dd></div>`).join("")}</dl>`;
				case "ul":
					return `<ul class="undt-list">${b.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;
			}
		})
		.join("");
}
