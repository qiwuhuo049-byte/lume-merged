//! v52 local island HTTP API (user: 加个接口在岛里面 2026-12-22).
//! Binds 127.0.0.1 ONLY. Miku / local scripts push quota, messages and
//! progress; state persists to island-api-state.json in app data and is
//! emitted to the renderer as `island:push` for instant Peek display.
//!
//!   GET  /health            -> {ok, port, version}
//!   GET  /state             -> current pushed state
//!   POST /quota             {remainingPercent|percentUsed|remainingText, resetDate}
//!   POST /message           {title, text, icon?, ms?}
//!   POST /progress          {id?, title, percent, done?}
//!   POST /push              {type:"quota|message|progress", ...}
//! POST requires header `x-lume-island: 1` + JSON body (<=16KB):
//! a random website in the browser cannot set that header without a
//! CORS preflight, which we never approve — so web pages can't push.

use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::net::TcpListener;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter};

pub const PORT: u16 = 17321;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ApiState {
    pub quota: Option<crate::win_extra::QuotaInfo>,
    pub quota_updated_at: String,
    pub message: Option<serde_json::Value>,
    pub progress: Option<serde_json::Value>,
}

static STATE: Mutex<Option<ApiState>> = Mutex::new(None);
static DATA_DIR: Mutex<Option<PathBuf>> = Mutex::new(None);

fn state_path() -> Option<PathBuf> {
    DATA_DIR.lock().ok()?.as_ref().map(|d| d.join("island-api-state.json"))
}

pub fn load_state() -> ApiState {
    if let Ok(g) = STATE.lock() {
        if let Some(s) = &*g { return s.clone(); }
    }
    let s: ApiState = state_path()
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();
    if let Ok(mut g) = STATE.lock() { *g = Some(s.clone()); }
    s
}

fn save_state(s: &ApiState) {
    if let Ok(mut g) = STATE.lock() { *g = Some(s.clone()); }
    if let Some(p) = state_path() {
        if let Some(parent) = p.parent() { let _ = std::fs::create_dir_all(parent); }
        let _ = std::fs::write(&p, serde_json::to_string_pretty(s).unwrap_or_default());
    }
}

/// Pushed quota wins over the file snapshot / built-in seed.
pub fn pushed_quota() -> Option<crate::win_extra::QuotaInfo> {
    load_state().quota
}

fn now_stamp() -> String {
    // Local-ish stamp (UTC+8) without a chrono dependency.
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64 + 8 * 3600)
        .unwrap_or(0);
    let days = secs.div_euclid(86400);
    let tod = secs.rem_euclid(86400);
    // civil from days (Hinnant)
    let z = days + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = if m <= 2 { y + 1 } else { y };
    format!("{y:04}-{m:02}-{d:02} {:02}:{:02}:{:02}", tod / 3600, (tod % 3600) / 60, tod % 60)
}

fn clamp_pct(v: f64) -> f64 { v.clamp(0.0, 100.0) }

/// Normalise a quota push body into QuotaInfo. Pure, unit-tested.
pub fn parse_quota(body: &serde_json::Value) -> Option<crate::win_extra::QuotaInfo> {
    let remaining = body.get("remainingPercent").and_then(|v| v.as_f64()).map(clamp_pct);
    let used = body.get("percentUsed").and_then(|v| v.as_f64()).map(clamp_pct);
    let remaining = remaining.or_else(|| used.map(|u| 100.0 - u));
    let text = body.get("remainingText").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
    if remaining.is_none() && text.is_empty() { return None; }
    let remaining_text = if !text.is_empty() { text }
        else { format!("额度剩 {}%", remaining.map(|r| format!("{}", r.round() as i64)).unwrap_or_else(|| "--".into())) };
    let reset = body.get("resetDate").or_else(|| body.get("resetAt"))
        .and_then(|v| v.as_str()).unwrap_or("").trim().chars().take(32).collect();
    Some(crate::win_extra::QuotaInfo {
        reset_date: reset,
        remaining_text,
        percent_used: used.or_else(|| remaining.map(|r| 100.0 - r)),
    })
}

