use std::f32::consts::PI;
use std::sync::{
    Arc,
    atomic::{AtomicBool, Ordering},
};
use tauri::AppHandle;

const FFT_SIZE: usize = 1024;
const REST_LEVEL: f32 = 0.18;

struct SpectrumAnalyzer {
    window: [f32; FFT_SIZE],
    ring: [f32; FFT_SIZE],
    ring_pos: usize,
    band_agc: [f32; 4],
    band_avg: [f32; 4],
    smoothed: [f32; 4],
}

impl SpectrumAnalyzer {
    fn new() -> Self {
        let mut window = [0.0_f32; FFT_SIZE];
        let denom = (FFT_SIZE - 1) as f32;
        for (i, w) in window.iter_mut().enumerate() {
            *w = 0.5 * (1.0 - (2.0 * PI * i as f32 / denom).cos());
        }
        Self {
            window,
            ring: [0.0; FFT_SIZE],
            ring_pos: 0,
            band_agc: [0.05; 4],
            band_avg: [0.01; 4],
            smoothed: [REST_LEVEL; 4],
        }
    }

    fn reset(&mut self) {
        self.ring.fill(0.0);
        self.ring_pos = 0;
        self.band_agc = [0.05; 4];
        self.band_avg = [0.01; 4];
        self.smoothed = [REST_LEVEL; 4];
    }

    fn push_sample(&mut self, sample: f32) {
        self.ring[self.ring_pos] = sample;
        self.ring_pos = (self.ring_pos + 1) % FFT_SIZE;
    }

    fn push_silence(&mut self, count: usize) {
        for _ in 0..count.min(FFT_SIZE) {
            self.push_sample(0.0);
        }
    }

    fn compute_levels(&mut self, sample_rate: u32) -> [f32; 4] {
        let mut re = [0.0_f32; FFT_SIZE];
        let mut im = [0.0_f32; FFT_SIZE];

        for i in 0..FFT_SIZE {
            let idx = (self.ring_pos + i) % FFT_SIZE;
            re[i] = self.ring[idx] * self.window[i];
        }

        fft_in_place(&mut re, &mut im);

        let sr = sample_rate.max(8000) as f32;
        let hz_per_bin = sr / FFT_SIZE as f32;
        let max_bin = FFT_SIZE / 2;

        let ranges: [(f32, f32); 4] = [
            (45.0, 220.0),
            (220.0, 800.0),
            (800.0, 3200.0),
            (3200.0, 12000.0),
        ];

        let mut raw_bands = [0.0_f32; 4];
        for (b, &(lo_hz, hi_hz)) in ranges.iter().enumerate() {
            let lo = ((lo_hz / hz_per_bin).floor() as usize).clamp(1, max_bin - 1);
            let hi = ((hi_hz / hz_per_bin).ceil() as usize).clamp(lo + 1, max_bin);
            let mut sum_sq = 0.0_f32;
            for k in lo..hi {
                sum_sq += re[k] * re[k] + im[k] * im[k];
            }
            let count = (hi - lo) as f32;
            let rms = (sum_sq / count).sqrt() / (FFT_SIZE as f32 * 0.25);
            raw_bands[b] = rms;
        }

        let mut shaped = [REST_LEVEL; 4];
        for b in 0..4 {
            let v = raw_bands[b];

            if v < 0.0012 {
                self.band_agc[b] = (self.band_agc[b] * 0.985).max(0.015);
                self.band_avg[b] *= 0.92;
                shaped[b] = REST_LEVEL;
                continue;
            }

            if v > self.band_agc[b] {
                self.band_agc[b] += (v - self.band_agc[b]) * 0.35;
            } else {
                self.band_agc[b] = (self.band_agc[b] * 0.988).max(0.012);
            }

            self.band_avg[b] += (v - self.band_avg[b]) * 0.12;

            let base_norm = (v / (self.band_agc[b] * 1.12)).clamp(0.0, 1.0);
            let transient = ((v - self.band_avg[b]) / (self.band_agc[b] + 1e-5)).clamp(0.0, 0.55);

            let curved = (base_norm.powf(1.45) * 0.84 + transient * 0.48).clamp(0.0, 1.0);
            shaped[b] = (REST_LEVEL + curved * (1.0 - REST_LEVEL)).min(1.0);
        }

        let targets = [shaped[3], shaped[0], shaped[2], shaped[1]];

        for i in 0..4 {
            let coeff = if targets[i] > self.smoothed[i] {
                0.62
            } else {
                0.22
            };
            self.smoothed[i] += (targets[i] - self.smoothed[i]) * coeff;
        }

        self.smoothed
    }
}

