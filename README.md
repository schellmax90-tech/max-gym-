# Max GYM

Kostenlose, installierbare Trainings- und Ernährungs-PWA.

## Bereiche
- Training: bestehender Wochenplan, Fortschrittsanzeige und 16 ausgewählte YouTube-Demonstrationen.
- Kalender: Wochen vor/zurück und direkte Tagesauswahl.
- Übungsbibliothek: Suche und YouTube-Videos; keine 3D-Modelle.
- Gewohnheiten: tägliche Basics, Datumsauswahl und 7-Tage-Übersicht.
- Timer: Countdown mit absolutem Endzeitstempel; bleibt bei App-Wechsel oder Display-Sperre korrekt.
- Ernährung: Tagesziel, Kalorien, Protein/Kohlenhydrate/Fett, Mahlzeiten, Wasser, eigene Lebensmittel, Produktsuche und Barcode-Lookup.

## Daten und Datenschutz
Trainings- und Habitdaten liegen lokal unter `maxgym_v3`. Beim ersten Start werden vorhandene Daten aus `maxgym_v2` übernommen; der alte Eintrag wird nicht gelöscht. Ernährungseinträge werden lokal in IndexedDB gespeichert (localStorage-Fallback). Es gibt kein Konto, keinen Server und keine Cloud-Synchronisierung.

Open Food Facts wird für Produktsuche und Barcode-Lookup verwendet. Die Daten können unvollständig oder fehlerhaft sein; Nährwerte sollten vor dem Speichern geprüft werden. Externe Suche/Barcode-Abfrage benötigt Internet. Eigene Lebensmittel und gespeicherte Tagesdaten bleiben lokal verfügbar. Kamera-Barcode-Scan nutzt die native BarcodeDetector-API, wenn der Browser sie unterstützt; manuelle Eingabe bleibt als Fallback.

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
