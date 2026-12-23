# Scribble

Scribble is a Windows typing assistant. Prepare a draft, choose an editor,
and start a timed run. Standard mode types into the foreground window.
Background mode inserts text into compatible Windows fields while you work
elsewhere. Dedicated Word and Google Docs modes write to an existing
document while you use another app. Image recognition, document imports, drafts and recovery run
locally. Sign-in requires an approved Google account.

## Using the workspace

- Open **Appearance** in the header to choose a theme and accent. Studio is
  the default for new installs. Scribble keeps your existing color preferences.
- Use **Ctrl+K** to find a page or saved scribble. The dashboard also opens
  your three most recently edited scribbles.
- In **Live typing**, paste into a blank draft with **Ctrl+V**, start writing,
  or import TXT, DOCX and PDF documents. Use the bar below the editor to select
  your destination, typing speed and countdown. The sliders button opens typing
  behavior and mini-player settings.
- **Draft options** (the three dots) includes text size, copy and clear. Focus
  mode hides navigation. **Esc** closes the current panel first, then exits
  Focus mode. Animations respect the system reduced motion setting.
- Pick **Slow**, **Normal** or **Turbo** for 80, 220 or 500 WPM. **More**
  opens the full preset list. The number field sets an exact speed within
  the workspace limits.

The installer bundles DM Sans for offline use. See the
[font license](public/DM-Sans-LICENSE.txt).

## Getting updates

