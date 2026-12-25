use std::collections::HashMap;
use serde::{Deserialize, Serialize};
use super::document::ProcessedDocument;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum QuestionType {
    SingleChoice,
    MultipleSelect,
    TrueFalse,
    ShortAnswer,
    FillInBlank,
    Matching,
    Ordering,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Difficulty {
    Easy,
    Medium,
    Hard,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum QuizDifficultyConfig {
    Easy,
    Medium,
    Hard,
    Mixed,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum QuizMode {
    Practice,
    Exam,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CognitiveLevel {
    Factual,
    Conceptual,
    Application,
    Reasoning,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ConfidenceLevel {
    Guess,
    Unsure,
    Certain,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ErrorTag {
    Conceptual,
    Memory,
    Careless,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GradingCriterion {
    pub concept: String,
    pub weight: f64,
    pub required: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchingPair {
    pub left: String,
    pub right: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SourceReference {
    pub filename: String,
    pub page: Option<u32>,
    pub section: Option<String>,
    pub excerpt: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GeminiQuestion {
    pub question: String,
    #[serde(rename = "type")]
    pub question_type: QuestionType,
    pub difficulty: Difficulty,
    pub cognitive_level: CognitiveLevel,
    pub topic: String,
    pub options: Vec<String>,
    pub correct_answer: Vec<String>,
    pub acceptable_alternatives: Vec<String>,
    pub grading_criteria: Vec<GradingCriterion>,
    pub partial_credit_guidance: String,
    pub matching_pairs: Vec<MatchingPair>,
    pub ordering_items: Vec<String>,
    pub explanation: String,
    pub misconception_note: String,
    #[serde(default)]
    pub hints: Vec<String>,
    pub source: SourceReference,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GeminiQuizResponse {
    pub language: String,
    pub insufficient_material_note: Option<String>,
    pub questions: Vec<GeminiQuestion>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuizQuestion {
    pub id: String,
    pub question: String,
    #[serde(rename = "type")]
    pub question_type: QuestionType,
    pub difficulty: Difficulty,
    pub cognitive_level: CognitiveLevel,
    pub topic: String,
    pub options: Vec<String>,
    pub correct_answer: Vec<String>,
    pub acceptable_alternatives: Vec<String>,
    pub grading_criteria: Vec<GradingCriterion>,
    pub partial_credit_guidance: String,
    pub matching_pairs: Vec<MatchingPair>,
    pub ordering_items: Vec<String>,
    pub explanation: String,
    pub misconception_note: String,
    #[serde(default)]
    pub hints: Vec<String>,
    pub source: SourceReference,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub shuffled_matching_right: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub shuffled_ordering_items: Option<Vec<String>>,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserAnswer {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub selected_options: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub text_answer: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub blank_answers: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub matched_pairs: Option<HashMap<String, String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ordered_items: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub confidence: Option<ConfidenceLevel>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hints_used: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error_tag: Option<ErrorTag>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub flagged: Option<bool>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CriterionResult {
    pub concept: String,
    pub met: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum GradingStatus {
    Correct,
    Partial,
    Incorrect,
    Skipped,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EvaluatedBy {
    Deterministic,
    Gemini,
    DemoRubric,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GradingResult {
    pub status: GradingStatus,
    pub score: f64,
    pub feedback: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub misconception: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub criteria_results: Option<Vec<CriterionResult>>,
    pub evaluated_by: EvaluatedBy,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub overridden_by_user: Option<bool>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum QuizStatus {
    InProgress,
    Completed,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum GeneratedBy {
    Gemini,
    Demo,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuizSession {
    pub id: String,
    pub collection_id: String,
    pub collection_title: String,
    pub title: String,
    pub created_at: String,
    pub updated_at: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub completed_at: Option<String>,
    pub status: QuizStatus,
    pub mode: QuizMode,
    pub language: String,
    pub difficulty: QuizDifficultyConfig,
    pub generated_by: GeneratedBy,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub insufficient_material_note: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub context_truncated: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub included_words: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub total_words: Option<usize>,
    pub source_document_ids: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub study_prompt: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub teacher_notes: Option<String>,
    pub focus_topics: Vec<String>,
    pub questions: Vec<QuizQuestion>,
    pub current_index: usize,
    pub answers: HashMap<String, UserAnswer>,
    pub results: HashMap<String, GradingResult>,
    pub elapsed_seconds: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub time_limit_seconds: Option<u64>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerateQuizRequest {
    pub collection_title: String,
    #[serde(default)]
    pub documents: Vec<ProcessedDocument>,
    #[serde(default)]
    pub selected_document_ids: Vec<String>,
    pub study_prompt: Option<String>,
    pub teacher_notes: Option<String>,
    pub question_count: u32,
    pub difficulty: QuizDifficultyConfig,
    pub question_types: Vec<QuestionType>,
    #[serde(default = "default_true")]
    pub smart_mix: bool,
    #[serde(default)]
    pub focus_topics: Vec<String>,
    pub custom_focus: Option<String>,
    pub mode: QuizMode,
    #[serde(default = "default_auto")]
    pub language: String,
    #[serde(default)]
    pub use_demo_mode: bool,
}

fn default_true() -> bool {
    true
}

fn default_auto() -> String {
    "auto".to_string()
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GradeAnswerRequest {
    pub question: QuizQuestion,
    pub student_answer: String,
    #[serde(default = "default_en")]
    pub language: String,
    #[serde(default)]
    pub use_demo_mode: bool,
}

fn default_en() -> String {
    "en".to_string()
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GeminiShortAnswerGrading {
    pub status: GradingStatus,
    pub score: f64,
    pub feedback: String,
    pub misconception: Option<String>,
    pub criteria_results: Vec<CriterionResult>,
}
