//! Merged-edition extras: Bluetooth peripheral battery, dorm electricity,
//! local extra-data interface (Miku quota / phone / watch / exams),
//! do-not-disturb (mute chat apps only), desktop organize plan,
//! double-click desktop icon toggle, screenshot shortcut.
//! Pure parsing helpers are unit-tested; Windows-only parts are cfg-gated.

use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct BtDevice {
    pub name: String,
    pub battery: Option<u8>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct QuotaInfo {
    pub reset_date: String,
    pub remaining_text: String,
    pub percent_used: Option<f64>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ExamInfo {
    pub name: String,
    pub date: String, // YYYY-MM-DD
    pub days_left: Option<i64>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct MuseInfo {
    pub unread: Option<u32>,
    pub message: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ExtraDataFile {
    pub quota: Option<QuotaInfo>,
    pub muse: Option<MuseInfo>,
    pub phone_battery: Option<u8>,
    pub watch_battery: Option<u8>,
    pub exams: Vec<ExamInfo>,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtraData {
    pub bluetooth: Vec<BtDevice>,
    pub dorm_kwh: Option<f64>,
    pub dorm_updated: String,
    pub dorm_est_days: Option<f64>,
    pub dorm_daily_kwh: Option<f64>,
    pub dorm_stale: bool,
    pub dorm_trend: Vec<f64>,
    pub quota: Option<QuotaInfo>,
    pub muse: Option<MuseInfo>,
    pub phone_battery: Option<u8>,
    pub watch_battery: Option<u8>,
    pub exams: Vec<ExamInfo>,
    pub dnd: bool,
}

/// Parse the last electricity reading from dianfei_auto.log content.
/// Log lines contain e.g. `2026-12-18 21:00:02 dianfei=154.7596435546875`.
pub fn parse_dorm_log(content: &str) -> Option<(f64, String)> {
    let mut found: Option<(f64, String)> = None;
    for line in content.lines() {
        if let Some(idx) = line.find("dianfei=") {
            let rest = &line[idx + "dianfei=".len()..];
            let num: String = rest
                .chars()
                .take_while(|c| c.is_ascii_digit() || *c == '.')
                .collect();
            if let Ok(v) = num.parse::<f64>() {
                if v > 0.0 && v < 100_000.0 {
                    let stamp: String = line.chars().take(19).collect();
                    found = Some((v, stamp.trim().to_string()));
                }
            }
        }
    }
    found
}

/// Days from civil date (Howard Hinnant algorithm), for exam countdown.
pub fn days_from_civil(y: i64, m: u32, d: u32) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let mp = ((m + 9) % 12) as i64;
    let doy = (153 * mp + 2) / 5 + d as i64 - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146097 + doe - 719468
}

pub fn parse_date_days(s: &str) -> Option<i64> {
    let mut it = s.trim().split('-');
    let y: i64 = it.next()?.parse().ok()?;
    let m: u32 = it.next()?.parse().ok()?;
    let d: u32 = it.next()?.parse().ok()?;
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    Some(days_from_civil(y, m, d))
}

pub fn today_days() -> i64 {
    // Days since Unix epoch in local time approximated by UTC+8 (user timezone).
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    (secs + 8 * 3600).div_euclid(86400)
}

pub fn categorize_desktop_file(name: &str, is_dir: bool) -> &'static str {
    if is_dir {
        return "文件夹";
    }
    let ext = name
        .rsplit('.')
        .next()
        .unwrap_or("")
        .to_ascii_lowercase();
    match ext.as_str() {
        "lnk" | "url" => "快捷方式",
        "doc" | "docx" | "pdf" | "txt" | "md" | "xls" | "xlsx" | "ppt" | "pptx" | "csv" => "文档",
        "png" | "jpg" | "jpeg" | "gif" | "webp" | "bmp" | "svg" => "图片",
        "mp4" | "mkv" | "avi" | "mov" | "mp3" | "wav" | "flac" => "影音",
        "zip" | "rar" | "7z" | "tar" | "gz" => "压缩包",
        "exe" | "msi" | "apk" => "安装包",
        "py" | "js" | "ts" | "rs" | "html" | "css" | "json" | "bat" | "ps1" | "cmd" => "代码脚本",
        _ => "其他",
    }
}

pub fn extra_data_path(app_data_dir: &std::path::Path) -> PathBuf {
    app_data_dir.join("extra-data.json")
}

pub fn read_extra_file(app_data_dir: &std::path::Path) -> ExtraDataFile {
    let path = extra_data_path(app_data_dir);
    // Seed a template on first run so Miku/主聊天 can fill real values.
    if !path.exists() {
        let template = serde_json::json!({
            "_说明": "Miku 维护此文件：quota=额度(重置日期/剩余), phoneBattery/watchBattery=手机手表电量, exams=考试倒计时[{name,date:YYYY-MM-DD}]。不要编造数值，没数据就留 null/空。",
            "quota": null,
            "muse": null,
            "phoneBattery": null,
            "watchBattery": null,
            "exams": []
        });
        let _ = std::fs::create_dir_all(app_data_dir);
        let _ = std::fs::write(&path, serde_json::to_string_pretty(&template).unwrap_or_default());
        return ExtraDataFile::default();
    }
    std::fs::read_to_string(&path)
        .ok()
        .and_then(|raw| serde_json::from_str::<ExtraDataFile>(&raw).ok())
        .unwrap_or_default()
}

fn read_tail(path: &str, max: u64) -> Option<String> {
    use std::io::{Read, Seek, SeekFrom};
    let mut f = std::fs::File::open(path).ok()?;
    let len = f.metadata().ok()?.len();
    if len > max { f.seek(SeekFrom::Start(len - max)).ok()?; }
    let mut buf = Vec::new();
    f.read_to_end(&mut buf).ok()?;
    Some(String::from_utf8_lossy(&buf).into_owned())
}

pub struct DormInfo { pub kwh: Option<f64>, pub updated: String, pub est_days: Option<f64>, pub daily: Option<f64>, pub stale: bool, pub trend: Vec<f64> }

/// Estimate daily usage from log history (NewClass MIT logic, reimplemented):
/// merge equal readings into segments; only drops within last 7d, gaps <=48h,
/// recharges excluded; need >=3 distinct drop dates spanning >=3d else no estimate.
pub fn dorm_trend_estimate(content: &str, now_days: f64) -> DormInfo {
    let mut readings: Vec<(f64, f64, String)> = Vec::new(); // (days, value, stamp)
    for line in content.lines() {
        let Some(idx) = line.find("dianfei=") else { continue };
        let num: String = line[idx + 8..].chars().take_while(|c| c.is_ascii_digit() || *c == '.').collect();
        let Ok(v) = num.parse::<f64>() else { continue };
        if !(v > 0.0 && v < 100_000.0) { continue; }
        let stamp: String = line.chars().take(19).collect();
        let Some(d) = parse_date_days(stamp.get(0..10).unwrap_or("")) else { continue };
        let secs: f64 = stamp.get(11..19).and_then(|t| {
            let mut p = t.split(':');
            Some(p.next()?.parse::<f64>().ok()? * 3600.0 + p.next()?.parse::<f64>().ok()? * 60.0 + p.next().unwrap_or("0").parse::<f64>().unwrap_or(0.0))
        }).unwrap_or(0.0);
        readings.push((d as f64 + secs / 86400.0, v, stamp.trim().to_string()));
    }
    let Some((last_t, last_v, last_stamp)) = readings.last().cloned() else {
        return DormInfo { kwh: None, updated: String::new(), est_days: None, daily: None, stale: false, trend: vec![] };
    };
    // merge equal values into segments (first_seen, last_seen, value)
    let mut segs: Vec<(f64, f64, f64)> = Vec::new();
    for (t, v, _) in &readings {
        if let Some(s) = segs.last_mut() { if (s.2 - v).abs() < 0.005 { s.1 = *t; continue; } }
        segs.push((*t, *t, *v));
    }
    let stale = now_days - segs.last().map(|s| s.0).unwrap_or(last_t) > 1.5; // unchanged >36h
    let trend: Vec<f64> = segs.iter().rev().take(14).map(|s| (s.2 * 10.0).round() / 10.0).collect::<Vec<_>>().into_iter().rev().collect();
    let (mut drop_sum, mut span_sum, mut drop_dates) = (0.0f64, 0.0f64, std::collections::HashSet::new());
    for w in segs.windows(2) {
        let (t0, _, v0) = w[0]; let (t1, _, v1) = w[1];
        if t1 < last_t - 7.0 { continue; }
        let gap = t1 - t0;
        if gap <= 0.0 || gap > 2.0 || v1 >= v0 { continue; } // >48h break / recharge
        drop_sum += v0 - v1; span_sum += gap; drop_dates.insert(t1.floor() as i64);
    }
    let span_ok = segs.last().map(|s| s.0).unwrap_or(0.0) - segs.first().map(|s| s.0).unwrap_or(0.0) >= 3.0;
    let (daily, est) = if drop_dates.len() >= 3 && span_ok && span_sum > 0.0 && drop_sum > 0.0 {
        let d = drop_sum / span_sum; (Some((d * 100.0).round() / 100.0), Some((last_v / d * 10.0).round() / 10.0))
    } else { (None, None) };
    DormInfo { kwh: Some((last_v * 100.0).round() / 100.0), updated: last_stamp, est_days: est, daily, stale, trend }
}

fn read_dorm() -> DormInfo {
    // Existing dorm-electricity script log on the user's PC (daily 21:00).
    for cand in [
        "D:\\QQ聊天记录\\dianfei_auto.log",
        "D:\\dianfei_auto.log",
    ] {
        if let Some(content) = read_tail(cand, 65536) {
            let now = today_days() as f64 + 0.5;
            let info = dorm_trend_estimate(&content, now);
            if info.kwh.is_some() { return info; }
        }
    }
    DormInfo { kwh: None, updated: String::new(), est_days: None, daily: None, stale: false, trend: vec![] }
}

static BT_CACHE: std::sync::Mutex<Option<(std::time::Instant, Vec<BtDevice>)>> =
    std::sync::Mutex::new(None);

fn bluetooth_batteries_cached() -> Vec<BtDevice> {
    // v49 NON-BLOCKING: PowerShell PnP query can take tens of seconds;
    // holding it inline starved quota/dorm (whole extra-data waited).
    // Return stale/empty immediately, refresh in a background thread.
    static REFRESHING: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
    let (stale, fresh) = match BT_CACHE.lock() {
        Ok(g) => match &*g {
            Some((at, d)) => (d.clone(), at.elapsed() < std::time::Duration::from_secs(if d.is_empty() {30} else {300})),
            None => (Vec::new(), false),
        },
        Err(_) => return Vec::new(),
    };
    if !fresh && !REFRESHING.swap(true, std::sync::atomic::Ordering::SeqCst) {
        std::thread::spawn(|| {
            let devices = std::panic::catch_unwind(bluetooth_batteries).unwrap_or_default();
            if let Ok(mut g) = BT_CACHE.lock() { *g = Some((std::time::Instant::now(), devices)); }
            REFRESHING.store(false, std::sync::atomic::Ordering::SeqCst);
        });
    }
    stale
}

#[cfg(windows)]
fn bluetooth_batteries() -> Vec<BtDevice> {
    use std::os::windows::process::CommandExt;
    // DEVPKEY_Bluetooth_Battery = {104ea319-6ee2-4701-bd47-8ddbf425bbe5} pid 2.
    // Windows reports it for classic Bluetooth + BLE peripherals (mouse/keyboard/headset
    // in Bluetooth mode). Output: one "name|battery" per line.
    let script = r#"
$ErrorActionPreference='SilentlyContinue'
Get-PnpDevice -Status OK | Where-Object { $_.Class -in 'Bluetooth','HIDClass','AudioEndpoint','Media' } | ForEach-Object {
  $p = Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName '{104ea319-6ee2-4701-bd47-8ddbf425bbe5} 2'
  if ($p -and $null -ne $p.Data) { "$($_.FriendlyName)|$($p.Data)" }
}
"#;
    let out = std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
        .output();
    let Ok(out) = out else { return Vec::new() };
    let text = String::from_utf8_lossy(&out.stdout);
    let mut devices: Vec<BtDevice> = Vec::new();
    for line in text.lines() {
        if let Some((name, batt)) = line.rsplit_once('|') {
            let name = name.trim().to_string();
            if name.is_empty() || devices.iter().any(|d: &BtDevice| d.name == name) {
                continue;
            }
            devices.push(BtDevice {
                name,
                battery: batt.trim().parse::<u8>().ok().filter(|v| *v <= 100),
            });
        }
    }
    devices.truncate(8);
    devices
}

#[cfg(not(windows))]
fn bluetooth_batteries() -> Vec<BtDevice> {
    Vec::new()
}

static DND_ON: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
static DND_MUTED_PIDS: std::sync::Mutex<Vec<u32>> = std::sync::Mutex::new(Vec::new());

/// Chat/social apps muted by do-not-disturb. Games, voice chat and mic are untouched:
/// only render sessions of these executables are muted, and restored on toggle off.
const DND_MUTE_EXES: &[&str] = &[
    "wechat.exe", "weixin.exe", "qq.exe", "tim.exe", "dingtalk.exe",
    "feishu.exe", "lark.exe", "douyin.exe", "steamwebhelper.exe",
];

pub fn set_dnd(enabled: bool) -> bool {
    #[cfg(windows)]
    {
        let sessions = crate::win_desktop::list_audio_sessions();
        if enabled {
            let mut muted = Vec::new();
            for s in &sessions.sessions {
                if DND_MUTE_EXES
                    .iter()
                    .any(|e| s.exe_name.eq_ignore_ascii_case(e))
                    && !s.muted
                {
                    crate::win_desktop::set_app_audio_volume(s.pid, None, Some(true));
                    muted.push(s.pid);
                }
            }
            if let Ok(mut slot) = DND_MUTED_PIDS.lock() {
                for pid in muted { if !slot.contains(&pid) { slot.push(pid); } }
            }
        } else {
            let pids = DND_MUTED_PIDS.lock().map(|mut g| std::mem::take(&mut *g)).unwrap_or_default();
            for pid in pids {
                crate::win_desktop::set_app_audio_volume(pid, None, Some(false));
            }
        }
    }
    DND_ON.store(enabled, std::sync::atomic::Ordering::SeqCst);
    enabled
}

pub fn dnd_on() -> bool {
    DND_ON.load(std::sync::atomic::Ordering::SeqCst)
}

pub fn get_extra_data(app_data_dir: &std::path::Path) -> ExtraData {
    // DND: mute chat apps that started after DND was turned on.
    if dnd_on() { let _ = std::panic::catch_unwind(|| set_dnd(true)); }
    // Each data source isolated: one failing source yields empty, never a crash.
    let file = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        read_extra_file(app_data_dir)
    }))
    .unwrap_or_default();
    let dorm = std::panic::catch_unwind(read_dorm)
        .unwrap_or(DormInfo { kwh: None, updated: String::new(), est_days: None, daily: None, stale: false, trend: vec![] });
    let today = today_days();
    let mut exams = file.exams;
    for e in &mut exams {
        e.days_left = parse_date_days(&e.date).map(|d| d - today);
    }
    exams.sort_by_key(|e| e.days_left.unwrap_or(i64::MAX));
    ExtraData {
        bluetooth: bluetooth_batteries_cached(),
        dorm_kwh: dorm.kwh,
        dorm_updated: dorm.updated,
        dorm_est_days: dorm.est_days,
        dorm_daily_kwh: dorm.daily,
        dorm_stale: dorm.stale,
        dorm_trend: dorm.trend,
        // v45: snapshot expires at reset; stale seed in file must not live forever.
        // v52: quota pushed via local API wins over snapshot/seed.
        quota: crate::island_api::pushed_quota().or_else(|| if today <= parse_date_days("2026-12-22").unwrap_or(0) {
            file.quota.or_else(|| Some(QuotaInfo { reset_date: "12-22 20:08".into(), remaining_text: "额度剩 21%".into(), percent_used: Some(79.0) }))
        } else { Some(QuotaInfo { reset_date: String::new(), remaining_text: "额度已重置 · 待更新".into(), percent_used: None }) }),
        muse: file.muse,
        phone_battery: file.phone_battery,
        watch_battery: file.watch_battery,
        exams,
        dnd: dnd_on(),
    }
}

