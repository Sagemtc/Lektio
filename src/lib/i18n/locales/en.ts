export const en = {
  common: {
    skipToContent: 'Skip to main content',
    loading: 'Loading…',
    cancel: 'Cancel',
    close: 'Close',
    save: 'Save',
    retry: 'Retry',
    delete: 'Delete',
    word: 'word',
    words: 'words',
    pages: 'pages',
    document: 'document',
    documents: 'documents',
    quiz: 'quiz',
    quizzes: 'quizzes',
    questions: 'questions',
    demoMode: 'Demo Mode',
    geminiAi: 'Gemini AI',
  },
  nav: {
    primaryAria: 'Primary',
    dashboard: 'Dashboard',
    settings: 'Settings',
    settingsTooltip: 'Open settings (Theme, Language, Data)',
    newSession: 'New session',
    newSessionShort: 'New',
    aiAccount: 'AI Account',
    yourGemini: 'Your Gemini',
    ownerGemini: 'Owner (Gemini)',
    hostGemini: 'Host Gemini',
    connectAi: 'Connect AI',
    languageLabel: 'Website language',
    themeLabel: 'Theme',
    themeLight: 'Light',
    themeDark: 'Dark',
    themeSystem: 'System',
    themeCurrentLight: 'currently light',
    themeCurrentDark: 'currently dark',
  },
  dashboard: {
    pageTitle: 'Dashboard | Lektio',
    eyebrow: 'Study Workspace',
    heading: 'Your learning materials',
    resumeQuiz: 'Resume quiz',
    connectBannerTitleLocked: 'Connect your Gemini AI account to generate quizzes',
    connectBannerTitleUnlocked: 'Demo Mode active (no Gemini key connected)',
    connectBannerDesc:
      'Connect your own Google AI Studio key so quizzes run on your own Gemini quota, or explore the full interactive experience with sample data.',
    connectAiButton: 'Connect AI Account',
    tryDemoButton: 'Try Demo Quiz',
    statsAria: 'Study progress summary',
    completedQuizzes: 'Completed quizzes',
    questionsAnswered: 'questions answered',
    overallAccuracy: 'Overall accuracy',
    acrossCompleted: 'Across completed sessions',
    needsPractice: 'Needs practice',
    noWeakTopics: 'No weak topics flagged yet',
    completeQuizHint: 'Complete a quiz to see topic insights',
    emptyEyebrow: 'Getting Started',
    emptyTitle: 'Turn your lecture notes into quizzes',
    emptyDesc:
      'Upload PDFs, slides, notes, or diagrams—or describe a topic like Maths—and practice with interactive questions, immediate feedback, and page citations.',
    emptyUploadCta: 'Upload study material',
    loadSampleCta: 'Try sample quiz (no key needed)',
    walkthroughHeading: 'How Lektio works',
    step1Title: 'Upload your notes',
    step1Desc:
      'Drop lecture slides, PDFs, or notes—or describe a topic like Maths without a file.',
    step2Title: 'Generate your quiz',
    step2Desc:
      'Pick question count, difficulty, and Practice or Exam mode for a tailored Gemini quiz.',
    step3Title: 'Practice with feedback',
    step3Desc:
      'Answer varied questions with immediate explanations linked back to your pages.',
    aiNeedsTitle: 'What the AI needs',
    aiFormatsLabel: 'Supported file types',
    aiFormatsValue:
      'PDF, DOCX, PPTX, TXT, Markdown, JPG/PNG — up to 15 MB per file (max 10 files).',
    aiAccountLabel: 'Gemini AI account',
    aiAccountReady:
      'Connected ({model}) — ready to generate quizzes from your uploaded documents.',
    aiAccountRequired:
      'This server requires your own free Google AI Studio (Gemini) API key so quizzes run on your personal quota. You can also try the sample quiz first without an account.',
    aiAccountOptional:
      'No Gemini key connected yet — connect your own Google AI Studio key for real document quizzes, or explore the sample quiz right away.',
    sharingTitle: 'Private to your browser',
    sharingBody:
      'Your uploaded notes and quizzes stay private in your own browser (IndexedDB). Files are parsed in server memory only and never saved on the server—classmates using this link cannot see your study materials or use your Gemini key.',
    sharingExportHint:
      'Want a backup? Export your collections anytime as JSON in Settings.',
    sampleCardLabel: 'Built-in sample quiz',
    sampleCardTitle: 'Cellular Respiration & ATP Synthesis',
    sampleCardMeta:
      '2 sample documents, 7 interactive questions across all question types — works offline without a Gemini key.',
    feedbackPrompt: 'Spotted a confusing question or have an idea?',
    collectionsHeading: 'Learning collections',
    topicPracticeBadge: 'Topic practice',
    teacherNotesBadge: 'Teacher notes',
    reviewLatest: 'Review latest',
    startNewQuiz: 'Start new quiz',
    deleteCollectionAria: 'Delete collection',
    recentQuizzesHeading: 'Recent quizzes',
    examMode: 'Exam',
    practiceMode: 'Practice',
    scoreLabel: 'Score',
    inProgressLabel: 'In progress',
    viewResults: 'View results',
    continueLabel: 'Continue',
    deleteDialogTitle: 'Delete learning collection?',
    deleteDialogDesc:
      'This will permanently remove "{title}", its extracted documents, and all associated quizzes from this browser.',
    deleteDialogConfirm: 'Delete collection',
  },
  newSession: {
    pageTitle: 'New Learning Session | Lektio',
    loadingBuilder: 'Loading session builder…',
    eyebrow: 'New Learning Session',
    heading: 'Prepare your study materials',
    subtitle:
      'Upload notes, lecture slides, or a textbook chapter—or describe a subject like Maths without a file and add optional teacher hints.',
    sectionDocuments: '1. Study material & teacher context',
    sourceModeLabel: 'How do you want to study?',
    modeDocumentsTitle: 'Upload files',
    modeDocumentsBadge: 'Main',
    modeDocumentsDesc:
      'Generate questions strictly from your own notes, slides, or chapters',
    modeTopicTitle: 'Describe a topic',
    modeTopicDesc:
      'Practice subjects without a file — e.g. Maths problems, grammar, or formulas',
    topicTitleLabel: 'Subject or session title (optional)',
    topicTitlePlaceholder: 'e.g., Quadratic Equations & Discriminant',
    studyPromptLabel: 'What do you want to study or practice?',
    studyPromptHint:
      'Describe the topic, school/university level, and the types of exercises you want.',
    studyPromptPlaceholder:
      'e.g., 10th-grade Maths: solving quadratic equations using the quadratic formula and factoring, interpreting the discriminant, vertex form of parabolas, and word problems.',
    topicExamplesLabel: 'Quick examples:',
    topicExampleMathLabel: 'Maths: Quadratic equations',
    topicExampleMathPrompt:
      'High-school Mathematics: solving quadratic equations ax² + bx + c = 0, computing and interpreting the discriminant, converting to vertex form, and applied word problems.',
    topicExampleCalcLabel: 'Maths: Derivatives & chain rule',
    topicExampleCalcPrompt:
      'Calculus: differentiation rules including power rule, product rule, quotient rule, chain rule, and finding local extrema and tangent lines.',
    topicExamplePhysLabel: 'Physics: Kinematics',
    topicExamplePhysPrompt:
      'Physics: 1D kinematics with constant acceleration, velocity-time graphs, free fall, and unit conversions between m/s and km/h.',
    teacherNotesLabel: 'Teacher notes & exam hints (optional)',
    teacherNotesHint:
      'Did your teacher mention something specific—like an exam focus, required formula notation, non-calculator numbers, or subtopics to skip? Add it here so the AI follows it.',
    teacherNotesPlaceholder:
      'e.g., Teacher said calculators are not allowed (keep numbers clean), always state the domain first, and skip complex numbers.',
    dropzoneTitle: 'Upload notes or a textbook chapter here, or browse your device',
    dropzoneFormats: 'PDF, DOCX, PPTX, TXT, Markdown, JPG/PNG — Up to 15 MB per file (max 10 files)',
    selectFiles: 'Select files',
    selectFilesAria: 'Choose study documents to upload',
    processingFiles: 'Processing {count} file(s)…',
    processingProgressAria: 'Processing uploaded documents',
    networkUploadError: 'Could not upload files to the server. Please try again.',
    collectionTitleLabel: 'Collection title',
    collectionTitlePlaceholder: 'e.g., Neurobiology Midterm',
    includedDocuments: 'Included documents ({selected} of {total} selected)',
    removeFileAria: 'Remove {filename}',
    aiRequirementsPrefix: 'What the AI needs:',
    aiRequirementsReady:
      'Gemini is connected ({model}). Upload PDF, DOCX, PPTX, TXT, Markdown, or JPG/PNG files to generate questions.',
    aiRequirementsReadyTopic:
      'Gemini is connected ({model}). Describe your topic above to generate practice questions.',
    aiRequirementsMissing:
      'Connect your own Google AI Studio Gemini key so quizzes run on your personal quota (or use Demo Mode below).',
    uploadDataNote:
      'PDF, DOCX, PPTX, TXT & Markdown are parsed in server RAM only and saved locally in your browser. Images (JPG/PNG/WebP) are sent to Google Gemini on upload for text extraction. Extracted text is sent to Google Gemini only when generating or grading quizzes.',
    aiNoticePrefix: 'Private to your browser & AI notice:',
    aiNoticeBody:
      'Uploaded files are parsed in server RAM only and never saved on the server or shared with classmates. Images are transcribed via Google Gemini on upload; extracted text, topic descriptions, teacher notes, and written answers are sent to Google Gemini when generating or grading quizzes — always verify key facts against your notes. Details in our',
    privacyLink: 'Privacy Policy',
    termsLink: 'Terms of Use',
    sectionConfig: '2. Quiz configuration',
    questionCountLabel: 'Number of questions',
    customCountAria: 'Custom question count',
    difficultyLabel: 'Difficulty',
    diffEasy: 'Easy',
    diffMedium: 'Medium',
    diffHard: 'Hard',
    diffMixed: 'Mixed',
    learningModeLabel: 'Learning mode',
    modePracticeTitle: 'Practice',
    modePracticeDesc: 'Immediate feedback after each question',
    modeExamTitle: 'Exam',
    modeExamDesc: 'Answer all questions, review at the end',
    quizLanguageLabel: 'Question & quiz language',
    quizLanguageHint:
      'Independent from website language — does not translate your uploaded documents.',
    quizLangAuto: 'Same language as source material (Auto)',
    quizLangEn: 'English (EN)',
    quizLangDe: 'German / Deutsch (DE)',
    questionTypesLabel: 'Question types',
    smartMixLabel: 'Smart mix (AI selects best types for material)',
    focusTopicsLabel: 'Topics or chapters to focus on (optional)',
    focusTopicsPlaceholder:
      'Or type specific chapters/concepts, e.g. Chapter 3, enzyme kinetics',
    uploadPromptHint: 'Upload or select at least one document to begin.',
    topicPromptMissingHint: 'Describe what you want to study above to begin.',
    readySummary: '{docs} document(s) ready, {count} questions',
    readyTopicSummary: 'Topic practice ready, {count} questions',
    usingUserKey: 'Using your Gemini key ({hint}) — {model}',
    usingOwnerKey: 'Using Server Owner Gemini — {model}',
    usingHostKey: 'Using Host Gemini — {model}',
    notConnectedHint: 'No Gemini account connected (Demo Mode available)',
    generateDemo: 'Generate Demo Quiz',
    generatingWithGemini: 'Generating questions with Gemini…',
    generateAndStart: 'Generate & start quiz',
    networkGenError: 'Network error while generating quiz. Please retry.',
    failedGenError: 'Failed to generate quiz.',
  },
  quiz: {
    loadingSession: 'Loading learning session…',
    notFoundTitle: 'Quiz session not found',
    notFoundDesc: 'This session may have been deleted from your browser storage.',
    backToDashboard: 'Back to dashboard',
    exit: 'Exit',
    questionCounterAria: 'Question {current} of {total}',
    checkedCount: '{done} of {total} checked',
    evaluating: 'Evaluating your answer…',
    checkAnswer: 'Check answer',
    previous: 'Previous',
    next: 'Next',
    gradingExam: 'Grading exam…',
    finishExam: 'Finish & grade exam',
    aiDisclosureNote:
      'AI-generated with Google Gemini — always verify important facts against your original study documents.',
    types: {
      single_choice: 'Single choice',
      multiple_select: 'Multiple select',
      true_false: 'True / False',
      short_answer: 'Short written answer',
      fill_in_blank: 'Fill in the blank',
      matching: 'Matching',
      ordering: 'Ordering',
    },
    inputs: {
      selectOneAria: 'Select one answer for: {question}',
      selectAllHint: 'Select all that apply',
      trueFalseAria: 'True or False: {question}',
      writtenResponseLabel: 'Your written response',
      writtenResponseHint:
        'Explain in your own words — graded on conceptual understanding rather than exact phrasing.',
      writtenResponsePlaceholder: 'Write your explanation here...',
      submitShortcut: 'Ctrl/Cmd + Enter to submit',
      missingTermLabel: 'Missing term or phrase',
      blankNumberLabel: 'Blank {num}',
      typeAnswerPlaceholder: 'Type your answer...',
      matchingHint: 'Pair each concept with its matching description',
      chooseMatch: 'Choose a match…',
      orderingHint: 'Arrange in the correct order (Step 1 at the top)',
      moveUpAria: 'Move "{item}" up',
      moveDownAria: 'Move "{item}" down',
    },
    feedback: {
      correct: 'Correct!',
      partial: 'Partially correct ({pct}%)',
      incorrect: 'Not quite right',
      demoRubric: 'Demo rubric',
      yourAnswer: 'Your answer:',
      correctAnswer: 'Correct answer:',
      gradingCriteria: 'Grading criteria',
      explanation: 'Explanation:',
      misconception: 'Common misconception:',
      source: 'Source:',
      viewExcerpt: 'View source excerpt',
      viewResults: 'View results',
      nextQuestion: 'Next question',
      noSelection: 'No selection',
      noWrittenResponse: 'No written response',
      noEntry: 'No entry',
      noPairsMatched: 'No pairs matched',
      initialOrder: 'Initial order',
    },
  },
  results: {
    loadingResults: 'Loading results…',
    notFoundTitle: 'Quiz results not found',
    sessionComplete: 'Session Complete',
    overallScore: 'Overall score',
    pts: 'pts',
    correct: 'Correct',
    partial: 'Partial',
    fullCredit: 'Full credit',
    partialCountNote: '+ {count} partial',
    incorrect: 'Incorrect',
    needsReview: 'Needs review',
    timeSpent: 'Time spent',
    modeSuffix: 'mode',
    strongTopics: 'Topics you performed well in',
    strongTopicsEmpty: 'Keep practicing to build mastery above 75%.',
    weakTopics: 'Topics needing more practice',
    weakTopicsEmpty: 'Strong performance across all tested topics.',
    retryIncorrect: 'Retry incorrect questions ({count})',
    generatingTargeted: 'Generating targeted quiz…',
    generateWeakQuiz: 'Generate quiz on weak topics',
    generateFollowUpQuiz: 'Generate follow-up quiz',
    configureNewQuiz: 'Configure new quiz',
    detailedReview: 'Detailed answer review',
    filterAll: 'All ({count})',
    filterReview: 'Needs review ({count})',
    filterCorrect: 'Correct ({count})',
    questionPrefix: 'Question {num}',
    aiNote:
      'AI-generated with Google Gemini — verify critical answers against your original source documents.',
    originalMissingError: 'Original study collection is no longer available.',
    weakGenError: 'Could not generate targeted quiz.',
    weakNetworkError: 'Network error while generating targeted quiz.',
  },
  settings: {
    pageTitle: 'Settings | Lektio',
    eyebrow: 'Preferences',
    heading: 'Settings',
    subtitle:
      'Customize appearance, website language, default quiz language, AI account, and local browser data.',
    appearanceTitle: 'Appearance',
    appearanceDesc:
      'Choose light mode, dark mode, or follow your operating system preference.',
    themeLight: 'Light',
    themeLightDesc: 'Warm parchment paper surface',
    themeDark: 'Dark',
    themeDarkDesc: 'Warm charcoal editorial surface',
    themeSystem: 'System',
    themeSystemDesc: 'Follow OS preference',
    websiteLangTitle: 'Website Language',
    websiteLangDesc:
      'Controls the interface language across navigation, buttons, settings, and legal pages. Changes apply immediately without reloading.',
    langNote:
      'Changing the website language never translates your uploaded study documents.',
    quizLangTitle: 'Default Quiz & Question Language',
    quizLangDesc:
      'Sets the default language instruction sent to Google Gemini when generating new quizzes. You can also override this per session.',
    aiAccountTitle: 'Google Gemini AI Account',
    aiAccountDesc:
      'Manage your personal Google AI Studio key or server owner session.',
    manageAiAccount: 'Manage AI Account',
    privacyTitle: 'Cookies & Local Data',
    privacyDesc:
      'Review storage details, export your learning data, or clear everything stored in this browser.',
    viewPrivacyPolicy: 'Privacy Policy',
    viewCookiesPage: 'Cookie & Storage Info',
  },
  aiDialog: {
    title: 'Google Gemini AI Account',
    subtitle:
      'Connect your own Gemini account so quiz generation uses your own quota.',
    closeAria: 'Close AI account dialog',
    connectedUserKey: 'Connected with your key ({hint})',
    connectedOwnerEmail: 'Signed in as Server Owner ({email})',
    connectedOwner: 'Signed in as Server Owner',
    activeModel: 'Active model: {model}',
    disconnect: 'Disconnect',
    modelLabel: 'Model:',
    hostModeTitle: 'Currently using host server key (local mode)',
    hostModeDesc:
      'When hosting on your server PC, set REQUIRE_USER_AI_KEY=true or SERVER_OWNER_PASSCODE in .env.local so other visitors cannot use your key. Connecting a personal key below overrides the host key for this browser.',
    connectKeyLabel: 'Connect your Google AI Studio key',
    getKeyLink: 'Get key in AI Studio',
    showKeyAria: 'Show API key',
    hideKeyAria: 'Hide API key',
    preferredModelLabel: 'Preferred Gemini model',
    verifyingKey: 'Verifying key with Gemini…',
    verifyAndConnect: 'Verify & connect Gemini key',
    ownerSignInHeading: 'Server Owner Sign-In',
    signInWithGoogle: 'Sign in with Google (Owner only)',
    ownerPasscodePlaceholder: 'Owner passcode',
    checkingPasscode: 'Checking…',
    unlock: 'Unlock',
    securityNote:
      'Your API key is encrypted inside an HttpOnly session cookie in your browser—never persisted to a database or shared with other visitors on this server.',
    keyFieldNote:
      'Verified directly with Google Gemini and stored only in an encrypted HttpOnly cookie in this browser (never in a server database). Lektio’s server decrypts it briefly in RAM only when forwarding your requests to Google Gemini.',
    privacyDetailsLink: 'Privacy details',
    connectedSuccess: 'Your Google Gemini account is connected.',
    ownerSuccess: 'Signed in as Server Owner.',
    modelUpdated: 'Model updated to {model}.',
    disconnectedSuccess: 'AI account disconnected from this browser.',
    savingModel: 'Saving…',
    modelTierHint:
      'Flash-Lite, 3.8 Flash, and 4 Hydrogen work on Free & Paid keys. 4 Neon and 4 Carbon require a Paid API tier.',
    modelOptionFlashLite: 'Gemini 3.5 Flash-Lite — Fastest (Free & Paid)',
    modelOption38Flash: 'Gemini 3.8 Flash — Balanced (Free & Paid)',
    modelOption4Hydrogen: 'Gemini 4 Hydrogen — Smart & Fast (Free & Paid)',
    modelOption4Neon: 'Gemini 4 Neon — Advanced Reasoning (Paid API)',
    modelOption4Carbon: 'Gemini 4 Carbon — Frontier Reasoning (Paid API)',
  },
  cookieBanner: {
    title: 'Browser storage notice',
    body: 'Lektio uses only technically necessary browser storage (local workspace and encrypted AI session cookie) — no analytics or tracking.',
    cookiesLink: 'Details',
    dismiss: 'Got it',
  },
  feedback: {
    triggerFooter: 'Feedback',
    triggerQuestion: 'Report confusing question',
    triggerQuestionShort: 'Report question',
    triggerGeneral: 'Send feedback',
    dialogTitle: 'Send Feedback',
    dialogSubtitle:
      'Report a confusing quiz question, suggest an improvement, or flag a bug.',
    closeAria: 'Close feedback dialog',
    categoryLabel: 'What is this about?',
    catQuestion: 'Confusing question',
    catImprovement: 'Suggest improvement',
    catBug: 'Technical issue',
    contextHeading: 'Attached question context',
    messageLabel: 'Your message',
    messagePlaceholder:
      'Tell us what was unclear or how we can make Lektio better…',
    privacyHint:
      'Sent directly to the Lektio host without your IP address or uploaded documents. Please do not include personal data or API keys.',
    emailFallback: 'Or send via email',
    sending: 'Sending…',
    submit: 'Send feedback',
    submitError: 'Could not send feedback. Please try again.',
    successTitle: 'Thanks for your feedback!',
    successBody:
      'Your note has been received and helps improve Lektio for everyone.',
    ownerInboxTitle: 'Classmate Feedback',
    ownerInboxDesc:
      'Recent question reports and improvement suggestions submitted on this server.',
    ownerInboxEmpty: 'No feedback submitted yet.',
    loadInbox: 'Refresh',
  },
  privacyControls: {
    heading: 'Manage local data (Access, Portability & Erasure)',
    desc: 'Your study materials and quiz results are stored exclusively in your browser (IndexedDB). You can export this data in JSON format (Art. 20 GDPR), restore from a backup file, or delete it completely (Art. 17 GDPR).',
    exportButton: 'Export learning data (JSON)',
    importButton: 'Import backup (JSON)',
    deleteAllButton: 'Delete all local data',
    exportSuccess:
      'Data export created ({collections} collections, {quizzes} quiz sessions).',
    importPreviewTitle: 'Ready to import "{filename}"',
    importPreviewCounts:
      'Contains {collections} collection(s) and {quizzes} quiz session(s).',
    importConflictWarning:
      '{collections} collection(s) and {quizzes} quiz session(s) already exist in this browser.',
    importStrategyLabel: 'How should existing items be handled?',
    importStrategySkip: 'Skip existing items (safe default — only add new items)',
    importStrategyCopy: 'Keep both (import duplicates as copies)',
    importStrategyReplace: 'Replace matching items with backup version',
    importConfirmButton: 'Import backup',
    importSuccess:
      'Import complete: {addedCols} collection(s) and {addedQuizzes} quiz(zes) added, {replaced} replaced, {skipped} skipped.',
    importErrorTooLarge:
      'Backup file is too large (maximum 25 MB).',
    importErrorInvalidJson:
      'This file is not valid JSON. Existing browser data was not changed.',
    importErrorUnsupportedVersion:
      'Unsupported backup format version. Existing browser data was not changed.',
    importErrorInvalidSchema:
      'This file does not match the Lektio backup format. Existing browser data was not changed.',
    deleteSuccess:
      'All locally stored collections, quiz histories, preferences, and the active AI session have been deleted.',
    importantTitle: 'Important notice:',
    importantDesc:
      'Deleting local browser data does not remove content previously transmitted to Google Gemini during an AI request, nor does it erase server-side access logs. Contact the operator below for formal GDPR requests.',
    confirmTitle: 'Delete all local learning data?',
    confirmDesc:
      'This will permanently remove all learning collections, quiz results, consent preferences, and your active AI session from this browser. Requests already transmitted to Google Gemini remain unaffected.',
    confirmButton: 'Delete permanently',
    cancelButton: 'Cancel',
  },
  footer: {
    tagline:
      'Lektio — Active Learning Platform, AI-assisted quizzes with Google Gemini',
    navAria: 'Legal',
    impressum: 'Legal Notice (Impressum)',
    privacy: 'Privacy Policy',
    terms: 'Terms of Use',
    cookies: 'Cookies & Storage',
    contact: 'Contact',
  },
  legal: {
    navAria: 'Legal pages',
    eyebrow: 'Legal Information, Austria / EU',
    authoritativeNote:
      'English translation for convenience. For operation under Austrian law, the German version is legally authoritative.',
    operatorBannerTitle: 'Note for the website operator (check before publishing)',
    operatorBannerDesc:
      'The texts below still contain placeholders in square brackets (e.g. [VOLLSTÄNDIGER NAME / FIRMA]). Configure them centrally via NEXT_PUBLIC_OPERATOR_* in .env.local or in src/lib/legal/operator.ts.',
    tabs: {
      impressum: 'Impressum',
      datenschutz: 'Privacy',
      nutzungsbedingungen: 'Terms of Use',
      cookies: 'Cookies & Storage',
      kontakt: 'Contact & Rights',
    },
    impressum: {
      pageTitle: 'Legal Notice (Impressum) | Lektio',
      title: 'Legal Notice & Disclosure (Impressum)',
      subtitle:
        'Disclosures pursuant to Austrian Media Act (§ 25 MedienG) and E-Commerce Act (§ 5 ECG).',
      operatorHeading: 'Media Owner & Service Provider',
      labelName: 'Name / Company:',
      labelAddress: 'Address / Seat:',
      labelEmail: 'Email:',
      labelPhone: 'Phone:',
      labelBusiness: 'Business details:',
      classificationHeading: 'Classification under Austrian Law',
      medienG:
        'Media Act (§ 25(5) MedienG — Reduced Disclosure): Because this platform serves as an interactive learning tool and does not publish editorial content capable of shaping public opinion, reduced disclosure applies for private, non-commercial operation (name/company, residence/seat, and business purpose where applicable).',
      ecg:
        'E-Commerce Act (§ 5 ECG): § 5 ECG applies to commercial or business-like information society services. For purely private, free operation without profit intent, additional commercial disclosures generally do not apply. If operated commercially, company register number, court, VAT ID, supervisory authority, and WKO chamber membership must be added.',
      checklistHeading: 'Operator Checklist Before Publishing',
      checklistItems: [
        'Enter full legal name (for individuals) or exact registered company name.',
        'Provide a summonable geographic address (not merely a P.O. Box).',
        'Provide a reachable email address for direct inquiries and GDPR requests.',
        'If operated commercially or monetised: add legal form, company register data, VAT ID, trade authority, and WKO group.',
      ],
    },
    datenschutz: {
      pageTitle: 'Privacy Policy | Lektio',
      title: 'Privacy Policy (Datenschutzerklärung)',
      subtitle:
        'Information on personal data processing under Art. 13/14 GDPR (EU 2016/679) and § 165(3) TKG 2021.',
      s1Title: '1. Data Controller',
      s1Intro: 'Controller within the meaning of the GDPR:',
      s2Title: '2. Categories of Data Processed & Purposes',
      s2Items: [
        'Server & Access Logs (Hosting): When accessing the site, the web server / reverse proxy processes connection metadata (IP address, timestamp, requested URL, HTTP status, user agent) for operational stability, IT security, and abuse prevention.',
        'Uploaded Study Materials (In-Memory Parsing & Image OCR): Uploaded PDF, DOCX, PPTX, TXT, and Markdown files are parsed strictly in server RAM and never saved to server disk. Uploaded images (JPG, PNG, WebP) are sent from server RAM to Google Gemini during upload to transcribe text, diagrams, and formulas.',
        'Local Study & Quiz Data (IndexedDB): Extracted document sections, topic descriptions, optional teacher notes, generated quizzes, your answers, and study progress are stored locally in your browser in IndexedDB.',
        'AI Account Session (Cookie): When connecting your own Gemini API key, it is verified with Google Gemini and stored AES-256-GCM encrypted inside a strictly necessary HttpOnly cookie (lektio_ai_session) in your browser — never in a server database. Lektio’s server decrypts the key briefly in RAM only when forwarding your requests to Google Gemini.',
        'Optional Owner Sign-In (Google OAuth): Only if enabled by the operator, server owner sign-in uses Google OAuth (accounts.google.com) and a short-lived CSRF protection cookie (lektio_oauth_state, 10 minutes).',
        'Fonts (Self-Hosted): IBM Plex Sans and IBM Plex Mono are bundled at build time; no runtime requests are sent to external Google Fonts servers.',
        'Voluntary Feedback: If you submit a message via the Feedback form, only the category, message text, and optional question snippet are stored on the server (data/feedback.jsonl) for the operator — without your IP address, uploaded files, or API key.',
      ],
      s3Title: '3. Legal Bases',
      s3Items: [
        'Art. 6(1)(b) GDPR (performance of a requested service) when users upload documents and request quiz generation or grading.',
        'Art. 6(1)(f) GDPR (legitimate interest in secure, reliable, abuse-protected server operation such as rate limiting and access logs).',
        '§ 165(3) TKG 2021 (strictly necessary storage): cookies and local browser storage are used solely to provide the requested learning workspace and optional AI session — no tracking or analytics.',
        'Operator note: Confirm the exact legal bases for your deployment context (private vs. commercial/institutional) prior to public launch.',
      ],
      s4Title: '4. Retention Periods',
      s4Items: [
        'Uploaded files on server: Transient in RAM only during the request; no permanent server storage.',
        'Local study data (IndexedDB): Until deleted individually or cleared via the privacy controls.',
        'AI session cookie: Up to 30 days or until you click Disconnect.',
        'Voluntary feedback: Stored on the server until reviewed and deleted by the operator.',
        'Server / proxy logs:',
      ],
      s5Title: '5. Google Gemini AI Processing & Third-Country Transfers',
      s5P1:
        'To transcribe uploaded images, generate quiz questions from your document excerpts, topic descriptions, and optional teacher notes, and grade short written answers, those inputs are transmitted via the official Gemini API to Google (for EEA users, typically Google Ireland Limited / Google LLC, USA).',
      s5P2:
        'Important transparency notice: Whether and how long Google retains transmitted content, whether processing occurs outside the EEA (e.g. in the US), and whether content is used for model improvement depends on the API tier used (Free Tier vs. Paid Services), account location (EEA rules under the Gemini API Additional Terms of Service), and the contractual terms agreed by the operator or user (e.g. Google Cloud DPA / Standard Contractual Clauses / EU-US DPF). Do not upload sensitive or third-party personal data without verifying the applicable terms.',
      s5P3: 'When using Demo Mode, no documents are transmitted to Google.',
      s6Title: '6. Security Measures',
      s6Desc:
        'Implemented technical and organisational measures include server-side key handling, AES-256-GCM encryption for user keys in HttpOnly cookies, same-origin CSRF checks, sliding-window rate limiting, magic-byte upload validation, XML delimiter escaping against prompt injection, and strict HTTP security headers (CSP, X-Frame-Options, X-Content-Type-Options).',
      s7Title: '7. Your GDPR Rights & Right to Lodge a Complaint',
      s7P1:
        'Under the GDPR you have rights of access (Art. 15), rectification (Art. 16), erasure (Art. 17), restriction of processing (Art. 18), data portability (Art. 20), objection (Art. 21), and withdrawal of consent (Art. 7(3)).',
      s7P2:
        'You also have the right to lodge a complaint with the competent supervisory authority (Art. 77 GDPR):',
      dsbName: 'Austrian Data Protection Authority (Österreichische Datenschutzbehörde)',
      dsbAddress: 'Barichgasse 40–42, 1030 Vienna, Austria',
    },
    nutzungsbedingungen: {
      pageTitle: 'Terms of Use | Lektio',
      title: 'Terms of Use (Nutzungsbedingungen)',
      subtitle: 'Terms governing the use of the Lektio learning platform.',
      s1Title: '1. Scope of Service',
      s1Desc:
        'Lektio is a web-based learning platform allowing users to upload study materials and generate interactive practice quizzes using Google Gemini. It is currently operated as a non-commercial learning project without a guarantee of uninterrupted availability.',
      s2Title: '2. Permitted Use & Prohibited Conduct',
      s2Intro:
        'The platform may only be used for personal learning and study purposes. Prohibited activities include:',
      s2Items: [
        'Uploading unlawful, abusive, or malicious files;',
        'Automated scraping, excessive load generation, or bypassing security and rate-limit controls;',
        'Attempting to override AI system instructions via uploaded documents or answers (prompt injection).',
      ],
      s3Title: '3. Responsibility for Content & Copyright (UrhG)',
      s3Desc:
        'You remain responsible for all uploaded documents and confirm that you hold the necessary rights or statutory authorisation (e.g. private/educational use exceptions under the Austrian Copyright Act — UrhG) to upload them and transmit excerpts to Google Gemini.',
      s4Title: '4. AI-Generated Content & Limitations',
      s4Desc:
        'Questions, options, grading, and explanations are generated automatically by Google Gemini. AI outputs can contain factual errors or omissions. Always verify important study material against your original documents. Lektio does not replace official exam grading or professional advice.',
      s5Title: '5. Availability & Liability under Austrian Law',
      s5Desc:
        'While the operator strives for reliable operation, no warranty is given for uninterrupted availability or the accuracy of AI outputs. Except for personal injury and mandatory statutory liability (e.g. PHG), liability under Austrian law is limited to intent and gross negligence; liability for slight negligence and indirect damages or loss of local browser storage is excluded to the extent permitted by law.',
      s6Title: '6. Suspension on Misuse',
      s6Desc:
        'The operator reserves the right to restrict or suspend access in case of abuse or violation of these terms.',
    },
    cookies: {
      pageTitle: 'Cookie & Storage Information | Lektio',
      title: 'Cookie & Browser Storage Information',
      subtitle:
        'Transparent overview of cookies and local browser storage under § 165(3) TKG 2021 and GDPR.',
      s1Title: 'Legal Framework (§ 165(3) TKG 2021 & GDPR)',
      s1P1:
        'Under § 165(3) of the Austrian Telecommunications Act 2021 (TKG 2021), storing or accessing information on a user’s device (including HTTP cookies, IndexedDB, and localStorage) requires consent unless strictly necessary to provide a service explicitly requested by the user.',
      s1P2:
        'Lektio uses no analytics, statistics, or marketing trackers — only technically necessary storage. Because no optional cookies or trackers are loaded, no consent popup is needed; first-time visitors see only a brief dismissible notice linking to this page.',
      s2Title: 'Overview of Storage Mechanisms Used',
      colName: 'Name / Technology',
      colCategory: 'Category',
      colPurpose: 'Purpose',
      colDuration: 'Retention',
      rows: [
        {
          name: 'lektio_ai_session',
          category: 'Strictly necessary (Cookie)',
          purpose:
            'AES-256-GCM encrypted storage of your connected Gemini API key or owner login (HttpOnly).',
          duration: '30 days / Disconnect',
        },
        {
          name: 'lektio_oauth_state',
          category: 'Strictly necessary (Cookie)',
          purpose: 'Short-lived CSRF protection during optional Google owner sign-in.',
          duration: '10 minutes',
        },
        {
          name: 'lektio-study-db (IndexedDB)',
          category: 'Strictly necessary (Local storage)',
          purpose:
            'Local storage of your study collections, quizzes, and progress without a server database.',
          duration: 'Until deleted by user',
        },
        {
          name: 'lektio_consent_v1, lektio_theme, lektio_locale, lektio_quiz_language (localStorage)',
          category: 'Strictly necessary (Local storage)',
          purpose:
            'Remembers dismissal of the storage notice, theme (Light/Dark/System), UI language, and preferred quiz language.',
          duration: 'Until deleted by user',
        },
      ],
    },
    kontakt: {
      pageTitle: 'Contact & Privacy Requests | Lektio',
      title: 'Contact & Privacy Requests',
      subtitle:
        'Direct operator contact details and self-service tools for exercising your GDPR rights.',
      operatorHeading: 'Contact the Operator',
      gdprNote:
        'For requests under Art. 15–22 GDPR (access, rectification, erasure, restriction, portability, or objection), please write to the email address above.',
    },
  },
} as const;

type DeepWiden<T> = T extends string
  ? string
  : T extends readonly (infer U)[]
    ? readonly DeepWiden<U>[]
    : T extends object
      ? { readonly [K in keyof T]: DeepWiden<T[K]> }
      : T;

export type TranslationDictionary = DeepWiden<typeof en>;
