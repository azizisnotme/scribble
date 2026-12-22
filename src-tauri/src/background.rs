//! Target a specific Windows edit control. Never synthesize keyboard input here.
use anyhow::{bail, ensure, Result};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Field {
    pub window: isize,
    pub field: isize,
    pub pid: u32,
}

pub struct Writer {
    field: Field,
    cursor: u32,
}

impl Writer {
    pub fn new(field: Field) -> Result<Self> {
        ensure!(
            discover(field.window).as_ref() == Some(&field),
            "The editor changed. Refresh the list and select the destination again."
        );
        let cursor = field.cursor()?;
        Ok(Self { field, cursor })
    }

    pub fn insert(&mut self, ch: char) -> Result<()> {
        ensure!(
            self.field.cursor()? == self.cursor,
            "The insertion point moved. Check the document before restarting."
        );
        ensure!(ch != '\0', "Unsupported null character in draft.");
        self.field.replace(ch)?;
        let next = self.field.cursor()?;
        let advance = next.checked_sub(self.cursor);
        ensure!(
            advance == Some(ch.len_utf16() as u32) || (ch == '\n' && advance == Some(2)),
            "The editor did not accept the expected text. Check the document before restarting."
        );
        self.cursor = next;
        Ok(())
    }
}

#[cfg(windows)]
mod native {
    use super::*;
    use crate::win_typing::{class_name, is_listable};
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumChildWindows, GetGUIThreadInfo, GetWindowLongW, GetWindowThreadProcessId, IsChild,
        IsWindowVisible, SendMessageTimeoutW, ES_MULTILINE, ES_PASSWORD, ES_READONLY,
        GUITHREADINFO, GWL_STYLE, SMTO_ABORTIFHUNG, SMTO_BLOCK, SMTO_ERRORONEXIT, WS_DISABLED,
    };

    // Standard edit messages below WM_USER are marshalled across processes by Windows.
    const EM_GETSEL: u32 = 0x00b0;
    const EM_REPLACESEL: u32 = 0x00c2;

    fn process(hwnd: HWND) -> u32 {
        let mut pid = 0;
        unsafe {
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
        }
        pid
    }

    fn writable(hwnd: HWND) -> bool {
        let class = class_name(hwnd).to_ascii_lowercase();
        let edit = matches!(
            class.as_str(),
            "edit" | "richedit20w" | "richedit50w" | "richeditd2dpt"
        ) || class.starts_with("windowsforms10.edit.")
            || class.starts_with("windowsforms10.richedit50w.");
        let style = unsafe { GetWindowLongW(hwnd, GWL_STYLE) };
        edit && style & ES_MULTILINE != 0
            && style & (ES_PASSWORD | ES_READONLY | WS_DISABLED.0 as i32) == 0
            && unsafe { IsWindowVisible(hwnd).as_bool() }
    }

    pub fn discover(window: isize) -> Option<Field> {
        let root = HWND(window as _);
        if window == 0 || !is_listable(root, None) {
            return None;
        }
        unsafe extern "system" fn visit(child: HWND, data: LPARAM) -> BOOL {
            let fields = &mut *(data.0 as *mut Vec<isize>);
            if writable(child) {
                fields.push(child.0 as isize);
            }
            BOOL::from(true)
        }
        let mut children: Vec<isize> = Vec::new();
        unsafe {
            let _ = EnumChildWindows(root, Some(visit), LPARAM(&mut children as *mut _ as _));
        }
        let field = match children.as_slice() {
            [] => return None,
            [only] => only,
            _ => {
                // In a split editor, bind only to the last focused child in this window.
                let id = unsafe { GetWindowThreadProcessId(root, None) };
                let mut info = GUITHREADINFO {
                    cbSize: std::mem::size_of::<GUITHREADINFO>() as u32,
                    ..Default::default()
                };
                unsafe {
                    GetGUIThreadInfo(id, &mut info).ok()?;
                }
                children
                    .iter()
                    .find(|&&child| child == info.hwndFocus.0 as isize)?
            }
        };
        let pid = process(root);
        if pid == 0 || pid != process(HWND(*field as _)) {
            return None;
        }
        Some(Field {
            window,
            field: *field,
            pid,
        })
    }

    impl Field {
        fn send(&self, msg: u32, w: WPARAM, l: LPARAM) -> Result<()> {
            let root = HWND(self.window as _);
            let child = HWND(self.field as _);
            ensure!(
                self.pid != 0
                    && process(root) == self.pid
                    && process(child) == self.pid
                    && unsafe { IsWindowVisible(root).as_bool() }
                    && unsafe { IsChild(root, child).as_bool() }
                    && writable(child),
                "Editor unavailable. Refresh the list and choose a compatible window."
            );
            let ok = unsafe {
                SendMessageTimeoutW(
                    child,
                    msg,
                    w,
                    l,
                    SMTO_ABORTIFHUNG | SMTO_BLOCK | SMTO_ERRORONEXIT,
                    300,
                    None,
                )
            };
            ensure!(
                ok.0 != 0,
                "Editor stopped responding or refused background input."
            );
            Ok(())
        }

        pub(super) fn cursor(&self) -> Result<u32> {
            let (mut start, mut end) = (u32::MAX, u32::MAX);
            self.send(
                EM_GETSEL,
                WPARAM(&mut start as *mut _ as usize),
                LPARAM(&mut end as *mut _ as isize),
            )?;
            if start == u32::MAX || start != end {
                bail!("Place the cursor in the editor without selecting text, then start again.");
            }
            Ok(start)
        }

        pub(super) fn replace(&self, ch: char) -> Result<()> {
            let mut buf = [0u16; 3];
            if ch == '\n' {
                buf[..2].copy_from_slice(&[13, 10]);
            } else {
                ch.encode_utf16(&mut buf);
            }
            self.send(EM_REPLACESEL, WPARAM(1), LPARAM(buf.as_ptr() as isize))
        }
    }
}
#[cfg(windows)]
pub use native::discover;

#[cfg(not(windows))]
pub fn discover(_: isize) -> Option<Field> {
    None
}

#[cfg(not(windows))]
impl Field {
    fn cursor(&self) -> Result<u32> {
        bail!("Background typing requires Windows.")
    }
    fn replace(&self, _: char) -> Result<()> {
        bail!("Background typing requires Windows.")
    }
}
