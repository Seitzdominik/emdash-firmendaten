# Firmendaten in ein EmDash-Projekt einbauen

Gilt für EmDash ab 1.7 mit Astro 7 auf Cloudflare (Blog- oder Starter-Vorlage, auch `emdash-starter`).
Im Starter ist alles schon eingebaut, dort reichen die Schritte 5 bis 7.

## 1. Paket installieren

```bash
npm install github:Seitzdominik/emdash-firmendaten#v0.1.0
```

In der `package.json` steht danach `"emdash-firmendaten": "github:Seitzdominik/emdash-firmendaten#v0.1.0"`.
`package.json` und `package-lock.json` committen, Cloudflare baut mit genau diesem Stand.

Das Paket enthält TypeScript-Quelltext ohne Build-Schritt (wie `@emdash-cms/plugin-forms`). Vorausgesetzt
werden `emdash`, `astro`, `react` und `zod`, die jedes EmDash-Projekt schon hat.

## 2. Plugin registrieren

`astro.config.mjs`:

```js
import { firmendaten } from "emdash-firmendaten";

emdash({
	// …
	plugins: [/* andere Plugins */, firmendaten()],
}),
```

## 3. Vorlagen umstellen

Die Website liest die Firmendaten serverseitig, ein Lesezugriff je Anfrage:
`const fd = await getFirmendaten(Astro)`.

**Seiten und Beiträge** (`src/pages/pages/[slug].astro`, `src/pages/posts/[slug].astro`):

```astro
---
import { FirmendatenText, getFirmendaten } from "emdash-firmendaten/astro";
const fd = await getFirmendaten(Astro);
---
<h1 {...page.edit.title}>{fd.heading(page.data.title)}</h1>
<div class="prose" {...page.edit.content}>
	<FirmendatenText value={page.data.content} />
</div>
```

- `<FirmendatenText>` ersetzt `<PortableText>`. Es löst `{undt.key}` und `[wenn:…]` auf und rendert die
  Firmendaten-Blöcke. Im Edit-Modus gibt es den Text unverändert weiter, damit die Platzhalter bearbeitbar
  bleiben.
- `fd.heading()` für sichtbare, inline bearbeitbare Titel (H1, Auszug). Im Edit-Modus bleibt der Platzhalter
  stehen.

**Layout** (`src/layouts/Base.astro`):

```astro
---
import { getFirmendaten } from "emdash-firmendaten/astro";
const fd = await getFirmendaten(Astro);
const title = fd.title(Astro.props.title);          // <title> immer aufgelöst
const legalLinks = fd.snapshot?.footer.legal.length
	? fd.snapshot.footer.legal
	: [
			{ href: "/rechtliches/impressum", label: "Impressum" },
			{ href: "/rechtliches/datenschutz", label: "Datenschutz" },
		];
---
```

Im Footer `legalLinks` statt fester Links ausgeben. Die Pfade kommen aus *Firmendaten › Einbinden*.

**Sektionen und andere Textfelder:** `fd.text(wert)` für Strings, `fd.resolve(blockdaten)` für ganze Objekte.

**Meta-Angaben:** Meta-Beschreibung, `og:*` und `twitter:*` löst der Hook `page:metadata` selbst auf. Er gibt
auch das JSON-LD `/#organization` aus (Anschrift, Kontakt, Öffnungszeiten, `sameAs`) und bei Bedarf FAQPage.
Dafür ist in der Vorlage nichts zu tun.

## 4. Komponenten und Blöcke

Im Editor gibt es im Slash-Menü die Kategorie „Firmendaten“: Impressum, Anschrift, Footer mit Rechtslinks,
Rechtslinks, Datenschutz-Baustein, Öffnungszeiten, Heutige Öffnungszeiten, Jetzt geöffnet, Preisliste, FAQ,
Social Media und Infobanner.

In Astro-Vorlagen:

```astro
---
import { Impressum, Address, Oeffnungszeiten, JetztGeoeffnet, SocialMedia } from "emdash-firmendaten/astro";
---
<Oeffnungszeiten />
<SocialMedia />
```

Alle Exporte: `Address`, `Impressum`, `Datenschutz`, `Rechtslinks`, `FirmendatenFooter`, `Oeffnungszeiten`,
`HeuteGeoeffnet`, `JetztGeoeffnet`, `Preise`, `FAQ`, `SocialMedia`, `Infobanner`, `FirmendatenText`,
`Blocks`, `getFirmendaten`.

Eigene Ausgaben: `fd.get("phone")`, `fd.has("email")`, `fd.lines("representatives")`,
`fd.query("hours_grouped" | "hours" | "hours_special" | "prices" | "faq" | "social")`, `fd.isOpen()`,
`fd.today()`. Alle Platzhalter stehen zum Kopieren unter *Firmendaten › Einbinden*.