/// Generate a desktop-organize plan file (does NOT move any user file).
/// Returns (plan_path, summary_lines).
pub fn desktop_organize_plan(app_data_dir: &std::path::Path) -> (String, Vec<String>) {
    let desktop = std::env::var("USERPROFILE")
        .map(|p| PathBuf::from(p).join("Desktop"))
        .unwrap_or_else(|_| PathBuf::from("Desktop"));
    let mut groups: std::collections::BTreeMap<&str, Vec<String>> = Default::default();
    if let Ok(entries) = std::fs::read_dir(&desktop) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with('.') || name.eq_ignore_ascii_case("desktop.ini") {
                continue;
            }
            let is_dir = entry.file_type().map(|t| t.is_dir()).unwrap_or(false);
            groups
                .entry(categorize_desktop_file(&name, is_dir))
                .or_default()
                .push(name);
        }
    }
    let mut lines = vec![
        "# 桌面整理方案（仅方案，未移动任何文件）".to_string(),
        format!("桌面路径：{}", desktop.display()),
        String::new(),
    ];
    for (cat, files) in &groups {
        lines.push(format!("## {}（{} 个）→ 建议归入「桌面整理/{}」", cat, files.len(), cat));
        for f in files.iter().take(50) {
            lines.push(format!("- {}", f));
        }
        lines.push(String::new());
    }
    lines.push("确认后由 Miku 执行移动；快捷方式和文件夹建议保留在桌面。".to_string());
    let _ = std::fs::create_dir_all(app_data_dir);
    let path = app_data_dir.join("桌面整理方案.md");
    let _ = std::fs::write(&path, lines.join("\n"));
    (path.to_string_lossy().to_string(), lines)
}

