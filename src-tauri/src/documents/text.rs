use std::sync::OnceLock;
use regex::Regex;
use crate::error::{AppError, AppResult};
use crate::models::document::DocumentSection;

pub fn count_words(text: &str) -> usize {
    text.split_whitespace().count()
}

pub fn looks_like_heading(line: &str) -> bool {
    let trimmed = line.trim();
    let char_count = trimmed.chars().count();
    if !(3..=85).contains(&char_count) {
        return false;
    }
    if matches!(trimmed.chars().last(), Some('.' | '!' | '?' | ';' | ',')) {
        return false;
    }
    trimmed.split_whitespace().count() <= 12
}

pub fn parse_markdown(
    text: &str,
    doc_id: &str,
    filename: &str,
) -> AppResult<Vec<DocumentSection>> {
    static MD_HEADING_RE: OnceLock<Regex> = OnceLock::new();
    let heading_re = MD_HEADING_RE
        .get_or_init(|| Regex::new(r"^#{1,4}\s+(.+)$").unwrap_or_else(|_| unreachable!()));

    let normalized = text.replace("\r\n", "\n");
    let trimmed = normalized.trim();
    if trimmed.is_empty() {
        return Err(AppError::DocumentParse(format!("\"{filename}\" is empty.")));
    }

    let mut sections: Vec<DocumentSection> = Vec::new();
    let mut current_heading: Option<String> = None;
    let mut buffer: Vec<&str> = Vec::new();

    let flush = |buf: &mut Vec<&str>,
                 heading: &Option<String>,
                 out: &mut Vec<DocumentSection>| {
        let content = buf.join("\n").trim().to_string();
        if content.is_empty() {
            buf.clear();
            return;
        }
        let wc = count_words(&content);
        out.push(DocumentSection {
            id: format!("{doc_id}-s{}", out.len() + 1),
            document_id: doc_id.to_string(),
            filename: filename.to_string(),
            page: None,
            page_label: None,
            heading: heading.clone(),
            content,
            word_count: wc,
        });
        buf.clear();
    };

    for line in trimmed.lines() {
        if let Some(caps) = heading_re.captures(line) {
            flush(&mut buffer, &current_heading, &mut sections);
            let cleaned = caps[1]
                .replace(['#', '`', '*', '_'], "")
                .trim()
                .to_string();
            current_heading = if cleaned.is_empty() {
                None
            } else {
                Some(cleaned)
            };
        } else {
            buffer.push(line);
        }
    }
    flush(&mut buffer, &current_heading, &mut sections);

    if sections.is_empty() {
        return Err(AppError::DocumentParse(format!(
            "\"{filename}\" has no readable text."
        )));
    }

    Ok(sections)
}

pub fn parse_plain_text(
    bytes: &[u8],
    doc_id: &str,
    filename: &str,
) -> AppResult<Vec<DocumentSection>> {
    if bytes.contains(&0) {
        return Err(AppError::DocumentParse(format!(
            "\"{filename}\" appears to contain binary data rather than plain text."
        )));
    }

    let raw = String::from_utf8_lossy(bytes);
    let normalized = raw.replace("\r\n", "\n");
    let text = normalized.trim();
    if text.is_empty() {
        return Err(AppError::DocumentParse(format!("\"{filename}\" is empty.")));
    }

    static MULTI_NL_RE: OnceLock<Regex> = OnceLock::new();
    let multi_nl_re =
        MULTI_NL_RE.get_or_init(|| Regex::new(r"\n{2,}").unwrap_or_else(|_| unreachable!()));

    let blocks: Vec<&str> = multi_nl_re
        .split(text)
        .map(str::trim)
        .filter(|b| !b.is_empty())
        .collect();

    let mut sections: Vec<DocumentSection> = Vec::new();
    let mut current_heading: Option<String> = None;
    let mut acc: Vec<&str> = Vec::new();

    let flush = |buf: &mut Vec<&str>,
                 heading: &Option<String>,
                 out: &mut Vec<DocumentSection>| {
        let content = buf.join("\n\n").trim().to_string();
        if content.is_empty() {
            buf.clear();
            return;
        }
        let wc = count_words(&content);
        out.push(DocumentSection {
            id: format!("{doc_id}-s{}", out.len() + 1),
            document_id: doc_id.to_string(),
            filename: filename.to_string(),
            page: None,
            page_label: None,
            heading: heading.clone(),
            content,
            word_count: wc,
        });
        buf.clear();
    };

    for block in blocks {
        let lines: Vec<&str> = block.lines().collect();
        if lines.len() == 1 && looks_like_heading(lines[0]) {
            flush(&mut acc, &current_heading, &mut sections);
            current_heading = Some(lines[0].trim().to_string());
        } else {
            acc.push(block);
        }
    }
    flush(&mut acc, &current_heading, &mut sections);

    if sections.is_empty() {
        Ok(vec![DocumentSection {
            id: format!("{doc_id}-s1"),
            document_id: doc_id.to_string(),
            filename: filename.to_string(),
            page: None,
            page_label: None,
            heading: None,
            content: text.to_string(),
            word_count: count_words(text),
        }])
    } else {
        Ok(sections)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_markdown_headings_and_sections() {
        let md = "# Intro\n\nCells need ATP.\n\n## Glycolysis\n\nOccurs in cytosol.";
        let sections = parse_markdown(md, "doc1", "bio.md").expect("parse md");
        assert_eq!(sections.len(), 2);
        assert_eq!(sections[0].heading.as_deref(), Some("Intro"));
        assert_eq!(sections[1].heading.as_deref(), Some("Glycolysis"));
    }

    #[test]
    fn rejects_binary_txt_and_parses_plain_text_headings() {
        assert!(parse_plain_text(b"hello\0world", "d1", "bad.txt").is_err());

        let txt = "Thermodynamics\n\nEnergy cannot be created or destroyed.\n\nEntropy\n\nDisorder tends to increase.";
        let sections = parse_plain_text(txt.as_bytes(), "d2", "phys.txt").expect("parse txt");
        assert_eq!(sections.len(), 2);
        assert_eq!(sections[0].heading.as_deref(), Some("Thermodynamics"));
        assert_eq!(sections[1].heading.as_deref(), Some("Entropy"));
    }
}