fn clean_str(v: Option<&serde_json::Value>, max: usize) -> String {
    v.and_then(|x| x.as_str()).unwrap_or("").trim().chars().take(max).collect()
}

/// Apply one push; returns the event payload for the renderer.
pub fn apply_push(kind: &str, body: &serde_json::Value) -> Result<serde_json::Value, String> {
    let mut s = load_state();
    let payload = match kind {
        "quota" => {
            let q = parse_quota(body).ok_or("quota 需要 remainingPercent / percentUsed / remainingText")?;
            s.quota = Some(q.clone());
            s.quota_updated_at = now_stamp();
            serde_json::json!({"type":"quota","quota":q,"updatedAt":s.quota_updated_at})
        }
        "message" => {
            let title = clean_str(body.get("title"), 80);
            let text = clean_str(body.get("text").or_else(|| body.get("message")), 200);
            if title.is_empty() && text.is_empty() { return Err("message 需要 title 或 text".into()); }
            let msg = serde_json::json!({
                "title": if title.is_empty() { "Miku".to_string() } else { title },
                "text": text,
                "icon": clean_str(body.get("icon"), 4),
                "ms": body.get("ms").and_then(|v| v.as_u64()).unwrap_or(3500).clamp(1200, 15000),
                "at": now_stamp(),
            });
            s.message = Some(msg.clone());
            serde_json::json!({"type":"message","message":msg})
        }
        "progress" => {
            let title = clean_str(body.get("title"), 80);
            let pct = body.get("percent").and_then(|v| v.as_f64()).map(clamp_pct);
            if title.is_empty() && pct.is_none() { return Err("progress 需要 title 或 percent".into()); }
            let done = body.get("done").and_then(|v| v.as_bool()).unwrap_or(pct.map(|p| p >= 100.0).unwrap_or(false));
            let prog = serde_json::json!({
                "id": clean_str(body.get("id"), 48),
                "title": if title.is_empty() { "进度".to_string() } else { title },
                "percent": pct, "done": done, "at": now_stamp(),
            });
            s.progress = Some(prog.clone());
            serde_json::json!({"type":"progress","progress":prog})
        }
        _ => return Err(format!("unknown type: {kind}")),
    };
    save_state(&s);
    Ok(payload)
}

