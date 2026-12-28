# Firmendaten in ein EmDash-Projekt einbauen

Gilt für EmDash ab 1.7 mit Astro 7 auf Cloudflare (Blog- oder Starter-Vorlage, auch `emdash-starter`).
Im Starter ist alles schon eingebaut, dort reichen die Schritte 5 bis 7.

**EmDash-Version:** Das Paket verlangt `emdash` `>=1.7.0 <2` und ist nur damit geprüft. Steht im Projekt noch
`"emdash": "^1.5.0"`, installiert npm zwar 1.7.x (das erlaubt `^1.5.0`), garantiert ist das aber nicht: ein
Lockfile mit 1.5 oder 1.6 bleibt dabei und löst eine Peer-Warnung aus. Deshalb in der `package.json`
`"emdash": "^1.7.0"` eintragen.

## 1. Paket installieren

```bash
npm install github:Seitzdominik/emdash-firmendaten#v0.4.5
```

In der `package.json` steht danach `"emdash-firmendaten": "github:Seitzdominik/emdash-firmendaten#v0.4.5"`.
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
3. *Einbinden*: Rechtsseiten über „Vorhandene verknüpfen“ eintragen oder mit „Seite anlegen“ einen Entwurf mit
   Baustein erzeugen.
4. *Einstellungen*: nicht gebrauchte Bereiche abschalten und festlegen, wer die Angaben pflegen darf
   (Standard: Administratoren und Redakteure).

5. Zum Schluss Impressum und Datenschutz auf der fertigen Website öffnen und nachsehen, ob die Angaben dastehen. Kennt
   EmDash einen Baustein nicht, bleibt die Stelle leer; nur im Quelltext steht dann
   `PortableText [components.type] is missing "undt-imprint"`. Nach jedem Update kurz wiederholen.

## 6. Claude (MCP)

1. Unter *Plugins › Firmendaten › Details* „Agent access“ einschalten.
2. Beim Connector bzw. Token den Bereich „Plugin tools: Firmendaten“ anhaken.

Danach gibt es die Werkzeuge `firmendaten__get`, `__schema`, `__update` (mit Revision, gleiche Prüfung wie im
Admin), `__check` (Pflichtangaben und Rechtsseiten) und `__placeholders`.

`__update` ändert nur Telefon, Fax, Links, Öffnungszeiten, Preise, Social, FAQ und Infobanner. Anschrift, E-Mail,
Bankverbindung, Steuer und alles Übrige ändert nur ein Mensch im Admin. Kontaktformular, Website und Infobanner führen
nur auf die eigene Website. Texte enthalten keine Bankverbindung (IBAN oder Kontonummer mit BLZ) und keine unsichtbaren
Zeichen, die die Schreibrichtung ändern. Passt etwas nicht dazu, wird der ganze Aufruf abgelehnt.
Änderungen über die KI stehen mit Feldnamen und Zeitpunkt im Log des Workers.

Die eigene Website ist die Adresse, die in EmDash unter *Einstellungen* steht.

Ändert ein Update die Beschreibung eines Werkzeugs, schaltet EmDash den Zugriff ab, bis ihn jemand neu bestätigt.

## 7. Cache

Ein Plugin kann den Route-Cache von Astro nicht leeren. Route-Cache aus lassen oder nur mit kurzer `maxAge`,
sonst zeigen Seiten nach dem Speichern noch alte Firmendaten. „Heute geöffnet“, „Jetzt geöffnet“ und das
Infobanner rechnen im Browser nach und bleiben auch auf gecachten Seiten richtig.

**Content-Security-Policy:** Das Infobanner bringt ein kleines Inline-Skript mit (Schließen-Button, Zeitraum).
Seiten mit `script-src` ohne `'unsafe-inline'` erlauben es per Hash. Der Text ist fest und kommt als Export:

```ts
import { BANNER_SCRIPT } from "emdash-firmendaten/server";
const hash = `'sha256-${createHash("sha256").update(BANNER_SCRIPT).digest("base64")}'`;
```

Der Einstieg `emdash-firmendaten/server` lädt keine Komponenten und passt deshalb für Middleware und Hilfsdateien.
Aus `emdash-firmendaten/astro` gibt es `BANNER_SCRIPT` weiterhin.

`createHash` kommt aus `node:crypto` (auf Cloudflare mit `nodejs_compat`); ohne das geht es auch mit
`crypto.subtle.digest("SHA-256", …)`.

Jede Änderung am Skript ändert auch den Hash; Projekte mit CSP müssen ihn dann neu übernehmen. Deshalb den Hash
wie oben aus `BANNER_SCRIPT` selbst ausrechnen und keinen festen Wert eintragen, dann passt er nach jedem Update
von allein. Ändert sich der Text in einer neuen Version, steht das zusätzlich im CHANGELOG.

## 8. Für andere Plugins

