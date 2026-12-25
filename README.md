<p align="center">
  <img src="https://github.com/user-attachments/assets/fca28540-7dfd-4945-9fd0-7786005b67d2" alt="DarkMe night landscape" width="100%" />
</p>

<h1 align="center">DarkMe</h1>

<p align="center"><strong>A darker web. A calmer experience.</strong></p>

<p align="center">
  A lightweight, TypeScript-based browser extension for a comfortable dark mode.<br />
  Available for Chrome, Brave, Edge, Firefox and Safari.
</p>

<p align="center">
  <a href="#features">Features</a> · <a href="#installation">Installation</a> · <a href="#usage">Usage</a> · <a href="#privacy">Privacy</a> · <a href="#development">Development</a>
</p>

<p align="center">
  <img src="https://github.com/user-attachments/assets/30c0cd1c-e1ea-4bbf-afc5-6c0d7ef83ee3" alt="DarkMe extension preview" width="600" />
</p>

## Features

| Feature | Description |
| --- | --- |
| Dark mode | Enable or disable dark mode across websites. |
| Pure black | True black (`#000000`) backgrounds, ideal for OLED displays. |
| Soft dark | A comfortable charcoal theme. |
| Grayscale images & icons | Convert images and icons to grayscale. |
| Grayscale videos | Watch videos, including YouTube and Instagram Reels, in grayscale. |
| Site exclusions | Enable or disable DarkMe for individual websites. |
| Automatic icon adjustment | Improve the visibility of dark icons and logos. |

## Installation

Requires Node.js 24 and npm to build from source.

```bash
npm ci
npm run build
```

Prebuilt ZIP packages are available in the [`releases/`](releases/) folder. Extract the appropriate ZIP before installing.

<details>
<summary><strong>Chrome, Brave & Edge</strong></summary>

1. Open your browser's extensions page:
   - Chrome: `chrome://extensions/`
   - Brave: `brave://extensions/`
   - Edge: `edge://extensions/`
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select the `dist/chromium` folder (or the extracted Chromium package).

</details>

<details>
<summary><strong>Firefox</strong></summary>

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on**.
3. Select `dist/firefox/manifest.json` (or the manifest in the extracted Firefox package).

The extension remains installed until Firefox restarts.

</details>

<details>
<summary><strong>Safari (macOS)</strong></summary>

1. Enable developer features in Safari settings.
2. Select **Add Temporary Extension** in the developer settings.
3. Select the `dist/safari` folder (or the extracted Safari package).
4. Grant website access.

</details>

Refresh open web pages after installing or updating DarkMe.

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

---

<p align="center">
  Developed by <a href="https://github.com/kushaneranga">kushaneranga</a><br />
  Copyright © 2026 Kushan Eranga.
</p>
