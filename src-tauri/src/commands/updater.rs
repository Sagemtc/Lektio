use std::collections::HashSet;
use std::time::Duration;
use regex::Regex;
use serde::{Deserialize, Serialize};
use crate::error::{AppError, AppResult};

const GITHUB_LATEST_RELEASE_URL: &str =
    "https://api.github.com/repos/Sagemtc/Lektio/releases/latest";
const GITHUB_LATEST_WEB_URL: &str =
    "https://github.com/Sagemtc/Lektio/releases/latest";
const GITHUB_REPO_WEB_BASE: &str = "https://github.com/Sagemtc/Lektio";
const GITHUB_RELEASES_PAGE: &str = "https://github.com/Sagemtc/Lektio/releases";

const TRUSTED_DOWNLOAD_PREFIXES: &[&str] = &[
    "https://github.com/Sagemtc/Lektio/",
    "https://objects.githubusercontent.com/",
    "https://release-assets.githubusercontent.com/",
];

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

#[derive(Debug, Clone, Deserialize)]
struct ReleaseAsset {
    name: String,
    browser_download_url: String,
}

#[derive(Debug, Deserialize)]
struct GitHubRelease {
    tag_name: String,
    html_url: String,
    body: Option<String>,
    #[serde(default)]
    assets: Vec<ReleaseAsset>,
}

fn parse_semver(raw: &str) -> Option<(u64, u64, u64, bool)> {
    let trimmed = raw.trim().trim_start_matches(['v', 'V']);
    if trimmed.is_empty() {
        return None;
    }
    let (core, is_stable) = match trimmed.split_once('-') {
        Some((c, _)) => (c, false),
        None => (trimmed, true),
    };
    let mut parts = core.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts.next()?.parse::<u64>().ok()?;
    let patch = parts.next()?.parse::<u64>().ok()?;
    if parts.next().is_some() {
        return None;
    }
    Some((major, minor, patch, is_stable))
}

fn is_newer_version(current: &str, latest: &str) -> bool {
    match (parse_semver(current), parse_semver(latest)) {
        (Some(cur), Some(lat)) => lat > cur,
        _ => false,
    }
}

fn is_trusted_download_url(url: &str) -> bool {
    if !url.starts_with("https://") {
        return false;
    }
    TRUSTED_DOWNLOAD_PREFIXES
        .iter()
        .any(|prefix| url.starts_with(prefix))
}

fn is_trusted_redirect_host(url: &reqwest::Url) -> bool {
    if url.scheme() != "https" {
        return false;
    }
    matches!(
        url.host_str(),
        Some("github.com")
            | Some("objects.githubusercontent.com")
            | Some("release-assets.githubusercontent.com")
    )
}

fn sanitize_asset_filename(name: &str) -> Option<String> {
    let trimmed = name.trim();
    if trimmed.is_empty()
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains("..")
        || trimmed.contains('\0')
    {
        return None;
    }
    Some(trimmed.to_string())
}

fn select_platform_asset<'a>(
    assets: &'a [ReleaseAsset],
    target_os: &str,
    target_arch: &str,
) -> Option<&'a ReleaseAsset> {
    match target_os {
        "linux" => {
            let arch_hints: &[&str] = match target_arch {
                "x86_64" => &["amd64", "x86_64"],
                "aarch64" => &["aarch64", "arm64"],
                _ => &[],
            };
            assets
                .iter()
                .find(|a| {
                    let lower = a.name.to_lowercase();
                    lower.ends_with(".appimage")
                        && arch_hints.iter().any(|hint| lower.contains(hint))
                })
                .or_else(|| {
                    assets
                        .iter()
                        .find(|a| a.name.to_lowercase().ends_with(".appimage"))
                })
        }
        "windows" => assets
            .iter()
            .find(|a| a.name.to_lowercase().ends_with(".exe"))
            .or_else(|| assets.iter().find(|a| a.name.to_lowercase().ends_with(".msi"))),
        "macos" => assets
            .iter()
            .find(|a| a.name.to_lowercase().ends_with(".dmg")),
        _ => None,
    }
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

