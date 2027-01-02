use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VolumeState {
    pub level: f32,
    pub muted: bool,
    pub scope: String,
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct MicState {
    pub in_use: bool,
    pub muted: bool,
    pub has_device: bool,
}

fn extract_app_match_tokens(source_app_id: &str) -> Vec<String> {
    let raw = source_app_id.trim();
    if raw.is_empty() {
        return Vec::new();
    }

    let mut tokens: Vec<String> = Vec::new();
    let lower = raw.to_ascii_lowercase();

    let base = lower.rsplit(['\\', '/']).next().unwrap_or(&lower);

    if let Some((prefix, _)) = base.split_once("._crx_") {
        tokens.push(prefix.to_string());
    }

    if let Some((before_bang, entry)) = base.split_once('!') {
        let entry_clean = entry.trim_end_matches(".exe");
        if entry_clean.len() >= 3 && entry_clean != "app" {
            tokens.push(entry_clean.to_string());
        }
        let pkg = before_bang.split('_').next().unwrap_or(before_bang);
        for part in pkg.split('.') {
            let p = part.trim_end_matches("win").trim_end_matches(".exe");
            if p.len() >= 4
                && !matches!(
                    p,
                    "microsoft" | "appleinc" | "google" | "mozilla" | "spotifyab"
                )
            {
                tokens.push(p.to_string());
            }
        }
    } else {
        let stem = base.trim_end_matches(".exe");
        if !stem.is_empty() {
            tokens.push(stem.to_string());
        }
    }

    if lower.contains("msedge") || lower.contains("edge") {
        tokens.push("msedge".to_string());
    }
    if lower.contains("chrome") {
        tokens.push("chrome".to_string());
    }
    if lower.contains("brave") {
        tokens.push("brave".to_string());
    }
    if lower.contains("opera") {
        tokens.push("opera".to_string());
    }
    if lower.contains("firefox") || lower == "308046b0af4a39cb" {
        tokens.push("firefox".to_string());
    }
    if lower.contains("spotify") {
        tokens.push("spotify".to_string());
    }
    if lower.contains("applemusic") {
        tokens.push("applemusic".to_string());
    }
    if lower.contains("tidal") {
        tokens.push("tidal".to_string());
    }

    tokens.sort();
    tokens.dedup();
    tokens
}

fn session_matches_app(session_id: &str, display_name: &str, tokens: &[String]) -> bool {
    if tokens.is_empty() {
        return false;
    }

    let id_lower = session_id.to_ascii_lowercase();
    let name_lower = display_name.to_ascii_lowercase();

    let exe_stem = id_lower
        .split("%b")
        .next()
        .unwrap_or(&id_lower)
        .rsplit(['\\', '/'])
        .next()
        .unwrap_or("")
        .trim_end_matches(".exe");

    for token in tokens {
        if !exe_stem.is_empty() && (exe_stem == token || exe_stem.contains(token.as_str())) {
            return true;
        }
        if id_lower.contains(token.as_str()) || name_lower.contains(token.as_str()) {
            return true;
        }
    }

    false
}

#[cfg(windows)]
fn with_default_device<F, T>(f: F) -> Result<T, String>
where
    F: FnOnce(&windows::Win32::Media::Audio::IMMDevice) -> Result<T, String>,
{
    use windows::Win32::Media::Audio::{
        IMMDeviceEnumerator, MMDeviceEnumerator, eConsole, eRender,
    };
    use windows::Win32::System::Com::{
        CLSCTX_ALL, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx, CoUninitialize,
    };

    unsafe {
        let init_hr = CoInitializeEx(None, COINIT_MULTITHREADED);
        let should_uninit = init_hr.is_ok();

        let result = (|| -> Result<T, String> {
            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                    .map_err(|e| format!("Falha ao obter enumerador de áudio: {e}"))?;
            let device = enumerator
                .GetDefaultAudioEndpoint(eRender, eConsole)
                .map_err(|e| format!("Nenhum dispositivo de saída de áudio: {e}"))?;
            f(&device)
        })();

        if should_uninit {
            CoUninitialize();
        }
        result
    }
}

#[cfg(windows)]
fn adjust_app_session_volume(
    device: &windows::Win32::Media::Audio::IMMDevice,
    source_app_id: &str,
    delta: f32,
) -> Option<VolumeState> {
    use windows::Win32::Foundation::S_OK;
    use windows::Win32::Media::Audio::{
        AudioSessionStateActive, AudioSessionStateExpired, IAudioSessionControl2,
        IAudioSessionManager2, ISimpleAudioVolume,
    };
    use windows::Win32::System::Com::{CLSCTX_ALL, CoTaskMemFree};
    use windows::core::Interface;

    let tokens = extract_app_match_tokens(source_app_id);
    if tokens.is_empty() {
        return None;
    }

    unsafe {
        let manager: IAudioSessionManager2 = device.Activate(CLSCTX_ALL, None).ok()?;
        let enumerator = manager.GetSessionEnumerator().ok()?;
        let count = enumerator.GetCount().ok()?;

        let mut matched: Vec<(bool, ISimpleAudioVolume)> = Vec::new();

        for i in 0..count {
            let Ok(ctrl) = enumerator.GetSession(i) else {
                continue;
            };
            let Ok(state) = ctrl.GetState() else {
                continue;
            };
            if state == AudioSessionStateExpired {
                continue;
            }

            let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
                continue;
            };
            if ctrl2.IsSystemSoundsSession() == S_OK {
                continue;
            }

            let session_id = match ctrl2.GetSessionIdentifier() {
                Ok(pwstr) => {
                    let s = pwstr.to_string().unwrap_or_default();
                    CoTaskMemFree(Some(pwstr.0 as *const std::ffi::c_void));
                    s
                }
                Err(_) => String::new(),
            };

            let display_name = match ctrl.GetDisplayName() {
                Ok(pwstr) => {
                    let s = pwstr.to_string().unwrap_or_default();
                    CoTaskMemFree(Some(pwstr.0 as *const std::ffi::c_void));
                    s
                }
                Err(_) => String::new(),
            };

            if session_matches_app(&session_id, &display_name, &tokens)
                && let Ok(vol) = ctrl.cast::<ISimpleAudioVolume>()
            {
                matched.push((state == AudioSessionStateActive, vol));
            }
        }

        if matched.is_empty() {
            return None;
        }

        let primary = matched
            .iter()
            .find(|(active, _)| *active)
            .map(|(_, v)| v)
            .unwrap_or(&matched[0].1);

        let current = primary.GetMasterVolume().ok()?.clamp(0.0, 1.0);
        let was_muted = primary.GetMute().ok()?.as_bool();

        let clamped_delta = delta.clamp(-0.25, 0.25);
        let next = (current + clamped_delta).clamp(0.0, 1.0);
        let stepped = (next * 100.0).round() / 100.0;

        let mut muted = was_muted;
        let should_unmute = was_muted && clamped_delta > 0.0 && stepped > 0.0;
        let should_mute = stepped <= 0.0;
        if should_unmute {
            muted = false;
        } else if should_mute {
            muted = true;
        }

        for (_, vol) in &matched {
            let _ = vol.SetMasterVolume(stepped, std::ptr::null());
            if should_unmute {
                let _ = vol.SetMute(false, std::ptr::null());
            } else if should_mute {
                let _ = vol.SetMute(true, std::ptr::null());
            }
        }

        Some(VolumeState {
            level: stepped,
            muted,
            scope: "media".to_string(),
        })
    }
}

