# emdash-firmendaten

Firmendaten für [EmDash](https://github.com/emdash-cms/emdash): alle Unternehmensangaben an einer Stelle,
gepflegt im Admin oder über Claude (MCP), ausgegeben überall auf der Website.

- **Pflichtangaben** fürs Impressum je Rechtsform (§ 5 DDG, § 18 MStV, § 36 VSBG), mit Prüfung, was fehlt
- **Öffnungszeiten**, **Preise & Leistungen**, **Social Media**, **FAQ**, **Infobanner**
- **Platzhalter** `{undt.phone}` in Seiten, Beiträgen, Titeln und SEO-Angaben, Bedingungen `[wenn:…]`
- **Blöcke** im Editor (Slash-Menü „Firmendaten“) und **Astro-Komponenten** für eigene Vorlagen
- **JSON-LD** `/#organization` mit Anschrift, Kontakt, Öffnungszeiten und Profilen
- **Rechtsseiten-Prüfung**, **Sicherung und Import** (auch aus dem WordPress-Plugin „Unternehmensdaten“)
- **Rechnungsangaben** für andere Plugins: Steuernummer, Bankverbindung und `sellerForInvoice()` ohne Astro
- **KI-Zugriff** mit festen Grenzen: Kritische Angaben ändert nur ein Mensch im Admin, siehe unten
- Oberfläche auf Deutsch, Speichern mit Revision und Konfliktschutz, kein öffentlicher Endpunkt

Das ist der EmDash-Port des WordPress-Plugins „Unternehmensdaten“. Die Schlüssel der Angaben sind dieselben.

## Einbau

```bash
npm install github:Seitzdominik/emdash-firmendaten#v0.4.5
```

```js
// astro.config.mjs
import { firmendaten } from "emdash-firmendaten";
emdash({ plugins: [firmendaten()] });
```

Vorlagen, Admin, MCP, Zugriff aus anderen Plugins und der Umstieg vom Baustein „stammdaten-recht“: siehe
[EINBAU.md](EINBAU.md).

## KI-Zugriff (MCP)

**Sicherheitsupdate 0.4.2: Die KI ändert keine kritischen Angaben mehr. Bitte zeitnah aktualisieren.**

Die KI liest alle Angaben. Ändern darf sie nur Telefon, Fax, Links, Öffnungszeiten, Preise, Social, FAQ und Infobanner,
und diese Änderungen sind sofort auf der Website. Kontaktformular, Website und Infobanner verlinkt sie nur auf die eigene
Website, in Texte schreibt sie keine Bankverbindung. Alles andere ändert nur ein Mensch im Admin, auch wenn das Token einem
Admin-Konto gehört. Die Liste steht in `src/ai.ts`, neue Felder sind von selbst gesperrt.

**Nach dem Update auf 0.4.2 ist der KI-Zugriff aus,** bis ihn jemand unter *Plugins › Firmendaten* neu bestätigt.

## Aufbau

| Export | Inhalt |
|---|---|
| `emdash-firmendaten` | Descriptor `firmendaten()` für `astro.config.mjs` |
| `emdash-firmendaten/plugin` | Plugin im Worker: Routen, Hooks (`page:metadata`, `page:fragments`), MCP |
| `emdash-firmendaten/admin` | Admin-Seite (React) |
| `emdash-firmendaten/astro` | `getFirmendaten(Astro)`, `<FirmendatenText>`, Komponenten, Blöcke |
| `emdash-firmendaten/block-components` | Liste der Bausteine, lädt EmDash selbst |
| `emdash-firmendaten/server` | `readFirmendaten()`, `sellerForInvoice()` für andere Plugins, `BANNER_SCRIPT` für die CSP (ohne Astro) |
| `emdash-firmendaten/legacy` | Übergang für alte Platzhalter der Collection `stammdaten` |

Fähigkeiten: `hooks.page-fragments:register` (Infobanner), `content:read` und `schema:read` (Prüfung der
Rechtsseiten). Kein Schreibzugriff auf Inhalte.

## Entwicklung

```bash
npm install
npm test
npm run typecheck
```

Berufe und Kammern stehen in `data/berufe.json`. `npm run berufe` erzeugt daraus
`src/engine/berufe.data.ts`, `npm run berufe:check` prüft, ob beide zusammenpassen.

## Lizenz

GPL-2.0-or-later, wie das WordPress-Plugin.
