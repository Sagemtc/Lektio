use std::time::Duration;
use base64::Engine;
use reqwest::StatusCode;
use serde::Deserialize;
use serde_json::{json, Value};
use crate::error::{AppError, AppResult};
use crate::models::mastery::{
    FeynmanCheckRequest, FeynmanCheckResponse, GeminiFlashcardsResponse, GeminiStudyGuideResponse,
    GenerateFlashcardsRequest, GenerateStudyGuideRequest, TutorChatRequest, TutorChatResponse,
};
use crate::models::quiz::{
    GeminiQuizResponse, GeminiShortAnswerGrading, GenerateQuizRequest, QuizQuestion,
};
use super::models::normalize_gemini_model;
use super::prompts::{
    build_feynman_check_prompt, build_flashcards_prompt, build_quiz_generation_prompt,
    build_short_answer_grading_prompt, build_socratic_tutor_prompt, build_study_guide_prompt,
    FEYNMAN_CHECK_SYSTEM_PROMPT, GRADING_SYSTEM_PROMPT, IMAGE_OCR_PROMPT,
    SOCRATIC_TUTOR_SYSTEM_PROMPT, STUDY_GUIDE_SYSTEM_PROMPT,
};
use super::schema::{
    feynman_check_json_schema, flashcards_json_schema, quiz_response_json_schema,
    short_answer_grading_json_schema, socratic_tutor_json_schema, study_guide_json_schema,
};

const GEMINI_BASE_URL: &str = "https://generativelanguage.googleapis.com/v1beta";
const MAX_ERROR_MESSAGE_CHARS: usize = 400;

fn sensitive_api_key_header(api_key: &str) -> AppResult<reqwest::header::HeaderValue> {
    let mut header = reqwest::header::HeaderValue::from_str(api_key.trim())
        .map_err(|_| AppError::Validation("API key contains invalid characters.".to_string()))?;
    header.set_sensitive(true);
    Ok(header)
}

fn sanitize_error_text(raw: &str) -> String {
    let cleaned: String = raw
        .chars()
        .filter(|c| !c.is_control() || *c == ' ')
        .take(MAX_ERROR_MESSAGE_CHARS + 1)
        .collect();
    let trimmed = cleaned.trim();
    if trimmed.chars().count() > MAX_ERROR_MESSAGE_CHARS {
        let truncated: String = trimmed.chars().take(MAX_ERROR_MESSAGE_CHARS).collect();
        format!("{}…", truncated.trim_end())
    } else {
        trimmed.to_string()
    }
}

fn is_transient_gemini_error(status: StatusCode, body: &str) -> bool {
    if status == StatusCode::SERVICE_UNAVAILABLE || body.contains("UNAVAILABLE") {
        return true;
    }
    if status == StatusCode::TOO_MANY_REQUESTS || body.contains("RESOURCE_EXHAUSTED") {
        let lower = body.to_lowercase();
        let is_permanent_quota = lower.contains("limit: 0")
            || lower.contains("limit:0")
            || lower.contains("free_tier")
            || lower.contains("billing");
        return !is_permanent_quota;
    }
    false
}

pub struct GeminiClient {
    http: reqwest::Client,
}

#[derive(Debug, Deserialize)]
struct GeminiErrorWrapper {
    error: Option<GeminiErrorBody>,
}

#[derive(Debug, Deserialize)]
struct GeminiErrorBody {
    code: Option<u16>,
    message: Option<String>,
    status: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GenerateContentResponse {
    candidates: Option<Vec<Candidate>>,
}

#[derive(Debug, Deserialize)]
struct Candidate {
    content: Option<CandidateContent>,
}

#[derive(Debug, Deserialize)]
struct CandidateContent {
    parts: Option<Vec<CandidatePart>>,
}

#[derive(Debug, Deserialize)]
struct CandidatePart {
    text: Option<String>,
}

impl Default for GeminiClient {
    fn default() -> Self {
        Self::new()
    }
}

impl GeminiClient {
    pub fn new() -> Self {
        let http = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .https_only(true)
            .min_tls_version(reqwest::tls::Version::TLS_1_2)
            .connect_timeout(Duration::from_secs(15))
            .timeout(Duration::from_secs(90))
            .build()
            .unwrap_or_else(|e| {
                eprintln!("Warning: primary HTTP client builder failed ({e}); using safe fallback.");
                reqwest::Client::builder()
                    .redirect(reqwest::redirect::Policy::none())
                    .connect_timeout(Duration::from_secs(15))
                    .timeout(Duration::from_secs(90))
                    .build()
                    .unwrap_or_else(|_| panic!("Failed to build HTTP client with security policy"))
            });
        Self { http }
    }

