pub mod ai;
pub mod commands;
pub mod db;
pub mod documents;
pub mod error;
pub mod models;
pub mod secrets;

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::Manager;
use ai::client::GeminiClient;
use db::Database;
use error::{AppError, AppResult};
use secrets::{OsKeyringStore, SecretStore};

const DROPPED_PATH_TTL: Duration = Duration::from_secs(60);
const MAX_DROPPED_PATHS: usize = 64;

pub struct AppState {
    pub db: Database,
    pub secrets: Arc<dyn SecretStore>,
    pub gemini: GeminiClient,
    pub dropped_paths: Mutex<HashMap<PathBuf, Instant>>,
    pub ai_semaphore: Arc<tokio::sync::Semaphore>,
}

impl AppState {
    pub fn allow_dropped_paths(&self, paths: &[PathBuf]) {
        let Ok(mut guard) = self.dropped_paths.lock() else {
            return;
        };
        let now = Instant::now();
        guard.retain(|_, ts| now.duration_since(*ts) <= DROPPED_PATH_TTL);
        for raw in paths {
            if guard.len() >= MAX_DROPPED_PATHS {
                break;
            }
            if let Ok(canonical) = std::fs::canonicalize(raw) {
                guard.insert(canonical, now);
            }
        }
    }

    pub fn take_allowed_dropped_paths(&self, requested: &[String]) -> AppResult<Vec<PathBuf>> {
        let mut guard = self
            .dropped_paths
            .lock()
            .map_err(|_| AppError::Validation("File access state unavailable.".to_string()))?;
        let now = Instant::now();
        guard.retain(|_, ts| now.duration_since(*ts) <= DROPPED_PATH_TTL);

        let mut verified = Vec::with_capacity(requested.len());
        for raw in requested {
            let Ok(canonical) = std::fs::canonicalize(raw) else {
                return Err(AppError::Validation(
                    "File access denied. Select files using the file picker or drag-and-drop."
                        .to_string(),
                ));
            };
            if guard.remove(&canonical).is_none() {
                return Err(AppError::Validation(
                    "File access denied. Select files using the file picker or drag-and-drop."
                        .to_string(),
                ));
            }
            verified.push(canonical);
        }
        Ok(verified)
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("Failed to resolve app data directory: {e}"))?;
            let db_path = data_dir.join("lektio.sqlite3");
            let db = Database::open(&db_path)
                .map_err(|e| format!("Failed to open SQLite database: {e}"))?;
            app.manage(AppState {
                db,
                secrets: Arc::new(OsKeyringStore),
                gemini: GeminiClient::new(),
                dropped_paths: Mutex::new(HashMap::new()),
                ai_semaphore: Arc::new(tokio::sync::Semaphore::new(4)),
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
                if let Some(state) = window.try_state::<AppState>() {
                    state.allow_dropped_paths(paths);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::storage::db_list_collections,
            commands::storage::db_get_collection,
            commands::storage::db_save_collection,
            commands::storage::db_delete_collection,
            commands::storage::db_list_quizzes,
            commands::storage::db_list_quizzes_by_collection,
            commands::storage::db_get_quiz,
            commands::storage::db_save_quiz,
            commands::storage::db_delete_quiz,
            commands::storage::db_get_dashboard_stats,
            commands::storage::db_export_all_data,
            commands::storage::db_export_backup_with_dialog,
            commands::storage::db_import_data,
            commands::storage::db_clear_all_data,
            commands::storage::db_list_review_cards,
            commands::storage::db_list_review_cards_by_collection,
            commands::storage::db_list_due_review_cards,
            commands::storage::db_save_review_card,
            commands::storage::db_save_review_cards_batch,
            commands::storage::db_delete_review_card,
            commands::storage::db_get_study_guide_by_collection,
            commands::storage::db_save_study_guide,
            commands::storage::db_delete_study_guide,
            commands::account::get_ai_account_status,
            commands::account::connect_gemini_key,
            commands::account::update_gemini_model,
            commands::account::disconnect_gemini_key,
            commands::documents::pick_and_parse_documents,
            commands::documents::parse_document_paths,
            commands::documents::parse_document_files,
            commands::quiz::generate_quiz,
            commands::quiz::grade_short_answer,
            commands::mastery::generate_study_guide,
            commands::mastery::generate_flashcards,
            commands::mastery::ask_socratic_tutor,
            commands::mastery::evaluate_feynman_explanation,
            commands::updater::get_app_version,
            commands::updater::check_for_updates,
            commands::updater::install_update,
        ])
        .run(tauri::generate_context!())
        .unwrap_or_else(|e| eprintln!("Error while running Lektio: {e}"));
}
