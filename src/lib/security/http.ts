import { NextResponse } from 'next/server';

const MAX_RATE_LIMIT_BUCKETS = 2000;
const rateLimitStore = new Map<string, number[]>();

function getClientIp(request: Request): string {
  const xff = request.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'local';
}

/**
 * CSRF protection for mutating endpoints: verifies that browser requests
 * originate from the same host (or configured NEXT_PUBLIC_APP_URL).
 */
export function assertSameOrigin(request: Request): NextResponse | null {
  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite === 'cross-site') {
    return NextResponse.json(
      { error: 'Cross-site request blocked.' },
      { status: 403 }
    );
  }

  const origin = request.headers.get('origin');
  if (!origin) {
    // Non-browser clients (curl/server tests) do not send Origin
    return null;
  }

  try {
    const originHost = new URL(origin).host.toLowerCase();
    const requestHost = (
      request.headers.get('x-forwarded-host') ||
      request.headers.get('host') ||
      new URL(request.url).host
    )
      .split(',')[0]
      .trim()
      .toLowerCase();

    const configuredOriginHost = process.env.NEXT_PUBLIC_APP_URL?.trim()
      ? new URL(process.env.NEXT_PUBLIC_APP_URL.trim()).host.toLowerCase()
      : null;

    if (
      originHost === requestHost ||
      (configuredOriginHost && originHost === configuredOriginHost)
    ) {
      return null;
    }

    return NextResponse.json(
      { error: 'Origin mismatch: cross-origin mutation rejected.' },
      { status: 403 }
    );
  } catch {
    return NextResponse.json({ error: 'Invalid Origin header.' }, { status: 403 });
  }
}

/**
 * Memory-bounded sliding-window rate limiter per client IP and bucket.
 */
export function checkRateLimit(
  request: Request,
  bucket: string,
  limit: number,
  windowMs: number
): NextResponse | null {
  const now = Date.now();
  const key = `${bucket}:${getClientIp(request)}`;

  // Bound memory if many unique IPs hit the server
  if (rateLimitStore.size > MAX_RATE_LIMIT_BUCKETS) {
    const firstKey = rateLimitStore.keys().next().value;
    if (firstKey) rateLimitStore.delete(firstKey);
  }

  const timestamps = (rateLimitStore.get(key) ?? []).filter(
    (ts) => now - ts < windowMs
  );

  if (timestamps.length >= limit) {
    const oldest = timestamps[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((windowMs - (now - oldest)) / 1000)
    );
    return NextResponse.json(
      {
        error: `Too many requests. Please wait ${retryAfterSec} seconds and try again.`,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(retryAfterSec) },
      }
    );
  }

  timestamps.push(now);
  rateLimitStore.set(key, timestamps);
  return null;
}

export function resetRateLimitStoreForTests(): void {
  rateLimitStore.clear();
}

/**
 * Validate Gemini model identifiers to prevent path traversal or injection.
 */
export function sanitizeModelName(model?: string | null): string | null {
  if (!model) return null;
  const trimmed = model.trim();
  if (!/^[a-zA-Z0-9._-]{3,80}$/.test(trimmed)) return null;
  if (trimmed.includes('..')) return null;
  return trimmed;
}
