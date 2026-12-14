# Changelog

All notable changes to **Zuno** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.0.41] — 2026-12-14

Added **Dither Heart** and **Dither Skull** 1-bit Bayer pixel visualizers, one-click Analog FM Dial online frequency lookup when no USB RF receiver is connected, and automatic ALSA USB capture piping for Linux V4L2 FM dongles.

### Added
- **Dither Orb Shape Variants (`src/components/NowPlayingVisualizer.tsx`, `src/pages/CustomizePage.tsx`, `src/components/MobileCustomizeView.tsx`, `crates/zuno-core/src/settings.rs`)**:
  - **Dither Heart (`dither-heart`)**: 1-bit Bayer 4×4 square-pixel 3D heart silhouette with orbiting top-left key lighting, diagonal checkerboard shading, bass-synced heartbeat pulse, and dispersing shadow-rim pixels on beats.
  - **Dither Skull (`dither-skull`)**: 1-bit Bayer 4×4 square-pixel 3D skull with sculpted cranium, cheekbones, carved eye sockets (with subtle bass-drop eye glint), inverted-heart nasal cavity, bass-reactive carved jaw teeth, and dispersing shadow-rim pixels.
  - Both variants support Theme, RGB, Neon, Spectrum, and Mono color modes, inline pixel-art previews in Customize Studio, mobile/desktop quick-cycling, and live MCP configuration (`zuno-mcp` `update_settings`).

### Fixed
- **Offline FM Dial Fallback & Linux V4L2 USB Audio Capture (`src/pages/RadioPage.tsx`, `crates/zuno-audio/src/radio.rs`)**:
  - When no local RF receiver chip (RTL-SDR or V4L2 USB tuner) is detected, the Analog FM Dial primary button now switches cleanly to **Find {freq} Online**, opening Discover pre-searched for that exact FM frequency instead of failing with a missing-hardware error.
  - Added automatic ALSA USB FM capture device detection (`arecord -l`) for Linux V4L2 USB FM tuners (`/dev/radio0`, e.g. Silicon Labs Si470x / RadioShark) so tuned V4L2 dongles stream 48 kHz PCM directly through Rodio, EQ, and live FFT visualizers.
  - Improved `fm_hardware_status` diagnostics to flag missing `v4l-utils` (`v4l2-ctl`) cleanly when `/dev/radio*` is present.

## [0.0.40] — 2026-12-14

Fixed visualizer orb drift, stalling, crossfade spectrum fighting, and ceiling saturation so every orb stays crisply locked to the song's beats over long listening sessions.

### Fixed
- **Visualizer Orb Long-Session Drift & Audio Sync (`src/components/NowPlayingVisualizer.tsx`)**:
  - Replaced fragile `pollInFlight` lock with sequence-guarded auto-recovering IPC polling (900ms timeout), stale-sample decay (>450ms), and clean wake recovery on `visibilitychange`, `focus`, and `zuno:android-resumed` so native FFT polling can never freeze mid-song.
  - Replaced unbounded phase counters and per-particle irrational speeds (which caused **Thinking Orb** currents to decohere into noise over time) with exact `2π`-wrapped harmonic phase accumulators driven by real song energy and beat onsets (`beatPulse`).
  - Boosted beat-onset responsiveness across **Dither Orb**, **Thinking Orb**, **Ripple Dots**, and **ASCII Orb** so kicks, drops, and quiet breaks stay visually synced with the music.
- **Rust FFT Spectrum Saturation & Crossfade Contention (`crates/zuno-audio/src/spectrum.rs`, `crates/zuno-audio/src/eq.rs`)**:
  - Added exclusive `active_source_id` ownership on `SharedSpectrum` so an outgoing crossfading track can never overwrite or glitch the active track's FFT telemetry.
  - Added adaptive loudness headroom (`AGC`) in `SpectrumAnalyzer` and extended `ACTIVE_TTL_MS` to `1500ms` so loud mastered songs keep crisp kick/vocal contrast instead of pinning flat at `1.0`.

## [0.0.39] — 2026-12-14

Converted **Thinking Orb** and **Ripple Dots** to pure monospace ASCII glyph visualizers and cleaned up **Pixel Matrix** to blend directly with the active theme background.

### Changed
- **ASCII Thinking Orb & Ripple Dots (`src/components/NowPlayingVisualizer.tsx`, `src/pages/CustomizePage.tsx`)**:
  - **Thinking Orb (`thinking-orb`)**: Replaced circle particles with depth-layered monospace ASCII glyphs (` .:-=+*#%@`) flowing along 3D orbital currents, shaded cleanly from delicate `.` `:` in the back hemisphere to bright `#` `%` `@` in front.
  - **Ripple Dots (`dot-ripple`)**: Converted the 3D ripple sphere to monospace ASCII glyphs where traveling wave troughs fade to `.` `:` and beat crests flare into `+` `*` `#` `%` `@`.
- **Clean Background Pixel Matrix (`src/components/NowPlayingVisualizer.tsx`, `src/pages/CustomizePage.tsx`)**:
  - Removed the dim ash/grey unlit pixel backdrop grid so unlit matrix cells seamlessly use the active theme's background color across OLED, dark, light, and custom themes.

## [0.0.38] — 2026-12-14

Overhauled the Now Playing visualizer collection around pixel, ASCII, and dot animations, fixed the Android lock screen player & headset button crashes using Jetpack Media (`MediaSessionCompat` + `NotificationCompat.MediaStyle`), improved Offline FM hardware diagnostics & V4L2/RTL-SDR handling, and adopted **Forge** (`0xtlt/forge`) for Rust builds and tests.

### Added
- **Pixel, ASCII & Dot Now Playing Visualizers (`src/components/NowPlayingVisualizer.tsx`, `src/lib/appearance.ts`, `src/pages/CustomizePage.tsx`, `src/components/MobileCustomizeView.tsx`, `crates/zuno-core/src/settings.rs`)**:
  - **Dither Orb (`dither-orb`)**: Upgraded to a crisp 1-bit ordered 4×4 Bayer square-pixel sphere with top-left illumination, diagonal checkerboard transition, and dispersing pixels peeling off the shadow edge in sync with bass.
  - **Thinking Orb (`thinking-orb`)**: 3D swirling particle/dot sphere with 260 depth-sorted luminous dots weaving along orbital thinking currents.
  - **Ripple Dots (`dot-ripple`)**: Tactile 3D dot-lattice sphere where concentric fabric wave creases chase across the ball on every beat.
  - **ASCII Orb (`ascii-orb`)**: Pure monospace terminal ASCII 3D sphere (` .:-=+*#%@`) with Bayer dithering and live harmonic waves.
  - **Pixel Matrix (`pixel-matrix`)**: Retro square-pixel LED matrix equalizer with falling peak pixels.
  - **ASCII Wave (`ascii-wave`)**: Full-stage monospace ASCII character interference wave field.
  - Removed Sound Orb, Voice Ring, Mono Globe, Harmonic Waves, and Ambient Halo (existing saved profiles referencing removed styles migrate automatically to Dither Orb).
- **Forge Rust Build Tooling (`scripts/zuno-build.sh`, `scripts/install-linux.sh`, `.github/workflows/release.yml`, `AGENTS.md`, `README.md`)**:
  - Switched local scripts, documentation, and Linux/macOS CI builds to prefer **Forge** (`https://github.com/0xtlt/forge`) with automatic `cargo` fallback when Forge is not installed.

### Fixed
- **Android Lock Screen Media Widget & Headset Button Crash/Auto-Close (`scripts/patch-android-project.py`)**:
  - Added Jetpack `androidx.media:media:1.7.0` and migrated `ZunoMediaService` to `MediaSessionCompat` + `NotificationCompat.MediaStyle` on a refreshed silent `VISIBILITY_PUBLIC` channel (`zuno_media_playback_v3`) so Android 13–15 and OEM lock screens reliably display the playing-song player card.
  - Added an explicit exported `ZunoMediaButtonReceiver` (`BroadcastReceiver`) with broadcast `PendingIntent`s for wired headset hook (1× toggle, 2× next, 3× previous), Bluetooth AVRCP keys, and notification buttons — eliminating Android 12–15 `BackgroundServiceStartNotAllowedException` and `ForegroundServiceDidNotStartInTimeException` crashes.
  - Kept `ZunoMediaService` foregrounded for 15 minutes while paused (instead of immediately calling `stopForeground` on pause) and mapped headset `MEDIA_STOP` to Pause so clicking headset Pause/Next/Previous never kills or auto-closes Zuno.
- **Offline FM Diagnostics, V4L2 Unmute & RTL-SDR Startup Validation (`crates/zuno-audio/src/radio.rs`, `src/pages/RadioPage.tsx`)**:
  - Added platform-aware diagnostics explaining why standard 3.5mm laptop jacks and third-party Android apps cannot receive off-air FM via wired headsets, plus a 1-click **Online FM** shortcut right inside the Offline FM card.
  - Verified `rtl_fm` startup errors immediately instead of failing silently, and added V4L2 tuner unmute/mute control (`mute=0` / `mute=1`) for `/dev/radio*` devices.

## [0.0.37] — 2026-11-29

Added three new audio-reactive Now Playing visualizer animations (**Voice Ring**, **Mono Globe**, and **Dither Orb**) plus live multi-color **RGB** and **Neon** color modes across every visualizer.

### Added
- **New Now Playing Visualizer Animations (`src/components/NowPlayingVisualizer.tsx`, `src/lib/appearance.ts`, `crates/zuno-core/src/settings.rs`)**:
  - **Voice Ring (`voice-ring`)**: Luminous multi-layered glassy ribbon ring of light with live spectral shimmer, harmonic audio displacement, stereo energy lean, and desktop cursor hover-bend physics.
  - **Mono Globe (`mono-globe`)**: Two sculptural 3D intertwined loops that smoothly bloom into a rotating 3D meridian/latitude wireframe globe as music energy and bass rise (with desktop cursor tilt).
  - **Dither Orb (`dither-orb`)**: Retro-futuristic 3D illuminated sphere rendered with a 4×4 ordered Bayer dithering matrix and monospace ASCII halftone glyph ramp reacting live to bass, mids, and treble.
- **Multi-Color RGB & Neon Modes Across All Visualizers (`src/components/NowPlayingVisualizer.tsx`, `src/pages/CustomizePage.tsx`, `src/components/MobileCustomizeView.tsx`, `src/components/NowPlayingPanel.tsx`, `src/App.tsx`)**:
  - Added **RGB** (live 360° rotating rainbow cycle across bars, rays, ribbons, globes, and ASCII cells) and **Neon** (electric cyan · violet · rose · emerald multi-stop palette) color modes alongside Theme, Spectrum, and Mono — working across all 8 visualizers.
  - Added a quick **Color** switcher right inside the Now Playing `···` menu alongside the **Visualizer** switcher so styles and RGB/Neon colors can be cycled live without leaving the song.

## [0.0.36] — 2026-11-29

Fixed the Android Lock Screen playing-song media widget and added full Android system Back gesture and mobile touch gesture support.

### Fixed
- **Android Lock Screen Media Player Widget (`scripts/patch-android-project.py`)**:
  - Upgraded the media notification channel to `zuno_media_playback_v2` with `NotificationManager.IMPORTANCE_DEFAULT` (silent, no sound/vibration/lights) and `Notification.VISIBILITY_PUBLIC` (deleting the old `IMPORTANCE_LOW` channel that Android 13–15 & OEM lock screens hide).
  - Generated a dedicated crisp `24dp` status/media notification icon (`drawable/ic_stat_zuno.xml`) and enabled `setColorized(true)` on API 26+.
  - Configured `MediaSession` with `setPlaybackToLocal(USAGE_MEDIA)`, `setSessionActivity(...)`, `setMediaButtonReceiver(...)`, full `DISPLAY_TITLE`/`DISPLAY_SUBTITLE`/`MEDIA_ID`/`ART`/`ALBUM_ART`/`DURATION` metadata, explicit `SystemClock.elapsedRealtime()` timestamps in `PlaybackState`, immediate `startForeground` handling on cold service start, and automatic `POST_NOTIFICATIONS` permission prompting when playback starts on Android 13+.
