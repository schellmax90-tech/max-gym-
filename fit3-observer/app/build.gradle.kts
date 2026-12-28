plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "de.trainify.fit3observer"
    compileSdk = 36

    defaultConfig {
        applicationId = "de.trainify.fit3observer.diag3"
        minSdk = 26
        targetSdk = 36
        versionCode = 3
        versionName = "0.3.0-diag3"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}
