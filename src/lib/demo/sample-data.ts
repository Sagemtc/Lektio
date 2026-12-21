import type { LearningCollection, ProcessedDocument } from '@/lib/schemas/document';
import type {
  GeminiQuestion,
  QuestionType,
  QuizDifficultyConfig,
  QuizMode,
  QuizSession,
} from '@/lib/schemas/quiz';
import { validateAndNormalizeQuestions } from '@/lib/quiz/normalize';
import { countWords } from '@/lib/utils';

const LECTURE_MD = `# Cellular Respiration & Metabolic Pathways

## Overview of Cellular Respiration
Cellular respiration is the set of metabolic reactions that convert biochemical energy from nutrients into adenosine triphosphate (ATP), releasing waste products. In aerobic respiration, oxygen serves as the final electron acceptor, allowing cells to extract far more energy per glucose molecule than anaerobic fermentation.

## Glycolysis
Glycolysis takes place in the cytosol and does not require oxygen. A single six-carbon glucose molecule is split into two three-carbon pyruvate molecules. During the energy-investment phase, two ATP molecules are consumed to phosphorylate glucose. During the energy-payoff phase, four ATP molecules and two NADH molecules are produced, yielding a net gain of 2 ATP and 2 NADH per glucose.

## Pyruvate Oxidation and the Citric Acid Cycle
In eukaryotic cells, pyruvate enters the mitochondrial matrix, where the pyruvate dehydrogenase complex converts it into acetyl-CoA, releasing CO2 and generating NADH. Acetyl-CoA then enters the citric acid cycle (Krebs cycle), where each turn oxidizes the two-carbon acetyl group into two CO2 molecules while producing 3 NADH, 1 FADH2, and 1 GTP (or ATP) via substrate-level phosphorylation.

## Oxidative Phosphorylation and Chemiosmosis
NADH and FADH2 donate high-energy electrons to the electron transport chain (ETC) embedded in the inner mitochondrial membrane. As electrons pass through Complexes I, III, and IV, protons (H+) are pumped from the mitochondrial matrix into the intermembrane space, establishing an electrochemical proton gradient. ATP synthase harnesses this proton-motive force to phosphorylate ADP into ATP—a process called chemiosmosis. Oxygen acts as the terminal electron acceptor at Complex IV, combining with electrons and protons to form water.`;

const LAB_NOTES_TXT = `Glycolysis & Fermentation Lab Notes

Phosphofructokinase-1 (PFK-1) Regulation
PFK-1 catalyzes the committed step of glycolysis, converting fructose-6-phosphate into fructose-1,6-bisphosphate. High intracellular ATP and citrate allosterically inhibit PFK-1, slowing glycolysis when energy is abundant. Conversely, AMP and fructose-2,6-bisphosphate activate PFK-1 when the cell needs ATP.

Anaerobic Fermentation
When oxygen is scarce, the electron transport chain stalls and NADH cannot be re-oxidized to NAD+ at Complex I. Without NAD+, glycolysis would halt at glyceraldehyde-3-phosphate dehydrogenase. Fermentation regenerates NAD+ by transferring electrons from NADH onto pyruvate (producing lactate in muscle cells) or acetaldehyde (producing ethanol and CO2 in yeast).`;