[Download the latest Windows installer](https://github.com/azizisnotme/scribble/releases/latest).
Starting with v0.6.0, Scribble checks for updates on launch and every four hours.
A newer signed update can install automatically after typing finishes. For manual
downloads, go to **Settings → Updates → Open GitHub releases**. Version announcements
no longer appear above the workspace.

## Reset dashboard text

In **Admin → Policy → Words people see**, use **Reset** beside a field or
**Reset all text** for all five fields. **Save all policy** applies your changes
for everyone. **Discard changes** restores the saved values before you save.
Clearing both welcome fields removes the dashboard welcome strip. Resetting the
text leaves the theme lock and other settings alone.

The separate **Admin → Notice** banner can be hidden for everyone by unchecking
**Show this notice** and saving. Each device can dismiss a notice until it is republished.

## Stack

| Layer        | Tech                                                            |
|--------------|-----------------------------------------------------------------|
| Window shell | Tauri 2 + Edge WebView2                    |
| Frontend     | React 19, TypeScript, Tailwind 4, shadcn/ui, lucide-react       |
| Typing core  | Rust + [`enigo`](https://crates.io/crates/enigo) (SendInput)    |
| Hotkeys      | `tauri-plugin-global-shortcut` (F9 start, F10 cancel)           |
| OCR          | `tesseract.js` (WASM, lazy-loaded the first time you scan)      |
| Analytics    | `localStorage` (no telemetry)                                   |
| AI chat      | Hardware-adaptive WebLLM running locally through WebGPU         |
| Accounts     | Supabase Auth + Google OAuth                          |

There is **no Python runtime** in the shipped app.

## Quick start

Prereqs: Node 22.13+, Rust (via [rustup](https://rustup.rs/)), and MSVC Build
Tools on Windows.

```bat
:: development with hot reload
npm install
npm run tauri:dev

:: per-user Windows installer (see RELEASE.md for signing)
build.bat
```

The standard Windows installer downloads WebView2 if it is missing. For a build
with the WebView2 installer included, pass `--config src-tauri/tauri.offline.json`
to `tauri build`. Both configurations use the same output name. Keep each
build with its own signature. See [Release checks](RELEASE.md).

The NSIS installer lands in `src-tauri/target/release/bundle/`:

- `nsis/Scribble_<ver>_x64-setup.exe`

It installs into `%LocalAppData%\Scribble` and does **not** trigger a
UAC prompt.

## Google sign-in and admin setup

Configure Google sign-in and the admin menu before distributing a build.

1. Create a project at [Supabase](https://supabase.com/).
2. Open the project's **SQL Editor**, paste the contents of
   `supabase/migrations/001_auth_profiles_and_admin.sql` and
   `supabase/migrations/002_admin_controls.sql`, and run them once. This
   creates account profiles, Row Level Security policies, and
   the admin allowlist for `az.i.zisnotme@gmail.com`.
3. In [Google Auth Platform](https://console.cloud.google.com/auth/), configure
   the consent screen and create an OAuth client of type **Web application**.
   Add this Google authorized redirect URI, replacing the project reference:

   ```text
   https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback
   ```

4. In Supabase, open **Authentication → Providers → Google**, enable Google,
   and enter that client ID and client secret.
5. In **Authentication → URL Configuration**, add these exact redirect URLs to
   the allow list:

   ```text
   http://127.0.0.1:18765/auth/callback
   scribble://auth/callback
   ```

   The first URL is the browser success page. The second is the desktop fallback.

6. Copy `.env.example` to `.env.local`, then copy the project URL and
   **publishable key** from **Project Settings → API**:

   ```powershell
   Copy-Item .env.example .env.local
   ```

   `VITE_SUPABASE_ANON_KEY` may contain either the current publishable key or a
   legacy anon key. Never place a Supabase service-role key in this file.
7. Restart `npm run tauri:dev`, open **Account**, and select **Continue with
   Google**. The browser returns to the app through
   `scribble://auth/callback`. Installed builds register this scheme during
   installation; Windows development builds register it when Scribble starts.

Only the verified Google identity `az.i.zisnotme@gmail.com` receives the Admin
sidebar item. The database independently enforces that allowlist for user
listing, so hiding or modifying the desktop interface cannot
grant admin access. Supabase sessions are split into protected entries in the
operating system credential vault rather than stored in WebView
`localStorage`.

## Layout

```text
.
├── src/                    React frontend
│   ├── components/         Sidebar, Header, StatusBar, OcrCard, DraftingCard
│   ├── views/              Dashboard, Live, OcrScanner, AiCore, Analytics, ...
│   └── lib/
│       ├── ipc.ts              Thin facade for the renderer's local engine
│       ├── local-engine.ts     Analytics + OCR dispatcher (no Python)
│       ├── typing-engine.ts    Tauri command wrappers for type_text / cancel
│       ├── ollama.ts           Streaming HTTP client for the AI Core panel
│       ├── theme.ts            Theme selection persisted to localStorage
│       └── utils.ts
├── src-tauri/              Rust shell
│   ├── Cargo.toml
│   ├── tauri.conf.json     Bundle targets, per-user NSIS, CSP, etc.
│   ├── capabilities/
│   └── src/
│       ├── main.rs         Boots the lib entry point
│       ├── lib.rs          Tauri commands + hotkey registration
│       └── typing.rs       enigo-powered typing task + progress events
├── public/                 Static assets served by Vite
├── index.html              Vite entry
├── vite.config.ts          Bundler config, chunk split for tesseract.js
├── package.json
├── build.bat               One-command release build
├── _legacy_python/         Archived old Python app (not shipped)
└── README.md
```

## Features

### Workspace

Press **Ctrl K** to search available pages and saved scribbles by title or
text. Use the arrow keys to select a result, Enter to open it, and Escape
to close search. The dashboard scratchpad saves locally and can send
a passage directly to Live or add it to the queue. Use **Extract Text**
for pictures and screenshots.

In **My Scribbles** and **Templates**, use **Undo delete** before leaving
the page to restore recently deleted items. Each library has its own search.

### Live typing

Paste text, choose a speed and countdown, then press **Start** or **F9**.
In **Standard** mode, select a target window or focus it during the countdown.
On Windows, Scribble checks the target before each keystroke and stops
if a different window takes focus. **F10** cancels and **F11** pauses or resumes.

For **Background** mode, place the cursor in a Windows editor with no text
selected. In Live, choose Background, refresh the list, choose the editor
and start. Other windows can keep focus. For an editor with multiple
multiline fields, click the desired field first. Scribble uses the last
focused compatible field when Windows exposes one. Browser
documents and custom editors generally require Standard mode. Moving the
cursor or closing the editor stops the run. Typos and deletion repair are
disabled in Background mode. Pick the destination again after an app restart.

#### Choose an existing document

- **Word** works with the running Windows desktop version of Microsoft Word.
  Place a single cursor in the body of an editable document. Switch back to
  Scribble and select **Live → Word**. Refresh and choose the document before
  starting. A hidden Windows PowerShell helper connects to the running Word
  instance and inserts text into a duplicate of the selected range. It never
  starts Word, creates a file, saves the document or activates a window.
  If Word has multiple instances, only the one available through Office
  automation is listed. Word for the web uses Standard mode.
- **Google Docs** requires internet access. Choose **Live → Google Docs →
  Connect Google Docs**. Complete Google consent in the browser with your
  current Scribble account. Paste the existing document's editing link,
  click **Find tabs**, check the displayed document and tab, then start.
  Scribble appends to the **end of that document tab**, independently of
  the browser caret. It sends small batches paced by WPM. An edit from a
  collaborator can stop the run. Closing the browser tab does not cancel
  a run. Use **F10** to stop. A pending batch may still finish. Check the
  last edit before resuming if a network request times out.
- **Other websites** use Standard mode. Activate the correct tab in the
  desired browser window, click the text field, then select the window in
  Live. Standard mode needs focus. Scribble checks the window, process
  and Chromium or Firefox window title. A title change can stop typing.
  Two tabs with identical titles cannot reliably be distinguished.
- **Scribble AI** uses the destination you select in Live. Typing plans
  skip launch, navigation and shortcut steps. If nothing is selected,
  choose the existing target in Live and retry the step. Separate open-only
  requests still launch websites and apps.

Use **Focus mode** to expand the Live editor. Press Escape to bring the
destination and speed controls back. The minus and plus buttons change
the editor text size. Click the size value to reset it. **Typing behavior**
contains pauses, typos and repair options.

The floating mini-player starts off for new installations. Switch it on
in Live or choose a corner in Settings. Enable background display separately
if you want controls to appear over other windows during background runs.
The player shows progress and pause or stop buttons without showing draft text.

#### Google project setup for maintainers

Enable the [Google Docs API](https://console.cloud.google.com/apis/library/docs.googleapis.com)
in the project that owns the Google OAuth client used by Supabase.
Add `https://www.googleapis.com/auth/documents` to the consent configuration.
This [sensitive scope](https://developers.google.com/workspace/docs/api/auth)
grants access to all Google Docs for the account. Include test accounts
while the project is in testing and complete any required verification
before public distribution. Normal sign-in does not request this scope.
Only the **Connect Google Docs** action requests it. The grant is kept
in memory. Reconnect after restarting Scribble or when the grant expires.

Scribble requests only names, tab IDs and revision metadata for the supplied
document. Writes use [tab-specific locations](https://developers.google.com/workspace/docs/api/how-tos/tabs)
and a [required revision](https://developers.google.com/workspace/docs/api/reference/rest/v1/documents/batchUpdate).
Text sent to Google becomes part of the selected document and is visible
to anyone with access to it.

#### Drafts and recovery

Live saves edits immediately. **History** retains up to 12 draft snapshots
on this device. Clearing the editor leaves history intact. Review **History**
and dismiss any recovery prompt before leaving sensitive content on a shared PC.

**Import** reads plain text, DOCX body text and text-based PDF files locally.
For scanned pages, use Extract Text with an image. Selecting multiple files
queues them in order. Each queued item can have its own speed and delay.
Use the up and down arrows to reorder drafts with their speed and delay.
After a finished run the next draft loads for review. An interrupted run
keeps the current draft in place. Verify the destination before starting.

**Resume** starts a new run from the saved character offset. **Load rest**
puts that text in the editor for review. Check the end of the receiving
document first. After an unexpected shutdown, progress may lag behind
the last characters actually written. A new Live run replaces recovery.

Change the three global function keys and the floating player's corner
in Settings. The start shortcut and button share the same policy checks.
Estimates use five characters per word and exclude variable pauses and repairs.

To check Windows typing on an interactive desktop, run
`./scripts/test-windows-typing.ps1` from PowerShell. It briefly focuses a
temporary text box and checks Unicode, Backspace and insertion into a second
unfocused editor while the first keeps focus.
The regular Rust test suite skips this interactive check.

### OCR scanner

Drag-drop an image or click Browse. The first scan downloads the English
model (~10 MB) once and caches it. Results can be edited, restored from local
history, exported, or sent directly into Live.

### AI Core

Uses **WebLLM** through WebGPU. Scribble detects the device tier and tries the
best practical free local model, falling back to a smaller model if needed.
The first model download can be hundreds of megabytes; later sessions use the
local browser cache. No API key, subscription, or separate AI server is needed.

### Analytics

`Live` records every typed session locally. Analytics shows lifetime totals,
today's counts, recent sessions, a 14-day chart, and JSON/CSV export. Settings
can export or restore all Scribble local data.

### Themes

Cobalt, Bloodlust, Toxic, Sketch, Classic Light, Classic Dark — all
hot-swap. Stored locally.

## Default keyboard shortcuts

| Key            | Action                                                |
|----------------|-------------------------------------------------------|
| **Ctrl K**     | Search pages and saved scribbles                       |
| **F9**         | Start typing from the Live buffer                     |
| **F10**        | Cancel any in-progress typing run                     |
| **F11**        | Pause or resume the active typing run                 |
| **Ctrl+Enter** | Send a message in AI Core                             |

If another app owns one of these keys, choose an alternative in Settings.
The in-app controls remain available. Settings also provides seven accent
overrides and a choice of four mini-player positions.

## Optimization notes

The app loads the writing engine when you open Scribble AI. It loads the
OCR engine when you scan, and the document parser when you import a file.
The floating player uses its own lightweight view. During a run Scribble
keeps a limited excerpt around the current word to avoid laying out the
full document on every progress update.

See [release checks and integration notes](RELEASE.md) for installer
profiles, updater signing and the compatibility limits of background typing.

## What was removed / merged in v0.2

The v0.2 refactor consolidated two overlapping codebases (a PyInstaller
CustomTkinter app and an experimental Tauri shell) into one native
build. Specifically:

- **Removed (archived):** every `.py` file at the project root, the
  `scribble_ai/` package, the PyInstaller `.spec` files, the Inno Setup
  `installer.iss`, the WiX `installer.wxs`, the `License.rtf`,
  `build.bat` / `release.bat` / `build_msi.bat`, `client_secret.json`,
  `.env`, `config.json`, and the `python_sidecar/` bridge from the
  Tauri app. Everything sits in `_legacy_python/` if you ever need a
  reference.
- **Removed (deleted):** `build/`, `dist/` (PyInstaller), `Output/`,
  `.venv/`, `__pycache__/`, the previous `scribble_desktop/` wrapper
  directory, the old `launch-app.mjs` Edge launcher, the old Python
  sidecar `sidecar.rs`.
- **Re-implemented in Rust:** the typing engine (was `engine.py`).
- **Re-implemented in TS:** the AI panel now runs hardware-adaptive WebLLM
  locally instead of depending on the Python `scribble_ai` stack.
- **Kept:** the modern React UI, all themes, OCR via tesseract.js,
  analytics, scribble notes, templates.

Before / after sizes:

| Asset                            | Before (Python) | After (Rust)    |
|----------------------------------|-----------------|-----------------|
| Compiled executable              | 388 MB          | ~5 MB           |
| MSI installer                    | 737 MB          | ~5–10 MB        |
| Idle RAM                         | ~600 MB         | ~80–120 MB      |
| Cold start                       | ~6–8 s          | ~0.5 s          |
| First OCR (WASM cold)            | n/a (EasyOCR)   | ~3 s            |
| Subsequent OCR                   | ~2 s            | <1 s            |
