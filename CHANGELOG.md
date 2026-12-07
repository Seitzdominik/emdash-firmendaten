# Changelog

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