    pub async fn verify_api_key(&self, api_key: &str, model: &str) -> AppResult<()> {
        let trimmed = api_key.trim();
        if trimmed.len() < 15 {
            return Err(AppError::Validation(
                "Please enter a valid Google AI Studio Gemini API key.".to_string(),
            ));
        }

        let target_model = normalize_gemini_model(Some(model));
        let url = format!("{GEMINI_BASE_URL}/models/{target_model}");
        let key_header = sensitive_api_key_header(trimmed)?;
        let resp = self
            .http
            .get(&url)
            .header("x-goog-api-key", key_header)
            .send()
            .await
            .map_err(|e| {
                AppError::AiRequest(format!("Network error while verifying Gemini API key: {e}"))
            })?;

        let status = resp.status();
        if status.is_success() {
            return Ok(());
        }
        let body = resp.text().await.unwrap_or_default();
        Err(AppError::AiRequest(format_gemini_error(status, &body)))
    }

    pub async fn generate_quiz(
        &self,
        request: &GenerateQuizRequest,
        context_text: &str,
        api_key: &str,
        model: &str,
    ) -> AppResult<(GeminiQuizResponse, String)> {
        let target_model = normalize_gemini_model(Some(model));
        let (user_prompt, system_prompt) = build_quiz_generation_prompt(request, context_text);
        let schema = quiz_response_json_schema();

        let mut last_error: Option<AppError> = None;
        for attempt in 0..2 {
            let prompt = if attempt == 0 {
                user_prompt.clone()
            } else {
                format!(
                    "{user_prompt}\n\nIMPORTANT: Your previous response failed JSON schema validation. Return ONLY valid JSON matching the exact schema."
                )
            };

            let body = json!({
                "systemInstruction": {
                    "parts": [{ "text": system_prompt }]
                },
                "contents": [{
                    "role": "user",
                    "parts": [{ "text": prompt }]
                }],
                "generationConfig": {
                    "responseMimeType": "application/json",
                    "responseJsonSchema": schema,
                    "maxOutputTokens": 16384
                }
            });

            let raw_text = self
                .post_generate_content(&target_model, api_key, &body)
                .await?;

            match parse_json_safely::<GeminiQuizResponse>(&raw_text) {
                Ok(parsed) => return Ok((parsed, target_model)),
                Err(err) => last_error = Some(err),
            }
        }

        Err(last_error.unwrap_or_else(|| {
            AppError::AiRequest("Failed to generate valid quiz JSON from Gemini.".to_string())
        }))
    }

    pub async fn grade_short_answer(
        &self,
        question: &QuizQuestion,
        student_answer: &str,
        language: &str,
        api_key: &str,
        model: &str,
    ) -> AppResult<GeminiShortAnswerGrading> {
        let target_model = normalize_gemini_model(Some(model));
        let prompt = build_short_answer_grading_prompt(question, student_answer, language);
        let schema = short_answer_grading_json_schema();

        let body = json!({
            "systemInstruction": {
                "parts": [{ "text": GRADING_SYSTEM_PROMPT }]
            },
            "contents": [{
                "role": "user",
                "parts": [{ "text": prompt }]
            }],
            "generationConfig": {
                "responseMimeType": "application/json",
                "responseJsonSchema": schema,
                "maxOutputTokens": 2048
            }
        });

        let raw_text = self
            .post_generate_content(&target_model, api_key, &body)
            .await?;
        parse_json_safely::<GeminiShortAnswerGrading>(&raw_text)
    }

