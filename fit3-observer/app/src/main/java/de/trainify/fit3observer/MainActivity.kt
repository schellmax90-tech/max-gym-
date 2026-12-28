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
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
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
 * Passive Fit3 BLE observer.
 *
 * It never writes SAP application commands. It only enables standard GATT
 * notifications on the known SAP notification and standard Heart Rate
 * Measurement characteristics. Enabling notifications requires the normal
 * CCCD descriptor write; no command is sent to the watch's SAP write endpoint.
 */
class MainActivity : Activity() {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val devices = linkedMapOf<String, BluetoothDevice>()
    private val logLines = mutableListOf<String>()
    private val subscriptionQueue = ArrayDeque<BluetoothGattCharacteristic>()

    private lateinit var statusView: TextView
    private lateinit var devicesView: LinearLayout
    private lateinit var logView: TextView
    private var gatt: BluetoothGatt? = null
    private var scanning = false

    private val bluetoothAdapter: BluetoothAdapter?
        get() = (getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter

    private val sapService = UUID.fromString("00001a1a-0000-1000-8000-00805f9b34fb")
    private val sapNotify = UUID.fromString("797ae4e9-2e58-4fe8-b48d-b5c79599fb9b")
    private val heartRateService = UUID.fromString("0000180d-0000-1000-8000-00805f9b34fb")
    private val heartRateMeasurement = UUID.fromString("00002a37-0000-1000-8000-00805f9b34fb")
    private val cccd = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")

    private val scanStop = Runnable { stopScan() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildUi()
        appendLog("Observer bereit. Keine Netzwerkverbindung und keine SAP-Kommandos.")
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

        val actions = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        actions.addView(makeButton("Fit3 suchen") { requestPermissionsThenScan() }, weightedParams())
        actions.addView(makeButton("Trennen") { disconnect() }, weightedParams())
        actions.addView(makeButton("Logs kopieren") { copyLogs() }, weightedParams())
        root.addView(actions)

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
        devices.clear()
        devicesView.removeAllViews()
        scanning = true
        updateStatus("Suche 12 Sekunden nach BLE-Geräten in der Nähe …")
        try {
            scanner.startScan(scanCallback)
            mainHandler.removeCallbacks(scanStop)
            mainHandler.postDelayed(scanStop, 12_000)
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
            if (!devices.containsKey(address)) {
                devices[address] = device
                mainHandler.post { addDeviceButton(device, result.rssi) }
            }
        }

        override fun onScanFailed(errorCode: Int) {
            mainHandler.post { updateStatus("BLE-Scan fehlgeschlagen (Code $errorCode).") }
        }
    }

    @Suppress("MissingPermission")
    private fun addDeviceButton(device: BluetoothDevice, rssi: Int) {
        val name = try { device.name ?: "Unbenanntes BLE-Gerät" } catch (_: SecurityException) {
            "BLE-Gerät"
        }
        val button = makeButton("$name · Signal $rssi dBm · Verbinden") {
            stopScan()
            connect(device)
        }
        devicesView.addView(button)
        appendLog("Gerät gefunden: $name (Signal $rssi dBm)")
    }

    @Suppress("MissingPermission")
    private fun connect(device: BluetoothDevice) {
        disconnect()
        updateStatus("Verbinde mit Fit3-Gerät …")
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
                    updateStatus("GATT-Verbindungsfehler: $status")
                    return@post
                }
                if (newState == BluetoothProfile.STATE_CONNECTED) {
                    updateStatus("Verbunden. GATT-Dienste werden gelesen …")
                    @Suppress("MissingPermission")
                    g.discoverServices()
                } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                    updateStatus("Fit3 getrennt.")
                    subscriptionQueue.clear()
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
                val targets = listOf(
                    sapService to sapNotify,
                    heartRateService to heartRateMeasurement
                )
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
            recordNotification(characteristic, characteristic.value ?: byteArrayOf())
        }

        override fun onCharacteristicChanged(
            g: BluetoothGatt,
            characteristic: BluetoothGattCharacteristic,
            value: ByteArray
        ) {
            recordNotification(characteristic, value)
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

    private fun recordNotification(characteristic: BluetoothGattCharacteristic, bytes: ByteArray) {
        val hex = bytes.joinToString(" ") { "%02X".format(it) }
        val label = when (characteristic.uuid) {
            sapNotify -> "SAP_NOTIFY"
            heartRateMeasurement -> "HEART_RATE"
            else -> "BLE_NOTIFY"
        }
        mainHandler.post {
            appendLog("$label ${characteristic.uuid} bytes=${bytes.size} hex=$hex")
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
        updateStatus("Getrennt.")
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

    companion object {
        private const val REQUEST_PERMISSIONS = 4107
    }
}
