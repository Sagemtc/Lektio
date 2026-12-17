import crypto from 'crypto';
import { NextResponse } from 'next/server';
import {
  OAUTH_STATE_COOKIE,
  getSessionCookieOptions,
  isGoogleOAuthEnabled,
} from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!isGoogleOAuthEnabled()) {
    return NextResponse.json(
      { error: 'Google Sign-In is not configured on this server.' },
      { status: 404 }
    );
  }

  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || new URL(request.url).origin;
  const redirectUri = `${origin}/api/auth/google/callback`;
  const state = crypto.randomBytes(24).toString('base64url');

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', process.env.GOOGLE_CLIENT_ID!.trim());
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid email profile');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('prompt', 'select_account');

  const res = NextResponse.redirect(authUrl);
  res.cookies.set(OAUTH_STATE_COOKIE, state, getSessionCookieOptions(600));
  return res;
}
