# Changelog

## 0.4.5 (2026-12-28)

- KI-Zugriff: Die Prüfung auf Bankverbindungen in Texten ist genauer. Sie erkennt mehr Schreibweisen einer IBAN und auch
  Kontonummern mit Bankleitzahl. USt-ID, Steuernummer, Handelsregister und Telefonnummern lösen nichts aus.
- Unsichtbare Zeichen, die die Schreibrichtung ändern, schreibt die KI nicht neu in Texte. Die Absage nennt das Zeichen.
  Was schon im Text steht, bleibt erlaubt.
- Im Admin ändert sich nichts. Die Beschreibungen der Werkzeuge sind unverändert, ein bestätigter KI-Zugriff bleibt beim
  Update von 0.4.2 oder neuer an.

## 0.4.4 (2026-12-27)

- Bausteine erscheinen unabhängig davon, was die Website zuerst lädt. Lud eine Datei `emdash-firmendaten/astro` vor
  `emdash/ui` (etwa die Middleware wegen `BANNER_SCRIPT`), kannte EmDash keinen der Bausteine: Impressum und
  Datenschutz-Baustein blieben leer, ohne sichtbaren Fehler. Die Liste für EmDash liegt jetzt in einem eigenen Einstieg,
  `emdash-firmendaten/block-components`. Im Projekt ist dafür nichts zu ändern.
- `BANNER_SCRIPT` gibt es auch über `emdash-firmendaten/server`, ohne dass Komponenten mitgeladen werden. Der Text und
  damit der Hash sind unverändert, der Export aus `emdash-firmendaten/astro` bleibt.
- Die Beschreibungen der Werkzeuge sind unverändert, ein bestätigter KI-Zugriff bleibt beim Update von 0.4.2 oder 0.4.3 an.

## 0.4.3 (2026-12-27)

- IBAN in Texten der KI: Die Prüfung erkennt auch ähnlich aussehende Buchstaben und Ziffern anderer Schriften, gleich
  wie in `emdash-smtp`. Normaler kyrillischer oder griechischer Text löst nichts aus.
- `update` nennt in der Antwort die geänderten Felder (`changed`). Ändert ein Aufruf nichts, wird nichts gespeichert, und
  die Revision bleibt gleich.
- Die Beschreibungen der Werkzeuge sind unverändert, ein bestätigter KI-Zugriff bleibt beim Update von 0.4.2 an.

## 0.4.2 (2026-12-27)

**Sicherheitsupdate: Die KI ändert keine kritischen Angaben mehr. Bitte zeitnah aktualisieren.**

- **Die KI ändert nur noch** Telefon, Fax, Links, Öffnungszeiten, Preise, Social, FAQ und Infobanner. Alles andere ändert
  ein Mensch im Admin, auch bei Administratoren: Firmenname, Anschrift, E-Mail, Rechtsform, Register, Steuer,
  Bankverbindung, Rechtsseiten, Hinweis zur Umsatzsteuer, Suchmaschinen, Einstellungen und die übrigen Angaben.
- Kontaktformular, Website und Infobanner verlinkt die KI nur auf die eigene Website, Karten und Social-Profile nur mit
  `https://`. In Texte schreibt sie keine IBAN.
- Passt eine Angabe nicht dazu, lehnt `update` den ganzen Aufruf ab und nennt Felder und Link in den Admin. Unverändert
  mitgeschickte Werte stören nicht.
- Die Regel ist eine feste Liste erlaubter Felder. Neue Felder sind für die KI von selbst gesperrt.
- Tokens erreichen nur die Routen hinter den Werkzeugen, alle übrigen brauchen eine Anmeldung im Admin.
- Änderungen über die KI und abgelehnte Aufrufe stehen im Log des Workers: Feldnamen und Zeitpunkt, keine Werte.
- `update` ist als „destructive“ gekennzeichnet, Programme können vor dem Aufruf nachfragen.

**Nach dem Update ist der KI-Zugriff aus,** bis ihn jemand unter *Plugins › Firmendaten* neu bestätigt. Das ist gewollt:
EmDash verlangt es, sobald sich die Beschreibung eines Werkzeugs ändert. Admin und Website laufen ohne Pause weiter.

## 0.4.1 (2026-12-27)

- Info-Fenster und „…“-Menüs stehen auch beim Öffnen nie über den rechten Rand. Handy-Browser verbreitern sonst die
  Seite und nehmen das nicht zurück; bisher verhinderte das nur der Rahmen von EmDash. Der Block stammt aus
  `emdash-smtp` (f98d6ad).

