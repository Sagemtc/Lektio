import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  AI_SESSION_COOKIE,
  getSafeAccountStatus,
} from '@/lib/auth/session';
import {
  MAX_FILE_SIZE_BYTES,
  SUPPORTED_EXTENSIONS,
} from '@/lib/documents/parsers';

export const dynamic = 'force-dynamic';

export async function GET() {
  const cookieStore = await cookies();
  const status = getSafeAccountStatus(cookieStore.get(AI_SESSION_COOKIE)?.value);

  return NextResponse.json({
    ...status,
    maxFileSizeMb: MAX_FILE_SIZE_BYTES / (1024 * 1024),
    supportedExtensions: SUPPORTED_EXTENSIONS,
  });
}
