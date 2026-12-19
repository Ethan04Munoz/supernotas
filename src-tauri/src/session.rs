use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};

use crate::files::{FileFingerprint, LineEnding, TextEncoding, write_atomic};

pub const SCHEMA_VERSION: u32 = 1;
const SESSION_DIR: &str = "session";
const SESSION_FILE: &str = "session.json";
const DRAFTS_DIR: &str = "drafts";
const SETTINGS_FILE: &str = "settings.json";

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CursorState {
    pub anchor: usize,
    pub head: usize,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScrollState {
    pub top: f64,
    pub left: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionTab {
    pub id: String,
    pub title: String,
    pub path: Option<String>,
    pub encoding: TextEncoding,
    pub line_ending: LineEnding,
    pub saved_encoding: TextEncoding,
    pub saved_line_ending: LineEnding,
    pub dirty: bool,
    pub content_dirty: bool,
    pub cursor: CursorState,
    pub scroll: ScrollState,
    pub zoom: u32,
    pub saved_fingerprint: Option<FileFingerprint>,
    #[serde(default)]
    pub preview_open: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionFile {
    pub schema_version: u32,
    pub tabs: Vec<SessionTab>,
    pub active_tab_id: Option<String>,
    pub next_tab_number: u32,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DraftContent {
    pub tab_id: String,
    pub text: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionBundle {
    pub session: Option<SessionFile>,
    pub drafts: Vec<DraftContent>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowState {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub maximized: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub schema_version: u32,
    pub startup: String,
    pub theme: String,
    pub word_wrap: bool,
    pub line_numbers: bool,
    pub status_bar: bool,
    pub font_family: String,
    pub font_size: u32,
    pub window: Option<WindowState>,
    #[serde(default = "default_preview_width")]
    pub preview_width: f64,
}

fn default_preview_width() -> f64 {
    0.5
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            schema_version: SCHEMA_VERSION,
            startup: "continue".to_string(),
            theme: "system".to_string(),
            word_wrap: true,
            line_numbers: false,
            status_bar: true,
            font_family: "Consolas".to_string(),
            font_size: 14,
            window: None,
            preview_width: default_preview_width(),
        }
    }
}

fn app_data_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    use tauri::Manager;
    app.path()
        .app_local_data_dir()
        .map_err(|error| error.to_string())
}

fn session_dir(base: &Path) -> PathBuf {
    base.join(SESSION_DIR)
}

fn drafts_dir(base: &Path) -> PathBuf {
    session_dir(base).join(DRAFTS_DIR)
}

fn session_path(base: &Path) -> PathBuf {
    session_dir(base).join(SESSION_FILE)
}

fn settings_path(base: &Path) -> PathBuf {
    base.join(SETTINGS_FILE)
}

fn backup_path(path: &Path) -> PathBuf {
    let file_name = path
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| "backup".to_string());
    path.with_file_name(format!("{file_name}.bak"))
}

fn write_with_backup(path: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    if path.exists() {
        fs::copy(path, backup_path(path)).map_err(|error| error.to_string())?;
    }
    write_atomic(path, bytes).map_err(|error| error.to_string())
}

fn read_valid_json<T: DeserializeOwned>(path: &Path, is_valid: impl Fn(&T) -> bool) -> Option<T> {
    for candidate in [path.to_path_buf(), backup_path(path)] {
        let Ok(bytes) = fs::read(&candidate) else {
            continue;
        };
        let Ok(value) = serde_json::from_slice::<T>(&bytes) else {
            continue;
        };
        if is_valid(&value) {
            return Some(value);
        }
    }
    None
}

fn is_safe_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 80
        && id
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || matches!(character, '-' | '_'))
}

fn is_valid_session(session: &SessionFile) -> bool {
    if session.schema_version != SCHEMA_VERSION {
        return false;
    }
    let mut ids = HashSet::new();
    session
        .tabs
        .iter()
        .all(|tab| is_safe_id(&tab.id) && ids.insert(tab.id.as_str()))
}

