use serde::{Deserialize, Serialize};
use super::document::LearningCollection;
use super::mastery::{ReviewCard, StudyGuide};
use super::quiz::QuizSession;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedQuizSession {
    #[serde(flatten)]
    pub session: QuizSession,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ai_generated: Option<bool>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LektioDataExport {
    #[serde(default)]
    pub exported_at: String,
    pub schema_version: u32,
    pub app: String,
    #[serde(default)]
    pub ai_transparency_notice: String,
    pub collections: Vec<LearningCollection>,
    pub quizzes: Vec<ExportedQuizSession>,
    #[serde(default)]
    pub review_cards: Vec<ReviewCard>,
    #[serde(default)]
    pub study_guides: Vec<StudyGuide>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ImportConflictStrategy {
    Skip,
    Copy,
    Replace,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportSummary {
    pub collections_added: usize,
    pub collections_replaced: usize,
    pub collections_skipped: usize,
    pub quizzes_added: usize,
    pub quizzes_replaced: usize,
    pub quizzes_skipped: usize,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TopicStat {
    pub topic: String,
    pub correct: f64,
    pub total: usize,
    pub accuracy: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardStats {
    pub completed_quizzes: usize,
    pub in_progress_quizzes: usize,
    pub total_questions_answered: usize,
    pub overall_accuracy: i64,
    pub weak_topics: Vec<TopicStat>,
    pub strong_topics: Vec<TopicStat>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportFileSummary {
    pub collections: usize,
    pub quizzes: usize,
}