Das Plugin bringt nur strukturelles CSS mit (`undt-*`-Klassen). Farben, Schriften und Abstände kommen aus der
Website, also aus dem Design-System.

## 5. Im Admin freischalten und einrichten

1. Deployen. Unter *Plugins* „Firmendaten“ bestätigen.
2. *Firmendaten* öffnen. Auf einer neuen Seite zeigt die Übersicht eine Einrichtung in vier Schritten:
   Rechtsform, Fragen, Pflichtangaben, Impressum einbinden.
3. *Einbinden*: Rechtsseiten verknüpfen oder mit „Seite anlegen“ einen Entwurf mit Baustein erzeugen.
4. *Einstellungen*: nicht gebrauchte Bereiche abschalten und festlegen, wer die Angaben pflegen darf
   (Standard: Administratoren und Redakteure).

## 6. Claude (MCP)

1. Unter *Plugins › Firmendaten › Details* „Agent access“ einschalten.
2. Beim Connector bzw. Token den Bereich „Plugin tools: Firmendaten“ anhaken.

Danach gibt es die Werkzeuge `firmendaten__get`, `__schema`, `__update` (mit Revision, gleiche Prüfung wie im
Admin), `__check` (Pflichtangaben und Rechtsseiten) und `__placeholders`.

## 7. Cache

Ein Plugin kann den Route-Cache von Astro nicht leeren. Route-Cache aus lassen oder nur mit kurzer `maxAge`,
sonst zeigen Seiten nach dem Speichern noch alte Firmendaten. „Heute geöffnet“, „Jetzt geöffnet“ und das
Infobanner rechnen im Browser nach und bleiben auch auf gecachten Seiten richtig.

## Umstieg vom Baustein „stammdaten-recht“

1. `src/components/StammdatenSchema.astro` aus `Base.astro` entfernen und löschen, ebenso
   `src/utils/stammdaten.ts`. Sonst gibt es zwei Organization-Graphen mit derselben `@id`.
2. Rechtstexte mit alten Platzhaltern (`{firma}`, `[wenn:vertreten_durch]` …) laufen über den Übergang weiter
   (`src/pages/rechtliches/[slug].astro`):

   ```astro
   ---
   import { getEmDashEntry, getEditMeta } from "emdash";
   import { PortableText } from "emdash/ui";
   import { getFirmendaten } from "emdash-firmendaten/astro";
   import { resolveLegacyPortableText } from "emdash-firmendaten/legacy";

   const fd = await getFirmendaten(Astro);
   const editing = fd.editing || !!getEditMeta(data.content);
   const content = editing ? data.content : resolveLegacyPortableText(data.content, fd);
   ---
   <PortableText value={content} />
   ```

   Besser auf Dauer: Impressum-Text durch den Block „Impressum“ ersetzen, im Datenschutz den
   „Datenschutz-Baustein“ für den Verantwortlichen nutzen.
3. Werte aus der Collection `stammdaten` in *Firmendaten* eintragen (Admin oder MCP). Die Collection wird
   nicht mehr gelesen und kann gelöscht werden, sobald alles übertragen ist.
4. Kommt die Seite von WordPress mit dem Plugin „Unternehmensdaten“: dort *Sichern › Herunterladen*, hier unter
   *Sichern & Übertragen* einspielen.

## Update

Neue Version im Repo `emdash-firmendaten`: Version in `package.json` und `src/meta.ts` erhöhen, `CHANGELOG.md`
ergänzen, committen, Tag `vX.Y.Z` setzen, pushen. In jedem Projekt:

```bash
npm install github:Seitzdominik/emdash-firmendaten#vX.Y.Z
```

`package.json` und `package-lock.json` committen und pushen, Cloudflare baut neu. Die gespeicherten Daten
werden beim Laden migriert, falls sich das Datenmodell ändert.

## Entwicklung

- Im Paket: `npm install`, `npm test` (Vitest), `npm run typecheck`, `npm run berufe:check`.
- Im Testprojekt per Pfad einbinden: `.npmrc` mit `install-links=true` und
  `npm install ../emdash-firmendaten`. Dann installiert npm eine Kopie statt eines Symlinks, und `react` und
  `emdash` gibt es nur einmal. Nach Änderungen am Paket den Befehl wiederholen und den Dev-Server neu starten
  (Plugin-Servercode lädt er nicht per HMR nach).
- Vor dem Push des Testprojekts die Abhängigkeit wieder auf den Tag stellen, sonst scheitert der
  Cloudflare-Build am lokalen Pfad.
