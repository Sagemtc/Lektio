use std::path::PathBuf;
use serde::{Deserialize, Serialize};
use tauri::State;
use crate::ai::models::normalize_gemini_model;
use crate::documents::{
    parse_file_bytes, sanitize_filename, MAX_FILES_PER_REQUEST, MAX_FILE_SIZE_BYTES,
    MAX_TOTAL_UPLOAD_BYTES,
};
use crate::error::{AppError, AppResult};
use crate::models::document::ProcessedDocument;
use crate::AppState;

const SETTING_MODEL_KEY: &str = "selected_model";

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IncomingDocumentFile {
    pub filename: String,
    #[serde(default)]
    pub mime_type: String,
    pub bytes: Vec<u8>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentParseItemError {
    pub filename: String,
    pub error: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentParseResponse {
    pub documents: Vec<ProcessedDocument>,
    pub errors: Vec<DocumentParseItemError>,
}

fn validate_batch_count(count: usize) -> AppResult<()> {
    if count == 0 {
        return Err(AppError::Validation("No files were selected.".to_string()));
    }
    if count > MAX_FILES_PER_REQUEST {
        return Err(AppError::Validation(format!(
            "Too many files in one upload ({count}). Maximum is {MAX_FILES_PER_REQUEST} files per request."
        )));
    }
    Ok(())
}

async fn resolve_optional_ai_creds(state: &AppState) -> AppResult<Option<(String, String)>> {
    let Some(key) = state.secrets.get_api_key()? else {
        return Ok(None);
    };
    let stored_model = state.db.get_setting(SETTING_MODEL_KEY)?;
    let model = normalize_gemini_model(stored_model.as_deref());
    Ok(Some((key, model)))
}

#[tauri::command]
pub async fn parse_document_paths(
    state: State<'_, AppState>,
    paths: Vec<String>,
) -> AppResult<DocumentParseResponse> {
    validate_batch_count(paths.len())?;

    let mut total_size = 0u64;
    for p in &paths {
        let meta = std::fs::metadata(p).map_err(|e| {
            AppError::DocumentParse(format!("Could not read file \"{p}\": {e}"))
        })?;
        total_size = total_size.saturating_add(meta.len());
    }
    if total_size > MAX_TOTAL_UPLOAD_BYTES {
        return Err(AppError::Validation(
            "Total upload size exceeds the 40 MB per-request limit.".to_string(),
        ));
    }

    let creds = resolve_optional_ai_creds(&state).await?;
    let creds_ref = creds.as_ref().map(|(k, m)| (k.as_str(), m.as_str()));

    let mut documents = Vec::new();
    let mut errors = Vec::new();

    for raw_path in paths {
        let path_buf = PathBuf::from(&raw_path);
        let filename = path_buf
            .file_name()
            .and_then(|n| n.to_str())
            .map(sanitize_filename)
            .unwrap_or_else(|| "untitled".to_string());

        let meta = match std::fs::metadata(&path_buf) {
            Ok(m) => m,
            Err(e) => {
                errors.push(DocumentParseItemError {
                    filename,
                    error: format!("Could not read file: {e}"),
                });
                continue;
            }
        };

        if meta.len() > MAX_FILE_SIZE_BYTES {
            errors.push(DocumentParseItemError {
                filename: filename.clone(),
                error: format!("\"{filename}\" exceeds the 15 MB per-file limit."),
            });
            continue;
        }

        let bytes = match std::fs::read(&path_buf) {
            Ok(b) => b,
            Err(e) => {
                errors.push(DocumentParseItemError {
                    filename,
                    error: format!("Could not read file: {e}"),
                });
                continue;
            }
        };

        match parse_file_bytes(&filename, None, &bytes, &state.gemini, creds_ref).await {
            Ok(doc) => documents.push(doc),
            Err(e) => errors.push(DocumentParseItemError {
                filename,
                error: e.to_string(),
            }),
        }
    }

    Ok(DocumentParseResponse { documents, errors })
}

#[tauri::command]
pub async fn parse_document_files(
    state: State<'_, AppState>,
    files: Vec<IncomingDocumentFile>,
) -> AppResult<DocumentParseResponse> {
    validate_batch_count(files.len())?;

    let total_size: u64 = files.iter().map(|f| f.bytes.len() as u64).sum();
    if total_size > MAX_TOTAL_UPLOAD_BYTES {
        return Err(AppError::Validation(
            "Total upload size exceeds the 40 MB per-request limit.".to_string(),
        ));
    }

    let creds = resolve_optional_ai_creds(&state).await?;
    let creds_ref = creds.as_ref().map(|(k, m)| (k.as_str(), m.as_str()));

    let mut documents = Vec::new();
    let mut errors = Vec::new();

    for file in files {
        let filename = sanitize_filename(&file.filename);
        match parse_file_bytes(
            &filename,
            Some(&file.mime_type),
            &file.bytes,
            &state.gemini,
            creds_ref,
        )
        .await
        {
            Ok(doc) => documents.push(doc),
            Err(e) => errors.push(DocumentParseItemError {
                filename,
                error: e.to_string(),
            }),
        }
    }

    Ok(DocumentParseResponse { documents, errors })
}
