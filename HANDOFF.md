# Lektio — Handoff

## What it is
AI-powered active-learning web app (quizzes/exercises, **not** flashcards, not a chat wrapper). Students upload PDF/DOCX/PPTX/TXT/MD/JPG/PNG — or *describe a topic* (e.g. Maths) — optionally add teacher/exam hints, and practice 7 question types (single/multiple choice, true/false, short answer w/ Gemini rubric grading, fill-in-blank, matching, ordering) in Practice or Exam mode with cited feedback. Live: https://lektio.duckdns.org. UI: IBM Plex, warm parchment/charcoal, forest-green accent, no AI gradients. EN/DE UI.

## Stack
Next.js 16.5 (App Router; **read `node_modules/next/dist/docs/` first**, see `AGENTS.md`, never delete it), React 19, TS 5.9, Tailwind v4, `@google/genai`, zod 4, `idb` (IndexedDB), unpdf/mammoth/jszip, Vitest.

## Key files
- `src/lib/ai/gemini.ts` — models, legacy-model migration, quiz generation (doc + topic prompts), grading, error formatting
- `src/lib/auth/session.ts`, `src/app/api/auth/ai-account/route.ts` — encrypted per-visitor key cookie, owner unlock, model switching
- `src/lib/documents/{parsers,chunker}.ts` — upload validation, RAM-only parsing, image OCR
- `src/lib/quiz/grading.ts` — deterministic grading (Maths-safe: decimals, commas, fractions)
- `src/lib/demo/sample-data.ts` — labelled Demo Mode banks (bio docs + Maths topic)
- `src/lib/i18n/locales/{en,de}.ts` — must keep identical keys (test enforces)
- `src/lib/security/http.ts`, `next.config.ts` — CSRF, rate limit, security headers
- `src/app/{page,new,settings}`, `src/app/quiz/[quizId]/…`, `src/app/api/{quiz,documents,feedback}/…`, `src/app/legal/*`

## Build / test
`pnpm install && pnpm test && pnpm exec tsc --noEmit && pnpm lint && pnpm build`, then `pnpm start -p 3000`. Never run `pnpm build` while dev/start is using `.next`.

## Deploy
Server `server@192.168.178.182`, app in `/home/server/apps/lektio`, systemd `lektio` on 127.0.0.1:3001 behind Nginx + Let's Encrypt. No rsync locally; use tar:
```
ssh -o BatchMode=yes server@192.168.178.182 'rm -rf /home/server/apps/lektio/src' && \
tar -C /home/marlo/_Projects --exclude=./node_modules --exclude=./.next --exclude='./.env*' \
 --exclude=./.git --exclude=./.directory --exclude=./deploy --exclude=./data --exclude='./*.tsbuildinfo' -czf - . \
 | ssh -o BatchMode=yes server@192.168.178.182 'tar -xzf - -C /home/server/apps/lektio'
ssh -o BatchMode=yes server@192.168.178.182 'export PATH=/home/server/.local/node/bin:$PATH && cd /home/server/apps/lektio && pnpm test && pnpm build'
```
Owner then runs (needs sudo password): `ssh -t server@192.168.178.182 'sudo systemctl restart lektio'`.
Rules: never read/overwrite server `.env.local`, `deploy/`, `data/` (holds feedback); never touch the other site (`koerperexpedition`, Nginx `mysite`) or port 25565; never ask for secrets in chat.

## Decisions & why
- **IndexedDB + RAM-only parsing**: notes stay private per browser on a shared link; minimal GDPR server storage.
- **`REQUIRE_USER_AI_KEY=true` on server**: visitors bring their own Gemini key (encrypted HttpOnly cookie) or use Demo Mode; only owner passcode/OAuth unlocks the host key.
- **Gemini models**: default `gemini-3.5-flash-lite`; also 3.8-flash, 4-hydrogen/neon/carbon. `gemini-2.5-*` retired by Google → auto-mapped. No `temperature` (deprecated).
- **UI language ≠ quiz language** (`auto`/`en`/`de`); documents are never auto-translated.
- **Document content/teacher notes/topic are untrusted** — XML-delimited and escaped in prompts.

## Known issues
- In Topic mode, the "What the AI needs" note on `/new` still talks about uploading files.
- unpdf logs harmless JBIG2/Type3 font warnings; scanned PDFs need PNG/JPG upload for OCR.
- Rate limiter is in-memory (resets on restart, per process).
- Latest build is staged on the server; confirm it was restarted (last restart seen 2026-12-14 22:41 vs. build 22:36).

## Unfinished / ideas
- JSON import/restore in Settings (export exists).
- KaTeX rendering for math in questions/explanations (currently plain Unicode).
- Review `NEXT_PUBLIC_OPERATOR_*` legal fields and have a lawyer check legal pages before wider/commercial use.
- Optional cloud sync/accounts (code was structured to allow it).
