import crypto from 'crypto';
import { z } from 'zod';
import {
  AVAILABLE_GEMINI_MODELS,
  getConfiguredModel,
  normalizeGeminiModel,
} from '@/lib/ai/gemini';

export const AI_SESSION_COOKIE = 'lektio_ai_session';
export const OAUTH_STATE_COOKIE = 'lektio_oauth_state';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

export const AiSessionPayloadSchema = z.object({
  mode: z.enum(['byok', 'owner', 'host_prefs']),
  provider: z.literal('gemini'),
  apiKey: z.string().optional(),
  keyHint: z.string().optional(),
  model: z.string().optional(),
  ownerEmail: z.string().optional(),
  connectedAt: z.string(),
});
export type AiSessionPayload = z.infer<typeof AiSessionPayloadSchema>;

export type AuthSource =
  | 'user_key'
  | 'owner_session'
  | 'server_default'
  | 'none';

export interface ResolvedAiCredentials {
  apiKey: string;
  model: string;
  authSource: Exclude<AuthSource, 'none'>;
  keyHint?: string;
  ownerEmail?: string;
}

export interface SafeAccountStatus {
  aiConfigured: boolean;
  authSource: AuthSource;
  keyHint: string | null;
  ownerEmail: string | null;
  model: string;
  availableModels: string[];
  serverRequiresLogin: boolean;
  ownerPasscodeEnabled: boolean;
  googleOAuthEnabled: boolean;
  serverHasKey: boolean;
}

// Process-stable fallback secret for local dev when SESSION_SECRET is unset
const EPHEMERAL_DEV_SECRET = crypto.randomBytes(32).toString('hex');

function getEncryptionKey(): Buffer {
  const secret =
    process.env.SESSION_SECRET?.trim() ||
    process.env.SERVER_OWNER_PASSCODE?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    EPHEMERAL_DEV_SECRET;

  return crypto.createHash('sha256').update(`lektio:${secret}`).digest();
}

export function encryptSession(payload: AiSessionPayload): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptSession(token?: string | null): AiSessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64url');
    const authTag = Buffer.from(tagB64, 'base64url');
    const ciphertext = Buffer.from(dataB64, 'base64url');
    if (iv.length !== 12 || authTag.length !== 16) return null;

    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    const parsed = JSON.parse(decrypted.toString('utf8'));
    const validated = AiSessionPayloadSchema.safeParse(parsed);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length < 10) {
    return `••••${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function verifyOwnerPasscode(input: string): boolean {
  const expected = process.env.SERVER_OWNER_PASSCODE?.trim();
  if (!expected || !input) return false;
  const hashA = crypto.createHash('sha256').update(input.trim()).digest();
  const hashB = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function isOwnerEmailAllowed(email: string): boolean {
  const raw = process.env.SERVER_OWNER_EMAILS?.trim();
  if (!raw) return false;
  const allowed = raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}

export function isGoogleOAuthEnabled(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function isServerLockedDown(): boolean {
  return (
    process.env.REQUIRE_USER_AI_KEY === 'true' ||
    Boolean(process.env.SERVER_OWNER_PASSCODE?.trim()) ||
    isGoogleOAuthEnabled()
  );
}

export function resolveAiCredentialsFromCookie(
  cookieValue?: string | null
): ResolvedAiCredentials | null {
  const session = decryptSession(cookieValue);
  const serverKey = process.env.GEMINI_API_KEY?.trim() || '';
  const defaultModel = getConfiguredModel();

  if (session?.mode === 'byok' && session.apiKey?.trim()) {
    return {
      apiKey: session.apiKey.trim(),
      model: normalizeGeminiModel(session.model),
      authSource: 'user_key',
      keyHint: session.keyHint || maskApiKey(session.apiKey),
    };
  }

  if (session?.mode === 'owner' && serverKey) {
    return {
      apiKey: serverKey,
      model: normalizeGeminiModel(session.model),
      authSource: 'owner_session',
      ownerEmail: session.ownerEmail,
    };
  }

  if (!isServerLockedDown() && serverKey) {
    return {
      apiKey: serverKey,
      model:
        session?.mode === 'host_prefs' && session.model
          ? normalizeGeminiModel(session.model)
          : defaultModel,
      authSource: 'server_default',
    };
  }

  return null;
}

export function getSafeAccountStatus(
  cookieValue?: string | null
): SafeAccountStatus {
  const resolved = resolveAiCredentialsFromCookie(cookieValue);
  const defaultModel = getConfiguredModel();
  const availableModels = Array.from(
    new Set([defaultModel, ...AVAILABLE_GEMINI_MODELS])
  );

  return {
    aiConfigured: Boolean(resolved),
    authSource: resolved ? resolved.authSource : 'none',
    keyHint: resolved?.keyHint ?? null,
    ownerEmail: resolved?.ownerEmail ?? null,
    model: resolved?.model ?? defaultModel,
    availableModels,
    serverRequiresLogin: isServerLockedDown(),
    ownerPasscodeEnabled: Boolean(process.env.SERVER_OWNER_PASSCODE?.trim()),
    googleOAuthEnabled: isGoogleOAuthEnabled(),
    serverHasKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
  };
}

export function getSessionCookieOptions(maxAge = SESSION_MAX_AGE_SECONDS) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    secure:
      process.env.NODE_ENV === 'production' &&
      process.env.COOKIE_SECURE !== 'false',
    maxAge,
  };
}
