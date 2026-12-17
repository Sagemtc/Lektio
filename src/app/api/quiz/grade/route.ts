import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  formatGeminiError,
  gradeShortAnswerWithGemini,
} from '@/lib/ai/gemini';
import {
  AI_SESSION_COOKIE,
  resolveAiCredentialsFromCookie,
} from '@/lib/auth/session';
import { gradeShortAnswerDemoRubric } from '@/lib/quiz/grading';
import { GradeAnswerRequestSchema } from '@/lib/schemas/api';
import type { GradingResult } from '@/lib/schemas/quiz';
import { assertSameOrigin, checkRateLimit } from '@/lib/security/http';

export async function POST(request: Request) {
  const csrfBlocked = assertSameOrigin(request);
  if (csrfBlocked) return csrfBlocked;
  const rateBlocked = checkRateLimit(request, 'quiz-grade', 60, 10 * 60 * 1000);
  if (rateBlocked) return rateBlocked;

  try {
    const body = await request.json();
    const parsed = GradeAnswerRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid grading request payload.' },
        { status: 400 }
      );
    }

    const { question, studentAnswer, language, useDemoMode } = parsed.data;
    const cookieStore = await cookies();
    const credentials = resolveAiCredentialsFromCookie(
      cookieStore.get(AI_SESSION_COOKIE)?.value
    );

    if (!credentials || useDemoMode) {
      const demoResult = gradeShortAnswerDemoRubric(
        question,
        studentAnswer,
        language
      );
      return NextResponse.json({ result: demoResult });
    }

    const aiGrade = await gradeShortAnswerWithGemini(
      question,
      studentAnswer,
      language,
      credentials
    );

    const result: GradingResult = {
      status: aiGrade.status,
      score: Math.max(0, Math.min(1, aiGrade.score)),
      feedback: aiGrade.feedback,
      misconception: aiGrade.misconception ?? undefined,
      criteriaResults: aiGrade.criteriaResults,
      evaluatedBy: 'gemini',
    };

    return NextResponse.json({ result });
  } catch (err) {
    return NextResponse.json(
      {
        error: formatGeminiError(err),
      },
      { status: 500 }
    );
  }
}
