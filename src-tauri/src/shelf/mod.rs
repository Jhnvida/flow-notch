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
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::Win32::System::Com::{
        COINIT_APARTMENTTHREADED, CoInitializeEx, CoUninitialize,
    };
    use windows::Win32::UI::Shell::{ILCreateFromPathW, ILFree, SHOpenFolderAndSelectItems};
    use windows::core::PCWSTR;

    if !Path::new(path).exists() {
        return Err("Arquivo não encontrado no disco".to_string());
    }

    let wide: Vec<u16> = OsStr::new(path)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    unsafe {
        let init_hr = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let should_uninit = init_hr.is_ok();

        let pidl = ILCreateFromPathW(PCWSTR(wide.as_ptr()));
        let res = if pidl.is_null() {
            Err("Caminho inválido para o Explorador".to_string())
        } else {
            let hr = SHOpenFolderAndSelectItems(pidl, None, 0);
            ILFree(Some(pidl));
            hr.map_err(|e| format!("Falha ao abrir Explorer: {e}"))
        };

        if should_uninit {
            CoUninitialize();
        }
        res
    }
}

#[cfg(not(windows))]
pub fn reveal_in_explorer(_path: &str) -> Result<(), String> {
    Ok(())
}

const TEMP_SUBDIR: &str = "flownotch-shelf";
const MAX_TEMP_BYTES: usize = 10 * 1024 * 1024;

fn temp_shelf_dir() -> std::path::PathBuf {
    std::env::temp_dir().join(TEMP_SUBDIR)
}

fn sanitize_file_name(name: &str) -> String {
    let base = Path::new(name)
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| "item.bin".to_string());
    let cleaned: String = base
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | ' ') {
                c
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = cleaned.trim();
    if trimmed.is_empty() || trimmed == "." || trimmed == ".." {
        "item.bin".to_string()
    } else {
        trimmed.to_string()
    }
}

pub fn materialize_temp_file(file_name: &str, data_base64: &str) -> Result<String, String> {
    use base64::{Engine as _, engine::general_purpose::STANDARD};

    let bytes = STANDARD
        .decode(data_base64)
        .map_err(|e| format!("Falha ao decodificar conteúdo temporário: {e}"))?;
    if bytes.len() > MAX_TEMP_BYTES {
        return Err("Arquivo temporário excede o limite de 10 MB".to_string());
    }

    let dir = temp_shelf_dir();
    fs::create_dir_all(&dir)
        .map_err(|e| format!("Falha ao criar pasta temporária da bandeja: {e}"))?;

    let safe_name = sanitize_file_name(file_name);
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let target = dir.join(format!("{stamp}-{safe_name}"));
    fs::write(&target, &bytes).map_err(|e| format!("Falha ao gravar arquivo temporário: {e}"))?;

    Ok(target.to_string_lossy().into_owned())
}

pub fn remove_temp_file(path: &str) {
    let dir = temp_shelf_dir();
    let candidate = Path::new(path);
    if candidate.starts_with(&dir) {
        let _ = fs::remove_file(candidate);
    }
}

pub fn cleanup_temp_dir() {
    let dir = temp_shelf_dir();
    if dir.exists() {
        let _ = fs::remove_dir_all(&dir);
    }
}
