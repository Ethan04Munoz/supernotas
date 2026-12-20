use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::{Emitter, Manager};

use crate::files::{
    file_fingerprint, get_recent_files, read_document, set_recent_files, write_document,
};
use crate::images::read_local_image;
use crate::session::{
    clear_session, load_session, load_settings, save_draft, save_session, save_settings,
};

mod files;
mod images;
mod session;

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct SecondInstancePayload {
    files: Vec<String>,
    cwd: String,
}

/// Returns the existing files passed as command-line arguments, resolving relative paths.
fn extract_file_args<I, S>(args: I, cwd: &Path) -> Vec<String>
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    let mut files = Vec::new();

    for arg in args {
        let arg = arg.as_ref();
        if arg.is_empty() || arg.starts_with('-') {
            continue;
        }

        let candidate = Path::new(arg);
        let absolute = if candidate.is_absolute() {
            candidate.to_path_buf()
        } else {
            cwd.join(candidate)
        };

        let absolute = std::path::absolute(&absolute).unwrap_or(absolute);
        if !absolute.is_file() {
            continue;
        }

        let normalized = absolute.to_string_lossy().into_owned();
        if !files.contains(&normalized) {
            files.push(normalized);
        }
    }

    files
}

fn current_file_args() -> Vec<String> {
    let cwd = std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."));
    extract_file_args(std::env::args().skip(1), &cwd)
}

#[tauri::command]
fn startup_files() -> Vec<String> {
    current_file_args()
}

const DEFAULT_APPS_SETTINGS_URI: &str = "ms-settings:defaultapps";

#[tauri::command]
fn print_main_window(window: tauri::WebviewWindow) -> Result<(), String> {
    window.print().map_err(|error| error.to_string())
}

#[tauri::command]
fn open_default_apps_settings() -> Result<(), String> {
    open::that(DEFAULT_APPS_SETTINGS_URI).map_err(|error| {
        format!("No se pudieron abrir las aplicaciones predeterminadas de Windows: {error}")
    })
}

fn font_family_from_value_name(value_name: &str) -> Option<String> {
    let family = value_name.split(" (").next()?.trim();
    if family.is_empty() || family.starts_with('@') {
        None
    } else {
        Some(family.to_string())
    }
}

#[cfg(target_os = "windows")]
fn read_system_fonts() -> Vec<String> {
    use winreg::RegKey;
    use winreg::enums::{HKEY_LOCAL_MACHINE, KEY_READ};

    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let Ok(key) = hklm.open_subkey_with_flags(
        r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts",
        KEY_READ,
    ) else {
        return Vec::new();
    };

    let mut fonts: Vec<String> = key
        .enum_values()
        .filter_map(|entry| entry.ok())
        .filter_map(|(name, _)| font_family_from_value_name(&name))
        .collect();
    fonts.sort_by_key(|name| name.to_lowercase());
    fonts.dedup_by(|a, b| a.eq_ignore_ascii_case(b));
    fonts
}

#[cfg(not(target_os = "windows"))]
fn read_system_fonts() -> Vec<String> {
    Vec::new()
}

#[tauri::command]
fn list_system_fonts() -> Vec<String> {
    read_system_fonts()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            let files = extract_file_args(argv.iter().skip(1), Path::new(&cwd));

            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }

            let _ = app.emit("second-instance-open", SecondInstancePayload { files, cwd });
        }))
        .invoke_handler(tauri::generate_handler![
            startup_files,
            print_main_window,
            list_system_fonts,
            read_document,
            write_document,
            file_fingerprint,
            get_recent_files,
            set_recent_files,
            load_session,
            save_session,
            save_draft,
            clear_session,
            load_settings,
            save_settings,
            read_local_image,
            open_default_apps_settings
        ])
        .run(tauri::generate_context!())
        .expect("error while running SuperNotas");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_only_existing_files_and_resolves_relative_paths() {
        let dir = std::env::temp_dir().join(format!("supernotas-args-{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("create temp dir");
        let file = dir.join("note.txt");
        std::fs::write(&file, "hola").expect("write temp file");

        let files = extract_file_args(
            [
                "--flag".to_string(),
                "note.txt".to_string(),
                file.to_string_lossy().into_owned(),
                "missing.txt".to_string(),
                dir.to_string_lossy().into_owned(),
            ],
            &dir,
        );

        assert_eq!(files, vec![file.to_string_lossy().into_owned()]);

        std::fs::remove_dir_all(&dir).expect("remove temp dir");
    }

    #[test]
    fn deduplicates_equivalent_arguments() {
        let dir = std::env::temp_dir().join(format!("supernotas-dedupe-{}", std::process::id()));
        std::fs::create_dir_all(&dir).expect("create temp dir");
        let file = dir.join("note.md");
        std::fs::write(&file, "# nota").expect("write temp file");

        let absolute = file.to_string_lossy().into_owned();
        let files = extract_file_args(["note.md", absolute.as_str(), "note.md"], &dir);

        assert_eq!(files, vec![absolute]);

        std::fs::remove_dir_all(&dir).expect("remove temp dir");
    }

    #[test]
    fn opens_the_windows_default_apps_settings_uri() {
        assert_eq!(DEFAULT_APPS_SETTINGS_URI, "ms-settings:defaultapps");
    }

    #[test]
    fn strips_font_value_suffixes_and_skips_vertical_names() {
        assert_eq!(
            font_family_from_value_name("Consolas (TrueType)"),
            Some("Consolas".to_string())
        );
        assert_eq!(
            font_family_from_value_name("Segoe UI (OpenType)"),
            Some("Segoe UI".to_string())
        );
        assert_eq!(
            font_family_from_value_name("@Microsoft YaHei (TrueType)"),
            None
        );
        assert_eq!(font_family_from_value_name("   "), None);
    }
}
