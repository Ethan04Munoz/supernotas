use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

pub const MAX_FILE_BYTES: u64 = 10 * 1024 * 1024;
pub const MAX_RECENT_FILES: usize = 15;
const RECENT_FILES_FILE: &str = "recent-files.json";
static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum TextEncoding {
    #[serde(rename = "utf-8")]
    Utf8,
    #[serde(rename = "utf-8-bom")]
    Utf8Bom,
    #[serde(rename = "utf-16le")]
    Utf16Le,
    #[serde(rename = "utf-16be")]
    Utf16Be,
    #[serde(rename = "windows-1252")]
    Windows1252,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LineEnding {
    Crlf,
    Lf,
    Cr,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileError {
    pub code: String,
    pub message: String,
}

impl FileError {
    fn new(code: &str, message: impl Into<String>) -> Self {
        Self {
            code: code.to_string(),
            message: message.into(),
        }
    }

    pub(crate) fn public_new(code: &str, message: impl Into<String>) -> Self {
        Self::new(code, message)
    }

    pub(crate) fn public_io(error: std::io::Error) -> Self {
        Self::io(error)
    }

    fn too_large(action: &str) -> Self {
        Self::new(
            "tooLarge",
            format!("El archivo supera el límite de 10 MB y no se puede {action}."),
        )
    }

    fn binary() -> Self {
        Self::new(
            "binary",
            "El archivo parece binario o no tiene una codificación de texto válida.",
        )
    }

    fn ansi_unrepresentable() -> Self {
        Self::new(
            "ansiUnrepresentable",
            "El documento contiene caracteres que ANSI (Windows-1252) no puede representar.",
        )
    }

    fn io(error: std::io::Error) -> Self {
        match error.kind() {
            std::io::ErrorKind::NotFound => {
                Self::new("notFound", "No se encontró el archivo seleccionado.")
            }
            std::io::ErrorKind::PermissionDenied => Self::new(
                "permissionDenied",
                "No hay permisos para acceder al archivo.",
            ),
            _ => Self::new("io", format!("No se pudo acceder al archivo: {error}")),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileFingerprint {
    pub modified_ms: u64,
    pub size: u64,
    pub hash: String,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadedDocument {
    pub path: String,
    pub text: String,
    pub encoding: TextEncoding,
    pub line_ending: LineEnding,
    pub fingerprint: FileFingerprint,
}

struct DecodedDocument {
    text: String,
    encoding: TextEncoding,
    line_ending: LineEnding,
}

fn cp1252_char(byte: u8) -> char {
    match byte {
        0x80 => '\u{20AC}',
        0x81 => '\u{0081}',
        0x82 => '\u{201A}',
        0x83 => '\u{0192}',
        0x84 => '\u{201E}',
        0x85 => '\u{2026}',
        0x86 => '\u{2020}',
        0x87 => '\u{2021}',
        0x88 => '\u{02C6}',
        0x89 => '\u{2030}',
        0x8A => '\u{0160}',
        0x8B => '\u{2039}',
        0x8C => '\u{0152}',
        0x8D => '\u{008D}',
        0x8E => '\u{017D}',
        0x8F => '\u{008F}',
        0x90 => '\u{0090}',
        0x91 => '\u{2018}',
        0x92 => '\u{2019}',
        0x93 => '\u{201C}',
        0x94 => '\u{201D}',
        0x95 => '\u{2022}',
        0x96 => '\u{2013}',
        0x97 => '\u{2014}',
        0x98 => '\u{02DC}',
        0x99 => '\u{2122}',
        0x9A => '\u{0161}',
        0x9B => '\u{203A}',
        0x9C => '\u{0153}',
        0x9D => '\u{009D}',
        0x9E => '\u{017E}',
        0x9F => '\u{0178}',
        other => char::from(other),
    }
}

fn cp1252_byte(character: char) -> Option<u8> {
    let code = character as u32;
    if code <= 0x7F || (0xA0..=0xFF).contains(&code) {
        return Some(code as u8);
    }

    Some(match character {
        '\u{20AC}' => 0x80,
        '\u{0081}' => 0x81,
        '\u{201A}' => 0x82,
        '\u{0192}' => 0x83,
        '\u{201E}' => 0x84,
        '\u{2026}' => 0x85,
        '\u{2020}' => 0x86,
        '\u{2021}' => 0x87,
        '\u{02C6}' => 0x88,
        '\u{2030}' => 0x89,
        '\u{0160}' => 0x8A,
        '\u{2039}' => 0x8B,
        '\u{0152}' => 0x8C,
        '\u{008D}' => 0x8D,
        '\u{017D}' => 0x8E,
        '\u{008F}' => 0x8F,
        '\u{0090}' => 0x90,
        '\u{2018}' => 0x91,
        '\u{2019}' => 0x92,
        '\u{201C}' => 0x93,
        '\u{201D}' => 0x94,
        '\u{2022}' => 0x95,
        '\u{2013}' => 0x96,
        '\u{2014}' => 0x97,
        '\u{02DC}' => 0x98,
        '\u{2122}' => 0x99,
        '\u{0161}' => 0x9A,
        '\u{203A}' => 0x9B,
        '\u{0153}' => 0x9C,
        '\u{009D}' => 0x9D,
        '\u{017E}' => 0x9E,
        '\u{0178}' => 0x9F,
        _ => return None,
    })
}

fn decode_windows_1252(bytes: &[u8]) -> String {
    bytes.iter().map(|&byte| cp1252_char(byte)).collect()
}

fn encode_windows_1252(text: &str) -> Result<Vec<u8>, FileError> {
    let mut output = Vec::with_capacity(text.len());
    for character in text.chars() {
        match cp1252_byte(character) {
            Some(byte) => output.push(byte),
            None => return Err(FileError::ansi_unrepresentable()),
        }
    }
    Ok(output)
}

fn is_line_break_control(character: char) -> bool {
    matches!(character, '\t' | '\n' | '\r' | '\u{000C}')
}

fn is_binary_text(text: &str) -> bool {
    let mut count = 0usize;
    let mut controls = 0usize;
    for character in text.chars() {
        if character == '\0' {
            return true;
        }
        count += 1;
        if (character < ' ' && !is_line_break_control(character)) || character == '\u{007F}' {
            controls += 1;
        }
    }
    controls > 0 && controls * 20 > count
}

fn is_binary_bytes(bytes: &[u8]) -> bool {
    if bytes.contains(&0) {
        return true;
    }
    let controls = bytes
        .iter()
        .filter(|&&byte| {
            (byte < 0x20 && !matches!(byte, b'\t' | b'\n' | b'\r' | 0x0C)) || byte == 0x7F
        })
        .count();
    controls > 0 && controls * 20 > bytes.len()
}

pub fn detect_line_ending(text: &str) -> LineEnding {
    let bytes = text.as_bytes();
    for (index, &byte) in bytes.iter().enumerate() {
        if byte == b'\r' {
            return if bytes.get(index + 1) == Some(&b'\n') {
                LineEnding::Crlf
            } else {
                LineEnding::Cr
            };
        }
        if byte == b'\n' {
            return LineEnding::Lf;
        }
    }
    LineEnding::Crlf
}

pub fn normalize_line_endings(text: &str) -> String {
    if !text.contains('\r') {
        return text.to_string();
    }

    let mut output = String::with_capacity(text.len());
    let mut characters = text.chars().peekable();
    while let Some(character) = characters.next() {
        if character == '\r' {
            if characters.peek() == Some(&'\n') {
                characters.next();
            }
            output.push('\n');
        } else {
            output.push(character);
        }
    }
    output
}

pub fn apply_line_endings(text: &str, line_ending: LineEnding) -> String {
    match line_ending {
        LineEnding::Lf => text.to_string(),
        LineEnding::Crlf => text.replace('\n', "\r\n"),
        LineEnding::Cr => text.replace('\n', "\r"),
    }
}

fn decode_utf16(bytes: &[u8], little_endian: bool) -> Result<DecodedDocument, FileError> {
    if !bytes.len().is_multiple_of(2) {
        return Err(FileError::binary());
    }

    let units: Vec<u16> = bytes
        .as_chunks::<2>()
        .0
        .iter()
        .map(|pair| {
            if little_endian {
                u16::from_le_bytes([pair[0], pair[1]])
            } else {
                u16::from_be_bytes([pair[0], pair[1]])
            }
        })
        .collect();
    let text = String::from_utf16(&units).map_err(|_| FileError::binary())?;
    if is_binary_text(&text) {
        return Err(FileError::binary());
    }

    Ok(DecodedDocument {
        line_ending: detect_line_ending(&text),
        text: normalize_line_endings(&text),
        encoding: if little_endian {
            TextEncoding::Utf16Le
        } else {
            TextEncoding::Utf16Be
        },
    })
}

pub fn decode_document(bytes: &[u8]) -> Result<(String, TextEncoding, LineEnding), FileError> {
    if let Some(rest) = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]) {
        let text = std::str::from_utf8(rest).map_err(|_| FileError::binary())?;
        if is_binary_text(text) {
            return Err(FileError::binary());
        }
        return Ok((
            normalize_line_endings(text),
            TextEncoding::Utf8Bom,
            detect_line_ending(text),
        ));
    }

    if let Some(rest) = bytes.strip_prefix(&[0xFF, 0xFE]) {
        let decoded = decode_utf16(rest, true)?;
        return Ok((decoded.text, decoded.encoding, decoded.line_ending));
    }

    if let Some(rest) = bytes.strip_prefix(&[0xFE, 0xFF]) {
        let decoded = decode_utf16(rest, false)?;
        return Ok((decoded.text, decoded.encoding, decoded.line_ending));
    }

    if is_binary_bytes(bytes) {
        return Err(FileError::binary());
    }

    if let Ok(text) = std::str::from_utf8(bytes) {
        if is_binary_text(text) {
            return Err(FileError::binary());
        }
        return Ok((
            normalize_line_endings(text),
            TextEncoding::Utf8,
            detect_line_ending(text),
        ));
    }

    let text = decode_windows_1252(bytes);
    if is_binary_text(&text) {
        return Err(FileError::binary());
    }
    Ok((
        normalize_line_endings(&text),
        TextEncoding::Windows1252,
        detect_line_ending(&text),
    ))
}

pub fn encode_document(
    text: &str,
    encoding: TextEncoding,
    line_ending: LineEnding,
) -> Result<Vec<u8>, FileError> {
    let text = apply_line_endings(text, line_ending);
    let bytes = match encoding {
        TextEncoding::Utf8 => text.into_bytes(),
        TextEncoding::Utf8Bom => {
            let mut output = vec![0xEF, 0xBB, 0xBF];
            output.extend_from_slice(text.as_bytes());
            output
        }
        TextEncoding::Utf16Le => {
            let mut output = vec![0xFF, 0xFE];
            for unit in text.encode_utf16() {
                output.extend_from_slice(&unit.to_le_bytes());
            }
            output
        }
        TextEncoding::Utf16Be => {
            let mut output = vec![0xFE, 0xFF];
            for unit in text.encode_utf16() {
                output.extend_from_slice(&unit.to_be_bytes());
            }
            output
        }
        TextEncoding::Windows1252 => encode_windows_1252(&text)?,
    };

    if bytes.len() as u64 > MAX_FILE_BYTES {
        return Err(FileError::too_large("guardar"));
    }
    Ok(bytes)
}

fn temp_suffix() -> String {
    let counter = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);
    format!("{}-{}-{counter}", std::process::id(), nanos)
}

pub(crate) fn write_atomic(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let parent = path
        .parent()
        .filter(|candidate| !candidate.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    let file_name = path
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| "documento".to_string());
    let temp = parent.join(format!(".{file_name}.supernotas-{}.tmp", temp_suffix()));

    let result = (|| {
        let mut file = fs::File::create(&temp)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);
        fs::rename(&temp, path)
    })();

    if result.is_err() {
        let _ = fs::remove_file(&temp);
    }
    result
}

fn modified_ms_for(metadata: &fs::Metadata) -> u64 {
    metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or(0)
}

fn hash_bytes(bytes: &[u8]) -> String {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for &byte in bytes {
        hash ^= u64::from(byte);
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    format!("{hash:016x}")
}

fn fingerprint_for(path: &Path, bytes: &[u8]) -> Result<FileFingerprint, FileError> {
    let metadata = fs::metadata(path).map_err(FileError::io)?;
    Ok(FileFingerprint {
        modified_ms: modified_ms_for(&metadata),
        size: bytes.len() as u64,
        hash: hash_bytes(bytes),
    })
}

pub fn file_fingerprint_for(path: &Path) -> Result<FileFingerprint, FileError> {
    let metadata = fs::metadata(path).map_err(FileError::io)?;
    if !metadata.is_file() {
        return Err(FileError::new(
            "notFound",
            "El archivo seleccionado no es un archivo de texto válido.",
        ));
    }
    let bytes = fs::read(path).map_err(FileError::io)?;
    Ok(FileFingerprint {
        modified_ms: modified_ms_for(&metadata),
        size: bytes.len() as u64,
        hash: hash_bytes(&bytes),
    })
}

pub fn read_document_file(path: &Path) -> Result<LoadedDocument, FileError> {
    let metadata = fs::metadata(path).map_err(FileError::io)?;
    if !metadata.is_file() {
        return Err(FileError::new(
            "notFound",
            "El archivo seleccionado no es un archivo de texto válido.",
        ));
    }
    if metadata.len() > MAX_FILE_BYTES {
        return Err(FileError::too_large("abrir"));
    }

    let bytes = fs::read(path).map_err(FileError::io)?;
    let (text, encoding, line_ending) = decode_document(&bytes)?;
    let absolute = std::path::absolute(path).unwrap_or_else(|_| path.to_path_buf());
    let fingerprint = FileFingerprint {
        modified_ms: modified_ms_for(&metadata),
        size: bytes.len() as u64,
        hash: hash_bytes(&bytes),
    };

    Ok(LoadedDocument {
        path: absolute.to_string_lossy().into_owned(),
        text,
        encoding,
        line_ending,
        fingerprint,
    })
}

pub fn write_document_file(
    path: &Path,
    text: &str,
    encoding: TextEncoding,
    line_ending: LineEnding,
) -> Result<FileFingerprint, FileError> {
    let bytes = encode_document(text, encoding, line_ending)?;
    write_atomic(path, &bytes).map_err(FileError::io)?;
    fingerprint_for(path, &bytes)
}

pub fn sanitize_recent_files(files: Vec<String>) -> Vec<String> {
    let mut seen = std::collections::HashSet::new();
    let mut output = Vec::new();

    for file in files {
        let trimmed = file.trim();
        if trimmed.is_empty() {
            continue;
        }
        let key = trimmed.replace('/', "\\").to_lowercase();
        if seen.insert(key) {
            output.push(trimmed.to_string());
        }
        if output.len() >= MAX_RECENT_FILES {
            break;
        }
    }
    output
}

fn recent_files_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    use tauri::Manager;
    app.path()
        .app_local_data_dir()
        .map(|directory| directory.join(RECENT_FILES_FILE))
        .map_err(|error| error.to_string())
}

fn read_recent_files_from(path: &Path) -> Vec<String> {
    let Ok(bytes) = fs::read(path) else {
        return Vec::new();
    };
    let Ok(files) = serde_json::from_slice::<Vec<String>>(&bytes) else {
        return Vec::new();
    };
    sanitize_recent_files(files)
}

fn write_recent_files_to(path: &Path, files: Vec<String>) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    let sanitized = sanitize_recent_files(files);
    let data = serde_json::to_vec_pretty(&sanitized).map_err(|error| error.to_string())?;
    write_atomic(path, &data).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn read_document(path: String) -> Result<LoadedDocument, FileError> {
    read_document_file(Path::new(&path))
}

#[tauri::command]
pub fn write_document(
    path: String,
    text: String,
    encoding: TextEncoding,
    line_ending: LineEnding,
) -> Result<FileFingerprint, FileError> {
    write_document_file(Path::new(&path), &text, encoding, line_ending)
}

#[tauri::command]
pub fn file_fingerprint(path: String) -> Result<FileFingerprint, FileError> {
    file_fingerprint_for(Path::new(&path))
}

#[tauri::command]
pub fn get_recent_files(app: tauri::AppHandle) -> Vec<String> {
    recent_files_path(&app)
        .map(|path| read_recent_files_from(&path))
        .unwrap_or_default()
}

#[tauri::command]
pub fn set_recent_files(app: tauri::AppHandle, files: Vec<String>) -> Result<(), String> {
    let path = recent_files_path(&app)?;
    write_recent_files_to(&path, files)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::AtomicUsize;

    static TEMP_DIR_COUNTER: AtomicUsize = AtomicUsize::new(0);

    fn temp_dir(label: &str) -> PathBuf {
        let unique = TEMP_DIR_COUNTER.fetch_add(1, Ordering::Relaxed);
        let dir = std::env::temp_dir().join(format!(
            "supernotas-files-{label}-{}-{unique}",
            std::process::id()
        ));
        fs::create_dir_all(&dir).expect("create temp dir");
        dir
    }

    #[test]
    fn roundtrips_every_encoding_and_line_ending() {
        let dir = temp_dir("roundtrip");
        let cases = [
            (TextEncoding::Utf8, LineEnding::Lf, "hola\nniño\n"),
            (TextEncoding::Utf8Bom, LineEnding::Crlf, "hola\nniño\n"),
            (TextEncoding::Utf16Le, LineEnding::Cr, "hola\nniño\n"),
            (TextEncoding::Utf16Be, LineEnding::Lf, "hola\nniño\n"),
            (
                TextEncoding::Windows1252,
                LineEnding::Crlf,
                "café € — “hola”\n",
            ),
        ];

        for (index, (encoding, line_ending, text)) in cases.iter().enumerate() {
            let path = dir.join(format!("caso-{index}.txt"));
            write_document_file(&path, text, *encoding, *line_ending).expect("write document");
            let loaded = read_document_file(&path).expect("read document");
            let expected = normalize_line_endings(text);
            assert_eq!(loaded.text, expected);
            assert_eq!(loaded.encoding, *encoding);
            assert_eq!(loaded.line_ending, *line_ending);
            assert_eq!(
                loaded.path,
                std::path::absolute(&path).unwrap().to_string_lossy()
            );
        }

        fs::remove_dir_all(&dir).expect("remove temp dir");
    }

    #[test]
    fn detects_bomless_utf8_strictly_and_falls_back_to_windows_1252() {
        let (text, encoding, ending) = decode_document("café\n".as_bytes()).unwrap();
        assert_eq!(text, "café\n");
        assert_eq!(encoding, TextEncoding::Utf8);
        assert_eq!(ending, LineEnding::Lf);

        let (text, encoding, ending) = decode_document(b"caf\xe9\r\n").unwrap();
        assert_eq!(text, "café\n");
        assert_eq!(encoding, TextEncoding::Windows1252);
        assert_eq!(ending, LineEnding::Crlf);

        let (text, encoding, _) = decode_document(b"\x80 100").unwrap();
        assert_eq!(text, "€ 100");
        assert_eq!(encoding, TextEncoding::Windows1252);
    }

    #[test]
    fn detects_bom_encodings_and_rejects_invalid_utf16() {
        let (text, encoding, ending) = decode_document(&[0xEF, 0xBB, 0xBF, b'a', b'\n']).unwrap();
        assert_eq!(
            (text.as_str(), encoding, ending),
            ("a\n", TextEncoding::Utf8Bom, LineEnding::Lf)
        );

        let (text, encoding, ending) = decode_document(&[0xFF, 0xFE, b'a', 0, b'\n', 0]).unwrap();
        assert_eq!(
            (text.as_str(), encoding, ending),
            ("a\n", TextEncoding::Utf16Le, LineEnding::Lf)
        );

        let (text, encoding, ending) =
            decode_document(&[0xFE, 0xFF, 0, b'a', 0, b'\r', 0, b'\n']).unwrap();
        assert_eq!(
            (text.as_str(), encoding, ending),
            ("a\n", TextEncoding::Utf16Be, LineEnding::Crlf)
        );

        assert_eq!(
            decode_document(&[0xFF, 0xFE, b'a']).unwrap_err().code,
            "binary"
        );
        assert_eq!(
            decode_document(&[0xFF, 0xFE, 0x00, 0xD8]).unwrap_err().code,
            "binary"
        );
        assert_eq!(
            decode_document(&[0xEF, 0xBB, 0xBF, 0xFF]).unwrap_err().code,
            "binary"
        );
    }

    #[test]
    fn rejects_nul_bytes_and_control_heavy_binaries() {
        assert_eq!(decode_document(b"abc\0def").unwrap_err().code, "binary");
        assert_eq!(
            decode_document(&[0x01, 0x02, 0x03, 0x04]).unwrap_err().code,
            "binary"
        );
        assert_eq!(
            decode_document(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A])
                .unwrap_err()
                .code,
            "binary"
        );
        assert_eq!(
            decode_document("texto\x1b[31m".as_bytes())
                .unwrap_err()
                .code,
            "binary"
        );
    }

    #[test]
    fn detects_first_line_ending_and_defaults_to_crlf() {
        assert_eq!(detect_line_ending("uno\ndos\r\n"), LineEnding::Lf);
        assert_eq!(detect_line_ending("uno\r\ndos\n"), LineEnding::Crlf);
        assert_eq!(detect_line_ending("uno\rdos\r\n"), LineEnding::Cr);
        assert_eq!(detect_line_ending("sin saltos"), LineEnding::Crlf);
        assert_eq!(normalize_line_endings("a\r\nb\rc\nd"), "a\nb\nc\nd");
    }

    #[test]
    fn rejects_unrepresentable_ansi_and_too_large_documents() {
        let error =
            encode_document("日本語", TextEncoding::Windows1252, LineEnding::Lf).unwrap_err();
        assert_eq!(error.code, "ansiUnrepresentable");

        let big = "a".repeat(MAX_FILE_BYTES as usize + 1);
        let error = encode_document(&big, TextEncoding::Utf8, LineEnding::Lf).unwrap_err();
        assert_eq!(error.code, "tooLarge");
    }

    #[test]
    fn reads_and_overwrites_files_atomically_and_reports_missing_files() {
        let dir = temp_dir("write");
        let path = dir.join("nota.txt");
        write_document_file(&path, "primera", TextEncoding::Utf8, LineEnding::Crlf).unwrap();
        write_document_file(&path, "segunda\nlínea", TextEncoding::Utf8, LineEnding::Lf).unwrap();
        let loaded = read_document_file(&path).unwrap();
        assert_eq!(loaded.text, "segunda\nlínea");
        assert_eq!(loaded.line_ending, LineEnding::Lf);

        let leftovers: Vec<_> = fs::read_dir(&dir)
            .unwrap()
            .filter_map(Result::ok)
            .filter(|entry| entry.file_name().to_string_lossy().contains(".supernotas-"))
            .collect();
        assert!(leftovers.is_empty());

        assert_eq!(
            read_document_file(&dir.join("falta.txt")).unwrap_err().code,
            "notFound"
        );
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn rejects_files_over_ten_megabytes_before_reading() {
        let dir = temp_dir("large");
        let path = dir.join("grande.txt");
        let file = fs::File::create(&path).unwrap();
        file.set_len(MAX_FILE_BYTES + 1).unwrap();
        drop(file);
        let error = read_document_file(&path).unwrap_err();
        assert_eq!(error.code, "tooLarge");
        assert!(error.message.contains("10 MB"));
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn sanitizes_and_persists_recent_files() {
        let mut files: Vec<String> = (1..=20)
            .map(|index| format!("C:\\notas\\{index}.txt"))
            .collect();
        files.push("c:/notas/1.txt".to_string());
        files.push("  ".to_string());
        let sanitized = sanitize_recent_files(files);
        assert_eq!(sanitized.len(), 15);
        assert_eq!(sanitized[0], "C:\\notas\\1.txt");
        assert_eq!(sanitized[14], "C:\\notas\\15.txt");

        let dir = temp_dir("recent");
        let path = dir.join("recent-files.json");
        write_recent_files_to(
            &path,
            vec![
                "C:/a/uno.txt".into(),
                "C:\\a\\uno.txt".into(),
                "C:\\b\\dos.txt".into(),
            ],
        )
        .unwrap();
        assert_eq!(
            read_recent_files_from(&path),
            vec!["C:/a/uno.txt", "C:\\b\\dos.txt"]
        );
        fs::write(&path, "not json").unwrap();
        assert!(read_recent_files_from(&path).is_empty());
        fs::remove_dir_all(&dir).unwrap();
    }
}