## 0.4.0 (2026-12-23)

Neue Oberfläche im Admin, im gleichen Rahmen wie Mail und Shop. Daten, Rechte, Ausgabe auf der Website,
Platzhalter und Schnittstellen sind unverändert; nur die Prüfung zählt den zweiten Kommunikationsweg jetzt mit.

- **Rahmen:** Navigation links, Speichern und Verwerfen oben in der Kopfzeile, ein Entwurf über alle Seiten.
  Bausteine aus `emdash-smtp` (974330d) kopiert.
- **Übersicht:** fehlende Pflichtangaben als Liste mit Rechtsgrundlage, Stand der Bereiche, Einrichtung in vier
  Schritten wie bisher.
- **Pflichtangaben:** Kopfzeile, Menü, Tabs, Übersicht und Prüfung zählen aus einer Quelle. Der zweite
  Kommunikationsweg (Telefon oder Kontaktformular, § 5 Abs. 1 Nr. 2 DDG) zählt überall mit, auch solange die
  E-Mail-Adresse noch fehlt.
- **Firma:** Abschnitte als Cards mit Zusammenfassung, offen bei Lücken und Fehlern. Beschriftung über dem Feld,
  Feldbreite nach Inhalt, lange Erklärungen und Rechtsgrundlagen hinter dem Info-Button, Platzhalter per
  Kopier-Button.
- **Bereiche:** Vorschau in der Seitenspalte, Stand von Öffnungszeiten und Infobanner in der Kopfzeile.
- **Öffnungszeiten:** Sondertermine mit Uhrzeiten und Tage mit Mittagspause passen in jede Breite, auch neben der
  Vorschau und auf dem Handy.
- **Einbinden:** Rechtsseiten als Zeilen, die den Editor öffnen; Hinweis nur bei Abweichung. Platzhalter gruppiert
  mit Suche. Gibt es den Pfad schon, sagt „Seite anlegen“ das auf Deutsch und nennt den Weg zum Verknüpfen.
- **Sichern & Übertragen:** Einspielen und Rückgängig machen fragen vorher nach.
- Lässt sich nicht speichern, steht oben eine Liste der Angaben mit Sprung zum Feld, auch in den Bereichen.
- Direktlinks (`#feld=`, `#bereich=`) funktionieren wie in 0.3 und klappen die passende Card auf.

## 0.3.1 (2026-12-21)

- `BANNER_SCRIPT` wird aus `emdash-firmendaten/astro` exportiert. Damit kann eine Seite das Infobanner-Skript in
  einer Content-Security-Policy per Hash erlauben (etwa auf Kasse und Konto im Starter). Der Text ist fest, gleich
  für Fragment und Baustein und enthält kein „</“; ein Test hält das fest.

## 0.3.0 (2026-12-20)

Steuerangaben für Verkäufe ins EU-Ausland und in die Schweiz, Direktlinks für andere Plugins.

- Neue Felder unter *Steuer*, jeweils mit Prüfung und Platzhalter, nicht im Impressum:
  - **EU-Kleinunternehmer-Identifikationsnummer** (`{undt.eu_ku_id}`, § 19a UStG), Format `DE123456789EX`,
    nur bei Kleinunternehmern.
  - **Schweizer MWST-Nummer** (`{undt.ch_vat_id}`), gespeichert als `CHE-123.456.789 MWST` (TVA/IVA bleiben),
    Prüfziffer wie im UID-Register.
  - **Steuervertreter in der Schweiz** (`{undt.ch_tax_rep}`), mehrzeilig, nur solange eine MWST-Nummer
    eingetragen ist. Dafür neu im Register: `requires` (Feld gilt nur, wenn ein anderes befüllt ist).
- `InvoiceSeller` Version 2: `tax.euKuId`, `tax.chVatId`, `tax.chTaxRep` (leer = `""`) und
  `profile.sellsToConsumers` (`boolean | null`; null = unbekannt, also noch nichts gespeichert oder ein Stand
  aus 0.2.x vor der Neuberechnung). Nur ergänzt; Stände mit Version 1 liefert `sellerForInvoice()` ergänzt aus,
  der Schnappschuss wird beim nächsten Seitenaufruf neu berechnet.
