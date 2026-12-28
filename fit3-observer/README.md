# Fit3 Observer (isolated Android prototype)

A local-only, read-mostly BLE diagnostic app for investigating whether a Galaxy Fit3 exposes workout start/stop state through notifications. The diagnostic v2 package ID is `de.trainify.fit3observer.diag2` This build is intended to be installed alongside earlier observer APKs., so it can be installed alongside the original observer build.

## Safety and scope

- Separate Android project under `fit3-observer/`; it does not change Trainify's app module or production application ID.
- No internet permission, analytics, backend, telemetry, firmware writes, or log uploads.
- Scans for 30 seconds in low-latency mode without scan filters; records advertised name, service UUIDs, service-data UUIDs, manufacturer IDs, connectability and a limited raw advertisement dump. A device without a name may still be a Fit3 candidate.
- Offers only devices currently reported as connectable for GATT connection.
- Reads the GATT service/characteristic list and subscribes to the selected SAP, FCDC and/or standard Heart Rate notifications.
- Enabling BLE notifications requires a standard GATT CCCD descriptor write.
- In diag6 only, the app may send exactly one SAP capability-handshake reply per GATT connection: it accepts only a 105-byte packet with header `68 14` and the observed `SAMSUNG_ACCESSARY__` signature, copies the packet byte-for-byte, and changes only byte 1 from `0x14` to `0x15`.
- The app does not send SAP setup, health, workout, notification, FCDC or other application commands. If the handshake packet does not match exactly, it is ignored. A failed/rejected response is not retried during that connection.
- Raw notifications and handshake status are shown locally with timestamps and can be copied to the clipboard. The app does not upload logs.

## Build

From this directory with JDK 17 and Android SDK 36 installed:

```sh
gradle --no-daemon assembleDebug
```

The debug APK is written to `app/build/outputs/apk/debug/app-debug.apk`.

## Device test sequence

1. Keep Galaxy Wearable connected to the Fit3.
2. Open Fit3 Observer and grant nearby-device permissions.
3. Scan and connect to the Fit3. If several devices appear, select the one identified by its name and signal strength.
4. Confirm whether the SAP notification characteristic and standard Heart Rate Measurement characteristic are present.
5. Start a workout manually on the Fit3. Record whether SAP notifications appear and their timing.
6. Stop the workout manually. Record whether a distinct state transition appears.
7. Repeat with the Fit3's automatic workout detection (the band may wait several minutes before it starts a workout).
8. Only after foreground observations, test with the phone screen locked and the app in the background. Android may restrict background BLE activity; this prototype does not yet claim reliable background capture.

## Interpretation

- Heart-rate notifications prove only that live HR is available; they do not prove workout start/stop access.
- A SAP packet changing around a workout transition is a candidate signal, not proof until repeated across manual and automatic start/stop trials.
- A successful event must be distinguishable from ordinary periodic heart-rate data and must repeat reliably.
- No workout-state decoder is implemented yet. First capture evidence, then identify a stable message format and validate it.

## Privacy

Logs remain in app memory until the app is closed. Copying logs places them in the Android clipboard. Review and remove copied logs when no longer needed.


## Version 0.3.0-diag3 – FCDC Notify Diagnose

- Zusätzliches passives Abonnement der auf dem Gerät beobachteten Characteristic
  `c5fa31be-f597-4d9e-a8e0-0e4342c25188` im Dienst `0000fcdc-0000-1000-8000-00805f9b34fb`.
- Eingehende Benachrichtigungen werden lokal mit Zeitstempel, UUID, Länge und Hex-Daten protokolliert.
- Zum Aktivieren von BLE-Notifications wird ausschließlich der standardisierte CCCD-Deskriptor gesetzt.
  Es werden keine Werte an die FCDC-Schreib-Characteristic `...2187`, keine SAP-Kommandos und keine Firmwareänderungen ausgeführt.
- Der Dateninhalt der FCDC-Notifications ist unbekannt. Das Abonnement beweist noch keine Workout-Start-/Stop-Ereignisse.
- Eigenständige Android-Paket-ID: `de.trainify.fit3observer.diag3`; parallel zu älteren Diagnose-APKs installierbar.


