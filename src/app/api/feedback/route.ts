import { appendFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { AI_SESSION_COOKIE, getSafeAccountStatus } from '@/lib/auth/session';
import {
  FeedbackSubmissionSchema,
  type StoredFeedbackEntry,
} from '@/lib/schemas/api';
import { assertSameOrigin, checkRateLimit } from '@/lib/security/http';

export const dynamic = 'force-dynamic';

function getFeedbackFilePath(): string {
  const custom = process.env.FEEDBACK_STORAGE_PATH?.trim();
  if (custom) return custom;
  return path.join(process.cwd(), 'data', 'feedback.jsonl');
}

export async function POST(request: Request) {
  const csrfBlocked = assertSameOrigin(request);
  if (csrfBlocked) return csrfBlocked;

  const rateBlocked = checkRateLimit(
    request,
    'feedback-submit',
    10,
    10 * 60 * 1000
  );
  if (rateBlocked) return rateBlocked;

  try {
    const body = await request.json();
    const parsed = FeedbackSubmissionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Please enter at least 5 characters of feedback.',
          details: parsed.error.issues.map((i) => i.message),
        },
        { status: 400 }
      );
    }

    const entry: StoredFeedbackEntry = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      category: parsed.data.category,
      message: parsed.data.message,
      ...(parsed.data.context ? { context: parsed.data.context } : {}),
    };

    const filePath = getFeedbackFilePath();
    await mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
    await appendFile(filePath, `${JSON.stringify(entry)}\n`, {
      encoding: 'utf8',
      mode: 0o600,
    });

    return NextResponse.json({ ok: true, id: entry.id });
  } catch {
    return NextResponse.json(
      { error: 'Could not save feedback right now. Please try again.' },
      { status: 500 }
    );
  }
}

export async function GET() {
  const cookieStore = await cookies();
  const status = getSafeAccountStatus(cookieStore.get(AI_SESSION_COOKIE)?.value);

  const canRead =
    status.authSource === 'owner_session' || !status.serverRequiresLogin;
  if (!canRead) {
    return NextResponse.json(
      { error: 'Owner session required.' },
      { status: 403 }
    );
  }

  try {
    const raw = await readFile(/*turbopackIgnore: true*/ getFeedbackFilePath(), 'utf8');
    const entries: StoredFeedbackEntry[] = [];
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        entries.push(JSON.parse(trimmed) as StoredFeedbackEntry);
      } catch {
        // Skip malformed lines
      }
    }
    return NextResponse.json({
      entries: entries.reverse().slice(0, 50),
    });
  } catch (err) {
    if (
      err &&
      typeof err === 'object' &&
      'code' in err &&
      (err as { code?: string }).code === 'ENOENT'
    ) {
      return NextResponse.json({ entries: [] });
    }
    return NextResponse.json(
      { error: 'Could not load feedback.' },
      { status: 500 }
    );
  }
}
