use std::collections::HashSet;
use std::io::{Cursor, Read};
use quick_xml::events::Event;
use quick_xml::{Reader, XmlVersion};
use zip::ZipArchive;
use crate::error::{AppError, AppResult};
use crate::models::document::DocumentSection;
use super::text::count_words;

const MAX_UNCOMPRESSED_XML_BYTES: u64 = 20 * 1024 * 1024;
const MAX_ZIP_ENTRIES: usize = 2_000;

fn read_zip_entry_bounded(
    archive: &mut ZipArchive<Cursor<&[u8]>>,
    name: &str,
    filename: &str,
) -> AppResult<Option<String>> {
    let entry = match archive.by_name(name) {
        Ok(f) => f,
        Err(zip::result::ZipError::FileNotFound) => return Ok(None),
        Err(err) => {
            return Err(AppError::DocumentParse(format!(
                "Could not read DOCX \"{filename}\": {err}"
            )))
        }
    };

    let mut buf = Vec::new();
    let mut limited = entry.take(MAX_UNCOMPRESSED_XML_BYTES + 1);
    limited.read_to_end(&mut buf)?;
    if buf.len() as u64 > MAX_UNCOMPRESSED_XML_BYTES {
        return Err(AppError::DocumentParse(format!(
            "\"{filename}\" exceeds the maximum safe uncompressed XML size."
        )));
    }
    Ok(Some(String::from_utf8_lossy(&buf).into_owned()))
}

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

fn collect_heading_style_ids(styles_xml: &str) -> HashSet<String> {
    let mut ids = HashSet::new();
    let mut reader = Reader::from_str(styles_xml);
    let mut current_style_id: Option<String> = None;
    let mut is_heading_style = false;

    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) | Ok(Event::Empty(e)) => {
                let local = e.local_name();
                if local.as_ref() == "style" {
                    current_style_id = e
                        .attributes()
                        .flatten()
                        .find(|a| a.key.local_name().as_ref() == "styleId")
                        .and_then(|a| a.normalized_value(XmlVersion::Implicit1_0).ok())
                        .map(|v| v.into_owned());
                    is_heading_style = false;
                } else if local.as_ref() == "outlineLvl" {
                    is_heading_style = true;
                } else if local.as_ref() == "name" {
                    if let Some(val) = e
                        .attributes()
                        .flatten()
                        .find(|a| a.key.local_name().as_ref() == "val")
                        .and_then(|a| a.normalized_value(XmlVersion::Implicit1_0).ok())
                    {
                        let lower = val.to_lowercase();
                        if lower.starts_with("heading") || lower == "title" {
                            is_heading_style = true;
                        }
                    }
                }
            }
            Ok(Event::End(e)) => {
                if e.local_name().as_ref() == "style" {
                    if is_heading_style {
                        if let Some(id) = current_style_id.take() {
                            ids.insert(id);
                        }
                    } else {
                        current_style_id = None;
                    }
                    is_heading_style = false;
                }
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
    }
    ids
}

fn is_heading_style_id(style_id: &str, custom_heading_ids: &HashSet<String>) -> bool {
    if custom_heading_ids.contains(style_id) {
        return true;
    }
    let lower = style_id.to_lowercase();
    lower.starts_with("heading")
        || lower.starts_with("überschrift")
        || lower == "title"
        || lower == "titel"
}

