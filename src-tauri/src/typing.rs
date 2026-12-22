//! Cross-platform keystroke injector with optional Windows focus lock + deletion repair.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use anyhow::{anyhow, Result};
use enigo::{Enigo, Keyboard, Settings};
use rand::rngs::StdRng;
use rand::{Rng, SeedableRng};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::Mutex;
use tokio::task::JoinHandle;
use tokio::time::sleep;

use crate::win_typing::{self, TargetHandle};

#[derive(Clone)]
pub struct TypingOptions {
    pub wpm: u32,
    pub start_delay_ms: u64,
    pub lock_focus: bool,
    pub document: Option<crate::document::Target>,
    pub background: Option<crate::background::Field>,
    pub target_pid: Option<u32>,
    pub target_window_hwnd: Option<TargetHandle>,
    pub target_window_title: Option<String>,
    pub auto_repair: bool,
    pub mistakes_enabled: bool,
    pub mistake_chance: f32,
    pub thinking_pauses: bool,
}

#[derive(Clone, Serialize)]
pub struct TypingStatus {
    pub running: bool,
    pub paused: bool,
    pub typed: u64,
    pub total: u64,
    pub word_index: u64,
    pub word_total: u64,
    pub current_word: String,
    pub repairs: u64,
}

#[derive(Clone, Serialize)]
struct ProgressEvent {
    typed: u64,
    total: u64,
    word_index: u64,
    word_total: u64,
    current_word: String,
    repairs: u64,
    paused: bool,
}

#[derive(Clone, Serialize)]
struct CountdownEvent {
    remaining_ms: u64,
}

#[derive(Clone, Serialize)]
struct DoneEvent {
    reason: &'static str,
    total: u64,
    repairs: u64,
}

pub struct TypingEngine {
    app: AppHandle,
    inner: Mutex<EngineInner>,
}

struct EngineInner {
    task: Option<JoinHandle<()>>,
    cancel: Arc<AtomicBool>,
    pause: Arc<AtomicBool>,
    typed: Arc<AtomicU64>,
    repairs: Arc<AtomicU64>,
    total: u64,
    text: String,
}

impl TypingEngine {
    pub fn new(app: AppHandle) -> Self {
        Self {
            app,
            inner: Mutex::new(EngineInner {
                task: None,
                cancel: Arc::new(AtomicBool::new(false)),
                pause: Arc::new(AtomicBool::new(false)),
                typed: Arc::new(AtomicU64::new(0)),
                repairs: Arc::new(AtomicU64::new(0)),
                total: 0,
                text: String::new(),
            }),
        }
    }

    pub async fn status(&self) -> TypingStatus {
        let inner = self.inner.lock().await;
        let running = inner
            .task
            .as_ref()
            .map(|t| !t.is_finished())
            .unwrap_or(false);
        let typed = inner.typed.load(Ordering::Relaxed);
        let chars = inner.text.chars().collect::<Vec<_>>();
        let (word_index, word_total, current_word) =
            word_stats(&chars, &word_ranges(&chars), typed as usize);
        TypingStatus {
            running,
            paused: inner.pause.load(Ordering::Relaxed),
            typed,
            total: inner.total,
            word_index,
            word_total,
            current_word,
            repairs: inner.repairs.load(Ordering::Relaxed),
        }
    }

    pub async fn cancel(&self) -> bool {
        let inner = self.inner.lock().await;
        match inner.task.as_ref() {
            Some(t) if !t.is_finished() => {
                inner.cancel.store(true, Ordering::Relaxed);
                inner.pause.store(false, Ordering::Relaxed);
                true
            }
            _ => false,
        }
    }

    pub async fn toggle_pause(&self) -> bool {
        let inner = self.inner.lock().await;
        let running = inner
            .task
            .as_ref()
            .map(|t| !t.is_finished())
            .unwrap_or(false);
        if !running {
            return false;
        }
        let now = !inner.pause.load(Ordering::Relaxed);
        inner.pause.store(now, Ordering::Relaxed);
        let _ = self.app.emit("typing://pause", now);
        now
    }

