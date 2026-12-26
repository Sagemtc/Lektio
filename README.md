<div align="center">

<img src="src-tauri/icons/128x128.png" alt="Lektio icon" width="96" height="96" />

# Lektio

**Local-first AI active-learning & exam mastery desktop app.**  
Turn your notes, PDFs, slides, and images — or any topic — into interactive quizzes, cited study guides, Socratic tutoring, and FSRS spaced-repetition decks.

[![Latest Release](https://img.shields.io/github/v/release/Sagemtc/Lektio?style=flat-square&color=1b5e4a)](https://github.com/Sagemtc/Lektio/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/Sagemtc/Lektio/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/Sagemtc/Lektio/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-1b5e4a?style=flat-square)](LICENSE)
![Platform](https://img.shields.io/badge/platform-Linux%20%7C%20Windows-4a5568?style=flat-square)
![Stack](https://img.shields.io/badge/Tauri%20v2-Rust%20%7C%20React%2019-2d3748?style=flat-square)

<br />

<img src="docs/screenshots/dashboard.png" alt="Lektio Dashboard — A+ Command Center showing study streak, due reviews, overall readiness, collections, and saved tests" width="920" />

</div>

---

## Why Lektio?

Most AI study apps are either generic chat wrappers or one-shot quiz generators. **Lektio** is built as a **closed-loop mastery system** that runs natively on your desktop, stores everything locally in SQLite, and connects directly to Google Gemini using your own API key — with zero subscriptions, zero telemetry, and a full offline Demo Mode.

```text
Import Notes or Describe a Topic
        ↓
Practice & Exam Simulator (7 question types · KaTeX · Hints · Timer)
        ↓
Cited Feedback, Socratic Tutor & Error Autopsy
        ↓
FSRS Spaced Repetition (auto-captured misses + editable AI flashcards)
        ↓
Collection Study Hub (Readiness Score · Mastery Map · Study Guides · Feynman Lab)
```

---

## Inside Lektio

### Collection Study Hub & Exam Readiness
Track your exam date and target grade, monitor a **4-factor Readiness Score** (Mastery, Coverage, Retention, Exam Prep) with predicted **US (`A+`–`F`)** and **German (`1.0`–`5.0`)** grades, spot untested blind spots, generate cited **Study Guides** (exportable to Markdown), and test deep understanding in the **Feynman Lab**.

<div align="center">
  <img src="docs/screenshots/study-hub.png" alt="Collection Study Hub showing Exam Readiness Score, Next Best Action, Coverage & Mastery Map, and tabs for Topics, Study Guide, Feynman Lab, and Materials" width="880" />
</div>

### Active Quiz Player, KaTeX Math & Socratic Tutor (Dark Mode)
Every question, option, explanation, citation, and tutor reply renders **LaTeX math (KaTeX)**, Markdown tables, and code blocks natively. Get instant cited feedback, ask the inline **Socratic AI Tutor** follow-up questions grounded in your notes, use progressive 2-tier hints, and calibrate your confidence (`Guess` / `Unsure` / `Certain`).

<div align="center">
  <img src="docs/screenshots/quiz-player-dark.png" alt="Dark mode Quiz Player showing a graded question with KaTeX chemical equation, source excerpt citation, Save to Review Deck button, and inline Socratic Tutor" width="800" />
</div>

### Daily Review & FSRS Spaced Repetition
Missed, partial, skipped, guessed, and confident-mistake items flow straight into your **Daily Review** queue — alongside AI-generated or custom flashcards you can edit inline anytime. Review with keyboard shortcuts (`Space` to flip, `1`–`4` to rate) and live FSRS interval previews.

<div align="center">
  <img src="docs/screenshots/daily-review.png" alt="Daily Review showing a flipped flashcard with answer, source citation, and FSRS rating buttons (Again, Hard, Good, Easy)" width="880" />
</div>

---

## Key Features

- **Flexible Study Inputs:** Import **PDF, DOCX, PPTX, TXT, Markdown, JPG, PNG, and WebP** (up to 15 MB per file, max 10 files) or describe a topic directly with no file required. For long documents over 36,000 words, Lektio **samples evenly from the start, middle, and end** and notifies you before and after generation so later chapters are never silently dropped.
- **7 Interactive Question Types:** Single choice, Multiple select, True / False, Short written answer, Fill in the blank, Matching, and Ordering.
- **Accurate Grading + Self-Override:** Choice, matching, and ordering questions compare exact option text (preserving math symbols like `f'(x)` and `n!`), and fill-in-the-blank removes fuzzy typo tolerance in favor of an explicit **“I was right”** override button when you catch a real typo or equivalent phrasing.
- **Practice & Exam Simulator:** Instant cited feedback in Practice mode, or simulate real exams with an optional countdown timer, Question Navigator grid, **Flag for review**, collapsible Scratchpad, Confidence Calibration, and **incremental grade persistence** (so a transient network error never loses grades already received).
- **Rich Technical Content:** Full **KaTeX math rendering**, GitHub-Flavored Markdown tables, lists, blockquotes, and fenced code blocks across quizzes, explanations, study guides, flashcards, and tutor chats.
- **Socratic Tutor & Error Autopsy:** Ask step-by-step follow-up questions grounded in your notes and tag missed questions as **Conceptual**, **Memory**, or **Careless** to spot recurring patterns.
- **FSRS Spaced Repetition Deck:** Automatic capture of weak items, 1-click **Generate Flashcards** from any collection, inline **Edit / Preview** with LaTeX support, and live sidebar due-count badges.
- **Bilingual & Customizable UI:** Full **English** and **German** localization, **Light / Dark / System** themes, **6 accent color presets**, custom frameless window frame, and a replayable welcome tour.
- **Offline Demo Mode:** Explore the entire workflow — quizzes, Study Hub, Study Guides, Socratic Tutor, and Daily Review — immediately with zero API key.
- **Signed Auto-Updates:** Powered by Tauri's official updater plugin with ed25519 signature verification against GitHub Releases.

---

## Privacy & Security

- **Local-first SQLite (WAL mode):** All collections, extracted text, quizzes, study guides, and review cards stay on your device. No central server, no telemetry, no analytics, no cookies.
- **OS native credential store:** Your Gemini API key is stored exclusively via `keyring` (Secret Service on Linux, Credential Manager on Windows, Keychain on macOS) — never in plaintext files, SQLite, or browser storage.
- **Native Rust document parsing:** PDF, DOCX, PPTX, TXT, and Markdown files are parsed locally in Rust with magic-byte validation and strict size/XML caps.
- **Direct Gemini HTTPS requests:** Image OCR (with EXIF/XMP metadata stripped locally before upload), quiz/study-guide/flashcard generation, short-answer grading, Feynman checks, and Socratic tutor replies contact Google Gemini directly using your own key (with redirects disabled and HTTPS-only TLS 1.2+).
- **Cryptographically signed updates & strict CSP:** Releases are verified with minisign public-key signatures before installation. Startup checks against GitHub Releases can be disabled anytime in **Settings**. The WebView runs under a strict CSP restricted to local Tauri IPC.
- **Full data portability:** Export, import (JSON, backward-compatible with v1 backups), or permanently wipe all local data and saved credentials anytime in **Settings**.

---

## Download & Install

Grab the latest prebuilt installers from **[GitHub Releases](https://github.com/Sagemtc/Lektio/releases/latest)**.

### Linux (AppImage)

1. Download `Lektio_<version>_amd64.AppImage`.
2. Make it executable and launch:
   ```bash
   chmod +x Lektio_*_amd64.AppImage
   ./Lektio_*_amd64.AppImage
   ```
   > **Tip:** If your distro does not have FUSE 2 installed, run with `--appimage-extract-and-run`.

### Windows

1. Download the `.exe` installer (recommended — EN/DE language selector, per-user install) or the `.msi` package.
2. Run the installer and follow the prompts.

---

## Getting Started

1. **Try Demo Mode (optional):** Launch Lektio and click **Try sample quiz** to explore every v2 feature offline right away.
2. **Connect Google Gemini:** Create an API key in [Google AI Studio](https://aistudio.google.com/apikey) and paste it into **Connect AI** inside Lektio.
3. **Create a Session:** Click **New session**, drop in your notes (or describe a topic), add optional teacher/exam hints, configure question count, difficulty, mode, and optional time limit, and start practicing.

---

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
pnpm tauri:build:linux   # Linux AppImage (prefix with NO_STRIP=true if stripping fails on newer distros)
pnpm tauri:build:win     # Windows NSIS (.exe) & MSI (run on Windows)
```

---

## License

Lektio is released under the **[MIT License](LICENSE)**.  
Bug reports and feature requests are welcome in **[GitHub Issues](https://github.com/Sagemtc/Lektio/issues)**.
