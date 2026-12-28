plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "de.trainify.fit3observer"
    compileSdk = 36

    defaultConfig {
        applicationId = "de.trainify.fit3observer.diag2"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.2.0-diag2"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}
