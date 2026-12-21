import type { LearningCollection } from '@/lib/schemas/document';
import type {
  FeynmanCheckRequest,
  FeynmanCheckResponse,
  ReviewCard,
  StudyGuide,
  StudyGuideSection,
  TutorChatRequest,
  TutorChatResponse,
} from '@/lib/schemas/mastery';

function isGerman(language: string): boolean {
  return language.toLowerCase().startsWith('de');
}

export function createDemoStudyGuide(
  collection: LearningCollection,
  language = 'en'
): StudyGuide {
  const de = isGerman(language);
  const now = new Date().toISOString();
  const isRespiration = collection.id === 'demo-collection-respiration';

  if (isRespiration) {
    const sections: StudyGuideSection[] = de
      ? [
          {
            heading: 'Glykolyse & Energiebilanz',
            keyPoints: [
              'Findet im Zytosol statt und benötigt keinen Sauerstoff ($\\text{O}_2$).',
              'Spaltet ein Glucose-Molekül ($\\text{C}_6$) in zwei Pyruvat-Moleküle ($\\text{C}_3$).',
              'Investitionsphase verbraucht 2 ATP; Auszahlungsphase liefert 4 ATP und 2 NADH.',
            ],
            formulasOrRules: [
              '$\\text{Glucose} + 2\\,\\text{NAD}^+ + 2\\,\\text{ADP} + 2\\,\\text{P}_i \\to 2\\,\\text{Pyruvat} + 2\\,\\text{NADH} + 2\\,\\text{ATP}$',
            ],
            commonPitfalls: [
              'Brutto- und Nettoausbeute verwechseln: netto entstehen 2 ATP, nicht 4 ATP.',
              'PFK-1 wird durch AMP aktiviert und durch ATP sowie Citrat gehemmt.',
            ],
            source: {
              filename: 'cellular-respiration-lecture.md',
              page: 2,
              section: 'Glycolysis',
              excerpt: 'yielding a net gain of 2 ATP and 2 NADH per glucose.',
            },
          },
          {
            heading: 'Citratzyklus & Oxidative Phosphorylierung',
            keyPoints: [
              'Pyruvat wird in der mitochondrialen Matrix zu Acetyl-CoA oxidiert.',
              'Pro Durchlauf des Citratzyklus entstehen $3\\,\\text{NADH}$, $1\\,\\text{FADH}_2$, $1\\,\\text{GTP/ATP}$ und $2\\,\\text{CO}_2$.',
              'Der Protonengradient über die innere Membran treibt die ATP-Synthase (Chemiosmose) an.',
            ],
            formulasOrRules: [
              '$\\text{C}_6\\text{H}_{12}\\text{O}_6 + 6\\,\\text{O}_2 \\to 6\\,\\text{CO}_2 + 6\\,\\text{H}_2\\text{O} + \\text{ATP}$',
              '$\\text{ATP} \\to \\text{ADP} + \\text{P}_i$',
            ],
            commonPitfalls: [
              'Sauerstoff ist erst an Komplex IV terminaler Elektronenakzeptor, nicht im Citratzyklus.',
              'Anaerobe Gärung erzeugt selbst kein ATP, sondern regeneriert $\\text{NAD}^+$.',
            ],
            source: {
              filename: 'cellular-respiration-lecture.md',
              page: 4,
              section: 'Oxidative Phosphorylation and Chemiosmosis',
              excerpt:
                'Oxygen acts as the terminal electron acceptor at Complex IV, combining with electrons and protons to form water.',
            },
          },
        ]
      : [
          {
            heading: 'Glycolysis & Energy Balance',
            keyPoints: [
              'Occurs in the cytosol and does not require molecular oxygen ($\\text{O}_2$).',
              'Splits one 6-carbon glucose into two 3-carbon pyruvate molecules.',
              'Consumes 2 ATP in investment phase; yields 4 ATP and 2 NADH in payoff phase.',
            ],
            formulasOrRules: [
              '$\\text{Glucose} + 2\\,\\text{NAD}^+ + 2\\,\\text{ADP} + 2\\,\\text{P}_i \\to 2\\,\\text{Pyruvate} + 2\\,\\text{NADH} + 2\\,\\text{ATP}$',
            ],
            commonPitfalls: [
              'Confusing gross vs. net ATP: net yield is 2 ATP, not 4 ATP.',
              'Forgetting PFK-1 regulation: ATP & citrate inhibit; AMP & F-2,6-BP activate.',
            ],
            source: {
              filename: 'cellular-respiration-lecture.md',
              page: 2,
              section: 'Glycolysis',
              excerpt: 'yielding a net gain of 2 ATP and 2 NADH per glucose.',
            },
          },
          {
            heading: 'Citric Acid Cycle & Oxidative Phosphorylation',
            keyPoints: [
              'Pyruvate oxidation converts pyruvate into acetyl-CoA inside the mitochondrial matrix.',
              'Each turn of the Krebs cycle produces $3\\,\\text{NADH}$, $1\\,\\text{FADH}_2$, $1\\,\\text{GTP/ATP}$, and $2\\,\\text{CO}_2$.',
              'ATP synthase harnesses the electrochemical proton gradient across the inner mitochondrial membrane.',
            ],
            formulasOrRules: [
              '$\\text{C}_6\\text{H}_{12}\\text{O}_6 + 6\\,\\text{O}_2 \\to 6\\,\\text{CO}_2 + 6\\,\\text{H}_2\\text{O} + \\text{ATP}$',
              '$\\text{ATP} \\to \\text{ADP} + \\text{P}_i$',
            ],
            commonPitfalls: [
              'Placing oxygen consumption in glycolysis instead of Complex IV of the ETC.',
              'Thinking fermentation produces ATP directly—its role is regenerating $\\text{NAD}^+$.',
            ],
            source: {
              filename: 'cellular-respiration-lecture.md',
              page: 4,
              section: 'Oxidative Phosphorylation and Chemiosmosis',
              excerpt:
                'Oxygen acts as the terminal electron acceptor at Complex IV, combining with electrons and protons to form water.',
            },
          },
        ];

    return {
      id: `demo-guide-${collection.id}`,
      collectionId: collection.id,
      title: de ? `${collection.title} — Lernleitfaden` : `${collection.title} — Study Guide`,
      language: de ? 'de' : 'en',
      generatedBy: 'demo',
      model: 'demo-mode',
      executiveSummary: de
        ? 'Die Zellatmung wandelt chemische Energie aus Glucose schrittweise in ATP um: über die anaerobe **Glykolyse**, die **Pyruvatoxidation & den Citratzyklus** sowie die **oxidative Phosphorylierung** mit Sauerstoff als terminalem Elektronenakzeptor.'
        : 'Cellular respiration extracts chemical energy from glucose into ATP across three coupled stages: cytosolic **glycolysis**, mitochondrial **pyruvate oxidation & citric acid cycle**, and **oxidative phosphorylation** powered by chemiosmosis.',
      sections,
      quickGlossary: de
        ? [
            { term: 'PFK-1', definition: 'Schlüsselenzym der Glykolyse; katalysiert den geschwindigkeitsbestimmenden Schritt.' },
            { term: 'Chemiosmose', definition: 'ATP-Synthese angetrieben durch den Protonengradienten an der ATP-Synthase.' },
            { term: 'NAD+/NADH', definition: 'Elektronenüberträger zwischen Katabolismus und Atmungskette.' },
          ]
        : [
            { term: 'PFK-1', definition: 'Committed-step enzyme of glycolysis; allosterically regulated by ATP, citrate, and AMP.' },
            { term: 'Chemiosmosis', definition: 'ATP synthesis driven by the proton-motive force through ATP synthase.' },
            { term: 'NAD+/NADH', definition: 'Redox cofactor ferrying high-energy electrons to Complex I of the ETC.' },
          ],
      createdAt: now,
      updatedAt: now,
    };
  }

  // Generic guide derived from collection's documents and topics
  const topics =
    collection.topics.length > 0
      ? collection.topics.slice(0, 6)
      : collection.documents.flatMap((d) => d.detectedTopics).slice(0, 6);

  const sections: StudyGuideSection[] = (topics.length > 0 ? topics : [collection.title]).map(
    (topic) => {
      const matchingSection = collection.documents
        .flatMap((d) => d.sections)
        .find(
          (s) =>
            s.heading?.toLowerCase().includes(topic.toLowerCase()) ||
            s.content.toLowerCase().includes(topic.toLowerCase())
        );

      return {
        heading: topic,
        keyPoints: matchingSection
          ? [matchingSection.content.slice(0, 220).trim()]
          : [
              de
                ? `Kernelemente und Zusammenhänge von **${topic}** sicher wiedergeben.`
                : `Recall the core principles and mechanisms behind **${topic}**.`,
            ],
        formulasOrRules: [
          de
            ? `Verbinde **${topic}** mit Beispielen aus deinen Unterlagen.`
            : `Anchor **${topic}** to concrete examples or equations from your notes.`,
        ],
        commonPitfalls: [
          de
            ? `Vermeide oberflächliches Auswendiglernen ohne das „Warum“ hinter ${topic}.`
            : `Avoid memorizing labels for ${topic} without tracing cause and effect.`,
        ],
        source: matchingSection
          ? {
              filename: matchingSection.filename,
              page: matchingSection.page ?? null,
              section: matchingSection.heading ?? null,
              excerpt: matchingSection.content.slice(0, 160).trim(),
            }
          : undefined,
      };
    }
  );

  return {
    id: `demo-guide-${collection.id}`,
    collectionId: collection.id,
    title: de ? `${collection.title} — Lernleitfaden` : `${collection.title} — Study Guide`,
    language: de ? 'de' : 'en',
    generatedBy: 'demo',
    model: 'demo-mode',
    executiveSummary: de
      ? `Offline-Zusammenfassung für **${collection.title}** basierend auf deinen lokal erkannten Themen. Verbinde einen Gemini-Key für KI-synthetisierte Formeln und tiefere Querverweise.`
      : `Offline study guide for **${collection.title}** built from your local topics and sections. Connect a Gemini API key for full AI synthesis with tailored formulas and deeper exam traps.`,
    sections,
    quickGlossary: (topics.length > 0 ? topics.slice(0, 4) : [collection.title]).map((t) => ({
      term: t,
      definition: de
        ? `Zentrales Prüfungsthema in „${collection.title}“.`
        : `Core exam concept covered in "${collection.title}".`,
    })),
    createdAt: now,
    updatedAt: now,
  };
}