- **Direktlinks** in den Admin: `…/plugins/firmendaten#feld=vat_id` öffnet Firma › Steuer, holt das Feld in
  Sicht und setzt den Fokus, einmal je Hash-Wechsel; `#bereich=tax` öffnet den Abschnitt bzw. die Karte.
  Fragen der Rechtsform-Karte gehen genauso (`#feld=vat_status`, `#feld=sells_to_consumers`): die Karte klappt
  auf, die Frage bekommt den Fokus. Nur
  Schlüssel aus dem Register, alles andere wird ignoriert. Für andere Plugins: `firmendatenAdminLink()` aus
  `emdash-firmendaten/server`. „Zum Feld springen“ klappt jetzt auch zugeklappte Gruppen auf.
- `emdash-firmendaten/server` exportiert zusätzlich `isValidEuKuId`, `compactEuKuId`, `isValidChVatId`,
  `formatChVatId`.
- Behoben: In schmalen Ansichten lag die Seitennavigation über dem Inhalt (Reihenfolge der CSS-Regeln).
- Kein Rückweg auf 0.2: Nach dem Update liest 0.2 die Daten nicht mehr.

## 0.2.0 (2026-12-14)

Firmendaten als Quelle für Verkäuferangaben auf Rechnungen (für `emdash-commerce`).

- Neues Feld **Steuernummer** (`{undt.tax_number}`) unter *Steuer*, mit Formatprüfung (Länderformat,
  13-stellig, österreichisch). Nicht im Impressum.
- Neue Karte **Bank**: Kontoinhaber, IBAN (Prüfziffer, gespeichert in Vierergruppen), BIC (optional), Name
  der Bank, jeweils als Platzhalter `{undt.bank_…}`. Nicht im Impressum, nicht im JSON-LD.
- „Zu erledigen“: Hinweis, wenn weder Steuernummer noch USt-IdNr. eingetragen sind (bei Kleinunternehmern als
  Warnung), und wenn der Kleinunternehmer-Hinweis geleert wurde.
- Neuer Export **`emdash-firmendaten/server`**: `readFirmendaten()` liest die Firmendaten ohne Astro (Routen,
  Webhooks, Cron), `sellerForInvoice()` liefert die typisierte Sicht `InvoiceSeller` mit Liste fehlender
  Pflichtangaben. Dazu die Prüfungen `isValidIban`, `formatIban`, `isValidBic`, `isValidTaxNumber`.
- Der Schnappschuss enthält jetzt `seller`. Stände aus 0.1.x werden beim ersten Seitenaufruf bzw. beim Öffnen
  der Firmendaten nachgezogen, ohne Speichern. Bestehende Angaben, Platzhalter und Ausgaben bleiben gleich.
- `getFirmendaten(Astro)` und `readFirmendaten()` teilen sich denselben Kern (`engine/reader.ts`).
- Hinweis: Zurück auf 0.1.x nur, solange weder Steuernummer noch Bankverbindung eingetragen sind.

## 0.1.0 (2026-12-07)

Erste Fassung als eigenes Paket, Port des WordPress-Plugins „Unternehmensdaten“ 0.6.1.

- Firma: 20 Rechtsformen, Profilfragen, alle Pflichtangaben mit Rechtsgrundlage, Hilfe und Prüfung
- Berufe und Kammern als Vorschlag (14 Berufe, 183 Kammern), Aufsichtsbehörde, schema.org-Typ
- Bereiche: Öffnungszeiten (Pausen, Sondertermine, Feiertage je Bundesland), Preise & Leistungen,
  Social Media mit eigenen Liniensymbolen, FAQ, Infobanner, Suchmaschinen (JSON-LD)
- Platzhalter `{undt.key}` und `[wenn:…]` in Seiten, Beiträgen, Titeln und SEO-Angaben
- Blöcke und Astro-Komponenten für Impressum, Anschrift, Footer, Rechtslinks, Datenschutz-Baustein,
  Öffnungszeiten, Preise, FAQ, Social Media, Infobanner
- Rechtsseiten-Prüfung mit „Seite anlegen“, Übersicht mit „Zu erledigen“ und Einrichtung
- Sichern & Übertragen: JSON-Sicherung, Einspielen (auch WordPress-Export) mit Vorschau und Rückgängig
- Rollen: Administratoren immer, wählbar Redakteure und Autoren
- MCP-Werkzeuge get, schema, update, check, placeholders
- Übergang für alte Stammdaten-Platzhalter: `emdash-firmendaten/legacy`