export function createDemoCollection(): LearningCollection {
  const now = new Date().toISOString();
  const doc1Id = 'demo-doc-respiration';
  const doc2Id = 'demo-doc-lab-notes';

  const doc1: ProcessedDocument = {
    id: doc1Id,
    filename: 'cellular-respiration-lecture.md',
    fileType: 'md',
    sizeBytes: new TextEncoder().encode(LECTURE_MD).length,
    wordCount: countWords(LECTURE_MD),
    extractedAt: now,
    detectedTopics: [
      'Overview of Cellular Respiration',
      'Glycolysis',
      'Pyruvate Oxidation and the Citric Acid Cycle',
      'Oxidative Phosphorylation and Chemiosmosis',
    ],
    sections: [
      {
        id: `${doc1Id}-s1`,
        documentId: doc1Id,
        filename: 'cellular-respiration-lecture.md',
        page: 1,
        pageLabel: 'Section 1',
        heading: 'Overview of Cellular Respiration',
        content:
          'Cellular respiration converts biochemical energy from nutrients into ATP. In aerobic respiration, oxygen serves as the final electron acceptor.',
        wordCount: 22,
      },
      {
        id: `${doc1Id}-s2`,
        documentId: doc1Id,
        filename: 'cellular-respiration-lecture.md',
        page: 2,
        pageLabel: 'Section 2',
        heading: 'Glycolysis',
        content:
          'Glycolysis takes place in the cytosol and does not require oxygen. One glucose is split into two pyruvate molecules, consuming 2 ATP and producing 4 ATP and 2 NADH for a net gain of 2 ATP and 2 NADH.',
        wordCount: 38,
      },
      {
        id: `${doc1Id}-s3`,
        documentId: doc1Id,
        filename: 'cellular-respiration-lecture.md',
        page: 3,
        pageLabel: 'Section 3',
        heading: 'Pyruvate Oxidation and the Citric Acid Cycle',
        content:
          'Pyruvate enters the mitochondrial matrix and is converted into acetyl-CoA, releasing CO2 and generating NADH. Each turn of the citric acid cycle produces 3 NADH, 1 FADH2, 1 GTP/ATP, and 2 CO2.',
        wordCount: 34,
      },
      {
        id: `${doc1Id}-s4`,
        documentId: doc1Id,
        filename: 'cellular-respiration-lecture.md',
        page: 4,
        pageLabel: 'Section 4',
        heading: 'Oxidative Phosphorylation and Chemiosmosis',
        content:
          'Electrons from NADH and FADH2 drive proton pumping into the intermembrane space. ATP synthase uses this proton-motive force to synthesize ATP. Oxygen is the terminal electron acceptor at Complex IV, forming water.',
        wordCount: 33,
      },
    ],
  };

  const doc2: ProcessedDocument = {
    id: doc2Id,
    filename: 'glycolysis-lab-notes.txt',
    fileType: 'txt',
    sizeBytes: new TextEncoder().encode(LAB_NOTES_TXT).length,
    wordCount: countWords(LAB_NOTES_TXT),
    extractedAt: now,
    detectedTopics: [
      'Phosphofructokinase-1 (PFK-1) Regulation',
      'Anaerobic Fermentation',
    ],
    sections: [
      {
        id: `${doc2Id}-s1`,
        documentId: doc2Id,
        filename: 'glycolysis-lab-notes.txt',
        page: 1,
        pageLabel: 'Section 1',
        heading: 'Phosphofructokinase-1 (PFK-1) Regulation',
        content:
          'PFK-1 catalyzes the committed step of glycolysis. High ATP and citrate inhibit PFK-1, whereas AMP and fructose-2,6-bisphosphate activate it.',
        wordCount: 21,
      },
      {
        id: `${doc2Id}-s2`,
        documentId: doc2Id,
        filename: 'glycolysis-lab-notes.txt',
        page: 2,
        pageLabel: 'Section 2',
        heading: 'Anaerobic Fermentation',
        content:
          'When oxygen is scarce, fermentation regenerates NAD+ from NADH so glycolysis can continue without stalling.',
        wordCount: 16,
      },
    ],
  };

  return {
    id: 'demo-collection-respiration',
    title: 'Cellular Respiration & Metabolic Pathways (Demo)',
    description:
      'Sample multi-document study collection demonstrating all 7 interactive question types.',
    createdAt: now,
    updatedAt: now,
    documents: [doc1, doc2],
    topics: [
      'Glycolysis',
      'Citric Acid Cycle',
      'Oxidative Phosphorylation',
      'PFK-1 Regulation',
      'Anaerobic Fermentation',
    ],
    isDemo: true,
  };
}

