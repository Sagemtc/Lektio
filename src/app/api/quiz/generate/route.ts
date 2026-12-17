import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { formatGeminiError, generateQuizWithGemini } from '@/lib/ai/gemini';
import {
  AI_SESSION_COOKIE,
  resolveAiCredentialsFromCookie,
} from '@/lib/auth/session';
import { createDemoQuizSession } from '@/lib/demo/sample-data';
import { buildContextForGemini } from '@/lib/documents/chunker';
import { validateAndNormalizeQuestions } from '@/lib/quiz/normalize';
import { GenerateQuizRequestSchema } from '@/lib/schemas/api';
import type { LearningCollection } from '@/lib/schemas/document';
import { assertSameOrigin, checkRateLimit } from '@/lib/security/http';

export async function POST(request: Request) {
  const csrfBlocked = assertSameOrigin(request);
  if (csrfBlocked) return csrfBlocked;
  const rateBlocked = checkRateLimit(request, 'quiz-gen', 15, 10 * 60 * 1000);
  if (rateBlocked) return rateBlocked;

  try {
    const body = await request.json();
    const parsed = GenerateQuizRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Invalid quiz configuration.',
          details: parsed.error.issues.map((i) => i.message),
        },
        { status: 400 }
      );
    }

    const req = parsed.data;
    const cookieStore = await cookies();
    const credentials = resolveAiCredentialsFromCookie(
      cookieStore.get(AI_SESSION_COOKIE)?.value
    );

    if (!credentials) {
      if (!req.useDemoMode) {
        return NextResponse.json(
          {
            error:
              'Connect your Google Gemini account to generate quizzes (or use Demo Mode).',
            code: 'AI_AUTH_REQUIRED',
          },
          { status: 401 }
        );
      }

      const tempCollection: LearningCollection = {
        id: crypto.randomUUID(),
        title: req.collectionTitle,
        studyPrompt: req.studyPrompt,
        teacherNotes: req.teacherNotes,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        documents: req.documents,
        topics: req.focusTopics,
        isDemo: true,
      };
      const demoQuiz = createDemoQuizSession({
        collection: tempCollection,
        mode: req.mode,
        difficulty: req.difficulty,
        questionCount: req.questionCount,
        questionTypes: req.questionTypes,
        focusTopics: req.focusTopics,
        language: req.language === 'auto' ? 'en' : req.language,
      });

      return NextResponse.json({
        generatedBy: 'demo',
        model: 'demo-mode',
        language: demoQuiz.language,
        insufficientMaterialNote: demoQuiz.insufficientMaterialNote,
        questions: demoQuiz.questions,
      });
    }

    const hasSelectedDocs =
      req.documents.length > 0 && req.selectedDocumentIds.length > 0;
    const context = hasSelectedDocs
      ? buildContextForGemini(
          req.documents,
          req.selectedDocumentIds,
          req.focusTopics,
          req.customFocus
        )
      : '';

    if (!context.trim() && !req.studyPrompt?.trim()) {
      return NextResponse.json(
        {
          error:
            'Provide readable study documents or describe what you want to practice.',
        },
        { status: 422 }
      );
    }

    const { data, model } = await generateQuizWithGemini(
      req,
      context,
      credentials
    );
    const normalizedQuestions = validateAndNormalizeQuestions(data.questions);

    if (normalizedQuestions.length === 0) {
      return NextResponse.json(
        {
          error:
            data.insufficientMaterialNote ||
            'Could not generate valid questions from the provided material. Try uploading more detailed study notes.',
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      generatedBy: 'gemini',
      model,
      language: data.language || 'en',
      insufficientMaterialNote: data.insufficientMaterialNote,
      questions: normalizedQuestions,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: formatGeminiError(err),
      },
      { status: 500 }
    );
  }
}
