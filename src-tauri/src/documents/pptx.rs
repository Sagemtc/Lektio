use std::io::{Cursor, Read};
use std::sync::OnceLock;
use quick_xml::events::Event;
use quick_xml::{Reader, XmlVersion};
use regex::Regex;
use zip::ZipArchive;
use crate::error::{AppError, AppResult};
use crate::models::document::DocumentSection;
use super::text::{count_words, looks_like_heading};

const MAX_PPTX_SLIDES: usize = 300;
const MAX_UNCOMPRESSED_SLIDE_BYTES: u64 = 20 * 1024 * 1024;
const MAX_ZIP_ENTRIES: usize = 2_000;

fn resolve_general_ref(r: &quick_xml::events::BytesRef<'_>) -> Option<String> {
    if let Ok(Some(ch)) = r.resolve_char_ref() {
        return Some(ch.to_string());
    }
    let name = r.xml_content(XmlVersion::Implicit1_0);
    match name.as_ref() {
        "amp" => Some("&".to_string()),
        "lt" => Some("<".to_string()),
        "gt" => Some(">".to_string()),
        "quot" => Some("\"".to_string()),
        "apos" => Some("'".to_string()),
        _ => None,
    }
}

fn extract_slide_content(xml: &str) -> (Option<String>, Vec<String>) {
    let mut reader = Reader::from_str(xml);
    let mut title_heading: Option<String> = None;
    let mut paragraphs: Vec<String> = Vec::new();

    let mut in_sp = false;
    let mut sp_is_title = false;
    let mut sp_text = String::new();
    let mut in_p = false;
    let mut p_text = String::new();
    let mut in_t = false;

    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) => {
                let local = e.local_name();
                match local.as_ref() {
                    "sp" => {
                        in_sp = true;
                        sp_is_title = false;
                        sp_text.clear();
                    }
                    "ph" if in_sp => {
                        if let Some(ph_type) = e
                            .attributes()
                            .flatten()
                            .find(|a| a.key.local_name().as_ref() == "type")
                            .and_then(|a| a.normalized_value(XmlVersion::Implicit1_0).ok())
                        {
                            if ph_type.eq_ignore_ascii_case("title")
                                || ph_type.eq_ignore_ascii_case("ctrTitle")
                            {
                                sp_is_title = true;
                            }
                        }
                    }
                    "p" => {
                        in_p = true;
                        p_text.clear();
                    }
                    "t" if in_p => {
                        in_t = true;
                    }
                    _ => {}
                }
            }
            Ok(Event::Empty(e)) => {
                let local = e.local_name();
                if in_sp && local.as_ref() == "ph" {
                    if let Some(ph_type) = e
                        .attributes()
                        .flatten()
                        .find(|a| a.key.local_name().as_ref() == "type")
                        .and_then(|a| a.normalized_value(XmlVersion::Implicit1_0).ok())
                    {
                        if ph_type.eq_ignore_ascii_case("title")
                            || ph_type.eq_ignore_ascii_case("ctrTitle")
                        {
                            sp_is_title = true;
                        }
                    }
                } else if in_p && local.as_ref() == "br" {
                    p_text.push(' ');
                }
            }
            Ok(Event::Text(t)) if in_t => {
                let decoded = t.xml_content(XmlVersion::Implicit1_0);
                p_text.push_str(&decoded);
                if in_sp {
                    sp_text.push_str(&decoded);
                }
            }
            Ok(Event::GeneralRef(r)) if in_t => {
                if let Some(resolved) = resolve_general_ref(&r) {
                    p_text.push_str(&resolved);
                    if in_sp {
                        sp_text.push_str(&resolved);
                    }
                }
            }
            Ok(Event::End(e)) => {
                let local = e.local_name();
                match local.as_ref() {
                    "t" => {
                        in_t = false;
                    }
                    "p" if in_p => {
                        in_p = false;
                        let line = p_text.trim().to_string();
                        if !line.is_empty() {
                            paragraphs.push(line);
                        }
                        p_text.clear();
                    }
                    "sp" if in_sp => {
                        in_sp = false;
                        if sp_is_title && title_heading.is_none() {
                            let trimmed = sp_text.trim().to_string();
                            if !trimmed.is_empty() {
                                title_heading = Some(trimmed);
                            }
                        }
                        sp_text.clear();
                    }
                    _ => {}
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
    }

    (title_heading, paragraphs)
}

