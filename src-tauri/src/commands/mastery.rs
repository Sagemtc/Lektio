use chrono::Utc;
use tauri::State;
use uuid::Uuid;
use crate::ai::models::normalize_gemini_model;
use crate::documents::chunker::build_context_for_gemini;
use crate::error::{AppError, AppResult};
use crate::models::mastery::{
    FeynmanCheckRequest, FeynmanCheckResponse, GenerateStudyGuideRequest, StudyGuide,
    TutorChatRequest, TutorChatResponse,
};
use crate::models::quiz::GeneratedBy;
use crate::AppState;

const SETTING_MODEL_KEY: &str = "selected_model";

#[tauri::command]
pub async fn generate_study_guide(
    state: State<'_, AppState>,
    request: GenerateStudyGuideRequest,
) -> AppResult<StudyGuide> {
    if request.collection_id.trim().is_empty() || request.collection_title.trim().is_empty() {
        return Err(AppError::Validation(
            "Collection ID and title are required to generate a study guide.".to_string(),
        ));
    }

    let api_key = state
        .secrets
        .get_api_key()?
        .ok_or(AppError::AiAuthRequired)?;
    let stored_model = state.db.get_setting(SETTING_MODEL_KEY)?;
    let model = normalize_gemini_model(stored_model.as_deref());

    let selected_doc_ids: Vec<String> = request.documents.iter().map(|d| d.id.clone()).collect();
    let context = if !request.documents.is_empty() {
        build_context_for_gemini(
            &request.documents,
            &selected_doc_ids,
            &request.focus_topics,
            None,
            36_000,
        )
    } else {
        String::new()
    };

    let has_prompt = request
        .study_prompt
        .as_deref()
        .map(str::trim)
        .is_some_and(|s| s.len() >= 3);
    if context.trim().is_empty() && !has_prompt {
        return Err(AppError::Validation(
            "Provide readable study documents or a study topic description first.".to_string(),
        ));
    }

    let (generated, used_model) = state
        .gemini
        .generate_study_guide(&request, &context, &api_key, &model)
        .await?;

    let now = Utc::now().to_rfc3339();
    let existing = state
        .db
        .get_study_guide_by_collection(&request.collection_id)?;
    let (id, created_at) = match existing {
        Some(prev) => (prev.id, prev.created_at),
        None => (Uuid::new_v4().to_string(), now.clone()),
    };

    let language = if generated.language.trim().is_empty() {
        "en".to_string()
    } else {
        generated.language
    };

    let guide = StudyGuide {
        id,
        collection_id: request.collection_id,
        title: request.collection_title,
        language,
        generated_by: GeneratedBy::Gemini,
        model: Some(used_model),
        executive_summary: generated.executive_summary,
        sections: generated.sections,
        quick_glossary: generated.quick_glossary,
        created_at,
        updated_at: now,
    };

    state.db.save_study_guide(&guide)?;
    Ok(guide)
}

#[tauri::command]
pub async fn ask_socratic_tutor(
    state: State<'_, AppState>,
    request: TutorChatRequest,
) -> AppResult<TutorChatResponse> {
    if request.user_message.trim().is_empty() {
        return Err(AppError::Validation(
            "Please enter a question or message for the tutor.".to_string(),
        ));
    }

    let api_key = state
        .secrets
        .get_api_key()?
        .ok_or(AppError::AiAuthRequired)?;
    let stored_model = state.db.get_setting(SETTING_MODEL_KEY)?;
    let model = normalize_gemini_model(stored_model.as_deref());

    state
        .gemini
        .ask_socratic_tutor(&request, &api_key, &model)
        .await
}

#[tauri::command]
pub async fn evaluate_feynman_explanation(
    state: State<'_, AppState>,
    request: FeynmanCheckRequest,
) -> AppResult<FeynmanCheckResponse> {
    if request.topic.trim().is_empty() || request.explanation.trim().len() < 10 {
        return Err(AppError::Validation(
            "Please enter a topic and a short explanation (at least 10 characters).".to_string(),
        ));
    }

    let api_key = state
        .secrets
        .get_api_key()?
        .ok_or(AppError::AiAuthRequired)?;
    let stored_model = state.db.get_setting(SETTING_MODEL_KEY)?;
    let model = normalize_gemini_model(stored_model.as_deref());

    let mut result = state
        .gemini
        .evaluate_feynman_explanation(&request, &api_key, &model)
        .await?;
    result.clarity_score = result.clarity_score.min(100);
    Ok(result)
}
