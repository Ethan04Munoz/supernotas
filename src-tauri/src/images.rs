use std::fs;
use std::path::{Component, Path};

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD;
use serde::Serialize;

use crate::files::FileError;

pub const MAX_IMAGE_BYTES: u64 = 10 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalImage {
    pub mime: String,
    pub size: u64,
    pub base64: String,
}

fn invalid_path() -> FileError {
    FileError::public_new(
        "invalidImagePath",
        "La ruta de la imagen debe ser relativa al documento.",
    )
}

fn unsupported_image() -> FileError {
    FileError::public_new(
        "unsupportedImage",
        "El formato de la imagen no está admitido.",
    )
}

fn invalid_content() -> FileError {
    FileError::public_new(
        "unsupportedImage",
        "El contenido no corresponde a una imagen válida del tipo indicado.",
    )
}

fn hex_value(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

pub fn percent_decode(value: &str) -> Result<String, FileError> {
    let bytes = value.as_bytes();
    let mut output = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%' {
            let high = bytes.get(index + 1).and_then(|byte| hex_value(*byte));
            let low = bytes.get(index + 2).and_then(|byte| hex_value(*byte));
            let (Some(high), Some(low)) = (high, low) else {
                return Err(invalid_path());
            };
            output.push((high << 4) | low);
            index += 3;
        } else {
            output.push(bytes[index]);
            index += 1;
        }
    }
    String::from_utf8(output).map_err(|_| invalid_path())
}

fn is_safe_relative(value: &str) -> bool {
    if value.is_empty() || value.contains('\0') || value.contains(':') {
        return false;
    }
    if value.starts_with('/') || value.starts_with('\\') {
        return false;
    }
    let bytes = value.as_bytes();
    if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
        return false;
    }
    let path = Path::new(value);
    !path
        .components()
        .any(|component| matches!(component, Component::RootDir | Component::Prefix(_)))
}

fn image_mime(extension: &str) -> Option<&'static str> {
    match extension.to_ascii_lowercase().as_str() {
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "gif" => Some("image/gif"),
        "webp" => Some("image/webp"),
        "bmp" => Some("image/bmp"),
        "avif" => Some("image/avif"),
        "svg" => Some("image/svg+xml"),
        _ => None,
    }
}

fn looks_like_svg(bytes: &[u8]) -> bool {
    let text = String::from_utf8_lossy(bytes);
    let head: String = text.chars().take(8192).collect();
    let trimmed = head.trim_start_matches('\u{feff}').trim_start();
    if trimmed.starts_with("<?xml")
        || trimmed.starts_with("<!--")
        || trimmed.starts_with("<!DOCTYPE svg")
        || trimmed.starts_with("<svg")
    {
        return head.to_ascii_lowercase().contains("<svg");
    }
    false
}

fn content_matches(extension: &str, bytes: &[u8]) -> bool {
    match extension.to_ascii_lowercase().as_str() {
        "png" => bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
        "jpg" | "jpeg" => {
            bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF
        }
        "gif" => bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a"),
        "webp" => bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP",
        "bmp" => bytes.starts_with(b"BM"),
        "avif" => bytes.len() >= 12 && &bytes[4..8] == b"ftyp",
        "svg" => looks_like_svg(bytes),
        _ => false,
    }
}

pub fn read_local_image_file(
    markdown_path: &Path,
    relative_path: &str,
) -> Result<LocalImage, FileError> {
    let decoded = percent_decode(relative_path.trim())?;
    if !is_safe_relative(&decoded) {
        return Err(invalid_path());
    }

    let base_dir = markdown_path.parent().unwrap_or_else(|| Path::new("."));
    let candidate = base_dir.join(Path::new(&decoded));
    let extension = candidate
        .extension()
        .and_then(|extension| extension.to_str())
        .unwrap_or("");
    let Some(mime) = image_mime(extension) else {
        return Err(unsupported_image());
    };

    let metadata = fs::metadata(&candidate).map_err(FileError::public_io)?;
    if !metadata.is_file() {
        return Err(FileError::public_new(
            "notFound",
            "No se encontró la imagen.",
        ));
    }
    if metadata.len() > MAX_IMAGE_BYTES {
        return Err(FileError::public_new(
            "tooLarge",
            "La imagen supera el límite de 10 MB.",
        ));
    }

    let bytes = fs::read(&candidate).map_err(FileError::public_io)?;
    if !content_matches(extension, &bytes) {
        return Err(invalid_content());
    }

    Ok(LocalImage {
        mime: mime.to_string(),
        size: bytes.len() as u64,
        base64: STANDARD.encode(&bytes),
    })
}