fn is_valid_settings(settings: &AppSettings) -> bool {
    settings.schema_version == SCHEMA_VERSION
}

fn draft_path(base: &Path, tab_id: &str) -> Result<PathBuf, String> {
    if !is_safe_id(tab_id) {
        return Err("Identificador de borrador no válido.".to_string());
    }
    Ok(drafts_dir(base).join(format!("{tab_id}.txt")))
}

pub fn save_draft_to(base: &Path, tab_id: &str, text: &str) -> Result<(), String> {
    let path = draft_path(base, tab_id)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    write_atomic(&path, text.as_bytes()).map_err(|error| error.to_string())
}

pub fn save_session_to(base: &Path, session: &SessionFile) -> Result<(), String> {
    if session.schema_version != SCHEMA_VERSION {
        return Err("Versión de sesión no compatible.".to_string());
    }
    if !is_valid_session(session) {
        return Err("La sesión contiene pestañas no válidas.".to_string());
    }

    let json = serde_json::to_vec_pretty(session).map_err(|error| error.to_string())?;
    write_with_backup(&session_path(base), &json)?;

    let kept: HashSet<&str> = session.tabs.iter().map(|tab| tab.id.as_str()).collect();
    if let Ok(entries) = fs::read_dir(drafts_dir(base)) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|extension| extension.to_str()) != Some("txt") {
                continue;
            }
            let Some(stem) = path.file_stem().and_then(|stem| stem.to_str()) else {
                continue;
            };
            if !kept.contains(stem) {
                let _ = fs::remove_file(path);
            }
        }
    }
    Ok(())
}

pub fn load_session_bundle_from(base: &Path) -> SessionBundle {
    let Some(session) = read_valid_json::<SessionFile>(&session_path(base), is_valid_session)
    else {
        return SessionBundle {
            session: None,
            drafts: Vec::new(),
        };
    };

    let drafts = session
        .tabs
        .iter()
        .filter_map(|tab| {
            let path = draft_path(base, &tab.id).ok()?;
            let text = fs::read_to_string(path).ok()?;
            Some(DraftContent {
                tab_id: tab.id.clone(),
                text,
            })
        })
        .collect();

    SessionBundle {
        session: Some(session),
        drafts,
    }
}

pub fn clear_session_from(base: &Path) -> Result<(), String> {
    let dir = session_dir(base);
    if !dir.exists() {
        return Ok(());
    }
    fs::remove_dir_all(&dir).map_err(|error| error.to_string())
}

pub fn load_settings_from(base: &Path) -> AppSettings {
    read_valid_json::<AppSettings>(&settings_path(base), is_valid_settings).unwrap_or_default()
}

pub fn save_settings_to(base: &Path, settings: &AppSettings) -> Result<(), String> {
    let mut normalized = settings.clone();
    normalized.schema_version = SCHEMA_VERSION;
    let json = serde_json::to_vec_pretty(&normalized).map_err(|error| error.to_string())?;
    write_with_backup(&settings_path(base), &json)
}

#[tauri::command]
pub fn load_session(app: tauri::AppHandle) -> SessionBundle {
    app_data_dir(&app)
        .map(|base| load_session_bundle_from(&base))
        .unwrap_or(SessionBundle {
            session: None,
            drafts: Vec::new(),
        })
}

#[tauri::command]
pub fn save_session(app: tauri::AppHandle, session: SessionFile) -> Result<(), String> {
    let base = app_data_dir(&app)?;
    save_session_to(&base, &session)
}

#[tauri::command]
pub fn save_draft(app: tauri::AppHandle, tab_id: String, text: String) -> Result<(), String> {
    let base = app_data_dir(&app)?;
    save_draft_to(&base, &tab_id, &text)
}

#[tauri::command]
pub fn clear_session(app: tauri::AppHandle) -> Result<(), String> {
    let base = app_data_dir(&app)?;
    clear_session_from(&base)
}

