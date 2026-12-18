pub mod chunker;
pub mod docx;
pub mod pdf;
pub mod pptx;
pub mod text;

use chrono::Utc;
use uuid::Uuid;
use crate::ai::client::GeminiClient;
use crate::error::{AppError, AppResult};
use crate::models::document::{DocumentFileType, DocumentSection, ProcessedDocument};
use chunker::extract_topics_from_sections;
use docx::parse_docx;
use pdf::parse_pdf;
use pptx::parse_pptx;
use text::{parse_markdown, parse_plain_text};

pub const MAX_FILE_SIZE_BYTES: u64 = 15 * 1024 * 1024;
pub const MAX_FILES_PER_REQUEST: usize = 10;
pub const MAX_TOTAL_UPLOAD_BYTES: u64 = 40 * 1024 * 1024;

pub const SUPPORTED_EXTENSIONS: &[&str] = &[
    "pdf", "docx", "pptx", "txt", "md", "markdown", "jpg", "jpeg", "png", "webp",
];

pub fn sanitize_filename(raw: &str) -> String {
    let base = raw.rsplit(['/', '\\']).next().unwrap_or("untitled");
    let cleaned: String = base
        .chars()
        .filter(|c| !c.is_control())
        .collect::<String>()
        .trim()
        .to_string();
    if cleaned.is_empty() {
        "untitled".to_string()
    } else {
        cleaned
    }
}

pub fn get_extension(filename: &str) -> String {
    match filename.rsplit_once('.') {
        Some((_, ext)) => ext.to_lowercase(),
        None => String::new(),
    }
}

pub fn assert_magic_bytes(bytes: &[u8], ext: &str, filename: &str) -> AppResult<()> {
    match ext {
        "pdf" => {
            if !bytes.starts_with(b"%PDF-") {
                return Err(AppError::DocumentParse(format!(
                    "\"{filename}\" does not have a valid PDF file header."
                )));
            }
        }
        "docx" | "pptx" => {
            if !bytes.starts_with(&[0x50, 0x4b, 0x03, 0x04]) {
                return Err(AppError::DocumentParse(format!(
                    "\"{filename}\" is not a valid {} archive.",
                    ext.to_uppercase()
                )));
            }
        }
        "png" => {
            if !bytes.starts_with(&[0x89, 0x50, 0x4e, 0x47]) {
                return Err(AppError::DocumentParse(format!(
                    "\"{filename}\" is not a valid PNG image."
                )));
            }
        }
        "jpg" | "jpeg" => {
            if !bytes.starts_with(&[0xff, 0xd8, 0xff]) {
                return Err(AppError::DocumentParse(format!(
                    "\"{filename}\" is not a valid JPEG image."
                )));
            }
        }
        "webp" => {
            if bytes.len() < 12 || &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WEBP" {
                return Err(AppError::DocumentParse(format!(
                    "\"{filename}\" is not a valid WebP image."
                )));
            }
        }
        _ => {}
    }
    Ok(())
}

