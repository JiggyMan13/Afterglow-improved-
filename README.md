# Afterglow

**An audio-reactive visualizer and backdrop for Spotify, built on Spicetify.**

Leave it running as a calm ambient backdrop, or go fullscreen for a full light show. Everything reacts to the song that's playing and takes its colors from the album cover.

![Afterglow preview](preview.png)

> ⚠️ **Unofficial.** Afterglow runs through [Spicetify](https://spicetify.app), which modifies the Spotify desktop app and may be against Spotify's Terms of Service. Desktop only. A Spotify update can occasionally break it until Spicetify catches up. Use at your own risk.

## Features

- **Waves:** animated rings (wave, spikes, dotted or dashed), a spectrum (bars, rounded bars, dots or a smooth line), or both. You can adjust the spectrum's length, bar count, height, gap and position.
- **Colors:** taken from the album cover, or rainbow, a single color, or a two-color gradient. Includes saturation and color-shift sliders.
- **Centerpiece:** album art (with an optional record spin), a vinyl record, a glowing orb, the song title, or your own image.
- **Background:** blurred album art, a moving gradient, your own image, or solid dark.
- **Background effects (mix and match):** aurora, warp speed, beat ripples, concert light beams, a synthwave grid and a hyperspace tunnel. Extras: beat flash, beat shake, vignette and film grain.
- **Particles:** dust, snow, rain, stars, sparkles, embers, fireflies, petals, bubbles, music notes and confetti. Includes size and speed sliders and optional bursts on each beat.
- **Presets:** six built-in looks, and you can save your own.
- **Fullscreen** with playback controls that hide when the mouse is idle.

## Install

Requires the Spotify desktop app with [Spicetify](https://spicetify.app/docs/getting-started) installed.

### From the Marketplace

Open the Marketplace, go to the **Apps** tab, and install **Afterglow**. Then run this in a terminal and restart Spotify:

```
spicetify apply
```

### Manually

1. Download `index.js` and `manifest.json` from this repo.
2. Put them in a folder named `afterglow` inside your Spicetify `CustomApps` folder. Run `spicetify config-dir` to open the Spicetify folder.
   - Windows: `%APPDATA%\spicetify\CustomApps\afterglow\`
   - macOS / Linux: `~/.config/spicetify/CustomApps/afterglow/`
3. Run:

```
spicetify config custom_apps afterglow
spicetify apply
```

Then open Spotify and click the **Afterglow** icon in the left sidebar. Click **Customize** to change the look, and **Fullscreen** to fill the screen (press **Esc** to exit).

## Uninstall

```
spicetify config custom_apps afterglow-
spicetify apply
```

Then delete the `CustomApps/afterglow` folder.

## Notes

Afterglow uses Spotify's audio analysis for each track. When a track has no analysis, it switches to a gentle ambient mode and shows a small label in the corner.
