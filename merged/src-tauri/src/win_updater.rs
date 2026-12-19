//! Lume Merged has no online update channel yet: update checks are a local
//! no-op so the app never contacts any third-party release server.
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub ok: bool,
    pub up_to_date: bool,
    pub has_update: bool,
    pub update_available: bool,
    pub current_version: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub latest_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub release_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub release_notes: Option<String>,
    pub install_kind: String,
    pub can_auto_update: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub asset_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub asset_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub asset_size: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub checksums_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallUpdateRequest {
    pub version: String,
    pub install_kind: String,
    pub asset_name: String,
    pub asset_url: String,
    #[serde(default)]
    pub checksums_url: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallUpdateResult {
    pub ok: bool,
    pub restarting: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

pub fn detect_install_kind() -> &'static str { "nsis" }

pub fn cleanup_old_portable_backup() {}

pub fn cancel_update() {}

pub fn check_latest_release(current_version: &str) -> UpdateCheckResult {
    UpdateCheckResult {
        ok: true,
        up_to_date: true,
        has_update: false,
        update_available: false,
        current_version: current_version.to_string(),
        latest_version: None,
        release_url: None,
        release_notes: None,
        install_kind: detect_install_kind().to_string(),
        can_auto_update: false,
        asset_name: None,
        asset_url: None,
        asset_size: None,
        checksums_url: None,
        message: Some("Lume Merged 暂无在线更新通道".into()),
    }
}

pub fn download_and_install_update<F: FnOnce()>(
    _app: &tauri::AppHandle,
    _current_version: &str,
    _req: &InstallUpdateRequest,
    _cleanup: F,
) -> InstallUpdateResult {
    InstallUpdateResult {
        ok: false,
        restarting: false,
        canceled: None,
        message: Some("Lume Merged 暂无在线更新通道".into()),
    }
}
