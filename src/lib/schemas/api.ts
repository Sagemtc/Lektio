import { z } from 'zod';
import { ProcessedDocumentSchema } from './document';
import {
  QuestionTypeSchema,
  QuizDifficultyConfigSchema,
  QuizModeSchema,
  QuizQuestionSchema,
} from './quiz';

export const GenerateQuizRequestSchema = z
  .object({
    collectionTitle: z.string().min(1),
    documents: z.array(ProcessedDocumentSchema).default([]),
    selectedDocumentIds: z.array(z.string()).default([]),
    studyPrompt: z.string().max(4000).optional(),
    teacherNotes: z.string().max(3000).optional(),
    questionCount: z.number().int().min(1).max(25),
    difficulty: QuizDifficultyConfigSchema,
    questionTypes: z.array(QuestionTypeSchema).min(1),
    smartMix: z.boolean().default(true),
    focusTopics: z.array(z.string()).default([]),
    customFocus: z.string().optional(),
    mode: QuizModeSchema,
    language: z.enum(['auto', 'en', 'de']).default('auto'),
    useDemoMode: z.boolean().optional(),
  })
  .superRefine((val, ctx) => {
    const hasSelectedDocs = val.documents.some((d) =>
      val.selectedDocumentIds.includes(d.id)
    );
    const hasStudyPrompt = Boolean(
      val.studyPrompt && val.studyPrompt.trim().length >= 3
    );
    if (!hasSelectedDocs && !hasStudyPrompt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'Provide at least one study document or describe a topic to study.',
        path: ['studyPrompt'],
      });
    }
  });
export type GenerateQuizRequest = z.infer<typeof GenerateQuizRequestSchema>;

export const GradeAnswerRequestSchema = z.object({
  question: QuizQuestionSchema,
  studentAnswer: z.string(),
  language: z.string().default('en'),
  useDemoMode: z.boolean().optional(),
});
export type GradeAnswerRequest = z.infer<typeof GradeAnswerRequestSchema>;

export const GeminiShortAnswerGradingSchema = z.object({
  status: z.enum(['correct', 'partial', 'incorrect']),
  score: z.number().min(0).max(1),
  feedback: z.string(),
  misconception: z.string().nullable(),
  criteriaResults: z.array(
    z.object({
      concept: z.string(),
      met: z.boolean(),
      note: z.string(),
    })
  ),
});
export type GeminiShortAnswerGrading = z.infer<
  typeof GeminiShortAnswerGradingSchema
>;

export const FeedbackCategorySchema = z.enum([
  'confusing_question',
  'improvement',
  'bug',
]);
export type FeedbackCategory = z.infer<typeof FeedbackCategorySchema>;

export const FeedbackContextSchema = z.object({
  page: z.string().max(200).optional(),
  quizTitle: z.string().max(200).optional(),
  questionText: z.string().max(600).optional(),
  questionType: z.string().max(60).optional(),
  sourceLabel: z.string().max(240).optional(),
});
export type FeedbackContext = z.infer<typeof FeedbackContextSchema>;

export const FeedbackSubmissionSchema = z.object({
  category: FeedbackCategorySchema,
  message: z.string().trim().min(5).max(2000),
  context: FeedbackContextSchema.optional(),
});
export type FeedbackSubmission = z.infer<typeof FeedbackSubmissionSchema>;

export interface StoredFeedbackEntry extends FeedbackSubmission {
  id: string;
  createdAt: string;
}
