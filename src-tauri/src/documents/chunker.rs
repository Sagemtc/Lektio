use std::collections::HashSet;
use std::sync::OnceLock;
use regex::Regex;
use crate::models::document::{DocumentSection, ProcessedDocument};
use super::text::count_words;

const MAX_CHUNK_WORDS: usize = 850;

pub fn split_long_section(section: &DocumentSection) -> Vec<DocumentSection> {
    if section.word_count <= MAX_CHUNK_WORDS {
        return vec![section.clone()];
    }

    static PARA_SPLIT_RE: OnceLock<Regex> = OnceLock::new();
    let para_re =
        PARA_SPLIT_RE.get_or_init(|| Regex::new(r"\n{2,}").unwrap_or_else(|_| unreachable!()));

    let mut chunks: Vec<DocumentSection> = Vec::new();
    let mut buffer: Vec<String> = Vec::new();
    let mut buffer_words = 0usize;

    let flush = |buf: &mut Vec<String>,
                 buf_words: &mut usize,
                 out: &mut Vec<DocumentSection>| {
        let text = buf.join("\n\n").trim().to_string();
        if text.is_empty() {
            buf.clear();
            *buf_words = 0;
            return;
        }
        let mut next = section.clone();
        next.id = format!("{}-c{}", section.id, out.len() + 1);
        next.word_count = count_words(&text);
        next.content = text;
        out.push(next);
        buf.clear();
        *buf_words = 0;
    };

    for para in para_re.split(&section.content) {
        let p_words = count_words(para);
        if p_words > MAX_CHUNK_WORDS {
            flush(&mut buffer, &mut buffer_words, &mut chunks);
            let words: Vec<&str> = para.split_whitespace().collect();
            for slice in words.chunks(MAX_CHUNK_WORDS) {
                let text = slice.join(" ");
                let mut next = section.clone();
                next.id = format!("{}-c{}", section.id, chunks.len() + 1);
                next.word_count = count_words(&text);
                next.content = text;
                chunks.push(next);
            }
            continue;
        }

        if buffer_words + p_words > MAX_CHUNK_WORDS && !buffer.is_empty() {
            flush(&mut buffer, &mut buffer_words, &mut chunks);
        }
        buffer.push(para.to_string());
        buffer_words += p_words;
    }

    flush(&mut buffer, &mut buffer_words, &mut chunks);
    if chunks.is_empty() {
        vec![section.clone()]
    } else {
        chunks
    }
}

pub fn deduplicate_sections(sections: Vec<DocumentSection>) -> Vec<DocumentSection> {
    let mut seen = HashSet::new();
    let mut result = Vec::new();
    for section in sections {
        let normalized: String = section
            .content
            .to_lowercase()
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ");
        if normalized.is_empty() || !seen.insert(normalized) {
            continue;
        }
        result.push(section);
    }
    result
}

pub fn extract_topics_from_sections(
    sections: &[DocumentSection],
    fallback_filename: &str,
) -> Vec<String> {
    static PAGE_SLIDE_RE: OnceLock<Regex> = OnceLock::new();
    let page_slide_re = PAGE_SLIDE_RE
        .get_or_init(|| Regex::new(r"(?i)^(page|slide)\s+\d+$").unwrap_or_else(|_| unreachable!()));

    let mut seen = HashSet::new();
    let mut topics = Vec::new();

    for s in sections {
        let Some(heading) = s.heading.as_deref().map(str::trim) else {
            continue;
        };
        let char_len = heading.chars().count();
        if !(3..=90).contains(&char_len) {
            continue;
        }
        if page_slide_re.is_match(heading) {
            continue;
        }
        let key = heading.to_lowercase();
        if seen.insert(key) {
            topics.push(heading.to_string());
        }
    }

    if topics.is_empty() {
        let base = fallback_filename
            .rsplit_once('.')
            .map(|(stem, _)| stem)
            .unwrap_or(fallback_filename)
            .replace(['_', '-'], " ")
            .trim()
            .to_string();
        if !base.is_empty() {
            topics.push(base);
        }
    }

    topics.into_iter().take(24).collect()
}