    pub async fn generate_study_guide(
        &self,
        request: &GenerateStudyGuideRequest,
        context_text: &str,
        api_key: &str,
        model: &str,
    ) -> AppResult<(GeminiStudyGuideResponse, String)> {
        let target_model = normalize_gemini_model(Some(model));
        let user_prompt = build_study_guide_prompt(request, context_text);
        let schema = study_guide_json_schema();

        let body = json!({
            "systemInstruction": {
                "parts": [{ "text": STUDY_GUIDE_SYSTEM_PROMPT }]
            },
            "contents": [{
                "role": "user",
                "parts": [{ "text": user_prompt }]
            }],
            "generationConfig": {
                "responseMimeType": "application/json",
                "responseJsonSchema": schema,
                "maxOutputTokens": 12288
            }
        });

        let raw_text = self
            .post_generate_content(&target_model, api_key, &body)
            .await?;
        let parsed = parse_json_safely::<GeminiStudyGuideResponse>(&raw_text)?;
        Ok((parsed, target_model))
    }

    pub async fn ask_socratic_tutor(
        &self,
        request: &TutorChatRequest,
        api_key: &str,
        model: &str,
    ) -> AppResult<TutorChatResponse> {
        let target_model = normalize_gemini_model(Some(model));
        let user_prompt = build_socratic_tutor_prompt(request);
        let schema = socratic_tutor_json_schema();

        let body = json!({
            "systemInstruction": {
                "parts": [{ "text": SOCRATIC_TUTOR_SYSTEM_PROMPT }]
            },
            "contents": [{
                "role": "user",
                "parts": [{ "text": user_prompt }]
            }],
            "generationConfig": {
                "responseMimeType": "application/json",
                "responseJsonSchema": schema,
                "maxOutputTokens": 2048
            }
        });

        let raw_text = self
            .post_generate_content(&target_model, api_key, &body)
            .await?;
        parse_json_safely::<TutorChatResponse>(&raw_text)
    }

    pub async fn evaluate_feynman_explanation(
        &self,
        request: &FeynmanCheckRequest,
        api_key: &str,
        model: &str,
    ) -> AppResult<FeynmanCheckResponse> {
        let target_model = normalize_gemini_model(Some(model));
        let user_prompt = build_feynman_check_prompt(request);
        let schema = feynman_check_json_schema();

        let body = json!({
            "systemInstruction": {
                "parts": [{ "text": FEYNMAN_CHECK_SYSTEM_PROMPT }]
            },
            "contents": [{
                "role": "user",
                "parts": [{ "text": user_prompt }]
            }],
            "generationConfig": {
                "responseMimeType": "application/json",
                "responseJsonSchema": schema,
                "maxOutputTokens": 2048
            }
        });

        let raw_text = self
            .post_generate_content(&target_model, api_key, &body)
            .await?;
        parse_json_safely::<FeynmanCheckResponse>(&raw_text)
    }

    pub async fn generate_flashcards(
        &self,
        request: &GenerateFlashcardsRequest,
        context_text: &str,
        api_key: &str,
        model: &str,
    ) -> AppResult<(GeminiFlashcardsResponse, String)> {
        let target_model = normalize_gemini_model(Some(model));
        let (user_prompt, system_prompt) = build_flashcards_prompt(request, context_text);
        let schema = flashcards_json_schema();

        let body = json!({
            "systemInstruction": {
                "parts": [{ "text": system_prompt }]
            },
            "contents": [{
                "role": "user",
                "parts": [{ "text": user_prompt }]
            }],
            "generationConfig": {
                "responseMimeType": "application/json",
                "responseJsonSchema": schema,
                "maxOutputTokens": 8192
            }
        });

        let raw_text = self
            .post_generate_content(&target_model, api_key, &body)
            .await?;
        let parsed = parse_json_safely::<GeminiFlashcardsResponse>(&raw_text)?;
        Ok((parsed, target_model))
    }

    pub async fn transcribe_image(
        &self,
        bytes: &[u8],
        mime_type: &str,
        api_key: &str,
        model: &str,
    ) -> AppResult<String> {
        let target_model = normalize_gemini_model(Some(model));
        let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);

        let body = json!({
            "systemInstruction": {
                "parts": [{ "text": IMAGE_OCR_PROMPT }]
            },
            "contents": [{
                "role": "user",
                "parts": [
                    { "text": "Transcribe the attached study image." },
                    {
                        "inlineData": {
                            "mimeType": mime_type,
                            "data": encoded
                        }
                    }
                ]
            }],
            "generationConfig": {
                "maxOutputTokens": 8192
            }
        });