pub fn parse_pptx(
    bytes: &[u8],
    doc_id: &str,
    filename: &str,
) -> AppResult<(Vec<DocumentSection>, u32)> {
    static SLIDE_RE: OnceLock<Regex> = OnceLock::new();
    let slide_re = SLIDE_RE.get_or_init(|| {
        Regex::new(r"(?i)^ppt/slides/slide(\d+)\.xml$").unwrap_or_else(|_| unreachable!())
    });

    let cursor = Cursor::new(bytes);
    let mut archive = ZipArchive::new(cursor).map_err(|_| {
        AppError::DocumentParse(format!(
            "Could not read PPTX \"{filename}\". The file is not a valid PowerPoint archive."
        ))
    })?;
    if archive.len() > MAX_ZIP_ENTRIES {
        return Err(AppError::DocumentParse(format!(
            "\"{filename}\" contains too many archive entries (maximum {MAX_ZIP_ENTRIES})."
        )));
    }

    let mut slide_entries: Vec<(u32, String)> = Vec::new();
    for name in archive.file_names().flatten() {
        if let Some(caps) = slide_re.captures(name.as_ref()) {
            if let Ok(num) = caps[1].parse::<u32>() {
                slide_entries.push((num, name.into_owned()));
            }
        }
    }

    slide_entries.sort_by_key(|(num, _)| *num);

    if slide_entries.is_empty() {
        return Err(AppError::DocumentParse(format!(
            "No slides found in \"{filename}\". Make sure it is a valid .pptx presentation."
        )));
    }

    if slide_entries.len() > MAX_PPTX_SLIDES {
        return Err(AppError::DocumentParse(format!(
            "\"{filename}\" has too many slides ({}). Maximum supported is {MAX_PPTX_SLIDES} slides.",
            slide_entries.len()
        )));
    }

    let total_slides = slide_entries.len() as u32;
    let mut total_bytes = 0u64;
    let mut sections = Vec::new();

    for (slide_num, slide_path) in slide_entries {
        let entry = archive.by_name(&slide_path).map_err(|err| {
            AppError::DocumentParse(format!(
                "Could not read slide {slide_num} in \"{filename}\": {err}"
            ))
        })?;
        let mut buf = Vec::new();
        let remaining_budget = MAX_UNCOMPRESSED_SLIDE_BYTES.saturating_sub(total_bytes);
        entry
            .take(remaining_budget + 1)
            .read_to_end(&mut buf)?;
        total_bytes += buf.len() as u64;
        if total_bytes > MAX_UNCOMPRESSED_SLIDE_BYTES {
            return Err(AppError::DocumentParse(format!(
                "\"{filename}\" exceeds the maximum safe uncompressed slide XML size."
            )));
        }

        let xml = String::from_utf8_lossy(&buf);
        let (title_heading, paragraphs) = extract_slide_content(&xml);
        let content = paragraphs.join("\n").trim().to_string();
        if content.is_empty() {
            continue;
        }

        let heading = title_heading.or_else(|| {
            paragraphs
                .first()
                .filter(|p| looks_like_heading(p))
                .cloned()
        });

        sections.push(DocumentSection {
            id: format!("{doc_id}-slide{slide_num}"),
            document_id: doc_id.to_string(),
            filename: filename.to_string(),
            page: Some(slide_num),
            page_label: Some(format!("Slide {slide_num}")),
            heading,
            word_count: count_words(&content),
            content,
        });
    }

    if sections.is_empty() {
        return Err(AppError::DocumentParse(format!(
            "No text content found in \"{filename}\". Slides may contain only images."
        )));
    }

    Ok((sections, total_slides))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use zip::write::SimpleFileOptions;

    #[test]
    fn orders_slides_numerically_and_extracts_titles() {
        let mut buf = Vec::new();
        {
            let mut zip = zip::ZipWriter::new(Cursor::new(&mut buf));
            let opts = SimpleFileOptions::default();
            zip.start_file("ppt/slides/slide2.xml", opts).expect("s2");
            zip.write_all(
                br#"<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
                  <p:cSld><p:spTree>
                    <p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:t>Second Slide</a:t></a:p></p:txBody></p:sp>
                    <p:sp><p:txBody><a:p><a:t>Second body</a:t></a:p></p:txBody></p:sp>
                  </p:spTree></p:cSld>
                </p:sld>"#,
            )
            .expect("w2");
            zip.start_file("ppt/slides/slide1.xml", opts).expect("s1");
            zip.write_all(
                br#"<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
                  <p:cSld><p:spTree>
                    <p:sp><p:nvSpPr><p:nvPr><p:ph type="ctrTitle"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:t>First Slide</a:t></a:p></p:txBody></p:sp>
                    <p:sp><p:txBody><a:p><a:t>First body</a:t></a:p></p:txBody></p:sp>
                  </p:spTree></p:cSld>
                </p:sld>"#,
            )
            .expect("w1");
            zip.finish().expect("finish");
        }

        let (sections, count) = parse_pptx(&buf, "doc1", "deck.pptx").expect("parse pptx");
        assert_eq!(count, 2);
        assert_eq!(sections[0].page, Some(1));
        assert_eq!(sections[0].page_label.as_deref(), Some("Slide 1"));
        assert_eq!(sections[0].heading.as_deref(), Some("First Slide"));
        assert_eq!(sections[1].page, Some(2));
        assert_eq!(sections[1].heading.as_deref(), Some("Second Slide"));
    }

    #[test]
    fn rejects_pptx_with_excessive_zip_entries() {
        let mut buf = Vec::new();
        {
            let mut zip = zip::ZipWriter::new(Cursor::new(&mut buf));
            let opts = SimpleFileOptions::default();
            for i in 0..=MAX_ZIP_ENTRIES {
                zip.start_file(format!("junk/{i}.txt"), opts).expect("entry");
            }
            zip.finish().expect("finish");
        }
        let err = parse_pptx(&buf, "doc-bomb", "bomb.pptx").expect_err("should reject");
        assert!(err.to_string().contains("too many archive entries"));
    }
}