const DEMO_QUESTION_BANK: GeminiQuestion[] = [
  {
    question:
      'What is the net yield of ATP and NADH from glycolysis per single molecule of glucose?',
    type: 'single_choice',
    difficulty: 'easy',
    cognitiveLevel: 'factual',
    topic: 'Glycolysis',
    options: [
      '2 ATP and 2 NADH',
      '4 ATP and 2 NADH',
      '2 ATP and 4 NADH',
      '32 ATP and 2 FADH2',
    ],
    correctAnswer: ['2 ATP and 2 NADH'],
    acceptableAlternatives: [],
    gradingCriteria: [],
    partialCreditGuidance: '',
    matchingPairs: [],
    orderingItems: [],
    explanation:
      'Glycolysis consumes 2 ATP during the energy-investment phase and produces 4 ATP and 2 NADH in the payoff phase, resulting in a net gain of 2 ATP and 2 NADH. Overall aerobic respiration follows $\\text{C}_6\\text{H}_{12}\\text{O}_6 + 6\\text{O}_2 \\to 6\\text{CO}_2 + 6\\text{H}_2\\text{O} + \\text{ATP}$.',
    misconceptionNote:
      '4 ATP is the gross yield, not the net yield after subtracting the 2 ATP invested initially.',
    hints: [
      'Separate the energy-investment phase from the energy-payoff phase.',
      'Subtract the 2 ATP consumed upfront from the 4 ATP generated.',
    ],
    source: {
      filename: 'cellular-respiration-lecture.md',
      page: 2,
      section: 'Glycolysis',
      excerpt:
        'yielding a net gain of 2 ATP and 2 NADH per glucose.',
    },
  },
  {
    question:
      'Which of the following molecules allosterically INHIBIT phosphofructokinase-1 (PFK-1) when cellular energy is abundant?',
    type: 'multiple_select',
    difficulty: 'medium',
    cognitiveLevel: 'conceptual',
    topic: 'PFK-1 Regulation',
    options: ['ATP', 'Citrate', 'AMP', 'Fructose-2,6-bisphosphate'],
    correctAnswer: ['ATP', 'Citrate'],
    acceptableAlternatives: [],
    gradingCriteria: [],
    partialCreditGuidance: '',
    matchingPairs: [],
    orderingItems: [],
    explanation:
      'High intracellular ATP and citrate signal that energy and biosynthetic intermediates are plentiful, so both allosterically inhibit PFK-1. AMP and fructose-2,6-bisphosphate activate it.',
    misconceptionNote:
      'AMP accumulates when ATP is depleted, so AMP acts as an activator rather than an inhibitor.',
    hints: [
      'Think about which molecules signal that the cell already has plenty of energy.',
      'ATP hydrolysis follows $\\text{ATP} \\to \\text{ADP} + \\text{P}_i$, so rising AMP means energy is LOW.',
    ],
    source: {
      filename: 'glycolysis-lab-notes.txt',
      page: 1,
      section: 'Phosphofructokinase-1 (PFK-1) Regulation',
      excerpt:
        'High intracellular ATP and citrate allosterically inhibit PFK-1, slowing glycolysis when energy is abundant.',
    },
  },
  {
    question:
      'True or False: Glycolysis requires molecular oxygen (O2) to convert glucose into pyruvate.',
    type: 'true_false',
    difficulty: 'easy',
    cognitiveLevel: 'factual',
    topic: 'Glycolysis',
    options: ['True', 'False'],
    correctAnswer: ['False'],
    acceptableAlternatives: [],
    gradingCriteria: [],
    partialCreditGuidance: '',
    matchingPairs: [],
    orderingItems: [],
    explanation:
      'Glycolysis occurs in the cytosol and does not require oxygen, which is why it functions in both aerobic and anaerobic conditions.',
    misconceptionNote:
      'Oxygen is required later as the terminal electron acceptor in oxidative phosphorylation, not during glycolysis itself.',
    hints: [
      'Can cells still make small amounts of ATP during oxygen-poor anaerobic conditions?',
      'Which organelle actually uses molecular oxygen as the final electron acceptor?',
    ],
    source: {
      filename: 'cellular-respiration-lecture.md',
      page: 2,
      section: 'Glycolysis',
      excerpt:
        'Glycolysis takes place in the cytosol and does not require oxygen.',
    },
  },
  {
    question:
      'Explain why anaerobic fermentation is essential for cells to keep running glycolysis when oxygen is unavailable.',
    type: 'short_answer',
    difficulty: 'medium',
    cognitiveLevel: 'reasoning',
    topic: 'Anaerobic Fermentation',
    options: [],
    correctAnswer: [
      'Fermentation oxidizes NADH back into NAD+, which is required as an electron acceptor for glycolysis to continue without stalling.',
    ],
    acceptableAlternatives: [
      'It regenerates NAD+ from NADH so glyceraldehyde-3-phosphate dehydrogenase can keep working.',
    ],
    gradingCriteria: [
      {
        concept: 'Regenerates NAD+ from NADH',
        weight: 0.6,
        required: true,
      },
      {
        concept: 'Allows glycolysis to continue when the electron transport chain stalls',
        weight: 0.4,
        required: true,
      },
    ],
    partialCreditGuidance:
      'Award partial credit if the student mentions regenerating NAD+ or NADH recycling without explaining why glycolysis depends on it.',
    matchingPairs: [],
    orderingItems: [],
    explanation:
      'Without oxygen, the electron transport chain stops and NADH cannot be re-oxidized at Complex I. Fermentation transfers electrons from NADH to pyruvate or acetaldehyde, regenerating the NAD+ pool needed for glycolysis.',
    misconceptionNote:
      'Fermentation itself does not generate additional ATP; its critical role is regenerating NAD+.',
    hints: [
      'What electron carrier does glycolysis run out of if the ETC stalls?',
      'Think about what happens to NADH when Complex I cannot accept electrons.',
    ],
    source: {
      filename: 'glycolysis-lab-notes.txt',
      page: 2,
      section: 'Anaerobic Fermentation',
      excerpt:
        'Fermentation regenerates NAD+ by transferring electrons from NADH onto pyruvate.',
    },
  },
  {
    question:
      'During oxidative phosphorylation, ___ serves as the terminal electron acceptor at Complex IV, combining with electrons and protons to form water.',
    type: 'fill_in_blank',
    difficulty: 'easy',
    cognitiveLevel: 'factual',
    topic: 'Oxidative Phosphorylation',
    options: [],
    correctAnswer: ['oxygen'],
    acceptableAlternatives: ['O2', 'molecular oxygen'],
    gradingCriteria: [],
    partialCreditGuidance: '',
    matchingPairs: [],
    orderingItems: [],
    explanation:
      'Oxygen (O2) accepts electrons at Complex IV of the electron transport chain and combines with protons to form H2O.',
    misconceptionNote:
      'CO2 is released during pyruvate oxidation and the citric acid cycle, whereas O2 is consumed at Complex IV.',
    hints: [
      'Which gas do aerobic organisms breathe in specifically for cellular respiration?',
      'What combines with electrons and $H^+$ ions at Complex IV to yield $\\text{H}_2\\text{O}$?',
    ],
    source: {
      filename: 'cellular-respiration-lecture.md',
      page: 4,
      section: 'Oxidative Phosphorylation and Chemiosmosis',
      excerpt:
        'Oxygen acts as the terminal electron acceptor at Complex IV, combining with electrons and protons to form water.',
    },
  },
  {
    question:
      'Match each metabolic stage or enzyme with its primary cellular location or role.',
    type: 'matching',
    difficulty: 'medium',
    cognitiveLevel: 'conceptual',
    topic: 'Citric Acid Cycle',
    options: [],
    correctAnswer: [],
    acceptableAlternatives: [],
    gradingCriteria: [],
    partialCreditGuidance: '',
    matchingPairs: [
      { left: 'Glycolysis', right: 'Occurs in the cytosol' },
      { left: 'Citric acid cycle', right: 'Occurs in the mitochondrial matrix' },
      { left: 'ATP synthase', right: 'Uses proton-motive force to make ATP' },
      { left: 'PFK-1', right: 'Catalyzes committed step of glycolysis' },
    ],
    orderingItems: [],
    explanation:
      'Glycolysis takes place in the cytosol, the citric acid cycle in the mitochondrial matrix, ATP synthase drives chemiosmosis across the inner membrane, and PFK-1 regulates the committed step of glycolysis.',
    misconceptionNote:
      'Remember that glycolysis is cytosolic, whereas both pyruvate oxidation and the citric acid cycle occur inside the mitochondrial matrix.',
    hints: [
      'Start with the one stage that happens outside the mitochondria.',
      'Pair the two enzymes (ATP synthase and PFK-1) with the action words in the right column.',
    ],
    source: {
      filename: 'cellular-respiration-lecture.md',
      page: 3,
      section: 'Pyruvate Oxidation and the Citric Acid Cycle',
      excerpt:
        'In eukaryotic cells, pyruvate enters the mitochondrial matrix...',
    },
  },
  {
    question:
      'Arrange the stages of aerobic cellular respiration in the correct chronological sequence from glucose breakdown to ATP synthesis.',
    type: 'ordering',
    difficulty: 'medium',
    cognitiveLevel: 'application',
    topic: 'Oxidative Phosphorylation',
    options: [],
    correctAnswer: [],
    acceptableAlternatives: [],
    gradingCriteria: [],
    partialCreditGuidance: '',
    matchingPairs: [],
    orderingItems: [
      'Glycolysis converts glucose into pyruvate in the cytosol',
      'Pyruvate is oxidized to acetyl-CoA in the mitochondrial matrix',
      'The citric acid cycle generates NADH and FADH2',
      'The electron transport chain and ATP synthase produce ATP via chemiosmosis',
    ],
    explanation:
      'Aerobic respiration proceeds sequentially from cytosolic glycolysis to mitochondrial pyruvate oxidation, the citric acid cycle, and finally oxidative phosphorylation.',
    misconceptionNote:
      'Pyruvate must be converted to acetyl-CoA before entering the citric acid cycle.',
    hints: [
      'Follow the carbon molecule: it begins as glucose in the cytosol.',
      'Pyruvate must become acetyl-CoA before the citric acid cycle can generate NADH/FADH2 for the ETC.',
    ],
    source: {
      filename: 'cellular-respiration-lecture.md',
      page: 4,
      section: 'Oxidative Phosphorylation and Chemiosmosis',
      excerpt:
        'NADH and FADH2 donate high-energy electrons to the electron transport chain...',
    },
  },
];

