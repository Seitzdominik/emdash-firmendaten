import { defineConfig } from "vitest/config";

/** Module, die sonst Astro oder Cloudflare beim Bauen der Website liefert; die Laufzeit von EmDash lädt sie beim Start */
const emdashBuildModules = {
	name: "emdash-build-modules",
	enforce: "pre" as const,
	resolveId: (id: string) => (/^(virtual:|astro:|cloudflare:)/.test(id) ? `\0${id}` : undefined),
	load: (id: string) =>
		/^\0(virtual:|astro:|cloudflare:)/.test(id)
			? "export default {}; export const devServer = false; export const getLiveCollection = async () => ({ entries: [] }); export const defineLiveCollection = (x) => x;"
			: undefined,
};

export default defineConfig({
	test: {
		projects: [
			{ test: { name: "paket", include: ["src/**/__tests__/**/*.test.ts"], exclude: ["src/**/*.runtime.test.ts", "src/**/*.astro.test.ts"] } },
			{
				// Tests gegen die echte Laufzeit von EmDash: nur hier läuft das Paket emdash durch Vite
				plugins: [emdashBuildModules],
				test: { name: "emdash", include: ["src/**/*.runtime.test.ts"], server: { deps: { inline: [/node_modules\/emdash\//] } } },
			},
			// Tests mit den echten .astro-Dateien, übersetzt von Astro
			"./vitest.astro.config.ts",
		],
	},
});
