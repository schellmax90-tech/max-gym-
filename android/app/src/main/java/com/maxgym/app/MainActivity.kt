package com.maxgym.app

import android.annotation.SuppressLint
import android.content.Intent
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.lifecycle.lifecycleScope
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import kotlinx.coroutines.launch
import org.json.JSONObject

class MainActivity : ComponentActivity() {
    private lateinit var webView: WebView
    private var healthClient: HealthConnectClient? = null

    private val requestedPermissions = setOf(
        HealthPermission.getReadPermission(HeartRateRecord::class),
        HealthPermission.getReadPermission(StepsRecord::class),
        HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class),
        HealthPermission.getReadPermission(SleepSessionRecord::class),
        HealthPermission.getReadPermission(ExerciseSessionRecord::class)
    )

    private val permissionLauncher = registerForActivityResult(
        PermissionController.createRequestPermissionResultContract()
    ) { granted ->
        if (granted.isNotEmpty()) {
            sendStatus("connected", "Deine Auswahl wurde gespeichert. Lade freigegebene Gesundheitsdaten …")
            refreshHealthData()
        } else {
            sendStatus("permission-denied", "Es wurden keine Leseberechtigungen erteilt. Du kannst die Auswahl später in Health Connect ändern.")
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        webView = WebView(this)
        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.mediaPlaybackRequiresUserGesture = true
        webView.settings.allowFileAccess = false
        webView.settings.allowContentAccess = false
        webView.addJavascriptInterface(HealthBridge(), "MaxGymAndroid")
        webView.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) =
                assetLoader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                if (uri.host == "appassets.androidplatform.net") return false
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                    true
                } catch (_: Exception) {
                    true
                }
            }
        }
        setContentView(webView)
        webView.loadUrl("https://appassets.androidplatform.net/assets/index.html")
    }

    private fun getHealthClient(): HealthConnectClient? {
        if (HealthConnectClient.getSdkStatus(this) != HealthConnectClient.SDK_AVAILABLE) return null
        return healthClient ?: HealthConnectClient.getOrCreate(this).also { healthClient = it }
    }

    private fun requestHealthPermissions() {
        val client = getHealthClient()
        if (client == null) {
            sendStatus("unavailable", "Health Connect ist auf diesem Gerät nicht verfügbar oder muss aktualisiert werden.")
            return
        }
        lifecycleScope.launch {
            try {
                val granted = client.permissionController.getGrantedPermissions()
                val missing = requestedPermissions - granted
                if (missing.isEmpty()) {
                    sendStatus("connected", "Health Connect ist verbunden.")
                    refreshHealthData()
                } else {
                    permissionLauncher.launch(missing)
                }
            } catch (error: Exception) {
                sendStatus("error", "Health-Connect-Berechtigungen konnten nicht geöffnet werden: " + (error.message ?: "Unbekannter Fehler"))
            }
        }
    }

    private fun refreshHealthData() {
        val client = getHealthClient()
        if (client == null) {
            sendStatus("unavailable", "Health Connect ist nicht verfügbar. Prüfe die Android-Systemeinstellungen.")
            return
        }
        lifecycleScope.launch {
            try {
                val granted = client.permissionController.getGrantedPermissions()
                if (granted.intersect(requestedPermissions).isEmpty()) {
                    sendStatus("permission-required", "Bitte verbinde zuerst Health Connect und erteile die gewünschten Leserechte.")
                    return@launch
                }
                sendData(HealthConnectRepository(client, granted).readDashboard())
            } catch (_: SecurityException) {
                sendStatus("permission-required", "Eine Leseberechtigung fehlt oder wurde widerrufen. Bitte prüfe die Health-Connect-Berechtigungen.")
            } catch (error: Exception) {
                sendStatus("error", "Health Connect konnte die Daten gerade nicht lesen: " + (error.message ?: "Unbekannter Fehler"))
            }
        }
    }

    private fun sendData(data: JSONObject) {
        runOnUiThread {
            webView.evaluateJavascript(
                "window.onMaxGymHealthData && window.onMaxGymHealthData(" + data.toString() + ");",
                null
            )
        }
    }

    private fun sendStatus(kind: String, message: String) {
        val payload = JSONObject().put("kind", kind).put("message", message)
        runOnUiThread {
            webView.evaluateJavascript(
                "window.onMaxGymHealthStatus && window.onMaxGymHealthStatus(" + payload.toString() + ");",
                null
            )
        }
    }

    private inner class HealthBridge {
        @JavascriptInterface
        fun isAvailable(): Boolean = getHealthClient() != null

        @JavascriptInterface
        fun connect() {
            runOnUiThread { requestHealthPermissions() }
        }

        @JavascriptInterface
        fun refresh() {
            runOnUiThread { refreshHealthData() }
        }

        @JavascriptInterface
        fun openSamsungHealth() {
            runOnUiThread {
                val intent = packageManager.getLaunchIntentForPackage("com.sec.android.app.shealth")
                if (intent != null) startActivity(intent)
                else sendStatus("app-not-found", "Samsung Health wurde auf diesem Gerät nicht gefunden.")
            }
        }
    }

    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) webView.goBack() else super.onBackPressed()
    }
}
