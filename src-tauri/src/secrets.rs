use std::sync::Mutex;
use zeroize::Zeroizing;
use crate::error::{AppError, AppResult};

const SERVICE_NAME: &str = "com.lektio.desktop";
const ACCOUNT_NAME: &str = "gemini_api_key";

pub trait SecretStore: Send + Sync {
    fn get_api_key(&self) -> AppResult<Option<Zeroizing<String>>>;
    fn set_api_key(&self, api_key: &str) -> AppResult<()>;
    fn delete_api_key(&self) -> AppResult<()>;
}

pub struct OsKeyringStore;

impl SecretStore for OsKeyringStore {
    fn get_api_key(&self) -> AppResult<Option<Zeroizing<String>>> {
        let entry = keyring::Entry::new(SERVICE_NAME, ACCOUNT_NAME)
            .map_err(|e| AppError::SecretStore(format!("Failed to access OS credential store: {e}")))?;
        match entry.get_password() {
            Ok(secret) => {
                let secret = Zeroizing::new(secret);
                let trimmed = secret.trim();
                if trimmed.is_empty() {
                    Ok(None)
                } else {
                    Ok(Some(Zeroizing::new(trimmed.to_string())))
                }
            }
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(AppError::SecretStore(format!(
                "Could not read Gemini API key from OS credential store: {e}"
            ))),
        }
    }

    fn set_api_key(&self, api_key: &str) -> AppResult<()> {
        let entry = keyring::Entry::new(SERVICE_NAME, ACCOUNT_NAME)
            .map_err(|e| AppError::SecretStore(format!("Failed to access OS credential store: {e}")))?;
        entry.set_password(api_key.trim()).map_err(|e| {
            AppError::SecretStore(format!(
                "Could not store Gemini API key in OS credential store: {e}"
            ))
        })?;
        Ok(())
    }

    fn delete_api_key(&self) -> AppResult<()> {
        let entry = keyring::Entry::new(SERVICE_NAME, ACCOUNT_NAME)
            .map_err(|e| AppError::SecretStore(format!("Failed to access OS credential store: {e}")))?;
        match entry.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(AppError::SecretStore(format!(
                "Could not remove Gemini API key from OS credential store: {e}"
            ))),
        }
    }
}

#[derive(Default)]
pub struct InMemorySecretStore {
    key: Mutex<Option<Zeroizing<String>>>,
}

impl SecretStore for InMemorySecretStore {
    fn get_api_key(&self) -> AppResult<Option<Zeroizing<String>>> {
        let guard = self
            .key
            .lock()
            .map_err(|_| AppError::SecretStore("Secret store mutex poisoned".to_string()))?;
        Ok(guard.clone())
    }

    fn set_api_key(&self, api_key: &str) -> AppResult<()> {
        let mut guard = self
            .key
            .lock()
            .map_err(|_| AppError::SecretStore("Secret store mutex poisoned".to_string()))?;
        *guard = Some(Zeroizing::new(api_key.trim().to_string()));
        Ok(())
    }

    fn delete_api_key(&self) -> AppResult<()> {
        let mut guard = self
            .key
            .lock()
            .map_err(|_| AppError::SecretStore("Secret store mutex poisoned".to_string()))?;
        *guard = None;
        Ok(())
    }
}

pub fn mask_api_key(key: &str) -> String {
    let trimmed = key.trim();
    let chars: Vec<char> = trimmed.chars().collect();
    if chars.len() < 10 {
        let tail: String = chars.iter().rev().take(2).copied().collect::<Vec<_>>().into_iter().rev().collect();
        return format!("••••{tail}");
    }
    let head: String = chars.iter().take(4).collect();
    let tail: String = chars.iter().rev().take(4).copied().collect::<Vec<_>>().into_iter().rev().collect();
    format!("{head}••••{tail}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn masks_short_and_standard_keys() {
        assert_eq!(mask_api_key("short"), "••••rt");
        assert_eq!(
            mask_api_key("  AIzaSyDemoKey1234567890ABCD  "),
            "AIza••••ABCD"
        );
    }

    #[test]
    fn in_memory_secret_store_lifecycle() {
        let store = InMemorySecretStore::default();
        assert!(store.get_api_key().expect("get").is_none());
        store.set_api_key("  AIzaSyTest1234567890  ").expect("set");
        assert_eq!(
            store.get_api_key().expect("get").as_deref().map(String::as_str),
            Some("AIzaSyTest1234567890")
        );
        store.delete_api_key().expect("delete");
        assert!(store.get_api_key().expect("get").is_none());
    }
}
