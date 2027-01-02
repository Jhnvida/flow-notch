mod audio_meter;
pub mod volume;

use serde::Serialize;
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
    mpsc::{self, Sender},
};
use tauri::AppHandle;

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct MediaState {
    pub has_session: bool,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub is_playing: bool,
    pub position_secs: f64,
    pub duration_secs: f64,
    pub can_seek: bool,
    pub can_next: bool,
    pub can_previous: bool,
    pub thumbnail: Option<String>,
    pub last_updated_ms: u64,
    pub source_app_name: String,
    #[serde(skip)]
    pub source_app_id: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MediaSessionSummary {
    pub app_id: String,
    pub app_name: String,
    pub title: String,
    pub is_playing: bool,
    pub is_active: bool,
}

fn friendly_app_name(app_id: &str) -> String {
    let lower = app_id.to_ascii_lowercase();
    if lower.contains("spotify") {
        return "Spotify".to_string();
    }
    if lower.contains("msedge") || lower.contains("edge") {
        return "Edge".to_string();
    }
    if lower.contains("chrome") {
        return "Chrome".to_string();
    }
    if lower.contains("brave") {
        return "Brave".to_string();
    }
    if lower.contains("firefox") || lower == "308046b0af4a39cb" {
        return "Firefox".to_string();
    }
    if lower.contains("opera") {
        return "Opera".to_string();
    }
    if lower.contains("applemusic") {
        return "Apple Music".to_string();
    }
    if lower.contains("tidal") {
        return "TIDAL".to_string();
    }
    if lower.contains("vlc") {
        return "VLC".to_string();
    }
    if lower.contains("discord") {
        return "Discord".to_string();
    }
    let base = app_id.rsplit(['\\', '/']).next().unwrap_or(app_id);
    let cleaned = base
        .split('!')
        .next()
        .unwrap_or(base)
        .split('_')
        .next()
        .unwrap_or(base)
        .trim_end_matches(".exe");
    if cleaned.is_empty() {
        "Mídia".to_string()
    } else {
        cleaned.to_string()
    }
}

impl MediaState {
    fn semantically_eq(&self, other: &Self) -> bool {
        self.has_session == other.has_session
            && self.title == other.title
            && self.artist == other.artist
            && self.album == other.album
            && self.is_playing == other.is_playing
            && self.can_seek == other.can_seek
            && self.can_next == other.can_next
            && self.can_previous == other.can_previous
            && self.thumbnail == other.thumbnail
            && (self.duration_secs - other.duration_secs).abs() < 0.5
            && (self.position_secs - other.position_secs).abs() < 1.2
    }
}

#[derive(Debug)]
pub enum MediaCommand {
    Refresh { reload_thumbnail: bool },
    SessionChanged,
    SelectSession(String),
    PlayPause,
    Next,
    Previous,
    Seek(f64),
}

pub struct MediaController {
    pub state: Arc<Mutex<MediaState>>,
    pub sessions: Arc<Mutex<Vec<MediaSessionSummary>>>,
    tx: Mutex<Sender<MediaCommand>>,
}

impl MediaController {
    pub fn send(&self, cmd: MediaCommand) -> Result<(), String> {
        let tx = self
            .tx
            .lock()
            .map_err(|_| "Falha ao acessar canal SMTC".to_string())?;
        tx.send(cmd)
            .map_err(|_| "Serviço SMTC não está em execução".to_string())
    }

    pub fn snapshot(&self) -> MediaState {
        self.state.lock().map(|s| s.clone()).unwrap_or_default()
    }

    pub fn sessions_snapshot(&self) -> Vec<MediaSessionSummary> {
        self.sessions.lock().map(|s| s.clone()).unwrap_or_default()
    }
}

#[cfg(windows)]
pub fn start_smtc_service(app: AppHandle) -> MediaController {
    use base64::{Engine as _, engine::general_purpose::STANDARD};
    use std::thread;
    use std::time::{Duration, SystemTime, UNIX_EPOCH};
    use tauri::Emitter;
    use windows::Foundation::{EventRegistrationToken, TypedEventHandler};
    use windows::Media::Control::{
        CurrentSessionChangedEventArgs, GlobalSystemMediaTransportControlsSession,
        GlobalSystemMediaTransportControlsSessionManager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus, MediaPropertiesChangedEventArgs,
        PlaybackInfoChangedEventArgs, SessionsChangedEventArgs, TimelinePropertiesChangedEventArgs,
    };
    use windows::Storage::Streams::{DataReader, IRandomAccessStreamReference, InputStreamOptions};
    use windows::Win32::System::Com::{COINIT_MULTITHREADED, CoInitializeEx, CoUninitialize};

    struct AttachedSession {
        session: GlobalSystemMediaTransportControlsSession,
        media_token: Option<EventRegistrationToken>,
        playback_token: Option<EventRegistrationToken>,
        timeline_token: Option<EventRegistrationToken>,
    }

    impl Drop for AttachedSession {
        fn drop(&mut self) {
            if let Some(token) = self.media_token.take() {
                let _ = self.session.RemoveMediaPropertiesChanged(token);
            }
            if let Some(token) = self.playback_token.take() {
                let _ = self.session.RemovePlaybackInfoChanged(token);
            }
            if let Some(token) = self.timeline_token.take() {
                let _ = self.session.RemoveTimelinePropertiesChanged(token);
            }
        }
    }

    let state = Arc::new(Mutex::new(MediaState::default()));
    let state_for_worker = Arc::clone(&state);
    let sessions_state = Arc::new(Mutex::new(Vec::<MediaSessionSummary>::new()));
    let sessions_for_worker = Arc::clone(&sessions_state);
    let is_playing_flag = Arc::new(AtomicBool::new(false));
    let is_playing_for_worker = Arc::clone(&is_playing_flag);
    audio_meter::start_audio_meter(app.clone(), is_playing_flag);
    let (tx, rx) = mpsc::channel::<MediaCommand>();
    let tx_for_events = tx.clone();

    thread::spawn(move || {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }

        let manager = match GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .and_then(|op| op.get())
        {
            Ok(mgr) => mgr,
            Err(err) => {
                eprintln!("SMTC indisponível neste sistema: {err}");
                unsafe { CoUninitialize() };
                return;
            }
        };

        let tx_session = tx_for_events.clone();
        let _session_changed_token = manager.CurrentSessionChanged(&TypedEventHandler::<
            GlobalSystemMediaTransportControlsSessionManager,
            CurrentSessionChangedEventArgs,
        >::new(move |_, _| {
            let _ = tx_session.send(MediaCommand::SessionChanged);
            Ok(())
        }));

        let tx_sessions = tx_for_events.clone();
        let _sessions_changed_token = manager.SessionsChanged(&TypedEventHandler::<
            GlobalSystemMediaTransportControlsSessionManager,
            SessionsChangedEventArgs,
        >::new(move |_, _| {
            let _ = tx_sessions.send(MediaCommand::SessionChanged);
            Ok(())
        }));

        let mut cached_track_key = String::new();
        let mut cached_app_id = String::new();
        let mut preferred_app_id: Option<String> = None;
        let mut cached_thumbnail: Option<String> = None;
        let mut stale_thumbnail: Option<String> = None;
        let mut stale_polls: u8 = 0;
        let mut thumb_retries_left: u8 = 0;
        let mut empty_meta_polls: u8 = 0;

        let pick_best_session =
            |mgr: &GlobalSystemMediaTransportControlsSessionManager,
             preferred: Option<&str>|
             -> Option<GlobalSystemMediaTransportControlsSession> {
                if let Some(pref) = preferred
                    && let Ok(sessions) = mgr.GetSessions()
                    && let Ok(count) = sessions.Size()
                {
                    for idx in 0..count {
                        if let Ok(sess) = sessions.GetAt(idx)
                            && sess
                                .SourceAppUserModelId()
                                .map(|s| s == pref)
                                .unwrap_or(false)
                        {
                            return Some(sess);
                        }
                    }
                }

                let default_session = mgr.GetCurrentSession().ok();
                let default_is_playing = default_session
                    .as_ref()
                    .and_then(|s| s.GetPlaybackInfo().ok())
                    .and_then(|i| i.PlaybackStatus().ok())
                    .map(|st| st == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
                    .unwrap_or(false);

                if default_is_playing {
                    return default_session;
                }

                if let Ok(sessions) = mgr.GetSessions()
                    && let Ok(count) = sessions.Size()
                {
                    for idx in 0..count {
                        if let Ok(sess) = sessions.GetAt(idx) {
                            let is_playing = sess
                                .GetPlaybackInfo()
                                .ok()
                                .and_then(|i| i.PlaybackStatus().ok())
                                .map(|st| {
                                    st == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing
                                })
                                .unwrap_or(false);
                            if is_playing {
                                return Some(sess);
                            }
                        }
                    }
                }

                default_session
            };

        let sync_sessions_list =
            |mgr: &GlobalSystemMediaTransportControlsSessionManager, active_app: &str| {
                let mut list = Vec::new();
                if let Ok(sessions) = mgr.GetSessions()
                    && let Ok(count) = sessions.Size()
                {
                    for idx in 0..count {
                        if let Ok(sess) = sessions.GetAt(idx) {
                            let app_id = sess
                                .SourceAppUserModelId()
                                .map(|s| s.to_string())
                                .unwrap_or_default();
                            if app_id.is_empty() {
                                continue;
                            }
                            let is_playing = sess
                                .GetPlaybackInfo()
                                .ok()
                                .and_then(|i| i.PlaybackStatus().ok())
                                .map(|st| {
                                    st == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing
                                })
                                .unwrap_or(false);
                            let title = sess
                                .TryGetMediaPropertiesAsync()
                                .ok()
                                .and_then(|op| op.get().ok())
                                .and_then(|p| p.Title().ok())
                                .map(|s| s.to_string())
                                .unwrap_or_default();
                            list.push(MediaSessionSummary {
                                app_name: friendly_app_name(&app_id),
                                is_active: app_id == active_app,
                                app_id,
                                title,
                                is_playing,
                            });
                        }
                    }
                }
                let changed = {
                    let mut guard = sessions_for_worker
                        .lock()
                        .unwrap_or_else(|e| e.into_inner());
                    if *guard != list {
                        *guard = list.clone();
                        true
                    } else {
                        false
                    }
                };
                if changed {
                    let _ = app.emit("media://sessions-changed", &list);
                }
            };

        let attach_session = |mgr: &GlobalSystemMediaTransportControlsSessionManager,
                              tx_ev: &Sender<MediaCommand>,
                              preferred: Option<&str>|
         -> Option<AttachedSession> {
            let session = pick_best_session(mgr, preferred)?;

            let tx1 = tx_ev.clone();
            let media_token = session
                .MediaPropertiesChanged(&TypedEventHandler::<
                    GlobalSystemMediaTransportControlsSession,
                    MediaPropertiesChangedEventArgs,
                >::new(move |_, _| {
                    let _ = tx1.send(MediaCommand::Refresh {
                        reload_thumbnail: true,
                    });
                    Ok(())
                }))
                .ok();

            let tx2 = tx_ev.clone();
            let playback_token = session
                .PlaybackInfoChanged(&TypedEventHandler::<
                    GlobalSystemMediaTransportControlsSession,
                    PlaybackInfoChangedEventArgs,
                >::new(move |_, _| {
                    let _ = tx2.send(MediaCommand::Refresh {
                        reload_thumbnail: false,
                    });
                    Ok(())
                }))
                .ok();

            let tx3 = tx_ev.clone();
            let timeline_token = session
                .TimelinePropertiesChanged(&TypedEventHandler::<
                    GlobalSystemMediaTransportControlsSession,
                    TimelinePropertiesChangedEventArgs,
                >::new(move |_, _| {
                    let _ = tx3.send(MediaCommand::Refresh {
                        reload_thumbnail: false,
                    });
                    Ok(())
                }))
                .ok();

            Some(AttachedSession {
                session,
                media_token,
                playback_token,
                timeline_token,
            })
        };

        let read_thumbnail = |thumb_ref: &IRandomAccessStreamReference| -> Option<String> {
            let stream = thumb_ref.OpenReadAsync().ok()?.get().ok()?;
            let size = stream.Size().ok()?;
            if size == 0 || size > 2 * 1024 * 1024 {
                return None;
            }
            let size_u32 = size as u32;
            let reader = DataReader::CreateDataReader(&stream).ok()?;
            let _ = reader.SetInputStreamOptions(InputStreamOptions::ReadAhead);
            let mut buf = Vec::with_capacity(size_u32 as usize);
            while buf.len() < size_u32 as usize {
                let remaining = (size_u32 as usize - buf.len()) as u32;
                let loaded = reader.LoadAsync(remaining).ok()?.get().ok()?;
                if loaded == 0 {
                    break;
                }
                let mut chunk = vec![0u8; loaded as usize];
                reader.ReadBytes(&mut chunk).ok()?;
                buf.extend_from_slice(&chunk);
            }
            if buf.is_empty() {
                return None;
            }

            let mime = if buf.starts_with(&[0x89, 0x50, 0x4E, 0x47]) {
                "image/png"
            } else if buf.len() >= 12 && &buf[0..4] == b"RIFF" && &buf[8..12] == b"WEBP" {
                "image/webp"
            } else {
                "image/jpeg"
            };

            Some(format!("data:{mime};base64,{}", STANDARD.encode(&buf)))
        };

        let now_ms = || -> u64 {
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0)
        };

        let read_and_publish = |session_opt: &Option<AttachedSession>,
                                track_key_cache: &mut String,
                                app_id_cache: &mut String,
                                thumb_cache: &mut Option<String>,
                                stale_thumb_cache: &mut Option<String>,
                                stale_poll_count: &mut u8,
                                retries_left: &mut u8,
                                empty_polls: &mut u8,
                                reload_thumbnail: bool,
                                force_emit: bool| {
            let next_state = match session_opt {
                None => {
                    track_key_cache.clear();
                    app_id_cache.clear();
                    *thumb_cache = None;
                    *stale_thumb_cache = None;
                    *stale_poll_count = 0;
                    *retries_left = 0;
                    *empty_polls = 0;
                    Some(MediaState::default())
                }
                Some(attached) => {
                    let session = &attached.session;
                    let app_id = session
                        .SourceAppUserModelId()
                        .map(|s| s.to_string())
                        .unwrap_or_default();

                    let props = session
                        .TryGetMediaPropertiesAsync()
                        .ok()
                        .and_then(|op| op.get().ok());

                    let (title, artist, album) = match &props {
                        Some(p) => (
                            p.Title().map(|s| s.to_string()).unwrap_or_default(),
                            p.Artist().map(|s| s.to_string()).unwrap_or_default(),
                            p.AlbumTitle().map(|s| s.to_string()).unwrap_or_default(),
                        ),
                        None => (String::new(), String::new(), String::new()),
                    };

                    if title.is_empty() && artist.is_empty() {
                        let had_active_session = state_for_worker
                            .lock()
                            .map(|g| g.has_session)
                            .unwrap_or(false);

                        if had_active_session && *empty_polls < 4 {
                            *empty_polls = empty_polls.saturating_add(1);
                            *retries_left = (*retries_left).max(4);
                            None
                        } else {
                            track_key_cache.clear();
                            app_id_cache.clear();
                            *thumb_cache = None;
                            *stale_thumb_cache = None;
                            *stale_poll_count = 0;
                            *retries_left = 0;
                            *empty_polls = 0;
                            Some(MediaState::default())
                        }
                    } else {
                        *empty_polls = 0;
                        let track_key = format!("{app_id}\0{title}\0{artist}\0{album}");
                        let track_or_app_changed =
                            track_key != *track_key_cache || app_id != *app_id_cache;

                        if track_or_app_changed {
                            *stale_thumb_cache = thumb_cache.clone();
                            *stale_poll_count = 0;
                            *track_key_cache = track_key;
                            *app_id_cache = app_id.clone();
                            *thumb_cache = None;
                            *retries_left = 10;
                        }

                        let should_read_thumb = track_or_app_changed
                            || reload_thumbnail
                            || *retries_left > 0
                            || thumb_cache.is_none();

                        if should_read_thumb {
                            let fresh_thumb = props
                                .as_ref()
                                .and_then(|p| p.Thumbnail().ok())
                                .and_then(|t| read_thumbnail(&t));

                            match fresh_thumb {
                                Some(ref fresh)
                                    if stale_thumb_cache.as_deref() == Some(fresh.as_str()) =>
                                {
                                    *stale_poll_count = stale_poll_count.saturating_add(1);
                                    if *stale_poll_count >= 3 {
                                        *thumb_cache = fresh_thumb;
                                    }
                                }
                                Some(fresh) => {
                                    *thumb_cache = Some(fresh);
                                    *stale_thumb_cache = None;
                                    *stale_poll_count = 0;
                                    *retries_left = 0;
                                }
                                None => {
                                    if track_or_app_changed {
                                        *thumb_cache = None;
                                    }
                                }
                            }

                            if !track_or_app_changed && *retries_left > 0 {
                                *retries_left -= 1;
                            }
                        }

                        let playback_info = session.GetPlaybackInfo().ok();
                        let is_playing = playback_info
                            .as_ref()
                            .and_then(|i| i.PlaybackStatus().ok())
                            .map(|s| {
                                s == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing
                            })
                            .unwrap_or(false);

                        let controls = playback_info.as_ref().and_then(|i| i.Controls().ok());
                        let can_seek = controls
                            .as_ref()
                            .and_then(|c| c.IsPlaybackPositionEnabled().ok())
                            .unwrap_or(false);
                        let can_next = controls
                            .as_ref()
                            .and_then(|c| c.IsNextEnabled().ok())
                            .unwrap_or(true);
                        let can_previous = controls
                            .as_ref()
                            .and_then(|c| c.IsPreviousEnabled().ok())
                            .unwrap_or(true);

                        let timeline = session.GetTimelineProperties().ok();
                        let duration_secs = timeline
                            .as_ref()
                            .and_then(|t| t.EndTime().ok())
                            .map(|ts| (ts.Duration as f64) / 10_000_000.0)
                            .unwrap_or(0.0)
                            .max(0.0);
                        let position_secs = timeline
                            .as_ref()
                            .and_then(|t| t.Position().ok())
                            .map(|ts| (ts.Duration as f64) / 10_000_000.0)
                            .unwrap_or(0.0)
                            .clamp(
                                0.0,
                                if duration_secs > 0.0 {
                                    duration_secs
                                } else {
                                    f64::MAX
                                },
                            );

                        Some(MediaState {
                            has_session: true,
                            title,
                            artist,
                            album,
                            is_playing,
                            position_secs,
                            duration_secs,
                            can_seek,
                            can_next,
                            can_previous,
                            thumbnail: thumb_cache.clone(),
                            last_updated_ms: now_ms(),
                            source_app_name: friendly_app_name(app_id_cache),
                            source_app_id: app_id_cache.clone(),
                        })
                    }
                }
            };

            let Some(next_state) = next_state else {
                return;
            };

            let should_emit = {
                let mut guard = state_for_worker.lock().unwrap_or_else(|e| e.into_inner());
                let changed = force_emit || !guard.semantically_eq(&next_state);
                if changed {
                    *guard = next_state.clone();
                }
                changed
            };

            is_playing_for_worker.store(
                next_state.has_session && next_state.is_playing,
                Ordering::Relaxed,
            );

            if should_emit {
                let _ = app.emit("media://state-changed", &next_state);
            }
        };

        let mut current_session = attach_session(&manager, &tx_for_events, preferred_app_id.as_deref());
        read_and_publish(
            &current_session,
            &mut cached_track_key,
            &mut cached_app_id,
            &mut cached_thumbnail,
            &mut stale_thumbnail,
            &mut stale_polls,
            &mut thumb_retries_left,
            &mut empty_meta_polls,
            true,
            true,
        );
        sync_sessions_list(&manager, &cached_app_id);

        loop {
            let poll_ms = if thumb_retries_left > 0 || empty_meta_polls > 0 {
                450
            } else {
                1200
            };

            match rx.recv_timeout(Duration::from_millis(poll_ms)) {
                Ok(cmd) => {
                    let mut needs_refresh = false;
                    let mut reload_thumb = false;
                    let mut force_emit = false;

                    let mut handle_cmd = |c: MediaCommand,
                                      sess: &mut Option<AttachedSession>,
                                      app_id_cache: &mut String,
                                      track_key_cache: &mut String,
                                      thumb_cache: &mut Option<String>,
                                      retries: &mut u8,
                                      refresh: &mut bool,
                                      rel_thumb: &mut bool,
                                      force: &mut bool| match c
                    {
                        MediaCommand::SessionChanged => {
                            let next_sess =
                                attach_session(&manager, &tx_for_events, preferred_app_id.as_deref());
                            let next_app_id = next_sess
                                .as_ref()
                                .and_then(|s| s.session.SourceAppUserModelId().ok())
                                .map(|s| s.to_string())
                                .unwrap_or_default();

                            if next_app_id != *app_id_cache {
                                track_key_cache.clear();
                                app_id_cache.clear();
                                *thumb_cache = None;
                                *retries = 10;
                            }

                            *sess = next_sess;
                            *refresh = true;
                            *rel_thumb = true;
                            *force = true;
                        }
                        MediaCommand::SelectSession(target_app) => {
                            preferred_app_id = if target_app.trim().is_empty() {
                                None
                            } else {
                                Some(target_app)
                            };
                            let next_sess =
                                attach_session(&manager, &tx_for_events, preferred_app_id.as_deref());
                            track_key_cache.clear();
                            app_id_cache.clear();
                            *thumb_cache = None;
                            *retries = 10;
                            *sess = next_sess;
                            *refresh = true;
                            *rel_thumb = true;
                            *force = true;
                        }
                        MediaCommand::Refresh { reload_thumbnail } => {
                            *refresh = true;
                            if reload_thumbnail {
                                *rel_thumb = true;
                            }
                        }
                        MediaCommand::PlayPause => {
                            if let Some(s) = sess {
                                let _ = s.session.TryTogglePlayPauseAsync().and_then(|op| op.get());
                                *refresh = true;
                                *force = true;
                            }
                        }
                        MediaCommand::Next => {
                            if let Some(s) = sess {
                                let _ = s.session.TrySkipNextAsync().and_then(|op| op.get());
                                *refresh = true;
                                *rel_thumb = true;
                                *retries = 10;
                            }
                        }
                        MediaCommand::Previous => {
                            if let Some(s) = sess {
                                let _ = s.session.TrySkipPreviousAsync().and_then(|op| op.get());
                                *refresh = true;
                                *rel_thumb = true;
                                *retries = 10;
                            }
                        }
                        MediaCommand::Seek(secs) => {
                            if let Some(s) = sess {
                                let ticks = (secs.max(0.0) * 10_000_000.0).round() as i64;
                                let _ = s
                                    .session
                                    .TryChangePlaybackPositionAsync(ticks)
                                    .and_then(|op| op.get());
                                *refresh = true;
                                *force = true;
                            }
                        }
                    };

                    handle_cmd(
                        cmd,
                        &mut current_session,
                        &mut cached_app_id,
                        &mut cached_track_key,
                        &mut cached_thumbnail,
                        &mut thumb_retries_left,
                        &mut needs_refresh,
                        &mut reload_thumb,
                        &mut force_emit,
                    );

                    while let Ok(extra) = rx.try_recv() {
                        handle_cmd(
                            extra,
                            &mut current_session,
                            &mut cached_app_id,
                            &mut cached_track_key,
                            &mut cached_thumbnail,
                            &mut thumb_retries_left,
                            &mut needs_refresh,
                            &mut reload_thumb,
                            &mut force_emit,
                        );
                    }

                    if needs_refresh {
                        read_and_publish(
                            &current_session,
                            &mut cached_track_key,
                            &mut cached_app_id,
                            &mut cached_thumbnail,
                            &mut stale_thumbnail,
                            &mut stale_polls,
                            &mut thumb_retries_left,
                            &mut empty_meta_polls,
                            reload_thumb,
                            force_emit,
                        );
                        sync_sessions_list(&manager, &cached_app_id);
                    }
                }
                Err(mpsc::RecvTimeoutError::Timeout) => {
                    let best = pick_best_session(&manager, preferred_app_id.as_deref());
                    let best_app = best
                        .as_ref()
                        .and_then(|s| s.SourceAppUserModelId().ok())
                        .map(|s| s.to_string())
                        .unwrap_or_default();

                    let current_is_playing = current_session
                        .as_ref()
                        .and_then(|s| s.session.GetPlaybackInfo().ok())
                        .and_then(|i| i.PlaybackStatus().ok())
                        .map(|st| {
                            st == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing
                        })
                        .unwrap_or(false);
                    let best_is_playing = best
                        .as_ref()
                        .and_then(|s| s.GetPlaybackInfo().ok())
                        .and_then(|i| i.PlaybackStatus().ok())
                        .map(|st| {
                            st == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing
                        })
                        .unwrap_or(false);

                    let session_switched =
                        best_app != cached_app_id || (!current_is_playing && best_is_playing);

                    if session_switched {
                        current_session =
                            attach_session(&manager, &tx_for_events, preferred_app_id.as_deref());
                        cached_track_key.clear();
                        cached_app_id.clear();
                        stale_thumbnail = cached_thumbnail.clone();
                        stale_polls = 0;
                        cached_thumbnail = None;
                        empty_meta_polls = 0;
                        thumb_retries_left = 10;
                    }

                    if current_session.is_some() || session_switched {
                        let should_reload = thumb_retries_left > 0;
                        read_and_publish(
                            &current_session,
                            &mut cached_track_key,
                            &mut cached_app_id,
                            &mut cached_thumbnail,
                            &mut stale_thumbnail,
                            &mut stale_polls,
                            &mut thumb_retries_left,
                            &mut empty_meta_polls,
                            should_reload,
                            session_switched,
                        );
                    }
                    sync_sessions_list(&manager, &cached_app_id);
                }
                Err(mpsc::RecvTimeoutError::Disconnected) => break,
            }
        }

        unsafe { CoUninitialize() };
    });

    MediaController {
        state,
        sessions: sessions_state,
        tx: Mutex::new(tx),
    }
}

#[cfg(not(windows))]
pub fn start_smtc_service(_app: AppHandle) -> MediaController {
    let (tx, _rx) = mpsc::channel();
    MediaController {
        state: Arc::new(Mutex::new(MediaState::default())),
        sessions: Arc::new(Mutex::new(Vec::new())),
        tx: Mutex::new(tx),
    }
}