pub fn parse_docx(
    bytes: &[u8],
    doc_id: &str,
    filename: &str,
) -> AppResult<Vec<DocumentSection>> {
    let cursor = Cursor::new(bytes);
    let mut archive = ZipArchive::new(cursor).map_err(|_| {
        AppError::DocumentParse(format!(
            "Could not read DOCX \"{filename}\". The file may be corrupted or not a valid Word document."
        ))
    })?;
    if archive.len() > MAX_ZIP_ENTRIES {
        return Err(AppError::DocumentParse(format!(
            "\"{filename}\" contains too many archive entries (maximum {MAX_ZIP_ENTRIES})."
        )));
    }

    let heading_style_ids = read_zip_entry_bounded(&mut archive, "word/styles.xml", filename)?
        .map(|s| collect_heading_style_ids(&s))
        .unwrap_or_default();

    let document_xml = read_zip_entry_bounded(&mut archive, "word/document.xml", filename)?
        .ok_or_else(|| {
            AppError::DocumentParse(format!(
                "Could not read DOCX \"{filename}\". Missing word/document.xml."
            ))
        })?;

    let mut reader = Reader::from_str(&document_xml);
    let mut sections: Vec<DocumentSection> = Vec::new();
    let mut current_heading: Option<String> = None;
    let mut section_paragraphs: Vec<String> = Vec::new();

    let mut in_paragraph = false;
    let mut para_text = String::new();
    let mut para_is_heading = false;
    let mut in_text_node = false;

    let flush_section = |heading: &Option<String>,
                         paras: &mut Vec<String>,
                         out: &mut Vec<DocumentSection>| {
        let content = paras.join("\n").trim().to_string();
        paras.clear();
        if content.is_empty() {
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
    };

    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) => {
                let local = e.local_name();
                match local.as_ref() {
                    "p" => {
                        in_paragraph = true;
                        para_text.clear();
                        para_is_heading = false;
                    }
                    "t" if in_paragraph => {
                        in_text_node = true;
                    }
                    "pStyle" if in_paragraph => {
                        if let Some(val) = e
                            .attributes()
                            .flatten()
                            .find(|a| a.key.local_name().as_ref() == "val")
                            .and_then(|a| a.normalized_value(XmlVersion::Implicit1_0).ok())
                        {
                            if is_heading_style_id(&val, &heading_style_ids) {
                                para_is_heading = true;
                            }
                        }
                    }
                    "outlineLvl" if in_paragraph => {
                        para_is_heading = true;
                    }
                    _ => {}
                }
            }
            Ok(Event::Empty(e)) => {
                let local = e.local_name();
                if in_paragraph {
                    match local.as_ref() {
                        "br" | "cr" => para_text.push('\n'),
                        "tab" => para_text.push(' '),
                        "pStyle" => {
                            if let Some(val) = e
                                .attributes()
                                .flatten()
                                .find(|a| a.key.local_name().as_ref() == "val")
                                .and_then(|a| a.normalized_value(XmlVersion::Implicit1_0).ok())
                            {
                                if is_heading_style_id(&val, &heading_style_ids) {
                                    para_is_heading = true;
                                }
                            }
                        }
                        "outlineLvl" => {
                            para_is_heading = true;
                        }
                        _ => {}
                    }
                }
            }
            Ok(Event::Text(t)) if in_text_node => {
                para_text.push_str(&t.xml_content(XmlVersion::Implicit1_0));
            }
            Ok(Event::GeneralRef(r)) if in_text_node => {
                if let Some(resolved) = resolve_general_ref(&r) {
                    para_text.push_str(&resolved);
                }
            }
            Ok(Event::End(e)) => {
                let local = e.local_name();
                if local.as_ref() == "t" {
                    in_text_node = false;
                } else if local.as_ref() == "p" && in_paragraph {
                    in_paragraph = false;
                    let cleaned = para_text.trim().to_string();
                    if !cleaned.is_empty() {
                        if para_is_heading {
                            flush_section(&current_heading, &mut section_paragraphs, &mut sections);
                            current_heading = Some(cleaned);
                        } else {
                            section_paragraphs.push(cleaned);
                        }
                    }
                    para_text.clear();
                }
            }
            Ok(Event::Eof) => break,
            Err(err) => {
                return Err(AppError::DocumentParse(format!(
                    "Could not parse DOCX XML in \"{filename}\": {err}"
                )))
            }
            _ => {}
        }
    }

    flush_section(&current_heading, &mut section_paragraphs, &mut sections);

    if sections.is_empty() {
        return Err(AppError::DocumentParse(format!(
            "No readable text found in \"{filename}\"."
        )));
    }

    Ok(sections)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use zip::write::SimpleFileOptions;

    #[test]
    fn parses_docx_headings_and_paragraphs() {
        let mut buf = Vec::new();
        {
            let mut zip = zip::ZipWriter::new(Cursor::new(&mut buf));
            let opts = SimpleFileOptions::default();
            zip.start_file("word/document.xml", opts).expect("start file");
            zip.write_all(
                br#"<?xml version="1.0" encoding="UTF-8"?>
                <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
                  <w:body>
                    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Cell Biology</w:t></w:r></w:p>
                    <w:p><w:r><w:t>Mitochondria generate ATP.</w:t></w:r></w:p>
                    <w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>Glycolysis</w:t></w:r></w:p>
                    <w:p><w:r><w:t>Happens in the cytosol.</w:t></w:r></w:p>
                  </w:body>
                </w:document>"#,
            )
            .expect("write doc");
            zip.finish().expect("finish zip");
        }

        let sections = parse_docx(&buf, "doc1", "notes.docx").expect("parse docx");
        assert_eq!(sections.len(), 2);
        assert_eq!(sections[0].heading.as_deref(), Some("Cell Biology"));
        assert_eq!(sections[0].content, "Mitochondria generate ATP.");
        assert_eq!(sections[1].heading.as_deref(), Some("Glycolysis"));
        assert_eq!(sections[1].content, "Happens in the cytosol.");
    }
}
