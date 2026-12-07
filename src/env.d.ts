/// <reference types="astro/client" />
// Nur für `npm run typecheck` (tsc) im Paket; im Projekt übernimmt astro check die .astro-Dateien.
declare module "*.astro" {
	const Component: (props: Record<string, unknown>) => unknown;
	export default Component;
}