export function createDemoGeneratedFlashcards(
  collection: LearningCollection,
  count: number,
  language: string,
  focusTopic?: string
): ReviewCard[] {
  const de = isGerman(language);
  const targetCount = Math.max(1, Math.min(20, Math.round(count)));
  const nowIso = new Date().toISOString();
  const focusLower = focusTopic?.trim().toLowerCase() ?? '';

  if (collection.id === 'demo-collection-respiration') {
    const baseCards = createDemoReviewCards(collection).map((card) => ({
      ...card,
      id: crypto.randomUUID(),
      state: 'new' as const,
      reps: 0,
      lapses: 0,
      stability: 1.0,
      difficulty: 5.0,
      dueAt: nowIso,
      lastReviewedAt: undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    }));

    const extraCards: ReviewCard[] = [
      {
        id: crypto.randomUUID(),
        collectionId: collection.id,
        topic: 'Citric Acid Cycle',
        front: de
          ? 'Was entsteht pro Durchlauf des **Citratzyklus** aus einem Acetyl-CoA?'
          : 'What is produced per turn of the **Citric Acid Cycle** from one acetyl-CoA?',
        back: de
          ? '**3 NADH, 1 $\\text{FADH}_2$, 1 GTP/ATP** und **2 $\\text{CO}_2$**.'
          : '**3 NADH, 1 $\\text{FADH}_2$, 1 GTP/ATP**, and **2 $\\text{CO}_2$**.',
        source: {
          filename: 'cellular-respiration-lecture.md',
          page: 3,
          section: 'Pyruvate Oxidation and the Citric Acid Cycle',
          excerpt:
            'Each turn of the citric acid cycle produces 3 NADH, 1 FADH2, 1 GTP/ATP, and 2 CO2.',
        },
        stability: 1.0,
        difficulty: 5.0,
        reps: 0,
        lapses: 0,
        state: 'new',
        dueAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: crypto.randomUUID(),
        collectionId: collection.id,
        topic: 'Oxidative Phosphorylation',
        front: de
          ? 'Welche Rolle spielt **Sauerstoff ($\\text{O}_2$)** am Ende der Atmungskette?'
          : 'What role does **oxygen ($\\text{O}_2$)** play at the end of the electron transport chain?',
        back: de
          ? 'Sauerstoff ist der **terminale Elektronenakzeptor** an Komplex IV und bildet mit $\\text{H}^+$ Wasser ($\\text{H}_2\\text{O}$).'
          : 'Oxygen acts as the **terminal electron acceptor** at Complex IV, combining with electrons and $\\text{H}^+$ to form $\\text{H}_2\\text{O}$.',
        source: {
          filename: 'cellular-respiration-lecture.md',
          page: 4,
          section: 'Oxidative Phosphorylation and Chemiosmosis',
          excerpt:
            'Oxygen is the terminal electron acceptor at Complex IV, forming water.',
        },
        stability: 1.0,
        difficulty: 5.0,
        reps: 0,
        lapses: 0,
        state: 'new',
        dueAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: crypto.randomUUID(),
        collectionId: collection.id,
        topic: 'Glycolysis',
        front: de
          ? 'Wo findet die **Glykolyse** statt und benötigt sie Sauerstoff?'
          : 'Where does **glycolysis** occur, and does it require oxygen?',
        back: de
          ? 'Im **Cytosol** (Zytoplasma); sie läuft **anaerob** (ohne Sauerstoff) ab.'
          : 'In the **cytosol**; it does **not** require oxygen (anaerobic).',
        source: {
          filename: 'cellular-respiration-lecture.md',
          page: 2,
          section: 'Glycolysis',
          excerpt: 'Glycolysis takes place in the cytosol and does not require oxygen.',
        },
        stability: 1.0,
        difficulty: 5.0,
        reps: 0,
        lapses: 0,
        state: 'new',
        dueAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: crypto.randomUUID(),
        collectionId: collection.id,
        topic: 'PFK-1 Regulation',
        front: de
          ? 'Warum hemmt hohes **Citrat** das Enzym **PFK-1**?'
          : 'Why does high **citrate** inhibit **PFK-1**?',
        back: de
          ? 'Hohes Citrat signalisiert, dass im Citratzyklus reichlich Zwischenprodukte und Energie vorhanden sind — die Glykolyse wird gedrosselt.'
          : 'High citrate signals abundant biosynthetic intermediates and energy in the citric acid cycle, slowing glycolysis via feedback inhibition.',
        source: {
          filename: 'glycolysis-lab-notes.txt',
          page: 1,
          section: 'Phosphofructokinase-1 (PFK-1) Regulation',
          excerpt: 'High ATP and citrate inhibit PFK-1, whereas AMP and fructose-2,6-bisphosphate activate it.',
        },
        stability: 1.0,
        difficulty: 5.0,
        reps: 0,
        lapses: 0,
        state: 'new',
        dueAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ];

    const pool = [...baseCards, ...extraCards];
    const filtered = focusLower
      ? pool.filter(
          (c) =>
            c.topic.toLowerCase().includes(focusLower) ||
            c.front.toLowerCase().includes(focusLower) ||
            c.back.toLowerCase().includes(focusLower)
        )
      : pool;
    const chosen = filtered.length > 0 ? filtered : pool;
    return chosen.slice(0, targetCount);
  }

  // Generic generator for ANY user collection (documents or topic-only)
  const allSections = collection.documents.flatMap((d) => d.sections);
  const matchingSections = focusLower
    ? allSections.filter(
        (s) =>
          (s.heading ?? '').toLowerCase().includes(focusLower) ||
          s.content.toLowerCase().includes(focusLower)
      )
    : allSections;
  const sectionsToUse = matchingSections.length > 0 ? matchingSections : allSections;

  const cards: ReviewCard[] = [];
  for (const sec of sectionsToUse) {
    if (cards.length >= targetCount) break;
    const topic = sec.heading?.trim() || collection.topics[0] || collection.title;
    const sentences = sec.content
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 20);
    const snippet = sentences.slice(0, 2).join(' ').slice(0, 260) || sec.content.slice(0, 260);
    cards.push({
      id: crypto.randomUUID(),
      collectionId: collection.id,
      topic,
      front: de
        ? `Erkläre die Kernaussage zu **${topic}** (${sec.filename}).`
        : `What is the core takeaway about **${topic}**?`,
      back: snippet,
      source: {
        filename: sec.filename,
        page: sec.page ?? null,
        section: sec.heading ?? null,
        excerpt: snippet.slice(0, 180),
      },
      stability: 1.0,
      difficulty: 5.0,
      reps: 0,
      lapses: 0,
      state: 'new',
      dueAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  if (cards.length < targetCount) {
    const topicList =
      focusTopic?.trim()
        ? [focusTopic.trim(), ...collection.topics]
        : collection.topics.length > 0
          ? collection.topics
          : [collection.studyPrompt?.slice(0, 60) || collection.title];
    const uniqueTopics = Array.from(new Set(topicList.filter(Boolean)));
    for (const topic of uniqueTopics) {
      if (cards.length >= targetCount) break;
      if (cards.some((c) => c.topic.toLowerCase() === topic.toLowerCase())) continue;
      cards.push({
        id: crypto.randomUUID(),
        collectionId: collection.id,
        topic,
        front: de
          ? `Wie würdest du **${topic}** einfach erklären und warum ist es wichtig?`
          : `How would you explain **${topic}** simply, and why does it matter?`,
        back: de
          ? `Bearbeite diese Karte mit deinen Notizen zu **${topic}** oder verbinde einen Gemini-API-Key für KI-generierte Karten.`
          : `Edit this card with your key formula/definition for **${topic}**, or connect a Gemini API key for AI-generated cards.`,
        stability: 1.0,
        difficulty: 5.0,
        reps: 0,
        lapses: 0,
        state: 'new',
        dueAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }

  return cards.slice(0, targetCount);
}

export function createDemoReviewCards(
  collection: LearningCollection
): ReviewCard[] {
  const now = Date.now();
  const pastDue = new Date(now - 60_000).toISOString();
  const created = new Date(now).toISOString();

  if (collection.id === 'demo-collection-respiration') {
    return [
      {
        id: `demo-card-1-${collection.id}`,
        collectionId: collection.id,
        topic: 'Glycolysis',
        front: 'What is the **net** yield of ATP and NADH from glycolysis per glucose?',
        back: '**2 ATP and 2 NADH** (4 ATP produced minus 2 ATP invested in the energy-investment phase).',
        source: {
          filename: 'cellular-respiration-lecture.md',
          page: 2,
          section: 'Glycolysis',
          excerpt: 'yielding a net gain of 2 ATP and 2 NADH per glucose.',
        },
        stability: 0.4,
        difficulty: 5.0,
        reps: 0,
        lapses: 0,
        state: 'new',
        dueAt: pastDue,
        createdAt: created,
        updatedAt: created,
      },
      {
        id: `demo-card-2-${collection.id}`,
        collectionId: collection.id,
        topic: 'PFK-1 Regulation',
        front: 'Which molecules allosterically **inhibit** vs. **activate** PFK-1?',
        back: '**Inhibit:** ATP, Citrate (abundant energy).\n**Activate:** AMP, Fructose-2,6-bisphosphate (energy needed).',
        source: {
          filename: 'glycolysis-lab-notes.txt',
          page: 1,
          section: 'Phosphofructokinase-1 (PFK-1) Regulation',
          excerpt: 'High intracellular ATP and citrate allosterically inhibit PFK-1.',
        },
        stability: 0.6,
        difficulty: 5.5,
        reps: 1,
        lapses: 0,
        state: 'learning',
        dueAt: pastDue,
        createdAt: created,
        updatedAt: created,
      },
      {
        id: `demo-card-3-${collection.id}`,
        collectionId: collection.id,
        topic: 'Anaerobic Fermentation',
        front: 'Why is fermentation essential when $\\text{O}_2$ is unavailable?',
        back: 'It regenerates **$\\text{NAD}^+$** from $\\text{NADH}$ so glycolysis does not stall at GAPDH.',
        source: {
          filename: 'glycolysis-lab-notes.txt',
          page: 2,
          section: 'Anaerobic Fermentation',
          excerpt: 'Fermentation regenerates NAD+ by transferring electrons from NADH onto pyruvate.',
        },
        stability: 0.4,
        difficulty: 6.0,
        reps: 0,
        lapses: 1,
        state: 'relearning',
        dueAt: pastDue,
        createdAt: created,
        updatedAt: created,
      },
      {
        id: `demo-card-4-${collection.id}`,
        collectionId: collection.id,
        topic: 'Oxidative Phosphorylation',
        front: 'Write the overall balanced equation for aerobic cellular respiration.',
        back: '$$\\text{C}_6\\text{H}_{12}\\text{O}_6 + 6\\,\\text{O}_2 \\to 6\\,\\text{CO}_2 + 6\\,\\text{H}_2\\text{O} + \\text{ATP}$$',
        source: {
          filename: 'cellular-respiration-lecture.md',
          page: 4,
          section: 'Oxidative Phosphorylation and Chemiosmosis',
          excerpt: 'Oxygen acts as the terminal electron acceptor at Complex IV.',
        },
        stability: 4.5,
        difficulty: 4.2,
        reps: 2,
        lapses: 0,
        state: 'review',
        dueAt: new Date(now + 3 * 86_400_000).toISOString(),
        createdAt: created,
        updatedAt: created,
      },
    ];
  }

  const topics = collection.topics.slice(0, 3);
  const effectiveTopics =
    topics.length > 0 ? topics : ['Core Concept', 'Key Mechanism', 'Common Pitfall'];

  return effectiveTopics.map((topic, idx) => ({
    id: `demo-card-${idx + 1}-${collection.id}`,
    collectionId: collection.id,
    topic,
    front: `Explain the core idea of **${topic}** in your own words.`,
    back: `Review your notes in **${collection.title}** for the exact mechanism, assumptions, and exam traps of ${topic}.`,
    stability: 0.4,
    difficulty: 5.0,
    reps: 0,
    lapses: 0,
    state: 'new',
    dueAt: pastDue,
    createdAt: created,
    updatedAt: created,
  }));
}

export function demoSocraticTutorReply(req: TutorChatRequest): TutorChatResponse {
  const de = isGerman(req.language);
  const turn = req.history.filter((m) => m.role === 'user').length;
  const excerpt = req.sourceExcerpt || req.question.source.excerpt || '';
  const misconception = req.question.misconceptionNote || '';
  const hint = req.question.hints?.[Math.min(turn, (req.question.hints?.length ?? 1) - 1)];

  if (turn === 0) {
    const corePrompt = hint
      ? hint
      : misconception
        ? misconception
        : req.question.explanation.slice(0, 140);

    return {
      reply: de
        ? `Gute Frage! Schauen wir uns **${req.question.topic}** gemeinsam an. Bevor ich die Lösung verrate: ${corePrompt}\n\nWie würdest du das mit deinen eigenen Worten in einem Satz zusammenfassen?`
        : `Good question! Let's work through **${req.question.topic}** step by step. Before jumping straight to the answer: ${corePrompt}\n\nHow would you put that in one sentence of your own words?`,
      followUpPrompts: de
        ? ['Gib mir noch einen kleineren Tipp', 'Was ist hier die typische Falle?', 'Zeig mir den Quell-Auszug']
        : ['Give me one more small hint', 'What is the common trap here?', 'Point me to the source excerpt'],
    };
  }

  return {
    reply: de
      ? `Starker Ansatz! Ein wichtiger Ankerpunkt aus deinen Unterlagen${excerpt ? ` (*„${excerpt.slice(0, 120)}“*)` : ''}:\n\n${req.question.explanation}${misconception ? `\n\n**Typische Falle:** ${misconception}` : ''}`
      : `Nice reasoning! Here is the key anchor from your notes${excerpt ? ` (*"${excerpt.slice(0, 120)}"*)` : ''}:\n\n${req.question.explanation}${misconception ? `\n\n**Watch out:** ${misconception}` : ''}`,
    followUpPrompts: de
      ? ['Womit wird das oft verwechselt?', 'Wie merke ich mir das für die Klausur?']
      : ['What is this often confused with?', 'How do I remember this for the exam?'],
  };
}

export function demoEvaluateFeynman(
  req: FeynmanCheckRequest
): FeynmanCheckResponse {
  const de = isGerman(req.language);
  const text = req.explanation.trim();
  const words = text.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'which', 'when',
    'where', 'what', 'while', 'does', 'have', 'been', 'will', 'would', 'could',
    'should', 'takes', 'place', 'require', 'without', 'through', 'about', 'other',
    'their', 'there', 'these', 'those', 'more', 'less', 'also', 'only', 'such',
    'der', 'die', 'das', 'und', 'oder', 'mit', 'für', 'von', 'ein', 'eine',
    'einer', 'einem', 'einen', 'nicht', 'wird', 'werden', 'sind', 'sein', 'kann',
    'über', 'unter', 'durch', 'auch', 'nach', 'beim', 'dabei', 'dies', 'diese',
  ]);
  const refWords = (req.referenceExcerpt ?? req.topic)
    .toLowerCase()
    .split(/[^a-z0-9äöüß]+/i)
    .filter((w) => w.length >= 4 && !stopWords.has(w));
  const uniqueRef = Array.from(new Set(refWords)).slice(0, 8);
  const lower = text.toLowerCase();
  const matched = uniqueRef.filter((w) => lower.includes(w));
  const missing = uniqueRef.filter((w) => !lower.includes(w));

  const lengthScore = Math.min(40, Math.round((wordCount / 35) * 40));
  const keywordScore =
    uniqueRef.length > 0
      ? Math.round((matched.length / uniqueRef.length) * 50)
      : 35;
  const clarityBonus = /because|therefore|so that|weil|dadurch|deshalb|means/i.test(text)
    ? 10
    : 4;
  const clarityScore = Math.min(100, Math.max(15, lengthScore + keywordScore + clarityBonus));

  const verdict =
    clarityScore >= 80 ? 'mastered' : clarityScore >= 55 ? 'almost' : 'needs_work';

  return {
    clarityScore,
    verdict,
    strengths:
      matched.length > 0
        ? [
            de
              ? `Gute Verwendung von Schlüsselbegriffen: ${matched.slice(0, 4).join(', ')}.`
              : `Good coverage of key terms: ${matched.slice(0, 4).join(', ')}.`,
          ]
        : [
            de
              ? `Du hast eine erste Erklärung in eigenen Worten formuliert (${wordCount} Wörter).`
              : `You started explaining **${req.topic}** in your own words (${wordCount} words).`,
          ],
    missingOrInaccurate:
      missing.length > 0
        ? [
            de
              ? `Gehe noch konkreter auf folgende Aspekte ein: ${missing.slice(0, 4).join(', ')}.`
              : `Consider explicitly connecting: ${missing.slice(0, 4).join(', ')}.`,
          ]
        : [
            de
              ? 'Prüfe, ob du ein konkretes Beispiel oder eine Ursache-Wirkungs-Kette nennen kannst.'
              : 'Check whether you can add a concrete example or cause-and-effect step.',
          ],
    nextStepTip: de
      ? 'Erkläre es noch einmal in maximal zwei einfachen Sätzen und baue ein „weil …“ ein.'
      : 'Try re-explaining it in two crisp sentences with a clear "because…" link.',
    refinedExplanation:
      req.referenceExcerpt?.trim() ||
      (de
        ? `**${req.topic}** lässt sich klar zusammenfassen, indem du Definition, Mechanismus und Bedeutung für **${req.collectionTitle}** in einer logischen Kette verbindest.`
        : `A tight Feynman explanation of **${req.topic}** links what it is, how it works step by step, and why it matters inside **${req.collectionTitle}**.`),
  };
}
