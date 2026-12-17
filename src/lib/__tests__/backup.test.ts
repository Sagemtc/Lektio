import { describe, expect, it } from 'vitest';
import {
  createDemoCollection,
  createDemoQuizSession,
} from '@/lib/demo/sample-data';
import {
  analyzeImportConflicts,
  buildImportOperations,
  parseBackupJson,
} from '@/lib/storage/backup';

function makeSampleExportJson() {
  const col = createDemoCollection();
  const quiz = createDemoQuizSession({ collection: col });
  return {
    col,
    quiz,
    json: JSON.stringify({
      exportedAt: '2026-12-17T12:00:00.000Z',
      schemaVersion: 1,
      app: 'Lektio',
      aiTransparencyNotice: 'Test notice',
      collections: [col],
      quizzes: [{ ...quiz, aiGenerated: false }],
    }),
  };
}

describe('JSON backup validation and conflict handling', () => {
  it('parses a valid Lektio export payload', () => {
    const { json, col, quiz } = makeSampleExportJson();
    const res = parseBackupJson(json);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.collections).toHaveLength(1);
    expect(res.data.collections[0].id).toBe(col.id);
    expect(res.data.quizzes[0].id).toBe(quiz.id);
  });

  it('rejects malformed JSON, unsupported versions, and invalid schemas', () => {
    expect(parseBackupJson('{not json')).toEqual({
      ok: false,
      reason: 'invalid_json',
    });

    expect(
      parseBackupJson(
        JSON.stringify({ schemaVersion: 2, app: 'Lektio', collections: [], quizzes: [] })
      )
    ).toEqual({ ok: false, reason: 'unsupported_version' });

    const wrongApp = parseBackupJson(
      JSON.stringify({ schemaVersion: 1, app: 'OtherApp', collections: [], quizzes: [] })
    );
    expect(wrongApp.ok).toBe(false);
    if (!wrongApp.ok) {
      expect(wrongApp.reason).toBe('invalid_schema');
    }
  });

  it('handles skip, copy (with collectionId remapping), and replace strategies cleanly', () => {
    const { json, col, quiz } = makeSampleExportJson();
    const parsed = parseBackupJson(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const existingCols = new Set([col.id]);
    const existingQuizzes = new Set([quiz.id]);

    const analysis = analyzeImportConflicts(
      parsed.data,
      existingCols,
      existingQuizzes
    );
    expect(analysis.hasConflicts).toBe(true);
    expect(analysis.conflictingCollections).toBe(1);
    expect(analysis.conflictingQuizzes).toBe(1);

    const skipped = buildImportOperations(
      parsed.data,
      existingCols,
      existingQuizzes,
      'skip'
    );
    expect(skipped.collectionsToPut).toHaveLength(0);
    expect(skipped.quizzesToPut).toHaveLength(0);
    expect(skipped.collectionsSkipped).toBe(1);
    expect(skipped.quizzesSkipped).toBe(1);

    const copied = buildImportOperations(
      parsed.data,
      existingCols,
      existingQuizzes,
      'copy'
    );
    expect(copied.collectionsToPut).toHaveLength(1);
    expect(copied.quizzesToPut).toHaveLength(1);
    expect(copied.collectionsToPut[0].id).not.toBe(col.id);
    expect(copied.quizzesToPut[0].id).not.toBe(quiz.id);
    expect(copied.quizzesToPut[0].collectionId).toBe(
      copied.collectionsToPut[0].id
    );
    expect('aiGenerated' in copied.quizzesToPut[0]).toBe(false);

    const replaced = buildImportOperations(
      parsed.data,
      existingCols,
      existingQuizzes,
      'replace'
    );
    expect(replaced.collectionsReplaced).toBe(1);
    expect(replaced.quizzesReplaced).toBe(1);
    expect('aiGenerated' in replaced.quizzesToPut[0]).toBe(false);
  });
});
