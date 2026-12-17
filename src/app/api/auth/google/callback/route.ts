import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  AI_SESSION_COOKIE,
  OAUTH_STATE_COOKIE,
  encryptSession,
  getSessionCookieOptions,
  isGoogleOAuthEnabled,
  isOwnerEmailAllowed,
} from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = process.env.NEXT_PUBLIC_APP_URL?.trim() || url.origin;

  if (!isGoogleOAuthEnabled()) {
    return NextResponse.redirect(`${origin}/?auth=oauth_disabled`);
  }

  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookieStore = await cookies();
  const expectedState = cookieStore.get(OAUTH_STATE_COOKIE)?.value;

  if (!code || !state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(`${origin}/?auth=oauth_failed`);
  }

  try {
    const redirectUri = `${origin}/api/auth/google/callback`;
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
        client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(`${origin}/?auth=oauth_failed`);
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return NextResponse.redirect(`${origin}/?auth=oauth_failed`);
    }

    const userRes = await fetch(
      'https://openidconnect.googleapis.com/v1/userinfo',
      {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      }
    );

    if (!userRes.ok) {
      return NextResponse.redirect(`${origin}/?auth=oauth_failed`);
    }

    const userInfo = (await userRes.json()) as {
      email?: string;
      email_verified?: boolean;
    };

    if (!userInfo.email || !userInfo.email_verified) {
      return NextResponse.redirect(`${origin}/?auth=oauth_failed`);
    }

    if (!isOwnerEmailAllowed(userInfo.email)) {
      const res = NextResponse.redirect(`${origin}/?auth=not_owner`);
      res.cookies.set(OAUTH_STATE_COOKIE, '', getSessionCookieOptions(0));
      return res;
    }

    const sessionToken = encryptSession({
      mode: 'owner',
      provider: 'gemini',
      ownerEmail: userInfo.email,
      connectedAt: new Date().toISOString(),
    });

    const res = NextResponse.redirect(`${origin}/?auth=owner_connected`);
    res.cookies.set(AI_SESSION_COOKIE, sessionToken, getSessionCookieOptions());
    res.cookies.set(OAUTH_STATE_COOKIE, '', getSessionCookieOptions(0));
    return res;
  } catch {
    return NextResponse.redirect(`${origin}/?auth=oauth_failed`);
  }
}
