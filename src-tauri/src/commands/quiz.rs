use serde::Serialize;
use tauri::State;
use crate::ai::models::normalize_gemini_model;
use crate::ai::normalize::validate_and_normalize_questions;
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
    pub questions: Vec<QuizQuestion>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GradeAnswerResponse {
    pub result: GradingResult,
}

fn build_fallback_context(request: &GenerateQuizRequest) -> String {
    request
        .documents
        .iter()
        .filter(|d| request.selected_document_ids.contains(&d.id))
        .flat_map(|d| d.sections.iter())
        .map(|s| {
            let page_attr = s
                .page
                .map(|p| format!(" page=\"{p}\""))
                .unwrap_or_default();
            let sec_attr = s
                .heading
                .as_deref()
                .map(|h| format!(" section=\"{}\"", h.replace('"', "'")))
                .unwrap_or_default();
            format!(
                "[SOURCE filename=\"{}\"{page_attr}{sec_attr}]\n{}\n[/SOURCE]",
                s.filename.replace('"', "'"),
                s.content
            )
        })
        .collect::<Vec<_>>()
        .join("\n\n")
}

#[tauri::command]
pub async fn generate_quiz(
    state: State<'_, AppState>,
    request: GenerateQuizRequest,
) -> AppResult<GenerateQuizResponse> {
    if request.collection_title.trim().is_empty()
        || request.question_count < 1
        || request.question_count > 25
        || request.question_types.is_empty()
    {
        return Err(AppError::Validation("Invalid quiz configuration.".to_string()));
    }

    let api_key = state
        .secrets
        .get_api_key()?
        .ok_or(AppError::AiAuthRequired)?;
    let stored_model = state.db.get_setting(SETTING_MODEL_KEY)?;
    let model = normalize_gemini_model(stored_model.as_deref());

    let context = if !request.documents.is_empty() && !request.selected_document_ids.is_empty() {
        build_fallback_context(&request)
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
            "Provide readable study documents or describe what you want to practice.".to_string(),
        ));
    }

    let (data, used_model) = state
        .gemini
        .generate_quiz(&request, &context, &api_key, &model)
        .await?;

    let normalized_questions = validate_and_normalize_questions(data.questions);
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
        questions: normalized_questions,
    })
}

#[tauri::command]
pub async fn grade_short_answer(
    state: State<'_, AppState>,
    request: GradeAnswerRequest,
) -> AppResult<GradeAnswerResponse> {
    let api_key = state
        .secrets
        .get_api_key()?
        .ok_or(AppError::AiAuthRequired)?;
    let stored_model = state.db.get_setting(SETTING_MODEL_KEY)?;
    let model = normalize_gemini_model(stored_model.as_deref());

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
        },
    })
}
