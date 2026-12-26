use serde::Serialize;
use tauri::State;
use crate::ai::models::{
    available_models_vec, is_available_model, normalize_gemini_model, sanitize_model_name,
    DEFAULT_GEMINI_MODEL,
};
use crate::error::{AppError, AppResult};
use crate::secrets::mask_api_key;
use crate::AppState;

const SETTING_MODEL_KEY: &str = "selected_model";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopAiAccountStatus {
    pub ai_configured: bool,
    pub key_hint: Option<String>,
    pub model: String,
    pub available_models: Vec<String>,
}

pub fn build_account_status(state: &AppState) -> AppResult<DesktopAiAccountStatus> {
    let stored_model = state.db.get_setting(SETTING_MODEL_KEY)?;
    let model = normalize_gemini_model(stored_model.as_deref());
    let api_key = state.secrets.get_api_key()?;
    let ai_configured = api_key.is_some();
    let key_hint = api_key.as_deref().map(|k| mask_api_key(k.as_str()));

    let mut available_models = available_models_vec();
    if !available_models.contains(&model) {
        available_models.insert(0, model.clone());
    }

    Ok(DesktopAiAccountStatus {
        ai_configured,
        key_hint,
        model,
        available_models,
    })
}

#[tauri::command]
pub fn get_ai_account_status(state: State<'_, AppState>) -> AppResult<DesktopAiAccountStatus> {
    build_account_status(&state)
}

#[tauri::command]
pub async fn connect_gemini_key(
    state: State<'_, AppState>,
    api_key: String,
    model: Option<String>,
) -> AppResult<DesktopAiAccountStatus> {
    let trimmed_key = zeroize::Zeroizing::new(api_key.trim().to_string());
    let requested = model
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(DEFAULT_GEMINI_MODEL);

    let sanitized = sanitize_model_name(Some(requested))
        .ok_or_else(|| AppError::Validation("Invalid Gemini model identifier.".to_string()))?;
    let target_model = normalize_gemini_model(Some(&sanitized));
    if !is_available_model(&target_model) {
        return Err(AppError::Validation(
            "Selected Gemini model is not in the supported model catalog.".to_string(),
        ));
    }

    state.gemini.verify_api_key(&trimmed_key, &target_model).await?;
    state.secrets.set_api_key(&trimmed_key)?;
    state.db.set_setting(SETTING_MODEL_KEY, &target_model)?;

    build_account_status(&state)
}

#[tauri::command]
pub async fn update_gemini_model(
    state: State<'_, AppState>,
    model: String,
) -> AppResult<DesktopAiAccountStatus> {
    let sanitized = sanitize_model_name(Some(&model))
        .ok_or_else(|| AppError::Validation("Invalid Gemini model identifier.".to_string()))?;
    let target_model = normalize_gemini_model(Some(&sanitized));
    if !is_available_model(&target_model) {
        return Err(AppError::Validation(
            "Selected Gemini model is not in the supported model catalog.".to_string(),
        ));
    }

    let api_key = state.secrets.get_api_key()?.ok_or_else(|| {
        AppError::Validation("Connect an AI account first to save a preferred model.".to_string())
    })?;

    state.gemini.verify_api_key(&api_key, &target_model).await?;
    state.db.set_setting(SETTING_MODEL_KEY, &target_model)?;

    build_account_status(&state)
}

#[tauri::command]
pub fn disconnect_gemini_key(state: State<'_, AppState>) -> AppResult<DesktopAiAccountStatus> {
    state.secrets.delete_api_key()?;
    state.db.delete_setting(SETTING_MODEL_KEY)?;
    build_account_status(&state)
}
