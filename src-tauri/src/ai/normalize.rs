use std::collections::HashSet;
use std::sync::OnceLock;
use regex::Regex;
use uuid::Uuid;
use crate::models::quiz::{
    GeminiQuestion, GradingCriterion, MatchingPair, QuestionType, QuizQuestion,
};

pub fn deterministic_shuffle<T: Clone>(items: &[T], seed: &str) -> Vec<T> {
    let mut copy = items.to_vec();
    let mut hash: u32 = 2_166_136_261;
    for unit in seed.encode_utf16() {
        hash ^= u32::from(unit);
        hash = hash.wrapping_mul(16_777_619);
    }

    let mut next_rand = || -> f64 {
        hash = hash.wrapping_add(0x6d2b_79f5);
        let mut t = (hash ^ (hash >> 15)).wrapping_mul(1 | hash);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(61 | t));
        f64::from(t ^ (t >> 14)) / 4_294_967_296.0
    };

    if copy.len() > 1 {
        for i in (1..copy.len()).rev() {
            let j = (next_rand() * ((i + 1) as f64)).floor() as usize;
            copy.swap(i, j);
        }
    }
    copy
}

fn trim_non_empty(items: &[String]) -> Vec<String> {
    items
        .iter()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect()
}

fn match_option_exact_or_unique<'a>(options: &'a [String], answer: &str) -> Option<&'a String> {
    let trimmed = answer.trim();
    if let Some(exact) = options.iter().find(|o| o.as_str() == trimmed) {
        return Some(exact);
    }
    let lower = trimmed.to_lowercase();
    let mut matches = options.iter().filter(|o| o.to_lowercase() == lower);
    let first = matches.next()?;
    if matches.next().is_some() {
        None
    } else {
        Some(first)
    }
}

