use serde::Serialize;
use tauri_plugin_updater::UpdaterExt;
use crate::error::{AppError, AppResult};

const GITHUB_RELEASES_PAGE: &str = "https://github.com/Sagemtc/Lektio/releases";
const GITHUB_RELEASE_TAG_BASE: &str = "https://github.com/Sagemtc/Lektio/releases/tag";
const MAX_RELEASE_NOTES_CHARS: usize = 280;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_url: String,
    pub release_notes: Option<String>,
    pub asset_name: Option<String>,
    pub download_url: Option<String>,
    pub can_auto_install: bool,
    pub will_restart: bool,
}

fn trim_release_notes(body: Option<&str>) -> Option<String> {
    let cleaned = body?.trim();
    if cleaned.is_empty() {
        return None;
    }
    let single = cleaned
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>()
        .join(" ");
    if single.chars().count() <= MAX_RELEASE_NOTES_CHARS {
        return Some(single);
    }
    let truncated: String = single.chars().take(MAX_RELEASE_NOTES_CHARS).collect();
    Some(format!("{}…", truncated.trim_end()))
}

fn release_url_for_version(version: &str) -> String {
    let clean = version.trim().trim_start_matches(['v', 'V']);
    if clean.is_empty() {
        GITHUB_RELEASES_PAGE.to_string()
    } else {
        format!("{GITHUB_RELEASE_TAG_BASE}/v{clean}")
    }
}

#[cfg(any(target_os = "linux", test))]
fn find_system_setsid() -> Option<&'static str> {
    ["/usr/bin/setsid", "/bin/setsid"]
        .into_iter()
        .find(|candidate| std::path::Path::new(candidate).is_file())
}

#[cfg(any(target_os = "linux", test))]
fn build_setsid_relaunch_command(
    setsid_bin: &str,
    appimage_path: &std::path::Path,
) -> std::process::Command {
    let mut cmd = std::process::Command::new(setsid_bin);
    // Use `--` terminator so filenames beginning with `-` are never parsed as flags.
    cmd.arg("-f").arg("--").arg(appimage_path);
    cmd
}

#[cfg(any(target_os = "linux", test))]
fn strip_appimage_mount_paths(value: &str, old_appdir: Option<&str>) -> String {
    let trimmed_appdir = old_appdir.map(str::trim).filter(|s| !s.is_empty());
    value
        .split(':')
        .filter(|segment| {
            let s = segment.trim();
            if s.is_empty() {
                return false;
            }
            if s.contains("/tmp/.mount_") {
                return false;
            }
            if let Some(appdir) = trimmed_appdir {
                if s.starts_with(appdir) {
                    return false;
                }
            }
            true
        })
        .collect::<Vec<_>>()
        .join(":")
}

#[cfg(target_os = "linux")]
fn configure_clean_relaunch_command(
    cmd: &mut std::process::Command,
    parent: &std::path::Path,
) {
    use std::process::Stdio;

    let old_appdir = std::env::var("APPDIR").ok();
    cmd.current_dir(parent)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    for var in [
        "APPIMAGE",
        "APPDIR",
        "ARGV0",
        "OWD",
        "GTK_DATA_PREFIX",
        "GTK_EXE_PREFIX",
        "GTK_PATH",
        "GTK_IM_MODULE_FILE",
        "GSETTINGS_SCHEMA_DIR",
        "GI_TYPELIB_PATH",
        "GIO_MODULE_DIR",
    ] {
        cmd.env_remove(var);
    }

    for path_var in ["XDG_DATA_DIRS", "LD_LIBRARY_PATH", "PATH"] {
        if let Ok(current) = std::env::var(path_var) {
            let cleaned = strip_appimage_mount_paths(&current, old_appdir.as_deref());
            if cleaned.is_empty() {
                cmd.env_remove(path_var);
            } else {
                cmd.env(path_var, cleaned);
            }
        }
    }
}

fn can_auto_install_on_current_platform() -> bool {
    #[cfg(target_os = "linux")]
    {
        let Some(appimage_os) = std::env::var_os("APPIMAGE") else {
            return false;
        };
        let path = std::path::PathBuf::from(appimage_os);
        if !path.is_file() {
            return false;
        }
        let Some(parent) = path.parent() else {
            return false;
        };
        parent
            .metadata()
            .map(|m| !m.permissions().readonly())
            .unwrap_or(false)
    }

    #[cfg(any(target_os = "windows", target_os = "macos"))]
    {
        true
    }

    #[cfg(not(any(target_os = "linux", target_os = "windows", target_os = "macos")))]
    {
        false
    }
}