#[cfg(windows)]
pub fn adjust_media_or_master_volume(
    source_app_id: Option<&str>,
    delta: f32,
) -> Result<VolumeState, String> {
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::System::Com::CLSCTX_ALL;

    with_default_device(|device| {
        if let Some(app_id) = source_app_id
            && !app_id.trim().is_empty()
            && let Some(state) = adjust_app_session_volume(device, app_id, delta)
        {
            return Ok(state);
        }

        unsafe {
            let endpoint: IAudioEndpointVolume = device
                .Activate(CLSCTX_ALL, None)
                .map_err(|e| format!("Falha ao ativar controle de volume: {e}"))?;
            let current = endpoint
                .GetMasterVolumeLevelScalar()
                .map_err(|e| format!("Falha ao ler volume: {e}"))?
                .clamp(0.0, 1.0);
            let was_muted = endpoint
                .GetMute()
                .map_err(|e| format!("Falha ao ler mute: {e}"))?
                .as_bool();

            let clamped_delta = delta.clamp(-0.25, 0.25);
            let next = (current + clamped_delta).clamp(0.0, 1.0);
            let stepped = (next * 100.0).round() / 100.0;

            endpoint
                .SetMasterVolumeLevelScalar(stepped, std::ptr::null())
                .map_err(|e| format!("Falha ao definir volume: {e}"))?;

            let mut muted = was_muted;
            if was_muted && clamped_delta > 0.0 && stepped > 0.0 {
                let _ = endpoint.SetMute(false, std::ptr::null());
                muted = false;
            } else if stepped <= 0.0 {
                let _ = endpoint.SetMute(true, std::ptr::null());
                muted = true;
            }

            Ok(VolumeState {
                level: stepped,
                muted,
                scope: "system".to_string(),
            })
        }
    })
}

