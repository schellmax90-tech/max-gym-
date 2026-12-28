# Trainify Android companion

This is the native Android shell for the existing Trainify web app. It copies the current web files from the repository root into the Android app assets during the Gradle build, then serves them through AndroidX WebKit's local asset loader. No remote Trainify server is required for the dashboard bridge.

## Requirements

- Android Studio with JDK 17
- Android SDK Platform 36
- Android Gradle Plugin 8.13.2 / compatible Gradle 8.13+
- A physical Android phone with Health Connect available
- Samsung Health installed and connected to the Galaxy Fit3 for Samsung-sourced data

Open the android directory in Android Studio and run the app configuration on a physical phone. Samsung Health Data SDK does not support Android emulators; the Health Connect path can be developed with test data, but Fit3 source verification requires the real device.

## Health data access

The first implementation reads only:
- Heart-rate samples from the last 24 hours
- Today's aggregated steps
- Today's aggregated active calories
- The most recent sleep session
- Today's exercise sessions

All permissions are read-only and requested by the user at runtime. The app checks permissions again before every read. No health data is uploaded to a Trainify backend. The manifest also registers the Health Connect permission-rationale screen and onboarding entry points for both the Health Connect APK and Android 14+ system integration. The onboarding screen explains the requested data before the user grants access.

On the phone, enable Samsung Health → Settings → Health Connect and allow the relevant data types to sync. Then use Gesundheit → Health Connect verbinden inside Trainify.

## Live heart-rate status

Health Connect returns saved/synchronized records. It does not guarantee a continuous live stream from the Fit3. The UI therefore shows timestamps and labels these as recorded values. livePulseVerified remains false until a separate physical-device test proves a sufficiently fresh stream.

Samsung Health Data SDK is the next optional investigation. Samsung's read-only Developer Mode can be used for local development; public distribution requires Samsung app registration/partner approval. The SDK AAR is intentionally not committed. Do not add a downloaded binary or request broader permissions without reviewing the license and exact API requirements.

## Local build limitation

This repository's current CI is web-only. The Android app must still be built and tested in Android Studio on the Galaxy A34. A successful web CI run does not mean the native app has been compiled or the Fit3 has been verified.

A successful GitHub Actions Android build publishes a temporary `trainify-android-debug-apk` artifact for 7 days. This is a debug build for personal device testing, not a Play Store release.
