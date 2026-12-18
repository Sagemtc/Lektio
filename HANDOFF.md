# Lektio Desktop (Tauri v2) — Handoff

## What it is
Local-first native desktop version of **Lektio** (AI-powered active-learning quizzes/exercises, **not** flashcards, not a chat wrapper) on branch `feat/tauri-app`. The Next.js web version remains untouched on `main`.

Students import PDF/DOCX/PPTX/TXT/MD/JPG/PNG/WebP — or *describe a topic* (e.g. Maths) — optionally add teacher/exam hints, and practice 7 question types (single/multiple choice, true/false, short answer w/ Gemini rubric grading, fill-in-blank, matching, ordering) in Practice or Exam mode with cited feedback. UI: IBM Plex (locally bundled via `@fontsource`), warm parchment/charcoal, forest-green accent, EN/DE localization, light/dark/system theme.

## Stack
- **Desktop shell & backend:** Tauri v2 (`src-tauri/`), Rust (`rusqlite` bundled SQLite, `keyring` OS credential store, `reqwest` + rustls-tls Gemini REST client, `pdf-extract` + `zip`/`quick-xml` native document parsers).
- **Frontend:** Vite 8, React 19, React Router 7, TypeScript 5.9, Tailwind v4 (`@tailwindcss/vite`), `zod` 4, Vitest.

## Key files
- `src-tauri/src/lib.rs` & `src-tauri/src/commands/` — Tauri setup, managed `AppState`, and IPC commands (`account`, `documents`, `quiz`, `storage`)
- `src-tauri/src/secrets.rs` — `SecretStore` (`OsKeyringStore` via `keyring` service `"com.lektio.desktop"`, account `"gemini_api_key"` + `mask_api_key`)
- `src-tauri/src/db/` — `rusqlite` WAL-mode SQLite database at `<app_data_dir>/lektio.sqlite3`, dashboard stats, and web-compatible JSON backup export/import (`schemaVersion: 1`, `app: "Lektio"`, `skip`/`copy`/`replace`)
- `src-tauri/src/documents/` — magic-byte validation, 15 MB/file & 40 MB/batch limits, native PDF/DOCX/PPTX/MD/TXT parsers, 28k-word context chunker, and Gemini image OCR
- `src-tauri/src/ai/` — model catalog + legacy migration, XML untrusted-input escaping, `reqwest` Gemini client (`x-goog-api-key` header, transient retries, JSON schema repair), `validate_and_normalize_questions`
- `src/lib/tauri/commands.ts` & `src/lib/storage/tauri-sqlite.ts` — typed frontend IPC bridge and `StorageRepository`
- `src/lib/quiz/grading.ts` & `src/lib/demo/sample-data.ts` — offline deterministic grading and Demo Mode
- `src/lib/i18n/locales/{en,de}.ts` — must keep identical keys (`i18n.test.ts` enforces)
- `src/pages/{Dashboard,NewSession,QuizPlayer,QuizResults,Settings,Privacy}Page.tsx`

## Build / test
- Frontend tests, typecheck, lint & build:
  `pnpm install && pnpm test && pnpm exec tsc --noEmit && pnpm lint && pnpm build`
- Rust tests & clippy:
  `cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings`
- Run desktop app in dev mode:
  `pnpm tauri dev`
- Build desktop binary / installer:
  `pnpm tauri build --no-bundle` (or `pnpm tauri:build:linux` for Linux `.AppImage` / `pnpm tauri:build:win` on Windows for NSIS `.exe` & `.msi`)

## Releases (Linux AppImage & Windows Installer)
- **Local Linux AppImage:** Run `pnpm tauri:build:linux` (if `linuxdeploy` fails stripping `.relr.dyn` sections on newer distros, run `NO_STRIP=true pnpm tauri:build:linux`). Output is written to `src-tauri/target/release/bundle/appimage/`.
- **GitHub Release (Linux AppImage + Windows NSIS `.exe` & `.msi`):** Configured in `.github/workflows/release.yml`. Push a version tag (e.g. `git tag v1.0.0 && git push origin v1.0.0`) or trigger **Release Desktop Installers** manually from the GitHub Actions tab to create a draft release with all installers attached.

## Security & privacy design
- **API key:** Stored in the OS native credential store (`keyring`), never in plaintext files, SQLite, or `localStorage`; only masked hints (`AIza••••XXXX`) are returned to the WebView.
- **Strict CSP & capabilities:** WebView `connect-src` is restricted to Tauri IPC (`ipc:`); all Gemini HTTPS calls run in Rust. External links (`aistudio.google.com`, `github.com/Sagemtc/Lektio`) open via `tauri-plugin-opener` allowlist. No shell plugin or arbitrary filesystem scope is exposed to JS.