#[tauri::command]
pub fn read_local_image(
    markdown_path: String,
    relative_path: String,
) -> Result<LocalImage, FileError> {
    read_local_image_file(Path::new(&markdown_path), &relative_path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use std::sync::atomic::{AtomicUsize, Ordering};

    static TEMP_DIR_COUNTER: AtomicUsize = AtomicUsize::new(0);

    fn temp_dir(label: &str) -> PathBuf {
        let unique = TEMP_DIR_COUNTER.fetch_add(1, Ordering::Relaxed);
        let dir = std::env::temp_dir().join(format!(
            "supernotas-images-{label}-{}-{unique}",
            std::process::id()
        ));
        fs::create_dir_all(&dir).expect("create temp dir");
        dir
    }

    const PNG: &[u8] = &[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0];

    #[test]
    fn reads_valid_local_images_and_decodes_percent_paths() {
        let dir = temp_dir("valid");
        let markdown = dir.join("doc.md");
        fs::write(&markdown, "# hola").unwrap();
        let sub = dir.join("imagenes");
        fs::create_dir_all(&sub).unwrap();
        fs::write(sub.join("mi foto.png"), PNG).unwrap();
        fs::write(
            sub.join("icon.svg"),
            "<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>",
        )
        .unwrap();
        fs::write(
            sub.join("vector.avif"),
            [0, 0, 0, 0, b'f', b't', b'y', b'p', b'a', b'v', b'i', b'f'],
        )
        .unwrap();

        let image = read_local_image_file(&markdown, "imagenes/mi%20foto.png").unwrap();
        assert_eq!(image.mime, "image/png");
        assert_eq!(image.size, PNG.len() as u64);
        assert_eq!(STANDARD.decode(&image.base64).unwrap(), PNG);

        let svg = read_local_image_file(&markdown, "imagenes/icon.svg").unwrap();
        assert_eq!(svg.mime, "image/svg+xml");
        let avif = read_local_image_file(&markdown, "imagenes/vector.avif").unwrap();
        assert_eq!(avif.mime, "image/avif");
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn rejects_unsafe_paths_remote_names_and_bad_contents() {
        let dir = temp_dir("invalid");
        let markdown = dir.join("doc.md");
        fs::write(&markdown, "x").unwrap();
        fs::write(dir.join("falsa.png"), b"no es una imagen").unwrap();
        fs::write(dir.join("nota.txt"), "texto").unwrap();

        assert_eq!(
            read_local_image_file(&markdown, "../doc.md")
                .unwrap_err()
                .code,
            "unsupportedImage"
        );
        assert_eq!(
            read_local_image_file(&markdown, "C:/Windows/foto.png")
                .unwrap_err()
                .code,
            "invalidImagePath"
        );
        assert_eq!(
            read_local_image_file(&markdown, "/absoluta/foto.png")
                .unwrap_err()
                .code,
            "invalidImagePath"
        );
        assert_eq!(
            read_local_image_file(&markdown, "https://ejemplo.com/foto.png")
                .unwrap_err()
                .code,
            "invalidImagePath"
        );
        assert_eq!(
            read_local_image_file(&markdown, "falsa.png")
                .unwrap_err()
                .code,
            "unsupportedImage"
        );
        assert_eq!(
            read_local_image_file(&markdown, "nota.txt")
                .unwrap_err()
                .code,
            "unsupportedImage"
        );
        assert_eq!(
            read_local_image_file(&markdown, "no-existe.png")
                .unwrap_err()
                .code,
            "notFound"
        );
        assert_eq!(
            percent_decode("mal%ZZ").unwrap_err().code,
            "invalidImagePath"
        );
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn rejects_images_larger_than_ten_megabytes() {
        let dir = temp_dir("large");
        let markdown = dir.join("doc.md");
        let path = dir.join("grande.png");
        fs::write(&markdown, "x").unwrap();
        let mut file = fs::File::create(&path).unwrap();
        use std::io::Write;
        file.write_all(PNG).unwrap();
        file.set_len(MAX_IMAGE_BYTES + 1).unwrap();
        drop(file);
        let error = read_local_image_file(&markdown, "grande.png").unwrap_err();
        assert_eq!(error.code, "tooLarge");
        assert!(error.message.contains("10 MB"));
        fs::remove_dir_all(&dir).unwrap();
    }
}
