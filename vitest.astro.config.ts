import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getViteConfig } from "astro/config";
import { generateBlockComponentsModule } from "./node_modules/emdash/src/astro/integration/virtual-modules.ts";
import { firmendaten } from "./src/index";

/**
 * Tests mit den echten .astro-Dateien, von Astro übersetzt. Die Liste der Bausteine erzeugt EmDash selbst aus dem
 * Descriptor, wie beim Bauen einer Website; die übrigen Module, die sonst das Bauen liefert, bleiben leer.
 */
const LIST = "virtual:emdash/block-components";
const buildModules = {
	name: "emdash-build-modules",
	enforce: "pre" as const,
	resolveId: (id: string) => (/^(virtual:emdash|cloudflare:)/.test(id) ? `\0${id}` : undefined),
	load(id: string) {
		if (id === `\0${LIST}`) return generateBlockComponentsModule([firmendaten()]);
		return /^\0(virtual:emdash|cloudflare:)/.test(id) ? "export default {};" : undefined;
	},
};

/** Das Paket unter seinem eigenen Namen, aufgelöst über "exports" wie in einer Website */
const { exports } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { exports: Record<string, string> };
const alias = Object.entries(exports).map(([entry, file]) => ({
	find: new RegExp(`^emdash-firmendaten${entry.slice(1)}$`),
	replacement: fileURLToPath(new URL(file, import.meta.url)),
}));

export default getViteConfig(
	{
		plugins: [buildModules],
		resolve: { alias },
		test: {
			name: "astro",
			include: ["src/**/*.astro.test.ts"],
			// Der erste Test übersetzt alle Komponenten von EmDash, auf GitHub dauert das über 5 Sekunden
			testTimeout: 60_000,
			server: { deps: { inline: [/node_modules\/emdash\//, /astro-portabletext/] } },
		},
	} as Parameters<typeof getViteConfig>[0],
	{ configFile: false, logLevel: "error" },
);