fn fft_in_place(re: &mut [f32; FFT_SIZE], im: &mut [f32; FFT_SIZE]) {
    let n = FFT_SIZE;
    let mut j = 0usize;
    for i in 1..n {
        let mut bit = n >> 1;
        while (j & bit) != 0 {
            j ^= bit;
            bit >>= 1;
        }
        j ^= bit;
        if i < j {
            re.swap(i, j);
            im.swap(i, j);
        }
    }

    let mut len = 2usize;
    while len <= n {
        let half = len >> 1;
        let angle = -2.0 * PI / len as f32;
        let wlen_re = angle.cos();
        let wlen_im = angle.sin();

        let mut i = 0;
        while i < n {
            let mut w_re = 1.0_f32;
            let mut w_im = 0.0_f32;
            for k in 0..half {
                let u_re = re[i + k];
                let u_im = im[i + k];
                let v_re = re[i + k + half] * w_re - im[i + k + half] * w_im;
                let v_im = re[i + k + half] * w_im + im[i + k + half] * w_re;

                re[i + k] = u_re + v_re;
                im[i + k] = u_im + v_im;
                re[i + k + half] = u_re - v_re;
                im[i + k + half] = u_im - v_im;

                let next_re = w_re * wlen_re - w_im * wlen_im;
                let next_im = w_re * wlen_im + w_im * wlen_re;
                w_re = next_re;
                w_im = next_im;
            }
            i += len;
        }
        len <<= 1;
    }
}

#[cfg(windows)]
mod win_loopback {
    use super::SpectrumAnalyzer;
    use windows::Win32::Media::Audio::{
        AUDCLNT_BUFFERFLAGS_SILENT, AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_LOOPBACK,
        IAudioCaptureClient, IAudioClient, IMMDeviceEnumerator, MMDeviceEnumerator, WAVEFORMATEX,
        eConsole, eRender,
    };
    use windows::Win32::System::Com::{CLSCTX_ALL, CoCreateInstance, CoTaskMemFree};

    const WAVE_FORMAT_PCM: u16 = 1;
    const WAVE_FORMAT_IEEE_FLOAT: u16 = 3;
    const WAVE_FORMAT_EXTENSIBLE: u16 = 0xFFFE;

    const SUBTYPE_PCM_DATA1: u32 = 0x0000_0001;
    const SUBTYPE_IEEE_FLOAT_DATA1: u32 = 0x0000_0003;

    #[derive(Clone, Copy)]
    enum SampleFormat {
        F32,
        I16,
        I24,
        I32,
    }

    pub struct LoopbackCapture {
        client: IAudioClient,
        capture: IAudioCaptureClient,
        pub sample_rate: u32,
        channels: usize,
        format: SampleFormat,
    }

    impl LoopbackCapture {
        pub fn open() -> Option<Self> {
            unsafe {
                let enumerator: IMMDeviceEnumerator =
                    CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
                let device = enumerator.GetDefaultAudioEndpoint(eRender, eConsole).ok()?;
                let client: IAudioClient = device.Activate(CLSCTX_ALL, None).ok()?;

                let pwfx = client.GetMixFormat().ok()?;
                if pwfx.is_null() {
                    return None;
                }

                let wfx: WAVEFORMATEX = *pwfx;
                let sample_rate = wfx.nSamplesPerSec;
                let channels = (wfx.nChannels as usize).max(1);
                let format = detect_sample_format(pwfx, &wfx);
                let Some(format) = format else {
                    CoTaskMemFree(Some(pwfx as *const std::ffi::c_void));
                    return None;
                };

                let init_res = client.Initialize(
                    AUDCLNT_SHAREMODE_SHARED,
                    AUDCLNT_STREAMFLAGS_LOOPBACK,
                    400_000,
                    0,
                    pwfx,
                    None,
                );

                CoTaskMemFree(Some(pwfx as *const std::ffi::c_void));

                init_res.ok()?;

                let capture: IAudioCaptureClient = client.GetService().ok()?;
                client.Start().ok()?;

                Some(Self {
                    client,
                    capture,
                    sample_rate,
                    channels,
                    format,
                })
            }
        }

