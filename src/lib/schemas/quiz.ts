import { z } from 'zod';

export const QuestionTypeSchema = z.enum([
  'single_choice',
  'multiple_select',
  'true_false',
  'short_answer',
  'fill_in_blank',
  'matching',
  'ordering',
]);
export type QuestionType = z.infer<typeof QuestionTypeSchema>;

export const DifficultySchema = z.enum(['easy', 'medium', 'hard']);
export type Difficulty = z.infer<typeof DifficultySchema>;

export const QuizDifficultyConfigSchema = z.enum([
  'easy',
  'medium',
  'hard',
  'mixed',
]);
export type QuizDifficultyConfig = z.infer<typeof QuizDifficultyConfigSchema>;

export const QuizModeSchema = z.enum(['practice', 'exam']);
export type QuizMode = z.infer<typeof QuizModeSchema>;

export const ConfidenceLevelSchema = z.enum(['guess', 'unsure', 'certain']);
export type ConfidenceLevel = z.infer<typeof ConfidenceLevelSchema>;

export const ErrorTagSchema = z.enum(['conceptual', 'memory', 'careless']);
export type ErrorTag = z.infer<typeof ErrorTagSchema>;

export const CognitiveLevelSchema = z.enum([
  'factual',
  'conceptual',
  'application',
  'reasoning',
]);
export type CognitiveLevel = z.infer<typeof CognitiveLevelSchema>;

export const GradingCriterionSchema = z.object({
  concept: z.string(),
  weight: z.number().min(0).max(1),
  required: z.boolean(),
});
export type GradingCriterion = z.infer<typeof GradingCriterionSchema>;

export const MatchingPairSchema = z.object({
  left: z.string(),
  right: z.string(),
});
export type MatchingPair = z.infer<typeof MatchingPairSchema>;

export const SourceReferenceSchema = z.object({
  filename: z.string(),
  page: z.number().int().nullable(),
  section: z.string().nullable(),
  excerpt: z.string().nullable(),
});
export type SourceReference = z.infer<typeof SourceReferenceSchema>;

/**
 * Flat Gemini-friendly schema (avoids discriminatedUnion / oneOf issues in responseJsonSchema).
 */
export const GeminiQuestionSchema = z.object({
  question: z.string(),
  type: QuestionTypeSchema,
  difficulty: DifficultySchema,
  cognitiveLevel: CognitiveLevelSchema,
  topic: z.string(),
  options: z.array(z.string()),
  correctAnswer: z.array(z.string()),
  acceptableAlternatives: z.array(z.string()),
  gradingCriteria: z.array(GradingCriterionSchema),
  partialCreditGuidance: z.string(),
  matchingPairs: z.array(MatchingPairSchema),
  orderingItems: z.array(z.string()),
  explanation: z.string(),
  misconceptionNote: z.string(),
  hints: z.array(z.string()).default([]),
  source: SourceReferenceSchema,
});
export type GeminiQuestion = z.infer<typeof GeminiQuestionSchema>;

export const GeminiQuizResponseSchema = z.object({
  language: z.string(),
  insufficientMaterialNote: z.string().nullable(),
  questions: z.array(GeminiQuestionSchema),
});
export type GeminiQuizResponse = z.infer<typeof GeminiQuizResponseSchema>;

export const QuizQuestionSchema = GeminiQuestionSchema.extend({
  id: z.string(),
  hints: z.array(z.string()).optional(),
  shuffledMatchingRight: z.array(z.string()).optional(),
  shuffledOrderingItems: z.array(z.string()).optional(),
});
export type QuizQuestion = z.infer<typeof QuizQuestionSchema>;

export const UserAnswerSchema = z.object({
  selectedOptions: z.array(z.string()).optional(),
  textAnswer: z.string().optional(),
  blankAnswers: z.array(z.string()).optional(),
  matchedPairs: z.record(z.string(), z.string()).optional(),
  orderedItems: z.array(z.string()).optional(),
  confidence: ConfidenceLevelSchema.optional(),
  hintsUsed: z.number().int().nonnegative().optional(),
  errorTag: ErrorTagSchema.optional(),
  flagged: z.boolean().optional(),
});
export type UserAnswer = z.infer<typeof UserAnswerSchema>;

export const CriterionResultSchema = z.object({
  concept: z.string(),
  met: z.boolean(),
  note: z.string().optional(),
});
export type CriterionResult = z.infer<typeof CriterionResultSchema>;

export const GradingResultSchema = z.object({
  status: z.enum(['correct', 'partial', 'incorrect', 'skipped']),
  score: z.number().min(0).max(1),
  feedback: z.string(),
  misconception: z.string().optional(),
  criteriaResults: z.array(CriterionResultSchema).optional(),
  evaluatedBy: z.enum(['deterministic', 'gemini', 'demo_rubric']),
  overriddenByUser: z.boolean().optional(),
});
export type GradingResult = z.infer<typeof GradingResultSchema>;

export const QuizSessionSchema = z.object({
  id: z.string(),
  collectionId: z.string(),
  collectionTitle: z.string(),
  title: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  completedAt: z.string().optional(),
  status: z.enum(['in_progress', 'completed']),
  mode: QuizModeSchema,
  language: z.string(),
  difficulty: QuizDifficultyConfigSchema,
  generatedBy: z.enum(['gemini', 'demo']),
  model: z.string().optional(),
  insufficientMaterialNote: z.string().nullable().optional(),
  contextTruncated: z.boolean().optional(),
  includedWords: z.number().int().nonnegative().optional(),
  totalWords: z.number().int().nonnegative().optional(),
  sourceDocumentIds: z.array(z.string()),
  studyPrompt: z.string().optional(),
  teacherNotes: z.string().optional(),
  focusTopics: z.array(z.string()),
  questions: z.array(QuizQuestionSchema),
  currentIndex: z.number().int().nonnegative(),
  answers: z.record(z.string(), UserAnswerSchema),
  results: z.record(z.string(), GradingResultSchema),
  elapsedSeconds: z.number().int().nonnegative(),
  timeLimitSeconds: z.number().int().nonnegative().optional(),
});
export type QuizSession = z.infer<typeof QuizSessionSchema>;
