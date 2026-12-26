use std::collections::{HashMap, HashSet};
use chrono::Utc;
use rusqlite::{params, OptionalExtension};
use uuid::Uuid;
use crate::error::{AppError, AppResult};
use crate::models::backup::{
    DashboardStats, ExportedQuizSession, ImportConflictStrategy, ImportSummary, LektioDataExport,
    TopicStat,
};
use crate::models::document::LearningCollection;
use crate::models::mastery::{ReviewCard, StudyGuide};
use crate::models::quiz::{GeneratedBy, QuizSession, QuizStatus};
use super::Database;

const AI_TRANSPARENCY_NOTICE: &str =
    "Quizzes with aiGenerated=true were generated using Google Gemini (EU AI Act Art. 50 machine-readable metadata).";

const MAX_RECORD_JSON_BYTES: usize = 15 * 1024 * 1024;
const MAX_BACKUP_BYTES: usize = 25 * 1024 * 1024;
const MAX_BATCH_CARDS: usize = 500;
const MAX_IMPORT_COLLECTIONS: usize = 500;
const MAX_IMPORT_QUIZZES: usize = 2_000;
const MAX_IMPORT_CARDS: usize = 10_000;
const MAX_IMPORT_GUIDES: usize = 500;

fn validate_json_size(json: &str, label: &str) -> AppResult<()> {
    if json.len() > MAX_RECORD_JSON_BYTES {
        return Err(AppError::Validation(format!(
            "{label} exceeds the maximum allowed size."
        )));
    }
    Ok(())
}

fn validate_quiz_session(quiz: &QuizSession) -> AppResult<()> {
    if quiz.id.trim().is_empty() || quiz.collection_id.trim().is_empty() {
        return Err(AppError::Validation(
            "Quiz ID and collection ID must not be empty.".to_string(),
        ));
    }
    for (qid, res) in &quiz.results {
        if !res.score.is_finite() || !(0.0..=1.0).contains(&res.score) {
            return Err(AppError::Validation(format!(
                "Invalid grading score for question \"{qid}\"."
            )));
        }
    }
    Ok(())
}

fn validate_review_card(card: &ReviewCard) -> AppResult<()> {
    if card.id.trim().is_empty() || card.collection_id.trim().is_empty() {
        return Err(AppError::Validation(
            "Review card ID and collection ID must not be empty.".to_string(),
        ));
    }
    if !card.stability.is_finite() || card.stability < 0.0 {
        return Err(AppError::Validation(
            "Review card stability must be a non-negative finite number.".to_string(),
        ));
    }
    if !card.difficulty.is_finite() || !(1.0..=10.0).contains(&card.difficulty) {
        return Err(AppError::Validation(
            "Review card difficulty must be between 1 and 10.".to_string(),
        ));
    }
    Ok(())
}