        pub fn drain_into(&self, analyzer: &mut SpectrumAnalyzer) -> Result<usize, ()> {
            let mut total_frames = 0usize;
            unsafe {
                loop {
                    let packet_len = self.capture.GetNextPacketSize().map_err(|_| ())?;
                    if packet_len == 0 {
                        break;
                    }

                    let mut data_ptr = std::ptr::null_mut();
                    let mut num_frames = 0u32;
                    let mut flags = 0u32;

                    self.capture
                        .GetBuffer(&mut data_ptr, &mut num_frames, &mut flags, None, None)
                        .map_err(|_| ())?;

                    let frames = num_frames as usize;
                    total_frames += frames;

                    if (flags & (AUDCLNT_BUFFERFLAGS_SILENT.0 as u32)) != 0 || data_ptr.is_null() {
                        analyzer.push_silence(frames);
                    } else {
                        match self.format {
                            SampleFormat::F32 => {
                                let slice = std::slice::from_raw_parts(
                                    data_ptr as *const f32,
                                    frames * self.channels,
                                );
                                for frame in slice.chunks_exact(self.channels) {
                                    let mono =
                                        frame.iter().copied().sum::<f32>() / self.channels as f32;
                                    analyzer.push_sample(mono);
                                }
                            }
                            SampleFormat::I16 => {
                                let slice = std::slice::from_raw_parts(
                                    data_ptr as *const i16,
                                    frames * self.channels,
                                );
                                for frame in slice.chunks_exact(self.channels) {
                                    let mono =
                                        frame.iter().map(|&s| s as f32 / 32768.0).sum::<f32>()
                                            / self.channels as f32;
                                    analyzer.push_sample(mono);
                                }
                            }
                            SampleFormat::I24 => {
                                let bytes_per_frame = self.channels * 3;
                                let slice = std::slice::from_raw_parts(
                                    data_ptr as *const u8,
                                    frames * bytes_per_frame,
                                );
                                for frame in slice.chunks_exact(bytes_per_frame) {
                                    let mut sum = 0.0_f32;
                                    for sample_bytes in frame.as_chunks::<3>().0 {
                                        let raw = ((sample_bytes[0] as i32)
                                            | ((sample_bytes[1] as i32) << 8)
                                            | ((sample_bytes[2] as i32) << 16))
                                            << 8
                                            >> 8;
                                        sum += raw as f32 / 8_388_608.0;
                                    }
                                    analyzer.push_sample(sum / self.channels as f32);
                                }
                            }
                            SampleFormat::I32 => {
                                let slice = std::slice::from_raw_parts(
                                    data_ptr as *const i32,
                                    frames * self.channels,
                                );
                                for frame in slice.chunks_exact(self.channels) {
                                    let mono = frame
                                        .iter()
                                        .map(|&s| s as f32 / 2_147_483_648.0)
                                        .sum::<f32>()
                                        / self.channels as f32;
                                    analyzer.push_sample(mono);
                                }
                            }
                        }
                    }

                    let _ = self.capture.ReleaseBuffer(num_frames);
                }
            }
            Ok(total_frames)
        }
    }

    impl Drop for LoopbackCapture {
        fn drop(&mut self) {
            unsafe {
                let _ = self.client.Stop();
            }
        }
    }