#[cfg(windows)]
pub fn toggle_media_or_master_mute(source_app_id: Option<&str>) -> Result<VolumeState, String> {
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::System::Com::CLSCTX_ALL;

    with_default_device(|device| {
        if let Some(app_id) = source_app_id
            && !app_id.trim().is_empty()
            && let Some(state) = toggle_app_session_mute(device, app_id)
        {
            return Ok(state);
        }

        unsafe {
            let endpoint: IAudioEndpointVolume = device
                .Activate(CLSCTX_ALL, None)
                .map_err(|e| format!("Falha ao ativar controle de volume: {e}"))?;
            let level = endpoint
                .GetMasterVolumeLevelScalar()
                .map_err(|e| format!("Falha ao ler volume: {e}"))?
                .clamp(0.0, 1.0);
            let was_muted = endpoint
                .GetMute()
                .map_err(|e| format!("Falha ao ler mute: {e}"))?
                .as_bool();
            let next_muted = !was_muted;
            endpoint
                .SetMute(next_muted, std::ptr::null())
                .map_err(|e| format!("Falha ao alternar mute: {e}"))?;
            Ok(VolumeState {
                level,
                muted: next_muted,
                scope: "system".to_string(),
            })
        }
    })
}

#[cfg(windows)]
fn toggle_app_session_mute(
    device: &windows::Win32::Media::Audio::IMMDevice,
    source_app_id: &str,
) -> Option<VolumeState> {
    use windows::Win32::Foundation::S_OK;
    use windows::Win32::Media::Audio::{
        AudioSessionStateActive, AudioSessionStateExpired, IAudioSessionControl2,
        IAudioSessionManager2, ISimpleAudioVolume,
    };
    use windows::Win32::System::Com::{CLSCTX_ALL, CoTaskMemFree};
    use windows::core::Interface;

    let tokens = extract_app_match_tokens(source_app_id);
    if tokens.is_empty() {
        return None;
    }

    unsafe {
        let manager: IAudioSessionManager2 = device.Activate(CLSCTX_ALL, None).ok()?;
        let enumerator = manager.GetSessionEnumerator().ok()?;
        let count = enumerator.GetCount().ok()?;

        let mut matched: Vec<(bool, ISimpleAudioVolume)> = Vec::new();
        for i in 0..count {
            let Ok(ctrl) = enumerator.GetSession(i) else {
                continue;
            };
            let Ok(state) = ctrl.GetState() else {
                continue;
            };
            if state == AudioSessionStateExpired {
                continue;
            }
            let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
                continue;
            };
            if ctrl2.IsSystemSoundsSession() == S_OK {
                continue;
            }
            let session_id = match ctrl2.GetSessionIdentifier() {
                Ok(pwstr) => {
                    let s = pwstr.to_string().unwrap_or_default();
                    CoTaskMemFree(Some(pwstr.0 as *const std::ffi::c_void));
                    s
                }
                Err(_) => String::new(),
            };
            let display_name = match ctrl.GetDisplayName() {
                Ok(pwstr) => {
                    let s = pwstr.to_string().unwrap_or_default();
                    CoTaskMemFree(Some(pwstr.0 as *const std::ffi::c_void));
                    s
                }
                Err(_) => String::new(),
            };
            if session_matches_app(&session_id, &display_name, &tokens)
                && let Ok(vol) = ctrl.cast::<ISimpleAudioVolume>()
            {
                matched.push((state == AudioSessionStateActive, vol));
            }
        }

        if matched.is_empty() {
            return None;
        }

        let primary = matched
            .iter()
            .find(|(active, _)| *active)
            .map(|(_, v)| v)
            .unwrap_or(&matched[0].1);
        let level = primary.GetMasterVolume().ok()?.clamp(0.0, 1.0);
        let next_muted = !primary.GetMute().ok()?.as_bool();
        for (_, vol) in &matched {
            let _ = vol.SetMute(next_muted, std::ptr::null());
        }
        Some(VolumeState {
            level,
            muted: next_muted,
            scope: "media".to_string(),
        })
    }
}

