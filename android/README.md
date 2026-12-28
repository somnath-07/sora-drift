# Sora Drift on Android

Open the `android` directory in Android Studio, keeping the entire repository checked out. The Android app runs the game in a landscape WebView with local resources. Solo play works offline. Multiplayer uses the same [network services as the website](../README.md#ride-with-friends).

![Home menu with a live downhill scene](docs/home.png)

![Course and mode selection](docs/courses.png)

*Captured in Chromium using the Android interface with a landscape touch viewport.*

## Try a build

Use JDK 17, Android SDK Platform 35, Build Tools 35.0.0, and a device with Android 8 or later and a WebGL 2 capable Android System WebView. For command-line builds set `ANDROID_HOME` and run these commands from this directory. On Windows use `gradlew.bat`.

```sh
./gradlew :app:assembleDebug
./gradlew :app:installDebug
```

The debug APK is at `app/build/outputs/apk/debug/app-debug.apk`. Open Sora Drift on the device. Debug saves are separate from release and browser saves.

- **Choose course** previews all six roads. Select Race or Endless and confirm. Back cancels the selection.
- **Ride now** starts the selected ride. Hold the right side for speed, hold the left to slide, and swipe up to jump.
- **Settings** switches between tilt and arrows, graphics presets, frame timings, music and effects. Smooth targets 30 FPS.
- **Android Back** pauses a solo ride or closes the current menu.

## How the port shares the web game

`:app:prepareGameAssets` assembles the bundle in `app/build/generated/gameAssets`. It combines the existing models, textures, styles and JavaScript in the repository root with [Android-specific files](app/src/main/overlay). Only the listed game resources are copied. A matching overlay file takes priority. Review those overrides when changing their web counterparts, especially the entry point, game loop, input and audio modules. The browser build never loads the overlay.

[Player.java](app/src/main/java/in/rushikesh/drift/Player.java) handles local requests, Back, lifecycle events, audio focus and music playback. The app uses Internet access for online play. It requests no storage, microphone, camera or location permissions.

The original music is bundled as a local recording for native playback in place of the browser sequencer. The optional Sunset instrumental and the six sound effects were generated with OpenAI Sound for this port. Course previews were captured from the game. The bundled fonts and Three.js include their notices. See [game credits](../README.md#credits).

## Verify changes

Run the checks against the assembled bundle with Node.js 24. No npm packages are needed.

```sh
./gradlew :app:prepareGameAssets :app:lintDebug
node --experimental-vm-modules tests/modules.mjs
node tests/check.mjs
node tests/performance.mjs
node tests/ride-start.mjs
node tests/horn.mjs
```

To check the packaged game after assembly, run `python3 tests/check_bundle.py app/build/outputs/apk/debug/app-debug.apk` from this directory.

On a phone, test a solo ride in airplane mode, switch courses, check pause and resume after leaving the app, and try an online room with a second device. The automated tests do not verify speaker sound or live networking.

## Before distributing

The application ID and version in [app/build.gradle](app/build.gradle) come from the prototype. The maintainer should choose the permanent ID and signing key before publishing. This project has no release signing credentials or publishing workflow. A release signed by a different key cannot update an existing installation with the same ID.
