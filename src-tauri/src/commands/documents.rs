use std::io::Read;
use std::path::{Path, PathBuf};
use serde::{Deserialize, Serialize};
use tauri::State;
use tauri_plugin_dialog::DialogExt;
use crate::ai::models::normalize_gemini_model;
use crate::documents::{
    parse_file_bytes, sanitize_filename, MAX_BATCH_EXTRACTED_TEXT_BYTES, MAX_FILES_PER_REQUEST,
    MAX_FILE_SIZE_BYTES, MAX_TOTAL_UPLOAD_BYTES, SUPPORTED_EXTENSIONS,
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
    #[allow(dead_code)]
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

fn read_regular_file_bounded(path: &Path, filename: &str) -> Result<Vec<u8>, String> {
    let file = std::fs::File::open(path).map_err(|_| "Could not open file.".to_string())?;
    let meta = file
        .metadata()
        .map_err(|_| "Could not inspect file metadata.".to_string())?;
    if !meta.is_file() {
        return Err(format!("\"{filename}\" is not a regular file."));
    }
    if meta.len() > MAX_FILE_SIZE_BYTES {
        return Err(format!("\"{filename}\" exceeds the 15 MB per-file limit."));
    }
    let mut buf = Vec::new();
    file.take(MAX_FILE_SIZE_BYTES + 1)
        .read_to_end(&mut buf)
        .map_err(|_| "Could not read file contents.".to_string())?;
    if buf.len() as u64 > MAX_FILE_SIZE_BYTES {
        return Err(format!("\"{filename}\" exceeds the 15 MB per-file limit."));
    }
    Ok(buf)
}

async fn resolve_optional_ai_creds(state: &AppState) -> AppResult<Option<(zeroize::Zeroizing<String>, String)>> {
    let Some(key) = state.secrets.get_api_key()? else {
        return Ok(None);
    };
    let stored_model = state.db.get_setting(SETTING_MODEL_KEY)?;
    let model = normalize_gemini_model(stored_model.as_deref());
    Ok(Some((key, model)))
}

async fn parse_verified_paths(
    state: &AppState,
    paths: Vec<PathBuf>,
) -> AppResult<DocumentParseResponse> {
    validate_batch_count(paths.len())?;

    let creds = resolve_optional_ai_creds(state).await?;
    let creds_ref = creds.as_ref().map(|(k, m)| (k.as_str(), m.as_str()));

    let mut documents = Vec::new();
    let mut errors = Vec::new();
    let mut total_bytes_read = 0u64;
    let mut total_extracted_bytes = 0usize;

    for path_buf in paths {
        let filename = path_buf
            .file_name()
            .and_then(|n| n.to_str())
            .map(sanitize_filename)
            .unwrap_or_else(|| "untitled".to_string());

        let bytes = match read_regular_file_bounded(&path_buf, &filename) {
            Ok(b) => b,
            Err(error) => {
                errors.push(DocumentParseItemError { filename, error });
                continue;
            }
        };

        total_bytes_read = total_bytes_read.saturating_add(bytes.len() as u64);
        if total_bytes_read > MAX_TOTAL_UPLOAD_BYTES {
            errors.push(DocumentParseItemError {
                filename,
                error: "Total upload size exceeds the 40 MB per-request limit.".to_string(),
            });
            break;
        }

        let _permit = state
            .ai_semaphore
            .acquire()
            .await
            .map_err(|_| AppError::DocumentParse("Document service unavailable.".to_string()))?;

        match parse_file_bytes(&filename, None, &bytes, &state.gemini, creds_ref).await {
            Ok(doc) => {
                let doc_text_bytes: usize = doc.sections.iter().map(|s| s.content.len()).sum();
                total_extracted_bytes = total_extracted_bytes.saturating_add(doc_text_bytes);
                if total_extracted_bytes > MAX_BATCH_EXTRACTED_TEXT_BYTES {
                    errors.push(DocumentParseItemError {
                        filename,
                        error: "Total extracted text exceeds the 20 MB per-batch limit.".to_string(),
                    });
                    break;
                }
                documents.push(doc);
            }
            Err(e) => errors.push(DocumentParseItemError {
                filename,
                error: e.to_string(),
            }),
        }
    }

    Ok(DocumentParseResponse { documents, errors })
}

#[tauri::command]
pub async fn pick_and_parse_documents(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> AppResult<Option<DocumentParseResponse>> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .add_filter("Study Materials", SUPPORTED_EXTENSIONS)
        .pick_files(move |selected| {
            let _ = tx.send(selected);
        });

    let selected = rx
        .await
        .map_err(|_| AppError::DocumentParse("File picker failed to respond.".to_string()))?;
    let Some(file_paths) = selected else {
        return Ok(None);
    };

    let mut verified = Vec::with_capacity(file_paths.len());
    for fp in file_paths {
        let path = fp
            .into_path()
            .map_err(|_| AppError::Validation("Invalid file selection.".to_string()))?;
        verified.push(path);
    }

    Ok(Some(parse_verified_paths(&state, verified).await?))
}

#[tauri::command]
pub async fn parse_document_paths(
    state: State<'_, AppState>,
    paths: Vec<String>,
) -> AppResult<DocumentParseResponse> {
    validate_batch_count(paths.len())?;
    let verified = state.take_allowed_dropped_paths(&paths)?;
    parse_verified_paths(&state, verified).await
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
    let mut total_extracted_bytes = 0usize;

    for file in files {
        let filename = sanitize_filename(&file.filename);
        let _permit = state
            .ai_semaphore
            .acquire()
            .await
            .map_err(|_| AppError::DocumentParse("Document service unavailable.".to_string()))?;

        // Never trust caller-provided mime_type; parse_file_bytes derives MIME from validated extension/magic bytes.
        match parse_file_bytes(&filename, None, &file.bytes, &state.gemini, creds_ref).await {
            Ok(doc) => {
                let doc_text_bytes: usize = doc.sections.iter().map(|s| s.content.len()).sum();
                total_extracted_bytes = total_extracted_bytes.saturating_add(doc_text_bytes);
                if total_extracted_bytes > MAX_BATCH_EXTRACTED_TEXT_BYTES {
                    errors.push(DocumentParseItemError {
                        filename,
                        error: "Total extracted text exceeds the 20 MB per-batch limit.".to_string(),
                    });
                    break;
                }
                documents.push(doc);
            }
            Err(e) => errors.push(DocumentParseItemError {
                filename,
                error: e.to_string(),
            }),
        }
    }

    Ok(DocumentParseResponse { documents, errors })
}