    pub async fn start(&self, text: String, options: TypingOptions) -> Result<()> {
        if text.is_empty() {
            return Err(anyhow!("nothing to type"));
        }

        let mut inner = self.inner.lock().await;
        if inner.task.as_ref().is_some_and(|t| !t.is_finished()) {
            return Err(anyhow!("A typing session is already running."));
        }
        let cancel = Arc::new(AtomicBool::new(false));
        let pause = Arc::new(AtomicBool::new(false));
        let typed = Arc::new(AtomicU64::new(0));
        let repairs = Arc::new(AtomicU64::new(0));
        let total = text.chars().count() as u64;
        let session_text = text.clone();
        let app = self.app.clone();

        let cancel_task = cancel.clone();
        let pause_task = pause.clone();
        let typed_task = typed.clone();
        let repairs_task = repairs.clone();
        let task = tokio::spawn(async move {
            let outcome = run_typing(
                app.clone(),
                text,
                options,
                cancel_task,
                pause_task,
                typed_task.clone(),
                repairs_task.clone(),
            )
            .await;
            let (reason, total) = match outcome {
                Ok(true) => ("completed", typed_task.load(Ordering::Relaxed)),
                Ok(false) => ("cancelled", typed_task.load(Ordering::Relaxed)),
                Err(error) => {
                    let _ = app.emit("typing://error", error.to_string());
                    ("error", typed_task.load(Ordering::Relaxed))
                }
            };
            let _ = app.emit(
                "typing://done",
                DoneEvent {
                    reason,
                    total,
                    repairs: repairs_task.load(Ordering::Relaxed),
                },
            );
        });

        inner.cancel = cancel;
        inner.pause = pause;
        inner.typed = typed;
        inner.repairs = repairs;
        inner.total = total;
        inner.text = session_text;
        inner.task = Some(task);
        Ok(())
    }
}

fn scribble_hwnd(app: &AppHandle) -> Option<TargetHandle> {
    let raw = app
        .webview_windows()
        .values()
        .next()
        .and_then(|w| w.hwnd().ok())
        .map(|h| h.0);
    win_typing::scribble_hwnd(raw)
}

fn word_ranges(chars: &[char]) -> Vec<(usize, usize)> {
    let mut words = Vec::new();
    let mut index = 0;
    while index < chars.len() {
        while index < chars.len() && chars[index].is_whitespace() {
            index += 1;
        }
        if index >= chars.len() {
            break;
        }
        let start = index;
        while index < chars.len() && !chars[index].is_whitespace() {
            index += 1;
        }
        words.push((start, index));
    }
    words
}

/// End offsets are exclusive. Binary search also handles rewinds after a repair.
fn word_stats(chars: &[char], words: &[(usize, usize)], pos: usize) -> (u64, u64, String) {
    let completed = words.partition_point(|&(_, end)| end <= pos);
    let current = words
        .get(completed)
        .map(|&(start, end)| chars[start..end.min(start + 128)].iter().collect())
        .unwrap_or_default();
    (completed as u64, words.len() as u64, current)
}

/// User deleted trailing text: focused field value is a strict prefix of what we intended.
fn detect_user_deletion(actual: &str, expected: &str) -> Option<usize> {
    let actual = actual.replace("\r\n", "\n");
    if !actual.is_empty() && actual.len() < expected.len() && expected.starts_with(&actual) {
        return Some(actual.chars().count());
    }
    None
}

async fn wait_while_paused(pause: &AtomicBool, cancel: &AtomicBool) -> Result<()> {
    while pause.load(Ordering::Relaxed) {
        if cancel.load(Ordering::Relaxed) {
            return Ok(());
        }
        sleep(Duration::from_millis(50)).await;
    }
    Ok(())
}

async fn sleep_interruptible(ms: u64, cancel: &AtomicBool) -> bool {
    let step = 25u64;
    let start = Instant::now();
    let duration = Duration::from_millis(ms);
    while let Some(left) = duration.checked_sub(start.elapsed()) {
        if cancel.load(Ordering::Relaxed) {
            return false;
        }
        sleep(left.min(Duration::from_millis(step))).await;
    }
    !cancel.load(Ordering::Relaxed)
}

#[derive(Clone, Copy)]
struct FocusTarget<'a> {
    hwnd: TargetHandle,
    browser_title: Option<&'a str>,
}

