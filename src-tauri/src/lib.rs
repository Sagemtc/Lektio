pub mod ai;
pub mod commands;
pub mod db;
pub mod documents;
pub mod error;
pub mod models;
pub mod secrets;

use std::sync::Arc;
use tauri::Manager;
use ai::client::GeminiClient;
use db::Database;
use secrets::{OsKeyringStore, SecretStore};

pub struct AppState {
    pub db: Database,
    pub secrets: Arc<dyn SecretStore>,
    pub gemini: GeminiClient,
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
            });
            Ok(())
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
            commands::storage::db_export_backup_to_path,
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
