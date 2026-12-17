import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  decryptSession,
  encryptSession,
  maskApiKey,
  resolveAiCredentialsFromCookie,
  verifyOwnerPasscode,
} from '@/lib/auth/session';

describe('AI session encryption and credential isolation', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.SESSION_SECRET = 'test-session-secret-32-chars-long!';
    process.env.GEMINI_API_KEY = 'AIzaSyServerHostKey1234567890';
    delete process.env.REQUIRE_USER_AI_KEY;
    delete process.env.SERVER_OWNER_PASSCODE;
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('encrypts and decrypts session payloads and rejects tampered tokens', () => {
    const token = encryptSession({
      mode: 'byok',
      provider: 'gemini',
      apiKey: 'AIzaSyUserPersonalKey98765',
      keyHint: 'AIza••••8765',
      model: 'gemini-3.5-flash',
      connectedAt: '2026-12-09T00:00:00Z',
    });

    const decoded = decryptSession(token);
    expect(decoded?.mode).toBe('byok');
    expect(decoded?.apiKey).toBe('AIzaSyUserPersonalKey98765');

    // Tamper with token
    const broken = token.slice(0, -3) + 'xyz';
    expect(decryptSession(broken)).toBeNull();
  });

  it('masks API keys without leaking the secret', () => {
    expect(maskApiKey('AIzaSyUserPersonalKey98765')).toBe('AIza••••8765');
    expect(maskApiKey('short')).toBe('••••rt');
  });

  it('blocks anonymous fallback to server key when REQUIRE_USER_AI_KEY=true', () => {
    process.env.REQUIRE_USER_AI_KEY = 'true';
    expect(resolveAiCredentialsFromCookie(undefined)).toBeNull();

    // User BYOK still works
    const userToken = encryptSession({
      mode: 'byok',
      provider: 'gemini',
      apiKey: 'AIzaSyVisitorOwnKey123456',
      keyHint: 'AIza••••3456',
      connectedAt: '2026-12-09T00:00:00Z',
    });
    const resolved = resolveAiCredentialsFromCookie(userToken);
    expect(resolved?.authSource).toBe('user_key');
    expect(resolved?.apiKey).toBe('AIzaSyVisitorOwnKey123456');
  });

  it('blocks anonymous fallback when SERVER_OWNER_PASSCODE is set and unlocks for owner', () => {
    process.env.SERVER_OWNER_PASSCODE = 'my-secret-passcode';
    expect(resolveAiCredentialsFromCookie(undefined)).toBeNull();

    expect(verifyOwnerPasscode('wrong')).toBe(false);
    expect(verifyOwnerPasscode('my-secret-passcode')).toBe(true);

    const ownerToken = encryptSession({
      mode: 'owner',
      provider: 'gemini',
      connectedAt: '2026-12-09T00:00:00Z',
    });
    const resolved = resolveAiCredentialsFromCookie(ownerToken);
    expect(resolved?.authSource).toBe('owner_session');
    expect(resolved?.apiKey).toBe('AIzaSyServerHostKey1234567890');
  });

  it('migrates retired legacy models stored in existing session cookies', () => {
    const legacyProToken = encryptSession({
      mode: 'byok',
      provider: 'gemini',
      apiKey: 'AIzaSyVisitorOwnKey123456',
      keyHint: 'AIza••••3456',
      model: 'gemini-2.5-pro',
      connectedAt: '2026-12-09T00:00:00Z',
    });
    expect(resolveAiCredentialsFromCookie(legacyProToken)?.model).toBe(
      'gemini-3.8-flash'
    );

    const legacyFlashToken = encryptSession({
      mode: 'owner',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      connectedAt: '2026-12-09T00:00:00Z',
    });
    expect(resolveAiCredentialsFromCookie(legacyFlashToken)?.model).toBe(
      'gemini-3.5-flash-lite'
    );
  });

  it('supports host_prefs model override in unlocked mode without leaking access when locked down', () => {
    const prefsToken = encryptSession({
      mode: 'host_prefs',
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
      connectedAt: '2026-12-13T00:00:00Z',
    });

    // Unlocked local host mode honors the chosen model
    const unlocked = resolveAiCredentialsFromCookie(prefsToken);
    expect(unlocked?.authSource).toBe('server_default');
    expect(unlocked?.model).toBe('gemini-4-hydrogen');

    // Locked-down server must NOT grant access via host_prefs
    process.env.REQUIRE_USER_AI_KEY = 'true';
    expect(resolveAiCredentialsFromCookie(prefsToken)).toBeNull();

    delete process.env.REQUIRE_USER_AI_KEY;
    process.env.SERVER_OWNER_PASSCODE = 'owner-secret';
    expect(resolveAiCredentialsFromCookie(prefsToken)).toBeNull();
  });
});