        self.post_generate_content(&target_model, api_key, &body)
            .await
    }

    async fn post_generate_content(
        &self,
        model: &str,
        api_key: &str,
        body: &Value,
    ) -> AppResult<String> {
        let url = format!("{GEMINI_BASE_URL}/models/{model}:generateContent");
        let mut last_err: Option<AppError> = None;

        let key_header = sensitive_api_key_header(api_key)?;
        for attempt in 0..3u64 {
            let resp = self
                .http
                .post(&url)
                .header("x-goog-api-key", key_header.clone())
                .json(body)
                .send()
                .await;

            match resp {
                Ok(r) => {
                    let status = r.status();
                    let text = r.text().await.unwrap_or_default();
                    if status.is_success() {
                        let parsed: GenerateContentResponse =
                            serde_json::from_str(&text).map_err(|e| {
                                AppError::AiRequest(format!(
                                    "Unexpected Gemini API response envelope: {e}"
                                ))
                            })?;
                        let content_text = parsed
                            .candidates
                            .unwrap_or_default()
                            .into_iter()
                            .filter_map(|c| c.content)
                            .flat_map(|c| c.parts.unwrap_or_default())
                            .filter_map(|p| p.text)
                            .collect::<Vec<_>>()
                            .join("\n");
                        if content_text.trim().is_empty() {
                            return Err(AppError::AiRequest(
                                "Gemini returned an empty response.".to_string(),
                            ));
                        }
                        return Ok(content_text);
                    }

                    let is_transient = is_transient_gemini_error(status, &text);

                    let formatted = format_gemini_error(status, &text);
                    last_err = Some(AppError::AiRequest(formatted));
                    if !is_transient || attempt == 2 {
                        break;
                    }
                }
                Err(e) => {
                    last_err = Some(AppError::AiRequest(format!(
                        "Network error communicating with Gemini: {e}"
                    )));
                    if attempt == 2 {
                        break;
                    }
                }
            }

            tokio::time::sleep(Duration::from_secs(attempt + 1)).await;
        }

        Err(last_err.unwrap_or_else(|| {
            AppError::AiRequest("An unexpected error occurred with the Gemini API.".to_string())
        }))
    }
}

pub fn parse_json_safely<T: serde::de::DeserializeOwned>(raw: &str) -> AppResult<T> {
    let mut s = raw.trim();
    if let Some(rest) = s.strip_prefix("```json") {
        s = rest.trim_start();
    } else if let Some(rest) = s.strip_prefix("```") {
        s = rest.trim_start();
    }
    if let Some(rest) = s.strip_suffix("```") {
        s = rest.trim_end();
    }
    serde_json::from_str::<T>(s.trim()).map_err(|e| {
        AppError::AiRequest(format!("Gemini response did not match expected schema: {e}"))
    })
}