#[cfg(windows)]
fn with_default_capture_device<F, T>(f: F) -> Result<T, String>
where
    F: FnOnce(&windows::Win32::Media::Audio::IMMDevice) -> Result<T, String>,
{
    use windows::Win32::Media::Audio::{
        IMMDeviceEnumerator, MMDeviceEnumerator, eCapture, eCommunications,
    };
    use windows::Win32::System::Com::{
        CLSCTX_ALL, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx, CoUninitialize,
    };

    unsafe {
        let init_hr = CoInitializeEx(None, COINIT_MULTITHREADED);
        let should_uninit = init_hr.is_ok();

        let result = (|| -> Result<T, String> {
            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                    .map_err(|e| format!("Falha ao enumerar microfones: {e}"))?;
            let device = enumerator
                .GetDefaultAudioEndpoint(eCapture, eCommunications)
                .map_err(|e| format!("Nenhum microfone disponível: {e}"))?;
            f(&device)
        })();

        if should_uninit {
            CoUninitialize();
        }
        result
    }
}

#[cfg(windows)]
pub fn get_mic_state() -> MicState {
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{AudioSessionStateActive, IAudioSessionManager2};
    use windows::Win32::System::Com::CLSCTX_ALL;

    with_default_capture_device(|device| unsafe {
        let endpoint: IAudioEndpointVolume = device
            .Activate(CLSCTX_ALL, None)
            .map_err(|e| format!("Falha ao ler microfone: {e}"))?;
        let muted = endpoint.GetMute().map(|b| b.as_bool()).unwrap_or(false);

        let mut in_use = false;
        if let Ok(manager) = device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None)
            && let Ok(enumerator) = manager.GetSessionEnumerator()
            && let Ok(count) = enumerator.GetCount()
        {
            for i in 0..count {
                if let Ok(ctrl) = enumerator.GetSession(i)
                    && let Ok(state) = ctrl.GetState()
                    && state == AudioSessionStateActive
                {
                    in_use = true;
                    break;
                }
            }
        }

        Ok(MicState {
            in_use,
            muted,
            has_device: true,
        })
    })
    .unwrap_or_default()
}

#[cfg(windows)]
pub fn toggle_mic_mute() -> Result<MicState, String> {
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::System::Com::CLSCTX_ALL;

    with_default_capture_device(|device| unsafe {
        let endpoint: IAudioEndpointVolume = device
            .Activate(CLSCTX_ALL, None)
            .map_err(|e| format!("Falha ao controlar microfone: {e}"))?;
        let was_muted = endpoint
            .GetMute()
            .map_err(|e| format!("Falha ao ler mute do microfone: {e}"))?
            .as_bool();
        let next_muted = !was_muted;
        endpoint
            .SetMute(next_muted, std::ptr::null())
            .map_err(|e| format!("Falha ao alternar mute do microfone: {e}"))?;
        Ok(())
    })?;

    Ok(get_mic_state())
}

#[cfg(not(windows))]
pub fn toggle_media_or_master_mute(source_app_id: Option<&str>) -> Result<VolumeState, String> {
    Ok(VolumeState {
        level: 0.5,
        muted: true,
        scope: if source_app_id.is_some() {
            "media".to_string()
        } else {
            "system".to_string()
        },
    })
}

#[cfg(not(windows))]
pub fn get_mic_state() -> MicState {
    MicState::default()
}

#[cfg(not(windows))]
pub fn toggle_mic_mute() -> Result<MicState, String> {
    Ok(MicState::default())
}

#[cfg(not(windows))]
pub fn adjust_media_or_master_volume(
    source_app_id: Option<&str>,
    _delta: f32,
) -> Result<VolumeState, String> {
    Ok(VolumeState {
        level: 0.5,
        muted: false,
        scope: if source_app_id.is_some() {
            "media".to_string()
        } else {
            "system".to_string()
        },
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_tokens_for_win32_uwp_and_pwa_players() {
        let spotify_uwp = extract_app_match_tokens("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify");
        assert!(spotify_uwp.contains(&"spotify".to_string()));

        let chrome_pwa = extract_app_match_tokens("Chrome._crx_cinhimbnkkaeohfgghhklpknlkffjgod");
        assert!(chrome_pwa.contains(&"chrome".to_string()));

        let apple_music = extract_app_match_tokens("AppleInc.AppleMusicWin_nzyj5cx40ttqa!App");
        assert!(apple_music.contains(&"applemusic".to_string()));
    }

    #[test]
    fn matches_session_identifier_without_matching_games() {
        let spotify_tokens = extract_app_match_tokens("Spotify.exe");
        assert!(session_matches_app(
            r"{0.0.0.00000000}.{abc}|\Device\HarddiskVolume3\Users\joaov\AppData\Roaming\Spotify\Spotify.exe%b{0000}",
            "",
            &spotify_tokens
        ));
        assert!(!session_matches_app(
            r"{0.0.0.00000000}.{abc}|\Device\HarddiskVolume3\Games\Valorant\VALORANT-Win64-Shipping.exe%b{0000}",
            "",
            &spotify_tokens
        ));
    }
}