#[tauri::command]
pub fn load_settings(app: tauri::AppHandle) -> AppSettings {
    app_data_dir(&app)
        .map(|base| load_settings_from(&base))
        .unwrap_or_default()
}

#[tauri::command]
pub fn save_settings(app: tauri::AppHandle, settings: AppSettings) -> Result<(), String> {
    let base = app_data_dir(&app)?;
    save_settings_to(&base, &settings)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    static TEMP_DIR_COUNTER: AtomicUsize = AtomicUsize::new(0);

    fn temp_base(label: &str) -> PathBuf {
        let unique = TEMP_DIR_COUNTER.fetch_add(1, Ordering::Relaxed);
        let base = std::env::temp_dir().join(format!(
            "supernotas-session-{label}-{}-{unique}",
            std::process::id()
        ));
        fs::create_dir_all(&base).expect("create temp base");
        base
    }

    fn sample_tab(id: &str, title: &str) -> SessionTab {
        SessionTab {
            id: id.to_string(),
            title: title.to_string(),
            path: Some(format!("C:\\notas\\{title}")),
            encoding: TextEncoding::Utf8,
            line_ending: LineEnding::Crlf,
            saved_encoding: TextEncoding::Utf8,
            saved_line_ending: LineEnding::Crlf,
            dirty: true,
            content_dirty: true,
            cursor: CursorState { anchor: 3, head: 5 },
            scroll: ScrollState {
                top: 12.0,
                left: 0.0,
            },
            zoom: 110,
            saved_fingerprint: Some(FileFingerprint {
                modified_ms: 123,
                size: 5,
                hash: "abc".to_string(),
            }),
            preview_open: false,
        }
    }

    #[test]
    fn saves_session_with_drafts_and_cleans_removed_drafts() {
        let base = temp_base("roundtrip");
        save_draft_to(&base, "tab-1", "hola\nmundo").unwrap();
        save_draft_to(&base, "tab-2", "otra").unwrap();
        let session = SessionFile {
            schema_version: SCHEMA_VERSION,
            tabs: vec![
                sample_tab("tab-1", "uno.txt"),
                sample_tab("tab-2", "dos.txt"),
            ],
            active_tab_id: Some("tab-2".to_string()),
            next_tab_number: 3,
        };
        save_session_to(&base, &session).unwrap();

        let bundle = load_session_bundle_from(&base);
        assert_eq!(bundle.session, Some(session.clone()));
        assert_eq!(
            bundle.drafts,
            vec![
                DraftContent {
                    tab_id: "tab-1".to_string(),
                    text: "hola\nmundo".to_string()
                },
                DraftContent {
                    tab_id: "tab-2".to_string(),
                    text: "otra".to_string()
                }
            ]
        );

        let second = SessionFile {
            schema_version: SCHEMA_VERSION,
            tabs: vec![sample_tab("tab-1", "uno.txt")],
            active_tab_id: Some("tab-1".to_string()),
            next_tab_number: 3,
        };
        save_session_to(&base, &second).unwrap();
        assert!(!drafts_dir(&base).join("tab-2.txt").exists());
        assert!(drafts_dir(&base).join("tab-1.txt").exists());
        assert!(backup_path(&session_path(&base)).exists());
        let leftovers: Vec<_> = fs::read_dir(drafts_dir(&base))
            .unwrap()
            .filter_map(Result::ok)
            .filter(|entry| entry.file_name().to_string_lossy().contains(".supernotas-"))
            .collect();
        assert!(leftovers.is_empty());
        fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn falls_back_to_the_backup_and_ignores_incompatible_schemas() {
        let base = temp_base("backup");
        let first = SessionFile {
            schema_version: SCHEMA_VERSION,
            tabs: vec![sample_tab("tab-1", "uno.txt")],
            active_tab_id: Some("tab-1".to_string()),
            next_tab_number: 2,
        };
        save_session_to(&base, &first).unwrap();
        let second = SessionFile {
            schema_version: SCHEMA_VERSION,
            tabs: vec![sample_tab("tab-2", "dos.txt")],
            active_tab_id: Some("tab-2".to_string()),
            next_tab_number: 3,
        };
        save_session_to(&base, &second).unwrap();
        fs::write(session_path(&base), "contenido roto").unwrap();
        assert_eq!(load_session_bundle_from(&base).session, Some(first.clone()));

        let future = SessionFile {
            schema_version: 99,
            ..second.clone()
        };
        let future_json = serde_json::to_vec(&future).unwrap();
        fs::write(session_path(&base), &future_json).unwrap();
        assert_eq!(load_session_bundle_from(&base).session, Some(first.clone()));
        fs::write(backup_path(&session_path(&base)), &future_json).unwrap();
        assert_eq!(load_session_bundle_from(&base).session, None);

        assert_eq!(
            save_session_to(
                &base,
                &SessionFile {
                    schema_version: 99,
                    ..second
                }
            )
            .unwrap_err(),
            "Versión de sesión no compatible."
        );
        fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn rejects_unsafe_or_duplicate_tab_ids() {
        let base = temp_base("ids");
        assert!(save_draft_to(&base, "../fuera", "x").is_err());
        assert!(save_draft_to(&base, "tab/1", "x").is_err());
        save_draft_to(&base, "tab-1", "ok").unwrap();

        let duplicate = SessionFile {
            schema_version: SCHEMA_VERSION,
            tabs: vec![sample_tab("tab-1", "a.txt"), sample_tab("tab-1", "b.txt")],
            active_tab_id: None,
            next_tab_number: 2,
        };
        assert!(save_session_to(&base, &duplicate).is_err());
        fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn clears_the_session_and_drafts() {
        let base = temp_base("clear");
        save_draft_to(&base, "tab-1", "texto").unwrap();
        let session = SessionFile {
            schema_version: SCHEMA_VERSION,
            tabs: vec![sample_tab("tab-1", "uno.txt")],
            active_tab_id: Some("tab-1".to_string()),
            next_tab_number: 2,
        };
        save_session_to(&base, &session).unwrap();
        clear_session_from(&base).unwrap();
        assert!(!session_dir(&base).exists());
        assert_eq!(load_session_bundle_from(&base).session, None);
        clear_session_from(&base).unwrap();
        fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn persists_settings_with_defaults_and_backup() {
        let base = temp_base("settings");
        let initial = load_settings_from(&base);
        assert_eq!(initial, AppSettings::default());

        let settings = AppSettings {
            startup: "blank".to_string(),
            theme: "dark".to_string(),
            word_wrap: false,
            font_family: "Courier New".to_string(),
            font_size: 18,
            window: Some(WindowState {
                x: 20,
                y: 30,
                width: 1000,
                height: 700,
                maximized: true,
            }),
            ..AppSettings::default()
        };
        save_settings_to(&base, &settings).unwrap();
        assert_eq!(load_settings_from(&base), settings);

        let second = AppSettings {
            theme: "light".to_string(),
            ..settings.clone()
        };
        save_settings_to(&base, &second).unwrap();
        fs::write(settings_path(&base), "roto").unwrap();
        assert_eq!(load_settings_from(&base), settings);

        let backup = backup_path(&settings_path(&base));
        fs::write(&backup, b"{\"schemaVersion\": 99}").unwrap();
        assert_eq!(load_settings_from(&base), AppSettings::default());
        fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn deserializes_legacy_settings_and_tabs_without_preview_fields() {
        let mut settings_json = serde_json::to_value(AppSettings::default()).unwrap();
        settings_json
            .as_object_mut()
            .unwrap()
            .remove("previewWidth");
        let legacy_settings: AppSettings = serde_json::from_value(settings_json).unwrap();
        assert_eq!(legacy_settings.preview_width, 0.5);

        let mut tab_json = serde_json::to_value(sample_tab("tab-1", "doc.md")).unwrap();
        tab_json.as_object_mut().unwrap().remove("previewOpen");
        let legacy_tab: SessionTab = serde_json::from_value(tab_json).unwrap();
        assert!(!legacy_tab.preview_open);
    }
}
