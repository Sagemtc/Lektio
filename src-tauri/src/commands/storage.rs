use tauri::State;
use tauri_plugin_dialog::DialogExt;
use crate::error::{AppError, AppResult};
use crate::models::backup::{
    DashboardStats, ExportFileSummary, ImportConflictStrategy, ImportSummary, LektioDataExport,
};
use crate::models::document::LearningCollection;
use crate::models::mastery::{ReviewCard, StudyGuide};
use crate::models::quiz::QuizSession;
use crate::AppState;

fn sanitize_export_filename(raw: Option<&str>) -> String {
    let base = raw
        .unwrap_or("lektio-backup.json")
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or("lektio-backup.json");
    let cleaned: String = base
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
        .collect();
    let trimmed = cleaned.trim_matches('.');
    if trimmed.is_empty() {
        "lektio-backup.json".to_string()
    } else if trimmed.to_lowercase().ends_with(".json") {
        trimmed.to_string()
    } else {
        format!("{trimmed}.json")
    }
}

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
pub async fn db_export_backup_with_dialog(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    default_filename: Option<String>,
) -> AppResult<Option<ExportFileSummary>> {
    let safe_name = sanitize_export_filename(default_filename.as_deref());
    let (tx, rx) = tokio::sync::oneshot::channel();

    app.dialog()
        .file()
        .set_file_name(&safe_name)
        .add_filter("JSON", &["json"])
        .save_file(move |file_path| {
            let _ = tx.send(file_path);
        });

    let selected = rx
        .await
        .map_err(|_| AppError::Io(std::io::Error::other("Save dialog failed to respond.")))?;
    let Some(file_path) = selected else {
        return Ok(None);
    };
    let target = file_path
        .into_path()
        .map_err(|e| AppError::Validation(format!("Invalid export destination: {e}")))?;

    let payload = state.db.export_all_data()?;
    let json = serde_json::to_string_pretty(&payload)?;
    std::fs::write(&target, json)?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if let Err(e) = std::fs::set_permissions(&target, std::fs::Permissions::from_mode(0o600)) {
            eprintln!("Warning: could not restrict backup file permissions: {e}");
        }
    }

    Ok(Some(ExportFileSummary {
        collections: payload.collections.len(),
        quizzes: payload.quizzes.len(),
    }))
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
