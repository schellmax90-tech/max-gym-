plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "de.trainify.fit3observer"
    compileSdk = 36

    defaultConfig {
        applicationId = "de.trainify.fit3observer.diag5"
        minSdk = 26
        targetSdk = 36
        versionCode = 5
        versionName = "0.5.0-diag5"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}