#[tauri::command]
pub fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
pub async fn check_for_updates(app: tauri::AppHandle) -> AppResult<UpdateCheckResult> {
    let current_version = env!("CARGO_PKG_VERSION").to_string();
    let updater = app
        .updater()
        .map_err(|e| AppError::Update(format!("Failed to initialize updater: {e}")))?;

    match updater.check().await {
        Ok(Some(update)) => {
            let can_auto_install = can_auto_install_on_current_platform();
            Ok(UpdateCheckResult {
                current_version: update.current_version,
                latest_version: update.version.clone(),
                update_available: true,
                release_url: release_url_for_version(&update.version),
                release_notes: trim_release_notes(update.body.as_deref()),
                asset_name: None,
                download_url: Some(update.download_url.to_string()),
                can_auto_install,
                will_restart: can_auto_install,
            })
        }
        Ok(None) => Ok(UpdateCheckResult {
            current_version: current_version.clone(),
            latest_version: current_version,
            update_available: false,
            release_url: GITHUB_RELEASES_PAGE.to_string(),
            release_notes: None,
            asset_name: None,
            download_url: None,
            can_auto_install: false,
            will_restart: false,
        }),
        Err(e) => Err(AppError::Update(format!("Could not check for updates: {e}"))),
    }
}

#[tauri::command]
pub async fn install_update(app: tauri::AppHandle) -> AppResult<()> {
    let updater = app
        .updater()
        .map_err(|e| AppError::Update(format!("Failed to initialize updater: {e}")))?;

    let update = updater
        .check()
        .await
        .map_err(|e| AppError::Update(format!("Could not verify available update: {e}")))?
        .ok_or_else(|| AppError::Update("You are already on the latest version.".to_string()))?;

    // Downloads, verifies the ed25519 minisign signature against tauri.conf.json pubkey,
    // and installs the update without a hardcoded 180s download timeout.
    update
        .download_and_install(|_chunk_length, _content_length| {}, || {})
        .await
        .map_err(|e| AppError::Update(format!("Failed to download or verify update: {e}")))?;

    #[cfg(target_os = "linux")]
    {
        use std::time::Duration;

        if let Some(appimage_os) = std::env::var_os("APPIMAGE") {
            let raw_path = std::path::PathBuf::from(appimage_os);
            if let Ok(appimage_path) = std::fs::canonicalize(&raw_path) {
                if appimage_path.is_file() {
                    if let Some(parent) = appimage_path.parent() {
                        let detached = if let Some(setsid_bin) = find_system_setsid() {
                            let mut setsid_cmd =
                                build_setsid_relaunch_command(setsid_bin, &appimage_path);
                            configure_clean_relaunch_command(&mut setsid_cmd, parent);
                            setsid_cmd
                                .status()
                                .map(|status| status.success())
                                .unwrap_or(false)
                        } else {
                            false
                        };

                        if !detached {
                            let mut direct_cmd = std::process::Command::new(&appimage_path);
                            configure_clean_relaunch_command(&mut direct_cmd, parent);
                            direct_cmd.spawn().map_err(|e| {
                                AppError::Update(format!(
                                    "Update installed, but restart failed: {e}"
                                ))
                            })?;
                            tokio::time::sleep(Duration::from_millis(250)).await;
                        }

                        app.exit(0);
                        return Ok(());
                    }
                }
            }
        }
    }

    app.restart();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_release_url_for_version() {
        assert_eq!(
            release_url_for_version("2.1.0"),
            "https://github.com/Sagemtc/Lektio/releases/tag/v2.1.0"
        );
        assert_eq!(
            release_url_for_version("v2.1.0"),
            "https://github.com/Sagemtc/Lektio/releases/tag/v2.1.0"
        );
        assert_eq!(release_url_for_version("   "), GITHUB_RELEASES_PAGE);
    }

    #[test]
    fn trims_long_release_notes_to_single_line() {
        assert_eq!(trim_release_notes(None), None);
        assert_eq!(trim_release_notes(Some("   \n  ")), None);
        assert_eq!(
            trim_release_notes(Some("Line 1\n\nLine 2")),
            Some("Line 1 Line 2".to_string())
        );
        let long = "a".repeat(MAX_RELEASE_NOTES_CHARS + 50);
        let trimmed = trim_release_notes(Some(&long)).expect("trimmed notes");
        assert!(trimmed.ends_with('…'));
        assert_eq!(trimmed.chars().count(), MAX_RELEASE_NOTES_CHARS + 1);
    }

    #[test]
    fn strips_stale_appimage_mount_paths_and_preserves_system_paths() {
        let raw = "/tmp/.mount_LektioXYZ/usr/share:/usr/local/share:/usr/share:/opt/custom/share";
        assert_eq!(
            strip_appimage_mount_paths(raw, Some("/tmp/.mount_LektioXYZ")),
            "/usr/local/share:/usr/share:/opt/custom/share"
        );
        assert_eq!(
            strip_appimage_mount_paths("/tmp/.mount_only/usr/lib", None),
            ""
        );
    }

    #[test]
    fn builds_setsid_command_with_option_terminator_for_hyphen_paths() {
        let cmd = build_setsid_relaunch_command(
            "/usr/bin/setsid",
            std::path::Path::new("/tmp/-Lektio.AppImage"),
        );
        let args: Vec<_> = cmd.get_args().collect();
        assert_eq!(args, vec!["-f", "--", "/tmp/-Lektio.AppImage"]);
    }
}
