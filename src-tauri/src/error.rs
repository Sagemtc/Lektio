use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("Database error: {0}")]
    Database(String),

    #[error("Credential store error: {0}")]
    SecretStore(String),

    #[error("{0}")]
    DocumentParse(String),

    #[error("{0}")]
    Validation(String),

    #[error("Connect your Google Gemini account to generate quizzes (or use Demo Mode).")]
    AiAuthRequired,

    #[error("{0}")]
    AiRequest(String),

    #[error("{0}")]
    Update(String),

    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
}

#[derive(Debug, Serialize)]
struct SerializedError<'a> {
    code: &'a str,
    message: String,
}

impl AppError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::Database(_) => "DATABASE_ERROR",
            Self::SecretStore(_) => "SECRET_STORE_ERROR",
            Self::DocumentParse(_) => "DOCUMENT_PARSE_ERROR",
            Self::Validation(_) => "VALIDATION_ERROR",
            Self::AiAuthRequired => "AI_AUTH_REQUIRED",
            Self::AiRequest(_) => "AI_REQUEST_ERROR",
            Self::Update(_) => "UPDATE_ERROR",
            Self::Io(_) => "IO_ERROR",
        }
    }
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        SerializedError {
            code: self.code(),
            message: self.to_string(),
        }
        .serialize(serializer)
    }
}

impl From<rusqlite::Error> for AppError {
    fn from(err: rusqlite::Error) -> Self {
        Self::Database(err.to_string())
    }
}

impl From<serde_json::Error> for AppError {
    fn from(err: serde_json::Error) -> Self {
        Self::Validation(format!("Invalid JSON payload: {err}"))
    }
}

pub type AppResult<T> = Result<T, AppError>;
