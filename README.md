# Lektio

**Lektio** is a local-first native desktop active-learning app built with **Tauri v2 (Rust)**, **React 19**, and **Tailwind CSS v4**.

Turn your own study notes, slides, PDFs, or images — or simply describe a topic like Maths or Physics — into interactive quizzes with instant cited feedback. Lektio is built for active recall and practice (not flashcards or a generic chat wrapper).

## Features

- **Flexible study inputs:** Import **PDF, DOCX, PPTX, TXT, Markdown, JPG, PNG, and WebP** (up to 15 MB per file, max 10 files) or describe a topic with no file required.
- **7 interactive question types:** Single choice, Multiple select, True / False, Short written answer, Fill in the blank, Matching, and Ordering.
- **Practice & Exam modes:** Get instant cited feedback after each question, or complete the full set and review everything at the end. Skip questions anytime and retry missed or skipped items later.
- **Offline Demo Mode:** Explore the full quiz workflow right away with built-in sample content — no API key required.
- **Bilingual & themed UI:** Full **English** and **German** localization, **Light / Dark / System** themes, and a custom frameless window frame.
- **Automatic update checks:** Checks GitHub Releases on startup and notifies you when a newer version is available, with in-app install & restart support for Linux AppImages and Windows installers.
- **Persistent setup drafts:** Uploaded documents and quiz configuration stay preserved when navigating to Settings or other pages.

## Download & Install

Grab the latest prebuilt installers from the **[Releases](https://github.com/Sagemtc/Lektio/releases)** page.

### Linux (AppImage)

1. Download `Lektio_<version>_amd64.AppImage` from [Releases](https://github.com/Sagemtc/Lektio/releases).
2. Make the file executable:
   ```bash
   chmod +x Lektio_*_amd64.AppImage
   ```
3. Run it:
   ```bash
   ./Lektio_*_amd64.AppImage
   ```

> **Tip:** If your system does not have FUSE 2 installed and the AppImage fails to mount, launch it with:
> ```bash
> ./Lektio_*_amd64.AppImage --appimage-extract-and-run
> ```
> To keep Lektio in your application menu, move it to `~/Applications/` and add a `.desktop` file under `~/.local/share/applications/`.

### Windows

1. Download the `.exe` installer (recommended — supports English & German, per-user install) or the `.msi` package from [Releases](https://github.com/Sagemtc/Lektio/releases).
2. Run the installer and follow the prompts.

## Getting Started

1. **Try Demo Mode (optional):** Click **Try sample quiz** on the start page to test Lektio offline immediately.
2. **Connect Google Gemini:** To generate quizzes from your own files or custom topics, create a free or paid API key in [Google AI Studio](https://aistudio.google.com/apikey) and paste it into **Connect AI** inside Lektio.
   - Your key is verified directly with Google Gemini and stored exclusively in your operating system’s native credential store (Secret Service on Linux, Credential Manager on Windows, Keychain on macOS).
3. **Create a quiz:** Click **New session**, drop in your files (or describe a topic), add optional teacher/exam hints, choose question count, difficulty, and mode, then start practicing.

## Privacy & Local Data

- **Local SQLite database:** All collections, extracted document text, quizzes, and history are stored locally on your device. Lektio runs no central server, uses no analytics or tracking, and sets no cookies.
- **Native document parsing:** PDF, DOCX, PPTX, TXT, and Markdown files are parsed locally in Rust on your machine.
- **Direct Gemini API requests:** Only image OCR, quiz generation, and short-answer grading contact Google Gemini directly over HTTPS using your own key. Deterministic grading and Demo Mode run 100% offline.
- **Full portability:** Export, import (JSON), or permanently delete all local data and your saved API key anytime in **Settings**.

## Building from Source

### Prerequisites

- **Node.js 22+** and **pnpm** (`corepack enable`)
- **Rust** stable toolchain (`rustup`)
- On **Linux (Debian/Ubuntu)**:
  ```bash
  sudo apt-get install -y \
    libwebkit2gtk-4.1-dev \
    libappindicator3-dev \
    librsvg2-dev \
    patchelf \
    libsecret-1-dev
  ```

### Commands

```bash
# Install frontend dependencies
pnpm install --frozen-lockfile

# Run in development mode
pnpm tauri dev

# Run frontend tests, typecheck, lint, and production build
pnpm test && pnpm exec tsc --noEmit && pnpm lint && pnpm build

# Run Rust tests and clippy
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings

# Build platform installers
pnpm tauri:build:linux   # Linux AppImage (if stripping fails on newer distros, prefix with NO_STRIP=true)
pnpm tauri:build:win     # Windows NSIS (.exe) & MSI (run on Windows)
```

## License

See the repository for licensing and release details. Bug reports and feature ideas are welcome in [GitHub Issues](https://github.com/Sagemtc/Lektio/issues).
