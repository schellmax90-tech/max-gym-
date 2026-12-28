plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val webRoot = project.projectDir.parentFile.parentFile
val generatedWebAssets = layout.buildDirectory.dir("generated/maxGymWebAssets")
val syncMaxGymWebAssets by tasks.registering(Copy::class) {
    from(webRoot) {
        include("index.html", "styles.css", "app.js", "app-logic.js", "manifest.json", "icon.svg", "service-worker.js", "modules/**", "services/**")
    }
    into(generatedWebAssets)
}

android {
    namespace = "com.maxgym.app"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.maxgym.app"
        minSdk = 28
        targetSdk = 36
        versionCode = 2
        versionName = "0.1.1"
    }
    buildTypes {
        getByName("debug") {
            // Keep the existing com.maxgym.app installation and its local data intact.
            // The test APK gets a separate package ID and can be installed side by side.
            applicationIdSuffix = ".test"
            versionNameSuffix = "-test"
        }
    }
    sourceSets.getByName("main").assets.srcDir(generatedWebAssets)
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

tasks.named("preBuild").configure { dependsOn(syncMaxGymWebAssets) }

dependencies {
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.9.4")
    implementation("androidx.webkit:webkit:1.13.0")
    implementation("androidx.health.connect:connect-client:1.1.0")
}
