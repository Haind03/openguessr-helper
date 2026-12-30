<p align="center">
  <img src="icons/logo.svg" width="128" height="128" alt="OpenGuessr Helper logo">
</p>

<h1 align="center">OpenGuessr Helper</h1>

A Chrome and Edge extension (Manifest V3) for [OpenGuessr](https://openguessr.com). Click one small dot and it drops a pin near the real location and submits the round for you.

> For solo practice in Singleplayer only. Do not use it against other people. The extension does not block you in multiplayer rooms, so turn auto pick off (Alt+A) before joining one.

## Features

- One button: click the dot to turn auto pick on, click again to turn it off.
- Drops the pin right next to the real location (100 to 500 m), then submits.
- Checks the pin on the map before pressing Guess, so a misplaced pin is never submitted.
- Continues automatically when the next round loads.
- Works in every game mode: Street View, NMPZ, Image Guessr, Country Guessr and Meta Guessr.
- In Country Guessr, picks the right country flag out of the six options.
- In multiplayer rooms, reads the round location straight from the room socket, so NMPZ and Country Guessr rooms work too.
- Shows a note on the dot when you are in a multiplayer room, and ignores stale solo-practice data there.
- Small and faint, so it stays out of the way of the game.

## Installation

### Step 1: Get the source code

Option 1, with Git:

```bash
git clone https://github.com/Haind03/openguessr-helper.git
```

Option 2, without Git: on the GitHub page, click **Code**, choose **Download ZIP**, then extract it to a permanent folder. Do not delete or move this folder after installing, because the browser loads the extension directly from it.

### Step 2: Load it into the browser

1. Open the extensions page: `chrome://extensions` in Chrome or `edge://extensions` in Edge.
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select the folder that directly contains `manifest.json`.
5. **OpenGuessr Helper** should now be listed and enabled.

### Step 3: Check that it works

1. Open https://openguessr.com. If it was already open, press F5.
2. Look for a small, faint gray dot in the top left corner. This is the auto pick button, and it means the extension is running.

## Usage

1. Open a round on https://openguessr.com and wait for Street View to load.
2. Click the small dot in the top left corner. It turns green, which means auto pick is on.
3. The extension waits until the location has been stable for 1.5 seconds, zooms the map, drops a pin and submits.
4. Go to the next round. The extension continues by itself.
5. Click the dot again to turn it off. It turns gray.

| Dot | Meaning |
|---|---|
| Gray | Auto pick is off |
| Green | Auto pick is on |

Reloading the page resets auto pick to off.

## Updating

1. Run `git pull` in the folder, or download the new ZIP and copy it over the old folder.
2. Click the reload button for OpenGuessr Helper on the extensions page.
3. Press F5 on the game page.

Repeat steps 2 and 3 after editing the code yourself.

## Troubleshooting

| Problem | What to do |
|---|---|
| The dot is missing | Press F5 on the game page and check that the extension is enabled |
| The browser says the manifest is missing | Select the folder that directly contains `manifest.json` |
| Auto pick does not drop a pin | Wait for the guess map to load and make sure it is visible on screen |
| It still does not work | The game page may have changed, so the code may need an update |

## Configuration

Edit the constants at the top of `auto.js`:

| Constant | Default | Meaning |
|---|---|---|
| `STABLE_MS` | `1500` | How long the coordinates must stay unchanged before picking (ms) |
| `PIN_ZOOM` | `7` | Map zoom level used to drop the pin |
| `OFFSET_MIN_KM` | `0.1` | Minimum offset (km) |
| `OFFSET_MAX_KM` | `0.5` | Maximum offset (km) |

## Optional shortcuts

You do not need these for normal use.

| Shortcut | Action |
|---|---|
| `Alt+A` | Same as clicking the dot |
| `Alt+L` | Show the coordinates and a small map |
| `Alt+H` | Hide or show the dot (does not turn auto pick off) |

## Project structure

| File | Purpose |
|---|---|
| `manifest.json` | Extension manifest |
| `inject.js` | Runs in the page world and listens to the game's own location requests, search calls and multiplayer room socket |
| `location.js` | Reads the coordinates and country code from the Street View iframe, the round image, the game's location data or search calls |
| `panel.js` | User interface |
| `auto.js` | Drops the pin (or picks the country), verifies it and submits |
| `main.js` | State, shortcuts and new round detection |
| `icons/` | Logo and extension icons |

## Privacy

The extension only runs on `openguessr.com`. It has no server of its own and stores no data. If you open the optional location panel, the coordinates are sent to Google Maps to display the small map.

## Author

Made by [@Haind03](https://github.com/Haind03) (HaiND). This project is not affiliated with OpenGuessr or Google.

## License

Copyright (c) 2026 HaiND. All rights reserved.

You may install the extension for personal use. Copying, modifying or redistributing the code requires written permission. See [LICENSE](LICENSE).
