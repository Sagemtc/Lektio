# Lektio v2.0 — Closed-Loop A+ Mastery Engine Design Spec

**Date:** 2026-12-21  
**Status:** Approved for implementation (execution via `/swarm`)  
**Target:** Transform Lektio from a one-shot quiz generator into a universal, closed-loop A+ mastery platform for all study materials — while preserving local-first Tauri + SQLite + Gemini architecture, bilingual EN/DE UI, Light/Dark themes, offline Demo Mode, and backward-compatible v1 JSON backups.

---

## 1. Core Architecture & Five Pillars

1. **Rich Content Everywhere (`RichText`):**
   - Pure parser (`src/lib/render/rich-text.ts`) + safe React renderer (`src/components/RichText.tsx`).
   - Supports display/inline LaTeX math (`katex`, `trust: false`, `throwOnError: false`, `strict: false`), guarded against currency (`$50`, `$100`) false positives.
   - Supports Markdown headings, bold/italic, inline code, fenced code blocks with copy button, GFM pipe tables, bullet/ordered lists, and blockquotes.
   - No `dangerouslySetInnerHTML` for Markdown; ONLY isolated KaTeX math spans use `katex.renderToString`.

2. **Spaced Repetition & Mastery Graph (FSRS-Inspired Engine):**
   - New SQLite table `review_cards` with deterministic FSRS-inspired scheduler (`src/lib/study/fsrs.ts`).
   - Ratings: `1 Again`, `2 Hard`, `3 Good`, `4 Easy` with live interval previews.
   - Automatic capture of missed, partial, skipped, `guess`, and confident-mistake items from completed quizzes (deduplicated by `sourceQuestionId`).
   - Dedicated `/review` Daily Review queue with collection filter, Due Queue / All Cards modes, keyboard shortcuts (`Space` to reveal, `1–4` to rate), Practice Ahead, custom card creation modal, and sidebar due-count badge.

3. **Collection Study Hub (`/collection/:collectionId`) & Exam Readiness:**
   - Optional `examDate` and `targetGrade` on `LearningCollection`.
   - Transparent 4-factor **Exam Readiness Score (0–100)** combining Mastery, Topic Coverage, Retention (FSRS retrievability), and Exam Prep bonus (`src/lib/study/readiness.ts`).
   - Predicted Grade in both US (A+ / A / B+ / ...) and German (1.0 / 1.3 / 1.7 / ...) scales.
   - **Coverage & Mastery Map**: Mastered / Shaky / Weak / Untested topics with 1-click **Drill**.
   - **Next Best Action for A+** deterministic recommendation engine.
   - **Study Guide & Cheat Sheet** (`study_guides` table): executive summary, sections (key points, formulas/rules, common pitfalls, source citation), quick glossary, and Markdown (`.md`) copy/download export.
   - **Feynman Check ("Explain It Back")**: learner explains a topic in plain words and receives clarity score, verdict, strengths, missing/inaccurate points, next step tip, and refined explanation.

4. **Never-Get-Stuck Quiz & Exam Experience:**
   - **Progressive Hints** (`hints: string[]`, 2 tiers) in Practice Mode, tracking `hintsUsed`.
   - **Confidence Calibration** (`guess | unsure | certain`, keyboard `G/U/C`) detecting **Confident Mistakes** and **Lucky Guesses**.
   - Collapsible **Scratchpad** for working notes.
   - Inline **Socratic AI Tutor ("Ask Why")** grounded in the exact question, explanation, misconception, and source excerpt.
   - Upgraded **Exam Mode**: optional countdown timer (`timeLimitSeconds`, amber < 20%, red < 60s, auto-finish at 0), **Flag for Review** (`F`), collapsible **Question Navigator Grid**, `←/→` keyboard navigation.
   - Post-exam **Error Autopsy** (`conceptual | memory | careless`) persisted immediately on click with pattern summary.

5. **100% Offline Demo Mode & Browser Preview Support:**
   - Every v2 feature works offline in Demo Mode without an API key via `src/lib/demo/mastery-demo.ts` and enhanced `src/lib/demo/sample-data.ts`.
   - Transparent `localStorage` fallback in `src/lib/storage/tauri-sqlite.ts` and `src/lib/tauri/commands.ts` when `!isTauriRuntime()` so `pnpm dev` runs interactively in any browser.

---

## 2. Data Model & Backward-Compatibility Invariants

- **`schemaVersion: 1`** and `app: "Lektio"` remain unchanged in `LektioDataExport`.
- All new fields on existing structs/schemas (`examDate`, `targetGrade`, `hints`, `confidence`, `hintsUsed`, `errorTag`, `flagged`, `timeLimitSeconds`, `reviewCards`, `studyGuides`) are optional (`#[serde(default)]` in Rust, `.optional()` in Zod).
- Existing v1 backups import cleanly with empty `reviewCards` / `studyGuides`.
- `Copy` conflict strategy on backup import remaps `collectionId` for collections, quizzes, review cards, and study guides alike.
- `delete_collection` and `clear_all_data` cascade cleanly across `review_cards` and `study_guides`.

---

## 3. Security & Privacy

- All new Gemini prompts wrap untrusted user/document text in XML tags escaped with `escape_untrusted_tag()`.
- KaTeX renders with `trust: false` and `throwOnError: false`.
- Markdown is rendered strictly via React elements (zero raw HTML injection).
- All review cards, study guides, quiz results, and teacher notes remain exclusively in the local SQLite database.

---

## 4. Verification Criteria

- `pnpm test` passes (existing tests + new `fsrs.test.ts`, `readiness.test.ts`, `rich-text.test.ts`, exact EN/DE i18n parity).
- `pnpm exec tsc --noEmit` passes with zero errors.
- `pnpm lint` passes with zero errors/warnings.
- `pnpm build` succeeds cleanly.
- `cargo test` passes with zero errors.
- `cargo clippy --all-targets -- -D warnings` passes with zero warnings.
- Live browser QA verifies Demo quiz flow, KaTeX rendering, Hints, Confidence, Scratchpad, Socratic Tutor, Error Autopsy, Study Hub (Readiness, Coverage Map, Study Guide, Feynman Check), Daily Review (FSRS ratings), Dark Mode, and German (`DE`) localization with zero console errors.