## Version 0.5.0-diag5 – BLE MTU Diagnose

- Fordert nach erfolgreicher GATT-Verbindung ein ATT-MTU von 247 Byte an und wartet auf `onMtuChanged`, bevor Dienste erkannt und Notifications aktiviert werden.
- Protokolliert `MTU_REQUEST` und `MTU_CHANGED`, einschließlich tatsächlich ausgehandeltem MTU und Status.
- Es werden weiterhin keine Werte an die SAP-Schreib-Characteristic gesendet. Die MTU-Aushandlung ist eine BLE-Transportoperation, kein SAP-Anwendungsbefehl.
- Ziel: prüfen, ob die bisher bei Standard-MTU 23 auf 20 Byte begrenzte SAP-Capability-Anfrage vollständig (laut öffentlicher Protokollreferenz 105 Byte) empfangen wird.
- Diese Diagnose beantwortet noch nicht, ob oder wie der SAP-Handshake beantwortet werden soll.
- Eigenständige Android-Paket-ID: `de.trainify.fit3observer.diag5`.


## Version 0.6.0-diag6 – Einmalige SAP-Capability-Antwort

- Neue separate Paket-ID: `de.trainify.fit3observer.diag6`; ältere Observer-Versionen bleiben parallel installierbar.
- Nach Aktivierung der SAP-Notifications prüft der Observer eingehende Pakete streng: exakt 105 Byte, Header `68 14` und ASCII-Signatur `SAMSUNG_ACCESSARY__` ab Byte 7.
- Nur bei vollständiger Übereinstimmung wird eine Kopie des Pakets zurückgesendet, wobei ausschließlich Byte 1 von `0x14` auf `0x15` geändert wird.
- Es wird maximal ein Antwortversuch pro GATT-Verbindung durchgeführt. Keine Wiederholung nach Ablehnung oder Fehler.
- Verwendet Write-with-response, wenn die Characteristic dies unterstützt; andernfalls Write-without-response.
- Es werden keine weiteren SAP-Nachrichten erzeugt oder beantwortet. Insbesondere keine OOBE-/Setup-, Health-, Workout-, Notification- oder FCDC-Schreibbefehle.
- Das beantwortete Capability-Paket ist noch kein Nachweis für Workout-Start-/Stop-Ereignisse. Nach dem Test müssen Verbindung und weitere eingehende SAP-Pakete geprüft werden.


## Version 0.7.0-diag7 – Manuelle Workout-Zeitmarkierungen

- Neue lokale Schaltflächen „Fit3 START“ und „Fit3 ENDE“ für Zeitmarkierungen direkt nach dem manuellen Start bzw. Ende eines Workouts auf der Uhr.
- Jede Markierung wird nur protokolliert, wenn eine aktive GATT-Verbindung besteht. Der Log enthält den lokalen Zeitstempel sowie `SystemClock.elapsedRealtime()` in Millisekunden und die Kennzeichnung `source=manual_user_tap`.
- Die Schaltflächen senden keinerlei BLE-/SAP-/FCDC-Befehle und verändern keinen Zustand der Fit3. Sie markieren ausschließlich den vom Nutzer auf der Uhr ausgeführten Vorgang.
- Die bestehende einmalige SAP-Capability-Antwort aus diag6 bleibt unverändert. Keine zusätzlichen SAP-Anwendungsbefehle, keine automatische Workout-Erkennung und keine Hintergrundüberwachung.
- Eigenständige Android-Paket-ID: `de.trainify.fit3observer.diag7`; ältere Observer-Versionen bleiben parallel installierbar.

### Testablauf für diag7

1. Observer öffnen, „Nur SAP“ auswählen, Fit3 verbinden und warten, bis der SAP-Handshake erfolgreich ist.
2. Auf der Fit3 ein Workout starten und unmittelbar danach im Observer „Fit3 START“ antippen.
3. Workout auf der Fit3 beenden und unmittelbar danach „Fit3 ENDE“ antippen.
4. „Logs kopieren“ und den vollständigen Log hier einfügen.
5. Für einen Vergleichstest denselben Ablauf wiederholen. Die Markierungen sind Zeitanker; erst wiederholte Paketänderungen an denselben Übergängen können ein Workout-Event belegen.