pub fn format_gemini_error(status: StatusCode, body: &str) -> String {
    if let Ok(parsed) = serde_json::from_str::<GeminiErrorWrapper>(body) {
        if let Some(err) = parsed.error {
            let code = err.code.unwrap_or_else(|| status.as_u16());
            let api_status = err.status.as_deref().unwrap_or("");
            let msg = err.message.as_deref().unwrap_or("");
            let msg_lower = msg.to_lowercase();

            if code == 404 || api_status == "NOT_FOUND" {
                return "The selected Gemini model is unavailable or has been retired by Google. Open AI Account settings and select a current model (such as Gemini 3.5 Flash-Lite, Gemini 3.8 Flash, or Gemini 4 Hydrogen).".to_string();
            }
            if code == 503 || api_status == "UNAVAILABLE" {
                return "Gemini is temporarily experiencing high demand. Please retry in a few seconds.".to_string();
            }
            if code == 429 || api_status == "RESOURCE_EXHAUSTED" {
                if msg_lower.contains("limit: 0")
                    || msg_lower.contains("limit:0")
                    || msg_lower.contains("free_tier")
                    || msg_lower.contains("billing")
                {
                    return "This Gemini model is not available on the Free API tier (quota limit is 0). Switch to Gemini 3.5 Flash-Lite, Gemini 3.8 Flash, or Gemini 4 Hydrogen in AI Account settings, or use a billing-enabled Google AI Studio key.".to_string();
                }
                return "Gemini API rate limit reached. Please wait a moment and retry.".to_string();
            }
            if code == 401
                || api_status == "UNAUTHENTICATED"
                || ((code == 400 || code == 403)
                    && (msg_lower.contains("api_key")
                        || msg_lower.contains("api key")
                        || msg_lower.contains("unauthenticated")
                        || msg_lower.contains("key not valid")))
            {
                return "Gemini API key authentication failed or key is invalid. Please check your Gemini API key.".to_string();
            }
            if code == 403 || api_status == "PERMISSION_DENIED" {
                return "Your Gemini API key does not have permission to use the selected model (models like Gemini 4 Neon and Gemini 4 Carbon require a paid API tier). Switch to Gemini 4 Hydrogen, Gemini 3.8 Flash, or Gemini 3.5 Flash-Lite, or enable billing in Google AI Studio.".to_string();
            }
            if !msg.is_empty() {
                return sanitize_error_text(msg);
            }
        }
    }

    if status == StatusCode::NOT_FOUND {
        return "The selected Gemini model is unavailable or has been retired by Google. Open AI Account settings and select a current model (such as Gemini 3.5 Flash-Lite, Gemini 3.8 Flash, or Gemini 4 Hydrogen).".to_string();
    }
    if status == StatusCode::UNAUTHORIZED {
        return "Gemini API key authentication failed or key is invalid. Please check your Gemini API key.".to_string();
    }
    if !body.trim().is_empty() {
        return sanitize_error_text(body);
    }
    "An unexpected error occurred with the Gemini API.".to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_gemini_errors_cleanly() {
        let not_found = r#"{"error":{"code":404,"status":"NOT_FOUND","message":"not found"}}"#;
        assert!(format_gemini_error(StatusCode::NOT_FOUND, not_found).contains("retired by Google"));

        let free_tier = r#"{"error":{"code":429,"status":"RESOURCE_EXHAUSTED","message":"Quota exceeded: limit: 0 for free_tier"}}"#;
        assert!(format_gemini_error(StatusCode::TOO_MANY_REQUESTS, free_tier).contains("Free API tier"));

        let rate_limit = r#"{"error":{"code":429,"status":"RESOURCE_EXHAUSTED","message":"Too many requests"}}"#;
        assert!(format_gemini_error(StatusCode::TOO_MANY_REQUESTS, rate_limit).contains("rate limit"));

        let bad_key = r#"{"error":{"code":400,"status":"INVALID_ARGUMENT","message":"API key not valid"}}"#;
        assert!(format_gemini_error(StatusCode::BAD_REQUEST, bad_key).contains("key is invalid"));

        let paid_only = r#"{"error":{"code":403,"status":"PERMISSION_DENIED","message":"denied"}}"#;
        assert!(format_gemini_error(StatusCode::FORBIDDEN, paid_only).contains("paid API tier"));
    }

    #[test]
    fn parses_fenced_json() {
        #[derive(Deserialize, Debug, PartialEq)]
        struct Simple {
            ok: bool,
        }
        let parsed: Simple = parse_json_safely("```json\n{\"ok\":true}\n```").expect("parse");
        assert_eq!(parsed, Simple { ok: true });
    }

    #[test]
    fn does_not_retry_permanent_429_and_truncates_raw_error_bodies() {
        let free_tier = r#"{"error":{"code":429,"status":"RESOURCE_EXHAUSTED","message":"Quota exceeded: limit: 0 for free_tier"}}"#;
        assert!(!is_transient_gemini_error(StatusCode::TOO_MANY_REQUESTS, free_tier));

        let transient = r#"{"error":{"code":429,"status":"RESOURCE_EXHAUSTED","message":"Too many requests"}}"#;
        assert!(is_transient_gemini_error(StatusCode::TOO_MANY_REQUESTS, transient));

        let long_raw = "x".repeat(MAX_ERROR_MESSAGE_CHARS + 200);
        let formatted = format_gemini_error(StatusCode::BAD_GATEWAY, &long_raw);
        assert!(formatted.ends_with('…'));
        assert_eq!(formatted.chars().count(), MAX_ERROR_MESSAGE_CHARS + 1);
    }
}
