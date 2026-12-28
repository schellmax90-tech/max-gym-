package com.maxgym.app

import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch

class OnboardingActivity : ComponentActivity() {
    private val requestedPermissions = setOf(
        HealthPermission.getReadPermission(HeartRateRecord::class),
        HealthPermission.getReadPermission(StepsRecord::class),
        HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class),
        HealthPermission.getReadPermission(SleepSessionRecord::class),
        HealthPermission.getReadPermission(ExerciseSessionRecord::class)
    )

    private lateinit var statusText: TextView

    private val permissionLauncher = registerForActivityResult(
        PermissionController.createRequestPermissionResultContract()
    ) { granted ->
        if (granted.isNotEmpty()) {
            statusText.text = "Deine Auswahl wurde übernommen. Du kannst dieses Fenster schließen."
        } else {
            statusText.text = "Es wurden keine Berechtigungen erteilt. Du kannst es später erneut versuchen."
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(32, 40, 32, 32)
        }
        val title = TextView(this).apply {
            text = "Max GYM mit Health Connect verbinden"
            textSize = 22f
            setPadding(0, 0, 0, 20)
        }
        val explanation = TextView(this).apply {
            text = "Max GYM kann die von dir ausgewählten Gesundheitsdaten lesen: Puls, Schritte, aktive Kalorien, Schlaf und Training. Alle Zugriffe sind freiwillig und nur lesend. Max GYM schreibt keine Gesundheitsdaten in Health Connect und lädt sie nicht auf einen Max-GYM-Server hoch. Du kannst Berechtigungen jederzeit in Health Connect widerrufen."
            textSize = 16f
            setPadding(0, 0, 0, 24)
        }
        statusText = TextView(this).apply {
            text = "Wähle aus, welche Daten Max GYM lesen darf."
            textSize = 14f
            setPadding(0, 0, 0, 20)
        }
        val connectButton = Button(this).apply {
            text = "Berechtigungen auswählen"
            setOnClickListener { requestPermissions() }
        }
        val closeButton = Button(this).apply {
            text = "Schließen"
            setOnClickListener { finish() }
        }
        content.addView(title)
        content.addView(explanation)
        content.addView(statusText)
        content.addView(connectButton)
        content.addView(closeButton)

        setContentView(ScrollView(this).apply { addView(content) })
    }

    private fun requestPermissions() {
        if (HealthConnectClient.getSdkStatus(this) != HealthConnectClient.SDK_AVAILABLE) {
            statusText.text = "Health Connect ist nicht verfügbar oder muss aktualisiert werden."
            return
        }
        lifecycleScope.launch {
            try {
                val client = HealthConnectClient.getOrCreate(this@OnboardingActivity)
                val granted = client.permissionController.getGrantedPermissions()
                val missing = requestedPermissions - granted
                if (missing.isEmpty()) {
                    statusText.text = "Max GYM hat bereits alle ausgewählten Berechtigungen."
                } else {
                    permissionLauncher.launch(missing)
                }
            } catch (error: Exception) {
                statusText.text = "Die Berechtigungen konnten nicht geladen werden: ${error.message ?: "Unbekannter Fehler"}"
            }
        }
    }
}
