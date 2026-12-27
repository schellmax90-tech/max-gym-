# Max GYM

Kostenlose, installierbare Trainingsplan-Web-App (PWA).

## Dateien
- `index.html` – App-Oberfläche und Trainingsplan
- `manifest.json` – App-Name, Symbol und Installationsangaben
- `service-worker.js` – Offline-Caching
- `icon.svg` – App-Symbol

## Lokal testen
`index.html` im Browser öffnen. Zum Installieren als PWA und für Offline-Caching muss die App über HTTPS oder localhost bereitgestellt werden.

## Kostenlos veröffentlichen
Die Dateien können in ein eigenes GitHub-Repository geladen und über GitHub Pages veröffentlicht werden. Das Veröffentlichen ist ein separater Schritt; erst danach kann die App über Chrome auf dem Android-Startbildschirm installiert werden.

Fortschritt wird lokal im Browser über `localStorage` gespeichert. Browserdaten löschen oder ein anderes Gerät verwenden bedeutet, dass dieser lokale Fortschritt nicht automatisch übertragen wird.