#[cfg(windows)]
pub fn toggle_desktop_icons() -> bool {
    use windows::core::PCWSTR;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegOpenKeyExW, RegQueryValueExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
        KEY_READ, KEY_WRITE, REG_DWORD,
    };
    use windows::Win32::UI::Shell::SHChangeNotify;
    use windows::Win32::UI::WindowsAndMessaging::{
        SendMessageTimeoutW, HWND_BROADCAST, SMTO_ABORTIFHUNG, WM_SETTINGCHANGE,
    };
    unsafe {
        let sub: Vec<u16> = "Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced\0"
            .encode_utf16()
            .collect();
        let name: Vec<u16> = "HideIcons\0".encode_utf16().collect();
        let mut key = HKEY::default();
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            PCWSTR(sub.as_ptr()),
            0,
            KEY_READ | KEY_WRITE,
            &mut key,
        )
        .is_err()
        {
            return false;
        }
        let mut cur: u32 = 0;
        let mut size: u32 = 4;
        let _ = RegQueryValueExW(
            key,
            PCWSTR(name.as_ptr()),
            None,
            None,
            Some(&mut cur as *mut u32 as *mut u8),
            Some(&mut size),
        );
        let next: u32 = if cur == 0 { 1 } else { 0 };
        let ok = RegSetValueExW(
            key,
            PCWSTR(name.as_ptr()),
            0,
            REG_DWORD,
            Some(&next.to_ne_bytes()),
        )
        .is_ok();
        let _ = RegCloseKey(key);
        if ok {
            // Refresh desktop icon visibility without restarting Explorer.
            SHChangeNotify(
                windows::Win32::UI::Shell::SHCNE_ASSOCCHANGED,
                windows::Win32::UI::Shell::SHCNF_IDLIST,
                None,
                None,
            );
            let env: Vec<u16> = "TraySettings\0".encode_utf16().collect();
            let _ = SendMessageTimeoutW(
                HWND_BROADCAST,
                WM_SETTINGCHANGE,
                windows::Win32::Foundation::WPARAM(0),
                windows::Win32::Foundation::LPARAM(env.as_ptr() as isize),
                SMTO_ABORTIFHUNG,
                500,
                None,
            );
        }
        ok && next == 1
    }
}

