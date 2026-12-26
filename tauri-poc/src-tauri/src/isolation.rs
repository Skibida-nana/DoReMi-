use std::{
    env, fs,
    path::{Path, PathBuf},
};

use serde::{Deserialize, Serialize};

pub const POC_APP_IDENTIFIER: &str = "com.notmusic.poc.m02";
pub const POC_PROFILE_FOLDER: &str = "NOT-2.0-M02-POC";

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IsolatedProfilePaths {
    pub app_identifier: String,
    pub root_dir: PathBuf,
    pub data_dir: PathBuf,
    pub db_dir: PathBuf,
    pub cache_dir: PathBuf,
    pub logs_dir: PathBuf,
    pub config_dir: PathBuf,
    pub artifacts_dir: PathBuf,
    pub preflight_passed: bool,
    pub forbidden_roots_checked: Vec<String>,
}

fn normalize_for_compare(path: &Path) -> String {
    let resolved = fs::canonicalize(path).unwrap_or_else(|_| lexical_normalize(path));
    let raw = resolved.to_string_lossy().replace('/', "\\");
    let stripped = raw.strip_prefix(r"\\?\").unwrap_or(&raw);
    stripped.trim_end_matches('\\').to_ascii_lowercase()
}

fn lexical_normalize(path: &Path) -> PathBuf {
    use std::path::Component;
    let mut stack = Vec::new();
    for comp in path.components() {
        match comp {
            Component::CurDir => {}
            Component::ParentDir => {
                if !matches!(
                    stack.last(),
                    None | Some(Component::Prefix(_)) | Some(Component::RootDir)
                ) {
                    stack.pop();
                }
            }
            other => stack.push(other),
        }
    }
    stack.into_iter().collect()
}

pub fn forbidden_production_roots() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    if let Ok(appdata) = env::var("APPDATA") {
        roots.push(PathBuf::from(&appdata).join("Lossless Player"));
    }
    if let Ok(local) = env::var("LOCALAPPDATA") {
        roots.push(PathBuf::from(&local).join("Lossless Player"));
    }
    roots
}

/// Hard preflight guard: blocks any read/write path that points to or traverses into
/// the Electron Stable production profile (`%APPDATA%\Lossless Player`) or `release\v1.2.0`.
pub fn assert_path_isolated(candidate: &Path) -> Result<(), String> {
    let norm = normalize_for_compare(candidate);
    for forbidden in forbidden_production_roots() {
        let f_norm = normalize_for_compare(&forbidden);
        if norm == f_norm || norm.starts_with(&format!("{f_norm}\\")) {
            return Err(format!(
                "ISOLATION_VIOLATION: Path '{}' resolves inside protected production directory '{}'",
                candidate.display(),
                forbidden.display()
            ));
        }
    }
    if norm.contains(r"\appdata\roaming\lossless player")
        || norm.ends_with(r"\lossless player\library.db")
        || norm.contains(r"\release\v1.2.0")
    {
        return Err(format!(
            "ISOLATION_VIOLATION: Path '{}' targets a protected Electron Stable / v1.2.0 location",
            candidate.display()
        ));
    }
    Ok(())
}

pub fn init_isolated_profile(override_root: Option<PathBuf>) -> Result<IsolatedProfilePaths, String> {
    let root_dir = if let Some(custom) = override_root {
        custom
    } else if let Ok(env_dir) = env::var("NOT_M02_DATA_DIR") {
        if env_dir.trim().is_empty() {
            default_poc_root()?
        } else {
            PathBuf::from(env_dir)
        }
    } else {
        default_poc_root()?
    };

    assert_path_isolated(&root_dir)?;

    let data_dir = root_dir.join("data");
    let db_dir = root_dir.join("db");
    let cache_dir = root_dir.join("cache");
    let logs_dir = root_dir.join("logs");
    let config_dir = root_dir.join("config");
    let artifacts_dir = root_dir.join("artifacts");

    for dir in [
        &root_dir,
        &data_dir,
        &db_dir,
        &cache_dir,
        &logs_dir,
        &config_dir,
        &artifacts_dir,
    ] {
        assert_path_isolated(dir)?;
        fs::create_dir_all(dir)
            .map_err(|e| format!("Failed to create isolated dir '{}': {e}", dir.display()))?;
    }

    Ok(IsolatedProfilePaths {
        app_identifier: POC_APP_IDENTIFIER.into(),
        root_dir,
        data_dir,
        db_dir,
        cache_dir,
        logs_dir,
        config_dir,
        artifacts_dir,
        preflight_passed: true,
        forbidden_roots_checked: forbidden_production_roots()
            .into_iter()
            .map(|p| p.to_string_lossy().into_owned())
            .collect(),
    })
}

fn default_poc_root() -> Result<PathBuf, String> {
    let base = env::var("LOCALAPPDATA")
        .or_else(|_| env::var("TEMP"))
        .map_err(|_| "Cannot resolve LOCALAPPDATA or TEMP for isolated M02 profile".to_string())?;
    Ok(PathBuf::from(base).join(POC_PROFILE_FOLDER))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_production_electron_appdata_and_traversal() {
        let appdata = env::var("APPDATA").unwrap_or_else(|_| r"C:\Users\Admin\AppData\Roaming".into());
        let prod_db = PathBuf::from(&appdata).join("Lossless Player").join("library.db");
        assert!(assert_path_isolated(&prod_db).is_err());

        let traversal = PathBuf::from(&appdata)
            .join("NOT-2.0-M02-POC")
            .join("..")
            .join("Lossless Player")
            .join("library.db");
        assert!(assert_path_isolated(&traversal).is_err());

        let stable_release = PathBuf::from(r"G:\Source code DoReMi\release\v1.2.0\win-unpacked\NOT.exe");
        assert!(assert_path_isolated(&stable_release).is_err());
    }

    #[test]
    fn accepts_dedicated_m02_profile() {
        let dir = tempfile::tempdir().expect("tempdir");
        let root = dir.path().join("NOT-2.0-M02-POC");
        let profile = init_isolated_profile(Some(root.clone())).expect("isolated profile");
        assert!(profile.preflight_passed);
        assert!(profile.db_dir.exists());
        assert!(profile.cache_dir.exists());
        assert!(profile.logs_dir.exists());
        assert!(profile.config_dir.exists());
        assert!(profile.artifacts_dir.exists());
    }
}
