use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use std::collections::HashMap;
use std::fs;
use std::io::{Read, Write};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

pub const AGENT_HTTP_PORT: u16 = 47891;
const MAX_SESSIONS: usize = 6;
const MAX_HISTORY_STEPS: usize = 4;
const ACTIVE_STALE_MS: u64 = 10 * 60 * 1000;
const DONE_STALE_MS: u64 = 5 * 60 * 1000;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum AgentActivityState {
    Thinking,
    Working,
    Waiting,
    Done,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentStep {
    pub label: String,
    pub timestamp_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentSession {
    pub id: String,
    pub agent: String,
    pub project: String,
    pub state: AgentActivityState,
    pub detail: String,
    pub started_at_ms: u64,
    pub updated_at_ms: u64,
    pub recent_steps: Vec<AgentStep>,
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AgentStatePayload {
    pub sessions: Vec<AgentSession>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentHookStatus {
    pub installed: bool,
    pub antigravity_installed: bool,
    pub claude_code_installed: bool,
    pub endpoint: String,
}

pub struct AgentState(pub Arc<Mutex<HashMap<String, AgentSession>>>);

impl Default for AgentState {
    fn default() -> Self {
        Self(Arc::new(Mutex::new(HashMap::new())))
    }
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn basename(path: &str) -> String {
    let trimmed = path.trim().trim_end_matches(['\\', '/']);
    trimmed
        .rsplit(['\\', '/'])
        .next()
        .unwrap_or(trimmed)
        .to_string()
}

fn truncate_str(s: &str, max_chars: usize) -> String {
    let clean = s.split_whitespace().collect::<Vec<_>>().join(" ");
    if clean.chars().count() <= max_chars {
        clean
    } else {
        let mut out: String = clean.chars().take(max_chars.saturating_sub(1)).collect();
        out.push('…');
        out
    }
}

fn describe_tool_action(tool_name: &str, args: Option<&Map<String, Value>>) -> String {
    let lower = tool_name.to_ascii_lowercase();

    let pick_str = |keys: &[&str]| -> Option<String> {
        let map = args?;
        for k in keys {
            if let Some(v) = map.get(*k).and_then(|v| v.as_str())
                && !v.trim().is_empty()
            {
                return Some(v.trim().to_string());
            }
        }
        None
    };

    if lower.contains("read_file") || lower == "read" || lower.contains("view_file") {
        if let Some(p) = pick_str(&["Path", "path", "file_path", "AbsolutePath"]) {
            return format!("Lendo {}", truncate_str(&basename(&p), 26));
        }
        return "Lendo arquivo".to_string();
    }

    if lower.contains("edit_file")
        || lower == "edit"
        || lower == "multiedit"
        || lower.contains("replace_file")
    {
        if let Some(p) = pick_str(&["Path", "path", "file_path", "TargetFile"]) {
            return format!("Editando {}", truncate_str(&basename(&p), 24));
        }
        return "Editando código".to_string();
    }

    if lower.contains("write_file") || lower == "write" {
        if let Some(p) = pick_str(&["Path", "path", "file_path", "TargetFile"]) {
            return format!("Criando {}", truncate_str(&basename(&p), 25));
        }
        return "Escrevendo arquivo".to_string();
    }

    if lower.contains("run_command") || lower == "bash" || lower.contains("shell") {
        if let Some(summary) = pick_str(&["toolSummary", "description"]) {
            return truncate_str(&summary, 34);
        }
        if let Some(cmd) = pick_str(&["CommandLine", "command"]) {
            return format!("Executando {}", truncate_str(&cmd, 24));
        }
        return "Executando comando".to_string();
    }

    if lower.contains("search_web") || lower == "websearch" {
        return "Pesquisando na web".to_string();
    }

    if lower.contains("grep") || lower.contains("glob") || lower.contains("find") {
        return "Buscando no código".to_string();
    }

    if lower.contains("browser") {
        return "Navegando na web".to_string();
    }

    format!("Usando {}", truncate_str(tool_name, 26))
}

#[derive(Debug)]
struct NormalizedEvent {
    session_id: String,
    agent: String,
    project: String,
    state: AgentActivityState,
    detail: String,
}

fn extract_project(obj: &Map<String, Value>) -> String {
    let raw = obj
        .get("project")
        .or_else(|| obj.get("cwd"))
        .or_else(|| obj.get("workspace_path"))
        .or_else(|| obj.get("workspacePath"))
        .and_then(|v| v.as_str())
        .filter(|s| !s.trim().is_empty())
        .or_else(|| {
            obj.get("workspacePaths")
                .and_then(|v| v.as_array())
                .and_then(|a| a.first())
                .and_then(|v| v.as_str())
                .filter(|s| !s.trim().is_empty())
        })
        .unwrap_or("");
    basename(raw)
}

fn resolve_session_id(obj: &Map<String, Value>, agent: &str, project: &str) -> String {
    if let Some(explicit) = obj
        .get("sessionId")
        .or_else(|| obj.get("conversationId"))
        .or_else(|| obj.get("session_id"))
        .and_then(|v| v.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        return explicit.to_string();
    }

    let proj_key = if project.is_empty() {
        "default"
    } else {
        project
    };
    format!(
        "{}::{}",
        agent.to_ascii_lowercase(),
        proj_key.to_ascii_lowercase()
    )
}

fn parse_incoming_payload(raw: &Value, query_agent: Option<&str>) -> Option<NormalizedEvent> {
    let obj = raw.as_object()?;

    if let Some(state_str) = obj.get("state").and_then(|v| v.as_str()) {
        let state = match state_str.to_ascii_lowercase().as_str() {
            "thinking" => AgentActivityState::Thinking,
            "working" | "running" => AgentActivityState::Working,
            "waiting" | "approval" | "permission" => AgentActivityState::Waiting,
            "done" | "completed" | "idle" | "stop" => AgentActivityState::Done,
            _ => AgentActivityState::Working,
        };
        let agent = obj
            .get("agent")
            .and_then(|v| v.as_str())
            .or(query_agent)
            .unwrap_or("IA")
            .to_string();
        let project = extract_project(obj);
        let session_id = resolve_session_id(obj, &agent, &project);
        let detail = obj
            .get("detail")
            .and_then(|v| v.as_str())
            .map(|s| truncate_str(s, 42))
            .unwrap_or_else(|| match state {
                AgentActivityState::Thinking => "Pensando…".to_string(),
                AgentActivityState::Working => "Trabalhando…".to_string(),
                AgentActivityState::Waiting => "Aguardando aprovação".to_string(),
                AgentActivityState::Done => "Concluído".to_string(),
            });
        return Some(NormalizedEvent {
            session_id,
            agent,
            project,
            state,
            detail,
        });
    }

    let event_name = obj
        .get("hookEventName")
        .or_else(|| obj.get("hook_event_name"))
        .and_then(|v| v.as_str())
        .unwrap_or("");

    if event_name.is_empty() {
        return None;
    }

    let agent = query_agent
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| {
            if obj.contains_key("conversationId") || obj.contains_key("hookEventName") {
                "Antigravity".to_string()
            } else {
                "Claude Code".to_string()
            }
        });

    let project = extract_project(obj);
    let session_id = resolve_session_id(obj, &agent, &project);

    let (state, detail) = match event_name {
        "SessionStart" | "PreInvocation" => (AgentActivityState::Thinking, "Pensando…".to_string()),
        "PreToolUse" | "beforeShellExecution" | "beforeReadFile" => {
            let tool_name = obj
                .get("toolCall")
                .and_then(|tc| tc.get("name"))
                .and_then(|v| v.as_str())
                .or_else(|| obj.get("tool_name").and_then(|v| v.as_str()))
                .unwrap_or(event_name);
            let args = obj
                .get("toolCall")
                .and_then(|tc| tc.get("args"))
                .and_then(|v| v.as_object())
                .or_else(|| obj.get("tool_input").and_then(|v| v.as_object()));
            (
                AgentActivityState::Working,
                describe_tool_action(tool_name, args),
            )
        }
        "PostToolUse" | "PostInvocation" => (
            AgentActivityState::Thinking,
            "Analisando resultado…".to_string(),
        ),
        "PermissionRequest" | "Notification" => (
            AgentActivityState::Waiting,
            "Aguardando aprovação".to_string(),
        ),
        "Stop" | "stop" => (AgentActivityState::Done, "Concluído".to_string()),
        _ => (AgentActivityState::Working, "Processando…".to_string()),
    };

    Some(NormalizedEvent {
        session_id,
        agent,
        project,
        state,
        detail,
    })
}

fn state_sort_rank(state: &AgentActivityState) -> u8 {
    match state {
        AgentActivityState::Waiting => 0,
        AgentActivityState::Working | AgentActivityState::Thinking => 1,
        AgentActivityState::Done => 2,
    }
}

fn snapshot_and_prune(map: &mut HashMap<String, AgentSession>, now: u64) -> AgentStatePayload {
    map.retain(|_, s| {
        let age = now.saturating_sub(s.updated_at_ms);
        match s.state {
            AgentActivityState::Done => age < DONE_STALE_MS,
            _ => age < ACTIVE_STALE_MS,
        }
    });

    let mut sessions: Vec<AgentSession> = map.values().cloned().collect();
    sessions.sort_by(|a, b| {
        state_sort_rank(&a.state)
            .cmp(&state_sort_rank(&b.state))
            .then_with(|| b.updated_at_ms.cmp(&a.updated_at_ms))
    });
    if sessions.len() > MAX_SESSIONS {
        sessions.truncate(MAX_SESSIONS);
    }

    AgentStatePayload { sessions }
}

pub fn get_state_snapshot(state: &AgentState) -> AgentStatePayload {
    match state.0.lock() {
        Ok(mut guard) => snapshot_and_prune(&mut guard, now_ms()),
        Err(_) => AgentStatePayload::default(),
    }
}

pub fn clear_sessions(app: &AppHandle, state: &AgentState) {
    if let Ok(mut guard) = state.0.lock() {
        guard.clear();
    }
    let _ = app.emit("agent://state-changed", AgentStatePayload::default());
}

fn apply_event(
    app: &AppHandle,
    state_arc: &Arc<Mutex<HashMap<String, AgentSession>>>,
    ev: NormalizedEvent,
) {
    let now = now_ms();
    let payload = {
        let Ok(mut guard) = state_arc.lock() else {
            return;
        };

        let entry = guard
            .entry(ev.session_id.clone())
            .or_insert_with(|| AgentSession {
                id: ev.session_id.clone(),
                agent: ev.agent.clone(),
                project: ev.project.clone(),
                state: ev.state.clone(),
                detail: ev.detail.clone(),
                started_at_ms: now,
                updated_at_ms: now,
                recent_steps: Vec::new(),
            });

        if !ev.agent.is_empty() {
            entry.agent = ev.agent;
        }
        if !ev.project.is_empty() {
            entry.project = ev.project;
        }
        if entry.state == AgentActivityState::Done && ev.state != AgentActivityState::Done {
            entry.started_at_ms = now;
            entry.recent_steps.clear();
        }
        entry.state = ev.state;
        entry.updated_at_ms = now;

        if entry.detail != ev.detail {
            entry.detail = ev.detail.clone();
        }

        let is_dup_step = entry
            .recent_steps
            .first()
            .map(|s| s.label == ev.detail)
            .unwrap_or(false);
        if !is_dup_step && ev.detail != "Pensando…" && ev.detail != "Analisando resultado…" {
            entry.recent_steps.insert(
                0,
                AgentStep {
                    label: ev.detail,
                    timestamp_ms: now,
                },
            );
            if entry.recent_steps.len() > MAX_HISTORY_STEPS {
                entry.recent_steps.truncate(MAX_HISTORY_STEPS);
            }
        }

        snapshot_and_prune(&mut guard, now)
    };

    let _ = app.emit("agent://state-changed", payload);
}

fn parse_query_agent(request_line: &str) -> Option<String> {
    let path = request_line.split_whitespace().nth(1)?;
    let (_, query) = path.split_once('?')?;
    for pair in query.split('&') {
        if let Some((k, v)) = pair.split_once('=')
            && k == "agent"
            && !v.is_empty()
        {
            return Some(v.replace("%20", " ").replace('+', " "));
        }
    }
    None
}

fn handle_http_connection(
    mut stream: std::net::TcpStream,
    app: &AppHandle,
    state_arc: &Arc<Mutex<HashMap<String, AgentSession>>>,
) {
    let _ = stream.set_read_timeout(Some(Duration::from_millis(500)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(500)));

    let mut buf = Vec::with_capacity(4096);
    let mut chunk = [0u8; 2048];
    let mut header_end: Option<usize> = None;
    let mut content_length: usize = 0;

    loop {
        match stream.read(&mut chunk) {
            Ok(0) => break,
            Ok(n) => {
                buf.extend_from_slice(&chunk[..n]);
                if header_end.is_none()
                    && let Some(pos) = buf.windows(4).position(|w| w == b"\r\n\r\n")
                {
                    header_end = Some(pos + 4);
                    let headers = String::from_utf8_lossy(&buf[..pos]);
                    for line in headers.lines() {
                        if let Some((k, v)) = line.split_once(':')
                            && k.trim().eq_ignore_ascii_case("content-length")
                        {
                            content_length = v.trim().parse().unwrap_or(0);
                        }
                    }
                }
                if let Some(end) = header_end
                    && buf.len() >= end + content_length
                {
                    break;
                }
                if buf.len() > 64 * 1024 {
                    break;
                }
            }
            Err(_) => break,
        }
    }

    let Some(end) = header_end else {
        let _ = stream.write_all(b"HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\n\r\n");
        return;
    };

    let header_str = String::from_utf8_lossy(&buf[..end]);
    let request_line = header_str.lines().next().unwrap_or("");
    let query_agent = parse_query_agent(request_line);

    if request_line.starts_with("POST /agent-status") {
        let body_end = (end + content_length).min(buf.len());
        let body = &buf[end..body_end];
        if let Ok(json_val) = serde_json::from_slice::<Value>(body)
            && let Some(ev) = parse_incoming_payload(&json_val, query_agent.as_deref())
        {
            apply_event(app, state_arc, ev);
        }
        let _ = stream.write_all(
            b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}",
        );
    } else if request_line.starts_with("GET /health") {
        let _ = stream.write_all(
            b"HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok",
        );
    } else {
        let _ = stream
            .write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
    }
}

pub fn start_agent_listener(app: AppHandle, state_arc: Arc<Mutex<HashMap<String, AgentSession>>>) {
    thread::spawn(move || {
        let Ok(listener) = TcpListener::bind(("127.0.0.1", AGENT_HTTP_PORT)) else {
            eprintln!("FlowNotch: porta local {AGENT_HTTP_PORT} já está em uso.");
            return;
        };

        for stream in listener.incoming().flatten() {
            handle_http_connection(stream, &app, &state_arc);
        }
    });
}

fn user_home_dir() -> Option<PathBuf> {
    std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .map(PathBuf::from)
}

fn hook_script_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Diretório AppData indisponível: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Falha ao criar pasta AppData: {e}"))?;
    Ok(dir.join("flownotch-hook.cmd"))
}

fn antigravity_hooks_path() -> Option<PathBuf> {
    Some(
        user_home_dir()?
            .join(".gemini")
            .join("config")
            .join("hooks.json"),
    )
}

fn claude_settings_path() -> Option<PathBuf> {
    Some(user_home_dir()?.join(".claude").join("settings.json"))
}

fn is_antigravity_installed(path: &Path) -> bool {
    let Ok(content) = fs::read_to_string(path) else {
        return false;
    };
    let Ok(val) = serde_json::from_str::<Value>(content.trim_start_matches('\u{feff}')) else {
        return false;
    };
    val.as_object()
        .and_then(|o| o.get("flownotch-status"))
        .is_some()
}

fn is_claude_installed(path: &Path) -> bool {
    let Ok(content) = fs::read_to_string(path) else {
        return false;
    };
    content.contains("flownotch-hook.cmd")
}

pub fn get_hook_status() -> AgentHookStatus {
    let agy = antigravity_hooks_path()
        .map(|p| is_antigravity_installed(&p))
        .unwrap_or(false);
    let claude = claude_settings_path()
        .map(|p| is_claude_installed(&p))
        .unwrap_or(false);

    AgentHookStatus {
        installed: agy || claude,
        antigravity_installed: agy,
        claude_code_installed: claude,
        endpoint: format!("http://127.0.0.1:{AGENT_HTTP_PORT}/agent-status"),
    }
}

pub fn install_hooks(app: &AppHandle) -> Result<AgentHookStatus, String> {
    let script_path = hook_script_path(app)?;
    let script_content = format!(
        "@echo off\r\ncurl.exe -s -m 1 -X POST -H \"Content-Type: application/json\" --data-binary @- \"http://127.0.0.1:{AGENT_HTTP_PORT}/agent-status?agent=%~1\" >nul 2>&1\r\necho {{}}\r\n"
    );
    fs::write(&script_path, script_content)
        .map_err(|e| format!("Falha ao criar script de hook: {e}"))?;

    let script_str = script_path.to_string_lossy().to_string();

    if let Some(agy_path) = antigravity_hooks_path() {
        if let Some(parent) = agy_path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let mut root: Map<String, Value> = fs::read_to_string(&agy_path)
            .ok()
            .and_then(|c| serde_json::from_str::<Value>(c.trim_start_matches('\u{feff}')).ok())
            .and_then(|v| v.as_object().cloned())
            .unwrap_or_default();

        let cmd = format!("\"{script_str}\" Antigravity");
        let handler = json!({
            "type": "command",
            "command": cmd,
            "timeout": 3
        });

        root.insert(
            "flownotch-status".to_string(),
            json!({
                "enabled": true,
                "SessionStart": [handler.clone()],
                "PreInvocation": [handler.clone()],
                "PreToolUse": [{ "matcher": "*", "hooks": [handler.clone()] }],
                "PostToolUse": [{ "matcher": "*", "hooks": [handler.clone()] }],
                "Stop": [handler]
            }),
        );

        let serialized = serde_json::to_string_pretty(&Value::Object(root))
            .map_err(|e| format!("Falha ao serializar hooks.json: {e}"))?;
        fs::write(&agy_path, serialized)
            .map_err(|e| format!("Falha ao gravar hooks.json do Antigravity: {e}"))?;
    }

    if let Some(claude_path) = claude_settings_path()
        && claude_path.parent().map(|p| p.exists()).unwrap_or(false)
    {
        let mut root: Map<String, Value> = fs::read_to_string(&claude_path)
            .ok()
            .and_then(|c| serde_json::from_str::<Value>(c.trim_start_matches('\u{feff}')).ok())
            .and_then(|v| v.as_object().cloned())
            .unwrap_or_default();

        let hooks_obj = root
            .entry("hooks".to_string())
            .or_insert_with(|| Value::Object(Map::new()));
        if let Some(hooks_map) = hooks_obj.as_object_mut() {
            let cmd = format!("\"{script_str}\" \"Claude Code\"");
            let entry = json!({
                "matcher": "*",
                "hooks": [{ "type": "command", "command": cmd, "timeout": 3 }]
            });
            for event in ["PreToolUse", "PermissionRequest", "Stop"] {
                let arr = hooks_map
                    .entry(event.to_string())
                    .or_insert_with(|| Value::Array(Vec::new()));
                if let Some(list) = arr.as_array_mut() {
                    list.retain(|item| !item.to_string().contains("flownotch-hook.cmd"));
                    list.push(entry.clone());
                }
            }
        }

        if let Ok(serialized) = serde_json::to_string_pretty(&Value::Object(root)) {
            let _ = fs::write(&claude_path, serialized);
        }
    }

    Ok(get_hook_status())
}

pub fn uninstall_hooks() -> Result<AgentHookStatus, String> {
    if let Some(agy_path) = antigravity_hooks_path()
        && let Ok(content) = fs::read_to_string(&agy_path)
        && let Ok(Value::Object(mut root)) =
            serde_json::from_str::<Value>(content.trim_start_matches('\u{feff}'))
        && root.remove("flownotch-status").is_some()
        && let Ok(serialized) = serde_json::to_string_pretty(&Value::Object(root))
    {
        fs::write(&agy_path, serialized)
            .map_err(|e| format!("Falha ao atualizar hooks.json: {e}"))?;
    }

    if let Some(claude_path) = claude_settings_path()
        && let Ok(content) = fs::read_to_string(&claude_path)
        && let Ok(Value::Object(mut root)) =
            serde_json::from_str::<Value>(content.trim_start_matches('\u{feff}'))
    {
        if let Some(hooks_map) = root.get_mut("hooks").and_then(|v| v.as_object_mut()) {
            for (_, v) in hooks_map.iter_mut() {
                if let Some(list) = v.as_array_mut() {
                    list.retain(|item| !item.to_string().contains("flownotch-hook.cmd"));
                }
            }
        }
        if let Ok(serialized) = serde_json::to_string_pretty(&Value::Object(root)) {
            let _ = fs::write(&claude_path, serialized);
        }
    }

    Ok(get_hook_status())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_antigravity_pre_tool_use_payload() {
        let raw = json!({
            "conversationId": "conv-123",
            "hookEventName": "PreToolUse",
            "cwd": "C:\\Users\\joaov\\Desktop\\flow-notch",
            "toolCall": {
                "name": "edit_file",
                "args": { "Path": "C:\\Users\\joaov\\Desktop\\flow-notch\\src\\volume.rs" }
            }
        });
        let ev = parse_incoming_payload(&raw, Some("Antigravity")).expect("should parse");
        assert_eq!(ev.agent, "Antigravity");
        assert_eq!(ev.project, "flow-notch");
        assert_eq!(ev.state, AgentActivityState::Working);
        assert_eq!(ev.detail, "Editando volume.rs");
    }

    #[test]
    fn parses_claude_stop_and_permission_payloads() {
        let stop = json!({
            "session_id": "s-1",
            "hook_event_name": "Stop",
            "cwd": "/repo/app"
        });
        let ev = parse_incoming_payload(&stop, None).expect("should parse stop");
        assert_eq!(ev.agent, "Claude Code");
        assert_eq!(ev.state, AgentActivityState::Done);

        let perm = json!({
            "session_id": "s-1",
            "hook_event_name": "PermissionRequest",
            "cwd": "/repo/app"
        });
        let ev2 = parse_incoming_payload(&perm, None).expect("should parse perm");
        assert_eq!(ev2.state, AgentActivityState::Waiting);
    }

    #[test]
    fn keeps_concurrent_projects_separate_without_explicit_session_id() {
        let ev1 = parse_incoming_payload(
            &json!({
                "hookEventName": "PreToolUse",
                "cwd": "C:\\code\\alpha",
                "toolCall": { "name": "read_file" }
            }),
            Some("Antigravity"),
        )
        .expect("ev1");

        let ev2 = parse_incoming_payload(
            &json!({
                "hookEventName": "PreToolUse",
                "cwd": "C:\\code\\beta",
                "toolCall": { "name": "edit_file" }
            }),
            Some("Antigravity"),
        )
        .expect("ev2");

        assert_ne!(ev1.session_id, ev2.session_id);
        assert_eq!(ev1.project, "alpha");
        assert_eq!(ev2.project, "beta");
    }

    #[test]
    fn sorts_active_sessions_before_done_sessions() {
        let now = 1_000_000;
        let mut map = HashMap::new();
        map.insert(
            "done-new".into(),
            AgentSession {
                id: "done-new".into(),
                agent: "Claude Code".into(),
                project: "alpha".into(),
                state: AgentActivityState::Done,
                detail: "Concluído".into(),
                started_at_ms: now - 5_000,
                updated_at_ms: now,
                recent_steps: vec![],
            },
        );
        map.insert(
            "working-older".into(),
            AgentSession {
                id: "working-older".into(),
                agent: "Antigravity".into(),
                project: "beta".into(),
                state: AgentActivityState::Working,
                detail: "Editando App.tsx".into(),
                started_at_ms: now - 30_000,
                updated_at_ms: now - 10_000,
                recent_steps: vec![],
            },
        );

        let payload = snapshot_and_prune(&mut map, now);
        assert_eq!(payload.sessions.len(), 2);
        assert_eq!(payload.sessions[0].id, "working-older");
        assert_eq!(payload.sessions[1].id, "done-new");
    }
}