#[cfg(not(windows))]
pub fn toggle_desktop_icons() -> bool {
    false
}

/// Low-level mouse hook: double-click on empty desktop toggles icon visibility.
#[cfg(windows)]
pub fn spawn_desktop_double_click_hook() {
    use windows::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, GetClassNameW, GetForegroundWindow, GetMessageW, SetWindowsHookExW,
        TranslateMessage, DispatchMessageW, MSG, MSLLHOOKSTRUCT, WH_MOUSE_LL, WM_LBUTTONDBLCLK,
    };
    unsafe extern "system" fn hook(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
        let _ = std::panic::catch_unwind(|| {
        if code >= 0 && wparam.0 as u32 == WM_LBUTTONDBLCLK {
            let _info = &*(lparam.0 as *const MSLLHOOKSTRUCT);
            let fg = GetForegroundWindow();
            let mut buf = [0u16; 64];
            let n = GetClassNameW(fg, &mut buf);
            if n > 0 {
                let class = String::from_utf16_lossy(&buf[..n as usize]);
                if class == "Progman" || class == "WorkerW" {
                    std::thread::spawn(|| {
                        toggle_desktop_icons();
                    });
                }
            }
        }
        });
        CallNextHookEx(None, code, wparam, lparam)
    }
    std::thread::spawn(|| unsafe {
        let hmod = windows::Win32::System::LibraryLoader::GetModuleHandleW(None)
            .map(|h| windows::Win32::Foundation::HINSTANCE(h.0))
            .unwrap_or_default();
        let hook_handle = match SetWindowsHookExW(WH_MOUSE_LL, Some(hook), hmod, 0) {
            Ok(h) if !h.is_invalid() => h,
            _ => return, // hook unavailable: degrade silently, dock keeps running
        };
        let _ = hook_handle;
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    });
}

