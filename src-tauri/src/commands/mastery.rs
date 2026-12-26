use chrono::Utc;
use tauri::State;
use uuid::Uuid;
use crate::ai::models::normalize_gemini_model;
use crate::documents::chunker::build_context_for_gemini;
use crate::error::{AppError, AppResult};
use crate::models::mastery::{
    CardState, FeynmanCheckRequest, FeynmanCheckResponse, GenerateFlashcardsRequest,
    GenerateStudyGuideRequest, ReviewCard, StudyGuide, TutorChatRequest, TutorChatResponse,
};
use crate::models::quiz::GeneratedBy;
use crate::AppState;

const SETTING_MODEL_KEY: &str = "selected_model";

#[tauri::command]
pub async fn generate_study_guide(
    state: State<'_, AppState>,
    request: GenerateStudyGuideRequest,
) -> AppResult<StudyGuide> {
    if request.collection_id.trim().is_empty()
        || request.collection_title.trim().is_empty()
        || request.collection_title.chars().count() > 200
        || request.focus_topics.len() > 32
        || request
            .study_prompt
            .as_deref()
            .is_some_and(|s| s.chars().count() > 8_000)
        || request
            .teacher_notes
            .as_deref()
            .is_some_and(|s| s.chars().count() > 8_000)
    {
        return Err(AppError::Validation(
            "Invalid study guide generation request.".to_string(),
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

    let _permit = state
        .ai_semaphore
        .acquire()
        .await
        .map_err(|_| AppError::AiRequest("AI service unavailable.".to_string()))?;

    let (mut generated, used_model) = state
        .gemini
        .generate_study_guide(&request, &context, &api_key, &model)
        .await?;
    generated.sections.truncate(40);
    generated.quick_glossary.truncate(80);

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
    if request.user_message.trim().is_empty()
        || request.user_message.chars().count() > 4_000
        || request.history.len() > 24
        || request.history.iter().any(|m| m.content.chars().count() > 4_000)
        || request
            .student_answer
            .as_deref()
            .is_some_and(|s| s.chars().count() > 8_000)
        || request
            .source_excerpt
            .as_deref()
            .is_some_and(|s| s.chars().count() > 4_000)
    {
        return Err(AppError::Validation(
            "Invalid or oversized tutor request.".to_string(),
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

    let mut reply = state
        .gemini
        .ask_socratic_tutor(&request, &api_key, &model)
        .await?;
    reply.follow_up_prompts.truncate(6);
    Ok(reply)
}

#[tauri::command]
pub async fn evaluate_feynman_explanation(
    state: State<'_, AppState>,
    request: FeynmanCheckRequest,
) -> AppResult<FeynmanCheckResponse> {
    if request.topic.trim().is_empty()
        || request.topic.chars().count() > 200
        || request.collection_title.chars().count() > 200
        || request.explanation.trim().len() < 10
        || request.explanation.chars().count() > 12_000
        || request
            .reference_excerpt
            .as_deref()
            .is_some_and(|s| s.chars().count() > 4_000)
    {
        return Err(AppError::Validation(
            "Please enter a valid topic and explanation (10–12,000 characters).".to_string(),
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

    let mut result = state
        .gemini
        .evaluate_feynman_explanation(&request, &api_key, &model)
        .await?;
    result.clarity_score = result.clarity_score.min(100);
    Ok(result)
}

#[tauri::command]
pub async fn generate_flashcards(
    state: State<'_, AppState>,
    request: GenerateFlashcardsRequest,
) -> AppResult<Vec<ReviewCard>> {
    if request.collection_id.trim().is_empty()
        || request.collection_title.trim().is_empty()
        || request.collection_title.chars().count() > 200
        || request.card_count < 1
        || request.card_count > 20
        || request.focus_topics.len() > 32
        || request
            .study_prompt
            .as_deref()
            .is_some_and(|s| s.chars().count() > 8_000)
        || request
            .teacher_notes
            .as_deref()
            .is_some_and(|s| s.chars().count() > 8_000)
    {
        return Err(AppError::Validation(
            "Invalid flashcard generation request.".to_string(),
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

    let _permit = state
        .ai_semaphore
        .acquire()
        .await
        .map_err(|_| AppError::AiRequest("AI service unavailable.".to_string()))?;

    let (generated, _used_model) = state
        .gemini
        .generate_flashcards(&request, &context, &api_key, &model)
        .await?;

    let now = Utc::now().to_rfc3339();
    let cards: Vec<ReviewCard> = generated
        .cards
        .into_iter()
        .filter(|item| !item.front.trim().is_empty() && !item.back.trim().is_empty())
        .take(request.card_count as usize)
        .map(|item| ReviewCard {
            id: Uuid::new_v4().to_string(),
            collection_id: request.collection_id.clone(),
            topic: {
                let t = item.topic.trim();
                if t.is_empty() {
                    "General".to_string()
                } else {
                    t.to_string()
                }
            },
            front: item.front.trim().to_string(),
            back: item.back.trim().to_string(),
            source: item.source,
            source_question_id: None,
            stability: 1.0,
            difficulty: 5.0,
            reps: 0,
            lapses: 0,
            state: CardState::New,
            due_at: now.clone(),
            last_reviewed_at: None,
            created_at: now.clone(),
            updated_at: now.clone(),
        })
        .collect();

    if cards.is_empty() {
        return Err(AppError::AiRequest(
            "Could not generate valid flashcards from the provided material.".to_string(),
        ));
    }

    Ok(cards)
}
