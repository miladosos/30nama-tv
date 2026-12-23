# 30nama TV for Samsung Tizen

An unofficial 30nama.com client for Samsung Tizen TVs, designed after the Apple TV app. Persian by default, with English as the alternative.

![30nama TV](docs/images/home.jpg)

> **Disclaimer:** This is an unofficial, community project. It is not affiliated with, endorsed by, or supported by 30nama. You need your own valid 30nama subscription to use it. No content is bundled with this app.

## Features

- Apple TV (tvOS) style UI: floating sidebar, hero that scrolls away into shelves, product-style details pages
- Official 30nama branding; Persian UI with full right-to-left support, English titles everywhere
- Sign in by scanning a QR code with your phone (login required)
- Continue Watching with real progress, plus an In Progress section where you can remove items
- Watchlist row and My List
- Series pages: cover and description first, then Down to an episode list with progress and watched marks, or a number grid for long seasons, with cast and information beside it
- Choose an actor, or type their name in Search, to see all their titles
- Player: -30s / play-pause / +30s / next episode, quality and audio (original, 5.1, stereo) menus, episodes panel
- Hold Left/Right (or rewind/fast-forward) to seek faster: 10 s steps, then 30 s, 60 s and 5 min
- Watched marks on episodes (hold OK on an episode to change them); Play moves on to the next episode when one is finished
- Subtitle and audio choices remembered per series
- "New episodes for you" row for series on your Watchlist
- Persian and English subtitles with live appearance settings: colour, size, background, position, weight
- Samsung AVPlay with HLS playback at the highest available quality (HTML5 + hls.js fallback)

## Screenshots

| Login | Details |
|---|---|
| ![Login](docs/images/login.jpg) | ![Details](docs/images/details.jpg) |
| **Episodes** | **Search** |
| ![Episodes](docs/images/episodes.jpg) | ![Search](docs/images/search.jpg) |
| **Player** | **Long season** |
| ![Player](docs/images/player.jpg) | ![Long season](docs/images/long-season.jpg) |

## Install

### Option 1: TizenBrew (simplest)

1. Turn on Developer Mode on the TV: open Apps, type `12345`, switch Developer mode on, enter your PC's IP address, then reboot the TV.
2. Install [TizenBrew](https://github.com/reisxd/TizenBrew/blob/main/docs/README.md) on the TV with the TizenBrew Installer (one-time).
3. In TizenBrew open Module Manager, Add GitHub Module, and enter `miladosos/30nama-tv`.
4. Launch "30nama" from the TizenBrew home screen.

Playback uses the TV's HTML5 player here (AVPlay is not available inside TizenBrew).

### Option 2: prebuilt .wgt

1. Turn on Developer Mode on the TV: open Apps, type `12345`, switch Developer mode on, enter your PC's IP address, then reboot the TV.
2. Download `30nama-v*.wgt` from the [latest release](https://github.com/miladosos/30nama-tv/releases/latest).
3. Install [Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung/releases/latest) (Windows, Linux, macOS or Android). It handles your Samsung certificate and re-signs the package for your TV.
4. In Apps2Samsung select your TV, choose a custom `.wgt`, pick the downloaded file and install. Tizen 7+ TVs ask you to sign in to a Samsung account once to create a certificate.

### Option 3: build from source

First turn on Developer Mode on the TV: open Apps, type `12345`, switch Developer mode on, enter your PC's IP address, then reboot the TV.

Requires [Tizen Studio](https://developer.tizen.org/development/tizen-studio/download) (CLI tools + TV extension), a Samsung certificate that includes your TV's DUID, and Git Bash (the scripts target Windows + Git Bash; `TIZEN_HOME` defaults to `/c/tizen-studio`).

```
./install-wizard.sh                              # guided: reads the DUID, creates certificate and profile
./build.sh <security-profile> [<tv-ip>:26101]    # manual build; with a target it also installs and launches
```

## Development

Run the app in a desktop browser with a small proxy (no dependencies, Node 18+):

```
cd tizen-app
node tools/devserver.js 8080
```

Then open http://localhost:8080/. The proxy forwards API and HLS requests to avoid CORS. See `tizen-app/README.md` for developer notes and `design/DESIGN.md` for the design spec.

### CI and releases

Every push to `main` and every pull request runs `.github/workflows/ci.yml`: an ES5 syntax check of `tizen-app/js` plus a version-consistency check (`tizen-app/tools/check.js`) a headless smoke test that boots the app in Persian and English (`tizen-app/tools/smoke.js`), and playback tests against a fake API and a fake AVPlay (`tizen-app/tools/player-test.js`).

To publish a release, push a version tag:

```
git tag v1.0.3 && git push origin v1.0.3
```

`.github/workflows/release.yml` runs CI, builds the `.wgt`, and attaches it to a GitHub Release. The tag is the version: the workflow writes it into `config.js` (shown in Settings), `config.xml` and `package.json` with `tizen-app/tools/set-version.js`, then commits that back to `main` so the TizenBrew module shows it too. No manual version bump is needed; run `git pull` after a release to get the bot's commit.

## Structure

```
tizen-app/    the Tizen web app (config.xml, index.html, js/, css/, fonts/, tools/)
design/       design spec
docs/        README screenshots, TizenBrew notes
package.json TizenBrew module manifest
.github/     CI (ES5 + smoke test) and tag-triggered .wgt release
media/        poster
build.sh      build, sign and install
install-wizard.sh  guided TV setup
```

## Credits

This project started as a fork of [msharifi99/30nama-tizenos](https://github.com/msharifi99/30nama-tizenos) by Rebin Sharifi, which built the original Tizen app, the QR login, the AVPlay player, the TizenBrew packaging and the build tooling. Kudos and thanks to Rebin: this version is a redesign built on top of that work.

## License

Released under the [MIT License](LICENSE), keeping the original copyright notice. The Vazirmatn font in `tizen-app/fonts/` is licensed under the SIL Open Font License (see `tizen-app/fonts/OFL.txt`).
