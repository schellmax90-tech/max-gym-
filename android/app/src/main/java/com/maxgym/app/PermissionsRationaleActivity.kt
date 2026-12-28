package com.maxgym.app

import android.os.Bundle
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity

class PermissionsRationaleActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(32, 40, 32, 32)
        }
        val title = TextView(this).apply {
            text = "Datenschutzhinweise für Max GYM"
            textSize = 22f
            setPadding(0, 0, 0, 20)
        }
        val details = TextView(this).apply {
            text = "Max GYM fragt nur Leseberechtigungen für die Funktionen im Gesundheits-Dashboard an. Dazu gehören Herzfrequenz, Schritte, aktive Kalorien, Schlaf und Training.\n\nDie Berechtigungen sind optional. Ohne Zustimmung bleiben die entsprechenden Werte in Max GYM leer. Max GYM verändert keine Gesundheitsdaten in Health Connect. Die gelesenen Daten werden in dieser Version ausschließlich auf deinem Gerät verarbeitet und nicht an einen Max-GYM-Server übertragen.\n\nDu kannst den Zugriff jederzeit in Health Connect unter App-Berechtigungen widerrufen."
            textSize = 16f
        }
        content.addView(title)
        content.addView(details)
        setContentView(ScrollView(this).apply { addView(content) })
    }
}