pub async fn parse_file_bytes(
    raw_filename: &str,
    mime_type: Option<&str>,
    bytes: &[u8],
    gemini: &GeminiClient,
    ai_creds: Option<(&str, &str)>,
) -> AppResult<ProcessedDocument> {
    let filename = sanitize_filename(raw_filename);
    let ext = get_extension(&filename);

    if !SUPPORTED_EXTENSIONS.contains(&ext.as_str()) {
        let display_ext = if ext.is_empty() { "unknown" } else { &ext };
        return Err(AppError::DocumentParse(format!(
            "Unsupported file format \".{display_ext}\" for \"{filename}\". Supported formats: PDF, DOCX, PPTX, TXT, Markdown, JPG, PNG."
        )));
    }

    if bytes.is_empty() {
        return Err(AppError::DocumentParse(format!(
            "\"{filename}\" is empty (0 bytes)."
        )));
    }

    if bytes.len() as u64 > MAX_FILE_SIZE_BYTES {
        return Err(AppError::DocumentParse(format!(
            "\"{filename}\" exceeds the 15 MB per-file limit."
        )));
    }

    assert_magic_bytes(bytes, &ext, &filename)?;

    let doc_id = Uuid::new_v4().to_string();
    let file_type: DocumentFileType;
    let sections: Vec<DocumentSection>;
    let mut page_count: Option<u32> = None;

    match ext.as_str() {
        "pdf" => {
            file_type = DocumentFileType::Pdf;
            let (secs, pages) = parse_pdf(bytes, &doc_id, &filename)?;
            sections = secs;
            page_count = Some(pages);
        }
        "docx" => {
            file_type = DocumentFileType::Docx;
            sections = parse_docx(bytes, &doc_id, &filename)?;
        }
        "pptx" => {
            file_type = DocumentFileType::Pptx;
            let (secs, slides) = parse_pptx(bytes, &doc_id, &filename)?;
            sections = secs;
            page_count = Some(slides);
        }
        "md" | "markdown" => {
            file_type = DocumentFileType::Md;
            if bytes.contains(&0) {
                return Err(AppError::DocumentParse(format!(
                    "\"{filename}\" appears to be binary, not Markdown."
                )));
            }
            let text = String::from_utf8_lossy(bytes);
            sections = parse_markdown(&text, &doc_id, &filename)?;
        }
        "txt" => {
            file_type = DocumentFileType::Txt;
            sections = parse_plain_text(bytes, &doc_id, &filename)?;
        }
        _ => {
            file_type = DocumentFileType::Image;
            let (api_key, model) = ai_creds.ok_or_else(|| {
                AppError::DocumentParse(format!(
                    "Cannot extract text from image \"{filename}\" because no Gemini account is connected. Connect your Gemini API key in AI Account first."
                ))
            })?;
            let effective_mime = mime_type
                .map(str::trim)
                .filter(|m| !m.is_empty())
                .unwrap_or(match ext.as_str() {
                    "jpg" | "jpeg" => "image/jpeg",
                    "webp" => "image/webp",
                    _ => "image/png",
                });
            let transcribed = gemini
                .transcribe_image(bytes, effective_mime, api_key, model)
                .await?;
            sections = parse_markdown(&transcribed, &doc_id, &filename)?;
        }
    }

    let word_count: usize = sections.iter().map(|s| s.word_count).sum();
    if word_count == 0 {
        return Err(AppError::DocumentParse(format!(
            "No readable words found in \"{filename}\"."
        )));
    }

    let detected_topics = extract_topics_from_sections(&sections, &filename);

    Ok(ProcessedDocument {
        id: doc_id,
        filename,
        file_type,
        size_bytes: bytes.len() as u64,
        page_count,
        word_count,
        sections,
        detected_topics,
        extracted_at: Utc::now().to_rfc3339(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn rejects_invalid_magic_bytes_and_oversized_or_empty_files() {
        let client = GeminiClient::new();

        // Fake PDF
        let err = parse_file_bytes("fake.pdf", None, b"not a pdf", &client, None)
            .await
            .expect_err("should reject fake pdf");
        assert!(err.to_string().contains("valid PDF"));

        // Fake DOCX
        let err = parse_file_bytes("fake.docx", None, b"not a zip", &client, None)
            .await
            .expect_err("should reject fake docx");
        assert!(err.to_string().contains("DOCX archive"));

        // Fake PNG
        let err = parse_file_bytes("fake.png", None, b"GIF89a", &client, None)
            .await
            .expect_err("should reject fake png");
        assert!(err.to_string().contains("valid PNG"));

        // Unsupported extension
        let err = parse_file_bytes("malware.exe", None, b"MZ", &client, None)
            .await
            .expect_err("should reject exe");
        assert!(err.to_string().contains("Unsupported file format"));

        // Empty file
        let err = parse_file_bytes("empty.md", None, b"", &client, None)
            .await
            .expect_err("should reject empty");
        assert!(err.to_string().contains("empty"));

        // Oversized file (> 15 MB)
        let big = vec![b'a'; (MAX_FILE_SIZE_BYTES as usize) + 1];
        let err = parse_file_bytes("huge.txt", None, &big, &client, None)
            .await
            .expect_err("should reject >15MB");
        assert!(err.to_string().contains("15 MB"));
    }

    #[tokio::test]
    async fn parses_valid_markdown_end_to_end() {
        let client = GeminiClient::new();
        let md = b"# Enzymes\n\nEnzymes lower activation energy.\n\n## Regulation\n\nAllosteric effectors modulate activity.";
        let doc = parse_file_bytes("../../path/enzymes.md", None, md, &client, None)
            .await
            .expect("parse md");
        assert_eq!(doc.filename, "enzymes.md");
        assert_eq!(doc.file_type, DocumentFileType::Md);
        assert_eq!(doc.sections.len(), 2);
        assert_eq!(doc.detected_topics, vec!["Enzymes", "Regulation"]);
    }
}
