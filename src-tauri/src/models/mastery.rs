use serde::{Deserialize, Serialize};
use super::document::ProcessedDocument;
use super::quiz::{GeneratedBy, QuizQuestion, SourceReference};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CardState {
    New,
    Learning,
    Review,
    Relearning,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReviewCard {
    pub id: String,
    pub collection_id: String,
    pub topic: String,
    pub front: String,
    pub back: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<SourceReference>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_question_id: Option<String>,
    pub stability: f64,
    pub difficulty: f64,
    pub reps: u32,
    pub lapses: u32,
    pub state: CardState,
    pub due_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_reviewed_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StudyGuideSection {
    pub heading: String,
    #[serde(default)]
    pub key_points: Vec<String>,
    #[serde(default)]
    pub formulas_or_rules: Vec<String>,
    #[serde(default)]
    pub common_pitfalls: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<SourceReference>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlossaryItem {
    pub term: String,
    pub definition: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StudyGuide {
    pub id: String,
    pub collection_id: String,
    pub title: String,
    pub language: String,
    pub generated_by: GeneratedBy,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    pub executive_summary: String,
    #[serde(default)]
    pub sections: Vec<StudyGuideSection>,
    #[serde(default)]
    pub quick_glossary: Vec<GlossaryItem>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GeminiStudyGuideResponse {
    pub language: String,
    pub executive_summary: String,
    #[serde(default)]
    pub sections: Vec<StudyGuideSection>,
    #[serde(default)]
    pub quick_glossary: Vec<GlossaryItem>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TutorRole {
    User,
    Assistant,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TutorMessage {
    pub role: TutorRole,
    pub content: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TutorChatRequest {
    pub question: QuizQuestion,
    #[serde(default)]
    pub student_answer: Option<String>,
    #[serde(default)]
    pub history: Vec<TutorMessage>,
    pub user_message: String,
    #[serde(default)]
    pub source_excerpt: Option<String>,
    #[serde(default = "default_en")]
    pub language: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TutorChatResponse {
    pub reply: String,
    #[serde(default)]
    pub follow_up_prompts: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FeynmanVerdict {
    Mastered,
    Almost,
    NeedsWork,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FeynmanCheckRequest {
    pub collection_title: String,
    pub topic: String,
    pub explanation: String,
    #[serde(default)]
    pub reference_excerpt: Option<String>,
    #[serde(default = "default_en")]
    pub language: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FeynmanCheckResponse {
    pub clarity_score: u32,
    pub verdict: FeynmanVerdict,
    #[serde(default)]
    pub strengths: Vec<String>,
    #[serde(default)]
    pub missing_or_inaccurate: Vec<String>,
    pub next_step_tip: String,
    pub refined_explanation: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerateStudyGuideRequest {
    pub collection_id: String,
    pub collection_title: String,
    #[serde(default)]
    pub documents: Vec<ProcessedDocument>,
    #[serde(default)]
    pub study_prompt: Option<String>,
    #[serde(default)]
    pub teacher_notes: Option<String>,
    #[serde(default)]
    pub focus_topics: Vec<String>,
    #[serde(default = "default_auto")]
    pub language: String,
}

fn default_en() -> String {
    "en".to_string()
}

fn default_auto() -> String {
    "auto".to_string()
}

fn default_card_count() -> u32 {
    8
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerateFlashcardsRequest {
    pub collection_id: String,
    pub collection_title: String,
    #[serde(default)]
    pub documents: Vec<ProcessedDocument>,
    #[serde(default)]
    pub study_prompt: Option<String>,
    #[serde(default)]
    pub teacher_notes: Option<String>,
    #[serde(default)]
    pub focus_topics: Vec<String>,
    #[serde(default = "default_card_count")]
    pub card_count: u32,
    #[serde(default = "default_auto")]
    pub language: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GeneratedFlashcardItem {
    pub topic: String,
    pub front: String,
    pub back: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<SourceReference>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GeminiFlashcardsResponse {
    pub language: String,
    #[serde(default)]
    pub cards: Vec<GeneratedFlashcardItem>,
}
