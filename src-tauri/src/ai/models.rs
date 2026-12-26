use std::sync::OnceLock;
use regex::Regex;

pub const DEFAULT_GEMINI_MODEL: &str = "gemini-3.5-flash-lite";

pub const AVAILABLE_GEMINI_MODELS: &[&str] = &[
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-4-hydrogen",
    "gemini-4-neon",
    "gemini-4-carbon",
];

pub fn map_legacy_model(model: &str) -> &str {
    match model {
        "gemini-2.5-pro"
        | "gemini-2.5-pro-preview-06-05"
        | "gemini-2.5-pro-preview-05-06"
        | "gemini-2.5-pro-preview-03-25"
        | "gemini-3-pro-preview"
        | "gemini-3.7-flash"
        | "gemini-3.5-flash"
        | "gemini-2.0-flash"
        | "gemini-2.0-flash-001" => "gemini-3.8-flash",
        "gemini-2.5-flash"
        | "gemini-2.5-flash-preview-09-2025"
        | "gemini-2.5-flash-preview-05-20"
        | "gemini-2.5-flash-lite-preview-09-2025"
        | "gemini-2.0-flash-lite"
        | "gemini-2.0-flash-lite-001"
        | "gemini-3.1-flash-lite-preview" => "gemini-3.5-flash-lite",
        "gemini-4-argon" => "gemini-4-carbon",
        other => other,
    }
}

pub fn is_available_model(model: &str) -> bool {
    AVAILABLE_GEMINI_MODELS.contains(&model)
}

pub fn normalize_gemini_model(model: Option<&str>) -> String {
    match model.map(str::trim).filter(|s| !s.is_empty()) {
        Some(trimmed) => {
            let mapped = map_legacy_model(trimmed);
            sanitize_model_name(Some(mapped))
                .unwrap_or_else(|| DEFAULT_GEMINI_MODEL.to_string())
        }
        None => DEFAULT_GEMINI_MODEL.to_string(),
    }
}

pub fn sanitize_model_name(model: Option<&str>) -> Option<String> {
    static MODEL_RE: OnceLock<Regex> = OnceLock::new();
    let re = MODEL_RE.get_or_init(|| {
        Regex::new(r"^[a-zA-Z0-9._-]{3,80}$").unwrap_or_else(|_| unreachable!())
    });

    let trimmed = model?.trim();
    if trimmed.contains("..") || !re.is_match(trimmed) {
        return None;
    }
    Some(trimmed.to_string())
}

pub fn available_models_vec() -> Vec<String> {
    AVAILABLE_GEMINI_MODELS
        .iter()
        .map(|s| (*s).to_string())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_legacy_models_and_defaults() {
        assert_eq!(normalize_gemini_model(None), DEFAULT_GEMINI_MODEL);
        assert_eq!(normalize_gemini_model(Some("   ")), DEFAULT_GEMINI_MODEL);
        assert_eq!(
            normalize_gemini_model(Some("gemini-2.5-pro")),
            "gemini-3.8-flash"
        );
        assert_eq!(
            normalize_gemini_model(Some("gemini-2.5-flash")),
            "gemini-3.5-flash-lite"
        );
        assert_eq!(
            normalize_gemini_model(Some("gemini-4-argon")),
            "gemini-4-carbon"
        );
        assert_eq!(
            normalize_gemini_model(Some("gemini-4-neon")),
            "gemini-4-neon"
        );
    }

    #[test]
    fn sanitizes_model_names() {
        assert_eq!(
            sanitize_model_name(Some("  gemini-3.8-flash  ")),
            Some("gemini-3.8-flash".to_string())
        );
        assert_eq!(sanitize_model_name(Some("../etc/passwd")), None);
        assert_eq!(sanitize_model_name(Some("bad model!")), None);
        assert_eq!(sanitize_model_name(Some("ab")), None);
        assert_eq!(sanitize_model_name(None), None);
        assert_eq!(
            normalize_gemini_model(Some("../evil/endpoint")),
            DEFAULT_GEMINI_MODEL
        );
    }
}
