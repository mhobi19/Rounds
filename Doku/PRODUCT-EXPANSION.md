# Rounds · Produktentwicklung

## Überblick

Rounds bleibt eine statische Web-App mit Supabase, bestehender Navigation, Leaflet und Service Worker. Die neuen Ansichten öffnen sich aus Verlauf, Galerie, Statistik, Karte und Profil.

- **Night Memories** verbindet vorhandene Einträge nach Gruppe und Abenddatum. Gruppenmitglieder können Abende anlegen, Titel ändern sowie Notizen, Songs, Orte und Fotos ergänzen. Eigene Beitragstexte sind bearbeitbar. Foto-Cover lassen sich aus neuen und vorhandenen Bildern wählen. Das Archiv bietet Suche, Jahr, Gruppe und persönliche Ansicht.
- **Jahresrückblick** zeigt belegte Treffen, Fotos, Notizen, Monatsverteilung und bei vorhandenen Daten geteilte Songs und Orte. Persönliche und Gruppenansicht sind getrennt. Einzelbilder und ein zusammenhängendes PNG lassen sich exportieren. Persönliche Texte, Namen, Fotos, Songs und Orte fehlen im Export.
- **Social Map** zeigt ausdrücklich geteilte Ortsbeiträge. Gruppen- und persönliche Ansicht, Jahres- und Gruppenfilter sowie zusammengefasste Marker führen zur jeweiligen Abendgeschichte. Die Karte lädt Kacheln von OpenStreetMap. Alte Koordinaten ohne nachvollziehbare Einzelzustimmung erscheinen in dieser neuen Ansicht nicht.
- **Sammlung** berechnet persönliche und gemeinsame Stücke aus kreativen Beiträgen. Gruppenchronik verlangt mindestens zwei Beitragende je Nacht. Freischaltdatum und zugehöriger Abend werden aus den Beiträgen ermittelt. Konsummengen sind kein Kriterium.

## Installation

1. Bestehende Installation und Supabase-Daten sichern. Prüfen, ob die bisherigen Migrationen einschließlich Paket 20 bereits angewendet sind.
2. Im Supabase SQL Editor die Datei `Supabase/migration_paket21.sql` ausführen. Sie ergänzt zwei Tabellen, Regeln, Trigger und den privaten Bucket `night-photos`. Vor dem Einsatz mit zwei Testkonten prüfen, dass fremde Gruppen keinen Zugriff haben.
3. `config.example.js` lokal als `config.js` kopieren. Projekt-URL und ausschließlich den öffentlichen Publishable-/Anon-Key einsetzen. Niemals einen Service-Role-Key verwenden. Die ZIP enthält absichtlich keine echte Konfiguration. Für GitHub Pages muss eine passende öffentliche Client-Konfiguration beim Deployment bereitgestellt werden. `.gitignore` schützt die lokale Datei vor versehentlichem Commit.
4. App-Dateien aus dem Projektwurzelordner veröffentlichen. Die Dateien in `Icons/` sind zusätzlich im Wurzelordner vorhanden, weil die App sie dort erwartet. `Material/flyer.html` bleibt im Unterordner.
5. App neu laden und mit zwei Gruppenmitgliedern Beiträge, Cover, Freigaben, Rückblick und Kartenmarker prüfen. Auf iOS auch Teilen und PNG-Download testen.

## Datenschutz und Grenzen

Neue Fotos werden vor dem Upload als JPEG verkleinert und dabei von ursprünglichen Metadaten befreit. Standorte werden nur nach Bestätigung einmalig abgefragt. Für den bestehenden Eintragungsdialog ist die Standortabfrage standardmäßig aus. Selbst bei aktivierter Abfrage muss der Standort pro Eintrag zur Freigabe markiert werden. Historische Standortdaten bleiben in der bisherigen Karte sichtbar. Deren ursprüngliche Zustimmung lässt sich aus dem Datenbestand nicht nachweisen.

Die Migration wurde lokal statisch geprüft und nicht auf einer laufenden Supabase-Instanz ausgeführt. Authentifizierung, tatsächliche RLS-Regeln, Storage und Kartenkacheln benötigen einen Integrationstest im eigenen Projekt. Die neue Ansicht lädt Daten gruppenweise mit Seitengrenze von 20.000 Zeilen je Tabelle und Gruppe. Größere Bestände benötigen serverseitige Zeitfilter oder Aggregation. Für Exporte entsteht ein PNG auf dem Gerät. Browser können das native Teilen ablehnen, dann wird ein Download angeboten.

Der bestehende Flyer teilt `https://tinyurl.com/rounds-flyer`. Die Weiterleitung wurde nicht extern geprüft. Relative Vorschau-Metadaten vermeiden einen fest eingebauten GitHub-Namen. Für zuverlässige Vorschauen bei sozialen Diensten nach dem Deployment absolute URLs der gewünschten eigenen Domain setzen. Eine Kurz-URL verbirgt ihr Weiterleitungsziel nicht dauerhaft.

## Prüfung

Mit `node --test Tests/*.test.js` laufen die vorhandenen und neuen Tests. Sieben der ursprünglichen 96 Tests scheiterten im unveränderten Projekt. Nach Korrektur der SQL-Testpfade und Ergänzung der neuen Tests bestehen 97 von 103 Tests. Sechs ältere Tests erwarten unter anderem frühere Gruppen- und Login-Markups, eine alte Service-Worker-Version oder einen entfernten Apple-Such-Ersatzweg. Diese Erwartungen wurden nicht als funktionierende Produktmerkmale wieder eingeführt.

Eine mobile 390-Pixel-Testansicht mit synthetischen Daten wurde im Browser für Archiv, Detail, Eingabe, Rückblick, Sammlung und den Karten-Fehlerzustand gesichtet. Die Testansicht nutzte keinen echten Supabase-Zugang. Die Kartenbibliothek und Live-Kacheln konnten damit nicht geprüft werden.

## Dateien

Geändert sind `app.js`, `views.js`, `index.html`, `sw.js`, `Material/flyer.html`, die SQL-Pfadauflösung in `Tests/paket17.test.js` und `Tests/paket18.test.js`. Die frühere Anleitung `Doku/SETUP.md` enthält einen Verweis auf die aktuelle Dokumentation. Neu sind `stories-core.js`, `stories-ui.js`, `stories.css`, `Supabase/migration_paket21.sql`, `Tests/stories.test.js`, `config.example.js`, `.gitignore` und diese Dokumentation. Die Icon- und Manifest-Dateien liegen zusätzlich im Wurzelordner für die bestehenden HTML- und Service-Worker-Pfade.
