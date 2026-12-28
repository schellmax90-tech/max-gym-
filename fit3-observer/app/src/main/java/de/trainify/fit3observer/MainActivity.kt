package de.trainify.fit3observer

import android.Manifest
import android.app.Activity
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.BluetoothStatusCodes
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

/**
 * Fit3 BLE observer with one narrowly scoped SAP capability-handshake response.
 *
 * The app enables notifications on the known SAP, FCDC, and Heart Rate characteristics.
 * It responds only to the exact, recognized 105-byte SAP capability request, at most once
 * per connection. It does not send setup, health, workout, FCDC, or other SAP commands.
 */
class MainActivity : Activity() {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val devices = linkedMapOf<String, BluetoothDevice>()
    private val deviceButtons = linkedMapOf<String, Button>()
    private val logLines = mutableListOf<String>()
    private val subscriptionQueue = ArrayDeque<BluetoothGattCharacteristic>()

    private lateinit var statusView: TextView
    private lateinit var devicesView: LinearLayout
    private lateinit var logView: TextView
    private lateinit var modeView: TextView
    private var channelMode = ChannelMode.BOTH
    private var gatt: BluetoothGatt? = null
    private var scanning = false
    private var gattConnected = false
    private var sapHandshakeResponseAttempted = false

    private val bluetoothAdapter: BluetoothAdapter?
        get() = (getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter

    private val sapService = UUID.fromString("00001a1a-0000-1000-8000-00805f9b34fb")
    private val sapNotify = UUID.fromString("797ae4e9-2e58-4fe8-b48d-b5c79599fb9b")
    private val sapWrite = UUID.fromString("63e30bad-4206-4596-839f-e47cbf7a4b5d")
    private val fcdcService = UUID.fromString("0000fcdc-0000-1000-8000-00805f9b34fb")
    private val fcdcNotify = UUID.fromString("c5fa31be-f597-4d9e-a8e0-0e4342c25188")
    private val heartRateService = UUID.fromString("0000180d-0000-1000-8000-00805f9b34fb")
    private val heartRateMeasurement = UUID.fromString("00002a37-0000-1000-8000-00805f9b34fb")
    private val cccd = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")

    private val scanStop = Runnable { stopScan() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildUi()
        appendLog("Observer bereit. Lokal-only; genau eine erkannte SAP-Capability-Antwort pro Verbindung erlaubt.")
        updateStatus("Bluetooth-Berechtigung anfordern und Fit3 suchen.")
    }

    private fun buildUi() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24, 24, 24, 18)
            setBackgroundColor(0xFF0B1020.toInt())
        }
        val title = TextView(this).apply {
            text = "FIT3 OBSERVER"
            textSize = 23f
            setTextColor(0xFFF3D27A.toInt())
        }
        root.addView(title)
        root.addView(TextView(this).apply {
            text = "Lokaler Bluetooth-Test · nur mitlesen"
            textSize = 14f
            setTextColor(0xFFD1D5DB.toInt())
            setPadding(0, 4, 0, 12)
        })
        statusView = TextView(this).apply {
            textSize = 14f
            setTextColor(0xFFFFFFFF.toInt())
            setPadding(0, 8, 0, 12)
        }
        root.addView(statusView)

        modeView = TextView(this).apply {
            textSize = 12f
            setTextColor(0xFFF3D27A.toInt())
            setPadding(0, 4, 0, 6)
        }
        root.addView(modeView)
        val modes = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        modes.addView(makeButton("Nur SAP") { setChannelMode(ChannelMode.SAP_ONLY) }, weightedParams())
        modes.addView(makeButton("Nur Puls") { setChannelMode(ChannelMode.HEART_RATE_ONLY) }, weightedParams())
        modes.addView(makeButton("Beide") { setChannelMode(ChannelMode.BOTH) }, weightedParams())
        root.addView(modes)
        updateModeLabel()

        val actions = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        actions.addView(makeButton("Fit3 suchen") { requestPermissionsThenScan() }, weightedParams())
        actions.addView(makeButton("Trennen") { disconnect() }, weightedParams())
        actions.addView(makeButton("Logs kopieren") { copyLogs() }, weightedParams())
        root.addView(actions)

        root.addView(sectionTitle("WORKOUT-MARKIERUNGEN"))
        root.addView(TextView(this).apply {
            text = "Direkt nach Start oder Ende auf der Fit3 die passende Markierung antippen. Die Markierung wird nur lokal mit Zeitstempel protokolliert."
            textSize = 11f
            setTextColor(0xFFD1D5DB.toInt())
            setPadding(0, 0, 0, 6)
        })
        val workoutMarkers = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        workoutMarkers.addView(makeButton("Fit3 START") { recordWorkoutMarker("START") }, weightedParams())
        workoutMarkers.addView(makeButton("Fit3 ENDE") { recordWorkoutMarker("END") }, weightedParams())
        root.addView(workoutMarkers)

        root.addView(sectionTitle("GEFUNDENE GERÄTE"))
        devicesView = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        root.addView(devicesView)

        root.addView(sectionTitle("LIVE-PROTOKOLL"))
        val scroll = ScrollView(this)
        logView = TextView(this).apply {
            textSize = 11f
            typeface = android.graphics.Typeface.MONOSPACE
            setTextColor(0xFFE5E7EB.toInt())
            setPadding(10, 10, 10, 10)
            text = "Noch keine Daten."
        }
        scroll.addView(logView)
        root.addView(scroll, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f
        ))
        root.addView(TextView(this).apply {
            text = "Hinweis: Für BLE-Notifications wird nur die GATT-CCCD-Benachrichtigung aktiviert. Es werden keine Steuerbefehle an die Fit3 gesendet."
            textSize = 11f
            setTextColor(0xFFF3D27A.toInt())
            setPadding(0, 12, 0, 0)
        })
        setContentView(root)
    }

    private fun setChannelMode(mode: ChannelMode) {
        if (gatt != null) {
            updateStatus("Bitte erst trennen, dann den Testkanal wechseln.")
            return
        }
        channelMode = mode
        updateModeLabel()
        appendLog("TEST_PROFILE ${mode.label}")
    }

    private fun updateModeLabel() {
        modeView.text = "Testkanal: ${channelMode.label} (vor dem Verbinden auswählen)"
    }

    private fun sectionTitle(value: String) = TextView(this).apply {
        text = value
        textSize = 12f
        setTextColor(0xFFF3D27A.toInt())
        setPadding(0, 18, 0, 6)
    }

    private fun makeButton(label: String, action: () -> Unit) = Button(this).apply {
        text = label
        textSize = 11f
        setOnClickListener { action() }
    }

    private fun weightedParams() = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)

    private fun hasPermissions(): Boolean {
        val required = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            arrayOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT)
        } else {
            arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
        }
        return required.all { checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }
    }

    private fun requestPermissionsThenScan() {
        if (!hasPermissions()) {
            val required = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                arrayOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT)
            } else {
                arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
            }
            requestPermissions(required, REQUEST_PERMISSIONS)
            return
        }
        startScan()
    }

    @Deprecated("Deprecated by Android; retained for API 26–32 compatibility")
    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQUEST_PERMISSIONS && grantResults.isNotEmpty() &&
            grantResults.all { it == PackageManager.PERMISSION_GRANTED }) {
            startScan()
        } else if (requestCode == REQUEST_PERMISSIONS) {
            updateStatus("Bluetooth-Berechtigung fehlt. Ohne sie kann nicht gesucht werden.")
        }
    }

    @Suppress("MissingPermission")
    private fun startScan() {
        val adapter = bluetoothAdapter
        if (adapter == null || !adapter.isEnabled) {
            updateStatus("Bluetooth ist ausgeschaltet oder nicht verfügbar.")
            return
        }
        val scanner = adapter.bluetoothLeScanner
        if (scanner == null) {
            updateStatus("BLE-Scanner ist nicht verfügbar.")
            return
        }
        if (scanning) stopScan()
        devices.clear()
        deviceButtons.clear()
        devicesView.removeAllViews()
        scanning = true
        updateStatus("Suche 30 Sekunden mit aktivem BLE-Scan; Werbedaten werden geprüft …")
        try {
            val settings = ScanSettings.Builder()
                .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY)
                .setReportDelay(0)
                .build()
            scanner.startScan(null, settings, scanCallback)
            mainHandler.removeCallbacks(scanStop)
            mainHandler.postDelayed(scanStop, 30_000)
        } catch (error: SecurityException) {
            updateStatus("Bluetooth-Berechtigung fehlt: ${error.message}")
        } catch (error: Exception) {
            updateStatus("Scan fehlgeschlagen: ${error.message}")
        }
    }

    @Suppress("MissingPermission")
    private fun stopScan() {
        if (!scanning) return
        scanning = false
        try {
            bluetoothAdapter?.bluetoothLeScanner?.stopScan(scanCallback)
        } catch (_: Exception) { }
        updateStatus("Suche beendet. Gefundene Geräte: ${devices.size}. Fit3 zum Verbinden antippen.")
    }

    private val scanCallback = object : ScanCallback() {
        override fun onScanResult(callbackType: Int, result: ScanResult) {
            val device = result.device
            val address = device.address ?: return
            val record = result.scanRecord
            val advertisedName = record?.deviceName?.takeIf { it.isNotBlank() }
                ?: try { device.name?.takeIf { it.isNotBlank() } } catch (_: SecurityException) { null }
                ?: "Unbenanntes BLE-Gerät"
            val advertisedUuids = record?.serviceUuids?.map { it.uuid.toString() } ?: emptyList()
            val sapAdvertised = advertisedUuids.any { it.equals(sapService.toString(), ignoreCase = true) }
            val serviceDataUuids = record?.serviceData?.keys?.map { it.uuid.toString() } ?: emptyList()
            val manufacturerIds = record?.manufacturerSpecificData?.let { data ->
                (0 until data.size()).map { "0x%04X".format(data.keyAt(it)) }
            } ?: emptyList()
            val connectable = result.isConnectable
            val rawAdvertisement = record?.bytes?.take(80)?.joinToString(" ") { "%02X".format(it) } ?: "keine"

            if (!devices.containsKey(address)) {
                devices[address] = device
                appendLog("BLE_ADV name=$advertisedName addr=…${address.takeLast(5)} rssi=${result.rssi} connectable=$connectable SAP_UUID=$sapAdvertised serviceUUIDs=${advertisedUuids.joinToString(",").ifBlank { "keine" }} serviceData=${serviceDataUuids.joinToString(",").ifBlank { "keine" }} manufacturer=${manufacturerIds.joinToString(",").ifBlank { "keine" }} raw=$rawAdvertisement")
                mainHandler.post {
                    addDeviceButton(device, result.rssi, advertisedName, sapAdvertised, connectable, address)
                }
            } else {
                mainHandler.post {
                    deviceButtons[address]?.text = deviceButtonLabel(advertisedName, result.rssi, sapAdvertised, connectable)
                }
            }
        }

        override fun onScanFailed(errorCode: Int) {
            mainHandler.post { updateStatus("BLE-Scan fehlgeschlagen (Code $errorCode).") }
        }
    }

    private fun deviceButtonLabel(name: String, rssi: Int, sapAdvertised: Boolean, connectable: Boolean): String {
        val marker = if (sapAdvertised) " · SAP-Dienst" else ""
        val state = if (connectable) " · Verbinden" else " · aktuell nicht verbindbar"
        return "$name · Signal $rssi dBm$marker$state"
    }

    @Suppress("MissingPermission")
    private fun addDeviceButton(
        device: BluetoothDevice,
        rssi: Int,
        name: String,
        sapAdvertised: Boolean,
        connectable: Boolean,
        address: String
    ) {
        val button = makeButton(deviceButtonLabel(name, rssi, sapAdvertised, connectable)) {
            if (connectable) {
                stopScan()
                connect(device)
            }
        }
        button.isEnabled = connectable
        devicesView.addView(button)
        deviceButtons[address] = button
    }

    @Suppress("MissingPermission")
    private fun connect(device: BluetoothDevice) {
        if (gatt != null) {
            appendLog("CONNECT ignoriert: Es läuft bereits ein GATT-Verbindungsversuch oder eine Verbindung.")
            return
        }
        updateStatus("Verbinde mit BLE-Gerät …")
        val targetName = try { device.name ?: "Unbenanntes BLE-Gerät" } catch (_: SecurityException) { "Name nicht lesbar" }
        val targetAddress = try { device.address } catch (_: SecurityException) { "Adresse nicht lesbar" }
        sapHandshakeResponseAttempted = false
        gattConnected = false
        appendLog("GATT_TARGET name=$targetName addr=…${targetAddress.takeLast(5)} profile=${channelMode.label}")
        appendLog("GATT-Verbindung wird aufgebaut.")
        try {
            gatt = device.connectGatt(this, false, gattCallback, BluetoothDevice.TRANSPORT_LE)
        } catch (error: Exception) {
            updateStatus("Verbindung fehlgeschlagen: ${error.message}")
            appendLog("CONNECT_ERROR ${error.javaClass.simpleName}: ${error.message}")
        }
    }

    private val gattCallback = object : BluetoothGattCallback() {
        override fun onConnectionStateChange(g: BluetoothGatt, status: Int, newState: Int) {
            mainHandler.post {
                appendLog("GATT connection state=$newState status=$status")
                if (status != BluetoothGatt.GATT_SUCCESS) {
                    gattConnected = false
                    updateStatus("GATT-Verbindungsfehler: $status")
                    if (g === gatt) {
                        try { g.close() } catch (_: Exception) { }
                        gatt = null
                    }
                    return@post
                }
                if (newState == BluetoothProfile.STATE_CONNECTED) {
                    gattConnected = true
                    updateStatus("Verbunden. Fordere BLE-MTU für SAP-Diagnose an …")
                    @Suppress("MissingPermission")
                    val accepted = g.requestMtu(247)
                    appendLog("MTU_REQUEST requested=247 accepted=$accepted")
                    if (!accepted) {
                        appendLog("MTU_REQUEST nicht angenommen; fahre mit Standard-MTU fort.")
                        @Suppress("MissingPermission")
                        g.discoverServices()
                    }
                } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                    gattConnected = false
                    updateStatus("BLE-Gerät getrennt.")
                    subscriptionQueue.clear()
                    sapHandshakeResponseAttempted = false
                    if (g === gatt) {
                        try { g.close() } catch (_: Exception) { }
                        gatt = null
                    }
                }
            }
        }

        override fun onMtuChanged(g: BluetoothGatt, mtu: Int, status: Int) {
            mainHandler.post {
                appendLog("MTU_CHANGED mtu=$mtu status=$status")
                if (g === gatt) {
                    updateStatus("MTU ausgehandelt ($mtu). GATT-Dienste werden gelesen …")
                    @Suppress("MissingPermission")
                    g.discoverServices()
                }
            }
        }

        override fun onServicesDiscovered(g: BluetoothGatt, status: Int) {
            mainHandler.post {
                if (status != BluetoothGatt.GATT_SUCCESS) {
                    appendLog("SERVICE_DISCOVERY_ERROR $status")
                    updateStatus("GATT-Dienste konnten nicht gelesen werden.")
                    return@post
                }
                appendLog("GATT-Dienste gefunden: ${g.services.size}")
                g.services.forEach { service ->
                    appendLog("SERVICE ${service.uuid}")
                    service.characteristics.forEach { characteristic ->
                        appendLog("  CHAR ${characteristic.uuid} props=0x${characteristic.properties.toString(16)}")
                    }
                }
                val targets = when (channelMode) {
                    ChannelMode.SAP_ONLY -> listOf(sapService to sapNotify)
                    ChannelMode.HEART_RATE_ONLY -> listOf(heartRateService to heartRateMeasurement)
                    ChannelMode.BOTH -> listOf(
                        sapService to sapNotify,
                        fcdcService to fcdcNotify,
                        heartRateService to heartRateMeasurement
                    )
                }
                subscriptionQueue.clear()
                targets.forEach { (serviceId, characteristicId) ->
                    val characteristic = g.getService(serviceId)?.getCharacteristic(characteristicId)
                    if (characteristic != null &&
                        (characteristic.properties and (BluetoothGattCharacteristic.PROPERTY_NOTIFY or BluetoothGattCharacteristic.PROPERTY_INDICATE)) != 0
                    ) {
                        subscriptionQueue.add(characteristic)
                        appendLog("TARGET gefunden: $serviceId / $characteristicId")
                    } else {
                        appendLog("TARGET nicht verfügbar: $serviceId / $characteristicId")
                    }
                }
                if (subscriptionQueue.isEmpty()) {
                    updateStatus("Verbunden, aber keine der gesuchten Notification-Characteristics gefunden.")
                } else {
                    updateStatus("Aktiviere passiven Empfang für ${subscriptionQueue.size} Datenkanal/Kanäle …")
                    subscribeNext(g)
                }
            }
        }

        override fun onDescriptorWrite(g: BluetoothGatt, descriptor: BluetoothGattDescriptor, status: Int) {
            mainHandler.post {
                appendLog("CCCD write status=$status für ${descriptor.characteristic.uuid}")
                if (status == BluetoothGatt.GATT_SUCCESS) {
                    updateStatus("Empfang aktiv. Warte auf Fit3-Daten …")
                }
                subscribeNext(g)
            }
        }

        @Deprecated("Deprecated by Android")
        override fun onCharacteristicChanged(g: BluetoothGatt, characteristic: BluetoothGattCharacteristic) {
            recordNotification(g, characteristic, characteristic.value ?: byteArrayOf())
        }

        override fun onCharacteristicChanged(
            g: BluetoothGatt,
            characteristic: BluetoothGattCharacteristic,
            value: ByteArray
        ) {
            recordNotification(g, characteristic, value)
        }

        override fun onCharacteristicWrite(
            g: BluetoothGatt,
            characteristic: BluetoothGattCharacteristic,
            status: Int
        ) {
            if (characteristic.uuid == sapWrite) {
                mainHandler.post {
                    appendLog("SAP_HANDSHAKE_WRITE status=$status (${if (status == BluetoothGatt.GATT_SUCCESS) "success" else "failed"})")
                    if (status == BluetoothGatt.GATT_SUCCESS) {
                        updateStatus("SAP-Capability-Handshake beantwortet. Weitere SAP-Daten werden nur mitgelesen.")
                    } else {
                        updateStatus("SAP-Handshake-Antwort fehlgeschlagen ($status). Keine Wiederholung in dieser Verbindung.")
                    }
                }
            }
        }
    }

    @Suppress("MissingPermission")
    private fun subscribeNext(g: BluetoothGatt) {
        if (subscriptionQueue.isEmpty()) return
        val characteristic = subscriptionQueue.removeFirst()
        val descriptor = characteristic.getDescriptor(cccd)
        if (descriptor == null) {
            appendLog("CCCD fehlt für ${characteristic.uuid}; übersprungen.")
            subscribeNext(g)
            return
        }
        try {
            g.setCharacteristicNotification(characteristic, true)
            val value = if ((characteristic.properties and BluetoothGattCharacteristic.PROPERTY_INDICATE) != 0) {
                BluetoothGattDescriptor.ENABLE_INDICATION_VALUE
            } else {
                BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
            }
            val result = if (Build.VERSION.SDK_INT >= 33) {
                g.writeDescriptor(descriptor, value)
            } else {
                @Suppress("DEPRECATION")
                descriptor.value = value
                @Suppress("DEPRECATION")
                if (g.writeDescriptor(descriptor)) BluetoothGatt.GATT_SUCCESS else BluetoothGatt.GATT_FAILURE
            }
            if (Build.VERSION.SDK_INT >= 33 && result != BluetoothStatusCodes.SUCCESS) {
                appendLog("CCCD-Aktivierung abgelehnt: code=$result")
                subscribeNext(g)
            }
        } catch (error: Exception) {
            appendLog("SUBSCRIBE_ERROR ${characteristic.uuid}: ${error.message}")
            subscribeNext(g)
        }
    }

    private fun recordNotification(
        connection: BluetoothGatt,
        characteristic: BluetoothGattCharacteristic,
        bytes: ByteArray
    ) {
        val hex = bytes.joinToString(" ") { "%02X".format(it) }
        val label = when (characteristic.uuid) {
            sapNotify -> "SAP_NOTIFY"
            fcdcNotify -> "FCDC_NOTIFY"
            heartRateMeasurement -> "HEART_RATE"
            else -> "BLE_NOTIFY"
        }
        mainHandler.post {
            appendLog("$label ${characteristic.uuid} bytes=${bytes.size} hex=$hex")
            if (characteristic.uuid == sapNotify) {
                maybeRespondToSapCapability(connection, bytes)
            }
        }
    }

    @Suppress("MissingPermission")
    private fun maybeRespondToSapCapability(connection: BluetoothGatt, request: ByteArray) {
        if (connection !== gatt || channelMode == ChannelMode.HEART_RATE_ONLY) return
        if (sapHandshakeResponseAttempted) return

        val headerMatches = request.size == 105 &&
            (request[0].toInt() and 0xFF) == 104 &&
            (request[1].toInt() and 0xFF) == 0x14
        if (!headerMatches) {
            appendLog("SAP_HANDSHAKE ignored: kein bekanntes 105-Byte-Capability-Paket.")
            return
        }

        val signature = request.copyOfRange(7, 26).toString(Charsets.US_ASCII)
        if (signature != "SAMSUNG_ACCESSARY__") {
            appendLog("SAP_HANDSHAKE ignored: Capability-Signatur stimmt nicht.")
            return
        }

        val characteristic = connection.getService(sapService)?.getCharacteristic(sapWrite)
        if (characteristic == null) {
            appendLog("SAP_HANDSHAKE abgebrochen: SAP-Schreib-Characteristic fehlt.")
            return
        }

        val supportsWrite = (characteristic.properties and BluetoothGattCharacteristic.PROPERTY_WRITE) != 0
        val supportsWriteWithoutResponse = (characteristic.properties and BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE) != 0
        val writeType = when {
            supportsWrite -> BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
            supportsWriteWithoutResponse -> BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE
            else -> {
                appendLog("SAP_HANDSHAKE abgebrochen: Schreibrecht nicht vorhanden.")
                return
            }
        }

        // Fail closed: one attempt only; echo the exact capability frame and change only 0x14 -> 0x15.
        sapHandshakeResponseAttempted = true
        val response = request.copyOf().also { it[1] = 0x15.toByte() }
        val mode = if (writeType == BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT) "WITH_RESPONSE" else "WITHOUT_RESPONSE"
        appendLog("SAP_HANDSHAKE_RESPONSE sending bytes=${response.size} mode=$mode changed_byte=1:14->15")

        val accepted = if (Build.VERSION.SDK_INT >= 33) {
            val result = connection.writeCharacteristic(characteristic, response, writeType)
            if (result != BluetoothStatusCodes.SUCCESS) {
                appendLog("SAP_HANDSHAKE_WRITE_REJECTED code=$result; keine Wiederholung.")
                false
            } else {
                true
            }
        } else {
            @Suppress("DEPRECATION")
            characteristic.writeType = writeType
            @Suppress("DEPRECATION")
            characteristic.value = response
            @Suppress("DEPRECATION")
            connection.writeCharacteristic(characteristic)
        }

        if (!accepted) {
            appendLog("SAP_HANDSHAKE_WRITE_NOT_QUEUED; keine Wiederholung in dieser Verbindung.")
            updateStatus("SAP-Handshake-Antwort konnte nicht gesendet werden.")
        }
    }

    @Suppress("MissingPermission")
    private fun disconnect() {
        mainHandler.removeCallbacks(scanStop)
        if (scanning) {
            try { bluetoothAdapter?.bluetoothLeScanner?.stopScan(scanCallback) } catch (_: Exception) { }
            scanning = false
        }
        subscriptionQueue.clear()
        gatt?.let {
            try { it.disconnect() } catch (_: Exception) { }
            try { it.close() } catch (_: Exception) { }
        }
        gatt = null
        gattConnected = false
        updateStatus("Getrennt.")
    }

    private fun recordWorkoutMarker(type: String) {
        if (!gattConnected || gatt == null) {
            appendLog("WORKOUT_MARKER_REJECTED type=$type reason=no_active_GATT_connection")
            updateStatus("Markierung nicht gespeichert: Observer ist nicht verbunden.")
            return
        }
        val elapsed = SystemClock.elapsedRealtime()
        appendLog("WORKOUT_MARKER type=$type elapsedRealtimeMs=$elapsed connection=connected source=manual_user_tap")
        updateStatus(if (type == "START") "Start-Markierung lokal protokolliert." else "Ende-Markierung lokal protokolliert.")
    }

    private fun appendLog(message: String) {
        val stamp = SimpleDateFormat("HH:mm:ss.SSS", Locale.GERMANY).format(Date())
        logLines.add("$stamp  $message")
        if (logLines.size > 500) logLines.removeAt(0)
        logView.text = logLines.joinToString("\n")
    }

    private fun updateStatus(message: String) {
        statusView.text = message
    }

    private fun copyLogs() {
        val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        clipboard.setPrimaryClip(ClipData.newPlainText("Fit3 Observer Log", logLines.joinToString("\n")))
        updateStatus("Logs lokal in die Zwischenablage kopiert.")
    }

    override fun onDestroy() {
        disconnect()
        super.onDestroy()
    }

    private enum class ChannelMode(val label: String) {
        SAP_ONLY("Nur SAP"),
        HEART_RATE_ONLY("Nur Herzfrequenz"),
        BOTH("SAP + FCDC + Herzfrequenz")
    }

    companion object {
        private const val REQUEST_PERMISSIONS = 4107
    }
}
