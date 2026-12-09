//! AI provider API keys live in the system Keychain, not in `settings.json`.
//! The settings file sits in the notes folder, which people sync with iCloud,
//! Dropbox or git, and which update backups copy.

use std::collections::HashMap;
use std::sync::Mutex;

use serde_json::Value;

const SERVICE: &str = "com.notiz.app.ai-keys";
const PROVIDER_TYPES: [&str; 2] = ["llm", "stt"];

pub(crate) trait SecretStore {
    fn get(&self, account: &str) -> Option<String>;
    fn set(&self, account: &str, secret: &str) -> bool;
    fn delete(&self, account: &str);
}

/// The macOS Keychain, with a per-process cache so repeated settings loads do
/// not query it each time.
pub(crate) struct Keychain;

static CACHE: Mutex<Option<HashMap<String, Option<String>>>> = Mutex::new(None);

fn with_cache<T>(f: impl FnOnce(&mut HashMap<String, Option<String>>) -> T) -> T {
    let mut guard = CACHE.lock().unwrap_or_else(|e| e.into_inner());
    f(guard.get_or_insert_with(HashMap::new))
}

impl SecretStore for Keychain {
    fn get(&self, account: &str) -> Option<String> {
        if let Some(cached) = with_cache(|c| c.get(account).cloned()) {
            return cached;
        }
        let value = keyring::Entry::new(SERVICE, account)
            .ok()
            .and_then(|e| e.get_password().ok());
        with_cache(|c| c.insert(account.to_string(), value.clone()));
        value
    }

    fn set(&self, account: &str, secret: &str) -> bool {
        if with_cache(|c| c.get(account).cloned()) == Some(Some(secret.to_string())) {
            return true;
        }
        let ok = keyring::Entry::new(SERVICE, account)
            .and_then(|e| e.set_password(secret))
            .is_ok();
        if ok {
            with_cache(|c| c.insert(account.to_string(), Some(secret.to_string())));
        } else {
            tracing_warn(account);
        }
        ok
    }

    fn delete(&self, account: &str) {
        // Only delete a key this process actually read or wrote. A blank key
        // after a failed or denied Keychain read must not erase the real one.
        if !matches!(with_cache(|c| c.get(account).cloned()), Some(Some(_))) {
            return;
        }
        if let Ok(e) = keyring::Entry::new(SERVICE, account) {
            let _ = e.delete_credential();
        }
        with_cache(|c| c.insert(account.to_string(), None));
    }
}

fn tracing_warn(account: &str) {
    eprintln!("[settings] could not store API key for {account} in the Keychain; keeping it in settings.json");
}

fn providers_mut(settings: &mut Value) -> Vec<(String, &mut serde_json::Map<String, Value>)> {
    let mut out = Vec::new();
    let Some(ai) = settings.get_mut("ai").and_then(Value::as_object_mut) else {
        return out;
    };
    for (kind, providers) in ai.iter_mut() {
        if !PROVIDER_TYPES.contains(&kind.as_str()) {
            continue;
        }
        let Some(providers) = providers.as_object_mut() else {
            continue;
        };
        for (id, provider) in providers.iter_mut() {
            if let Some(provider) = provider.as_object_mut() {
                out.push((format!("{kind}:{id}"), provider));
            }
        }
    }
    out
}

fn api_key(provider: &serde_json::Map<String, Value>) -> &str {
    provider.get("api_key").and_then(Value::as_str).unwrap_or("")
}

/// Before writing: moves each key into the store and blanks it in the JSON.
/// A key the store refuses stays in the JSON so it is never lost.
pub(crate) fn move_keys_to_store(settings: &mut Value, store: &dyn SecretStore) {
    for (account, provider) in providers_mut(settings) {
        let key = api_key(provider).to_string();
        if key.is_empty() {
            store.delete(&account);
        } else if store.set(&account, &key) {
            provider.insert("api_key".into(), Value::String(String::new()));
        }
    }
}

/// After reading: fills blank keys from the store. Returns true when the file
/// still holds a plain-text key that should be migrated.
pub(crate) fn fill_keys_from_store(settings: &mut Value, store: &dyn SecretStore) -> bool {
    let mut has_plaintext = false;
    for (account, provider) in providers_mut(settings) {
        if api_key(provider).is_empty() {
            if let Some(secret) = store.get(&account) {
                provider.insert("api_key".into(), Value::String(secret));
            }
        } else {
            has_plaintext = true;
        }
    }
    has_plaintext
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::cell::RefCell;

    #[derive(Default)]
    struct Memory(RefCell<HashMap<String, String>>, bool);

    impl SecretStore for Memory {
        fn get(&self, account: &str) -> Option<String> {
            self.0.borrow().get(account).cloned()
        }
        fn set(&self, account: &str, secret: &str) -> bool {
            if self.1 {
                return false;
            }
            self.0.borrow_mut().insert(account.into(), secret.into());
            true
        }
        fn delete(&self, account: &str) {
            self.0.borrow_mut().remove(account);
        }
    }

    #[test]
    fn keys_round_trip_through_the_store() {
        let store = Memory::default();
        let mut settings = json!({"ai": {"llm": {"openai": {"base_url": "u", "api_key": "sk-1"}}, "stt": {}}, "general": {}});
        move_keys_to_store(&mut settings, &store);
        assert_eq!(settings["ai"]["llm"]["openai"]["api_key"], "");
        assert_eq!(store.get("llm:openai").as_deref(), Some("sk-1"));

        assert!(!fill_keys_from_store(&mut settings, &store));
        assert_eq!(settings["ai"]["llm"]["openai"]["api_key"], "sk-1");
    }

    #[test]
    fn cleared_key_is_deleted() {
        let store = Memory::default();
        store.set("llm:openai", "sk-1");
        let mut settings = json!({"ai": {"llm": {"openai": {"api_key": ""}}}});
        move_keys_to_store(&mut settings, &store);
        assert_eq!(store.get("llm:openai"), None);
    }

    #[test]
    fn refused_key_stays_in_file() {
        let store = Memory(RefCell::default(), true);
        let mut settings = json!({"ai": {"stt": {"deepgram": {"api_key": "dg"}}}});
        move_keys_to_store(&mut settings, &store);
        assert_eq!(settings["ai"]["stt"]["deepgram"]["api_key"], "dg");
    }

    #[test]
    fn plaintext_key_is_reported_for_migration() {
        let store = Memory::default();
        let mut settings = json!({"ai": {"llm": {"openai": {"api_key": "sk-1"}}}});
        assert!(fill_keys_from_store(&mut settings, &store));
    }
}