const DEMO_MATH_TOPIC_BANK: GeminiQuestion[] = [
  {
    question:
      'For the quadratic equation x² - 5x + 6 = 0, what are the real solutions for x?',
    type: 'single_choice',
    difficulty: 'easy',
    cognitiveLevel: 'application',
    topic: 'Quadratic Equations',
    options: [
      'x = 2 and x = 3',
      'x = -2 and x = -3',
      'x = 1 and x = 6',
      'x = -1 and x = 6',
    ],
    correctAnswer: ['x = 2 and x = 3'],
    acceptableAlternatives: [],
    gradingCriteria: [],
    partialCreditGuidance: '',
    matchingPairs: [],
    orderingItems: [],
    explanation:
      'Factoring $x^2 - 5x + 6 = 0$ gives $(x - 2)(x - 3) = 0$, because $(-2) + (-3) = -5$ and $(-2)(-3) = 6$. Setting each factor to zero yields $x = 2$ and $x = 3$.',
    misconceptionNote:
      'Watch the signs when factoring: (x - 2)(x - 3) = 0 has positive roots x = 2 and x = 3, not -2 and -3.',
    hints: [
      'Find two numbers whose product is +6 and whose sum is -5.',
      'Once factored as $(x - r)(x - s) = 0$, remember to flip the sign when solving for $x$.',
    ],
    source: {
      filename: 'Mathematics — Topic Practice (Demo)',
      page: null,
      section: 'Factoring Quadratic Equations',
      excerpt: 'For x² + px + q = 0, find r and s such that r + s = p and r·s = q.',
    },
  },
  {
    question:
      'Compute the discriminant Δ = b² - 4ac of 2x² - 4x + 2 = 0. Enter the exact numeric value: ___',
    type: 'fill_in_blank',
    difficulty: 'medium',
    cognitiveLevel: 'application',
    topic: 'Discriminant',
    options: [],
    correctAnswer: ['0'],
    acceptableAlternatives: ['0.0', '0,0'],
    gradingCriteria: [],
    partialCreditGuidance: '',
    matchingPairs: [],
    orderingItems: [],
    explanation:
      'With $a = 2$, $b = -4$, and $c = 2$, $\\Delta = (-4)^2 - 4(2)(2) = 16 - 16 = 0$. A discriminant of 0 means the equation has exactly one repeated real root ($x = 1$).',
    misconceptionNote:
      'Squaring b = -4 produces +16, not -16.',
    hints: [
      'Identify the coefficients: $a = 2$, $b = -4$, $c = 2$.',
      'Watch the sign of $(-4)^2$: squaring a negative gives a positive number.',
    ],
    source: {
      filename: 'Mathematics — Topic Practice (Demo)',
      page: null,
      section: 'Quadratic Formula & Discriminant',
      excerpt: 'Δ = b² - 4ac determines the number of real solutions: Δ > 0 (two), Δ = 0 (one repeated), Δ < 0 (none).',
    },
  },
  {
    question:
      'Which statements are ALWAYS true for a parabola f(x) = a(x - h)² + k with a > 0?',
    type: 'multiple_select',
    difficulty: 'medium',
    cognitiveLevel: 'conceptual',
    topic: 'Vertex Form',
    options: [
      'The parabola opens upward',
      'The vertex is located at (h, k)',
      'The function has a global maximum at x = h',
      'If k > 0, the graph has no real x-intercepts',
    ],
    correctAnswer: [
      'The parabola opens upward',
      'The vertex is located at (h, k)',
      'If k > 0, the graph has no real x-intercepts',
    ],
    acceptableAlternatives: [],
    gradingCriteria: [],
    partialCreditGuidance: '',
    matchingPairs: [],
    orderingItems: [],
    explanation:
      'Because a > 0, the parabola opens upward with a global minimum at vertex (h, k). When the minimum value k is strictly positive, f(x) ≥ k > 0 for all real x, so it never crosses the x-axis.',
    misconceptionNote:
      'An upward-opening parabola (a > 0) has a minimum at its vertex, not a maximum.',
    hints: [
      'When $a > 0$, does the parabola open like a smile (U) or a frown (∩)?',
      'If the lowest point $k$ is already above the x-axis, can the graph cross $y = 0$?',
    ],
    source: {
      filename: 'Mathematics — Topic Practice (Demo)',
      page: null,
      section: 'Vertex Form of a Parabola',
      excerpt: 'f(x) = a(x - h)² + k has vertex (h, k) and opens upward when a > 0.',
    },
  },
  {
    question:
      'True or False: The derivative of f(x) = (3x + 1)² is f\'(x) = 2(3x + 1).',
    type: 'true_false',
    difficulty: 'medium',
    cognitiveLevel: 'reasoning',
    topic: 'Chain Rule',
    options: ['True', 'False'],
    correctAnswer: ['False'],
    acceptableAlternatives: [],
    gradingCriteria: [],
    partialCreditGuidance: '',
    matchingPairs: [],
    orderingItems: [],
    explanation:
      'By the chain rule, you must multiply by the inner derivative $\\frac{d}{dx}(3x + 1) = 3$, giving $f\'(x) = 2(3x + 1) \\cdot 3 = 6(3x + 1) = 18x + 6$.',
    misconceptionNote:
      'Forgetting to multiply by the derivative of the inner function is the most common chain-rule slip.',
    hints: [
      'Notice this is a composite function $g(h(x))$ with inner function $h(x) = 3x + 1$.',
      'Remember the chain rule factor $h\'(x)$.',
    ],
    source: {
      filename: 'Mathematics — Topic Practice (Demo)',
      page: null,
      section: 'Chain Rule',
      excerpt: 'd/dx [g(h(x))] = g\'(h(x)) · h\'(x).',
    },
  },
  {
    question:
      'Arrange the steps for solving 2x² - 8x + 6 = 0 by completing the square in the correct logical order.',
    type: 'ordering',
    difficulty: 'hard',
    cognitiveLevel: 'application',
    topic: 'Completing the Square',
    options: [],
    correctAnswer: [],
    acceptableAlternatives: [],
    gradingCriteria: [],
    partialCreditGuidance: '',
    matchingPairs: [],
    orderingItems: [
      'Divide the entire equation by 2 to get x² - 4x + 3 = 0',
      'Move the constant term to the right side: x² - 4x = -3',
      'Add (-4/2)² = 4 to both sides: (x - 2)² = 1',
      'Take the square root of both sides to find x = 3 and x = 1',
    ],
    explanation:
      'Normalizing the leading coefficient to 1 first makes completing the square clean: x² - 4x + 4 = 1 leads directly to (x - 2)² = 1 and x = 2 ± 1.',
    misconceptionNote:
      'Remember to add the completing constant to both sides of the equation after dividing out the leading coefficient a.',
    hints: [
      'Start by making the leading coefficient equal to 1.',
      'Move the constant term across before adding $(b/2)^2$ to both sides.',
    ],
    source: {
      filename: 'Mathematics — Topic Practice (Demo)',
      page: null,
      section: 'Completing the Square',
      excerpt: 'Rewrite x² + bx = c as (x + b/2)² = c + (b/2)².',
    },
  },
  {
    question:
      'Explain why a quadratic equation ax² + bx + c = 0 (with real coefficients, a ≠ 0) has no real solutions when the discriminant b² - 4ac is negative.',
    type: 'short_answer',
    difficulty: 'medium',
    cognitiveLevel: 'reasoning',
    topic: 'Discriminant',
    options: [],
    correctAnswer: [
      'Because the quadratic formula takes the square root of the discriminant (√(b² - 4ac)), and the square root of a negative number is not a real number.',
    ],
    acceptableAlternatives: [
      'You cannot take the real square root of a negative number in the quadratic formula.',
    ],
    gradingCriteria: [
      {
        concept: 'Links the discriminant to the square root inside the quadratic formula',
        weight: 0.5,
        required: true,
      },
      {
        concept: 'Explains that negative numbers have no real square root',
        weight: 0.5,
        required: true,
      },
    ],
    partialCreditGuidance:
      'Award partial credit if the student states that Δ < 0 gives no real roots without explaining the square root step.',
    matchingPairs: [],
    orderingItems: [],
    explanation:
      'In $x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$, the discriminant sits under the square root. Because no real number squared is negative, $\\sqrt{\\Delta}$ is not real when $\\Delta < 0$, so the parabola never touches the x-axis.',
    misconceptionNote:
      'A negative discriminant does not mean the equation is unsolvable in general—it specifically means there are no real solutions (only complex conjugate solutions).',
    hints: [
      'Write down the quadratic formula and locate where $b^2 - 4ac$ appears.',
      'What happens when you take the square root of a negative number in the real numbers?',
    ],
    source: {
      filename: 'Mathematics — Topic Practice (Demo)',
      page: null,
      section: 'Quadratic Formula & Discriminant',
      excerpt: 'x = (-b ± √(b² - 4ac)) / (2a).',
    },
  },
];