fn check_target(pin: FocusTarget<'_>) -> Result<()> {
    let target = pin.hwnd;
    if let Some(title) = pin.browser_title {
        if title.is_empty() || win_typing::browser_title(target).as_deref() != Some(title) {
            return Err(anyhow!(
                "The browser tab changed. Select the tab again in Live."
            ));
        }
    }
    if target != 0 && !win_typing::is_target_foreground(target) {
        return Err(anyhow!(
            "Typing stopped because the target window lost focus."
        ));
    }
    Ok(())
}

fn type_char(enigo: &mut Enigo, target: FocusTarget<'_>, ch: char) -> Result<()> {
    check_target(target)?;
    if ch == '\n' {
        enigo
            .key(enigo::Key::Return, enigo::Direction::Click)
            .map_err(|e| anyhow!("key Return: {e}"))
    } else if ch == '\t' {
        enigo
            .key(enigo::Key::Tab, enigo::Direction::Click)
            .map_err(|e| anyhow!("key Tab: {e}"))
    } else {
        let mut buf = [0u8; 4];
        let s = ch.encode_utf8(&mut buf);
        enigo.text(s).map_err(|e| anyhow!("text {ch:?}: {e}"))
    }
}

fn type_backspace(enigo: &mut Enigo, target: FocusTarget<'_>) -> Result<()> {
    check_target(target)?;
    enigo
        .key(enigo::Key::Backspace, enigo::Direction::Click)
        .map_err(|e| anyhow!("key Backspace: {e}"))
}

fn mistake_char(intended: char, rng: &mut impl Rng) -> char {
    const NEIGHBORS: &[(&str, &str)] = &[
        ("a", "sqz"),
        ("b", "vngh"),
        ("c", "xdfv"),
        ("d", "sfertxc"),
        ("e", "wrds"),
        ("f", "dgrtvbc"),
        ("g", "fhtyubv"),
        ("h", "gjyunb"),
        ("i", "uokj"),
        ("j", "hkunim"),
        ("k", "jliom"),
        ("l", "kop"),
        ("m", "njk"),
        ("n", "bmhj"),
        ("o", "ipkl"),
        ("p", "ol"),
        ("q", "wa"),
        ("r", "etfd"),
        ("s", "adewzx"),
        ("t", "rygf"),
        ("u", "yihj"),
        ("v", "cbfg"),
        ("w", "qesa"),
        ("x", "zcsd"),
        ("y", "tugh"),
        ("z", "asx"),
    ];
    let key = intended.to_ascii_lowercase();
    for (k, neighbors) in NEIGHBORS {
        if key == k.chars().next().unwrap_or('\0') {
            let pick = neighbors
                .chars()
                .nth(rng.gen_range(0..neighbors.chars().count()))
                .unwrap_or('a');
            return if intended.is_uppercase() {
                pick.to_ascii_uppercase()
            } else {
                pick
            };
        }
    }
    if intended.is_ascii_alphabetic() {
        let base = rng.gen_range(b'a'..=b'z') as char;
        if intended.is_uppercase() {
            base.to_ascii_uppercase()
        } else {
            base
        }
    } else {
        intended
    }
}

async fn type_mistake_then_correct(
    enigo: &mut Enigo,
    target: FocusTarget<'_>,
    intended: char,
    delay_ms: u64,
    cancel: &AtomicBool,
    rng: &mut impl Rng,
) -> Result<()> {
    let extra = rng.gen_range(1..=2);
    let mut typed_mistakes = Vec::new();
    for _ in 0..extra {
        if cancel.load(Ordering::Relaxed) {
            return Ok(());
        }
        let wrong = mistake_char(intended, rng);
        typed_mistakes.push(wrong);
        type_char(enigo, target, wrong)?;
        let frac = rng.gen_range(25..46);
        sleep_interruptible((delay_ms * frac) / 100, cancel).await;
    }

    let pause_ms = rng.gen_range(70..160);
    if !sleep_interruptible(pause_ms, cancel).await {
        return Ok(());
    }

    for _ in typed_mistakes.iter().rev() {
        if cancel.load(Ordering::Relaxed) {
            return Ok(());
        }
        type_backspace(enigo, target)?;
        sleep_interruptible(rng.gen_range(15..50), cancel).await;
    }

    if sleep_interruptible(rng.gen_range(20..80), cancel).await {
        type_char(enigo, target, intended)?;
    }
    Ok(())
}

