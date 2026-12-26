use serde::Serialize;
use tauri::State;
use crate::ai::models::normalize_gemini_model;
use crate::ai::normalize::validate_and_normalize_questions;
use crate::documents::chunker::{build_context_with_stats, ContextBuildResult};
use crate::error::{AppError, AppResult};
use crate::models::quiz::{
    EvaluatedBy, GenerateQuizRequest, GeneratedBy, GradeAnswerRequest, GradingResult, QuizQuestion,
};
use crate::AppState;

const SETTING_MODEL_KEY: &str = "selected_model";

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerateQuizResponse {
    pub generated_by: GeneratedBy,
    pub model: String,
    pub language: String,
    pub insufficient_material_note: Option<String>,
    pub context_truncated: bool,
    pub included_words: usize,
    pub total_words: usize,
    pub questions: Vec<QuizQuestion>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GradeAnswerResponse {
    pub result: GradingResult,
}

#[tauri::command]
pub async fn generate_quiz(
    state: State<'_, AppState>,
    request: GenerateQuizRequest,
) -> AppResult<GenerateQuizResponse> {
    if request.collection_title.trim().is_empty()
        || request.collection_title.chars().count() > 200
        || request.question_count < 1
        || request.question_count > 25
        || request.question_types.is_empty()
        || request.focus_topics.len() > 32
        || request
            .study_prompt
            .as_deref()
            .is_some_and(|s| s.chars().count() > 8_000)
        || request
            .teacher_notes
            .as_deref()
            .is_some_and(|s| s.chars().count() > 8_000)
        || request
            .custom_focus
            .as_deref()
            .is_some_and(|s| s.chars().count() > 500)
    {
        return Err(AppError::Validation("Invalid quiz configuration.".to_string()));
    }

    let api_key = state
        .secrets
        .get_api_key()?
        .ok_or(AppError::AiAuthRequired)?;
    let stored_model = state.db.get_setting(SETTING_MODEL_KEY)?;
    let model = normalize_gemini_model(stored_model.as_deref());

    let context_result = if !request.documents.is_empty() && !request.selected_document_ids.is_empty() {
        build_context_with_stats(
            &request.documents,
            &request.selected_document_ids,
            &request.focus_topics,
            request.custom_focus.as_deref(),
            36_000,
        )
    } else {
        ContextBuildResult {
            context: String::new(),
            total_words: 0,
            used_words: 0,
            total_sections: 0,
            used_sections: 0,
            truncated: false,
        }
    };
    let context = context_result.context;

    let has_prompt = request
        .study_prompt
        .as_deref()
        .map(str::trim)
        .is_some_and(|s| s.len() >= 3);
    if context.trim().is_empty() && !has_prompt {
        return Err(AppError::Validation(
            "Provide readable study documents or describe what you want to practice.".to_string(),
        ));
    }

    let _permit = state
        .ai_semaphore
        .acquire()
        .await
        .map_err(|_| AppError::AiRequest("AI service unavailable.".to_string()))?;

    let (data, used_model) = state
        .gemini
        .generate_quiz(&request, &context, &api_key, &model)
        .await?;

    let mut normalized_questions = validate_and_normalize_questions(data.questions);
    normalized_questions.truncate(request.question_count as usize);
    if normalized_questions.is_empty() {
        return Err(AppError::AiRequest(
            data.insufficient_material_note.unwrap_or_else(|| {
                "Could not generate valid questions from the provided material. Try uploading more detailed study notes.".to_string()
            }),
        ));
    }

    let language = if data.language.trim().is_empty() {
        "en".to_string()
    } else {
        data.language
    };

    Ok(GenerateQuizResponse {
        generated_by: GeneratedBy::Gemini,
        model: used_model,
        language,
        insufficient_material_note: data.insufficient_material_note,
        context_truncated: context_result.truncated,
        included_words: context_result.used_words,
        total_words: context_result.total_words,
        questions: normalized_questions,
    })
}

#[tauri::command]
pub async fn grade_short_answer(
    state: State<'_, AppState>,
    request: GradeAnswerRequest,
) -> AppResult<GradeAnswerResponse> {
    if request.student_answer.chars().count() > 8_000 {
        return Err(AppError::Validation(
            "Answer exceeds the maximum length (8,000 characters).".to_string(),
        ));
    }
    let api_key = state
        .secrets
        .get_api_key()?
        .ok_or(AppError::AiAuthRequired)?;
    let stored_model = state.db.get_setting(SETTING_MODEL_KEY)?;
    let model = normalize_gemini_model(stored_model.as_deref());

    let _permit = state
        .ai_semaphore
        .acquire()
        .await
        .map_err(|_| AppError::AiRequest("AI service unavailable.".to_string()))?;

    let ai_grade = state
        .gemini
        .grade_short_answer(
            &request.question,
            &request.student_answer,
            &request.language,
            &api_key,
            &model,
        )
        .await?;

    Ok(GradeAnswerResponse {
        result: GradingResult {
            status: ai_grade.status,
            score: ai_grade.score.clamp(0.0, 1.0),
            feedback: ai_grade.feedback,
            misconception: ai_grade.misconception,
            criteria_results: Some(ai_grade.criteria_results),
            evaluated_by: EvaluatedBy::Gemini,
            overridden_by_user: None,
        },
    })
}
