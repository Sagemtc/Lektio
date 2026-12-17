import type {
  GradingResult,
  QuizQuestion,
  UserAnswer,
} from '@/lib/schemas/quiz';

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/[!?;:"']/g, '')
    .replace(/,(?!\d)/g, '')
    .replace(/\.(?!\d)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseSimpleNumericValue(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\s+/g, '');
  if (!cleaned) return null;

  const fractionMatch = cleaned.match(/^([+-]?\d+(?:\.\d+)?)\/([+-]?\d+(?:\.\d+)?)$/);
  if (fractionMatch) {
    const num = Number(fractionMatch[1]);
    const den = Number(fractionMatch[2]);
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
      return num / den;
    }
    return null;
  }

  if (/^[+-]?\d+(?:\.\d+)?$/.test(cleaned)) {
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

function isBlankMatch(userVal: string, accepted: string[]): boolean {
  const normUser = normalizeText(userVal);
  if (!normUser) return false;
  const userNum = parseSimpleNumericValue(userVal);

  for (const candidate of accepted) {
    const normCand = normalizeText(candidate);
    if (!normCand) continue;
    if (normUser === normCand) return true;

    if (userNum !== null) {
      const candNum = parseSimpleNumericValue(candidate);
      if (candNum !== null && Math.abs(userNum - candNum) <= 1e-9) {
        return true;
      }
    }

    // Tolerate 1-char typo strictly for purely alphabetic prose terms (>= 6 chars)
    if (
      normCand.length >= 6 &&
      /^[a-z\u00C0-\u024F\s]+$/i.test(normCand) &&
      /^[a-z\u00C0-\u024F\s]+$/i.test(normUser) &&
      levenshtein(normUser, normCand) <= 1
    ) {
      return true;
    }
  }
  return false;
}

export function gradeDeterministicQuestion(
  question: QuizQuestion,
  answer: UserAnswer,
  language = 'en'
): GradingResult {
  const isDe = language.toLowerCase().startsWith('de');

  if (question.type === 'single_choice' || question.type === 'true_false') {
    const selected = answer.selectedOptions?.[0] ?? '';
    const expected = question.correctAnswer[0] ?? '';
    const isCorrect =
      normalizeText(selected) !== '' &&
      normalizeText(selected) === normalizeText(expected);

    return {
      status: isCorrect ? 'correct' : 'incorrect',
      score: isCorrect ? 1 : 0,
      feedback: isCorrect
        ? isDe
          ? 'Richtig! Deine Auswahl trifft den Kernpunkt aus dem Material.'
          : 'Correct! Your selection matches the source material.'
        : isDe
          ? 'Nicht ganz richtig.'
          : 'Not quite right.',
      misconception: isCorrect ? undefined : question.misconceptionNote || undefined,
      evaluatedBy: 'deterministic',
    };
  }

  if (question.type === 'multiple_select') {
    const selected = new Set(
      (answer.selectedOptions ?? []).map((s) => normalizeText(s))
    );
    const expected = new Set(
      question.correctAnswer.map((s) => normalizeText(s))
    );

    let truePositives = 0;
    let falsePositives = 0;
    for (const s of selected) {
      if (expected.has(s)) truePositives++;
      else falsePositives++;
    }

    const allCorrect =
      truePositives === expected.size && falsePositives === 0;
    if (allCorrect) {
      return {
        status: 'correct',
        score: 1,
        feedback: isDe
          ? 'Richtig! Alle zutreffenden Aussagen wurden ausgewählt.'
          : 'Correct! You selected every accurate statement.',
        evaluatedBy: 'deterministic',
      };
    }

    const rawScore = Math.max(
      0,
      (truePositives - falsePositives * 0.5) / Math.max(1, expected.size)
    );
    const rounded = Math.round(rawScore * 100) / 100;

    if (rounded >= 0.5 && falsePositives === 0) {
      return {
        status: 'partial',
        score: rounded,
        feedback: isDe
          ? `Teilweise richtig (${truePositives} von ${expected.size} richtigen Antworten ausgewählt).`
          : `Partially correct (${truePositives} of ${expected.size} correct options selected).`,
        misconception: question.misconceptionNote || undefined,
        evaluatedBy: 'deterministic',
      };
    }

    return {
      status: 'incorrect',
      score: 0,
      feedback: isDe ? 'Nicht ganz richtig.' : 'Not quite right.',
      misconception: question.misconceptionNote || undefined,
      evaluatedBy: 'deterministic',
    };
  }

  if (question.type === 'fill_in_blank') {
    const userBlanks = answer.blankAnswers ?? [];
    const expectedBlanks = question.correctAnswer;
    let matchedCount = 0;

    expectedBlanks.forEach((expected, idx) => {
      const accepted = [
        expected,
        ...(idx === 0 ? question.acceptableAlternatives : []),
      ];
      if (isBlankMatch(userBlanks[idx] ?? '', accepted)) {
        matchedCount++;
      }
    });

    if (matchedCount === expectedBlanks.length && expectedBlanks.length > 0) {
      return {
        status: 'correct',
        score: 1,
        feedback: isDe
          ? 'Richtig! Alle Lücken wurden korrekt ausgefüllt.'
          : 'Correct! All blanks match the expected terms.',
        evaluatedBy: 'deterministic',
      };
    }

    if (matchedCount > 0 && expectedBlanks.length > 1) {
      const score = Math.round((matchedCount / expectedBlanks.length) * 100) / 100;
      return {
        status: 'partial',
        score,
        feedback: isDe
          ? `Teilweise richtig (${matchedCount} von ${expectedBlanks.length} Lücken korrekt).`
          : `Partially correct (${matchedCount} of ${expectedBlanks.length} blanks correct).`,
        misconception: question.misconceptionNote || undefined,
        evaluatedBy: 'deterministic',
      };
    }

    return {
      status: 'incorrect',
      score: 0,
      feedback: isDe ? 'Nicht ganz richtig.' : 'Not quite right.',
      misconception: question.misconceptionNote || undefined,
      evaluatedBy: 'deterministic',
    };
  }

  if (question.type === 'matching') {
    const pairs = question.matchingPairs;
    const userMap = answer.matchedPairs ?? {};
    let correctPairs = 0;
    for (const pair of pairs) {
      if (normalizeText(userMap[pair.left] ?? '') === normalizeText(pair.right)) {
        correctPairs++;
      }
    }

    if (correctPairs === pairs.length && pairs.length > 0) {
      return {
        status: 'correct',
        score: 1,
        feedback: isDe
          ? 'Richtig! Alle Paare wurden korrekt zugeordnet.'
          : 'Correct! All pairs are matched accurately.',
        evaluatedBy: 'deterministic',
      };
    }

    const score = pairs.length > 0 ? Math.round((correctPairs / pairs.length) * 100) / 100 : 0;
    if (score >= 0.5) {
      return {
        status: 'partial',
        score,
        feedback: isDe
          ? `Teilweise richtig (${correctPairs} von ${pairs.length} Zuordnungen korrekt).`
          : `Partially correct (${correctPairs} of ${pairs.length} pairs matched).`,
        misconception: question.misconceptionNote || undefined,
        evaluatedBy: 'deterministic',
      };
    }

    return {
      status: 'incorrect',
      score: 0,
      feedback: isDe ? 'Nicht ganz richtig.' : 'Not quite right.',
      misconception: question.misconceptionNote || undefined,
      evaluatedBy: 'deterministic',
    };
  }

  if (question.type === 'ordering') {
    const expected = question.orderingItems;
    const userOrder = answer.orderedItems ?? [];
    let exactMatches = 0;
    expected.forEach((item, idx) => {
      if (normalizeText(userOrder[idx] ?? '') === normalizeText(item)) {
        exactMatches++;
      }
    });

    if (exactMatches === expected.length && expected.length > 0) {
      return {
        status: 'correct',
        score: 1,
        feedback: isDe
          ? 'Richtig! Die Reihenfolge stimmt vollständig.'
          : 'Correct! The sequence is in the right order.',
        evaluatedBy: 'deterministic',
      };
    }

    const score =
      expected.length > 0
        ? Math.round((exactMatches / expected.length) * 100) / 100
        : 0;
    if (score >= 0.5) {
      return {
        status: 'partial',
        score,
        feedback: isDe
          ? `Teilweise richtig (${exactMatches} von ${expected.length} Schritten an der richtigen Position).`
          : `Partially correct (${exactMatches} of ${expected.length} items in the right position).`,
        misconception: question.misconceptionNote || undefined,
        evaluatedBy: 'deterministic',
      };
    }

    return {
      status: 'incorrect',
      score: 0,
      feedback: isDe ? 'Nicht ganz richtig.' : 'Not quite right.',
      misconception: question.misconceptionNote || undefined,
      evaluatedBy: 'deterministic',
    };
  }

  // Fallback for short_answer if called without API
  return gradeShortAnswerDemoRubric(question, answer.textAnswer ?? '', language);
}

/**
 * Local concept-matching rubric grader used ONLY in Demo Mode when GEMINI_API_KEY is unset.
 */
export function gradeShortAnswerDemoRubric(
  question: QuizQuestion,
  studentAnswer: string,
  language = 'en'
): GradingResult {
  const isDe = language.toLowerCase().startsWith('de');
  const normAnswer = normalizeText(studentAnswer);
  if (!normAnswer || normAnswer.length < 3) {
    return {
      status: 'incorrect',
      score: 0,
      feedback: isDe
        ? 'Bitte gib eine ausführlichere Antwort ein.'
        : 'Please provide a more complete written answer.',
      misconception: question.misconceptionNote || undefined,
      criteriaResults: question.gradingCriteria.map((c) => ({
        concept: c.concept,
        met: false,
      })),
      evaluatedBy: 'demo_rubric',
    };
  }

  const criteria =
    question.gradingCriteria.length > 0
      ? question.gradingCriteria
      : [
          {
            concept: question.correctAnswer[0] ?? '',
            weight: 1,
            required: true,
          },
        ];

  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'which',
    'der', 'die', 'das', 'und', 'oder', 'mit', 'für', 'von', 'ein', 'eine',
  ]);

  let earnedWeight = 0;
  let totalWeight = 0;

  const criteriaResults = criteria.map((criterion) => {
    const tokens = normalizeText(criterion.concept)
      .split(' ')
      .filter((t) => t.length >= 4 && !stopWords.has(t));
    const matchedTokens = tokens.filter((t) => normAnswer.includes(t));
    const met =
      tokens.length === 0
        ? normAnswer.length >= 12
        : matchedTokens.length >= Math.max(1, Math.ceil(tokens.length * 0.4));

    const w = criterion.weight || 1 / criteria.length;
    totalWeight += w;
    if (met) earnedWeight += w;

    return {
      concept: criterion.concept,
      met,
    };
  });

  const score =
    totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) / 100 : 0;

  if (score >= 0.8) {
    return {
      status: 'correct',
      score: 1,
      feedback: isDe
        ? 'Richtig! (Demo-Bewertung: Schlüsselkonzepte erkannt.)'
        : 'Correct! (Demo rubric: key concepts identified.)',
      criteriaResults,
      evaluatedBy: 'demo_rubric',
    };
  }

  if (score >= 0.4) {
    return {
      status: 'partial',
      score,
      feedback: isDe
        ? 'Teilweise richtig. Einige zentrale Konzepte fehlen noch in deiner Erklärung.'
        : 'Partially correct. Some key concepts from the rubric are still missing.',
      misconception: question.misconceptionNote || undefined,
      criteriaResults,
      evaluatedBy: 'demo_rubric',
    };
  }

  return {
    status: 'incorrect',
    score: 0,
    feedback: isDe
      ? 'Nicht ganz richtig. Vergleiche deine Antwort mit den Bewertungskriterien.'
      : 'Not quite right. Compare your response with the rubric criteria below.',
    misconception: question.misconceptionNote || undefined,
    criteriaResults,
    evaluatedBy: 'demo_rubric',
  };
}