// Count only unpaused time. Never release the focus lock step while paused,
// even when a pause arrives on the last countdown tick.
async fn run_countdown(
    total_ms: u64,
    cancel: &AtomicBool,
    pause: &AtomicBool,
    mut emit: impl FnMut(u64),
) -> bool {
    let mut remaining = Duration::from_millis(total_ms);
    let mut last_tick = None;
    loop {
        if cancel.load(Ordering::Relaxed) {
            return false;
        }
        if pause.load(Ordering::Relaxed) {
            sleep(Duration::from_millis(25)).await;
            continue;
        }
        if remaining.is_zero() {
            if total_ms > 0 {
                emit(0);
            }
            return !cancel.load(Ordering::Relaxed);
        }
        let ms = remaining.as_millis().max(1) as u64;
        if last_tick != Some(ms / 100) {
            last_tick = Some(ms / 100);
            emit(ms);
        }
        let start = Instant::now();
        sleep(remaining.min(Duration::from_millis(25))).await;
        if !pause.load(Ordering::Relaxed) {
            remaining = remaining.saturating_sub(start.elapsed());
        }
    }
}

async fn run_typing(
    app: AppHandle,
    text: String,
    opts: TypingOptions,
    cancel: Arc<AtomicBool>,
    pause: Arc<AtomicBool>,
    typed: Arc<AtomicU64>,
    repairs: Arc<AtomicU64>,
) -> Result<bool> {
    let chars: Vec<char> = text.chars().collect();
    let total = chars.len() as u64;
    let interval = Duration::from_secs_f64(12.0 / f64::from(opts.wpm.max(1)));
    let delay_ms = interval.as_millis() as u64;

    let mut document = match opts.document {
        Some(target) => Some(crate::document::Writer::open(target).await?),
        None => None,
    };
    let direct = document.is_some() || opts.background.is_some();
    let mut background = opts
        .background
        .map(crate::background::Writer::new)
        .transpose()?;
    let scribble = scribble_hwnd(&app);

    if !run_countdown(opts.start_delay_ms, &cancel, &pause, |remaining_ms| {
        let _ = app.emit("typing://countdown", CountdownEvent { remaining_ms });
    })
    .await
    {
        return Ok(false);
    }

    let target = if !direct && opts.lock_focus {
        let title_ref = opts.target_window_title.as_deref();
        win_typing::resolve_target(scribble, opts.target_window_hwnd, title_ref)
            .map_err(|e| anyhow!(e))?
    } else {
        0isize
    };

    let browser = if target != 0 {
        win_typing::browser_title(target)
    } else {
        None
    };
    let pin = FocusTarget {
        hwnd: target,
        browser_title: browser.as_deref(),
    };
    if opts.lock_focus && target != 0 {
        if let (Some(current), Some(selected), Some(_)) =
            (&browser, &opts.target_window_title, opts.target_window_hwnd)
        {
            if current != selected {
                return Err(anyhow!(
                    "The selected browser tab changed. Choose it again in Live."
                ));
            }
        }
        if opts
            .target_pid
            .is_some_and(|pid| pid != win_typing::window_pid(target))
        {
            return Err(anyhow!(
                "This window has changed. Refresh and select it again."
            ));
        }
        win_typing::refocus_target(target);
        sleep(Duration::from_millis(120)).await;
    }

    let mut keyboard = if !direct {
        Some(Enigo::new(&Settings::default()).map_err(|e| anyhow!("enigo init: {e}"))?)
    } else {
        None
    };
    let mut rng = StdRng::from_entropy();
    let mut pos: usize = 0;
    let mut last_repair = Instant::now();
    let typing_started = Instant::now();

    let words = word_ranges(&chars);
    let emit_progress = |app: &AppHandle, pos: usize, repairs_n: u64, paused: bool| {
        let (word_index, word_total, current_word) = word_stats(&chars, &words, pos);
        let _ = app.emit(
            "typing://progress",
            ProgressEvent {
                typed: pos as u64,
                total,
                word_index,
                word_total,
                current_word,
                repairs: repairs_n,
                paused,
            },
        );
    };

    emit_progress(&app, 0, 0, pause.load(Ordering::Relaxed));

    let mut next = Instant::now();
    let mut last_progress = next;
    while pos < chars.len() {
        if cancel.load(Ordering::Relaxed) {
            return Ok(false);
        }
        if pause.load(Ordering::Relaxed) {
            wait_while_paused(&pause, &cancel).await?;
            next = Instant::now();
        }
        if cancel.load(Ordering::Relaxed) {
            return Ok(false);
        }

        check_target(pin)?;
        if opts
            .target_pid
            .is_some_and(|pid| pid != win_typing::window_pid(target))
        {
            return Err(anyhow!(
                "The selected app closed. Choose another destination."
            ));
        }

        if !direct
            && opts.auto_repair
            && !opts.mistakes_enabled
            && pos > 0
            && typing_started.elapsed() >= Duration::from_millis(500)
            && last_repair.elapsed() >= Duration::from_millis(400)
        {
            if let Some(actual) = win_typing::read_focused_text() {
                let expected: String = chars.iter().take(pos).collect();
                if let Some(typed_len) = detect_user_deletion(&actual, &expected) {
                    // A delayed accessibility read can look like a deletion. Confirm before rewinding.
                    if !sleep_interruptible(45, &cancel).await {
                        return Ok(false);
                    }
                    check_target(pin)?;
                    if win_typing::read_focused_text().as_ref() == Some(&actual) {
                        // The missing suffix is already gone. Keep the matching prefix intact.
                        pos = typed_len;
                        typed.store(pos as u64, Ordering::Relaxed);
                        repairs.fetch_add(1, Ordering::Relaxed);
                        emit_progress(
                            &app,
                            pos,
                            repairs.load(Ordering::Relaxed),
                            pause.load(Ordering::Relaxed),
                        );
                    }
                }
            }
            last_repair = Instant::now();
        }

        let ch = chars[pos];

        if opts.thinking_pauses && rng.gen::<f32>() < 0.015 {
            let pause_ms = rng.gen_range(150..450);
            if !sleep_interruptible(pause_ms, &cancel).await {
                return Ok(false);
            }
        }

        if pause.load(Ordering::Relaxed) || cancel.load(Ordering::Relaxed) {
            continue;
        }
        let mut count = 1;
        if let Some(writer) = &mut document {
            count = writer.batch_size(opts.wpm).min(chars.len() - pos);
            let chunk: String = chars[pos..pos + count].iter().collect();
            writer.insert(&chunk).await?;
        } else if let Some(writer) = &mut background {
            writer.insert(ch)?;
        } else if let Some(enigo) = &mut keyboard {
            if opts.mistakes_enabled
                && ch.is_alphabetic()
                && rng.gen::<f32>() < opts.mistake_chance.clamp(0.0, 1.0)
            {
                type_mistake_then_correct(enigo, pin, ch, delay_ms, &cancel, &mut rng).await?;
                if cancel.load(Ordering::Relaxed) {
                    return Ok(false);
                }
            } else {
                type_char(enigo, pin, ch)?;
            }
        }
        pos += count;
        typed.store(pos as u64, Ordering::Relaxed);
        let finished_word = !ch.is_whitespace()
            && (pos == chars.len() || chars.get(pos).is_some_and(|next| next.is_whitespace()));

        if pos == chars.len()
            || finished_word
            || last_progress.elapsed() >= Duration::from_millis(125)
        {
            last_progress = Instant::now();
            emit_progress(
                &app,
                pos,
                repairs.load(Ordering::Relaxed),
                pause.load(Ordering::Relaxed),
            );
        }

        if pos == chars.len() {
            break;
        }
        // Offset scheduler jitter without bursting after a pause or slow editor.
        next += interval * count as u32;
        let now = Instant::now();
        if next <= now {
            next = now + interval;
        }
        if !sleep_interruptible((next - now).as_millis() as u64, &cancel).await {
            return Ok(false);
        }
    }

    typed.store(total, Ordering::Relaxed);

    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn countdown_stays_frozen_until_resume_and_can_be_cancelled() {
        let cancel = AtomicBool::new(false);
        let pause = AtomicBool::new(false);
        let mut ticks = Vec::new();
        let run = run_countdown(20, &cancel, &pause, |ms| {
            ticks.push(ms);
            if ms > 0 {
                pause.store(true, Ordering::Relaxed);
            }
        });
        tokio::pin!(run);
        assert!(tokio::time::timeout(Duration::from_millis(80), &mut run)
            .await
            .is_err());
        pause.store(false, Ordering::Relaxed);
        assert!(tokio::time::timeout(Duration::from_secs(2), run)
            .await
            .unwrap());

        pause.store(true, Ordering::Relaxed);
        cancel.store(true, Ordering::Relaxed);
        assert!(!run_countdown(0, &cancel, &pause, |_| panic!("unexpected tick")).await);
    }

    #[cfg(windows)]
    #[test]
    #[ignore = "Requires the dedicated textbox in scripts/test-windows-typing.ps1"]
    fn windows_textbox_smoke() {
        let hwnd: TargetHandle = std::env::var("SCRIBBLE_TEST_HWND")
            .unwrap()
            .parse()
            .unwrap();
        assert_ne!(hwnd, 0);
        let title = format!("Scribble typing test {hwnd}");
        assert_eq!(win_typing::find_window_by_title(&title, None), Some(hwnd));
        let mut enigo = Enigo::new(&Settings::default()).unwrap();
        win_typing::refocus_target(hwnd);
        std::thread::sleep(Duration::from_millis(120));
        assert!(type_char(
            &mut enigo,
            FocusTarget {
                hwnd: -1,
                browser_title: None
            },
            'X'
        )
        .is_err());
        let focused: isize = std::env::var("SCRIBBLE_TEST_FIELD")
            .unwrap()
            .parse()
            .unwrap();
        assert_eq!(crate::background::discover(hwnd).unwrap().field, focused);
        for ch in "Scribble 42!\nCaf\u{e9} \u{1f980}x".chars() {
            type_char(
                &mut enigo,
                FocusTarget {
                    hwnd,
                    browser_title: None,
                },
                ch,
            )
            .unwrap();
            std::thread::sleep(Duration::from_millis(25));
        }
        type_backspace(
            &mut enigo,
            FocusTarget {
                hwnd,
                browser_title: None,
            },
        )
        .unwrap();

        let other = std::env::var("SCRIBBLE_TEST_OTHER")
            .unwrap()
            .parse()
            .unwrap();
        let field = crate::background::discover(other).expect("compatible editor");
        let mut invalid = field.clone();
        invalid.pid = 0;
        assert!(crate::background::Writer::new(invalid).is_err());
        let mut writer = crate::background::Writer::new(field.clone()).unwrap();
        let mut stale = crate::background::Writer::new(field).unwrap();
        for ch in "Background\n\u{1f980}\tOK".chars() {
            writer.insert(ch).unwrap();
            assert!(win_typing::is_target_foreground(hwnd));
        }
        assert!(stale.insert('X').is_err());
    }

    #[test]
    fn detects_only_strict_prefix_deletions() {
        assert_eq!(detect_user_deletion("hello", "hello world"), Some(5));
        assert_eq!(detect_user_deletion("tes", "test"), Some(3));
        assert_eq!(detect_user_deletion("te", "test"), Some(2));
        assert_eq!(detect_user_deletion("hello world", "hello world"), None);
        assert_eq!(detect_user_deletion("hullo", "hello world"), None);
        assert_eq!(detect_user_deletion("", "hello"), None);
        assert_eq!(detect_user_deletion("a   ", "a   "), None);
        assert_eq!(detect_user_deletion("a\r\n ", "a\n more"), Some(3));
    }

    #[test]
    fn word_stats_support_rewinds_and_unicode() {
        let chars: Vec<_> = "  🦀a\n b ".chars().collect();
        let words = word_ranges(&chars);
        assert_eq!(word_stats(&chars, &words, 7), (2, 2, String::new()));
        assert_eq!(word_stats(&chars, &words, 4), (1, 2, "b".into()));
        assert_eq!(word_stats(&chars, &words, 3), (0, 2, "🦀a".into()));
    }

    #[test]
    fn word_stats_follow_character_position() {
        let chars = "one two three".chars().collect::<Vec<_>>();
        let words = word_ranges(&chars);
        let (done, total, current) = word_stats(&chars, &words, 0);
        assert_eq!(done, 0);
        assert_eq!(total, 3);
        assert_eq!(current, "one");
        let (done, _, current) = word_stats(&chars, &words, 7);
        assert_eq!(done, 2);
        assert_eq!(current, "three");
        let (done, total, _) = word_stats(&chars, &words, chars.len());
        assert_eq!(done, total);
    }
}