fn respond(stream: &mut std::net::TcpStream, code: u16, body: &str) {
    let reason = match code { 200 => "OK", 400 => "Bad Request", 403 => "Forbidden", 404 => "Not Found", _ => "Error" };
    let _ = write!(stream,
        "HTTP/1.1 {code} {reason}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len());
}

fn handle(app: &AppHandle, mut stream: std::net::TcpStream) {
    let _ = stream.set_read_timeout(Some(std::time::Duration::from_secs(5)));
    let mut buf = Vec::with_capacity(4096);
    let mut chunk = [0u8; 4096];
    // Read until header end + declared body (cap 32KB total).
    let (mut header_end, mut content_len) = (None::<usize>, 0usize);
    loop {
        match stream.read(&mut chunk) {
            Ok(0) => break,
            Ok(n) => {
                buf.extend_from_slice(&chunk[..n]);
                if buf.len() > 32 * 1024 { respond(&mut stream, 400, "{\"ok\":false,\"error\":\"too large\"}"); return; }
                if header_end.is_none() {
                    if let Some(pos) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
                        header_end = Some(pos + 4);
                        let head = String::from_utf8_lossy(&buf[..pos]).to_lowercase();
                        content_len = head.lines()
                            .find_map(|l| l.strip_prefix("content-length:"))
                            .and_then(|v| v.trim().parse().ok()).unwrap_or(0);
                        if content_len > 16 * 1024 { respond(&mut stream, 400, "{\"ok\":false,\"error\":\"body too large\"}"); return; }
                    }
                }
                if let Some(he) = header_end { if buf.len() >= he + content_len { break; } }
            }
            Err(_) => return,
        }
    }
    let Some(he) = header_end else { return };
    let head = String::from_utf8_lossy(&buf[..he]).to_string();
    let mut parts = head.split_whitespace();
    let method = parts.next().unwrap_or("");
    let path = parts.next().unwrap_or("").split('?').next().unwrap_or("").to_string();
    let head_l = head.to_lowercase();
    match (method, path.as_str()) {
        ("GET", "/health") => respond(&mut stream, 200,
            &serde_json::json!({"ok":true,"port":PORT,"bind":"127.0.0.1","version":env!("CARGO_PKG_VERSION")}).to_string()),
        ("GET", "/state") => {
            let s = load_state();
            respond(&mut stream, 200, &serde_json::json!({"ok":true,"state":s}).to_string());
        }
        ("POST", "/quota") | ("POST", "/message") | ("POST", "/progress") | ("POST", "/push") => {
            if !head_l.contains("x-lume-island:") {
                respond(&mut stream, 403, "{\"ok\":false,\"error\":\"missing x-lume-island header\"}");
                return;
            }
            let body: serde_json::Value = match serde_json::from_slice(&buf[he..he + content_len.min(buf.len() - he)]) {
                Ok(v) => v,
                Err(_) => { respond(&mut stream, 400, "{\"ok\":false,\"error\":\"invalid json\"}"); return; }
            };
            let kind = if path == "/push" {
                body.get("type").and_then(|v| v.as_str()).unwrap_or("").to_string()
            } else { path.trim_start_matches('/').to_string() };
            match apply_push(&kind, &body) {
                Ok(payload) => {
                    let _ = app.emit("island:push", payload.clone());
                    respond(&mut stream, 200, &serde_json::json!({"ok":true,"applied":payload}).to_string());
                }
                Err(e) => respond(&mut stream, 400,
                    &serde_json::json!({"ok":false,"error":e}).to_string()),
            }
        }
        _ => respond(&mut stream, 404,
            "{\"ok\":false,\"error\":\"not found\",\"routes\":[\"GET /health\",\"GET /state\",\"POST /quota\",\"POST /message\",\"POST /progress\",\"POST /push\"]}"),
    }
}

/// Start the listener thread. Failure (port taken) degrades silently:
/// the island keeps running, /health simply won't answer.
pub fn spawn(app: AppHandle, data_dir: PathBuf) {
    if let Ok(mut g) = DATA_DIR.lock() { *g = Some(data_dir); }
    let _ = load_state();
    std::thread::spawn(move || {
        let listener = match TcpListener::bind(("127.0.0.1", PORT)) {
            Ok(l) => l,
            Err(_) => return,
        };
        for stream in listener.incoming() {
            if let Ok(s) = stream {
                let app = app.clone();
                std::thread::spawn(move || {
                    let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| handle(&app, s)));
                });
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn quota_parse_variants() {
        let q = parse_quota(&serde_json::json!({"remainingPercent": 21, "resetDate": "12-22 20:08"})).unwrap();
        assert_eq!(q.remaining_text, "额度剩 21%");
        assert_eq!(q.percent_used, Some(79.0));
        let q = parse_quota(&serde_json::json!({"percentUsed": 30})).unwrap();
        assert_eq!(q.remaining_text, "额度剩 70%");
        let q = parse_quota(&serde_json::json!({"remainingText": "额度剩 5%", "resetAt": "01-01 00:00"})).unwrap();
        assert_eq!(q.reset_date, "01-01 00:00");
        assert!(parse_quota(&serde_json::json!({})).is_none());
        let q = parse_quota(&serde_json::json!({"remainingPercent": 250})).unwrap();
        assert_eq!(q.remaining_text, "额度剩 100%"); // clamped
    }

    #[test]
    fn push_validation() {
        assert!(apply_push("message", &serde_json::json!({})).is_err());
        assert!(apply_push("nope", &serde_json::json!({})).is_err());
        let p = apply_push("progress", &serde_json::json!({"title": "下载", "percent": 68})).unwrap();
        assert_eq!(p["progress"]["percent"], 68.0);
        assert_eq!(p["progress"]["done"], false);
    }
}
