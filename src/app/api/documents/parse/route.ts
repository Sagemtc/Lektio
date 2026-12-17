import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  AI_SESSION_COOKIE,
  resolveAiCredentialsFromCookie,
} from '@/lib/auth/session';
import { DocumentParseError, parseUploadedFile } from '@/lib/documents/parsers';
import type { ProcessedDocument } from '@/lib/schemas/document';
import { assertSameOrigin, checkRateLimit } from '@/lib/security/http';

const MAX_FILES_PER_REQUEST = 10;
const MAX_TOTAL_UPLOAD_BYTES = 40 * 1024 * 1024;

export async function POST(request: Request) {
  const csrfBlocked = assertSameOrigin(request);
  if (csrfBlocked) return csrfBlocked;
  const rateBlocked = checkRateLimit(request, 'doc-parse', 20, 10 * 60 * 1000);
  if (rateBlocked) return rateBlocked;

  try {
    const cookieStore = await cookies();
    const credentials = resolveAiCredentialsFromCookie(
      cookieStore.get(AI_SESSION_COOKIE)?.value
    );

    const formData = await request.formData();
    const files = formData
      .getAll('files')
      .filter((entry): entry is File => entry instanceof File);

    if (files.length === 0) {
      return NextResponse.json(
        { error: 'No files were uploaded.' },
        { status: 400 }
      );
    }

    if (files.length > MAX_FILES_PER_REQUEST) {
      return NextResponse.json(
        {
          error: `Too many files in one upload (${files.length}). Maximum is ${MAX_FILES_PER_REQUEST} files per request.`,
        },
        { status: 400 }
      );
    }

    const totalSize = files.reduce((sum, f) => sum + f.size, 0);
    if (totalSize > MAX_TOTAL_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'Total upload size exceeds the 40 MB per-request limit.' },
        { status: 400 }
      );
    }

    const documents: ProcessedDocument[] = [];
    const errors: Array<{ filename: string; error: string }> = [];

    for (const file of files) {
      try {
        const doc = await parseUploadedFile(file, credentials);
        documents.push(doc);
      } catch (err) {
        const message =
          err instanceof DocumentParseError
            ? err.message
            : `Failed to process "${file.name}".`;
        errors.push({ filename: file.name, error: message });
      }
    }

    const status = documents.length === 0 && errors.length > 0 ? 422 : 200;
    return NextResponse.json({ documents, errors }, { status });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unexpected error while parsing uploaded files.',
      },
      { status: 500 }
    );
  }
}