Andere Plugins im selben Worker (etwa `emdash-commerce` für Rechnungen) lesen die Firmendaten über
`emdash-firmendaten/server`. Das braucht kein Astro und funktioniert in Plugin-Routen, Webhooks, Cron-Jobs und
bei der PDF-Erzeugung.

```ts
import { readFirmendaten, sellerForInvoice } from "emdash-firmendaten/server";

const fd = await readFirmendaten();           // Firmendaten, wie getFirmendaten(Astro)
const seller = sellerForInvoice(fd);           // InvoiceSeller
if (!seller.ready) {
	// seller.missing: [{ key, label, basis }], etwa „Steuernummer oder USt-IdNr.“
}
seller.name;  seller.address.lines;  seller.tax.taxNumber;  seller.bank?.iban;
seller.tax.euKuId;  seller.tax.chVatId;  seller.tax.chTaxRep;  // seit 0.3.0, leer = ""
seller.profile.sellsToConsumers;                               // seit 0.3.0, true | false | null
fd.text("Rechnung von {undt.company_name}");  // Platzhalter wie überall
```

- **Quelle:** derselbe Schnappschuss wie für die Vorlagen (Plugin-Setting `public`), also dieselben
  Rechtsform-Regeln und Platzhalter. Gelesen wird mit `getPluginSetting()` aus `emdash`: mit Anfrage aus deren
  Datenbank, ohne Anfrage (Cron) aus der konfigurierten Datenbank des Workers. Ein `PluginContext` hilft hier
  nicht, `ctx.settings` sieht nur die Einstellungen des eigenen Plugins. Eine Schnittstelle zwischen Plugins
  gibt es in EmDash nicht (Stand 1.7).
- **Fehler:** `readFirmendaten()` wirft, wenn die Datenbank nicht antwortet. Ein Rechnungslauf bricht dann ab
  und wiederholt später, statt mit leeren Angaben weiterzumachen.
- **Noch nichts gespeichert:** `fd.snapshot` ist `null`, `sellerForInvoice(fd).ready` ist `false`.
- **Pflichtangaben** in `missing`: Firma bzw. Name, Inhaber (Einzelunternehmen, Freiberufler, e.K.),
  Anschrift, Steuernummer oder USt-IdNr. (§ 14 Abs. 4 UStG), bei Kleinunternehmern der Hinweis auf § 19 UStG
  (§ 34a UStDV), bei Registerformen Registergericht und Nummer, bei Kapitalgesellschaften und Genossenschaften
  Geschäftsführung bzw. Vorstand (§ 37a HGB, § 35a GmbHG, § 80 AktG, § 125a HGB). Die Bankverbindung ist keine
  Pflichtangabe; `bank` ist `null`, solange keine IBAN eingetragen ist.
- **Nicht in Firmendaten:** Rechnungsnummern, Zahlungsziele, Belegadresse der Buchhaltung. Das gehört in die
  Einstellungen des Shops.
- **Tests:** `readFirmendaten({ snapshot })` nimmt einen Schnappschuss direkt, ohne Datenbank.
- **Paket:** in der `package.json` des anderen Plugins `emdash-firmendaten` als Peer-Abhängigkeit eintragen,
  damit es dieselbe Installation nutzt wie die Website.
- **Version:** `seller.v` ist seit 0.3.0 `2`. Neue Angaben kommen nur dazu, nichts wird umbenannt. Ein Stand
  mit Version 1 wird von `sellerForInvoice()` mit leeren neuen Feldern ergänzt (`sellsToConsumers` dann
  `null`, bis der Schnappschuss beim nächsten Seitenaufruf neu berechnet ist).
- **Verkauf an Verbraucher:** `profile.sellsToConsumers` ist `true` oder `false`, sobald gespeichert wurde (die
  Frage steht auf „nein“, bis jemand sie ändert; ob sie bewusst beantwortet wurde, speichert Firmendaten nicht).
  `null` heißt unbekannt: noch nichts gespeichert oder ein Stand aus 0.2.x vor der Neuberechnung.
- **Steuervertreter:** `tax.chTaxRep` hat Zeilenumbrüche (`\n`), je Zeile eine Angabe. Leer, solange keine
  MWST-Nummer eingetragen ist.

### Direktlinks in die Firmendaten

Fehlt eine Angabe, kann das andere Plugin direkt auf das Feld verlinken:

```ts
import { firmendatenAdminLink } from "emdash-firmendaten/server";

firmendatenAdminLink({ field: "vat_id" });   // "/_emdash/admin/plugins/firmendaten#feld=vat_id"
firmendatenAdminLink({ section: "tax" });    // "/_emdash/admin/plugins/firmendaten#bereich=tax"
firmendatenAdminLink({ field: "vat_status" }); // Frage der Rechtsform-Karte
```

