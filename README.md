# 📸 Screenshot to Text

A Chrome extension that captures any region of your screen and extracts the text inside it — **100% offline**. All OCR runs locally in your browser using [Tesseract.js](https://github.com/naptha/tesseract.js); no screenshots, no text, and no data ever leave your device.

## ✨ Features

- **Capture your screen** — one click grabs the visible tab.
- **Region selection** — drag to crop exactly the area you care about before OCR.
- **Instant text extraction** — powered by the Tesseract LSTM engine, bundled with the extension.
- **Copy or download** — one-click copy to clipboard, or save as `.txt`.
- **Fully offline** — WASM engine, worker script, and language data are all shipped inside the extension. No CDN, no server, no API keys.
- **Minimal permissions** — only `activeTab`; no browsing history, no host permissions.

## 🔒 Privacy

| What happens | Where |
|---|---|
| Screenshot capture | Locally, via `chrome.tabs.captureVisibleTab` |
| Image cropping | Locally, via `<canvas>` |
| OCR (text recognition) | Locally, via bundled Tesseract.js WASM |
| Network requests | **None** — the extension makes zero network calls |

## 🚀 Install (from source)

1. **Clone this repository**
   ```bash
   git clone https://github.com/tugoverx/screenshot-to-text.git
   cd screenshot-to-text
   ```
2. **Install dependencies**
   ```bash
   npm install
   ```
3. **Build the extension**
   ```bash
   npm run build
   ```
4. **Load it in Chrome**
   - Open `chrome://extensions`
   - Enable **Developer mode** (top right)
   - Click **Load unpacked** and select the `dist` folder

## 🖱️ Usage

1. Click the extension icon in the toolbar.
2. Press **Capture Screen** — the current tab is captured.
3. *(Optional)* Press **✂️ Select region** and drag over the part of the screenshot you want.
4. Press **🔍 Extract text** — progress is shown while the local OCR engine runs.
5. **📋 Copy text** or **⬇ Download .txt** with the result.

> **Tip:** For best accuracy, capture text that is large and high-contrast. Cropping to just the text region also improves results.

## 🛠️ Tech Stack

- **Chrome Extension Manifest V3**
- **React 19 + TypeScript**
- **Vite 7** (build tooling)
- **Tailwind CSS 3** (styling)
- **Tesseract.js 5** + `tesseract.js-core` WASM (OCR engine, bundled locally)
- **eng.traineddata** from [tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast) (bundled locally)

## 📁 Project Structure

```
screenshot-to-text/
├── public/
│   ├── manifest.json          # MV3 manifest (CSP includes wasm-unsafe-eval)
│   ├── icons/                 # Extension icons (16/48/128)
│   ├── tessdata/
│   │   └── eng.traineddata.gz # English language data (offline)
│   └── tesseract/
│       ├── worker.min.js      # Tesseract worker script (offline)
│       └── tesseract-core-simd-lstm.wasm.js  # WASM OCR engine (embedded, offline)
├── src/
│   ├── components/App.tsx     # Popup UI (capture → crop → OCR → copy)
│   ├── utils/capture.ts       # Tab capture + canvas cropping
│   ├── utils/ocr.ts           # Tesseract.js wrapper (local asset paths)
│   ├── styles/index.css       # Tailwind entry + global styles
│   └── main.tsx               # React entry point
├── scripts/make-icons.ps1     # Icon generator
└── dist/                      # Build output — load this folder in Chrome
```

## 🧰 Development

```bash
npm run dev     # start Vite dev server (UI only)
npm run build   # type-check + production build to dist/
npm run lint    # ESLint
```

## ⚠️ Notes & Limitations

- OCR quality depends on the source image — crisp, high-contrast text works best.
- Currently ships with the **English** model (`eng`). Additional languages can be added by dropping more `.traineddata.gz` files into `public/tessdata/` and extending the language picker.
- The extension captures the **visible tab only** (standard `activeTab` behavior); it cannot capture other windows or the desktop outside the browser.

## 📄 License

MIT — see [LICENSE](LICENSE).