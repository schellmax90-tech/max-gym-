# Max GYM

Kostenlose, installierbare Trainingsplan-Web-App (PWA).

## Dateien
- `index.html` – App-Oberfläche, Trainingsplan und Bedienlogik
- `app-logic.js` – Datums-, Wochen-, Fortschritts- und Speicherlogik
- `manifest.json` – App-Name, Symbol und Installationsangaben
- `service-worker.js` – Offline-Caching
- `icon.svg` – App-Symbol
- `tests/regression.test.js` – automatisierte Regressionstests
- `.github/workflows/test.yml` – GitHub-Actions-Testworkflow

## Lokal testen
`index.html` im Browser öffnen. Zum Installieren als PWA und für Offline-Caching muss die App über HTTPS oder localhost bereitgestellt werden.

## Kostenlos veröffentlichen
Die Dateien können in ein eigenes GitHub-Repository geladen und über GitHub Pages veröffentlicht werden. Das Veröffentlichen ist ein separater Schritt; erst danach kann die App über Chrome auf dem Android-Startbildschirm installiert werden.

Fortschritt wird lokal im Browser über `localStorage` gespeichert. Browserdaten löschen oder ein anderes Gerät verwenden bedeutet, dass dieser lokale Fortschritt nicht automatisch übertragen wird.

## Entwicklerprüfung

Die Regressionstests benötigen keine zusätzlichen Pakete und laufen mit Node.js 22 oder neuer:

```bash
node --test
```

Die GitHub-Actions-Prüfung führt die Tests und eine JSON-Prüfung des App-Manifests bei Pushes und Pull Requests aus.

## Fortschrittsdaten

Neue Trainingshäkchen werden nach Kalenderwoche (Montag bis Sonntag) und tägliche Basics nach lokalem Datum gespeichert. Undatierte Alt-Häkchen aus `maxgym_v1` werden bewusst nicht als aktuelle Woche oder heutiger Tag gewertet; der alte Speicher bleibt als lokale Sicherung unangetastet.


## Übungsdemonstrationen

16 Kraft- und Stabilitätsübungen besitzen ausgewählte YouTube-Demonstrationen. Vorschaubilder aller unterschiedlichen Videos und die Verbindungen zu YouTube werden nach dem App-Start im Hintergrund vorbereitet. Beim Öffnen wird der passende Player direkt mit automatischem Start und dem korrekten Zeitstempel eingeblendet; die Ansicht scrollt zum Player. Beim Schließen wird der Player entladen und die Wiedergabe gestoppt. Die vollständigen Videostreams werden bewusst nicht im Hintergrund heruntergeladen, damit Datenvolumen und Geräteleistung geschont werden. YouTube benötigt eine Internetverbindung; die Videos selbst werden nicht offline gespeichert. Spaziergänge, allgemeine Mobilität und Geh-/Laufintervalle sind Aktivitätsblöcke und haben kein einzelnes Technikvideo.
