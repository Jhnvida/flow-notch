use std::sync::{
    Arc,
    atomic::{AtomicBool, Ordering},
};
use tauri::AppHandle;

#[cfg(windows)]
pub fn start_audio_meter(app: AppHandle, is_playing: Arc<AtomicBool>) {
    use std::thread;
    use std::time::Duration;
    use tauri::Emitter;
    use windows::Win32::Media::Audio::Endpoints::IAudioMeterInformation;
    use windows::Win32::Media::Audio::{
        IMMDeviceEnumerator, MMDeviceEnumerator, eConsole, eRender,
    };
    use windows::Win32::System::Com::{
        CLSCTX_ALL, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx, CoUninitialize,
    };

    thread::spawn(move || {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }

        let acquire_meter = || -> Option<IAudioMeterInformation> {
            unsafe {
                let enumerator: IMMDeviceEnumerator =
                    CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
                let device = enumerator.GetDefaultAudioEndpoint(eRender, eConsole).ok()?;
                device
                    .Activate::<IAudioMeterInformation>(CLSCTX_ALL, None)
                    .ok()
            }
        };

        let mut meter = acquire_meter();
        let mut smoothed = [0.18_f32; 4];
        let mut last_sent_zero = true;
        let mut device_retry_ticks: u32 = 0;

        loop {
            if !is_playing.load(Ordering::Relaxed) {
                if !last_sent_zero {
                    smoothed = [0.18_f32; 4];
                    let _ = app.emit("media://audio-levels", smoothed);
                    last_sent_zero = true;
                }
                thread::sleep(Duration::from_millis(260));
                continue;
            }

            if meter.is_none() {
                device_retry_ticks += 1;
                if device_retry_ticks >= 25 {
                    device_retry_ticks = 0;
                    meter = acquire_meter();
                }
                thread::sleep(Duration::from_millis(40));
                continue;
            }

            let sample: Option<(f32, f32, f32)> = meter.as_ref().and_then(|m| unsafe {
                let peak = m.GetPeakValue().ok()?;
                let mut channels = [peak, peak];
                let _ = m.GetChannelsPeakValues(&mut channels);
                Some((channels[0], channels[1], peak))
            });

            match sample {
                Some((left, right, peak)) => {
                    let l = left.clamp(0.0, 1.0).sqrt();
                    let r = right.clamp(0.0, 1.0).sqrt();
                    let mid = peak.clamp(0.0, 1.0).sqrt();
                    let diff = (l - r).abs().min(0.4);

                    let targets = [
                        (0.18 + l * 0.72).min(1.0),
                        (0.22 + mid * 0.78).min(1.0),
                        (0.20 + ((l + r) * 0.5 + diff * 0.5) * 0.78).min(1.0),
                        (0.18 + r * 0.72).min(1.0),
                    ];

                    let mut changed = false;
                    for i in 0..4 {
                        let attack = if targets[i] > smoothed[i] { 0.55 } else { 0.24 };
                        let next = smoothed[i] + (targets[i] - smoothed[i]) * attack;
                        if (next - smoothed[i]).abs() > 0.015 {
                            changed = true;
                        }
                        smoothed[i] = next;
                    }

                    if changed || last_sent_zero {
                        let _ = app.emit("media://audio-levels", smoothed);
                        last_sent_zero = false;
                    }
                }
                None => {
                    meter = acquire_meter();
                }
            }

            thread::sleep(Duration::from_millis(33));
        }

        #[allow(unreachable_code)]
        unsafe {
            CoUninitialize();
        }
    });
}

#[cfg(not(windows))]
pub fn start_audio_meter(_app: AppHandle, _is_playing: Arc<AtomicBool>) {}
