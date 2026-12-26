use serde::Serialize;
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShelfItem {
    pub id: String,
    pub path: String,
    pub name: String,
    pub extension: String,
    pub size_bytes: u64,
    pub size_label: String,
    pub kind: String,
    pub is_dir: bool,
}

fn format_size(bytes: u64) -> String {
    const KB: f64 = 1024.0;
    const MB: f64 = KB * 1024.0;
    const GB: f64 = MB * 1024.0;

    let b = bytes as f64;
    if b < KB {
        format!("{bytes} B")
    } else if b < MB {
        format!("{:.0} KB", b / KB)
    } else if b < GB {
        format!("{:.1} MB", b / MB)
    } else {
        format!("{:.2} GB", b / GB)
    }
}

fn classify_kind(ext: &str, is_dir: bool) -> &'static str {
    if is_dir {
        return "folder";
    }
    match ext {
        "png" | "jpg" | "jpeg" | "webp" | "gif" | "bmp" | "svg" | "ico" | "avif" => "image",
        "pdf" => "pdf",
        "ts" | "tsx" | "js" | "jsx" | "rs" | "py" | "go" | "java" | "c" | "cpp" | "h" | "cs"
        | "html" | "css" | "json" | "toml" | "yaml" | "yml" | "md" | "sql" | "sh" | "ps1" => "code",
        "zip" | "rar" | "7z" | "tar" | "gz" => "archive",
        "mp3" | "wav" | "flac" | "ogg" | "m4a" | "aac" => "audio",
        "mp4" | "mkv" | "webm" | "mov" | "avi" => "video",
        "doc" | "docx" | "txt" | "rtf" | "xls" | "xlsx" | "csv" | "ppt" | "pptx" => "doc",
        _ => "file",
    }
}

pub fn inspect_files(paths: Vec<String>) -> Vec<ShelfItem> {
    let mut items = Vec::with_capacity(paths.len());

    for raw in paths {
        let p = Path::new(&raw);
        if !p.exists() {
            continue;
        }

        let metadata = match fs::metadata(p) {
            Ok(m) => m,
            Err(_) => continue,
        };

        let is_dir = metadata.is_dir();
        let name = p
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .filter(|n| !n.is_empty())
            .unwrap_or_else(|| raw.clone());

        let extension = if is_dir {
            String::new()
        } else {
            p.extension()
                .map(|e| e.to_string_lossy().to_lowercase())
                .unwrap_or_default()
        };

        let size_bytes = if is_dir { 0 } else { metadata.len() };
        let size_label = if is_dir {
            "Pasta".to_string()
        } else {
            format_size(size_bytes)
        };

        let kind = classify_kind(&extension, is_dir).to_string();

        items.push(ShelfItem {
            id: raw.to_lowercase(),
            path: raw,
            name,
            extension,
            size_bytes,
            size_label,
            kind,
            is_dir,
        });
    }

    items
}

pub fn filter_existing_paths(paths: Vec<String>) -> Vec<String> {
    paths
        .into_iter()
        .filter(|p| Path::new(p).exists())
        .collect()
}

#[cfg(windows)]
pub fn reveal_in_explorer(path: &str) -> Result<(), String> {
    use std::process::Command;

    if !Path::new(path).exists() {
        return Err("Arquivo não encontrado no disco".to_string());
    }

    Command::new("explorer.exe")
        .arg(format!("/select,{path}"))
        .spawn()
        .map_err(|e| format!("Falha ao abrir Explorer: {e}"))?;

    Ok(())
}

#[cfg(not(windows))]
pub fn reveal_in_explorer(_path: &str) -> Result<(), String> {
    Ok(())
}
