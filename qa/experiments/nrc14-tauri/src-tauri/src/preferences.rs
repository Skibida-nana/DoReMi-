use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use std::{
    fs::{self, File},
    io::ErrorKind,
    path::Path,
};

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Preferences {
    theme_mode: String,
    theme_follow_system: bool,
    accent_preset_id: String,
    custom_accent_hex: Option<String>,
    brand_color_mode: String,
    home_background_mode: String,
    custom_background_url: Option<String>,
    custom_background_hash: Option<String>,
    custom_background_color: Option<String>,
    background_fit: String,
    appearance_preset: String,
    surface_opacity: f64,
    background_blur_px: f64,
    background_overlay_opacity: f64,
    dynamic_album_colors: bool,
    vinyl_animation: bool,
    reduced_motion: bool,
    reduce_motion_static_gif: bool,
    background_effects: bool,
    ui_quality_preset: String,
    transition: Transition,
    editorial_typography: Typography,
    editorial_fonts: Vec<Value>,
    history_personalization_enabled: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    auto_scan_folders: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    resume_playback_on_startup: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    auto_continue_enabled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    replay_gain: Option<Map<String, Value>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    audio_lab: Option<Map<String, Value>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    playback_controls: Option<Map<String, Value>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    mini_player: Option<Map<String, Value>>,
}
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Transition {
    enabled: bool,
    duration_sec: f64,
}
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Typography {
    enabled: bool,
    top_text: String,
    bottom_text: String,
    selected_font_id: Option<String>,
    font_size_scale: f64,
    opacity: f64,
}
fn defaults() -> Value {
    json!({
        "themeMode":"dark","themeFollowSystem":false,"accentPresetId":"violet","customAccentHex":null,
        "brandColorMode":"app-accent","homeBackgroundMode":"dynamic","customBackgroundUrl":null,
        "customBackgroundHash":null,"customBackgroundColor":null,"backgroundFit":"cover","appearancePreset":"frosted",
        "surfaceOpacity":0.30,"backgroundBlurPx":12,"backgroundOverlayOpacity":0.20,"dynamicAlbumColors":true,
        "vinylAnimation":true,"reducedMotion":false,"reduceMotionStaticGif":true,"backgroundEffects":true,
        "uiQualityPreset":"balanced","transition":{"enabled":false,"durationSec":1},"historyPersonalizationEnabled":true,
        "editorialTypography":{"enabled":true,"topText":"YOUR MUSIC","bottomText":"YOUR WORLD","selectedFontId":null,
            "fontSizeScale":1,"opacity":0.18},"editorialFonts":[]
    })
}
pub fn access(dir: &Path, patch: Option<Map<String, Value>>) -> Result<Preferences, String> {
    let fail = |e: std::io::Error| e.to_string();
    fs::create_dir_all(dir).map_err(fail)?;
    let lock = File::options()
        .write(true)
        .create(true)
        .truncate(false)
        .open(dir.join("preferences.lock"))
        .map_err(fail)?;
    lock.lock().map_err(fail)?;
    let path = dir.join("preferences.json");
    let mut value = match File::open(&path) {
        Ok(file) => serde_json::from_reader(file).map_err(|e| e.to_string())?,
        Err(e) if e.kind() == ErrorKind::NotFound => defaults(),
        Err(e) => return Err(e.to_string()),
    };
    let save = patch.is_some();
    if let Some(patch) = patch {
        value
            .as_object_mut()
            .ok_or("Invalid preferences")?
            .extend(patch);
    }
    let prefs: Preferences = serde_json::from_value(value).map_err(|e| e.to_string())?;
    if !matches!(prefs.theme_mode.as_str(), "light" | "dark")
        || !matches!(
            prefs.home_background_mode.as_str(),
            "dynamic" | "custom" | "default" | "solid" | "gradient"
        )
        || !matches!(
            prefs.appearance_preset.as_str(),
            "crystal" | "frosted" | "ambient" | "solid" | "custom"
        )
        || !(0.0..=1.).contains(&prefs.surface_opacity)
        || !(0.0..=1.).contains(&prefs.background_overlay_opacity)
        || !(0.0..=100.).contains(&prefs.background_blur_px)
    {
        return Err("Invalid appearance values".into());
    }
    if save {
        let mut staged = tempfile::NamedTempFile::new_in(dir).map_err(fail)?;
        serde_json::to_writer(&mut staged, &prefs).map_err(|e| e.to_string())?;
        staged.as_file().sync_all().map_err(fail)?;
        staged.persist(&path).map_err(|e| e.to_string())?;
    }
    Ok(prefs)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn partial_patch_persists_and_invalid_patch_preserves_value() {
        let dir = tempfile::tempdir().unwrap();
        for (val, ok) in [(json!("light"), true), (json!("unknown"), false)] {
            assert_eq!(
                access(
                    dir.path(),
                    Some(Map::from_iter([("themeMode".into(), val)]))
                )
                .is_ok(),
                ok
            );
        }
        assert_eq!(access(dir.path(), None).unwrap().theme_mode, "light");
    }
}
