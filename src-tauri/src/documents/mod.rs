pub mod chunker;
pub mod docx;
pub mod pdf;
pub mod pptx;
pub mod text;

use std::time::Duration;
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
pub const MAX_EXTRACTED_TEXT_BYTES: usize = 10 * 1024 * 1024;
pub const MAX_BATCH_EXTRACTED_TEXT_BYTES: usize = 20 * 1024 * 1024;
const PARSE_TIMEOUT_SECS: u64 = 20;

pub const SUPPORTED_EXTENSIONS: &[&str] = &[
    "pdf", "docx", "pptx", "txt", "md", "markdown", "jpg", "jpeg", "png", "webp",
];

/// Strips EXIF/XMP/IPTC/comment metadata chunks from JPEG, PNG, and WebP images.
pub fn strip_image_metadata(bytes: &[u8], ext: &str) -> Vec<u8> {
    match ext {
        "jpg" | "jpeg" => strip_jpeg_metadata(bytes),
        "png" => strip_png_metadata(bytes),
        "webp" => strip_webp_metadata(bytes),
        _ => bytes.to_vec(),
    }
}

fn strip_jpeg_metadata(bytes: &[u8]) -> Vec<u8> {
    if bytes.len() < 4 || bytes[0] != 0xff || bytes[1] != 0xd8 {
        return bytes.to_vec();
    }
    let mut out = Vec::with_capacity(bytes.len());
    out.extend_from_slice(&[0xff, 0xd8]);
    let mut i = 2usize;
    while i < bytes.len() {
        if bytes[i] != 0xff {
            return bytes.to_vec();
        }
        while i < bytes.len() && bytes[i] == 0xff {
            i += 1;
        }
        if i >= bytes.len() {
            break;
        }
        let marker = bytes[i];
        i += 1;
        // Start of Scan: copy remainder verbatim (entropy-coded image data to EOI)
        if marker == 0xda {
            out.extend_from_slice(&[0xff, marker]);
            out.extend_from_slice(&bytes[i..]);
            return out;
        }
        if marker == 0xd9 {
            out.extend_from_slice(&[0xff, marker]);
            return out;
        }
        // Standalone restart/TEM markers carry no length field
        if marker == 0x01 || (0xd0..=0xd7).contains(&marker) {
            out.extend_from_slice(&[0xff, marker]);
            continue;
        }
        if i + 2 > bytes.len() {
            return bytes.to_vec();
        }
        let seg_len = u16::from_be_bytes([bytes[i], bytes[i + 1]]) as usize;
        if seg_len < 2 || i + seg_len > bytes.len() {
            return bytes.to_vec();
        }
        // Drop APP1..APP15 (EXIF/XMP/IPTC/Adobe) and COM comments; keep APP0 (JFIF) and image segments
        let is_metadata = (0xe1..=0xef).contains(&marker) || marker == 0xfe;
        if !is_metadata {
            out.extend_from_slice(&[0xff, marker]);
            out.extend_from_slice(&bytes[i..i + seg_len]);
        }
        i += seg_len;
    }
    out
}

fn strip_png_metadata(bytes: &[u8]) -> Vec<u8> {
    const PNG_SIG: &[u8] = &[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if bytes.len() < PNG_SIG.len() || &bytes[..PNG_SIG.len()] != PNG_SIG {
        return bytes.to_vec();
    }
    let mut out = Vec::with_capacity(bytes.len());
    out.extend_from_slice(PNG_SIG);
    let mut i = PNG_SIG.len();
    while i + 8 <= bytes.len() {
        let len = u32::from_be_bytes([bytes[i], bytes[i + 1], bytes[i + 2], bytes[i + 3]]) as usize;
        let chunk_type = &bytes[i + 4..i + 8];
        let total = match len.checked_add(12) {
            Some(t) => t,
            None => return bytes.to_vec(),
        };
        if i + total > bytes.len() {
            return bytes.to_vec();
        }
        let is_metadata = matches!(chunk_type, b"eXIf" | b"tEXt" | b"zTXt" | b"iTXt");
        if !is_metadata {
            out.extend_from_slice(&bytes[i..i + total]);
        }
        i += total;
        if chunk_type == b"IEND" {
            break;
        }
    }
    out
}

fn strip_webp_metadata(bytes: &[u8]) -> Vec<u8> {
    if bytes.len() < 12 || &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WEBP" {
        return bytes.to_vec();
    }
    let mut body = Vec::with_capacity(bytes.len());
    body.extend_from_slice(b"WEBP");
    let mut i = 12usize;
    let mut modified = false;
    while i + 8 <= bytes.len() {
        let fourcc = &bytes[i..i + 4];
        let payload_len =
            u32::from_le_bytes([bytes[i + 4], bytes[i + 5], bytes[i + 6], bytes[i + 7]]) as usize;
        let padded = payload_len.saturating_add(payload_len & 1);
        let total = match padded.checked_add(8) {
            Some(t) => t,
            None => return bytes.to_vec(),
        };
        if i + total > bytes.len() {
            return bytes.to_vec();
        }
        if fourcc == b"EXIF" || fourcc == b"XMP " {
            modified = true;
            i += total;
            continue;
        }
        let start = body.len();
        body.extend_from_slice(&bytes[i..i + total]);
        // Clear EXIF (bit 3) and XMP (bit 2) flags in VP8X header byte
        if fourcc == b"VP8X" && payload_len >= 10 {
            let flags_idx = start + 8;
            let cleared = body[flags_idx] & !0x0c;
            if cleared != body[flags_idx] {
                body[flags_idx] = cleared;
                modified = true;
            }
        }
        i += total;
    }
    if !modified {
        return bytes.to_vec();
    }
    let mut out = Vec::with_capacity(8 + body.len());
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&(body.len() as u32).to_le_bytes());
    out.extend_from_slice(&body);
    out
}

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
        "webp" if bytes.len() < 12 || &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WEBP" => {
            return Err(AppError::DocumentParse(format!(
                "\"{filename}\" is not a valid WebP image."
            )));
        }
        _ => {}
    }
    Ok(())
}

