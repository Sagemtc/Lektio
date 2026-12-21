import { z } from 'zod';
import { ProcessedDocumentSchema } from './document';
import { QuizQuestionSchema, SourceReferenceSchema } from './quiz';

export const CardStateSchema = z.enum([
  'new',
  'learning',
  'review',
  'relearning',
]);
export type CardState = z.infer<typeof CardStateSchema>;

export const ReviewCardSchema = z.object({
  id: z.string(),
  collectionId: z.string(),
  topic: z.string(),
  front: z.string(),
  back: z.string(),
  source: SourceReferenceSchema.optional(),
  sourceQuestionId: z.string().optional(),
  stability: z.number().nonnegative(),
  difficulty: z.number().min(1).max(10),
  reps: z.number().int().nonnegative(),
  lapses: z.number().int().nonnegative(),
  state: CardStateSchema,
  dueAt: z.string(),
  lastReviewedAt: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ReviewCard = z.infer<typeof ReviewCardSchema>;

export const StudyGuideSectionSchema = z.object({
  heading: z.string(),
  keyPoints: z.array(z.string()),
  formulasOrRules: z.array(z.string()),
  commonPitfalls: z.array(z.string()),
  source: SourceReferenceSchema.optional(),
});
export type StudyGuideSection = z.infer<typeof StudyGuideSectionSchema>;

export const GlossaryItemSchema = z.object({
  term: z.string(),
  definition: z.string(),
});
export type GlossaryItem = z.infer<typeof GlossaryItemSchema>;

export const StudyGuideSchema = z.object({
  id: z.string(),
  collectionId: z.string(),
  title: z.string(),
  language: z.string(),
  generatedBy: z.enum(['gemini', 'demo']),
  model: z.string().optional(),
  executiveSummary: z.string(),
  sections: z.array(StudyGuideSectionSchema),
  quickGlossary: z.array(GlossaryItemSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type StudyGuide = z.infer<typeof StudyGuideSchema>;

export const TutorRoleSchema = z.enum(['user', 'assistant']);
export type TutorRole = z.infer<typeof TutorRoleSchema>;

export const TutorMessageSchema = z.object({
  role: TutorRoleSchema,
  content: z.string(),
});
export type TutorMessage = z.infer<typeof TutorMessageSchema>;

export const TutorChatRequestSchema = z.object({
  question: QuizQuestionSchema,
  studentAnswer: z.string().optional(),
  history: z.array(TutorMessageSchema),
  userMessage: z.string(),
  sourceExcerpt: z.string().optional(),
  language: z.string(),
});
export type TutorChatRequest = z.infer<typeof TutorChatRequestSchema>;

export const TutorChatResponseSchema = z.object({
  reply: z.string(),
  followUpPrompts: z.array(z.string()),
});
export type TutorChatResponse = z.infer<typeof TutorChatResponseSchema>;

export const FeynmanVerdictSchema = z.enum([
  'mastered',
  'almost',
  'needs_work',
]);
export type FeynmanVerdict = z.infer<typeof FeynmanVerdictSchema>;

export const FeynmanCheckRequestSchema = z.object({
  collectionTitle: z.string(),
  topic: z.string(),
  explanation: z.string(),
  referenceExcerpt: z.string().optional(),
  language: z.string(),
});
export type FeynmanCheckRequest = z.infer<typeof FeynmanCheckRequestSchema>;

export const FeynmanCheckResponseSchema = z.object({
  clarityScore: z.number().min(0).max(100),
  verdict: FeynmanVerdictSchema,
  strengths: z.array(z.string()),
  missingOrInaccurate: z.array(z.string()),
  nextStepTip: z.string(),
  refinedExplanation: z.string(),
});
export type FeynmanCheckResponse = z.infer<typeof FeynmanCheckResponseSchema>;

export const GenerateStudyGuideRequestSchema = z.object({
  collectionId: z.string(),
  collectionTitle: z.string(),
  documents: z.array(ProcessedDocumentSchema),
  studyPrompt: z.string().optional(),
  teacherNotes: z.string().optional(),
  focusTopics: z.array(z.string()),
  language: z.string(),
});
export type GenerateStudyGuideRequest = z.infer<
  typeof GenerateStudyGuideRequestSchema
>;

export const GenerateFlashcardsRequestSchema = z.object({
  collectionId: z.string(),
  collectionTitle: z.string(),
  documents: z.array(ProcessedDocumentSchema),
  studyPrompt: z.string().optional(),
  teacherNotes: z.string().optional(),
  focusTopics: z.array(z.string()),
  cardCount: z.number().int().min(1).max(20).default(8),
  language: z.string().default('auto'),
});
export type GenerateFlashcardsRequest = z.infer<
  typeof GenerateFlashcardsRequestSchema
>;