fn can_install_on_current_platform(asset: &ReleaseAsset) -> bool {
    if !is_trusted_download_url(&asset.browser_download_url) {
        return false;
    }
    let lower = asset.name.to_lowercase();

    #[cfg(target_os = "linux")]
    {
        if !lower.ends_with(".appimage") {
            return false;
        }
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

    #[cfg(target_os = "windows")]
    {
        lower.ends_with(".exe") || lower.ends_with(".msi")
    }

    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    {
        let _ = lower;
        false
    }
}

fn extract_tag_from_release_url(url: &str) -> Option<String> {
    let prefix = format!("{GITHUB_REPO_WEB_BASE}/releases/tag/");
    let rest = url.trim().strip_prefix(&prefix)?;
    let before_query = rest.split(['?', '#']).next().unwrap_or("");
    let tag = before_query.trim_end_matches('/').trim();
    if tag.is_empty() || tag.contains('/') || tag.contains('\\') || tag.contains("..") {
        return None;
    }
    Some(tag.to_string())
}

fn parse_expanded_assets_html(html: &str, tag: &str) -> Vec<ReleaseAsset> {
    let escaped_tag = regex::escape(tag);
    let pattern = format!(r#"href="/Sagemtc/Lektio/releases/download/{escaped_tag}/([^"?#]+)""#);
    let Ok(re) = Regex::new(&pattern) else {
        return Vec::new();
    };

    let mut seen = HashSet::new();
    let mut assets = Vec::new();

    for caps in re.captures_iter(html) {
        let Some(raw_name) = caps.get(1).map(|m| m.as_str()) else {
            continue;
        };
        let Some(name) = sanitize_asset_filename(raw_name) else {
            continue;
        };
        if !seen.insert(name.clone()) {
            continue;
        }
        let browser_download_url =
            format!("{GITHUB_REPO_WEB_BASE}/releases/download/{tag}/{name}");
        assets.push(ReleaseAsset {
            name,
            browser_download_url,
        });
    }

    assets
}

fn build_update_check_result(
    current_version: String,
    release: GitHubRelease,
) -> UpdateCheckResult {
    let latest_version = release
        .tag_name
        .trim()
        .trim_start_matches(['v', 'V'])
        .to_string();
    let update_available = is_newer_version(&current_version, &release.tag_name);

    let selected = if update_available {
        select_platform_asset(&release.assets, std::env::consts::OS, std::env::consts::ARCH)
    } else {
        None
    };

    let can_auto_install = selected.is_some_and(can_install_on_current_platform);
    let release_url = if release
        .html_url
        .starts_with(&format!("{GITHUB_REPO_WEB_BASE}/"))
    {
        release.html_url
    } else {
        GITHUB_RELEASES_PAGE.to_string()
    };

    UpdateCheckResult {
        current_version,
        latest_version,
        update_available,
        release_url,
        release_notes: trim_release_notes(release.body.as_deref()),
        asset_name: selected.map(|a| a.name.clone()),
        download_url: selected
            .filter(|a| is_trusted_download_url(&a.browser_download_url))
            .map(|a| a.browser_download_url.clone()),
        can_auto_install,
        will_restart: can_auto_install,
    }
}

async fn fetch_latest_release_via_web(
    client: &reqwest::Client,
    user_agent: &str,
) -> AppResult<Option<GitHubRelease>> {
    let resp = client
        .get(GITHUB_LATEST_WEB_URL)
        .header("User-Agent", user_agent)
        .send()
        .await
        .map_err(|e| AppError::Update(format!("Could not reach GitHub releases page: {e}")))?;

    if resp.status() == reqwest::StatusCode::NOT_FOUND {
        return Ok(None);
    }

    if !resp.status().is_success() {
        return Err(AppError::Update(format!(
            "GitHub web fallback failed (HTTP {}).",
            resp.status().as_u16()
        )));
    }

    let final_url = resp.url().as_str().to_string();
    let Some(tag_name) = extract_tag_from_release_url(&final_url) else {
        return Ok(None);
    };

    let expanded_url = format!("{GITHUB_REPO_WEB_BASE}/releases/expanded_assets/{tag_name}");
    let assets_resp = client
        .get(&expanded_url)
        .header("User-Agent", user_agent)
        .send()
        .await
        .map_err(|e| AppError::Update(format!("Failed to fetch release assets list: {e}")))?;

    let assets = if assets_resp.status().is_success() {
        let html = assets_resp.text().await.unwrap_or_default();
        parse_expanded_assets_html(&html, &tag_name)
    } else {
        Vec::new()
    };

    Ok(Some(GitHubRelease {
        html_url: format!("{GITHUB_REPO_WEB_BASE}/releases/tag/{tag_name}"),
        tag_name,
        body: None,
        assets,
    }))
}

#[tauri::command]
pub fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
pub async fn check_for_updates() -> AppResult<UpdateCheckResult> {
    let current_version = env!("CARGO_PKG_VERSION").to_string();
    let user_agent = format!("Lektio-Desktop/{current_version}");

    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(12))
        .build()
        .map_err(|e| AppError::Update(format!("Failed to initialize HTTP client: {e}")))?;

    let api_error_msg: Option<String> = match client
        .get(GITHUB_LATEST_RELEASE_URL)
        .header("User-Agent", &user_agent)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
    {
        Ok(resp) if resp.status() == reqwest::StatusCode::NOT_FOUND => {
            return Ok(UpdateCheckResult {
                current_version: current_version.clone(),
                latest_version: current_version,
                update_available: false,
                release_url: GITHUB_RELEASES_PAGE.to_string(),
                release_notes: None,
                asset_name: None,
                download_url: None,
                can_auto_install: false,
                will_restart: false,
            });
        }
        Ok(resp) if resp.status().is_success() => {
            match resp.json::<GitHubRelease>().await {
                Ok(release) => return Ok(build_update_check_result(current_version, release)),
                Err(e) => Some(format!("Invalid release metadata: {e}")),
            }
        }
        Ok(resp) => {
            let code = resp.status().as_u16();
            if code == 403 || code == 429 {
                Some(format!(
                    "Update check failed (HTTP {code} — GitHub API rate limit reached)."
                ))
            } else {
                Some(format!("Update check failed (HTTP {code})."))
            }
        }
        Err(e) => Some(format!("Could not reach update server: {e}")),
    };

    // Fallback to github.com web endpoints to avoid unauthenticated api.github.com 403 rate limits.
    match fetch_latest_release_via_web(&client, &user_agent).await {
        Ok(Some(release)) => Ok(build_update_check_result(current_version, release)),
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
        Err(web_err) => Err(AppError::Update(
            api_error_msg.unwrap_or_else(|| web_err.to_string()),
        )),
    }
}

#[tauri::command]
pub async fn install_update(
    app: tauri::AppHandle,
    download_url: String,
    asset_name: String,
) -> AppResult<()> {
    if !is_trusted_download_url(&download_url) {
        return Err(AppError::Update(
            "Refused to download update from an untrusted URL.".to_string(),
        ));
    }

    let safe_name = sanitize_asset_filename(&asset_name)
        .ok_or_else(|| AppError::Update("Invalid update filename.".to_string()))?;

    let user_agent = format!("Lektio-Desktop/{}", env!("CARGO_PKG_VERSION"));
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(180))
        .build()
        .map_err(|e| AppError::Update(format!("Failed to initialize download client: {e}")))?;

    let resp = client
        .get(&download_url)
        .header("User-Agent", &user_agent)
        .send()
        .await
        .map_err(|e| AppError::Update(format!("Failed to download update: {e}")))?;

    if !is_trusted_redirect_host(resp.url()) {
        return Err(AppError::Update(
            "Update download redirected to an untrusted host.".to_string(),
        ));
    }

    if !resp.status().is_success() {
        return Err(AppError::Update(format!(
            "Update download failed (HTTP {}).",
            resp.status().as_u16()
        )));
    }

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| AppError::Update(format!("Failed to read update payload: {e}")))?;

    if bytes.is_empty() {
        return Err(AppError::Update(
            "Downloaded update file is empty.".to_string(),
        ));
    }

    #[cfg(target_os = "linux")]
    {
        use std::io::Write;
        use std::os::unix::fs::PermissionsExt;

        let appimage_os = std::env::var_os("APPIMAGE").ok_or_else(|| {
            AppError::Update(
                "Automatic replacement is only available when running as an AppImage.".to_string(),
            )
        })?;
        let appimage_path = std::path::PathBuf::from(appimage_os);
        let parent = appimage_path.parent().ok_or_else(|| {
            AppError::Update("Could not determine AppImage directory.".to_string())
        })?;
        let tmp_path = parent.join(format!(".{safe_name}.update.tmp"));

        let write_result = (|| -> std::io::Result<()> {
            let mut file = std::fs::File::create(&tmp_path)?;
            file.write_all(&bytes)?;
            file.flush()?;
            let mut perms = file.metadata()?.permissions();
            perms.set_mode(0o755);
            std::fs::set_permissions(&tmp_path, perms)?;
            std::fs::rename(&tmp_path, &appimage_path)?;
            Ok(())
        })();

        if let Err(err) = write_result {
            let _ = std::fs::remove_file(&tmp_path);
            return Err(AppError::Update(format!(
                "Failed to replace AppImage: {err}"
            )));
        }

        let mut setsid_cmd = std::process::Command::new("setsid");
        setsid_cmd.arg("-f").arg(&appimage_path);
        configure_clean_relaunch_command(&mut setsid_cmd, parent);

        let detached = setsid_cmd
            .status()
            .map(|status| status.success())
            .unwrap_or(false);

        if !detached {
            let mut direct_cmd = std::process::Command::new(&appimage_path);
            configure_clean_relaunch_command(&mut direct_cmd, parent);
            direct_cmd.spawn().map_err(|e| {
                AppError::Update(format!("Update installed, but restart failed: {e}"))
            })?;
            tokio::time::sleep(Duration::from_millis(250)).await;
        }

        app.exit(0);
        Ok(())
    }

    #[cfg(target_os = "windows")]
    {
        let installer_path = std::env::temp_dir().join(&safe_name);
        std::fs::write(&installer_path, &bytes)
            .map_err(|e| AppError::Update(format!("Failed to save installer: {e}")))?;

        let launch_result = if safe_name.to_lowercase().ends_with(".msi") {
            std::process::Command::new("msiexec")
                .arg("/i")
                .arg(&installer_path)
                .spawn()
        } else {
            std::process::Command::new(&installer_path).spawn()
        };

        launch_result.map_err(|e| {
            AppError::Update(format!("Installer downloaded, but launch failed: {e}"))
        })?;

        app.exit(0);
        Ok(())
    }

    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    {
        let _ = (app, bytes, safe_name);
        Err(AppError::Update(
            "Automatic installation is not supported on this platform. Please download from GitHub Releases."
                .to_string(),
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_semver_versions_accurately() {
        assert!(is_newer_version("1.0.0", "1.0.1"));
        assert!(is_newer_version("1.0.0", "v1.1.0"));
        assert!(is_newer_version("1.9.9", "2.0.0"));
        assert!(is_newer_version("1.2.0-beta.1", "1.2.0"));
        assert!(!is_newer_version("1.0.0", "1.0.0"));
        assert!(!is_newer_version("1.2.0", "1.1.9"));
        assert!(!is_newer_version("1.0.0", "invalid"));
    }

    #[test]
    fn validates_trusted_download_urls_and_filenames() {
        assert!(is_trusted_download_url(
            "https://github.com/Sagemtc/Lektio/releases/download/v1.1.0/Lektio_1.1.0_amd64.AppImage"
        ));
        assert!(is_trusted_download_url(
            "https://objects.githubusercontent.com/github-production-release-asset/abc"
        ));
        assert!(!is_trusted_download_url(
            "http://github.com/Sagemtc/Lektio/releases/download/v1.1.0/app.AppImage"
        ));
        assert!(!is_trusted_download_url("https://evil.example.com/app.AppImage"));

        assert_eq!(
            sanitize_asset_filename("Lektio_1.1.0_amd64.AppImage").as_deref(),
            Some("Lektio_1.1.0_amd64.AppImage")
        );
        assert!(sanitize_asset_filename("../evil.AppImage").is_none());
        assert!(sanitize_asset_filename("dir/file.AppImage").is_none());
        assert!(sanitize_asset_filename("dir\\file.exe").is_none());
        assert!(sanitize_asset_filename("").is_none());
    }

    #[test]
    fn selects_matching_platform_asset() {
        let assets = vec![
            ReleaseAsset {
                name: "Lektio_1.1.0_arm64.AppImage".to_string(),
                browser_download_url: "https://github.com/Sagemtc/Lektio/arm".to_string(),
            },
            ReleaseAsset {
                name: "Lektio_1.1.0_amd64.AppImage".to_string(),
                browser_download_url: "https://github.com/Sagemtc/Lektio/amd64".to_string(),
            },
            ReleaseAsset {
                name: "Lektio_1.1.0_x64_en-US.msi".to_string(),
                browser_download_url: "https://github.com/Sagemtc/Lektio/msi".to_string(),
            },
            ReleaseAsset {
                name: "Lektio_1.1.0_x64-setup.exe".to_string(),
                browser_download_url: "https://github.com/Sagemtc/Lektio/exe".to_string(),
            },
        ];

        assert_eq!(
            select_platform_asset(&assets, "linux", "x86_64").map(|a| a.name.as_str()),
            Some("Lektio_1.1.0_amd64.AppImage")
        );
        assert_eq!(
            select_platform_asset(&assets, "linux", "aarch64").map(|a| a.name.as_str()),
            Some("Lektio_1.1.0_arm64.AppImage")
        );
        assert_eq!(
            select_platform_asset(&assets, "windows", "x86_64").map(|a| a.name.as_str()),
            Some("Lektio_1.1.0_x64-setup.exe")
        );
        assert!(select_platform_asset(&assets, "freebsd", "x86_64").is_none());
    }

    #[test]
    fn strips_stale_appimage_mount_paths_and_preserves_system_paths() {
        let raw = "/tmp/.mount_LektioXYZ/usr/share:/usr/local/share:/usr/share:/opt/custom/share";
        assert_eq!(
            strip_appimage_mount_paths(raw, Some("/tmp/.mount_LektioXYZ")),
            "/usr/local/share:/usr/share:/opt/custom/share"
        );

        let custom_appdir = "/run/user/1000/appdir/usr/lib:/usr/lib:/lib";
        assert_eq!(
            strip_appimage_mount_paths(custom_appdir, Some("/run/user/1000/appdir")),
            "/usr/lib:/lib"
        );

        assert_eq!(
            strip_appimage_mount_paths("/tmp/.mount_only/usr/lib", None),
            ""
        );
    }

    #[test]
    fn extracts_tag_from_github_release_urls() {
        assert_eq!(
            extract_tag_from_release_url("https://github.com/Sagemtc/Lektio/releases/tag/v2.0.1")
                .as_deref(),
            Some("v2.0.1")
        );
        assert_eq!(
            extract_tag_from_release_url(
                "https://github.com/Sagemtc/Lektio/releases/tag/v2.0.1/?ref=test"
            )
            .as_deref(),
            Some("v2.0.1")
        );
        assert!(extract_tag_from_release_url("https://github.com/Sagemtc/Lektio/releases").is_none());
        assert!(
            extract_tag_from_release_url("https://evil.example.com/Sagemtc/Lektio/releases/tag/v2.0.1")
                .is_none()
        );
        assert!(
            extract_tag_from_release_url("https://github.com/Sagemtc/Lektio/releases/tag/../v2.0.1")
                .is_none()
        );
    }

    #[test]
    fn parses_expanded_assets_html_safely() {
        let html = r#"
            <ul>
              <li><a href="/Sagemtc/Lektio/releases/download/v2.0.1/Lektio_2.0.1_amd64.AppImage">AppImage</a></li>
              <li><a href="/Sagemtc/Lektio/releases/download/v2.0.1/Lektio_2.0.1_amd64.AppImage">Duplicate</a></li>
              <li><a href="/Sagemtc/Lektio/releases/download/v2.0.1/Lektio_2.0.1_x64-setup.exe">EXE</a></li>
              <li><a href="/Sagemtc/Lektio/releases/download/v2.0.1/Lektio_2.0.1_x64_en-US.msi">MSI</a></li>
              <li><a href="/Sagemtc/Lektio/releases/download/v1.0.0/Lektio_1.0.0_amd64.AppImage">Old Tag</a></li>
              <li><a href="/Sagemtc/Lektio/releases/download/v2.0.1/../evil.AppImage">Traversal</a></li>
            </ul>
        "#;

        let assets = parse_expanded_assets_html(html, "v2.0.1");
        assert_eq!(assets.len(), 3);
        assert_eq!(assets[0].name, "Lektio_2.0.1_amd64.AppImage");
        assert_eq!(
            assets[0].browser_download_url,
            "https://github.com/Sagemtc/Lektio/releases/download/v2.0.1/Lektio_2.0.1_amd64.AppImage"
        );
        assert_eq!(assets[1].name, "Lektio_2.0.1_x64-setup.exe");
        assert_eq!(assets[2].name, "Lektio_2.0.1_x64_en-US.msi");
    }
}
