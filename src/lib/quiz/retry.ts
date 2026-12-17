import type { QuizQuestion, QuizSession } from '@/lib/schemas/quiz';

export function getMissedQuestions(quiz: QuizSession): QuizQuestion[] {
  return quiz.questions.filter((q) => quiz.results[q.id]?.status !== 'correct');
}

export function createRetryMistakesSession(
  quiz: QuizSession,
  title: string
): QuizSession | null {
  const missedQuestions = getMissedQuestions(quiz);
  if (missedQuestions.length === 0) return null;

  const now = new Date().toISOString();
  const focusTopics = Array.from(
    new Set(missedQuestions.map((q) => q.topic).filter(Boolean))
  );

  return {
    id: crypto.randomUUID(),
    collectionId: quiz.collectionId,
    collectionTitle: quiz.collectionTitle,
    title,
    createdAt: now,
    updatedAt: now,
    status: 'in_progress',
    mode: 'practice',
    language: quiz.language,
    difficulty: quiz.difficulty,
    generatedBy: quiz.generatedBy,
    model: quiz.model,
    sourceDocumentIds: quiz.sourceDocumentIds,
    studyPrompt: quiz.studyPrompt,
    teacherNotes: quiz.teacherNotes,
    focusTopics: focusTopics.length > 0 ? focusTopics : quiz.focusTopics,
    questions: missedQuestions,
    currentIndex: 0,
    answers: {},
    results: {},
    elapsedSeconds: 0,
  };
}
