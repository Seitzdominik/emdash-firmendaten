/**
 * emdash-firmendaten: Registrierung in astro.config.mjs
 *
 *   import { firmendaten } from "emdash-firmendaten";
 *   emdash({ plugins: [firmendaten()] })
 *
 * Website-Komponenten: `emdash-firmendaten/astro`. Übergang für alte Stammdaten-Platzhalter:
 * `emdash-firmendaten/legacy`. Einbau siehe EINBAU.md.
 */
import type { PluginDescriptor } from "emdash";
import { BLOCKS } from "./blocks";
import { CAPABILITIES, PLUGIN_ID, VERSION } from "./meta";

export function firmendaten(): PluginDescriptor {
	return {
		id: PLUGIN_ID,
		displayName: "Firmendaten",
		description: "Alle Unternehmensangaben an einer Stelle: Pflichtangaben, Öffnungszeiten, Social, SEO.",
		version: VERSION,
		entrypoint: "emdash-firmendaten/plugin",
		adminEntry: "emdash-firmendaten/admin",
		componentsEntry: "emdash-firmendaten/block-components",
		adminPages: [{ path: "/", label: "Firmendaten", icon: "buildings" }],
		portableTextBlocks: BLOCKS,
		format: "native",
		capabilities: [...CAPABILITIES],
	} as PluginDescriptor;
}

export default firmendaten;