pub fn validate_and_normalize_questions(raw_questions: Vec<GeminiQuestion>) -> Vec<QuizQuestion> {
    static BLANK_CURLY_RE: OnceLock<Regex> = OnceLock::new();
    static BLANK_BRACKET_RE: OnceLock<Regex> = OnceLock::new();
    static BLANK_UNDERSCORE_RE: OnceLock<Regex> = OnceLock::new();
    static TRUE_SYNONYM_RE: OnceLock<Regex> = OnceLock::new();
    static FALSE_SYNONYM_RE: OnceLock<Regex> = OnceLock::new();

    let blank_curly_re = BLANK_CURLY_RE
        .get_or_init(|| Regex::new(r"(?i)\{\{\s*blank\s*\}\}").unwrap_or_else(|_| unreachable!()));
    let blank_bracket_re = BLANK_BRACKET_RE
        .get_or_init(|| Regex::new(r"(?i)\[\s*blank\s*\]").unwrap_or_else(|_| unreachable!()));
    let blank_underscore_re = BLANK_UNDERSCORE_RE
        .get_or_init(|| Regex::new(r"_{3,}").unwrap_or_else(|_| unreachable!()));
    let true_syn_re = TRUE_SYNONYM_RE
        .get_or_init(|| Regex::new(r"(?i)^(true|wahr|richtig|yes|ja)$").unwrap_or_else(|_| unreachable!()));
    let false_syn_re = FALSE_SYNONYM_RE
        .get_or_init(|| Regex::new(r"(?i)^(false|falsch|no|nein)$").unwrap_or_else(|_| unreachable!()));

    let mut valid = Vec::new();

    for raw in raw_questions {
        let id = Uuid::new_v4().to_string();
        let question_text = raw.question.trim().to_string();
        if question_text.is_empty() {
            continue;
        }

        let options = trim_non_empty(&raw.options);
        let correct_answer = trim_non_empty(&raw.correct_answer);
        let acceptable_alternatives = trim_non_empty(&raw.acceptable_alternatives);
        let hints: Vec<String> = trim_non_empty(&raw.hints).into_iter().take(3).collect();

        match raw.question_type {
            QuestionType::SingleChoice => {
                if options.len() < 2 || correct_answer.is_empty() {
                    continue;
                }
                let Some(matched) = match_option_exact_or_unique(&options, &correct_answer[0])
                else {
                    continue;
                };
                valid.push(QuizQuestion {
                    id,
                    question: question_text,
                    question_type: raw.question_type,
                    difficulty: raw.difficulty,
                    cognitive_level: raw.cognitive_level,
                    topic: raw.topic,
                    options: options.clone(),
                    correct_answer: vec![matched.clone()],
                    acceptable_alternatives,
                    grading_criteria: raw.grading_criteria,
                    partial_credit_guidance: raw.partial_credit_guidance,
                    matching_pairs: raw.matching_pairs,
                    ordering_items: raw.ordering_items,
                    explanation: raw.explanation,
                    misconception_note: raw.misconception_note,
                    hints,
                    source: raw.source,
                    shuffled_matching_right: None,
                    shuffled_ordering_items: None,
                });
            }
            QuestionType::MultipleSelect => {
                if options.len() < 3 || correct_answer.is_empty() {
                    continue;
                }
                let mut seen = HashSet::new();
                let mut matched = Vec::new();
                for ans in &correct_answer {
                    if let Some(opt) = match_option_exact_or_unique(&options, ans) {
                        if seen.insert(opt.clone()) {
                            matched.push(opt.clone());
                        }
                    }
                }
                if matched.is_empty() {
                    continue;
                }
                valid.push(QuizQuestion {
                    id,
                    question: question_text,
                    question_type: raw.question_type,
                    difficulty: raw.difficulty,
                    cognitive_level: raw.cognitive_level,
                    topic: raw.topic,
                    options,
                    correct_answer: matched,
                    acceptable_alternatives,
                    grading_criteria: raw.grading_criteria,
                    partial_credit_guidance: raw.partial_credit_guidance,
                    matching_pairs: raw.matching_pairs,
                    ordering_items: raw.ordering_items,
                    explanation: raw.explanation,
                    misconception_note: raw.misconception_note,
                    hints,
                    source: raw.source,
                    shuffled_matching_right: None,
                    shuffled_ordering_items: None,
                });
            }
            QuestionType::TrueFalse => {
                if correct_answer.is_empty() {
                    continue;
                }
                let normalized_options = if options.len() == 2 {
                    options
                } else {
                    vec!["True".to_string(), "False".to_string()]
                };
                let first_ans = &correct_answer[0];
                let matched = match_option_exact_or_unique(&normalized_options, first_ans)
                    .cloned()
                    .or_else(|| {
                        if true_syn_re.is_match(first_ans) {
                            Some(normalized_options[0].clone())
                        } else if false_syn_re.is_match(first_ans) {
                            Some(normalized_options[1].clone())
                        } else {
                            None
                        }
                    });
                let Some(final_ans) = matched else {
                    continue;
                };
                valid.push(QuizQuestion {
                    id,
                    question: question_text,
                    question_type: raw.question_type,
                    difficulty: raw.difficulty,
                    cognitive_level: raw.cognitive_level,
                    topic: raw.topic,
                    options: normalized_options,
                    correct_answer: vec![final_ans],
                    acceptable_alternatives,
                    grading_criteria: raw.grading_criteria,
                    partial_credit_guidance: raw.partial_credit_guidance,
                    matching_pairs: raw.matching_pairs,
                    ordering_items: raw.ordering_items,
                    explanation: raw.explanation,
                    misconception_note: raw.misconception_note,
                    hints,
                    source: raw.source,
                    shuffled_matching_right: None,
                    shuffled_ordering_items: None,
                });
            }
            QuestionType::ShortAnswer => {
                if correct_answer.is_empty() {
                    continue;
                }
                let criteria = if raw.grading_criteria.is_empty() {
                    vec![GradingCriterion {
                        concept: correct_answer[0].clone(),
                        weight: 1.0,
                        required: true,
                    }]
                } else {
                    raw.grading_criteria
                };
                valid.push(QuizQuestion {
                    id,
                    question: question_text,
                    question_type: raw.question_type,
                    difficulty: raw.difficulty,
                    cognitive_level: raw.cognitive_level,
                    topic: raw.topic,
                    options: vec![],
                    correct_answer,
                    acceptable_alternatives,
                    grading_criteria: criteria,
                    partial_credit_guidance: raw.partial_credit_guidance,
                    matching_pairs: raw.matching_pairs,
                    ordering_items: raw.ordering_items,
                    explanation: raw.explanation,
                    misconception_note: raw.misconception_note,
                    hints,
                    source: raw.source,
                    shuffled_matching_right: None,
                    shuffled_ordering_items: None,
                });
            }
            QuestionType::FillInBlank => {
                if correct_answer.is_empty() {
                    continue;
                }
                let step1 = blank_curly_re.replace_all(&question_text, "___");
                let step2 = blank_bracket_re.replace_all(&step1, "___");
                let mut normalized_q = blank_underscore_re.replace_all(&step2, "___").into_owned();
                if normalized_q.matches("___").count() == 0 {
                    normalized_q = format!("{normalized_q} ___");
                }
                let final_blanks = normalized_q.matches("___").count();
                if correct_answer.len() < final_blanks {
                    continue;
                }
                let trimmed_answers: Vec<String> =
                    correct_answer.into_iter().take(final_blanks).collect();
                valid.push(QuizQuestion {
                    id,
                    question: normalized_q,
                    question_type: raw.question_type,
                    difficulty: raw.difficulty,
                    cognitive_level: raw.cognitive_level,
                    topic: raw.topic,
                    options: vec![],
                    correct_answer: trimmed_answers,
                    acceptable_alternatives,
                    grading_criteria: raw.grading_criteria,
                    partial_credit_guidance: raw.partial_credit_guidance,
                    matching_pairs: raw.matching_pairs,
                    ordering_items: raw.ordering_items,
                    explanation: raw.explanation,
                    misconception_note: raw.misconception_note,
                    hints,
                    source: raw.source,
                    shuffled_matching_right: None,
                    shuffled_ordering_items: None,
                });
            }
            QuestionType::Matching => {
                let pairs: Vec<MatchingPair> = raw
                    .matching_pairs
                    .into_iter()
                    .map(|p| MatchingPair {
                        left: p.left.trim().to_string(),
                        right: p.right.trim().to_string(),
                    })
                    .filter(|p| !p.left.is_empty() && !p.right.is_empty())
                    .collect();
                if pairs.len() < 2 {
                    continue;
                }
                let right_items: Vec<String> = pairs.iter().map(|p| p.right.clone()).collect();
                let shuffled_right = deterministic_shuffle(&right_items, &format!("{id}-match"));
                valid.push(QuizQuestion {
                    id,
                    question: question_text,
                    question_type: raw.question_type,
                    difficulty: raw.difficulty,
                    cognitive_level: raw.cognitive_level,
                    topic: raw.topic,
                    options: vec![],
                    correct_answer: vec![],
                    acceptable_alternatives,
                    grading_criteria: raw.grading_criteria,
                    partial_credit_guidance: raw.partial_credit_guidance,
                    matching_pairs: pairs,
                    ordering_items: raw.ordering_items,
                    explanation: raw.explanation,
                    misconception_note: raw.misconception_note,
                    hints,
                    source: raw.source,
                    shuffled_matching_right: Some(shuffled_right),
                    shuffled_ordering_items: None,
                });
            }
            QuestionType::Ordering => {
                let items = trim_non_empty(&raw.ordering_items);
                if items.len() < 3 {
                    continue;
                }
                let mut shuffled = deterministic_shuffle(&items, &format!("{id}-order"));
                if shuffled == items && items.len() >= 2 {
                    shuffled.rotate_left(1);
                }
                valid.push(QuizQuestion {
                    id,
                    question: question_text,
                    question_type: raw.question_type,
                    difficulty: raw.difficulty,
                    cognitive_level: raw.cognitive_level,
                    topic: raw.topic,
                    options: vec![],
                    correct_answer: vec![],
                    acceptable_alternatives,
                    grading_criteria: raw.grading_criteria,
                    partial_credit_guidance: raw.partial_credit_guidance,
                    matching_pairs: raw.matching_pairs,
                    ordering_items: items,
                    explanation: raw.explanation,
                    misconception_note: raw.misconception_note,
                    hints,
                    source: raw.source,
                    shuffled_matching_right: None,
                    shuffled_ordering_items: Some(shuffled),
                });
            }
        }
    }

    valid
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::quiz::{CognitiveLevel, Difficulty, SourceReference};

    fn base_question(q_type: QuestionType) -> GeminiQuestion {
        GeminiQuestion {
            question: "Sample question".to_string(),
            question_type: q_type,
            difficulty: Difficulty::Medium,
            cognitive_level: CognitiveLevel::Conceptual,
            topic: "Biology".to_string(),
            options: vec![],
            correct_answer: vec![],
            acceptable_alternatives: vec![],
            grading_criteria: vec![],
            partial_credit_guidance: String::new(),
            matching_pairs: vec![],
            ordering_items: vec![],
            explanation: "Because.".to_string(),
            misconception_note: "Careful.".to_string(),
            hints: vec![],
            source: SourceReference {
                filename: "notes.md".to_string(),
                page: Some(1),
                section: None,
                excerpt: None,
            },
        }
    }

    #[test]
    fn normalizes_all_seven_question_types_and_drops_malformed() {
        let mut sc = base_question(QuestionType::SingleChoice);
        sc.options = vec![" Alpha ".to_string(), "Beta".to_string()];
        sc.correct_answer = vec!["alpha".to_string()];

        let mut sc_bad = base_question(QuestionType::SingleChoice);
        sc_bad.options = vec!["One".to_string(), "Two".to_string()];
        sc_bad.correct_answer = vec!["Missing".to_string()];

        let mut ms = base_question(QuestionType::MultipleSelect);
        ms.options = vec!["A".to_string(), "B".to_string(), "C".to_string()];
        ms.correct_answer = vec!["a".to_string(), "C".to_string(), "A".to_string()];

        let mut tf = base_question(QuestionType::TrueFalse);
        tf.correct_answer = vec!["wahr".to_string()];

        let mut sa = base_question(QuestionType::ShortAnswer);
        sa.correct_answer = vec!["ATP powers the cell.".to_string()];

        let mut fib = base_question(QuestionType::FillInBlank);
        fib.question = "Glycolysis happens in the {{blank}} and yields ____ ATP.".to_string();
        fib.correct_answer = vec!["cytosol".to_string(), "2".to_string()];

        let mut mat = base_question(QuestionType::Matching);
        mat.matching_pairs = vec![
            MatchingPair {
                left: "A".to_string(),
                right: "1".to_string(),
            },
            MatchingPair {
                left: "B".to_string(),
                right: "2".to_string(),
            },
        ];

        let mut ord = base_question(QuestionType::Ordering);
        ord.ordering_items = vec!["Step 1".to_string(), "Step 2".to_string(), "Step 3".to_string()];

        let out = validate_and_normalize_questions(vec![sc, sc_bad, ms, tf, sa, fib, mat, ord]);
        assert_eq!(out.len(), 7);
        assert_eq!(out[0].correct_answer, vec!["Alpha"]);
        assert_eq!(out[1].correct_answer, vec!["A", "C"]);
        assert_eq!(out[2].options, vec!["True", "False"]);
        assert_eq!(out[2].correct_answer, vec!["True"]);
        assert_eq!(out[3].grading_criteria.len(), 1);
        assert_eq!(
            out[4].question,
            "Glycolysis happens in the ___ and yields ___ ATP."
        );
        assert!(out[5].shuffled_matching_right.is_some());
        let ord_shuffled = out[6]
            .shuffled_ordering_items
            .as_ref()
            .expect("shuffled ordering");
        assert_ne!(ord_shuffled, &out[6].ordering_items);
    }

    #[test]
    fn normalizes_hints_trims_and_caps_at_three() {
        let mut sc = base_question(QuestionType::SingleChoice);
        sc.options = vec!["A".to_string(), "B".to_string()];
        sc.correct_answer = vec!["A".to_string()];
        sc.hints = vec![
            "  Hint 1  ".to_string(),
            "".to_string(),
            "   ".to_string(),
            "Hint 2".to_string(),
            "Hint 3".to_string(),
            "Hint 4 dropped".to_string(),
        ];

        let out = validate_and_normalize_questions(vec![sc]);
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].hints, vec!["Hint 1", "Hint 2", "Hint 3"]);
    }

    #[test]
    fn prefers_exact_option_match_and_rejects_ambiguous_case_collisions() {
        let mut exact = base_question(QuestionType::SingleChoice);
        exact.options = vec!["f(x)".to_string(), "F(x)".to_string(), "f'(x)".to_string()];
        exact.correct_answer = vec!["F(x)".to_string()];

        let mut ambiguous = base_question(QuestionType::SingleChoice);
        ambiguous.options = vec!["f(x)".to_string(), "F(x)".to_string()];
        ambiguous.correct_answer = vec!["f(X)".to_string()];

        let out = validate_and_normalize_questions(vec![exact, ambiguous]);
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].correct_answer, vec!["F(x)"]);
    }
}