pub fn build_context_for_gemini(
    documents: &[ProcessedDocument],
    selected_doc_ids: &[String],
    focus_topics: &[String],
    custom_focus: Option<&str>,
    max_words: usize,
) -> String {
    let selected_docs: Vec<&ProcessedDocument> = documents
        .iter()
        .filter(|d| selected_doc_ids.contains(&d.id))
        .collect();
    if selected_docs.is_empty() {
        return String::new();
    }

    let mut focus_terms: Vec<String> = focus_topics
        .iter()
        .map(|t| t.to_lowercase().trim().to_string())
        .collect();
    if let Some(cf) = custom_focus {
        for part in cf.to_lowercase().split([',', ';']) {
            focus_terms.push(part.trim().to_string());
        }
    }
    focus_terms.retain(|t| t.chars().count() > 1);

    struct ScoredSection {
        doc_index: usize,
        sec_index: usize,
        score: usize,
        section: DocumentSection,
    }

    let mut all_expanded = Vec::new();
    for (doc_index, doc) in selected_docs.iter().enumerate() {
        let expanded_raw: Vec<DocumentSection> =
            doc.sections.iter().flat_map(split_long_section).collect();
        let expanded = deduplicate_sections(expanded_raw);
        for (sec_index, section) in expanded.into_iter().enumerate() {
            let mut score = 0usize;
            if !focus_terms.is_empty() {
                let hay = format!(
                    "{} {}",
                    section.heading.as_deref().unwrap_or(""),
                    section.content
                )
                .to_lowercase();
                for term in &focus_terms {
                    if hay.contains(term) {
                        score += 10;
                    }
                }
            }
            if section.heading.is_some() {
                score += 1;
            }
            all_expanded.push(ScoredSection {
                doc_index,
                sec_index,
                score,
                section,
            });
        }
    }

    all_expanded.sort_by(|a, b| {
        b.score
            .cmp(&a.score)
            .then_with(|| a.sec_index.cmp(&b.sec_index))
            .then_with(|| a.doc_index.cmp(&b.doc_index))
    });

    let mut chosen = Vec::new();
    let mut used_words = 0usize;

    for item in all_expanded {
        if used_words + item.section.word_count > max_words && !chosen.is_empty() {
            continue;
        }
        used_words += item.section.word_count;
        chosen.push(item);
        if used_words >= max_words {
            break;
        }
    }

    chosen.sort_by(|a, b| {
        a.doc_index
            .cmp(&b.doc_index)
            .then_with(|| a.sec_index.cmp(&b.sec_index))
    });

    chosen
        .into_iter()
        .map(|item| {
            let s = item.section;
            let mut attrs = vec![format!("filename=\"{}\"", s.filename.replace('"', "'"))];
            if let Some(page) = s.page {
                attrs.push(format!("page=\"{page}\""));
            }
            if let Some(heading) = s.heading.as_deref() {
                attrs.push(format!("section=\"{}\"", heading.replace('"', "'")));
            }
            format!("[SOURCE {}]\n{}\n[/SOURCE]", attrs.join(" "), s.content)
        })
        .collect::<Vec<_>>()
        .join("\n\n")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::document::DocumentFileType;

    #[test]
    fn builds_source_tagged_context_within_budget_and_prioritizes_focus() {
        let doc = ProcessedDocument {
            id: "doc1".to_string(),
            filename: "bio.md".to_string(),
            file_type: DocumentFileType::Md,
            size_bytes: 200,
            page_count: None,
            word_count: 14,
            detected_topics: vec!["Intro".to_string(), "ATP".to_string()],
            extracted_at: "2026-01-01T00:00:00Z".to_string(),
            sections: vec![
                DocumentSection {
                    id: "s1".to_string(),
                    document_id: "doc1".to_string(),
                    filename: "bio.md".to_string(),
                    page: Some(1),
                    page_label: Some("Page 1".to_string()),
                    heading: Some("Intro".to_string()),
                    content: "General overview of cellular biology and organelles.".to_string(),
                    word_count: 7,
                },
                DocumentSection {
                    id: "s2".to_string(),
                    document_id: "doc1".to_string(),
                    filename: "bio.md".to_string(),
                    page: Some(2),
                    page_label: Some("Page 2".to_string()),
                    heading: Some("ATP".to_string()),
                    content: "ATP synthase produces ATP during chemiosmosis.".to_string(),
                    word_count: 6,
                },
            ],
        };

        let ctx = build_context_for_gemini(
            &[doc],
            &["doc1".to_string()],
            &["ATP".to_string()],
            None,
            8,
        );
        assert!(ctx.contains("section=\"ATP\""));
        assert!(!ctx.contains("section=\"Intro\""));
        assert!(ctx.contains("[SOURCE filename=\"bio.md\" page=\"2\" section=\"ATP\"]"));
    }
}
