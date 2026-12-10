# SARVAM 2027 — Android Pass QR Scanner

Native Android app (Kotlin + Jetpack Compose + CameraX + ML Kit Barcode Scanning) for scanning SARVAM 2027 PDF Festival Pass QR codes at the EASA College Atrium check-in desk.

## Features

- Live CameraX + Google ML Kit QR code scanner with flashlight toggle.
- Decodes both offline SARVAM 2027 QR JSON payloads and online server verification.
- Authenticates with the SARVAM 2027 backend (`/api/admin/login`, `/api/admin/passes/verify/:code`, `/api/admin/passes/check-in`) using session cookies and `X-CSRF-Token`.
- Manual `SRV27-XXXX-XXXX` pass code lookup fallback.

## Building the APK

### Option 1: GitHub Actions (No Local Android Studio Required)
Push this repository to GitHub and run the **Build SARVAM 27 Scanner APK** workflow (`.github/workflows/build-scanner-apk.yml`). Download the `sarvam27-pass-scanner-apk` artifact containing `app-debug.apk`.

### Option 2: Local Build (Requires JDK 17+ & Android SDK)
1. Open `android-scanner/` in **Android Studio** (or set `ANDROID_HOME` and install Gradle).
2. Run:
   ```bash
   gradle assembleDebug
   ```
3. The APK is generated at:
   `android-scanner/app/build/outputs/apk/debug/app-debug.apk`
