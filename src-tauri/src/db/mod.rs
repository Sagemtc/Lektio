pub mod repository;

use std::path::Path;
use std::sync::Mutex;
use rusqlite::Connection;
use crate::error::{AppError, AppResult};

pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    #[cfg(unix)]
    fn restrict_file_mode(path: &Path, mode: u32) {
        use std::os::unix::fs::PermissionsExt;
        if path.exists() {
            if let Err(e) = std::fs::set_permissions(path, std::fs::Permissions::from_mode(mode)) {
                eprintln!("Warning: could not set permissions on {}: {e}", path.display());
            }
        }
    }

    pub fn open(db_path: &Path) -> AppResult<Self> {
        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent)?;
            #[cfg(unix)]
            {
                Self::restrict_file_mode(parent, 0o700);
            }
        }
        let conn = Connection::open(db_path)?;
        let db = Self {
            conn: Mutex::new(conn),
        };
        db.init_schema()?;
        #[cfg(unix)]
        {
            Self::restrict_file_mode(db_path, 0o600);
            let db_str = db_path.to_string_lossy();
            Self::restrict_file_mode(Path::new(&format!("{db_str}-wal")), 0o600);
            Self::restrict_file_mode(Path::new(&format!("{db_str}-shm")), 0o600);
        }
        Ok(db)
    }

    #[cfg(test)]
    pub fn open_in_memory() -> AppResult<Self> {
        let conn = Connection::open_in_memory()?;
        let db = Self {
            conn: Mutex::new(conn),
        };
        db.init_schema()?;
        Ok(db)
    }

    fn lock_conn(&self) -> AppResult<std::sync::MutexGuard<'_, Connection>> {
        self.conn
            .lock()
            .map_err(|_| AppError::Database("Database mutex poisoned".to_string()))
    }

    fn init_schema(&self) -> AppResult<()> {
        let conn = self.lock_conn()?;
        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            PRAGMA foreign_keys = ON;
            PRAGMA secure_delete = ON;

            CREATE TABLE IF NOT EXISTS collections (
                id TEXT PRIMARY KEY,
                updated_at TEXT NOT NULL,
                payload_json TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_collections_updated_at
                ON collections(updated_at DESC);

            CREATE TABLE IF NOT EXISTS quizzes (
                id TEXT PRIMARY KEY,
                collection_id TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                payload_json TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_quizzes_collection_id
                ON quizzes(collection_id);
            CREATE INDEX IF NOT EXISTS idx_quizzes_updated_at
                ON quizzes(updated_at DESC);

            CREATE TABLE IF NOT EXISTS app_settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS review_cards (
                id TEXT PRIMARY KEY,
                collection_id TEXT NOT NULL,
                due_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                payload_json TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_review_cards_collection_id
                ON review_cards(collection_id);
            CREATE INDEX IF NOT EXISTS idx_review_cards_due_at
                ON review_cards(due_at);

            CREATE TABLE IF NOT EXISTS study_guides (
                id TEXT PRIMARY KEY,
                collection_id TEXT NOT NULL UNIQUE,
                updated_at TEXT NOT NULL,
                payload_json TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_study_guides_collection_id
                ON study_guides(collection_id);
            ",
        )?;
        let user_version: i64 = conn.query_row("PRAGMA user_version;", [], |row| row.get(0))?;
        if user_version == 0 {
            conn.execute_batch("PRAGMA user_version = 1;")?;
        }
        Ok(())
    }
}
