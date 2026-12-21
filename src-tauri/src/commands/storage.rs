use std::path::PathBuf;
use tauri::State;
use crate::error::AppResult;
use crate::models::backup::{
    DashboardStats, ExportFileSummary, ImportConflictStrategy, ImportSummary, LektioDataExport,
};
use crate::models::document::LearningCollection;
use crate::models::mastery::{ReviewCard, StudyGuide};
use crate::models::quiz::QuizSession;
use crate::AppState;

#[tauri::command]
pub fn db_list_collections(state: State<'_, AppState>) -> AppResult<Vec<LearningCollection>> {
    state.db.list_collections()
}

#[tauri::command]
pub fn db_get_collection(
    state: State<'_, AppState>,
    id: String,
) -> AppResult<Option<LearningCollection>> {
    state.db.get_collection(&id)
}

#[tauri::command]
pub fn db_save_collection(
    state: State<'_, AppState>,
    collection: LearningCollection,
) -> AppResult<()> {
    state.db.save_collection(&collection)
}

#[tauri::command]
pub fn db_delete_collection(state: State<'_, AppState>, id: String) -> AppResult<()> {
    state.db.delete_collection(&id)
}

#[tauri::command]
pub fn db_list_quizzes(state: State<'_, AppState>) -> AppResult<Vec<QuizSession>> {
    state.db.list_quizzes()
}

#[tauri::command]
pub fn db_list_quizzes_by_collection(
    state: State<'_, AppState>,
    collection_id: String,
) -> AppResult<Vec<QuizSession>> {
    state.db.list_quizzes_by_collection(&collection_id)
}

#[tauri::command]
pub fn db_get_quiz(state: State<'_, AppState>, id: String) -> AppResult<Option<QuizSession>> {
    state.db.get_quiz(&id)
}

#[tauri::command]
pub fn db_save_quiz(state: State<'_, AppState>, quiz: QuizSession) -> AppResult<()> {
    state.db.save_quiz(&quiz)
}

#[tauri::command]
pub fn db_delete_quiz(state: State<'_, AppState>, id: String) -> AppResult<()> {
    state.db.delete_quiz(&id)
}

#[tauri::command]
pub fn db_get_dashboard_stats(state: State<'_, AppState>) -> AppResult<DashboardStats> {
    state.db.get_dashboard_stats()
}

#[tauri::command]
pub fn db_export_all_data(state: State<'_, AppState>) -> AppResult<LektioDataExport> {
    state.db.export_all_data()
}

#[tauri::command]
pub fn db_export_backup_to_path(
    state: State<'_, AppState>,
    path: String,
) -> AppResult<ExportFileSummary> {
    let payload = state.db.export_all_data()?;
    let json = serde_json::to_string_pretty(&payload)?;
    let target = PathBuf::from(path);
    std::fs::write(target, json)?;
    Ok(ExportFileSummary {
        collections: payload.collections.len(),
        quizzes: payload.quizzes.len(),
    })
}

#[tauri::command]
pub fn db_import_data(
    state: State<'_, AppState>,
    payload: LektioDataExport,
    strategy: ImportConflictStrategy,
) -> AppResult<ImportSummary> {
    state.db.import_data(&payload, strategy)
}

#[tauri::command]
pub fn db_clear_all_data(state: State<'_, AppState>) -> AppResult<()> {
    state.db.clear_all_data()
}

#[tauri::command]
pub fn db_list_review_cards(state: State<'_, AppState>) -> AppResult<Vec<ReviewCard>> {
    state.db.list_review_cards()
}

#[tauri::command]
pub fn db_list_review_cards_by_collection(
    state: State<'_, AppState>,
    collection_id: String,
) -> AppResult<Vec<ReviewCard>> {
    state.db.list_review_cards_by_collection(&collection_id)
}

#[tauri::command]
pub fn db_list_due_review_cards(
    state: State<'_, AppState>,
    now_iso: String,
) -> AppResult<Vec<ReviewCard>> {
    state.db.list_due_review_cards(&now_iso)
}

#[tauri::command]
pub fn db_save_review_card(state: State<'_, AppState>, card: ReviewCard) -> AppResult<()> {
    state.db.save_review_card(&card)
}

#[tauri::command]
pub fn db_save_review_cards_batch(
    state: State<'_, AppState>,
    cards: Vec<ReviewCard>,
) -> AppResult<()> {
    state.db.save_review_cards_batch(&cards)
}

#[tauri::command]
pub fn db_delete_review_card(state: State<'_, AppState>, id: String) -> AppResult<()> {
    state.db.delete_review_card(&id)
}

#[tauri::command]
pub fn db_get_study_guide_by_collection(
    state: State<'_, AppState>,
    collection_id: String,
) -> AppResult<Option<StudyGuide>> {
    state.db.get_study_guide_by_collection(&collection_id)
}

#[tauri::command]
pub fn db_save_study_guide(state: State<'_, AppState>, guide: StudyGuide) -> AppResult<()> {
    state.db.save_study_guide(&guide)
}

#[tauri::command]
pub fn db_delete_study_guide(state: State<'_, AppState>, id: String) -> AppResult<()> {
    state.db.delete_study_guide(&id)
}