export function createDemoQuizSession(params: {
  collection: LearningCollection;
  mode?: QuizMode;
  difficulty?: QuizDifficultyConfig;
  questionCount?: number;
  questionTypes?: QuestionType[];
  focusTopics?: string[];
  language?: string;
}): QuizSession {
  const now = new Date().toISOString();
  const isTopicDemo = params.collection.documents.length === 0;
  const baseBank = isTopicDemo ? DEMO_MATH_TOPIC_BANK : DEMO_QUESTION_BANK;
  const requestedTypes = params.questionTypes?.length
    ? params.questionTypes
    : undefined;

  let pool = baseBank;
  if (requestedTypes) {
    const filtered = baseBank.filter((q) => requestedTypes.includes(q.type));
    if (filtered.length > 0) pool = filtered;
  }

  const count = Math.min(pool.length, params.questionCount ?? baseBank.length);
  const questions = validateAndNormalizeQuestions(pool.slice(0, count));

  return {
    id: crypto.randomUUID(),
    collectionId: params.collection.id,
    collectionTitle: params.collection.title,
    title: `${params.collection.title} — Demo Practice`,
    createdAt: now,
    updatedAt: now,
    status: 'in_progress',
    mode: params.mode ?? 'practice',
    language: params.language ?? 'en',
    difficulty: params.difficulty ?? 'mixed',
    generatedBy: 'demo',
    model: 'demo-mode',
    insufficientMaterialNote: isTopicDemo
      ? `Demo Mode uses a built-in ${baseBank.length}-question Mathematics sample set for document-free topic practice. Connect your Google Gemini key to generate custom questions for your exact topic and teacher notes.`
      : params.questionCount && params.questionCount > baseBank.length
        ? `Demo Mode includes ${baseBank.length} curated sample questions covering all 7 question types. Connect your Google Gemini key to generate custom questions from your own documents.`
        : null,
    sourceDocumentIds: params.collection.documents.map((d) => d.id),
    studyPrompt: params.collection.studyPrompt,
    teacherNotes: params.collection.teacherNotes,
    focusTopics: params.focusTopics ?? [],
    questions,
    currentIndex: 0,
    answers: {},
    results: {},
    elapsedSeconds: 0,
  };
}
