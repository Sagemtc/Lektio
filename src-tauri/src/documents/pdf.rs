use std::collections::HashMap;
use std::panic::AssertUnwindSafe;
use crate::error::{AppError, AppResult};
use crate::models::document::DocumentSection;
use super::text::{count_words, looks_like_heading};
use super::MAX_EXTRACTED_TEXT_BYTES;

const MAX_PDF_PAGES: usize = 500;

pub fn build_pdf_sections_from_pages(
    pages: Vec<String>,
    doc_id: &str,
    filename: &str,
) -> AppResult<(Vec<DocumentSection>, u32)> {
    let total_pages = pages.len() as u32;

    let mut first_lines: HashMap<String, usize> = HashMap::new();
    let mut last_lines: HashMap<String, usize> = HashMap::new();
    if pages.len() >= 3 {
        for raw in &pages {
            let lines: Vec<&str> = raw
                .lines()
                .map(str::trim)
                .filter(|l| !l.is_empty())
                .collect();
            if lines.len() >= 3 {
                *first_lines.entry(lines[0].to_string()).or_insert(0) += 1;
                if let Some(last) = lines.last() {
                    *last_lines.entry((*last).to_string()).or_insert(0) += 1;
                }
            }
        }
    }

    let repeated_threshold = ((pages.len() as f64) * 0.6).floor() as usize;
    let repeated_threshold = repeated_threshold.max(3);
    let mut sections = Vec::new();

    for (idx, raw_page) in pages.into_iter().enumerate() {
        let page_num = (idx + 1) as u32;
        let normalized = raw_page.replace("\r\n", "\n");
        let mut lines: Vec<&str> = normalized.lines().map(str::trim_end).collect();

        while lines.first().is_some_and(|l| l.trim().is_empty()) {
            lines.remove(0);
        }
        while lines.last().is_some_and(|l| l.trim().is_empty()) {
            lines.pop();
        }

        if lines.len() > 2
            && first_lines
                .get(lines[0].trim())
                .copied()
                .unwrap_or(0)
                >= repeated_threshold
        {
            lines.remove(0);
        }
        if lines.len() > 2 {
            if let Some(last) = lines.last() {
                if last_lines.get(last.trim()).copied().unwrap_or(0) >= repeated_threshold {
                    lines.pop();
                }
            }
        }

        let cleaned = lines.join("\n").trim().to_string();
        if cleaned.is_empty() {
            continue;
        }

        let first_non_empty = lines
            .iter()
            .map(|l| l.trim())
            .find(|l| !l.is_empty());
        let heading = first_non_empty
            .filter(|l| looks_like_heading(l))
            .map(str::to_string);

        sections.push(DocumentSection {
            id: format!("{doc_id}-p{page_num}"),
            document_id: doc_id.to_string(),
            filename: filename.to_string(),
            page: Some(page_num),
            page_label: Some(format!("Page {page_num}")),
            heading,
            word_count: count_words(&cleaned),
            content: cleaned,
        });
    }

    if sections.is_empty() {
        return Err(AppError::DocumentParse(format!(
            "No extractable text found in \"{filename}\". If this is a scanned image PDF, upload page screenshots as PNG/JPG or run OCR first."
        )));
    }

    Ok((sections, total_pages.max(1)))
}

pub fn parse_pdf(
    bytes: &[u8],
    doc_id: &str,
    filename: &str,
) -> AppResult<(Vec<DocumentSection>, u32)> {
    // Guard against PDF bombs with excessive page counts before full text extraction.
    let page_check = std::panic::catch_unwind(AssertUnwindSafe(|| lopdf::Document::load_mem(bytes)));
    if let Ok(Ok(doc)) = page_check {
        let count = doc.get_pages().len();
        if count > MAX_PDF_PAGES {
            return Err(AppError::DocumentParse(format!(
                "\"{filename}\" has too many pages ({count}). Maximum supported is {MAX_PDF_PAGES} pages."
            )));
        }
    }

    let extracted = std::panic::catch_unwind(AssertUnwindSafe(|| {
        pdf_extract::extract_text_from_mem_by_pages(bytes)
    }))
    .map_err(|_| {
        AppError::DocumentParse(format!(
            "Could not read PDF \"{filename}\". The file may be corrupted or use an unsupported PDF encoding."
        ))
    })?;

    let pages = extracted.map_err(|err| {
        AppError::DocumentParse(format!(
            "Could not read PDF \"{filename}\". The file may be corrupted, encrypted, or password-protected. ({err})"
        ))
    })?;

    if pages.len() > MAX_PDF_PAGES {
        return Err(AppError::DocumentParse(format!(
            "\"{filename}\" has too many pages ({}). Maximum supported is {MAX_PDF_PAGES} pages.",
            pages.len()
        )));
    }
    let total_bytes: usize = pages.iter().map(String::len).sum();
    if total_bytes > MAX_EXTRACTED_TEXT_BYTES {
        return Err(AppError::DocumentParse(format!(
            "\"{filename}\" exceeds the maximum safe extracted text size (10 MB)."
        )));
    }

    build_pdf_sections_from_pages(pages, doc_id, filename)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strips_repeated_headers_and_footers_across_pages() {
        let pages = vec![
            "University Lecture Notes\nTopic One\nContent on page 1\nConfidential Footer".to_string(),
            "University Lecture Notes\nTopic Two\nContent on page 2\nConfidential Footer".to_string(),
            "University Lecture Notes\nTopic Three\nContent on page 3\nConfidential Footer".to_string(),
            "University Lecture Notes\nTopic Four\nContent on page 4\nConfidential Footer".to_string(),
        ];

        let (sections, count) =
            build_pdf_sections_from_pages(pages, "doc1", "notes.pdf").expect("pdf sections");
        assert_eq!(count, 4);
        assert_eq!(sections.len(), 4);
        for s in &sections {
            assert!(!s.content.contains("University Lecture Notes"));
            assert!(!s.content.contains("Confidential Footer"));
        }
        assert_eq!(sections[0].page_label.as_deref(), Some("Page 1"));
    }
}