impl Database {
    pub fn list_collections(&self) -> AppResult<Vec<LearningCollection>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT payload_json FROM collections ORDER BY updated_at DESC",
        )?;
        let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
        let mut items = Vec::new();
        for row in rows {
            let json = row?;
            let col: LearningCollection = serde_json::from_str(&json)?;
            items.push(col);
        }
        items.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
        Ok(items)
    }

    pub fn get_collection(&self, id: &str) -> AppResult<Option<LearningCollection>> {
        let conn = self.lock_conn()?;
        let json: Option<String> = conn
            .query_row(
                "SELECT payload_json FROM collections WHERE id = ?1",
                params![id],
                |row| row.get(0),
            )
            .optional()?;
        match json {
            Some(raw) => Ok(Some(serde_json::from_str(&raw)?)),
            None => Ok(None),
        }
    }

    pub fn save_collection(&self, collection: &LearningCollection) -> AppResult<()> {
        if collection.id.trim().is_empty() || collection.title.trim().is_empty() {
            return Err(AppError::Validation(
                "Collection ID and title must not be empty.".to_string(),
            ));
        }
        let json = serde_json::to_string(collection)?;
        validate_json_size(&json, "Collection")?;
        let conn = self.lock_conn()?;
        conn.execute(
            "INSERT INTO collections (id, updated_at, payload_json)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(id) DO UPDATE SET
               updated_at = excluded.updated_at,
               payload_json = excluded.payload_json",
            params![collection.id, collection.updated_at, json],
        )?;
        Ok(())
    }

    pub fn delete_collection(&self, id: &str) -> AppResult<()> {
        let mut conn = self.lock_conn()?;
        let tx = conn.transaction()?;
        tx.execute("DELETE FROM quizzes WHERE collection_id = ?1", params![id])?;
        tx.execute(
            "DELETE FROM review_cards WHERE collection_id = ?1",
            params![id],
        )?;
        tx.execute(
            "DELETE FROM study_guides WHERE collection_id = ?1",
            params![id],
        )?;
        tx.execute("DELETE FROM collections WHERE id = ?1", params![id])?;
        tx.commit()?;
        Ok(())
    }

    pub fn list_quizzes(&self) -> AppResult<Vec<QuizSession>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT payload_json FROM quizzes ORDER BY updated_at DESC",
        )?;
        let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
        let mut items = Vec::new();
        for row in rows {
            let json = row?;
            let quiz: QuizSession = serde_json::from_str(&json)?;
            items.push(quiz);
        }
        items.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
        Ok(items)
    }

    pub fn list_quizzes_by_collection(
        &self,
        collection_id: &str,
    ) -> AppResult<Vec<QuizSession>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT payload_json FROM quizzes WHERE collection_id = ?1 ORDER BY updated_at DESC",
        )?;
        let rows = stmt.query_map(params![collection_id], |row| row.get::<_, String>(0))?;
        let mut items = Vec::new();
        for row in rows {
            let json = row?;
            let quiz: QuizSession = serde_json::from_str(&json)?;
            items.push(quiz);
        }
        items.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
        Ok(items)
    }

    pub fn get_quiz(&self, id: &str) -> AppResult<Option<QuizSession>> {
        let conn = self.lock_conn()?;
        let json: Option<String> = conn
            .query_row(
                "SELECT payload_json FROM quizzes WHERE id = ?1",
                params![id],
                |row| row.get(0),
            )
            .optional()?;
        match json {
            Some(raw) => Ok(Some(serde_json::from_str(&raw)?)),
            None => Ok(None),
        }
    }

    pub fn save_quiz(&self, quiz: &QuizSession) -> AppResult<()> {
        validate_quiz_session(quiz)?;
        let json = serde_json::to_string(quiz)?;
        validate_json_size(&json, "Quiz session")?;
        let conn = self.lock_conn()?;
        conn.execute(
            "INSERT INTO quizzes (id, collection_id, updated_at, payload_json)
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(id) DO UPDATE SET
               collection_id = excluded.collection_id,
               updated_at = excluded.updated_at,
               payload_json = excluded.payload_json",
            params![quiz.id, quiz.collection_id, quiz.updated_at, json],
        )?;
        Ok(())
    }

    pub fn delete_quiz(&self, id: &str) -> AppResult<()> {
        let conn = self.lock_conn()?;
        conn.execute("DELETE FROM quizzes WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn list_review_cards(&self) -> AppResult<Vec<ReviewCard>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT payload_json FROM review_cards ORDER BY due_at ASC, updated_at DESC",
        )?;
        let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
        let mut items = Vec::new();
        for row in rows {
            let json = row?;
            let card: ReviewCard = serde_json::from_str(&json)?;
            items.push(card);
        }
        Ok(items)
    }

    pub fn list_review_cards_by_collection(
        &self,
        collection_id: &str,
    ) -> AppResult<Vec<ReviewCard>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT payload_json FROM review_cards WHERE collection_id = ?1 ORDER BY due_at ASC, updated_at DESC",
        )?;
        let rows = stmt.query_map(params![collection_id], |row| row.get::<_, String>(0))?;
        let mut items = Vec::new();
        for row in rows {
            let json = row?;
            let card: ReviewCard = serde_json::from_str(&json)?;
            items.push(card);
        }
        Ok(items)
    }

    pub fn list_due_review_cards(&self, now_iso: &str) -> AppResult<Vec<ReviewCard>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT payload_json FROM review_cards WHERE due_at <= ?1 ORDER BY due_at ASC",
        )?;
        let rows = stmt.query_map(params![now_iso], |row| row.get::<_, String>(0))?;
        let mut items = Vec::new();
        for row in rows {
            let json = row?;
            let card: ReviewCard = serde_json::from_str(&json)?;
            items.push(card);
        }
        Ok(items)
    }

    pub fn save_review_card(&self, card: &ReviewCard) -> AppResult<()> {
        validate_review_card(card)?;
        let json = serde_json::to_string(card)?;
        validate_json_size(&json, "Review card")?;
        let conn = self.lock_conn()?;
        conn.execute(
            "INSERT INTO review_cards (id, collection_id, due_at, updated_at, payload_json)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(id) DO UPDATE SET
               collection_id = excluded.collection_id,
               due_at = excluded.due_at,
               updated_at = excluded.updated_at,
               payload_json = excluded.payload_json",
            params![card.id, card.collection_id, card.due_at, card.updated_at, json],
        )?;
        Ok(())
    }

    pub fn save_review_cards_batch(&self, cards: &[ReviewCard]) -> AppResult<()> {
        if cards.len() > MAX_BATCH_CARDS {
            return Err(AppError::Validation(format!(
                "Too many review cards in one batch (maximum {MAX_BATCH_CARDS})."
            )));
        }
        for card in cards {
            validate_review_card(card)?;
        }
        let mut conn = self.lock_conn()?;
        let tx = conn.transaction()?;
        {
            let mut stmt = tx.prepare(
                "INSERT INTO review_cards (id, collection_id, due_at, updated_at, payload_json)
                 VALUES (?1, ?2, ?3, ?4, ?5)
                 ON CONFLICT(id) DO UPDATE SET
                   collection_id = excluded.collection_id,
                   due_at = excluded.due_at,
                   updated_at = excluded.updated_at,
                   payload_json = excluded.payload_json",
            )?;
            for card in cards {
                let json = serde_json::to_string(card)?;
                stmt.execute(params![
                    card.id,
                    card.collection_id,
                    card.due_at,
                    card.updated_at,
                    json
                ])?;
            }
        }
        tx.commit()?;
        Ok(())
    }

    pub fn delete_review_card(&self, id: &str) -> AppResult<()> {
        let conn = self.lock_conn()?;
        conn.execute("DELETE FROM review_cards WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn get_study_guide_by_collection(
        &self,
        collection_id: &str,
    ) -> AppResult<Option<StudyGuide>> {
        let conn = self.lock_conn()?;
        let json: Option<String> = conn
            .query_row(
                "SELECT payload_json FROM study_guides WHERE collection_id = ?1",
                params![collection_id],
                |row| row.get(0),
            )
            .optional()?;
        match json {
            Some(raw) => Ok(Some(serde_json::from_str(&raw)?)),
            None => Ok(None),
        }
    }

    pub fn save_study_guide(&self, guide: &StudyGuide) -> AppResult<()> {
        if guide.id.trim().is_empty() || guide.collection_id.trim().is_empty() {
            return Err(AppError::Validation(
                "Study guide ID and collection ID must not be empty.".to_string(),
            ));
        }
        let json = serde_json::to_string(guide)?;
        validate_json_size(&json, "Study guide")?;
        let conn = self.lock_conn()?;
        conn.execute(
            "INSERT INTO study_guides (id, collection_id, updated_at, payload_json)
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(collection_id) DO UPDATE SET
               id = excluded.id,
               updated_at = excluded.updated_at,
               payload_json = excluded.payload_json",
            params![guide.id, guide.collection_id, guide.updated_at, json],
        )?;
        Ok(())
    }

    pub fn delete_study_guide(&self, id: &str) -> AppResult<()> {
        let conn = self.lock_conn()?;
        conn.execute("DELETE FROM study_guides WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn get_dashboard_stats(&self) -> AppResult<DashboardStats> {
        let quizzes = self.list_quizzes()?;
        let completed_quizzes = quizzes
            .iter()
            .filter(|q| q.status == QuizStatus::Completed)
            .count();
        let in_progress_quizzes = quizzes
            .iter()
            .filter(|q| q.status == QuizStatus::InProgress)
            .count();

        let mut total_answered = 0usize;
        let mut total_score = 0.0f64;
        let mut topic_map: HashMap<String, (f64, usize)> = HashMap::new();

        for quiz in quizzes.iter().filter(|q| q.status == QuizStatus::Completed) {
            for q in &quiz.questions {
                let Some(res) = quiz.results.get(&q.id) else {
                    continue;
                };
                total_answered += 1;
                total_score += res.score;

                let topic_key = if q.topic.is_empty() {
                    "General".to_string()
                } else {
                    q.topic.clone()
                };
                let entry = topic_map.entry(topic_key).or_insert((0.0, 0));
                entry.0 += res.score;
                entry.1 += 1;
            }
        }

        let topic_stats: Vec<TopicStat> = topic_map
            .into_iter()
            .map(|(topic, (score_sum, total))| TopicStat {
                topic,
                correct: (score_sum * 10.0).round() / 10.0,
                total,
                accuracy: ((score_sum / total as f64) * 100.0).round() as i64,
            })
            .collect();

        let mut weak_topics: Vec<TopicStat> = topic_stats
            .iter()
            .filter(|t| t.accuracy < 75)
            .cloned()
            .collect();
        weak_topics.sort_by_key(|t| t.accuracy);

        let mut strong_topics: Vec<TopicStat> = topic_stats
            .iter()
            .filter(|t| t.accuracy >= 75)
            .cloned()
            .collect();
        strong_topics.sort_by_key(|a| std::cmp::Reverse(a.accuracy));

        let overall_accuracy = if total_answered > 0 {
            ((total_score / total_answered as f64) * 100.0).round() as i64
        } else {
            0
        };

        Ok(DashboardStats {
            completed_quizzes,
            in_progress_quizzes,
            total_questions_answered: total_answered,
            overall_accuracy,
            weak_topics,
            strong_topics,
        })
    }

    pub fn export_all_data(&self) -> AppResult<LektioDataExport> {
        let collections = self.list_collections()?;
        let quizzes = self.list_quizzes()?;
        let review_cards = self.list_review_cards()?;
        let study_guides = {
            let conn = self.lock_conn()?;
            let mut stmt = conn.prepare(
                "SELECT payload_json FROM study_guides ORDER BY updated_at DESC",
            )?;
            let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
            let mut items = Vec::new();
            for row in rows {
                let json = row?;
                let guide: StudyGuide = serde_json::from_str(&json)?;
                items.push(guide);
            }
            items
        };

        Ok(LektioDataExport {
            exported_at: Utc::now().to_rfc3339(),
            schema_version: 1,
            app: "Lektio".to_string(),
            ai_transparency_notice: AI_TRANSPARENCY_NOTICE.to_string(),
            collections,
            quizzes: quizzes
                .into_iter()
                .map(|session| ExportedQuizSession {
                    ai_generated: Some(session.generated_by == GeneratedBy::Gemini),
                    session,
                })
                .collect(),
            review_cards,
            study_guides,
        })
    }

    pub fn import_data(
        &self,
        payload: &LektioDataExport,
        strategy: ImportConflictStrategy,
    ) -> AppResult<ImportSummary> {
        if payload.schema_version != 1 {
            return Err(AppError::Validation(
                "Unsupported backup format version.".to_string(),
            ));
        }
        if payload.app != "Lektio" {
            return Err(AppError::Validation(
                "Invalid backup file: expected app \"Lektio\".".to_string(),
            ));
        }
        if payload.collections.len() > MAX_IMPORT_COLLECTIONS
            || payload.quizzes.len() > MAX_IMPORT_QUIZZES
            || payload.review_cards.len() > MAX_IMPORT_CARDS
            || payload.study_guides.len() > MAX_IMPORT_GUIDES
        {
            return Err(AppError::Validation(
                "Backup file exceeds maximum allowed item counts.".to_string(),
            ));
        }
        let approx_bytes = serde_json::to_vec(payload)?.len();
        if approx_bytes > MAX_BACKUP_BYTES {
            return Err(AppError::Validation(
                "Backup file exceeds the 25 MB limit.".to_string(),
            ));
        }
        for col in &payload.collections {
            if col.id.trim().is_empty() || col.title.trim().is_empty() {
                return Err(AppError::Validation(
                    "Backup contains a collection with missing ID or title.".to_string(),
                ));
            }
        }
        for q in &payload.quizzes {
            validate_quiz_session(&q.session)?;
        }
        for card in &payload.review_cards {
            validate_review_card(card)?;
        }
        for guide in &payload.study_guides {
            if guide.id.trim().is_empty() || guide.collection_id.trim().is_empty() {
                return Err(AppError::Validation(
                    "Backup contains a study guide with missing ID or collection ID.".to_string(),
                ));
            }
        }

        let mut conn = self.lock_conn()?;
        let tx = conn.transaction()?;

        let mut seen_col_ids: HashSet<String> = {
            let mut stmt = tx.prepare("SELECT id FROM collections")?;
            let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
            rows.collect::<Result<HashSet<_>, _>>()?
        };

        let mut seen_quiz_ids: HashSet<String> = {
            let mut stmt = tx.prepare("SELECT id FROM quizzes")?;
            let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
            rows.collect::<Result<HashSet<_>, _>>()?
        };

        let mut seen_card_ids: HashSet<String> = {
            let mut stmt = tx.prepare("SELECT id FROM review_cards")?;
            let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
            rows.collect::<Result<HashSet<_>, _>>()?
        };

        let mut seen_guide_col_ids: HashSet<String> = {
            let mut stmt = tx.prepare("SELECT collection_id FROM study_guides")?;
            let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
            rows.collect::<Result<HashSet<_>, _>>()?
        };

        let mut seen_guide_ids: HashSet<String> = {
            let mut stmt = tx.prepare("SELECT id FROM study_guides")?;
            let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
            rows.collect::<Result<HashSet<_>, _>>()?
        };

        let mut collections_to_put = Vec::new();
        let mut quizzes_to_put = Vec::new();
        let mut cards_to_put = Vec::new();
        let mut guides_to_put = Vec::new();
        let mut remapped_col_ids: HashMap<String, String> = HashMap::new();

        let mut collections_added = 0usize;
        let mut collections_replaced = 0usize;
        let mut collections_skipped = 0usize;
        let mut quizzes_added = 0usize;
        let mut quizzes_replaced = 0usize;
        let mut quizzes_skipped = 0usize;

        for col in &payload.collections {
            let exists = seen_col_ids.contains(&col.id);
            if !exists {
                collections_to_put.push(col.clone());
                seen_col_ids.insert(col.id.clone());
                collections_added += 1;
            } else {
                match strategy {
                    ImportConflictStrategy::Skip => {
                        collections_skipped += 1;
                    }
                    ImportConflictStrategy::Replace => {
                        collections_to_put.push(col.clone());
                        collections_replaced += 1;
                    }
                    ImportConflictStrategy::Copy => {
                        let next_id = Uuid::new_v4().to_string();
                        remapped_col_ids.insert(col.id.clone(), next_id.clone());
                        let mut copied = col.clone();
                        copied.id = next_id.clone();
                        collections_to_put.push(copied);
                        seen_col_ids.insert(next_id);
                        collections_added += 1;
                    }
                }
            }
        }

        for exported_quiz in &payload.quizzes {
            let clean_quiz = &exported_quiz.session;
            let exists = seen_quiz_ids.contains(&clean_quiz.id);

            match strategy {
                ImportConflictStrategy::Skip => {
                    if exists {
                        quizzes_skipped += 1;
                    } else {
                        quizzes_to_put.push(clean_quiz.clone());
                        seen_quiz_ids.insert(clean_quiz.id.clone());
                        quizzes_added += 1;
                    }
                }
                ImportConflictStrategy::Replace => {
                    quizzes_to_put.push(clean_quiz.clone());
                    if exists {
                        quizzes_replaced += 1;
                    } else {
                        seen_quiz_ids.insert(clean_quiz.id.clone());
                        quizzes_added += 1;
                    }
                }
                ImportConflictStrategy::Copy => {
                    let mapped_col_id = remapped_col_ids
                        .get(&clean_quiz.collection_id)
                        .cloned()
                        .unwrap_or_else(|| clean_quiz.collection_id.clone());
                    let next_quiz_id = if exists {
                        Uuid::new_v4().to_string()
                    } else {
                        clean_quiz.id.clone()
                    };
                    let mut copied = clean_quiz.clone();
                    copied.id = next_quiz_id.clone();
                    copied.collection_id = mapped_col_id;
                    quizzes_to_put.push(copied);
                    seen_quiz_ids.insert(next_quiz_id);
                    quizzes_added += 1;
                }
            }
        }

        for card in &payload.review_cards {
            let exists = seen_card_ids.contains(&card.id);
            match strategy {
                ImportConflictStrategy::Skip => {
                    if !exists {
                        cards_to_put.push(card.clone());
                        seen_card_ids.insert(card.id.clone());
                    }
                }
                ImportConflictStrategy::Replace => {
                    cards_to_put.push(card.clone());
                    seen_card_ids.insert(card.id.clone());
                }
                ImportConflictStrategy::Copy => {
                    let mapped_col_id = remapped_col_ids
                        .get(&card.collection_id)
                        .cloned()
                        .unwrap_or_else(|| card.collection_id.clone());
                    let next_card_id = if exists {
                        Uuid::new_v4().to_string()
                    } else {
                        card.id.clone()
                    };
                    let mut copied = card.clone();
                    copied.id = next_card_id.clone();
                    copied.collection_id = mapped_col_id;
                    cards_to_put.push(copied);
                    seen_card_ids.insert(next_card_id);
                }
            }
        }

        for guide in &payload.study_guides {
            match strategy {
                ImportConflictStrategy::Skip => {
                    if !seen_guide_col_ids.contains(&guide.collection_id)
                        && !seen_guide_ids.contains(&guide.id)
                    {
                        guides_to_put.push(guide.clone());
                        seen_guide_col_ids.insert(guide.collection_id.clone());
                        seen_guide_ids.insert(guide.id.clone());
                    }
                }
                ImportConflictStrategy::Replace => {
                    guides_to_put.push(guide.clone());
                    seen_guide_col_ids.insert(guide.collection_id.clone());
                    seen_guide_ids.insert(guide.id.clone());
                }
                ImportConflictStrategy::Copy => {
                    let mapped_col_id = remapped_col_ids
                        .get(&guide.collection_id)
                        .cloned()
                        .unwrap_or_else(|| guide.collection_id.clone());
                    // Never overwrite an existing study guide when its collection was not remapped.
                    if seen_guide_col_ids.contains(&mapped_col_id) {
                        continue;
                    }
                    let next_guide_id = if seen_guide_ids.contains(&guide.id) {
                        Uuid::new_v4().to_string()
                    } else {
                        guide.id.clone()
                    };
                    let mut copied = guide.clone();
                    copied.id = next_guide_id.clone();
                    copied.collection_id = mapped_col_id.clone();
                    guides_to_put.push(copied);
                    seen_guide_col_ids.insert(mapped_col_id);
                    seen_guide_ids.insert(next_guide_id);
                }
            }
        }

        {
            let mut stmt = tx.prepare(
                "INSERT INTO collections (id, updated_at, payload_json)
                 VALUES (?1, ?2, ?3)
                 ON CONFLICT(id) DO UPDATE SET
                   updated_at = excluded.updated_at,
                   payload_json = excluded.payload_json",
            )?;
            for col in &collections_to_put {
                let json = serde_json::to_string(col)?;
                stmt.execute(params![col.id, col.updated_at, json])?;
            }
        }

        {
            let mut stmt = tx.prepare(
                "INSERT INTO quizzes (id, collection_id, updated_at, payload_json)
                 VALUES (?1, ?2, ?3, ?4)
                 ON CONFLICT(id) DO UPDATE SET
                   collection_id = excluded.collection_id,
                   updated_at = excluded.updated_at,
                   payload_json = excluded.payload_json",
            )?;
            for quiz in &quizzes_to_put {
                let json = serde_json::to_string(quiz)?;
                stmt.execute(params![
                    quiz.id,
                    quiz.collection_id,
                    quiz.updated_at,
                    json
                ])?;
            }
        }

        {
            let mut stmt = tx.prepare(
                "INSERT INTO review_cards (id, collection_id, due_at, updated_at, payload_json)
                 VALUES (?1, ?2, ?3, ?4, ?5)
                 ON CONFLICT(id) DO UPDATE SET
                   collection_id = excluded.collection_id,
                   due_at = excluded.due_at,
                   updated_at = excluded.updated_at,
                   payload_json = excluded.payload_json",
            )?;
            for card in &cards_to_put {
                let json = serde_json::to_string(card)?;
                stmt.execute(params![
                    card.id,
                    card.collection_id,
                    card.due_at,
                    card.updated_at,
                    json
                ])?;
            }
        }

        {
            let mut stmt = tx.prepare(
                "INSERT INTO study_guides (id, collection_id, updated_at, payload_json)
                 VALUES (?1, ?2, ?3, ?4)
                 ON CONFLICT(collection_id) DO UPDATE SET
                   id = excluded.id,
                   updated_at = excluded.updated_at,
                   payload_json = excluded.payload_json",
            )?;
            for guide in &guides_to_put {
                let json = serde_json::to_string(guide)?;
                stmt.execute(params![
                    guide.id,
                    guide.collection_id,
                    guide.updated_at,
                    json
                ])?;
            }
        }

        tx.commit()?;

        Ok(ImportSummary {
            collections_added,
            collections_replaced,
            collections_skipped,
            quizzes_added,
            quizzes_replaced,
            quizzes_skipped,
        })
    }

    pub fn clear_all_data(&self) -> AppResult<()> {
        let mut conn = self.lock_conn()?;
        let tx = conn.transaction()?;
        tx.execute("DELETE FROM quizzes", [])?;
        tx.execute("DELETE FROM review_cards", [])?;
        tx.execute("DELETE FROM study_guides", [])?;
        tx.execute("DELETE FROM collections", [])?;
        tx.execute("DELETE FROM app_settings", [])?;
        tx.commit()?;
        conn.execute_batch("PRAGMA secure_delete = ON; PRAGMA wal_checkpoint(TRUNCATE); VACUUM;")?;
        Ok(())
    }

    pub fn get_setting(&self, key: &str) -> AppResult<Option<String>> {
        let conn = self.lock_conn()?;
        let val = conn
            .query_row(
                "SELECT value FROM app_settings WHERE key = ?1",
                params![key],
                |row| row.get(0),
            )
            .optional()?;
        Ok(val)
    }

    pub fn set_setting(&self, key: &str, value: &str) -> AppResult<()> {
        let conn = self.lock_conn()?;
        conn.execute(
            "INSERT INTO app_settings (key, value)
             VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![key, value],
        )?;
        Ok(())
    }

    pub fn delete_setting(&self, key: &str) -> AppResult<()> {
        let conn = self.lock_conn()?;
        conn.execute("DELETE FROM app_settings WHERE key = ?1", params![key])?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::quiz::{
        CognitiveLevel, Difficulty, EvaluatedBy, GradingResult, GradingStatus, QuestionType,
        QuizDifficultyConfig, QuizMode, QuizQuestion, SourceReference,
    };

    fn sample_collection(id: &str, updated_at: &str) -> LearningCollection {
        LearningCollection {
            id: id.to_string(),
            title: format!("Collection {id}"),
            description: None,
            study_prompt: Some("Biology basics".to_string()),
            teacher_notes: None,
            created_at: "2026-01-01T00:00:00Z".to_string(),
            updated_at: updated_at.to_string(),
            documents: vec![],
            topics: vec!["Glycolysis".to_string()],
            is_demo: Some(true),
            exam_date: None,
            target_grade: None,
        }
    }

    fn sample_quiz(
        id: &str,
        col_id: &str,
        status: QuizStatus,
        score: f64,
        topic: &str,
    ) -> QuizSession {
        let q_id = format!("q-{id}");
        let mut results = HashMap::new();
        if status == QuizStatus::Completed {
            results.insert(
                q_id.clone(),
                GradingResult {
                    status: if score >= 0.99 {
                        GradingStatus::Correct
                    } else {
                        GradingStatus::Incorrect
                    },
                    score,
                    feedback: "Ok".to_string(),
                    misconception: None,
                    criteria_results: None,
                    evaluated_by: EvaluatedBy::Deterministic,
                    overridden_by_user: None,
                },
            );
        }

        QuizSession {
            id: id.to_string(),
            collection_id: col_id.to_string(),
            collection_title: "Collection".to_string(),
            title: format!("Quiz {id}"),
            created_at: "2026-01-01T00:00:00Z".to_string(),
            updated_at: "2026-01-02T00:00:00Z".to_string(),
            completed_at: None,
            status,
            mode: QuizMode::Practice,
            language: "en".to_string(),
            difficulty: QuizDifficultyConfig::Mixed,
            generated_by: GeneratedBy::Demo,
            model: Some("demo-mode".to_string()),
            insufficient_material_note: None,
            context_truncated: None,
            included_words: None,
            total_words: None,
            source_document_ids: vec![],
            study_prompt: None,
            teacher_notes: None,
            focus_topics: vec![topic.to_string()],
            questions: vec![QuizQuestion {
                id: q_id,
                question: "What is ATP?".to_string(),
                question_type: QuestionType::SingleChoice,
                difficulty: Difficulty::Easy,
                cognitive_level: CognitiveLevel::Factual,
                topic: topic.to_string(),
                options: vec!["Energy carrier".to_string(), "Lipid".to_string()],
                correct_answer: vec!["Energy carrier".to_string()],
                acceptable_alternatives: vec![],
                grading_criteria: vec![],
                partial_credit_guidance: String::new(),
                matching_pairs: vec![],
                ordering_items: vec![],
                explanation: "ATP stores chemical energy.".to_string(),
                misconception_note: String::new(),
                hints: vec![],
                source: SourceReference {
                    filename: "notes.md".to_string(),
                    page: Some(1),
                    section: None,
                    excerpt: None,
                },
                shuffled_matching_right: None,
                shuffled_ordering_items: None,
            }],
            current_index: 0,
            answers: HashMap::new(),
            results,
            elapsed_seconds: 30,
            time_limit_seconds: None,
        }
    }

    #[test]
    fn crud_and_cascade_delete_work() {
        let db = Database::open_in_memory().expect("open in-memory db");
        let c1 = sample_collection("col-1", "2026-01-01T00:00:00Z");
        let c2 = sample_collection("col-2", "2026-01-03T00:00:00Z");
        db.save_collection(&c1).expect("save c1");
        db.save_collection(&c2).expect("save c2");

        let cols = db.list_collections().expect("list collections");
        assert_eq!(cols.len(), 2);
        assert_eq!(cols[0].id, "col-2");

        let q1 = sample_quiz("q-1", "col-1", QuizStatus::Completed, 1.0, "ATP");
        db.save_quiz(&q1).expect("save q1");
        assert_eq!(
            db.list_quizzes_by_collection("col-1")
                .expect("by col")
                .len(),
            1
        );

        db.delete_collection("col-1").expect("delete col-1");
        assert!(db.get_collection("col-1").expect("get").is_none());
        assert!(db.get_quiz("q-1").expect("get quiz").is_none());
    }

    #[test]
    fn dashboard_stats_computes_weak_and_strong_topics() {
        let db = Database::open_in_memory().expect("open db");
        db.save_collection(&sample_collection("col-1", "2026-01-01T00:00:00Z"))
            .expect("save col");
        db.save_quiz(&sample_quiz(
            "q-1",
            "col-1",
            QuizStatus::Completed,
            1.0,
            "Glycolysis",
        ))
        .expect("save q1");
        db.save_quiz(&sample_quiz(
            "q-2",
            "col-1",
            QuizStatus::Completed,
            0.0,
            "Krebs Cycle",
        ))
        .expect("save q2");
        db.save_quiz(&sample_quiz(
            "q-3",
            "col-1",
            QuizStatus::InProgress,
            0.0,
            "ETC",
        ))
        .expect("save q3");

        let stats = db.get_dashboard_stats().expect("stats");
        assert_eq!(stats.completed_quizzes, 2);
        assert_eq!(stats.in_progress_quizzes, 1);
        assert_eq!(stats.total_questions_answered, 2);
        assert_eq!(stats.overall_accuracy, 50);
        assert_eq!(stats.strong_topics.len(), 1);
        assert_eq!(stats.strong_topics[0].topic, "Glycolysis");
        assert_eq!(stats.weak_topics.len(), 1);
        assert_eq!(stats.weak_topics[0].topic, "Krebs Cycle");
    }

    #[test]
    fn backup_export_and_import_strategies_preserve_web_compatibility() {
        let db = Database::open_in_memory().expect("open db");
        db.save_collection(&sample_collection("col-1", "2026-01-01T00:00:00Z"))
            .expect("save col");
        db.save_quiz(&sample_quiz(
            "quiz-1",
            "col-1",
            QuizStatus::Completed,
            1.0,
            "ATP",
        ))
        .expect("save quiz");

        let exported = db.export_all_data().expect("export");
        assert_eq!(exported.schema_version, 1);
        assert_eq!(exported.app, "Lektio");
        assert_eq!(exported.quizzes[0].ai_generated, Some(false));

        // Skip strategy leaves existing items untouched
        let skip_summary = db
            .import_data(&exported, ImportConflictStrategy::Skip)
            .expect("skip import");
        assert_eq!(skip_summary.collections_skipped, 1);
        assert_eq!(skip_summary.quizzes_skipped, 1);

        // Copy strategy remaps conflicting collectionId and generates new quiz id
        let copy_summary = db
            .import_data(&exported, ImportConflictStrategy::Copy)
            .expect("copy import");
        assert_eq!(copy_summary.collections_added, 1);
        assert_eq!(copy_summary.quizzes_added, 1);
        let all_cols = db.list_collections().expect("list cols");
        let all_quizzes = db.list_quizzes().expect("list quizzes");
        assert_eq!(all_cols.len(), 2);
        assert_eq!(all_quizzes.len(), 2);
        let copied_quiz = all_quizzes.iter().find(|q| q.id != "quiz-1").expect("copied");
        assert_ne!(copied_quiz.collection_id, "col-1");

        // Replace strategy updates matching items
        let replace_summary = db
            .import_data(&exported, ImportConflictStrategy::Replace)
            .expect("replace import");
        assert_eq!(replace_summary.collections_replaced, 1);
        assert_eq!(replace_summary.quizzes_replaced, 1);

        // Reject unsupported schema version
        let mut bad = exported.clone();
        bad.schema_version = 2;
        assert!(db.import_data(&bad, ImportConflictStrategy::Skip).is_err());
    }

    #[test]
    fn skipped_grading_status_persists_and_counts_in_stats() {
        let db = Database::open_in_memory().expect("open db");
        db.save_collection(&sample_collection("col-1", "2026-01-01T00:00:00Z"))
            .expect("save col");

        let mut quiz = sample_quiz("q-skip", "col-1", QuizStatus::Completed, 0.0, "Membranes");
        let q_id = quiz.questions[0].id.clone();
        quiz.results.insert(
            q_id.clone(),
            GradingResult {
                status: GradingStatus::Skipped,
                score: 0.0,
                feedback: String::new(),
                misconception: None,
                criteria_results: None,
                evaluated_by: EvaluatedBy::Deterministic,
                overridden_by_user: None,
            },
        );
        db.save_quiz(&quiz).expect("save skipped quiz");

        let loaded = db.get_quiz("q-skip").expect("get quiz").expect("quiz exists");
        assert_eq!(loaded.results[&q_id].status, GradingStatus::Skipped);

        let stats = db.get_dashboard_stats().expect("stats");
        assert_eq!(stats.completed_quizzes, 1);
        assert_eq!(stats.total_questions_answered, 1);
        assert_eq!(stats.overall_accuracy, 0);
        assert_eq!(stats.weak_topics.len(), 1);
        assert_eq!(stats.weak_topics[0].topic, "Membranes");
    }

    #[test]
    fn mastery_crud_and_cascade_delete_work() {
        use crate::models::mastery::{CardState, GlossaryItem, StudyGuideSection};

        let db = Database::open_in_memory().expect("open db");
        db.save_collection(&sample_collection("col-1", "2026-01-01T00:00:00Z"))
            .expect("save col-1");
        db.save_collection(&sample_collection("col-2", "2026-01-02T00:00:00Z"))
            .expect("save col-2");

        let card_due = ReviewCard {
            id: "card-1".to_string(),
            collection_id: "col-1".to_string(),
            topic: "ATP".to_string(),
            front: "What is ATP?".to_string(),
            back: "Energy currency of the cell".to_string(),
            source: None,
            source_question_id: Some("q-1".to_string()),
            stability: 1.0,
            difficulty: 5.0,
            reps: 1,
            lapses: 0,
            state: CardState::Learning,
            due_at: "2026-01-01T12:00:00Z".to_string(),
            last_reviewed_at: None,
            created_at: "2026-01-01T00:00:00Z".to_string(),
            updated_at: "2026-01-01T00:00:00Z".to_string(),
        };
        let card_future = ReviewCard {
            id: "card-2".to_string(),
            collection_id: "col-2".to_string(),
            topic: "DNA".to_string(),
            front: "What is DNA?".to_string(),
            back: "Genetic blueprint".to_string(),
            source: None,
            source_question_id: None,
            stability: 10.0,
            difficulty: 3.0,
            reps: 3,
            lapses: 0,
            state: CardState::Review,
            due_at: "2026-12-31T00:00:00Z".to_string(),
            last_reviewed_at: Some("2026-01-02T00:00:00Z".to_string()),
            created_at: "2026-01-01T00:00:00Z".to_string(),
            updated_at: "2026-01-02T00:00:00Z".to_string(),
        };

        db.save_review_cards_batch(&[card_due.clone(), card_future])
            .expect("save batch");
        assert_eq!(db.list_review_cards().expect("list all").len(), 2);
        assert_eq!(
            db.list_review_cards_by_collection("col-1")
                .expect("by col")
                .len(),
            1
        );
        let due = db
            .list_due_review_cards("2026-06-01T00:00:00Z")
            .expect("due cards");
        assert_eq!(due.len(), 1);
        assert_eq!(due[0].id, "card-1");

        let guide = StudyGuide {
            id: "guide-1".to_string(),
            collection_id: "col-1".to_string(),
            title: "Bio Guide".to_string(),
            language: "en".to_string(),
            generated_by: GeneratedBy::Demo,
            model: None,
            executive_summary: "Summary".to_string(),
            sections: vec![StudyGuideSection {
                heading: "Energy".to_string(),
                key_points: vec!["ATP carries energy".to_string()],
                formulas_or_rules: vec![],
                common_pitfalls: vec![],
                source: None,
            }],
            quick_glossary: vec![GlossaryItem {
                term: "ATP".to_string(),
                definition: "Adenosine triphosphate".to_string(),
            }],
            created_at: "2026-01-01T00:00:00Z".to_string(),
            updated_at: "2026-01-01T00:00:00Z".to_string(),
        };
        db.save_study_guide(&guide).expect("save guide");
        assert!(db
            .get_study_guide_by_collection("col-1")
            .expect("get guide")
            .is_some());

        // Delete col-1 cascades to its review cards and study guide
        db.delete_collection("col-1").expect("delete col-1");
        assert_eq!(
            db.list_review_cards_by_collection("col-1")
                .expect("col-1 cards")
                .len(),
            0
        );
        assert!(db
            .get_study_guide_by_collection("col-1")
            .expect("col-1 guide")
            .is_none());
        assert_eq!(db.list_review_cards().expect("remaining").len(), 1);

        // Individual delete and clear_all_data
        db.delete_review_card("card-2").expect("delete card-2");
        assert_eq!(db.list_review_cards().expect("empty").len(), 0);
        db.save_review_card(&card_due).expect("re-save card");
        db.save_study_guide(&guide).expect("re-save guide");
        db.clear_all_data().expect("clear all");
        assert_eq!(db.list_review_cards().expect("cleared cards").len(), 0);
        assert!(db
            .get_study_guide_by_collection("col-1")
            .expect("cleared guide")
            .is_none());
    }

    #[test]
    fn backup_v1_backward_compat_and_mastery_copy_remapping() {
        use crate::models::mastery::CardState;

        let db = Database::open_in_memory().expect("open db");

        // Legacy v1 backup JSON without reviewCards / studyGuides
        let legacy_json = r#"{
            "exportedAt": "2026-01-01T00:00:00Z",
            "schemaVersion": 1,
            "app": "Lektio",
            "collections": [{
                "id": "col-legacy",
                "title": "Legacy",
                "createdAt": "2026-01-01T00:00:00Z",
                "updatedAt": "2026-01-01T00:00:00Z",
                "documents": [],
                "topics": []
            }],
            "quizzes": []
        }"#;
        let legacy: LektioDataExport = serde_json::from_str(legacy_json).expect("parse legacy v1");
        assert!(legacy.review_cards.is_empty());
        assert!(legacy.study_guides.is_empty());
        db.import_data(&legacy, ImportConflictStrategy::Skip)
            .expect("import legacy v1");
        assert!(db.get_collection("col-legacy").expect("get").is_some());

        // Add review card and study guide to col-legacy
        db.save_review_card(&ReviewCard {
            id: "c1".to_string(),
            collection_id: "col-legacy".to_string(),
            topic: "Topic".to_string(),
            front: "Front".to_string(),
            back: "Back".to_string(),
            source: None,
            source_question_id: None,
            stability: 1.0,
            difficulty: 5.0,
            reps: 0,
            lapses: 0,
            state: CardState::New,
            due_at: "2026-01-01T00:00:00Z".to_string(),
            last_reviewed_at: None,
            created_at: "2026-01-01T00:00:00Z".to_string(),
            updated_at: "2026-01-01T00:00:00Z".to_string(),
        })
        .expect("save card");
        db.save_study_guide(&StudyGuide {
            id: "g1".to_string(),
            collection_id: "col-legacy".to_string(),
            title: "Guide".to_string(),
            language: "en".to_string(),
            generated_by: GeneratedBy::Gemini,
            model: Some("gemini-test".to_string()),
            executive_summary: "Exec".to_string(),
            sections: vec![],
            quick_glossary: vec![],
            created_at: "2026-01-01T00:00:00Z".to_string(),
            updated_at: "2026-01-01T00:00:00Z".to_string(),
        })
        .expect("save guide");

        let exported = db.export_all_data().expect("export");
        assert_eq!(exported.review_cards.len(), 1);
        assert_eq!(exported.study_guides.len(), 1);

        // Copy strategy remaps collection_id on cards and guides
        db.import_data(&exported, ImportConflictStrategy::Copy)
            .expect("copy import");
        let cards = db.list_review_cards().expect("list cards");
        assert_eq!(cards.len(), 2);
        let copied_card = cards.iter().find(|c| c.id != "c1").expect("copied card");
        assert_ne!(copied_card.collection_id, "col-legacy");
        let copied_guide = db
            .get_study_guide_by_collection(&copied_card.collection_id)
            .expect("get copied guide")
            .expect("copied guide exists");
        assert_ne!(copied_guide.id, "g1");

        // Replace strategy updates without duplicating
        db.import_data(&exported, ImportConflictStrategy::Replace)
            .expect("replace import");
        assert_eq!(db.list_review_cards().expect("cards after replace").len(), 2);
    }

    #[test]
    fn clear_all_data_scrubs_plaintext_from_disk_and_settings() {
        let dir = tempfile::tempdir().expect("tempdir");
        let db_path = dir.path().join("lektio.sqlite3");
        let db = Database::open(&db_path).expect("open db");

        let sentinel = "SENSITIVE_STUDY_NOTE_SENTINEL_9f8e7d6c5b4a";
        let mut col = sample_collection("col-secret", "2026-01-01T00:00:00Z");
        col.teacher_notes = Some(sentinel.to_string());
        db.save_collection(&col).expect("save col");
        db.set_setting("selected_model", "gemini-3.5-flash-lite")
            .expect("save setting");

        db.clear_all_data().expect("clear all");
        assert_eq!(db.get_setting("selected_model").expect("get setting"), None);

        let raw_db = std::fs::read(&db_path).expect("read db file");
        assert!(!raw_db.windows(sentinel.len()).any(|w| w == sentinel.as_bytes()));
        let wal_path = dir.path().join("lektio.sqlite3-wal");
        if wal_path.exists() {
            let raw_wal = std::fs::read(&wal_path).expect("read wal file");
            assert!(!raw_wal.windows(sentinel.len()).any(|w| w == sentinel.as_bytes()));
        }
    }

    #[test]
    fn import_copy_does_not_overwrite_existing_study_guide_without_collection() {
        let db = Database::open_in_memory().expect("open db");
        let col = sample_collection("col-existing", "2026-01-01T00:00:00Z");
        db.save_collection(&col).expect("save col");

        let original = StudyGuide {
            id: "guide-orig".to_string(),
            collection_id: "col-existing".to_string(),
            title: "Original Guide".to_string(),
            language: "en".to_string(),
            generated_by: GeneratedBy::Demo,
            model: None,
            executive_summary: "KEEP_ME".to_string(),
            sections: vec![],
            quick_glossary: vec![],
            created_at: "2026-01-01T00:00:00Z".to_string(),
            updated_at: "2026-01-01T00:00:00Z".to_string(),
        };
        db.save_study_guide(&original).expect("save orig guide");

        let incoming = LektioDataExport {
            exported_at: "2026-01-02T00:00:00Z".to_string(),
            schema_version: 1,
            app: "Lektio".to_string(),
            ai_transparency_notice: String::new(),
            collections: vec![],
            quizzes: vec![],
            review_cards: vec![],
            study_guides: vec![StudyGuide {
                id: "guide-evil".to_string(),
                collection_id: "col-existing".to_string(),
                title: "Overwritten".to_string(),
                language: "en".to_string(),
                generated_by: GeneratedBy::Demo,
                model: None,
                executive_summary: "OVERWRITTEN".to_string(),
                sections: vec![],
                quick_glossary: vec![],
                created_at: "2026-01-02T00:00:00Z".to_string(),
                updated_at: "2026-01-02T00:00:00Z".to_string(),
            }],
        };

        db.import_data(&incoming, ImportConflictStrategy::Copy)
            .expect("copy import");
        let kept = db
            .get_study_guide_by_collection("col-existing")
            .expect("get")
            .expect("exists");
        assert_eq!(kept.id, "guide-orig");
        assert_eq!(kept.executive_summary, "KEEP_ME");
    }

    #[test]
    fn import_and_save_reject_out_of_range_scores() {
        let db = Database::open_in_memory().expect("open db");
        let mut bad_quiz = sample_quiz("q-bad", "col-1", QuizStatus::Completed, 2.5, "Math");
        assert!(db.save_quiz(&bad_quiz).is_err());

        bad_quiz.results.values_mut().for_each(|r| r.score = f64::NAN);
        assert!(db.save_quiz(&bad_quiz).is_err());
    }
}