`#feld=<key>` öffnet *Firma*, wechselt auf die Karte des Felds, holt es in Sicht und setzt den Fokus, einmal je
Hash-Wechsel. `#bereich=<abschnitt|karte>` öffnet die Karte am Abschnitt. Erlaubt sind nur Schlüssel aus dem
Register (`missing[].key` passt direkt, außer `tax_id` und `firmendaten`: dafür `{ section: "tax" }` bzw. ohne
Hash). Fragen der Rechtsform-Karte (`vat_status`, `sells_to_consumers`, `legal_form` …) gehen über `#feld=` wie
Felder: die Karte über den Reitern klappt auf, die Frage bekommt den Fokus; gilt sie gerade nicht (etwa
`vsbg_participation` ohne Verbraucher), bleibt es bei der Karte. Unbekannte Schlüssel wirft `firmendatenAdminLink()`; im Admin werden sie ignoriert. Gilt ein Feld gerade
nicht (Rechtsform, Profil), öffnet sich nur die Karte. Ohne Administratorrechte gibt es nur die Kontaktangaben.

Steuernummer (`{undt.tax_number}`), EU-KU-ID (`{undt.eu_ku_id}`), Schweizer MWST-Nummer (`{undt.ch_vat_id}`),
Steuervertreter (`{undt.ch_tax_rep}`) und Bankverbindung (`{undt.bank_account_holder}`, `{undt.bank_iban}`,
`{undt.bank_bic}`, `{undt.bank_name}`) stehen nicht im Impressum und nicht im JSON-LD. Als Platzhalter erscheinen
sie nur dort, wo sie jemand bewusst einsetzt.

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

Von 0.1.x auf 0.2.0: nichts zu tun. Die Verkäuferangaben für Rechnungen werden beim ersten Seitenaufruf oder
beim Öffnen der Firmendaten aus den gespeicherten Angaben nachgezogen. Zurück auf 0.1.x geht nur, solange
weder Steuernummer noch Bankverbindung eingetragen sind (0.1.x lehnt die neuen Felder als unbekannt ab).

Von 0.2.x auf 0.3.0: nichts zu tun. Die Verkäuferangaben werden beim nächsten Seitenaufruf auf Version 2
gebracht; bis dahin ergänzt `sellerForInvoice()` die neuen Felder leer. Kein Rückweg auf 0.2: Nach dem Update
liest 0.2 die Daten nicht mehr.

Von 0.3.x auf 0.4.x: nichts zu tun. Nur die Oberfläche im Admin ist neu, Daten und Schnittstellen bleiben gleich.

Auf 0.4.2, bitte zeitnah: Sicherheitsupdate für den KI-Zugriff. Er ist danach aus. Unter *Plugins › Firmendaten › Details* „Agent access“ neu bestätigen, wenn
du ihn nutzt. Eigene Skripte mit Token erreichen nur die Routen hinter den Werkzeugen.

Auf 0.4.4: nichts zu tun. Steht im Projekt `import "emdash/ui"` nur vor einem Import aus `emdash-firmendaten`, damit die
Bausteine erscheinen, kann die Zeile weg.

Auf 0.4.5: nichts zu tun, ein bestätigter KI-Zugriff bleibt an.

## Entwicklung

- `src/admin/ui` ist eine Kopie der gemeinsamen Admin-Bausteine aus `emdash-smtp` und wird hier nicht geändert.
  Aktualisieren: Dateien neu kopieren, Kopfzeile mit Commit anpassen, Prüfsummen in
  `src/admin/__tests__/ui-copy.test.ts` erneuern.
- Im Paket: `npm install`, `npm test` (Vitest), `npm run typecheck`, `npm run berufe:check`.
- `src/engine/iban.ts` ist eine unveränderte Kopie aus `emdash-smtp` (`src/templates/iban.ts`) und wird nur dort gepflegt.
  Neue Fassung kopieren und die Prüfsumme in `src/__tests__/ki-felder.test.ts` erneuern.
- `src/astro/block-components.ts` ist die Liste der Bausteine für EmDash. Weder sie noch eine Komponente darin darf
  `emdash/ui` laden, sonst hängt die Ausgabe wieder an der Ladereihenfolge (Test `ladereihenfolge.astro.test.ts`).
- Im Testprojekt per Pfad einbinden: `.npmrc` mit `install-links=true` und
  `npm install ../emdash-firmendaten`. Dann installiert npm eine Kopie statt eines Symlinks, und `react` und
  `emdash` gibt es nur einmal. Nach Änderungen am Paket `rm -rf node_modules/emdash-firmendaten`, den Befehl
  wiederholen und den Dev-Server neu starten. Bei gleicher Versionsnummer kopiert npm sonst nicht neu, und
  Plugin-Servercode lädt der Dev-Server nicht per HMR nach.
- Vor dem Push des Testprojekts die Abhängigkeit wieder auf den Tag stellen, sonst scheitert der
  Cloudflare-Build am lokalen Pfad.