pub async fn parse_file_bytes(
    raw_filename: &str,
    _mime_type: Option<&str>,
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
            let owned_bytes = bytes.to_vec();
            let owned_doc_id = doc_id.clone();
            let owned_filename = filename.clone();
            let (secs, pages) = tokio::time::timeout(
                Duration::from_secs(PARSE_TIMEOUT_SECS),
                tokio::task::spawn_blocking(move || {
                    parse_pdf(&owned_bytes, &owned_doc_id, &owned_filename)
                }),
            )
            .await
            .map_err(|_| {
                AppError::DocumentParse(format!(
                    "Timed out while parsing PDF \"{filename}\"."
                ))
            })?
            .map_err(|_| {
                AppError::DocumentParse(format!(
                    "Failed to parse PDF \"{filename}\"."
                ))
            })??;
            sections = secs;
            page_count = Some(pages);
        }
        "docx" => {
            file_type = DocumentFileType::Docx;
            let owned_bytes = bytes.to_vec();
            let owned_doc_id = doc_id.clone();
            let owned_filename = filename.clone();
            sections = tokio::time::timeout(
                Duration::from_secs(PARSE_TIMEOUT_SECS),
                tokio::task::spawn_blocking(move || {
                    parse_docx(&owned_bytes, &owned_doc_id, &owned_filename)
                }),
            )
            .await
            .map_err(|_| {
                AppError::DocumentParse(format!(
                    "Timed out while parsing DOCX \"{filename}\"."
                ))
            })?
            .map_err(|_| {
                AppError::DocumentParse(format!(
                    "Failed to parse DOCX \"{filename}\"."
                ))
            })??;
        }
        "pptx" => {
            file_type = DocumentFileType::Pptx;
            let owned_bytes = bytes.to_vec();
            let owned_doc_id = doc_id.clone();
            let owned_filename = filename.clone();
            let (secs, slides) = tokio::time::timeout(
                Duration::from_secs(PARSE_TIMEOUT_SECS),
                tokio::task::spawn_blocking(move || {
                    parse_pptx(&owned_bytes, &owned_doc_id, &owned_filename)
                }),
            )
            .await
            .map_err(|_| {
                AppError::DocumentParse(format!(
                    "Timed out while parsing PPTX \"{filename}\"."
                ))
            })?
            .map_err(|_| {
                AppError::DocumentParse(format!(
                    "Failed to parse PPTX \"{filename}\"."
                ))
            })??;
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
            // Derive MIME strictly from validated extension and magic bytes (never caller-supplied mime_type).
            let effective_mime = match ext.as_str() {
                "jpg" | "jpeg" => "image/jpeg",
                "webp" => "image/webp",
                _ => "image/png",
            };
            let cleaned_image = strip_image_metadata(bytes, &ext);
            let transcribed = gemini
                .transcribe_image(&cleaned_image, effective_mime, api_key, model)
                .await?;
            sections = parse_markdown(&transcribed, &doc_id, &filename)?;
        }
    }

    let total_text_bytes: usize = sections.iter().map(|s| s.content.len()).sum();
    if total_text_bytes > MAX_EXTRACTED_TEXT_BYTES {
        return Err(AppError::DocumentParse(format!(
            "\"{filename}\" contains more extracted text than the safe 10 MB limit."
        )));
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

    #[test]
    fn strips_exif_from_jpeg_and_metadata_from_png() {
        // Minimal JPEG: SOI + APP1(EXIF) + APP0(JFIF) + SOS + data + EOI
        let mut jpeg = Vec::new();
        jpeg.extend_from_slice(&[0xff, 0xd8]); // SOI
        jpeg.extend_from_slice(&[0xff, 0xe1, 0x00, 0x08]); // APP1 len=8
        jpeg.extend_from_slice(b"Exif\0\0");
        jpeg.extend_from_slice(&[0xff, 0xe0, 0x00, 0x04, 0x01, 0x02]); // APP0 len=4
        jpeg.extend_from_slice(&[0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0xff, 0xd9]); // SOS + EOI
        let cleaned_jpeg = strip_image_metadata(&jpeg, "jpg");
        assert!(!cleaned_jpeg.windows(4).any(|w| w == b"Exif"));
        assert!(cleaned_jpeg.windows(2).any(|w| w == [0xff, 0xe0]));
        assert!(cleaned_jpeg.ends_with(&[0xff, 0xd9]));

        // Minimal PNG: sig + tEXt + eXIf + IEND
        let mut png = Vec::new();
        png.extend_from_slice(&[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        png.extend_from_slice(&4u32.to_be_bytes());
        png.extend_from_slice(b"tEXtGPS!");
        png.extend_from_slice(&0u32.to_be_bytes()); // CRC placeholder
        png.extend_from_slice(&4u32.to_be_bytes());
        png.extend_from_slice(b"eXIfDATA");
        png.extend_from_slice(&0u32.to_be_bytes());
        png.extend_from_slice(&0u32.to_be_bytes());
        png.extend_from_slice(b"IEND");
        png.extend_from_slice(&0u32.to_be_bytes());
        let cleaned_png = strip_image_metadata(&png, "png");
        assert!(!cleaned_png.windows(4).any(|w| w == b"tEXt"));
        assert!(!cleaned_png.windows(4).any(|w| w == b"eXIf"));
        assert!(cleaned_png.windows(4).any(|w| w == b"IEND"));
    }
}
