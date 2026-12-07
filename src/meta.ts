/** Gemeinsame Kennung für Descriptor (astro.config) und Plugin (Worker). Version = package.json (Test prüft das). */
export const PLUGIN_ID = "firmendaten";
export const VERSION = "0.1.0";
/**
 * page:fragments für das Infobanner am Seitenanfang; content:read und schema:read nur für die Prüfung der
 * verknüpften Rechtsseiten (Route legal/status). Kein Schreibzugriff: „Seite anlegen“ läuft im Admin über die
 * normale Inhalts-API mit den Rechten der angemeldeten Person.
 */
export const CAPABILITIES = ["hooks.page-fragments:register", "content:read", "schema:read"] as const;