- **Android System Gestures & Edge-to-Edge Insets (`scripts/patch-android-project.py`, `src/App.tsx`, `src/components/NowPlayingPanel.tsx`, `src/components/MobileDock.tsx`, `src/components/MobileNavbar.tsx`)**:
  - Enabled `android:enableOnBackInvokedCallback="true"` and replaced deprecated `onBackPressed()` with an AndroidX `OnBackPressedCallback` registered atop `onBackPressedDispatcher` (above Tauri's default WebView history callback).
  - Wired `window.__zunoHandleAndroidBack` so Android's edge-swipe Back gesture cleanly dismisses dialogs, search, slide-over menu, Now Playing queue sheet, full-screen Now Playing, and sub-pages in order before minimizing to the background (keeping music & lock screen controls active).
  - Included `WindowInsetsCompat.Type.mandatorySystemGestures()` in `--zuno-inset-bottom` so Android's bottom gesture pill never overlaps dock/player controls, and reserved `28px` edge zones so in-app swipes never collide with Android edge-back gestures.

### Added
- **Native Mobile Touch Gestures (`src/components/NowPlayingPanel.tsx`, `src/components/MobileDock.tsx`, `src/components/MobileNavbar.tsx`)**:
  - Swipe **down** on full-screen Now Playing to minimize it back to the mini player.
  - Swipe **up** on the mobile mini player to expand Now Playing, and swipe **left / right** on the mini player to skip Next / Previous tracks.
  - Swipe **right** on the mobile slide-over menu drawer to close it smoothly.

## [0.0.35] — 2026-11-28

Major Android playback reliability overhaul — fixed silent playback after audio route changes / Doze, Play/Pause desyncs and double-toggles, seek deadlocks, and sluggish touch responsiveness on Android.

### Fixed
- **Android Oboe/AAudio Stream Disconnect, Sample-Rate & Seek Deadlock Fixes (`crates/zuno-audio/src/engine.rs`)**:
  - Replaced `rodio::OutputStream::try_default()` with a managed `cpal` + `DynamicMixer` output stream that selects Android's native **48 kHz / 44.1 kHz stereo** formats instead of `cpal-oboe`'s `192 kHz` max default (which dropped/glitched audio on phone DACs and Bluetooth A2DP sinks).
  - Added live `error_callback` disconnect detection and a hardware callback heartbeat watchdog so Oboe/AAudio disconnects (Bluetooth connect/disconnect, headphone plug/unplug, phone calls, Doze idle) transparently reopen the audio stream and resume the track at its exact position instead of playing permanent silence.
  - Paused/released the hardware Oboe stream when paused/stopped on Android, and made `seek()` deadlock-proof (never blocks waiting on a dead or hardware-paused audio callback; falls back to synchronous Symphonia seek on stream rebuild).
- **Play / Pause State Desync & Silent Resume After FM Radio (`crates/zuno-audio/src/service.rs`, `src-tauri/src/android_bridge.rs`)**:
  - Synchronized `engine_loaded` state with the audio thread so `Resume` cleanly reloads the current track at its saved position whenever the sink was unloaded (e.g., returning from FM radio or after a stream teardown) instead of flipping to `Playing` with zero audio.
  - Incremented `load_gen` on `Pause` and guarded `start_loaded_track()` so an in-flight decode finishing concurrently can never overwrite a user's `Pause` back to `Playing`.
  - Added authenticated `POST /recover` on the Android localhost bridge so native audio route changes immediately trigger output stream verification/recovery.
- **Android MediaService Double-Toggle, Thread-Safety & Route-Change Fixes (`scripts/patch-android-project.py`)**:
  - Switched notification controls to explicit `ACTION_PLAY` / `ACTION_PAUSE` actions, serialized foreground/MediaSession updates on the main looper with monotonic `stateSeq` ordering, and stopped double-firing WebView controls after localhost bridge read timeouts.
  - Registered `AudioDeviceCallback` to recover audio automatically on Bluetooth/headset route changes, preserved playback through transient notification ducking (`AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK`), and dispatched `zuno:android-resumed` on `MainActivity.onResume()` for instant foreground state resync.
- **Mobile Play/Pause Responsiveness, Scrubber Dragging & WebView Bridge Overhead (`src/App.tsx`, `src/components/Scrubber.tsx`, `src/components/NowPlayingVisualizer.tsx`)**:
  - Switched native Play/Pause taps to optimistic, explicit `pause()` / `resume()` commands and made song taps optimistically update the queue immediately without blocking on a full-library `queueGet()` round-trip.
  - Guarded scrubber touch drags (`isScrubbingRef` + pointer/touch-cancel commits) against 350ms status-poll snap-back, throttled mobile visualizer `audioLevels()` polling to 100ms, skipped desktop-only `syncPoll()`/`radioPoll()` chatter on idle Android, and let `ZunoMediaService` fetch/cache cover artwork once per track directly from `127.0.0.1`.

## [0.0.34] — 2026-11-28

Fixed native folder browsing on Android, moved the mobile Now Playing queue arrow to match Desktop, redesigned the Music Folders dialog for mobile, and trimmed verbose copy across menus, themes, and Customize.

### Fixed
- **Android Native "Browse Folder" Picker (`scripts/patch-android-project.py`, `src/lib/zunoApi.ts`)**:
  - Implemented `ZunoAndroidBridge.pickMusicFolder()` via Android's `Intent.ACTION_OPEN_DOCUMENT_TREE` in `MainActivity.kt` with `onActivityResult` resolution of `primary:`, `home:`, `raw:`, and external SD card `/storage/<vol>` URIs into real filesystem paths, plus automatic audio-permission prompting when needed.
  - Wired `zunoApi.pickMusicFolder()` to use the native Android bridge on mobile and fall back cleanly to Tauri's desktop folder picker.

### Changed
- **Mobile Now Playing Up Arrow (`src/components/NowPlayingPanel.tsx`)**:
  - Moved the mobile `^` queue trigger up to the bottom edge of the curved Now Playing stage card right below the song title/artist (matching Desktop), replacing the horizontal pill bar and removing the duplicate lower-footer arrow.
- **Minimal Mobile Music Folders UI (`src/components/MusicFoldersModal.tsx`, `src/components/ui/dialog.tsx`)**:
  - Upgraded `Dialog` on mobile to a thumb-friendly bottom-sheet layout with safe bottom insets.
  - Redesigned `MusicFoldersModal` with a prominent **Browse Folder** button, collapsible **Path** toggle, short basename suggestion pills (`+ Music`, `+ Download`), compact linked-folder rows (`Internal/...`), and zero redundant prose.
- **Minimal Copy Across Menus, Themes & Customize (`src/pages/CustomizePage.tsx`, `src/components/MobileCustomizeView.tsx`, `src/lib/appearance.ts`, `src/components/MobileNavbar.tsx`, `src/components/DesktopSidebar.tsx`, `src/components/FloatingNavigation.tsx`, `src/components/UpdateDialog.tsx`, `src/components/CustomFontStudio.tsx`, `src/pages/HomePage.tsx`, `src/pages/PlaylistsPage.tsx`, `src/pages/RadioPage.tsx`)**:
  - Trimmed verbose descriptions, redundant group subtitles, toggle paragraphs, and internal UI library names across Mobile and Desktop menus, theme presets, Customize Studio, Updates dialog, and pages.

## [0.0.33] — 2026-11-27

Polished the Desktop player bar, song row options menu, and Songs page sort controls.

### Changed
- **Add-to-Playlist Button on Desktop Player Bar (`src/components/DesktopPlayerBar.tsx`, `src/App.tsx`)**:
  - Replaced the Volume button in the bottom player bar utility cluster with a 1-click **Add to playlist** button (`ListPlus`) that opens a live playlist picker showing all available playlists (with checkmarks to add/remove the playing song plus `+ New playlist`).
- **Streamlined Sort Control (`src/components/SortControl.tsx`)**:
  - Removed the separate `Asc` / `Desc` button next to the `Sort` pill on the Songs page so Ascending and Descending live cleanly inside the Sort dropdown menu alone.

### Fixed
- **Song `...` Options Menu Hover/Click-Through Bug & Right-Side Positioning (`src/components/ui/dropdown-menu.tsx`, `src/components/TrackRow.tsx`)**:
  - Portaled `DropdownMenuContent` directly to `document.body` (`position: fixed`, `z-index: 9999`) with `ResizeObserver` viewport clamping and React event propagation isolation so virtualized row stacking contexts (`.zuno-vrow` / `Blur Reveal`) can never paint over menus or intercept hovers/clicks to accidentally play the song underneath.
  - Positioned the song `...` menu on the right side (`side="right"`, opening to the right of `...` when room exists and neatly beside `...` when near the viewport edge).

## [0.0.32] — 2026-11-27

Eliminated the playback crash on double-clicking tracks / rapid skipping (`rodio 0.20` Symphonia `SeekError` panic) and hardened desktop, Android, and frontend concurrency, mutex safety, and error recovery across the entire codebase.

### Fixed
- **Audio Decoder Crash on Double-Click / Rapid Skip / M4A & FLAC Files (`crates/zuno-audio/src/decoder.rs`, `crates/zuno-audio/src/engine.rs`, `Cargo.toml`)**:
  - Replaced Rodio 0.20's `Decoder::new` wrapper (whose `ReadSeekSource` hardcoded `byte_len() -> None` and hit `unreachable!("Seek errors should not occur during initialization")` on ISO-MP4/M4A & FLAC files) with a dedicated pure-Rust `SymphoniaFileSource` reporting real OS `byte_len()`, extension hints, native `f32` sample output, accurate `total_duration()`, and overflow-safe `try_seek()`.
  - Changed `[profile.release]` from `panic = "abort"` to `panic = "unwind"` and wrapped every `zuno-audio` thread engine call in `std::panic::catch_unwind` so a malformed track or third-party decoder error can never kill the audio thread or crash Zuno.
  - Reordered `RodioEngine::load_and_play` to open and decode the incoming track before stopping/fading out the active sink, and skipped silent crossfade-outs when switching rapidly during a fade-in.
- **Rapid Double-Click / UI Freeze / Mutex Poison Hardening (`crates/zuno-audio/src/service.rs`, `crates/zuno-audio/src/radio.rs`, `src-tauri/src/lib.rs`, `src-tauri/src/mpris.rs`, `src-tauri/src/cover_cache.rs`, `crates/zuno-core/src/settings.rs`)**:
  - Added atomic `load_gen` coalescing in `ZunoService` so rapid double-clicks / Next taps skip decoding superseded queued tracks cleanly.
  - Converted `zuno_ipc`, `zuno_radio_disconnect`, `zuno_radio_stop`, `zuno_fm_stop`, and radio store commands to `async fn` via `spawn_blocking`, and offloaded Linux MPRIS2 D-Bus and system tray actions off the GTK/GLib Main Loop so playback I/O never stalls the UI.
  - Persisted `last_played_ids` without bumping `settings.revision` on every track change (eliminating redundant frontend settings re-hydration races on every skip).
  - Replaced `.lock().unwrap()` across `service.rs`, `radio.rs`, `mpris.rs`, and `cover_cache.rs` with poison-safe locking, and sanitized embedded cover art MIME headers so malformed metadata can never panic the cover server.
- **Android Native Service Race Conditions & Artwork Memory Safety (`scripts/patch-android-project.py`)**:
  - Serialized `ZunoMediaService` localhost bridge calls on a dedicated single-thread executor (`controlExecutor`) instead of spawning unbounded concurrent threads on rapid notification/widget double-taps.
  - Added `radioGeneration` stale-callback guards in `startNativeRadioPlayer` so rapidly switching Online FM stations cannot let a dying `MediaPlayer` terminate the newly connected station.
  - Downsampled decoded album artwork to `<= 256px` (`decodeSampledBitmap`) to prevent Android `OutOfMemoryError` and Binder `TransactionTooLargeException` on lockscreen/widget updates.
- **Frontend Double-Click Sequencing, Error Surfacing & Recovery (`src/App.tsx`, `src/components/ErrorBoundary.tsx`, `src/main.tsx`)**:
  - Added monotonic `playbackSeqRef` request sequencing across all playback actions and the 350ms status poller so out-of-order responses never overwrite newer playback state.
  - Guarded `selectOrToggleTrack` against accidental double-clicks on a just-started track row (`380ms` debounce) so double-clicking a song starts it cleanly instead of immediately pausing or double-queuing.
  - Fixed `handleUndoAutoNext` in native audio mode (`zunoApi.jumpQueue`), added missing `desktopNative` dependency in `startOnlineRadioStream`, surfaced track load errors via toast notifications, and wrapped the root app in a Pure OLED `ErrorBoundary`.

## [0.0.31] — 2026-11-27

Fixed Android in-place APK upgrades ("App not installed"), introduced a minimal touch-first mobile Customize experience, and synced all 41 live appearance settings as Zuno's defaults.

### Fixed
- **Android In-Place App Upgrades (`.github/workflows/release.yml`, `scripts/patch-android-project.py`, `src/components/UpdateDialog.tsx`)**:
  - Configured a permanent Android release signing keystore in GitHub Actions secrets (`ANDROID_KEYSTORE_BASE64`, enforced on tagged releases) so every future release shares a consistent signing certificate and upgrades in place without showing "App not installed".
  - Enforced strictly monotonic Android `versionCode` in `tauri.properties` from `tauri.conf.json` (`major * 1,000,000 + minor * 1,000 + patch`) and verified APK signing certs & version metadata in CI.
  - Added Android 8+ `canRequestPackageInstalls()` check with automatic `ACTION_MANAGE_UNKNOWN_APP_SOURCES` prompt and automatic installer resume on `onResume()`, plus `ClipData` URI permission propagation for OEM installers.

### Added
- **Minimal Mobile-First Customize UI (`src/components/MobileCustomizeView.tsx`, `src/pages/CustomizePage.tsx`)**:
  - Replaced the cramped desktop Studio layout on screens `< 1024px` with a minimal Pure OLED mobile hub featuring an instant Dark/Light toggle, a compact 4×2 all-8-themes swatch grid, a 1-row accent dot strip, and clean grouped drill-down screens (`Colors & Palette`, `Typography & Fonts`, `Surfaces & Layout`, `Icon Pack`, `Visualizer`, `Playback & Scrubber`, `Audio Crossfade`, `Scroll & Transitions`).
  - Removed desktop-only sections (`Window Corners`, `Top Titlebar`, `Desktop Navigation`, `Display Zoom`) from mobile screens while preserving the full Appearance Studio on desktop.

### Changed
- **Default Theme & Appearance (`src/lib/appearance.ts`, `crates/zuno-core/src/settings.rs`, `src/App.tsx`, `src/pages/CustomizePage.tsx`)**:
  - Synced all appearance defaults to match the active Pure OLED configuration (`playingStyle: "equalizer"`, `uiZoom: 120`, Pure OLED `#000000`, Obel Mono UI/mono font, Skiper 99 icons, Wave Bars spectrum visualizer, Solid scrubber, Blur Reveal scroll, and 3s crossfade).

## [0.0.30] — 2026-11-27

Enabled uninterrupted background & screen-off playback on Android and Desktop, plus a native Pure OLED Android Home Screen & Lock Screen widget.

### Added
- **Android Home Screen & Lock Screen App Widget (`scripts/patch-android-project.py`)**:
  - Added `ZunoAppWidgetProvider.kt` and Pure OLED widget layout/drawables (`zuno_widget.xml`, `zuno_widget_info.xml` with `android:widgetCategory="home_screen|keyguard"`) displaying live album artwork, song/FM metadata, and Previous / Play-Pause / Next buttons directly on the Android Home Screen and Lock Screen.
- **Pure-Rust Android Loopback Media Bridge (`src-tauri/src/android_bridge.rs`, `src-tauri/src/lib.rs`)**:
  - Added an authenticated `127.0.0.1` loopback bridge inside `libzuno_lib.so` so `ZunoMediaService` and `ZunoAppWidgetProvider` can read playback status, fetch embedded album art, and execute Play / Pause / Next / Previous / Seek directly against Rust `ZunoService` even when the phone screen is off and Android WebView JavaScript is frozen.
- **Desktop Screen-Off Background Playback (`src-tauri/src/mpris.rs`, `crates/zuno-audio/src/service.rs`)**:
  - Added a systemd-logind `"sleep"` inhibitor while audio is playing on Linux so the screen can turn off and lock (displaying the MPRIS2 Lock Screen media widget) without suspending the machine or interrupting music, and emitted immediate auto-advance callbacks when tracks finish in the background.

### Fixed
- **Android Background & Screen-Off Music Playback (`scripts/patch-android-project.py`, `src/App.tsx`, `src/lib/zunoApi.ts`)**:
  - Upgraded `ZunoMediaService.kt` with `PowerManager.PARTIAL_WAKE_LOCK`, `WifiManager.WifiLock` (for Online FM streams), `AudioManager` media `AudioFocusRequest` (with auto-pause/resume across phone calls), headphone-unplug (`ACTION_AUDIO_BECOMING_NOISY`) pause, `CATEGORY_TRANSPORT` + `VISIBILITY_PUBLIC` lockscreen media notification, native `MediaPlayer` background streaming for Online FM Radio, and automatic background Rust status polling for auto-next track updates.
  - Updated `MainActivity.kt` so pressing Back while playing moves Zuno cleanly to the background (`moveTaskToBack(true)`) instead of killing playback, and immediately refreshes the notification banner when `POST_NOTIFICATIONS` is granted.

## [0.0.29] — 2026-11-27

Locked mobile viewport layout to eliminate horizontal page drift, added Android's native top notification media player banner, and set **Pure OLED + Obel Mono + Skiper 99** as Zuno's default theme.

### Added
- **Android Top Notification Media Player (`scripts/patch-android-project.py`, `src/App.tsx`, `src/lib/zunoApi.ts`)**:
  - Added `ZunoMediaService.kt` implementing Android's native `MediaSession` + `Notification.MediaStyle` foreground `mediaPlayback` service (`FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `POST_NOTIFICATIONS`).
  - Displays the currently playing song or FM radio station with album art, interactive progress scrubber, and Previous / Play-Pause / Next controls directly in Android's top notification shade, Quick Settings media card, and lock screen while keeping background playback alive.

### Fixed
- **Mobile Native-App Viewport & Width Lock (`index.html`, `src/index.css`, `src/components/CompactScrollArea.tsx`, `src/components/MobileDock.tsx`, `src/pages/HomePage.tsx`, `src/pages/CustomizePage.tsx`, `src/lib/zunoApi.ts`, `scripts/patch-android-project.py`)**:
  - Locked `html`/`body`/`#root` and `CompactScrollArea` with `overflow-x-hidden`, `overscroll-behavior: none`, `touch-pan-y`, and `maximum-scale=1.0, user-scalable=no`, disabled WebView overscroll/zoom (`OVER_SCROLL_NEVER`, `setSupportZoom(false)`, `useWideViewPort = false`), suppressed desktop hover tooltips on touch screens so right-edge tooltips cannot widen `scrollWidth`, disabled CSS `zoom` on mobile WebViews, and added safe-area top/bottom padding to `CustomizePage`.

### Changed
- **Default Theme & Appearance (`src/lib/appearance.ts`, `crates/zuno-core/src/settings.rs`, `src/index.css`, `index.html`, `public/manifest.webmanifest`)**:
  - Set **Pure OLED** (`#000000`), **Obel Mono** UI & monospace font, **Skiper 99** animated icons, **Blur Reveal** scroll, **Solid** scrubber knob, **Wave-Bars Spectrum** visualizer, **3s** crossfade, and hidden scroll progress indicator as Zuno's out-of-the-box defaults.

## [0.0.28] — 2026-11-27

Fixed the Android app launcher icon and added full mobile update detection, a visible navbar Update button, and 1-tap native Android APK updates.

### Fixed
- **Android Launcher & Adaptive App Icons (`src-tauri/icons/android/`, `scripts/patch-android-project.py`)**:
  - Replaced Tauri's default placeholder Android launcher icons with Zuno's glossy obsidian + crisp white musical note across all densities (`mipmap-mdpi` through `mipmap-xxxhdpi`, square + round), Android 8.0+ adaptive vector icons (`mipmap-anydpi-v26` + `drawable/ic_launcher_{background,foreground}.xml`), and Android 13+ Material You monochrome themed icons (`ic_launcher_monochrome.xml`).
- **Android Update Checking, Mobile Update Button & 1-Tap APK Installer (`scripts/patch-android-project.py`, `src/lib/zunoApi.ts`, `src/components/MobileNavbar.tsx`, `src/components/UpdateDialog.tsx`, `src/components/ui/dialog.tsx`, `src/App.tsx`)**:
  - Fixed Android update checks silently failing (because Android does not ship a `curl` binary) by adding a native non-blocking `HttpURLConnection` fetch bridge (`window.__ZUNO_ANDROID__.fetchUrlAsync`) reading `latest.json` with GitHub Releases REST API fallback.
  - Added a visible high-contrast **Update** pill button right in `MobileNavbar`, a primary indicator dot on the mobile menu button, and a highlighted **Update available** banner at the top of the mobile menu drawer.
  - Replaced the hidden install action and Linux `curl | bash` fallback on mobile in `UpdateDialog.tsx` with native Android in-app APK download + live progress + SHA-256 verification + `FileProvider` Package Installer launch (`REQUEST_INSTALL_PACKAGES`) and a direct browser download fallback, plus mobile-safe scrolling dialog bounds.

## [0.0.27] — 2026-11-27

Fixed the Android mobile top navbar overlapping the system status / notification bar and camera cutout under edge-to-edge mode.

### Fixed
- **Android Safe-Area Insets & Status Bar Sync (`scripts/patch-android-project.py`, `src/index.css`, `src/App.tsx`, `src/components/MobileNavbar.tsx`, `src/components/MobileDock.tsx`, `src/components/NowPlayingPanel.tsx`, `src/components/SearchOverlay.tsx`)**:
  - Added a native Android `WindowInsetsCompat` (`systemBars() | displayCutout()`) listener and `window.__ZUNO_ANDROID__` bridge in `MainActivity.kt` with Android `status_bar_height` fallback so `--zuno-inset-{top,bottom,left,right}` CSS custom properties are populated reliably even when Android WebView reports `env(safe-area-inset-top)` as `0px`.
  - Synced Android system status & navigation bar icon contrast (`WindowInsetsControllerCompat.isAppearanceLightStatusBars` / `isAppearanceLightNavigationBars`) automatically with Zuno's Dark and Light theme modes, and gated `zuno-tauri-window` transparent root edges to desktop only.
  - Added `--zuno-safe-top` (+ 4px breathing room) to `MobileNavbar` and its slide-over Menu drawer header, and wired `--zuno-safe-top` / `--zuno-safe-bottom` across `NowPlayingPanel`, `SearchOverlay`, and `MobileDock`.

## [0.0.26] — 2026-11-27

Fixed the in-app self-updater **Restart Zuno Now** button failing to relaunch after installing a new version.

### Fixed
- **Self-Updater Relaunch Path & Handoff (`src-tauri/src/updater.rs`, `src-tauri/src/lib.rs`, `src/components/UpdateDialog.tsx`)**:
  - Fixed `spawn_relaunched_app` failing on Linux with `No such file or directory` because `std::env::current_exe()` (`/proc/self/exe`) resolves to `.../zuno.old (deleted)` after `atomic_swap_binary` replaces and unlinks the running binary (and could point to `.old` on Windows/macOS).
  - Stored the exact `installed_path` returned by `install_update()` in `AppState::updated_exe_path`, added `sanitize_exe_path()` / `resolve_current_exe_path()` stripping `" (deleted)"` and `".old"` suffixes, and added unit tests covering atomic swap + deleted-path relaunch.
  - Stopped playback, unlinked the old Unix IPC socket before spawning, hid the old window immediately, and passed `ZUNO_RELAUNCH_WAIT_MS=350` so the newly launched process acquires D-Bus MPRIS2, system tray, audio output, `zuno.sock`, and cleans up `.old` binaries with zero race conditions.
  - Replaced silent `.catch(() => {})` on **Restart Zuno Now** in `UpdateDialog.tsx` with a spinning **Restarting…** state and visible error feedback if relaunch ever fails.

## [0.0.25] — 2026-11-26

Added native **Android APK** (`zuno-android-arm64.apk`) support and automated signed APK publishing alongside Linux, macOS, and Windows in GitHub Releases.

### Added
- **Tauri v2 Android Support (`src-tauri/src/lib.rs`, `src-tauri/src/main.rs`, `src-tauri/Cargo.toml`, `src-tauri/capabilities/desktop.json`)**:
  - Refactored `src-tauri` into a `zuno_lib` (`staticlib` + `cdylib` + `rlib`) library with `#[cfg_attr(mobile, tauri::mobile_entry_point)] pub fn run()`, gating desktop-only tray, window controls, and Unix IPC cleanly under `#[cfg(desktop)]`.
  - Resolved Android writable app storage via `app.path().app_data_dir()` and automatically linked readable shared storage music folders (`/storage/emulated/0/zuno/songs`, `/storage/emulated/0/Music`, `/storage/emulated/0/Download`) once audio permission is granted.
  - Added Android target recognition (`android-arm64`) and APK download manifest wiring in `src-tauri/src/updater.rs`.
- **Android Runtime Permissions & Automated APK Release Pipeline (`scripts/patch-android-project.py`, `.github/workflows/release.yml`)**:
  - Added `scripts/patch-android-project.py` to configure `READ_MEDIA_AUDIO`, `READ_EXTERNAL_STORAGE` (API ≤32), `INTERNET`, `WAKE_LOCK`, cleartext/mixed-content WebView playback for HTTP Online FM streams, and automatic runtime audio permission prompt with immediate `zuno:android-permission-granted` library rescan.
  - Added `build-android` CI job (`ubuntu-latest` + Java 17 + Android SDK/NDK 26.1 + `aarch64-linux-android` + `zipalign` + `apksigner`) publishing a signed, verified `zuno-android-arm64.apk` and SHA-256 entry in `latest.json` and `SHA256SUMS.txt`.

### Fixed
- **Android & Windows Album Cover URLs and Mobile Window Chrome (`src/lib/zunoApi.ts`, `src-tauri/src/cover_cache.rs`, `src/components/WindowTitlebar.tsx`, `src/App.tsx`)**:
  - Updated `zunoApi.coverUrl()` to resolve `http://zuno.localhost/cover/...` / `https://zuno.localhost/cover/...` on Android and Windows WebViews (keeping `zuno://localhost/cover/...` on Linux/macOS) and added `Access-Control-Allow-Origin: *` to custom protocol responses.
  - Separated `isDesktopTauriRuntime()` from `isTauriRuntime()` so Android keeps pure-Rust audio, 10-band EQ, and FFT visualizers while never rendering desktop window chrome, resize handles, or rounded desktop window frames.

## [0.0.24] — 2026-11-26

Fixed cross-platform GitHub Release publishing (Linux, macOS Apple Silicon & Intel, Windows) and overhauled the `install.sh` and `install.ps1` CLI installers so animations, progress bars, terminal compatibility, and version resolution work reliably on every device.

### Fixed
- **GitHub Releases CI Pipeline (`.github/workflows/release.yml`, `src-tauri/icons/icon.ico`, `src-tauri/icons/icon.icns`, `src-tauri/tauri.conf.json`)**:
  - Generated multi-resolution Windows `icon.ico` (16–256px) and Apple `icon.icns` (16–512px) from the glossy Zuno app icon, fixing `tauri-build` failures on Windows (`icon.ico not found`).
  - Migrated retired `macos-14` GitHub Actions runners to `macos-15` with `MACOSX_DEPLOYMENT_TARGET=11.0`, fixing immediate macOS release workflow failures that previously prevented GitHub Releases from publishing (`no releases found`).
  - Made the `publish` job resilient with safe `nullglob` asset collection and bundled `zuno.icns` / `zuno.ico` into release archives.
  - Cleaned up non-Linux Rust compiler warnings in `crates/zuno-audio/src/radio.rs`, `src-tauri/src/main.rs`, and `Cargo.toml`.
- **Linux & macOS Installer (`install.sh`)**:
  - Fixed corrupted download progress bar on GNU Linux caused by `tr ' ' '█'` / `tr ' ' '░'` mangling multibyte UTF-8 characters into raw `0xe2` bytes; replaced with a zero-fork pure-bash `repeat_char` helper.
  - Replaced background subshell spinners and per-tick `wc -c` / `awk` forks with foreground-driven ~13 FPS equalizer animations, O(1) `stat` byte polling, pure-bash MB formatting, `\033[K` line clearing, and portable fractional sleep fallback (BusyBox/BSD/non-C locales).
  - Switched from hardcoded bright-white ANSI codes (invisible on light terminals like default macOS Terminal.app) to terminal-adaptive bold/dim/inverse ANSI styling, with automatic pure-ASCII fallback on non-UTF-8 locales and a POSIX `sh` guard that auto-reexecs `bash`.
  - Added automatic fallback from `latest.json` to the GitHub Releases REST API (`/releases/latest`) with clear actionable diagnostics (404 / rate limit / missing target architecture) and included `radio.json` + `settings.json` in automatic pre-install backups.
- **Windows PowerShell Installer (`install.ps1`)**:
  - Rewrote `install.ps1` as pure 7-bit ASCII (no UTF-8 BOM, runtime `[char]0x...` glyphs) so `irm ... | iex` renders crisp animations without mojibake on both Windows PowerShell 5.1 and PowerShell 7+.
  - Replaced `Start-Job` downloads (slow startup and frozen progress in PowerShell 5.1) with in-process streaming `HttpWebRequest` (`BeginRead` / `EndRead`) for smooth real-time equalizer and progress bar animation, plus GitHub Releases API fallback, `radio.json`/`settings.json` backup, and Start Menu `.ico` wiring.

## [0.0.23] — 2026-11-26

Full human-parity Model Context Protocol (MCP) control (**63 tools & 9 resources**) with live two-way GUI sync across every Zuno feature, setting, equalizer preset, FM radio control, navigation view, and desktop window action.

### Added
- **Full-Control MCP Server (`crates/zuno-mcp/src/mcp.rs`, `crates/zuno-core/src/ipc.rs`)**: Expanded `zuno-mcp` from 23 to **63 tools** and **9 resources** (`zuno://now-playing`, `zuno://queue`, `zuno://library`, `zuno://playlists`, `zuno://settings`, `zuno://equalizer`, `zuno://radio`, `zuno://sources`, `zuno://last-played`), exposing:
  - **Audio, Queue & Library**: `toggle_pause`, `get_crossfade`, `set_crossfade`, `get_audio_levels` (live 24-band FFT), `queue_set`, `queue_jump`, `list_songs` sorting, `delete_song` (with `confirm: true` guard), `list_sources`, `add_source`, `remove_source`, `toggle_favorite`, `get_last_played`, `clear_last_played`.
  - **10-Band Studio Equalizer**: `get_equalizer`, `set_equalizer`, `apply_eq_preset` (all 16 built-in presets + custom presets), `save_eq_preset`, `delete_eq_preset`, `reset_equalizer`.
  - **Online & Offline FM Radio**: `radio_status`, `radio_discover`, `radio_resolve_url`, `radio_play_online`, `radio_disconnect`, `radio_reconnect`, `radio_stop`, `fm_hardware_status`, `fm_tune`, `fm_stop`, `radio_get_store`, `radio_manage_bookmarks`.
  - **Customize Studio, Zoom, Navigation, Window & Maintenance**: `get_settings` (with full valid option catalog), `update_settings`, `reset_settings`, `set_zoom`, `navigate` (any page, playlist, Customize section, or search/folders/update overlay), `window_control` (show, minimize, maximize, fullscreen, close to tray, zoom, quit, status), `get_app_info`, `check_update`, `backup_data`.
- **Portable Live-Synced Settings Store (`crates/zuno-core/src/settings.rs`, `src/App.tsx`, `src/lib/zunoApi.ts`, `src/pages/CustomizePage.tsx`)**: Added atomic `~/zuno/.zuno/settings.json` with monotonic revision sync, automatic first-run migration from `localStorage`, and live bidirectional updates between the React GUI and connected MCP agents.
- **Shared Audio & Radio Engine (`crates/zuno-audio/src/radio.rs`, `crates/zuno-audio/src/service.rs`, `crates/zuno-audio/src/ipc_unix.rs`, `src-tauri/src/main.rs`)**: Moved the native Online/Offline FM engine into `zuno-audio` and wired live Tauri main-thread-safe IPC dispatch (`spawn_unix_ipc_server_with_handler`, `zuno_sync_poll`, `zuno:sync`).

### Fixed
- **Online FM Handshake & IPC Reliability (`crates/zuno-audio/src/radio.rs`, `crates/zuno-audio/src/service.rs`, `crates/zuno-audio/src/ipc_unix.rs`)**: Added `pause_local_playback()` so starting Online FM never self-cancels via FM-aware `Pause`, added a 10-second handshake watchdog + `ffmpeg` socket timeout flags so dead radio links fail fast, and prevented `try_send_unix_ipc` from silently spawning a duplicate headless engine when a live GUI socket times out.

## [0.0.22] — 2026-11-26

Unified single OS media notification across local songs, Online FM, and Offline FM via native Rust Online FM streaming, plus a new glossy musical-note app icon with the classic four-bar icon promoted to default music fallback artwork.

### Fixed
- **Duplicate OS Media Notification for FM Radio (`src-tauri/src/radio.rs`, `src-tauri/src/mpris.rs`, `src-tauri/src/main.rs`, `src/lib/zunoApi.ts`, `src/App.tsx`)**:
  - Routed desktop Online FM streaming natively through Rust (`RadioPlaybackManager` decoding HTTP/HLS/PLS/M3U streams via `ffmpeg` or `gst-launch-1.0` into `ZunoService::play_pcm_stream`), eliminating the WebView `<audio>` path that caused WebKitGTK to spawn a duplicate generic `zuno` MPRIS2 card.
  - Unified `org.mpris.MediaPlayer2.zuno`, System Tray controls, and browser `navigator.mediaSession` so a single `Zuno` media card reflects whichever source is active (local song, Online FM, or Offline FM) with Play/Pause/Disconnect/Reconnect and Next/Previous station or track controls.
  - Enabled real Rust 10-band EQ, 1024-pt FFT spectrum visualizers, and close-to-tray background playback for Online FM streams.

### Changed
- **New Glossy App Icon (`src-tauri/icons/icon.png`, `public/icon-512.png`, `public/icon-192.png`, `public/zuno-logo.svg`, `src/components/ZunoLogo.tsx`, `index.html`, `public/manifest.webmanifest`, `scripts/install-linux.sh`, `install.sh`, `README.md`)**: Replaced the app icon across Tauri window/bundle/tray, in-app navigation chrome, web favicons/PWA manifests, and Linux `hicolor` desktop installers with the glossy black squircle musical-note icon.
- **Classic Four-Bar Icon as Default Music Thumbnail (`src/components/ArtworkTile.tsx`, `src-tauri/icons/default-music-cover.png`, `public/default-music-cover.{png,svg}`, `src-tauri/src/mpris.rs`, `src/App.tsx`)**: Preserved the previous four stepped acoustic bars icon as the default fallback cover art for songs without embedded thumbnails across track lists, search results, queue items, mobile mini-player, Linux MPRIS2 notifications, and browser MediaSession.

## [0.0.21] — 2026-11-26

Full-stack codebase audit, algorithmic upgrades, bug/safety fixes, and structural cleanup across all Rust crates, Tauri backend, build scripts, and React frontend (zero new dependencies).

### Fixed
- **Backup & Persistence Bugs (`src/App.tsx`, `crates/zuno-core/src/library.rs`, `crates/zuno-core/src/playlist.rs`, `crates/zuno-core/src/config.rs`)**: Fixed UI backup key mismatch (`'zuno:eq'` → `EQ_STORAGE_KEY` + `APPEARANCE_STORAGE_KEY` + `CUSTOM_FONT_STORAGE_KEY`), persisted modified playlists before `rescan()` on song deletion, preserved `.m3u` vs `.m3u8` extensions, fixed UTF-8 BOM/trim ordering, added PID+sequence-unique `atomic_write`, and blocked Windows drive-letter path traversal on Unix.
- **Polling, Race Conditions & Audio Fixes (`src/App.tsx`, `src/pages/RadioPage.tsx`, `src/pages/EqualizerPage.tsx`, `src/components/UpdateDialog.tsx`, `src/components/WindowTitlebar.tsx`)**: Added cancellation/sequence guards on native status polling, song search, Radio Browser discovery, and update progress polling; restored browser fade-out volume after seeking back; enabled live FFT spectrum polling in native Tauri desktop mode on the Equalizer page; synced titlebar maximize state on double-click; and fixed `#000` color parsing in `src/lib/color.ts`.
- **Radio, Updater, Cover Cache & Build Script Fixes (`src-tauri/src/radio.rs`, `src-tauri/src/updater.rs`, `src-tauri/src/cover_cache.rs`, `scripts/zuno-build.sh`)**: Fixed `.m3u` URLs with `?key=value` query parameters, final-redirect-only ICY header parsing, `localhost`/IPv6 URL validation, Windows PowerShell single-quote escaping, SemVer 2.0 prerelease ordering, RAII temp-dir cleanup, magic-byte cover MIME sniffing, and `zuno-build.sh` sweep/test coverage (`cargo test --workspace`).

### Improved
- **Algorithmic & DSP Upgrades (`crates/zuno-core`, `crates/zuno-audio`, `src-tauri/src/cover_cache.rs`, `src-tauri/src/radio.rs`)**:
  - Upgraded search to Gotoh / Smith-Waterman O(M·N) affine-gap DP fuzzy subsequence scoring with bounded Damerau-Levenshtein typo tolerance (`search.rs`).
  - Upgraded EQ & FFT spectrum DSP with sample-rate-normalized ramps/smoothing, unity-band bitmask bypass, 50% overlap Hann STFT, precomputed FFT twiddle/bit-reversal tables, monotonic clock, and lock-free `AtomicU64` playback position (`eq.rs`, `spectrum.rs`, `service.rs`).
  - Replaced random cache eviction & linear scans with deterministic LRU + singleflight dedup + discrete size buckets (`cover_cache.rs`), unbiased rejection-sampled Fisher-Yates & `Vec::splice` (`queue.rs`), O(1) indexed playlist self-healing (`playlist.rs`), and concurrent Radio Browser mirror racing (`radio.rs`).
- **Frontend Performance & Shared Architecture (`src/lib/color.ts`, `src/lib/format.ts`, `src/lib/radioUrl.ts`, `src/components/NowPlayingVisualizer.tsx`, `src/App.tsx`, `src/pages/CustomizePage.tsx`)**:
  - Eliminated fragile regexes & duplicated helpers via WCAG 2.1 color math (`color.ts`), WHATWG `URL` radio stream parsing (`radioUrl.ts`), `Intl.Collator` sorting (`sortTracks.ts`), Vite `__ZUNO_VERSION__` injection, and shared `format.ts` utilities.
  - Optimized Now Playing visualizer (`dt`-scaled peak fall, 2 shared vertical gradients instead of 128/frame, LUTs), eliminated 3–4×/sec global `keydown` listener churn via `positionRef`, moved `PulseBarsLoader` keyframes into static `index.css`, replaced duplicated UI blocks with shared `<FontSlotPanel>` and `<DisplayZoomControls>`, and switched hot membership/frequency checks to `Map`/`Set`.

## [0.0.20] — 2026-11-25

Chrome-style Display Zoom (50% – 200%) in Customize Studio with native Tauri v2 full-page WebView scaling and keyboard/wheel shortcuts.

### Added
- **Native Full-Page Display Zoom (`src-tauri/src/main.rs`, `src/lib/zunoApi.ts`, `src/lib/appearance.ts`)**: Added `window_set_zoom` calling Tauri v2 `WebviewWindow::set_zoom(factor)` across Linux (WebKitGTK), macOS (WKWebView), and Windows (WebView2) with automatic CSS `zoom` fallback in web mode, persisted cleanly as `uiZoom` (`50% – 200%`, default `100%`).
- **Customize Studio Zoom Controls & Live Shortcuts (`src/pages/CustomizePage.tsx`, `src/App.tsx`)**: Added a dedicated **Display Zoom** page under **Window, Chrome & Nav** plus an inline zoom control inside **Layout & Geometry** featuring `−` / `+` (`10%` steps), smooth `50%–200%` slider, Chrome-style presets (`75%`, `80%`, `90%`, `100%`, `110%`, `125%`, `150%`, `175%`, `200%`), **Reset 100%**, and live `Ctrl +` / `Ctrl −` / `Ctrl 0` / `Ctrl + Scroll` shortcuts.

## [0.0.19] — 2026-11-25

FM Radio playing animation contrast fix, Connect/Reconnect/Disconnect live controls, and unified mobile + desktop Now Playing layout.

### Fixed
- **FM Playing Animation Contrast (`src/pages/RadioPage.tsx`)**: Fixed invisible white-on-white pulse bars inside active FM station circles by rendering `Loader2` and `.zuno-eq-bar` with high-contrast `currentColor` alongside the active pulse ring (`animate-btn-pulse`) and live bars in the FM header pill and player dock.

### Improved
- **FM Connect / Reconnect & Disconnect Controls (`src/pages/RadioPage.tsx`, `src/components/DesktopPlayerBar.tsx`, `src/components/MobileDock.tsx`, `src/components/NowPlayingPanel.tsx`, `src/App.tsx`)**: Replaced Play/Pause controls on live FM radio playback with dedicated **Connect / Reconnect** (cleanly re-buffering online streams or re-tuning offline FM) and **Disconnect** controls across station rows, header status pill, desktop player bar, mobile dock, and full-screen Now Playing.
- **Unified Mobile & Desktop Now Playing Stage (`src/components/NowPlayingPanel.tsx`)**: Moved the scrubber & split timestamp into the bottom dock above transport controls on mobile screens as well, lowered the track title & artist, expanded the Now Playing visualizer across the full mobile stage, and replaced the mobile `"Swipe up for queue & playlists"` text label with a clean icon-only up arrow.

## [0.0.18] — 2026-11-25

Offline FM (hardware signal) and Online FM (curated stable streams, custom link pasting, global station discovery, and unified signal/link bookmarking).

### Added
- **Online FM Player & 127 Curated Stable Stations (`src/lib/radioStations.ts`, `src/pages/RadioPage.tsx`, `src/App.tsx`)**:
  - Built-in directory of **127** permanent public/community stations across 10 categories (SomaFM, Radio France / FIP, Radio Paradise, SRG Swiss Radio, KEXP, KCRW, WFMU, Jazz24, WBGO, WQXR, NPR, NTS, Nightride FM, Rainwave, UK/EU FM, 1.FM, and Indian AIR/Desi streams) with instant search and category filters.
  - **Paste Link** workflow supporting `.mp3`, `.aac`, `.ogg`, `.m3u8` (HLS), and `.m3u`/`.pls` playlist URLs with automatic stream extraction, ICY metadata probing (`icy-name`, `icy-genre`, `icy-br`), Test Play, and permanent saving.
- **Global Station Discovery (`src-tauri/src/radio.rs`, `src/lib/radioStore.ts`)**:
  - Live search across **45,000+** free public radio stations via Radio Browser's open directory (multi-mirror failover, zero API key, zero extra Rust crates) with quick regional/language/genre presets (India FM, Malayalam, Tamil, Hindi, Lo-Fi, Jazz, Synthwave, Classical, Indie, News, UK, USA, Japan) and 1-click **Save & Mark**.
- **Offline FM Signal Tuner & Hardware Audio Pipeline (`src-tauri/src/radio.rs`, `crates/zuno-audio/src/engine.rs`, `crates/zuno-audio/src/service.rs`)**:
  - Tactile analog FM frequency dial (`Global 87.5–108.0`, `Americas 87.9–107.9`, `Japan 76.0–95.0 MHz`) with drag/keyboard tuning, precision `±0.1 / ±1.0 MHz` steps, and marked signal pins along the scale.
  - Auto-detects real offline FM receiver hardware (**RTL-SDR USB** via `rtl_fm` streamed live into Zuno's Rodio output + 10-band Rust EQ + 1024-pt FFT visualizer, and Linux **V4L2 `/dev/radio*`** tuners), with honest setup guidance and full offline frequency logging/bookmarking even without hardware attached.
- **Unified Marked Stations & Backup Support (`crates/zuno-core/src/config.rs`, `src-tauri/src/updater.rs`, `DesktopSidebar.tsx`, `FloatingNavigation.tsx`, `MobileDock.tsx`, `MobileNavbar.tsx`, `DesktopPlayerBar.tsx`, `NowPlayingPanel.tsx`, `ZunoIcon.tsx`)**:
  - Dedicated **Marked** tab unifying marked **Offline Signals (`SIGNAL · MHz`)** and **Online Links (`ONLINE LINK`)**, persisted atomically to `~/zuno/.zuno/radio.json` and automatically backed up during self-updates.
  - Integrated FM Radio across all desktop/mobile nav styles, live dock & full-screen Now Playing indicators, prev/next station stepping, heart-to-mark syncing, and automatic mutual exclusion with local songs.

## [0.0.17] — 2026-11-25

Desktop Now Playing stage refresh with bottom-dock scrubber & split timestamp above transport controls, anchored lower track title, and large responsive desktop visualizers.

### Improved
- **Desktop Now Playing Bottom Dock (`src/components/NowPlayingPanel.tsx`, `src/components/Scrubber.tsx`)**: Moved the playback scrubber and centered split timestamp (`elapsed | total`) into the contrasting bottom dock directly above the Previous / Play-Pause / Next controls on desktop (`>= 768px`), with a new `tone` contrast mode (`surface` / `inverted`) keeping all 7 scrubber styles crisp across dark and light themes while preserving the mobile stage layout.
- **Lowered Track Title & Large Responsive Visualizer (`src/components/NowPlayingPanel.tsx`, `src/components/NowPlayingVisualizer.tsx`)**: Anchored the song title and artist at the bottom of the upper curved stage on desktop so the visualizer expands responsively across the full main stage (`flex-1`, up to `1160×600` with resize-loop protection), and upgraded canvas detail for large viewports (up to 64 wave bars, 96-point Fourier orb shells, 160-step harmonic ribbons, 64 radial bass rays, and wider ambient halo clouds).

## [0.0.16] — 2026-11-25

Fixed automatic next-track playback (both ordered and shuffled) and true random starting track selection in shuffle mode.

### Fixed
- **Auto-Advance Timeout Starvation (`crates/zuno-audio/src/service.rs`)**: Replaced relative `rx.recv_timeout(250ms)` (which was continually reset by concurrent 350ms UI + 350ms MPRIS `GetPosition` status polls, starving `engine.is_finished()` and crossfade ticks) with an absolute wall-clock `next_tick` deadline (`200ms` playing / `25ms` fading). Persists `state.json` on automatic advances, skips unreadable tracks cleanly, and adds a 20ms-polling regression test for both ordered and shuffled auto-advance.
- **Shuffle Queue Start & Cycle Re-Shuffle (`crates/zuno-core/src/queue.rs`, `src/App.tsx`)**: Clicking **Shuffle** or **Play all** with Shuffle enabled now starts on a random track (`start_id: null`) instead of pinning song #1 first, and re-shuffles without repeating the last track when `Repeat: All` wraps around.

## [0.0.15] — 2026-11-25

Automated cross-platform GitHub Releases (Linux, macOS, Windows), Zuno-themed animated single-binary CLI installers (`install.sh` + `install.ps1`), and an in-app self-updater with notification dialog and automatic zero-copy data backup.

### Added
- **Automated Cross-Platform GitHub Releases (`.github/workflows/release.yml`, `crates/zuno-audio/src/ipc_unix.rs`, `src-tauri/src/main.rs`)**:
  - Builds and publishes single-binary archives for **Linux (`x86_64`)**, **macOS (`aarch64` & `x86_64`)**, and **Windows (`x86_64`)** on every `v*` tag (plus manual `workflow_dispatch`), alongside `SHA256SUMS.txt` and a machine-readable `latest.json` update manifest.
  - Added cross-platform non-Unix IPC stubs (`ipc_unix.rs`) and native macOS (`osascript`) & Windows (`FolderBrowserDialog`) folder pickers.
- **Zuno-Themed Cross-Platform CLI Installers (`install.sh`, `install.ps1`)**:
  - One-line single-binary install for Linux & macOS (`curl -fsSL .../install.sh | bash`) and Windows PowerShell (`irm .../install.ps1 | iex`).
  - Minimalist B&W Zuno terminal theme with animated equalizer-bar spinner, live progress bar, SHA-256 verification, automatic zero-copy backup of existing playlists/settings before upgrading, OS launcher integration (`.desktop`, `~/Applications/Zuno.app`, Windows Start Menu shortcut + `PATH`), `NO_COLOR`/non-TTY fallback, and `--version` / `--uninstall` flags.
- **In-App Self-Updater & Automatic Data Backup (`src-tauri/src/updater.rs`, `src/components/UpdateDialog.tsx`, `src/lib/zunoApi.ts`, `src/App.tsx`, `DesktopSidebar.tsx`, `FloatingNavigation.tsx`, `MobileNavbar.tsx`)**:
  - Zero-bloat Rust updater using native OS `curl` + pure-Rust FIPS 180-4 SHA-256 verification (keeps binary at ~9.8 MB) and silent background startup checks (zero lag/errors when offline, toggleable for strict air-gapped use).
  - Automatic zero-copy backup snapshot (`~/zuno/.zuno/backups/v<version>-<timestamp>/`) preserving `.m3u8` playlists, linked library sources, playback state, index, and theme/EQ settings (retaining the last 5 backups, never duplicating audio files in `songs/`), plus atomic binary replacement with rollback protection and 1-click **Restart Zuno Now**.
  - Added unit tests for semver comparison, FIPS SHA-256 test vectors, and zero-copy data backups.

## [0.0.14] — 2026-11-25

Fixed Linux MPRIS2 D-Bus notification banner state sync so GNOME/KDE media notifications accurately reflect Playing/Paused status and track metadata in real time.

### Fixed
- **MPRIS2 `PropertiesChanged` GVariant Signature (`src-tauri/src/mpris.rs`)**: Replaced tuple `.to_variant()` (which double-boxed `changed.end()` into `v`, emitting `(svas)` instead of `(sa{sv}as)` and causing GNOME Shell to drop all updates) with `glib::Variant::tuple_from_iter(...)`, explicit `insert_value("Metadata", ...)`, RFC-3986 `glib::filename_to_uri` cover URLs, and a unit test asserting exact D-Bus GVariant signatures.
- **Instant GUI & Tray Notification Sync (`src-tauri/src/main.rs`, `src-tauri/src/mpris.rs`)**: Added `MprisHandle` (`notify_change` / `notify_seeked`) triggered immediately on playback-mutating `zuno_ipc` and system tray commands instead of waiting for the 350ms fallback poll.

## [0.0.13] — 2026-11-25

Smooth zero-dependency UI motion system built on `transitions.dev` tokens, asymmetric open/close polish rules, and community component patterns across all player, studio, dialog, and navigation surfaces (with full `prefers-reduced-motion` support).

### Added
- **Pure-CSS `transitions.dev` Motion System (`src/styles/transitions.css`, `src/index.css`)**: Added the full shared motion token scale (`--duration-*`, `--ease-*`, `--distance-*`, `--scale-*`, `--blur-*`), semantic component variables, GPU-friendly `t-*` recipes, tactile `.t-press` feedback, and mandatory `@media (prefers-reduced-motion: reduce)` guards.
- **Reusable Motion Primitives (`src/components/ui/motion.tsx`)**: Added zero-dependency `TextSwap`, `IconSwap`, `SlidingTabs` (measured sliding active pill with `ResizeObserver` snap-on-mount and multi-row wrap support), `MotionSwitch` (double-bounce overshoot thumb gated on user interaction), `AccordionPanel` / `AccordionChevron` (`grid-template-rows: 0fr ↔ 1fr` + `scaleY(-1)` chevron flip), and `MotionToast`.

### Improved
- **Now Playing & Docks (`src/components/NowPlayingPanel.tsx`, `src/components/DesktopPlayerBar.tsx`, `src/components/MobileDock.tsx`)**: Added blurred vertical `TextSwap` on song title/artist changes (inspired by `Music Player Likes`), `IconSwap` on classic Play/Pause morphing, `SlidingTabs` on the Queue/Playlists sheet switcher, and `.t-page-enter` transitions between sheet tabs.
- **Dialogs, Search, Dropdowns & Tooltips (`src/components/ui/dialog.tsx`, `src/components/SearchOverlay.tsx`, `src/components/ui/dropdown-menu.tsx`, `src/components/ui/tooltip.tsx`)**: Applied asymmetric open/close clocks (`250ms` open / `150ms` close on modals, search overlay, and dropdowns; `150ms` with `80ms` intent delay in / instant `50ms` out on tooltips).
- **Customize Studio, Equalizer & Page Transitions (`src/pages/CustomizePage.tsx`, `src/pages/EqualizerPage.tsx`, `src/App.tsx`, `src/components/AutoNextBanner.tsx`)**: Upgraded all Customize Studio tree branches and Equalizer save drawer to `AccordionPanel`, all segmented controls and EQ category filters to `SlidingTabs`, all toggle rows and EQ master power to `MotionSwitch`, and main page switches & floating toasts to `.t-page-enter` and `MotionToast`.

## [0.0.12] — 2026-11-25

Real-time bass- and frequency-reactive Now Playing Visualizers powered by a pure-Rust lock-free FFT engine (desktop) and Web Audio `AnalyserNode` (web/mobile), with serene paused idle states, fluid responsive scaling, and full Customize Studio controls.

### Added
- **Lock-Free Pure-Rust 1024-pt FFT Spectrum Telemetry (`crates/zuno-audio/src/spectrum.rs`, `eq.rs`, `engine.rs`, `service.rs`, `src-tauri/src/main.rs`, `src/lib/zunoApi.ts`)**: Stack-resident radix-2 Cooley-Tukey FFT publishing 24 log-spaced frequency bands (`35 Hz–15 kHz`) plus `bass`, `mid`, `treble`, and `energy` via `AtomicU32`s and `zuno_audio_levels`, with automatic 650ms idle TTL for 0% CPU overhead when Now Playing is closed or paused.
- **Multi-Mode Audio-Reactive Now Playing Visualizer (`src/components/NowPlayingVisualizer.tsx`, `src/components/NowPlayingPanel.tsx`, `src/App.tsx`)**:
  - 5 unclipped floating styles (**Sound Orb** with expanding bass shockwaves, **Spectrum Wave Bars** with reflections & peak-hold dots, **Harmonic Waves**, **Radial Bass Ring**, and **Ambient Bass Halo**) plus **Minimal (Off)**, with a live quick-cycle item inside the Now Playing `···` menu.
  - Smoothly decays into a clearly visible, serene resting **idle state** when paused (0% idle CPU after settling, with instant redraw on window resize, visibility restore, or theme change) and scales responsively across all screen dimensions via viewport `clamp()` sizing.
- **Customize Studio Visualizer Controls (`src/pages/CustomizePage.tsx`, `src/components/StudioPreviews.tsx`, `src/lib/appearance.ts`)**: Added **Customize → Music Components → Now Playing Visualizer** featuring an interactive live preview with **Play/Pause** and **Pulse Bass** kick trigger, style selector, **Color Mode** (`Theme Matched`, `Harmonic Color`, `Pure Mono`), and **Bass & Sound Reactivity** (`Subtle`, `Balanced`, `Dynamic`).

## [0.0.11] — 2026-11-25

Bottom-only progressive `GradualBlur` edge effect (`@react-bits/GradualBlur-TS-TW`) behind the floating bottom docks.

### Added
- **Zero-Bloat `GradualBlur` Component (`src/components/GradualBlur.tsx`)**: Implemented React Bits' overlapping 4-stop trapezoidal `mask-image` slices with an exponential `bezier` `backdrop-filter: blur(...)` ramp and `contain: strict` GPU compositing without adding external runtime dependencies.
- **Bottom-Only Floating Dock Integration (`src/App.tsx`, `src/lib/appearance.ts`, `src/components/StudioPreviews.tsx`, `src/pages/CustomizePage.tsx`)**: Applied `GradualBlur` strictly at `position="bottom"` behind the floating mobile dock and floating desktop player bar (top edge untouched), with an enabled-by-default `Bottom dock gradual blur` toggle and live preview under **Customize → Music Components → Player Bar & Rows**.

## [0.0.10] — 2026-11-25

Sticky floating mobile bottom dock with background bar removed.

### Changed
- **Sticky Floating Mobile Bottom Dock (`src/components/MobileDock.tsx`, `src/App.tsx`)**: Converted the mobile bottom navigation + mini-player dock into a true floating sticky overlay (`pointer-events-none absolute inset-x-0 bottom-0 z-20`) with the outer gradient background removed so tracks scroll cleanly behind the dock pill, paired with adaptive mobile bottom scroll clearance (`pb-36` / `pb-20`) in `CompactScrollArea`.

## [0.0.9] — 2026-11-25

Desktop Now Playing Queue trigger & smooth bidirectional drawer transition fix.

### Fixed & Improved
- **Desktop Borderless Up-Arrow Queue Button (`src/components/NowPlayingPanel.tsx`)**: Replaced the faint mobile horizontal swipe-handle line on desktop (`md+`) with a clean, borderless `ChevronUp` icon button (with hover lift and themed `Open queue` tooltip) while preserving the swipe-up pill handle on mobile.
- **Smooth Bidirectional Queue Drawer Transitions (`src/index.css`, `src/components/NowPlayingPanel.tsx`)**: Added GPU-composited `animate-drawer-up` / `animate-drawer-down` and backdrop fade animations so opening and closing the Queue & Playlists sheet glide smoothly in both directions.
- **Now Playing Full-Height Viewport Fit (`src/components/NowPlayingPanel.tsx`)**: Fixed `h-[100dvh]` overflow under the custom desktop titlebar by switching the player root to `h-full` and the drawer backdrop to `absolute inset-0`.

## [0.0.8] — 2026-11-24

Reorganized Appearance Studio into a collapsible hierarchical component tree separating all 19 customizable UI & audio components into focused pages with dedicated interactive Live Preview Stages.

### Added & Changed
- **Hierarchical Customize Studio Navigation (`src/pages/CustomizePage.tsx`)**: Replaced crowded multi-section studio pages with 4 collapsible parent branches (*Color Themes & Fonts*, *Window, Chrome & Nav*, *Surfaces, Scroll & Motion*, *Music Components*) containing 19 separated child component pages, complete with tree guide rails, child count badges, collapsed active-branch indicators, `/` component search with auto-expand, 3-level breadcrumbs, Prev/Next stepping, and a 2-level mobile hierarchy strip.
- **Dedicated Interactive Live Previews (`src/components/StudioPreviews.tsx`)**: Built real interactive preview stages for every separated component — including a live scrollable mini song list for **Skiper 89 / 94 / 95** scroll progress, a **Replay Entrance** stage for **Great UI Blur Scroll Reveal**, an interactive miniature workspace for **Desktop Navigation** (clickable tabs, expandable Studio dock submenu, expandable Capsule overlay), a **Test Maximize** frameless corner preview, live 60/30/10 palette ratio bar, typography & timestamp preview, surface material & canvas pattern swatches, live View Transition origin trigger, clickable Play button & active/idle track row previews, Floating vs Docked player bar preview, and equal-power crossfade overlap curve preview.

## [0.0.7] — 2026-11-24

Rounded curved frameless desktop window corners, zero-rerender Skiper 89/94/95 scroll progress indicators, Great UI Blur Scroll Reveal & View Transition animations, SmoothUI Kinetic theme toggle, and SmoothUI/Great UI floating desktop navigation themes.

### Added
- **Rounded Curved Frameless Desktop Window (`src-tauri/tauri.conf.json`, `src-tauri/src/main.rs`, `src/index.css`, `src/lib/appearance.ts`, `src/components/WindowTitlebar.tsx`, `src/App.tsx`)**: Enabled native GTK3/WebKitGTK window transparency and configurable **App Window Corner Curve** options (*Sharp `0px`*, *Soft `10px`*, *Curved `16px`* default, *Pill `22px`*) that automatically flatten when maximized.
- **Scroll Progress Indicators & Scroll Row Reveal (`src/components/ScrollProgressOverlay.tsx`, `src/components/CompactScrollArea.tsx`, `src/components/VirtualTrackList.tsx`, `src/pages/HomePage.tsx`, `src/pages/PlaylistPage.tsx`)**:
  - **Skiper 89 / 94 / 95 Scroll Progress**: Zero-rerender `requestAnimationFrame` DOM-ref scroll indicators — *Skiper 89* draggable circular progress ring with `%` readout, *Skiper 94* vertical right-edge rail gauge with clipped `%` pill badge, and *Skiper 95* (default) top `2px` precision hairline with tick scale badge.
  - **Great UI Blur Scroll Reveal & Smooth Cascade**: Optional GPU-friendly row reveal effects on virtualized track lists (`Off`, `Smooth Cascade`, `Great UI Blur Scroll Reveal`).
- **Floating Desktop Navigation Themes (`src/components/FloatingNavigation.tsx`, `src/App.tsx`)**: Switchable desktop navigation layouts alongside **Classic Sidebar** — *SmoothUI Floating Navbar* (detached top pill with active indicator dot and zero-rerender auto-hide on scroll), *Great UI Floating Dock Menu* (morphing pill dock with expandable Studio & Playlists submenu), and *Great UI Floating Capsule Menu* (minimal corner pill expanding into a staggered full-canvas menu overlay).
- **Great UI Theme Transitions & SmoothUI Kinetic Toggle (`src/components/EaseThemeToggle.tsx`, `src/index.css`, `src/lib/appearance.ts`)**: Added *Great UI Circular Wipe*, *Great UI Blur Fade*, and *Great UI Directional Swipe* View Transition effects plus the *SmoothUI Kinetic* dual-layer spring sun/moon toggle variant.
- **Customize Studio Controls (`src/pages/CustomizePage.tsx`)**: Added **App Window Corner Curve**, **Desktop Navigation Theme**, **Scroll Progress Indicator** (with live miniature previews), **Scroll Row Reveal Effect**, and recommended badges across Customize Studio.

## [0.0.6] — 2026-11-24

Major large-library performance overhaul (windowed list virtualization, async SIMD Rust thumbnail cache, zero-rerender scrolling, and WebKitGTK compositor optimization) plus cleaner borderless Now Playing controls.

### Added
- **Asynchronous Rust Cover Thumbnail Server & Persistent Cache (`src-tauri/src/cover_cache.rs`, `src-tauri/src/main.rs`)**: Replaced synchronous main-thread `zuno://` cover art reads with `register_asynchronous_uri_scheme_protocol` backed by a bounded 2-worker thread pool, lock-free file lookup (`crates/zuno-audio/src/service.rs`), SIMD `gdk-pixbuf` resizing down to `96×96` JPEGs (`~4 KB` instead of `1–2 MB`), a 256-entry RAM cache, and a persistent disk thumbnail cache (`~/zuno/.zuno/thumbs/`).
- **Zero-Dependency Windowed Virtual List (`src/components/VirtualTrackList.tsx`)**: Virtualizes large track lists across `HomePage`, `PlaylistPage`, and the Now Playing `Queue` sheet so only ~25–30 visible rows exist in the DOM even with 10,000+ songs; raised `zunoApi.listSongs()` limit from `500` to `25,000`.

### Fixed & Optimized
- **Zero-Rerender `CompactScrollArea` (`src/components/CompactScrollArea.tsx`, `src/index.css`)**: Replaced per-scroll React `setState` and `subtree: true` `MutationObserver` with direct `requestAnimationFrame` + GPU `translate3d(...)` DOM ref updates and CSS `contain: layout style` on virtualized rows.
- **Eliminated WebKitGTK Scroll Blur Stutter (`DesktopPlayerBar.tsx`, `WindowTitlebar.tsx`, `MobileNavbar.tsx`)**: Replaced `backdrop-blur-md` on persistent chrome bars overlapping scrolling lists with crisp opaque surfaces to stop per-frame software Gaussian re-blurring on Linux WebKitGTK.
- **Fixed Memoization & Lazy Row Rendering (`TrackRow.tsx`, `ArtworkTile.tsx`, `HomePage.tsx`, `PlaylistPage.tsx`, `LastPlayedPage.tsx`, `App.tsx`)**: Removed per-row inline closures and global `isPlaying` fan-out so toggling Play/Pause re-renders only the active row and playback ticks trigger 0 `HomePage` re-renders; deferred `<DropdownMenuContent>` mounting until opened; added `loading="lazy" decoding="async"`, `?s=96` thumbnail URLs, and a pure-CSS fallback in `ArtworkTile`.
- **Borderless Now Playing `···` Menu Trigger (`src/components/NowPlayingPanel.tsx`)**: Removed the circular `ring-1` border around the `···` button in the full-screen Now Playing header to match the bare `←` and `♡` controls.

## [0.0.5] — 2026-11-24

Native Linux MPRIS2 media banner & system shortcuts, custom theme-matched frameless desktop titlebar, zero-copy multi-directory music library, pure-Rust equal-power audio crossfade transitions, and Skiper UI component theme options.

### Added
- **Native Linux MPRIS2 D-Bus Media Integration (`src-tauri/src/mpris.rs`)**: Exports `org.mpris.MediaPlayer2.zuno` on the Session D-Bus using GTK/GLib's existing `gio` bindings (zero new C libraries), powering the Ubuntu/GNOME/KDE notification media banner, lock-screen controls, auto-refreshed album cover art, global OS media keys (`Play/Pause`, `Next`, `Previous`, `Stop`, `Seek`), Bluetooth headset buttons, and `playerctl`, plus browser `navigator.mediaSession` support for web mode.
- **Custom Theme-Matched Frameless Desktop Titlebar (`src/components/WindowTitlebar.tsx`, `src-tauri/tauri.conf.json`, `src-tauri/src/main.rs`)**: Replaced the native OS window frame with a custom draggable/resizable top bar matching Zuno's active 60/30/10 theme, customizable under **Customize → Top Titlebar & Window** with 5 control styles (*Minimal Mono*, *Traffic Lights*, *Monochrome Dots*, *Floating Pill*, *Sharp Studio*), Left/Right alignment, centered live track pill, and compact `30px` mode.
- **Zero-Copy Multi-Directory Music Library (`crates/zuno-core`, `crates/zuno-audio`, `src/components/MusicFoldersModal.tsx`)**: Link any existing system music directories (e.g., `~/Music` or external drives) via native Linux folder picker (`zenity` / `kdialog`), 1-click suggestions, or manual path input without duplicating audio files; includes live per-folder track counts, safe non-destructive **Unlink**, filesystem watching, and `.m3u8` self-healing support.
- **Pure-Rust Equal-Power Audio Crossfade & Fade-In Transitions (`crates/zuno-audio/src/engine.rs`, `crates/zuno-audio/src/service.rs`, `CustomizePage.tsx`)**: Overlapping dual-sink cosine/sine equal-power crossfade (`0s–10s`) with smooth fade-in from silence in both native Rust Rodio and browser `<audio>` modes, configured with a live SVG crossfade curve preview under **Customize → Player & Transitions**.
- **Skiper UI Component Theme Options (Zero-Bloat CSS/SVG)**:
  - **Skiper 4** (*Theme Toggle Button Styles*): 6 animated Dark/Light toggle icons (*Eclipse Mask*, *Split Disc*, *Horizon Sun*, *Expand Dot*, *Orbital Ring*, *Switch Pill*) in `EaseThemeToggle.tsx`.
  - **Skiper 26** (*View Transition Reveals & Origin*): Added *Diagonal Polygon* and *Bottom-Up Curtain* reveals alongside Circle Blur / Circle / Sweep / Blinds plus configurable reveal origin (`From Button`, `Center`, corners) and live preview.
  - **Skiper 25** (*Spinning Vinyl & Waveform Play Buttons*): Added *Spinning Vinyl* disc toggle alongside *Waveform Toggle* and *Classic Icon* across desktop bar, mobile dock, and full-screen player.
  - **Skiper 99** (*Animated Icons 002*): Added *Skiper 99 Animated* icon pack with kinetic hover sound waves, gliding arrows, and morphing playlist/menu bars.
- **Full-Screen Appearance Studio & Queue Live Toggle (`CustomizePage.tsx`, `NowPlayingPanel.tsx`, `ThemeSelector.tsx`)**: Made Customize Studio full-screen with a dedicated `← Back` button (`Esc` to exit), simplified Themes into a unified 8-theme grid (each including both Dark & Light modes without per-card toggle clutter), and enabled live Play/Pause animations & in-place toggle inside the Now Playing Queue sheet.

### Fixed
- **System & Media Keyboard Shortcuts (`src/App.tsx`, `src-tauri/src/main.rs`)**: Fixed `Space` key handler hijacking `Alt+Space`, `Super+Space`, and `Ctrl+Space` system shortcuts; guarded all OS modifier shortcuts while adding native support for hardware media keys (`MediaPlayPause`, `MediaTrackNext`, `MediaTrackPrevious`, `MediaStop`), `←/→` seek (`±5s`), `Shift+←/→` skip, `M` mute, `S` shuffle, `R` repeat, `F11` fullscreen, and `Ctrl+Q` quit.
- **External Playback Queue Sync (`src/App.tsx`)**: Automatically resyncs the React queue when tracks are started or skipped externally via MPRIS2 media keys, GNOME notification banner, system tray, or CLI.

## [0.0.4] — 2026-11-24

Standalone native Linux desktop app (Tauri v2), pure-Rust 10-band Equalizer DSP, single-binary embedded UI, and major RAM/CPU/audio smoothness optimizations.

### Added
- **Standalone Native Tauri v2 Desktop App (`src-tauri/`)**: Single ~9.8 MB stripped native Linux binary (`zuno`) with embedded frontend assets (`custom-protocol`), direct in-process Tauri IPC (`zuno_ipc` / `zuno_info`), zero-TCP custom `zuno://localhost/cover/<id>` artwork scheme, live Unix Domain Socket IPC (`~/zuno/.zuno/zuno.sock`) shared with `zuno-mcp`, and a minimalist B&W **System Tray** with **Destroy-WebView-on-Close** background playback mode.
- **Pure-Rust 10-Band ISO Equalizer + Soft Limiter (`crates/zuno-audio/src/eq.rs`)**: Zero-allocation Direct Form II Transposed biquad DSP (`32 Hz–16 kHz`) with atomic lock-free updates, click-free dry/wet crossfade, automatic headroom compensation, and transparent soft limiting inside `RodioEngine`, plus `SetEq`, `SetQueue`, and `JumpQueue` IPC commands.
- **Compile-Time Embedded Web UI in `zuno-mcp` (`crates/zuno-mcp/build.rs`)**: Compiles `dist/` directly into `zuno-mcp` (`~4.7 MB` self-contained single binary, `~4.7–5.6 MB` RSS) so neither binary requires external web folders or Node.js at runtime.

### Fixed & Optimized
- **Eliminated Audio Stuttering & Per-Chunk Disk Rescans**: Cached in-memory `ZunoService` track lookups for `/api/audio/:id` & `/api/cover/:id` (cutting 128 KiB range latency to `~1.9 ms/chunk`), enabled `TCP_NODELAY`, enlarged HTTP & Rodio read buffers to `128 KiB`, added immutable/long-lived HTTP `Cache-Control` headers, fixed RFC 7233 suffix ranges, and enabled `<audio preload="auto">`.
- **Eliminated Browser Web Audio Crackling & Clipping Noise**: Switched Web Audio `AudioContext` to `{ latencyHint: 'playback' }`, replaced live `disconnect()`/`connect()` node swaps with click-free parallel dry/wet crossfading, added auto-headroom trim, and suspended `AudioContext` while paused (`0%` idle Web Audio CPU).
- **Zero-Wakeup Idle Audio Thread & Lean UI Rendering**: Switched `zuno-audio` thread to blocking `rx.recv()` while idle (`0` wakeups/sec), replaced 60 FPS React `setState` in `EqualizerPage` spectrum with a 30 FPS direct SVG ref mutation, quantized playback ticks, memoized `HomePage` & `TrackRow`, removed external Google Fonts requests from `index.html`, and paused all CSS animations when the window is hidden (`.zuno-hidden`).

## [0.0.3] — 2026-11-24

Minimalist monochrome branding, unified full-screen Now Playing for desktop & mobile, EaseUI dropdown menus, mobile navigation overhaul, and one-command Linux desktop installation.

### Added
- **Minimalist Black & White Zuno Logo & Icons** (`public/zuno-logo.svg`, `public/icon-192.png`, `public/icon-512.png`, `public/manifest.webmanifest`, `src/components/ZunoLogo.tsx`): Precision obsidian squircle emblem with four stepped pure-white acoustic bars forming a minimalist Play silhouette, wired as browser favicon, PWA/touch icons, sidebar & mobile navbar brand mark, and Linux desktop icon.
- **Mobile Top Navbar & Slide-Over Menu** (`src/components/MobileNavbar.tsx`): Dedicated mobile top bar with the animated **Theme Toggle** placed outside beside the Menu button and a slide-over drawer containing **Equalizer** (with active preset badge), **Theme & Customize**, **Search songs**, **Rescan library**, and **Playlists**.
- **Dedicated Playlists Hub** (`src/pages/PlaylistsPage.tsx`): Dedicated Playlists overview pinning **Favorites** first followed by all zero-copy `.m3u8` playlists with artwork/icon tiles, song counts, total durations, 1-tap play buttons, and **+ New** playlist creation.
- **Full-Screen Now Playing for Desktop & Mobile** (`src/components/NowPlayingPanel.tsx`, `src/components/DesktopPlayerBar.tsx`): Minimal two-zone curved player accessible by clicking the desktop bottom dock or tapping the mobile mini-player, featuring centered typography, customizable `<Scrubber>` progress bar, split `elapsed | total` timestamps, contrasting **Previous / Play-Pause / Next** bottom tray, and a swipe-up/clickable **Queue & Playlists** bottom sheet.
- **EaseUI Dropdown Menus** (`src/components/ui/dropdown-menu.tsx`): Adopted `@easeui/dropdown-menu` physics (`cubic-bezier(0.23, 1, 0.32, 1)`, `150ms` open / `100ms` close, automatic upward flipping, keyboard navigation, destructive item styling) across `TrackRow`, `SortControl`, `NowPlayingPanel`, and `DesktopPlayerBar`.
- **Self-Contained Static UI Hosting & Linux Installer** (`crates/zuno-mcp/src/http.rs`, `scripts/install-linux.sh`): `zuno-mcp` now serves the built production frontend directly via `--web-dir` (or automatically from `~/.local/share/zuno/web`), paired with a zero-sudo Linux installer setting up `zuno`, `zuno-mcp`, hicolor icons, and `zuno.desktop`.

### Changed
- Replaced **Favorites** in the 4-tab mobile bottom dock (`MobileDock.tsx`) with **Playlists** (`Songs`, `Search`, `Recent`, `Playlists`).
- Replaced the clipped hairline progress seam on the mobile mini-player dock with compact animated playing bars (`Loader2`) inline beside the active track title.
- Added `--destructive` CSS variables (light & dark) in `src/index.css` and `disabled` tooltip suppression in `src/components/ui/tooltip.tsx` so hover hints never overlap open upward-flipped menus.

## [0.0.2] — 2026-11-23

Major UI, audio DSP, and customization upgrade — zero extra npm runtime dependencies added.

### Added

#### 10-Band Studio Equalizer (`src/lib/equalizer.ts`, `src/pages/EqualizerPage.tsx`)
- Real-time Web Audio API 10-band ISO DSP engine (`32 Hz` low-shelf through `16 kHz` high-shelf) with click-free gain ramping, **Preamp** (`±12 dB`), and toggleable **Soft Limiter** anti-clip protection.
- Interactive draggable spline frequency-response curve with a subtle monochrome live spectrum backdrop while playing, plus 10 pointer-capture vertical faders (drag, scroll wheel, keyboard arrows, double-click reset) and quick **Bass / Mid / Treble** `±1 dB` trim buttons.
- 16 curated built-in presets across 4 categories (*Reference*, *Bass & Energy*, *Vocals & Clarity*, *Genres*) with mini sparkline curve previews, plus unlimited user-saved **Custom** presets persisted locally.
- Quick Equalizer access in the desktop sidebar, floating desktop player bar, mobile dock, and mobile full-screen Now Playing sheet.

#### Zenko-Grade Appearance Studio (`src/pages/CustomizePage.tsx`)
- Hierarchical studio layout with live `/` search, Prev/Next navigation, mobile section pills, and live interactive preview stages.
- **8 Dual-Mode (Dark & Light) Theme Families** (*Obsidian Mono*, *Pure OLED*, *Zenko Vermilion*, *Warm Terracotta*, *Amber Forge*, *Crimson Noir*, *Emerald Term*, *Midnight Slate*) with 4:3 miniature Zuno workspace previews and inline Moon/Sun switchers (`ThemeSelector.tsx`).
- **Custom 60/30/10 Palette Studio** featuring an interactive HSV `ColorPicker` (2D saturation/brightness area with floating loupe, rainbow Hue slider, Hex input, RGB readout, EyeDropper, and preset swatches) for all 7 color slots.
- **Custom Font Studio** (`CustomFontStudio.tsx`, `src/lib/fonts.ts`) bundling 16 lazy-loaded SIL OFL variable `.woff2` fonts (`public/fonts/`), 18 UI font presets, 6 Monospace/Timestamp presets, OS local font picker, and `.woff2`/`.ttf`/`.otf` custom file uploads.
- **4 Dark/Light View Transition Reveals** (*Circle Blur*, *Crisp Circle*, *Top Sweep*, *Venetian Blinds*) powered by animated `EaseThemeToggle`.
- **Surface Materials** (*Framed Bordered*, *Flat Matte*, *Minimal Hairline*, *Borderless Fill*, *Frosted Glass*, *Elevated Soft*) and **Canvas Patterns** (*Clean*, *Dot Grid*, *Fine Grid*, *Top Glow*, *Vignette*).
- **8 Icon Packs** (*Lucide*, *Tabler*, *Iconsax*, *Hugeicons Animated*, *ItsHover*, *PulsoIcon*, *Humbleicons*, *Majesticons*) with distinct semantic icons for **Equalizer** (vertical sliders) and **Customize** (color palette).
- **4 Active Playing Song Styles** (*Pulse Ring*, *Equalizer Bars*, *Pulse Bars* [`Loader2`], *Minimal*), **Waveform Play Button** option, and **7 Progress Scrubber Styles** (*Hollow Ring*, *Solid Dot*, *Minimal Line*, *Vertical Pill*, *Capsule Bar*, *Waveform Bars*, *Segmented Ticks*).

#### Search Overlay, Last Played & Playback UX
- **Bencho `Search` Floating Overlay** (`Search.tsx`, `SearchOverlay.tsx`) replacing the dedicated Search page on both desktop and mobile (`Ctrl/Cmd + K`) with spring circle-to-pill morphing and an instant clickable results card directly underneath.
- **Dedicated Last Played Page** (`LastPlayedPage.tsx`) separated from the Songs home view with *Play all*, *Clear history*, and up to 30 recent tracks.
- **Redesigned Nested Two-Tier Mobile Dock** (`MobileDock.tsx`) integrating circular artwork, animated `PulseHeart` favorites, circular Play/Pause, hairline progress seam, and a contrasting curved nav tray with morphing active-tab labels.
- **Auto-Next Burning-Fuse Banner** (`AutoNextBanner.tsx`) triggering automatically when playback advances to the next track with 1-click **Undo**.
- **Three-Dots (`···`) Song Menu** (`TrackRow.tsx`) with *Add to playlist* and *Delete*, backed by a new safe `delete_song` IPC/HTTP operation (`crates/zuno-core`, `crates/zuno-audio`, `src/lib/zunoApi.ts`).
- **Compact Overlay Scrollbars** (`CompactScrollArea.tsx`) for short, rounded, theme-tinted pill scroll thumbs across desktop and mobile.

### Fixed
- Eliminated the bottom gap below the desktop left sidebar by placing the floating sticky player bar inside the right content column.
- Removed duplicate inline track progress bars and duplicate hover play buttons in Equalizer/Pulse Bars modes so each row shows one clean play/equalizer control on the right.
- Fixed tooltips and status toasts showing inline or sticking on mobile taps — hints now float cleanly above controls on hover/keyboard focus only, and status toasts float top-center.
- Adapted fallback `ArtworkTile` gradients and rings to CSS variables for crisp Light and Dark mode contrast.

## [0.0.1] — 2026-11-23

Initial public release of **Zuno** — an ultra-lightweight, offline-first music player built for both humans and AI agents (MCP), targeting Linux and Android.

### Added

#### Core Engine (`crates/zuno-core`)
- Portable `zuno/` directory model (`zuno/songs/`, `zuno/playlists/`, `zuno/.zuno/`) defaulting to `~/zuno` with `ZUNO_DIR` override and path-traversal protection.
- Incremental audio library scanner powered by `lofty` supporting MP3, FLAC, OGG, Opus, WAV, M4A, AAC, AIFF, ALAC, and WebM, with on-demand embedded cover art extraction to keep RAM minimal.
- Fast 64 KiB partial BLAKE3 track fingerprinting (`#EXTZUNO-ID`) for instant track identity.
- Zero-copy relative UTF-8 `.m3u8` playlist system (`../songs/...`) compatible across Linux and Android (no symlinks required) with automatic self-healing when tracks are renamed or moved.
- Zero-dependency fuzzy & multi-token search across title, artist, album, folder, genre, and path.
- Pure-logic queue manager supporting shuffle (order-preserving unshuffle), repeat (`off` / `one` / `all`), Up Next, and persisted playback state.
- Live filesystem watcher (`notify`) for automatic updates when songs or playlists change.

#### Audio & IPC (`crates/zuno-audio`)
- Dedicated background audio thread built on `rodio` + `symphonia` (pure-Rust decoding, lazy device initialization, automatic track advancement).
- Unified `ZunoService` controller and local Unix Domain Socket IPC bridge (`zuno.sock`) so GUI, CLI, and MCP clients share live playback state.

#### CLI, Daemon & MCP Server (`crates/zuno-mcp`)
- Single ~3.5 MB stripped release binary providing:
  - Model Context Protocol (MCP) JSON-RPC 2.0 server over `stdio` and zero-dependency Streamable HTTP (`--http`, optional Bearer `--token`), exposing 22 tools and 4 resources (`zuno://now-playing`, `zuno://queue`, `zuno://library`, `zuno://playlists`).
  - Automatic live IPC proxying to running GUI/daemon with seamless headless fallback.
  - Background daemon (`zuno-mcp daemon`), diagnostics & ready-to-paste client config (`zuno-mcp doctor`), and human CLI controls (`status`, `list`, `search`, `play`, `pause`, `resume`, `next`, `prev`, `volume`, `playlists`, `playlist-create`).
  - Built-in local HTTP API (`/api`, `/api/audio/:id` with byte-range `206` & `HEAD` support, `/api/cover/:id`).

#### Frontend UI (`src/`)
- Minimal, responsive **React 19 + TypeScript + Vite + Tailwind CSS v4 + shadcn/ui** interface (<100 KB gzipped) built on a strict 60 / 30 / 10 dark theme:
  - **Songs** home screen with persistent **Last Played** and **Available Songs**.
  - **Sort by** with explicit **Ascending / Descending** controls across **Name, Artist, Album, Time, Size, and Duration** (persisted across reloads).
  - **Playlists** & **Favorites** powered directly by zero-copy `.m3u8` pointers.
  - **Search** screen with fuzzy matching and Folder/Playlist filters.
  - **Desktop** layout with slim left sidebar and minimal single-row horizontal bottom player bar.
  - **Mobile** layout with compact floating mini-player capsule, floating bottom pill navigation, and full-screen inverted-arch Now Playing sheet.
  - **Customize** screen with live real-time customization for **Themes** (60/30 presets + 10% accents), **Styles** (radius, density, borders), **Fonts** (6 font families + text size), **Icons** (stroke weight + leading track icon style), and **Components** (player bar style, scrubber knob, and element visibility toggles).