    unsafe fn detect_sample_format(
        pwfx: *const WAVEFORMATEX,
        wfx: &WAVEFORMATEX,
    ) -> Option<SampleFormat> {
        match wfx.wFormatTag {
            WAVE_FORMAT_IEEE_FLOAT if wfx.wBitsPerSample == 32 => Some(SampleFormat::F32),
            WAVE_FORMAT_PCM if wfx.wBitsPerSample == 16 => Some(SampleFormat::I16),
            WAVE_FORMAT_PCM if wfx.wBitsPerSample == 24 => Some(SampleFormat::I24),
            WAVE_FORMAT_PCM if wfx.wBitsPerSample == 32 => Some(SampleFormat::I32),
            WAVE_FORMAT_EXTENSIBLE if wfx.cbSize >= 22 => {
                let data1 = unsafe {
                    let subformat_ptr = (pwfx as *const u8).add(24) as *const u32;
                    std::ptr::read_unaligned(subformat_ptr)
                };
                if data1 == SUBTYPE_IEEE_FLOAT_DATA1 && wfx.wBitsPerSample == 32 {
                    Some(SampleFormat::F32)
                } else if data1 == SUBTYPE_PCM_DATA1 && wfx.wBitsPerSample == 16 {
                    Some(SampleFormat::I16)
                } else if data1 == SUBTYPE_PCM_DATA1 && wfx.wBitsPerSample == 24 {
                    Some(SampleFormat::I24)
                } else if data1 == SUBTYPE_PCM_DATA1 && wfx.wBitsPerSample == 32 {
                    Some(SampleFormat::I32)
                } else {
                    None
                }
            }
            _ => None,
        }
    }
}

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

        let acquire_fallback_meter = || -> Option<IAudioMeterInformation> {
            unsafe {
                let enumerator: IMMDeviceEnumerator =
                    CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
                let device = enumerator.GetDefaultAudioEndpoint(eRender, eConsole).ok()?;
                device
                    .Activate::<IAudioMeterInformation>(CLSCTX_ALL, None)
                    .ok()
            }
        };

        let mut loopback: Option<win_loopback::LoopbackCapture> = None;
        let mut fallback_meter: Option<IAudioMeterInformation> = None;
        let mut analyzer = SpectrumAnalyzer::new();
        let mut last_emitted = [REST_LEVEL; 4];
        let mut last_sent_zero = true;
        let mut retry_ticks: u32 = 0;
        let mut fallback_phase: f32 = 0.0;
        let mut fallback_agc: f32 = 0.25;
        let mut silent_ticks: u32 = 0;

        loop {
            if !is_playing.load(Ordering::Relaxed) {
                if loopback.is_some() {
                    loopback = None;
                }
                fallback_meter = None;
                retry_ticks = 0;
                if !last_sent_zero {
                    analyzer.reset();
                    last_emitted = [REST_LEVEL; 4];
                    let _ = app.emit("media://audio-levels", last_emitted);
                    last_sent_zero = true;
                }
                thread::sleep(Duration::from_millis(260));
                continue;
            }

            if loopback.is_none() {
                if retry_ticks == 0 {
                    loopback = win_loopback::LoopbackCapture::open();
                    if loopback.is_some() {
                        fallback_meter = None;
                    } else if fallback_meter.is_none() {
                        fallback_meter = acquire_fallback_meter();
                    }
                }
                retry_ticks = (retry_ticks + 1) % 60;
            }

            let next_levels: Option<[f32; 4]> = if let Some(cap) = loopback.as_ref() {
                match cap.drain_into(&mut analyzer) {
                    Ok(frames) => {
                        if frames == 0 {
                            silent_ticks += 1;
                            if silent_ticks >= 3 {
                                analyzer.push_silence(256);
                            }
                        } else {
                            silent_ticks = 0;
                        }
                        Some(analyzer.compute_levels(cap.sample_rate))
                    }
                    Err(()) => {
                        loopback = None;
                        retry_ticks = 0;
                        None
                    }
                }
            } else if let Some(meter) = fallback_meter.as_ref() {
                match unsafe { meter.GetPeakValue() } {
                    Ok(peak) => {
                        let p = peak.clamp(0.0, 1.0);
                        if p > fallback_agc {
                            fallback_agc += (p - fallback_agc) * 0.3;
                        } else {
                            fallback_agc = (fallback_agc * 0.985).max(0.08);
                        }
                        let energy = (p / (fallback_agc * 1.1)).clamp(0.0, 1.0);
                        fallback_phase += 0.28 + energy * 0.22;
                        let mods = [
                            0.55 + 0.45 * (fallback_phase * 1.3).sin().abs(),
                            0.65 + 0.35 * (fallback_phase * 0.9 + 1.1).sin().abs(),
                            0.60 + 0.40 * (fallback_phase * 1.1 + 2.3).sin().abs(),
                            0.50 + 0.50 * (fallback_phase * 1.5 + 0.6).sin().abs(),
                        ];
                        let mut out = [REST_LEVEL; 4];
                        for i in 0..4 {
                            let target = REST_LEVEL + energy * mods[i] * (1.0 - REST_LEVEL);
                            out[i] = last_emitted[i] + (target - last_emitted[i]) * 0.45;
                        }
                        Some(out)
                    }
                    Err(_) => {
                        fallback_meter = None;
                        retry_ticks = 0;
                        None
                    }
                }
            } else {
                None
            };

            if let Some(levels) = next_levels {
                let changed = (0..4).any(|i| (levels[i] - last_emitted[i]).abs() > 0.012);
                if changed || last_sent_zero {
                    last_emitted = levels;
                    let _ = app.emit("media://audio-levels", levels);
                    last_sent_zero = false;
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fft_separates_bass_and_treble_into_distinct_bars() {
        let sr = 48_000u32;

        let mut bass_analyzer = SpectrumAnalyzer::new();
        for n in 0..FFT_SIZE {
            let s = (2.0 * PI * 110.0 * n as f32 / sr as f32).sin() * 0.8;
            bass_analyzer.push_sample(s);
        }
        let bass_levels = bass_analyzer.compute_levels(sr);
        assert!(
            bass_levels[1] > bass_levels[0] && bass_levels[1] > bass_levels[2],
            "expected bass bar [1] to dominate, got {:?}",
            bass_levels
        );

        let mut treble_analyzer = SpectrumAnalyzer::new();
        for n in 0..FFT_SIZE {
            let s = (2.0 * PI * 6000.0 * n as f32 / sr as f32).sin() * 0.8;
            treble_analyzer.push_sample(s);
        }
        let treble_levels = treble_analyzer.compute_levels(sr);
        assert!(
            treble_levels[0] > treble_levels[1] && treble_levels[0] > treble_levels[3],
            "expected treble bar [0] to dominate, got {:?}",
            treble_levels
        );
    }

    #[test]
    fn silence_stays_at_rest_level() {
        let mut analyzer = SpectrumAnalyzer::new();
        analyzer.push_silence(FFT_SIZE);
        let levels = analyzer.compute_levels(48_000);
        for v in levels {
            assert!(
                (v - REST_LEVEL).abs() < 0.001,
                "expected rest level, got {v}"
            );
        }
    }
}
