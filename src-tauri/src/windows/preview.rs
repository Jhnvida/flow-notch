#[cfg(windows)]
mod imp {
    use std::ffi::c_void;
    use std::sync::Once;
    use windows::Win32::Foundation::{COLORREF, HINSTANCE, HWND, LPARAM, LRESULT, POINT, SIZE, WPARAM};
    use windows::Win32::Graphics::Gdi::{
        AC_SRC_ALPHA, AC_SRC_OVER, BI_RGB, BITMAPINFO, BITMAPINFOHEADER, BLENDFUNCTION,
        CreateCompatibleDC, CreateDIBSection, DIB_RGB_COLORS, DeleteDC, DeleteObject, SelectObject,
    };
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DestroyWindow, HWND_TOPMOST, RegisterClassW, SW_HIDE,
        SWP_NOACTIVATE, SWP_SHOWWINDOW, SetWindowPos, ShowWindow, ULW_ALPHA, UpdateLayeredWindow,
        WNDCLASSW, WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST,
        WS_EX_TRANSPARENT, WS_POPUP,
    };
    use windows::core::w;

    static REGISTER_CLASS: Once = Once::new();
    const CLASS_NAME: windows::core::PCWSTR = w!("FlowNotchSnapPreview");

    unsafe extern "system" fn wnd_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        unsafe { DefWindowProcW(hwnd, msg, wparam, lparam) }
    }

    pub struct NativeSnapPreview {
        hwnd: HWND,
    }

    impl NativeSnapPreview {
        pub fn new() -> Option<Self> {
            unsafe {
                let hinstance: HINSTANCE = GetModuleHandleW(None).ok()?.into();
                REGISTER_CLASS.call_once(|| {
                    let wc = WNDCLASSW {
                        lpfnWndProc: Some(wnd_proc),
                        hInstance: hinstance,
                        lpszClassName: CLASS_NAME,
                        ..Default::default()
                    };
                    let _ = RegisterClassW(&wc);
                });

                let hwnd = CreateWindowExW(
                    WS_EX_LAYERED
                        | WS_EX_TRANSPARENT
                        | WS_EX_NOACTIVATE
                        | WS_EX_TOOLWINDOW
                        | WS_EX_TOPMOST,
                    CLASS_NAME,
                    w!(""),
                    WS_POPUP,
                    0,
                    0,
                    1,
                    1,
                    None,
                    None,
                    hinstance,
                    None,
                )
                .ok()?;

                Some(Self { hwnd })
            }
        }

        pub fn show_at(&self, x: i32, y: i32, w: i32, h: i32, radius_px: f32, is_crystal: bool) {
            let w = w.max(8);
            let h = h.max(8);

            unsafe {
                let mem_dc = CreateCompatibleDC(None);
                if mem_dc.is_invalid() {
                    return;
                }

                let bmi = BITMAPINFO {
                    bmiHeader: BITMAPINFOHEADER {
                        biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                        biWidth: w,
                        biHeight: -h,
                        biPlanes: 1,
                        biBitCount: 32,
                        biCompression: BI_RGB.0,
                        ..Default::default()
                    },
                    ..Default::default()
                };

                let mut bits: *mut c_void = std::ptr::null_mut();
                let Ok(hbmp) = CreateDIBSection(mem_dc, &bmi, DIB_RGB_COLORS, &mut bits, None, 0)
                else {
                    let _ = DeleteDC(mem_dc);
                    return;
                };
                if bits.is_null() {
                    let _ = DeleteObject(hbmp);
                    let _ = DeleteDC(mem_dc);
                    return;
                }

                let old = SelectObject(mem_dc, hbmp);
                let slice = std::slice::from_raw_parts_mut(bits as *mut u8, (w * h * 4) as usize);
                render_rounded_ghost(slice, w, h, radius_px, is_crystal);

                let dst_pt = POINT { x, y };
                let src_pt = POINT { x: 0, y: 0 };
                let size = SIZE { cx: w, cy: h };
                let blend = BLENDFUNCTION {
                    BlendOp: AC_SRC_OVER as u8,
                    BlendFlags: 0,
                    SourceConstantAlpha: 255,
                    AlphaFormat: AC_SRC_ALPHA as u8,
                };

                let _ = UpdateLayeredWindow(
                    self.hwnd,
                    None,
                    Some(&dst_pt),
                    Some(&size),
                    mem_dc,
                    Some(&src_pt),
                    COLORREF(0),
                    Some(&blend),
                    ULW_ALPHA,
                );

                let _ = SetWindowPos(
                    self.hwnd,
                    HWND_TOPMOST,
                    x,
                    y,
                    w,
                    h,
                    SWP_NOACTIVATE | SWP_SHOWWINDOW,
                );

                SelectObject(mem_dc, old);
                let _ = DeleteObject(hbmp);
                let _ = DeleteDC(mem_dc);
            }
        }

        pub fn hide(&self) {
            unsafe {
                let _ = ShowWindow(self.hwnd, SW_HIDE);
            }
        }
    }

    impl Drop for NativeSnapPreview {
        fn drop(&mut self) {
            unsafe {
                let _ = DestroyWindow(self.hwnd);
            }
        }
    }

    fn render_rounded_ghost(buf: &mut [u8], w: i32, h: i32, radius: f32, is_crystal: bool) {
        let half_w = w as f32 * 0.5;
        let half_h = h as f32 * 0.5;
        let inset = 1.5_f32;
        let bx = (half_w - inset).max(1.0);
        let by = (half_h - inset).max(1.0);
        let r = radius.min(bx).min(by);
        let border_w = 1.5_f32;

        let (fill_r, fill_g, fill_b, fill_a) = if is_crystal {
            (248.0_f32, 250.0_f32, 255.0_f32, 0.42_f32)
        } else {
            (22.0_f32, 24.0_f32, 32.0_f32, 0.44_f32)
        };
        let (rim_r, rim_g, rim_b, rim_a) = if is_crystal {
            (15.0_f32, 18.0_f32, 24.0_f32, 0.45_f32)
        } else {
            (255.0_f32, 255.0_f32, 255.0_f32, 0.58_f32)
        };

        for py in 0..h {
            let fy = py as f32 + 0.5 - half_h;
            for px in 0..w {
                let fx = px as f32 + 0.5 - half_w;

                let qx = fx.abs() - (bx - r);
                let qy = fy.abs() - (by - r);
                let outside = qx.max(0.0).hypot(qy.max(0.0));
                let inside = qx.max(qy).min(0.0);
                let d = outside + inside - r;

                let outer_cov = (0.5 - d).clamp(0.0, 1.0);
                if outer_cov <= 0.001 {
                    continue;
                }
                let inner_cov = (0.5 - (d + border_w)).clamp(0.0, 1.0);
                let border_cov = (outer_cov - inner_cov).clamp(0.0, 1.0);

                let fa = fill_a * inner_cov;
                let ba = rim_a * border_cov;
                let out_a = (ba + fa * (1.0 - ba)).clamp(0.0, 1.0);
                if out_a <= 0.001 {
                    continue;
                }

                let out_r = (rim_r * ba + fill_r * fa * (1.0 - ba)).clamp(0.0, 255.0) as u8;
                let out_g = (rim_g * ba + fill_g * fa * (1.0 - ba)).clamp(0.0, 255.0) as u8;
                let out_b = (rim_b * ba + fill_b * fa * (1.0 - ba)).clamp(0.0, 255.0) as u8;
                let out_a_u8 = (out_a * 255.0).round().clamp(0.0, 255.0) as u8;

                let idx = ((py * w + px) * 4) as usize;
                buf[idx] = out_b;
                buf[idx + 1] = out_g;
                buf[idx + 2] = out_r;
                buf[idx + 3] = out_a_u8;
            }
        }
    }
}

#[cfg(windows)]
pub use imp::NativeSnapPreview;
