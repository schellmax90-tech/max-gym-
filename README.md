# Max GYM

Kostenlose, installierbare Trainings- und Ernährungs-PWA.

## Bereiche
- Training: bestehender Wochenplan, Fortschrittsanzeige und 16 ausgewählte YouTube-Demonstrationen.
- Kalender: Wochen vor/zurück und direkte Tagesauswahl.
- Übungsbibliothek: Suche und YouTube-Videos; keine 3D-Modelle.
- Gewohnheiten: tägliche Basics, Datumsauswahl und 7-Tage-Übersicht.
- Timer: Countdown mit absolutem Endzeitstempel; bleibt bei App-Wechsel oder Display-Sperre korrekt.
- Ernährung: Tagesziel, Kalorien, Protein/Kohlenhydrate/Fett, Mahlzeiten, Wasser, eigene Lebensmittel, Produktsuche und Barcode-Lookup.
- Musik: lokaler Player ohne Werbung, Import eigener Audiodateien, Playlists, Suche/Sortierung, Warteschlange, Zufall/Wiederholung und Sperrbildschirm-Metadaten, sofern vom Browser unterstützt.

## Daten und Datenschutz
Trainings- und Habitdaten liegen lokal unter `maxgym_v3`. Beim ersten Start werden vorhandene Daten aus `maxgym_v2` übernommen; der alte Eintrag wird nicht gelöscht. Ernährungseinträge werden lokal in IndexedDB gespeichert (localStorage-Fallback). Es gibt kein Konto, keinen Server und keine Cloud-Synchronisierung.

Open Food Facts wird für Produktsuche und Barcode-Lookup verwendet (Datenbanklizenz ODbL). Die Daten können unvollständig oder fehlerhaft sein; Nährwerte sollten vor dem Speichern geprüft werden. Die Such-API wird direkt aus dem Browser aufgerufen; Browser kontrollieren den User-Agent-Header, daher kann Max GYM keinen eigenen API-User-Agent setzen. Falls Open Food Facts dies für die produktive Nutzung zwingend verlangt oder die Suche CORS-seitig blockiert, wäre ein eigener kleiner Proxy nötig. Ein solcher Backend-Dienst ist derzeit bewusst nicht eingerichtet. Externe Suche/Barcode-Abfrage benötigt Internet. Eigene Lebensmittel und gespeicherte Tagesdaten bleiben lokal verfügbar. Kamera-Barcode-Scan nutzt die native BarcodeDetector-API, wenn der Browser sie unterstützt; manuelle Eingabe bleibt als Fallback.

## PWA / Offline
Zum Installieren und für Service-Worker-Caching über HTTPS oder localhost bereitstellen. Die App-Shell und JavaScript-Module werden vorab gecached. YouTube-Videos und externe Produktabfragen benötigen Internet.

## Entwicklung und Tests
Node.js 22 oder neuer:
```bash
node --test
npm test
npm run test:e2e
```
Playwright-Tests benötigen die in `package.json` gepinnte Dev-Abhängigkeit und Chromium. GitHub Actions führt Regressionstests und Desktop-/Mobile-Browserprüfungen aus.

## Lokaler Musikplayer
Audiodateien werden nach ausdrücklicher Dateiauswahl als Blobs in einer separaten IndexedDB-Datenbank (`maxgym-music`) gespeichert. Es gibt keinen Upload, keinen Streamingdienst, keine Werbung und keine kostenpflichtige API. Titel-/Interpret-Informationen werden zunächst aus dem Dateinamen abgeleitet; die Dateien bleiben auf dem jeweiligen Gerät und werden nicht synchronisiert. Unterstützte Audioformate hängen vom Browser ab. Die Media Session API für Sperrbildschirm-/Headset-Steuerung ist optional und wird nur verwendet, wenn der Browser sie anbietet. Browser-Speicher kann begrenzt sein; die App zeigt die lokale Bibliotheksgröße und behandelt Speicherfehler.

## Musikquellen
- Audius: integrierte Suche, Trends und aktives Streaming über die offizielle API. Die kostenlose API hat laut Audius-Dokumentation ein kostenloses Kontingent; ein API-Key kann optional lokal im Browser hinterlegt werden. Niemals einen Bearer Token im Frontend speichern. Audius-Inhalte sind laut Nutzungsbedingungen standardmäßig für persönliche, nicht-kommerzielle Nutzung vorgesehen.
- Jamendo, Free Music Archive und Pixabay Music werden als externe Entdeckungsseiten geöffnet. Es gibt bewusst kein Scraping, kein Hotlinking und keine automatische Übernahme der Streams. FMA untersagt Hotlinking und automatisierte Suchweiterleitung ohne Genehmigung. Jamendo verlangt Lizenzprüfung und Attribution bei API-Inhalten und erlaubt API-Nutzung laut Bedingungen nur nicht-kommerziell; API kann künftig Werbung enthalten. Pixabay verbietet die Weiterverbreitung von Musik als eigenständige Datei.
- Nach Prüfung der jeweiligen Track-Lizenz können lokal erlaubte Dateien über „Musik importieren“ in die lokale Bibliothek übernommen werden. Keine Musikdateien werden auf einen Server hochgeladen.
