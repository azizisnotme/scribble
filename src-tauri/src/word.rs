use anyhow::{anyhow, bail, ensure, Result};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};

#[derive(Serialize, Deserialize)]
pub struct WordWindow {
    hwnd: isize,
    name: String,
    #[serde(default)]
    pid: u32,
}

pub struct Word {
    child: tokio::process::Child,
    output: BufReader<tokio::process::ChildStdout>,
}

impl Word {
    #[cfg(windows)]
    fn connect() -> Result<Self> {
        Self::start(include_str!("word.ps1"))
    }

    #[cfg(windows)]
    fn start(script: &str) -> Result<Self> {
        use std::process::Stdio;
        let exe = std::path::PathBuf::from(
            std::env::var_os("SystemRoot").ok_or_else(|| anyhow!("Windows folder unavailable."))?,
        )
        .join(r"System32\WindowsPowerShell\v1.0\powershell.exe");
        let mut child = tokio::process::Command::new(exe)
            .args([
                "-NoLogo",
                "-NoProfile",
                "-NonInteractive",
                "-STA",
                "-Command",
                script,
            ])
            .creation_flags(0x08000000) // CREATE_NO_WINDOW
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .spawn()
            .map_err(|_| anyhow!("Windows PowerShell is required for desktop Word."))?;
        let output = BufReader::new(child.stdout.take().unwrap());
        Ok(Self { child, output })
    }

    #[cfg(not(windows))]
    fn connect() -> Result<Self> {
        bail!("Desktop Word requires Windows.")
    }

    async fn request(&mut self, payload: Value) -> Result<Value> {
        let line = tokio::time::timeout(std::time::Duration::from_secs(10), async {
            let input = self.child.stdin.as_mut().unwrap();
            input.write_all(format!("{payload}\n").as_bytes()).await?;
            input.flush().await?;
            let mut response = String::new();
            self.output.read_line(&mut response).await?;
            Ok::<_, std::io::Error>(response)
        })
        .await
        .map_err(|_| anyhow!("Word did not respond. Check the document before resuming."))?
        .map_err(|_| anyhow!("Lost contact with Word. Check the document before resuming."))?;
        let value: Value = serde_json::from_str(&line).map_err(|_| {
            anyhow!("Could not connect to desktop Word. Check that it is open and ready.")
        })?;
        if let Some(error) = value["error"].as_str() {
            bail!("{error}")
        }
        ensure!(value["ok"] == true, "Unexpected response from Word.");
        Ok(value)
    }

    pub async fn attach(hwnd: isize, pid: u32, name: String) -> Result<Self> {
        ensure!(
            pid != 0 && crate::win_typing::window_pid(hwnd) == pid,
            "The Word window closed. Choose it again."
        );
        let mut word = Self::connect()?;
        word.request(json!({"op":"attach","hwnd":hwnd,"name":name}))
            .await?;
        Ok(word)
    }

    pub async fn insert(&mut self, text: &str) -> Result<()> {
        self.request(json!({"op":"insert","text":text})).await?;
        Ok(())
    }
}

#[tauri::command]
pub async fn list_word_windows() -> Result<Vec<WordWindow>, String> {
    let mut word = Word::connect().map_err(|e| e.to_string())?;
    let mut reply = word
        .request(json!({"op":"list"}))
        .await
        .map_err(|e| e.to_string())?;
    let mut windows: Vec<WordWindow> = serde_json::from_value(reply["windows"].take())
        .map_err(|_| "Word could not list its windows.".to_string())?;
    for item in &mut windows {
        item.pid = crate::win_typing::window_pid(item.hwnd);
    }
    windows.retain(|item| item.pid != 0);
    Ok(windows)
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    // Exercise the packaged helper and JSON pipes without attaching to a user's Word session.
    fn fixture() -> Word {
        let script = include_str!("word.ps1").replace(
            "$word = [Runtime.InteropServices.Marshal]::GetActiveObject('Word.Application')",
            r#"
            $mock = [pscustomobject]@{Start=3; End=3; StoryType=1}
            $mock | Add-Member ScriptMethod InsertAfter {
                param([string]$part)
                if ($this.End -eq 3 -and $part -cne [char]::ConvertFromUtf32(0x1f980)) { throw 'Unicode' }
                if ($this.End -eq 5 -and $part -cne [string][char]13) { throw 'Line break' }
                $this.End += $part.Length
            }
            $mock | Add-Member ScriptMethod Collapse { param($to); if ($to -ne 0) { throw 'Direction' }; $this.Start = $this.End }
            $doc = @{Name='Demo.docx';FullName='Demo.docx';ReadOnly=$false}
            $word = @{Windows=@(@{Visible=$true; Hwnd=37; Document=$doc; Selection=@{Range=@{Duplicate=$mock}}})}
            "#,
        );
        Word::start(&script).unwrap()
    }

    #[tokio::test]
    async fn helper_targets_only_the_pinned_window_and_preserves_unicode() {
        let mut word = fixture();
        let list = word.request(json!({"op":"list"})).await.unwrap();
        assert_eq!(list["windows"][0]["hwnd"], 37);
        let mut word = fixture();
        assert!(word
            .request(json!({"op":"attach","hwnd":38,"name":"Demo.docx"}))
            .await
            .is_err());
        let mut word = fixture();
        word.request(json!({"op":"attach","hwnd":37,"name":"Demo.docx"}))
            .await
            .unwrap();
        word.insert("🦀").await.unwrap();
        word.insert("\n").await.unwrap();
        word.insert("a").await.unwrap();
    }
}
