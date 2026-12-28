# Fit3 Observer (isolated Android prototype)

A local-only, read-mostly BLE diagnostic app for investigating whether a Galaxy Fit3 exposes workout start/stop state through notifications. The diagnostic v2 package ID is `de.trainify.fit3observer.diag2` This build is intended to be installed alongside earlier observer APKs., so it can be installed alongside the original observer build.

## Safety and scope

- Separate Android project under `fit3-observer/`; it does not change Trainify's app module or production application ID.
- No internet permission, analytics, backend, telemetry, firmware writes, or SAP application commands.
- Scans for 30 seconds in low-latency mode without scan filters; records advertised name, service UUIDs, service-data UUIDs, manufacturer IDs, connectability and a limited raw advertisement dump. A device without a name may still be a Fit3 candidate.
- Offers only devices currently reported as connectable for GATT connection.
- Reads the GATT service/characteristic list.
- Subscribes only to the known Fit3 SAP notification characteristic and the standard Heart Rate Measurement characteristic, when present.
- Enabling a BLE notification requires a standard GATT CCCD descriptor write. This only enables notifications; the app never writes to the SAP command characteristic.
- Raw notifications are shown locally with timestamps and can be copied to the clipboard. The app does not upload logs.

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
