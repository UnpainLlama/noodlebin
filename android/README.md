# Prism Gallery

A fast, private photo and video gallery for Android, with four complete design styles and smooth animations.
Local gallery browsing, editing and storage workflows remain on-device. Optional Noodlebin cloud integration uses network access for authenticated backup, uploads and downloads. The app has no ads or tracking.

Prism Gallery is made for:

- custom ROMs that ship without a usable gallery app,
- phones whose only gallery is a cloud photo app,
- anyone who wants a smooth, good-looking gallery that keeps their photos private.

## Features

- **Four design styles** with their own layouts and animations, inspired by iOS (Liquid Glass), Samsung One UI,
  Xiaomi HyperOS and Google Gemini
- Photos, videos and GIFs from internal storage and the SD card
- Albums: create, rename, hide, sub-albums, move media between albums, move whole albums between internal storage
  and SD card
- Favorites and trash
- Deep zoom, readable even on huge photos and very long scroll screenshots
- Editor: crop, rotate and mirror photos and videos (saved as a copy)
- Storage overview for internal storage and SD card
- Open photos and videos from other apps ("Open with")
- English and German
- Adjustable graphics quality for older or low-memory devices

## Privacy

Prism Gallery keeps local media browsing and editing on-device. Noodlebin cloud screens communicate with the configured Noodlebin service over HTTPS; they do not use public R2 access. Local photos, videos and settings remain on the device unless the user explicitly uploads or backs them up. The Android manifest disables Android backup to prevent authentication/session state from being exported by system backup mechanisms.

## Requirements

Android 10 (API 29) or newer.

## Download

No integrated signed release is published from this repository yet. The upstream Prism Gallery distribution is separate and does not include the Noodlebin cloud integration.

### Verifying CI artifacts

Pull-request CI creates unsigned debug and release APK artifacts for build validation only. They are not intended for end-user installation. This repository does not contain a release signing key, certificate or signing configuration.

## Building

Requirements: JDK 17 and the Android SDK (compile SDK 34).

```sh
./gradlew assembleRelease
```

The APK is written to `app/build/outputs/apk/release/`. This integration project deliberately omits release signing configuration, so CI produces an unsigned release APK. Add signing only through an owner-approved secure release workflow; never commit keystores or signing credentials.

## Disclaimer

Prism Gallery is an independent project and is not affiliated with, endorsed by or connected to Apple, Samsung,
Xiaomi or Google. Their names are only used to describe the visual style each design is inspired by.

## License

Copyright (C) 2026 Soretake

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public
License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later
version.

This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied
warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the [GNU General Public License](LICENSE) for
more details.
