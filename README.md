# EchoPlay — Android prototype

A dark, local-first audio library and YouTube discovery prototype. YouTube results open in the official YouTube app/browser; background playback is for imported audio only. This is not an official YouTube client. It does not extract YouTube audio or bypass YouTube restrictions.

## Run on Android
Install Node.js 20.19+ (or a compatible newer LTS), Android Studio, Android SDK and JDK 17.

```sh
npm install
npx expo install --fix
cp .env.example .env
npx expo run:android
```

On Windows use `copy .env.example .env`. Connect a device with USB debugging enabled or start an emulator. For subsequent development use `npx expo start --dev-client`. Native background audio needs a development build, not Expo Go.

## YouTube search
Create a project at https://console.cloud.google.com/ , enable YouTube Data API v3, and create an API key restricted to that API. Put it in `.env` as `EXPO_PUBLIC_YOUTUBE_API_KEY=...` and restart Metro. Expo public variables are bundled in the app: this is for local testing only. For publishing, use a backend with restricted credentials, quota limits and policy compliance. Search consumes API quota. No OAuth or account login is implemented.

## Implemented
- Dark home, search, local library and listening history
- YouTube search metadata and links to official playback
- Import local audio, background playback, lock-screen media session, mini player, full player, 15-second seek, speed and sleep timer
- Local library and history persisted with AsyncStorage

## Next steps
Playlists, queue management, light theme, persistent playback position, artwork, richer browsing, and robust import persistence. Imported files currently use the document picker's cache URI; Android may clear cache, so reimport if needed. Test lock-screen controls on a physical device; Android battery settings may affect playback. This prototype has not been built or device-tested.

YouTube API policies prohibit separating audio and background playback of embedded YouTube videos. Official background listening is available through eligible YouTube Premium accounts. See https://developers.google.com/youtube/terms/developer-policies-guide .
