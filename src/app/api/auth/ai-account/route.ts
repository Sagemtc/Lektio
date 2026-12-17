import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  getConfiguredModel,
  normalizeGeminiModel,
  verifyGeminiApiKey,
} from '@/lib/ai/gemini';
import {
  AI_SESSION_COOKIE,
  decryptSession,
  encryptSession,
  getSafeAccountStatus,
  getSessionCookieOptions,
  maskApiKey,
  resolveAiCredentialsFromCookie,
  verifyOwnerPasscode,
} from '@/lib/auth/session';

import {
  assertSameOrigin,
  checkRateLimit,
  sanitizeModelName,
} from '@/lib/security/http';

export const dynamic = 'force-dynamic';

const ActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('connect_key'),
    apiKey: z.string().min(1),
    model: z.string().optional(),
  }),
  z.object({
    action: z.literal('owner_login'),
    passcode: z.string().min(1),
    model: z.string().optional(),
  }),
  z.object({
    action: z.literal('update_model'),
    model: z.string().min(1),
  }),
]);

export async function GET() {
  const cookieStore = await cookies();
  const status = getSafeAccountStatus(cookieStore.get(AI_SESSION_COOKIE)?.value);
  return NextResponse.json(status);
}

export async function POST(request: Request) {
  const csrfBlocked = assertSameOrigin(request);
  if (csrfBlocked) return csrfBlocked;

  try {
    const body = await request.json();
    const parsed = ActionSchema.safeParse(body);
    if (!parsed.success) {
      const rateBlocked = checkRateLimit(request, 'ai-account', 15, 10 * 60 * 1000);
      if (rateBlocked) return rateBlocked;
      return NextResponse.json(
        { error: 'Invalid AI account request.' },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const rateBlocked =
      input.action === 'update_model'
        ? checkRateLimit(request, 'ai-account-model', 40, 10 * 60 * 1000)
        : checkRateLimit(request, 'ai-account', 15, 10 * 60 * 1000);
    if (rateBlocked) return rateBlocked;

    if (input.action === 'connect_key') {
      const check = await verifyGeminiApiKey(input.apiKey, input.model);
      if (!check.ok) {
        return NextResponse.json(
          { error: check.error || 'Invalid Gemini API key.' },
          { status: 400 }
        );
      }

      const token = encryptSession({
        mode: 'byok',
        provider: 'gemini',
        apiKey: input.apiKey.trim(),
        keyHint: maskApiKey(input.apiKey),
        model: check.model,
        connectedAt: new Date().toISOString(),
      });

      const res = NextResponse.json(getSafeAccountStatus(token));
      res.cookies.set(AI_SESSION_COOKIE, token, getSessionCookieOptions());
      return res;
    }

    if (input.action === 'owner_login') {
      if (!process.env.SERVER_OWNER_PASSCODE?.trim()) {
        return NextResponse.json(
          { error: 'Owner passcode login is not enabled on this server.' },
          { status: 400 }
        );
      }
      if (!verifyOwnerPasscode(input.passcode)) {
        return NextResponse.json(
          { error: 'Incorrect server owner passcode.' },
          { status: 401 }
        );
      }
      if (!process.env.GEMINI_API_KEY?.trim()) {
        return NextResponse.json(
          {
            error:
              'Passcode verified, but GEMINI_API_KEY is not set on the server.',
          },
          { status: 503 }
        );
      }

      const sanitizedModel = input.model
        ? sanitizeModelName(input.model)
        : getConfiguredModel();
      if (!sanitizedModel) {
        return NextResponse.json(
          { error: 'Invalid Gemini model identifier.' },
          { status: 400 }
        );
      }

      const targetModel = normalizeGeminiModel(sanitizedModel);
      const check = await verifyGeminiApiKey(
        process.env.GEMINI_API_KEY!,
        targetModel
      );
      if (!check.ok) {
        return NextResponse.json(
          {
            error:
              check.error ||
              'Selected Gemini model is unavailable for this API key.',
          },
          { status: 400 }
        );
      }

      const token = encryptSession({
        mode: 'owner',
        provider: 'gemini',
        model: check.model,
        connectedAt: new Date().toISOString(),
      });

      const res = NextResponse.json(getSafeAccountStatus(token));
      res.cookies.set(AI_SESSION_COOKIE, token, getSessionCookieOptions());
      return res;
    }

    if (input.action === 'update_model') {
      const safeModel = sanitizeModelName(input.model);
      if (!safeModel) {
        return NextResponse.json(
          { error: 'Invalid Gemini model identifier.' },
          { status: 400 }
        );
      }
      const normalizedModel = normalizeGeminiModel(safeModel);

      const cookieStore = await cookies();
      const cookieValue = cookieStore.get(AI_SESSION_COOKIE)?.value;
      const existing = decryptSession(cookieValue);
      const resolved = resolveAiCredentialsFromCookie(cookieValue);
      if (!resolved) {
        return NextResponse.json(
          { error: 'Connect an AI account first to save a preferred model.' },
          { status: 400 }
        );
      }

      const check = await verifyGeminiApiKey(resolved.apiKey, normalizedModel);
      if (!check.ok) {
        return NextResponse.json(
          {
            error:
              check.error ||
              'Selected Gemini model is unavailable for this API key.',
          },
          { status: 400 }
        );
      }

      const nextPayload =
        existing && (existing.mode === 'byok' || existing.mode === 'owner')
          ? { ...existing, model: check.model }
          : {
              mode: 'host_prefs' as const,
              provider: 'gemini' as const,
              model: check.model,
              connectedAt: new Date().toISOString(),
            };

      const token = encryptSession(nextPayload);

      const res = NextResponse.json(getSafeAccountStatus(token));
      res.cookies.set(AI_SESSION_COOKIE, token, getSessionCookieOptions());
      return res;
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch {
    return NextResponse.json(
      { error: 'Failed to update AI account settings.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const csrfBlocked = assertSameOrigin(request);
  if (csrfBlocked) return csrfBlocked;

  const res = NextResponse.json(getSafeAccountStatus(null));
  res.cookies.set(AI_SESSION_COOKIE, '', getSessionCookieOptions(0));
  return res;
}