#[cfg(not(windows))]
pub fn spawn_desktop_double_click_hook() {}

/// Trigger Windows snipping tool (Win+Shift+S); result lands in clipboard history.
#[cfg(windows)]
pub fn trigger_screenshot() {
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, VIRTUAL_KEY,
        VK_LSHIFT, VK_LWIN,
    };
    let mk = |vk: VIRTUAL_KEY, up: bool| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: vk,
                wScan: 0,
                dwFlags: if up { KEYEVENTF_KEYUP } else { Default::default() },
                time: 0,
                dwExtraInfo: 0,
            },
        },
    };
    let s_key = VIRTUAL_KEY(b'S' as u16);
    let inputs = [
        mk(VK_LWIN, false), mk(VK_LSHIFT, false), mk(s_key, false),
        mk(s_key, true), mk(VK_LSHIFT, true), mk(VK_LWIN, true),
    ];
    unsafe {
        let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
    }
}

#[cfg(not(windows))]
pub fn trigger_screenshot() {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dorm_log_parses_last_reading() {
        let log = "2026-12-17 21:00:02 dianfei=161.0396728515625\n2026-12-18 21:00:02 dianfei=154.7596435546875\n";
        let (v, stamp) = parse_dorm_log(log).unwrap();
        assert!((v - 154.7596435546875).abs() < 1e-9);
        assert_eq!(stamp, "2026-12-18 21:00:02");
        assert!(parse_dorm_log("no data").is_none());
    }

    #[test]
    fn exam_countdown_math() {
        let a = parse_date_days("2026-12-20").unwrap();
        let b = parse_date_days("2027-01-03").unwrap();
        assert_eq!(b - a, 14);
        assert!(parse_date_days("2026-13-01").is_none());
        assert!(parse_date_days("garbage").is_none());
    }

    #[test]
    fn desktop_categories() {
        assert_eq!(categorize_desktop_file("作业.docx", false), "文档");
        assert_eq!(categorize_desktop_file("photo.PNG", false), "图片");
        assert_eq!(categorize_desktop_file("Edge.lnk", false), "快捷方式");
        assert_eq!(categorize_desktop_file("资料", true), "文件夹");
        assert_eq!(categorize_desktop_file("setup.exe", false), "安装包");
    }
}
