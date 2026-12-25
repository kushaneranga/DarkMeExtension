# DarkMe

DarkMe is a lightweight, TypeScript-based browser extension that transforms websites into a comfortable dark mode. Choose between pure black and soft dark themes, enable grayscale for images, icons and videos, and customize settings for individual websites.

Supports Chrome, Brave, Edge, Firefox and Safari.

## Features

- **Dark mode** — Enable or disable dark mode across websites.
- **Pure black** — True black (`#000000`) backgrounds, ideal for OLED displays.
- **Soft dark** — A comfortable charcoal theme.
- **Grayscale images & icons** — Convert images and icons to grayscale.
- **Grayscale videos** — Watch videos, including YouTube and Instagram Reels, in grayscale.
- **Site exclusions** — Enable or disable DarkMe for individual websites.
- **Automatic icon adjustment** — Improve the visibility of dark icons and logos.

## Installation

Requires Node.js 24 and npm.

```bash
npm ci
npm run build
```

### Chrome, Brave & Edge

1. Open your browser's extensions page:
   - **Chrome:** `chrome://extensions/`
   - **Brave:** `brave://extensions/`
   - **Edge:** `edge://extensions/`
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select the `dist/chromium` folder.

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on**.
3. Select `dist/firefox/manifest.json`.

The extension remains installed until Firefox restarts.

### Safari (macOS)

1. Enable developer features in Safari settings.
2. Select **Add Temporary Extension** in the developer settings.
3. Select the `dist/safari` folder.
4. Grant website access.

Refresh open web pages after installing or updating DarkMe.

Prebuilt ZIP packages are available in the `releases/` folder. Extract the appropriate ZIP before installing.

## Usage

Click the DarkMe icon in your browser toolbar to customize your theme, grayscale settings and site preferences.

Some protected browser pages and custom-rendered websites may not support all features.

## Privacy

DarkMe does not collect personal data or use analytics. All preferences and site exclusions are stored locally in your browser. No account is required.

## Development

| Command | Description |
| --- | --- |
| `npm ci` | Install dependencies |
| `npm run build` | Build all browser versions |
| `npm test` | Run tests |
| `npm run test:all` | Run cross-browser tests |
| `npm run package` | Generate release ZIP files |

Source files are located in `src/` and `public/`. Build output is generated in `dist/`.

After rebuilding, reload the extension and refresh your web pages.

## License

Licensed under the [MIT License](LICENSE).

Developed by **kushaneranga**.

Copyright © 2026 Kushan Eranga.
