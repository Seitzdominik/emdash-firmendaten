// @vitest-environment happy-dom
/** Info-Fenster und Menüs dürfen am Handy nie über den rechten Rand stehen (Test aus emdash-smtp f98d6ad übernommen) */
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InfoButton } from "../ui";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
	vi.restoreAllMocks();
	if (root) await act(async () => root!.unmount());
	host?.remove();
	root = host = null;
});

describe("Info-Fenster und Menüs bleiben im Bild", () => {
	// Bereich 24 bis 351 px (Handy mit 375 px), Fenster 327 px breit, Button 24 px breit
	it.each([
		[24, "start", 0],
		[176, "start", -152],
		[327, "start", -303],
		[327, "end", -303],
		[24, "end", 0],
	] as const)("misst rechtsbündig, Button bei %i px, Kante %s", async (wrapLeft, align, left) => {
		const measured: string[] = [];
		vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
			if (this.classList.contains("eda-pop")) measured.push(`${this.style.left}|${this.style.right}`);
			return 327;
		});
		vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
			const [l, w] = this.classList.contains("eda-pop-wrap") ? [wrapLeft, 24] : [24, 327];
			return { left: l, right: l + w, width: w } as DOMRect;
		});
		host = document.createElement("div");
		document.body.appendChild(host);
		root = createRoot(host);
		await act(async () => root!.render(React.createElement("div", { className: "eda" }, React.createElement(InfoButton, { label: "Mehr", align, children: "Text" }))));
		await act(async () => host!.querySelector("button")!.click());
		expect(new Set(measured)).toEqual(new Set(["auto|0px"]));
		const pop = host.querySelector<HTMLElement>(".eda-pop")!;
		expect([parseFloat(pop.style.left), pop.style.right]).toEqual([left, "auto"]);
	});
});
