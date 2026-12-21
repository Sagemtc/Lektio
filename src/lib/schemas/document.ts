import { z } from 'zod';

export const DocumentFileTypeSchema = z.enum([
  'pdf',
  'docx',
  'pptx',
  'txt',
  'md',
  'image',
]);
export type DocumentFileType = z.infer<typeof DocumentFileTypeSchema>;

export const DocumentSectionSchema = z.object({
  id: z.string(),
  documentId: z.string(),
  filename: z.string(),
  page: z.number().int().positive().optional(),
  pageLabel: z.string().optional(),
  heading: z.string().optional(),
  content: z.string(),
  wordCount: z.number().int().nonnegative(),
});
export type DocumentSection = z.infer<typeof DocumentSectionSchema>;

export const ProcessedDocumentSchema = z.object({
  id: z.string(),
  filename: z.string(),
  fileType: DocumentFileTypeSchema,
  sizeBytes: z.number().int().nonnegative(),
  pageCount: z.number().int().positive().optional(),
  wordCount: z.number().int().nonnegative(),
  sections: z.array(DocumentSectionSchema),
  detectedTopics: z.array(z.string()),
  extractedAt: z.string(),
});
export type ProcessedDocument = z.infer<typeof ProcessedDocumentSchema>;

export const LearningCollectionSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  description: z.string().optional(),
  studyPrompt: z.string().optional(),
  teacherNotes: z.string().optional(),
  examDate: z.string().optional(),
  targetGrade: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  documents: z.array(ProcessedDocumentSchema),
  topics: z.array(z.string()),
  isDemo: z.boolean().optional(),
});
export type LearningCollection = z.infer<typeof LearningCollectionSchema>;
