# Branch Tutor Mobile

Native React Native client for Branch Tutor. The Next.js web app remains the primary web client; this app is developed and released independently while sharing the existing backend and database.

## Requirements

- Node.js LTS
- Android Studio / Android SDK for local Android builds, or an Expo account for cloud builds
- Telegram installed for account confirmation

## Run locally

```bash
cd mobile
npm install
npx expo start
```

Set `EXPO_PUBLIC_API_URL` when testing against another backend environment. The default API is the production Branch Tutor deployment. For example, in PowerShell run `$env:EXPO_PUBLIC_API_URL="https://your-preview-url"` before `npx expo start`.

## Build an installable APK

```bash
npm install
npm install --global eas-cli
eas login
eas build --platform android --profile preview
```

The preview profile produces an installable APK. The production profile produces an Android App Bundle for Google Play.

## Authentication

The mobile client starts the existing Telegram-confirmed sign-in flow and polls the existing one-time login endpoint. The native flow exchanges the confirmed one-time Telegram login token for a signed session credential. The app stores it using Expo SecureStore (Android Keystore / iOS Keychain) and sends it as a bearer credential. The web app continues using its HTTP-only cookie. No Telegram bot token or database credentials are shipped in the app.

## API

The mobile app reads its account-scoped dashboard from `GET /api/mobile/bootstrap`. Tutor actions continue to use the existing application and saved-offer API routes.
