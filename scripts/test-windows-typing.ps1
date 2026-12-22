# Run from an interactive Windows desktop. Only the temporary form receives test input.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$manifest = Join-Path $PSScriptRoot '../src-tauri/Cargo.toml'
$artifacts = cargo test --locked --lib --no-run --message-format=json --manifest-path $manifest |
    ForEach-Object { ConvertFrom-Json $_ } |
    Where-Object { $_.target.name -eq 'scribble_desktop_lib' -and $_.executable }
if ($LASTEXITCODE -ne 0 -or !$artifacts) { throw 'Could not build typing tests.' }

$form = New-Object System.Windows.Forms.Form
$box = New-Object System.Windows.Forms.TextBox
$box.Multiline = $true
$box.Dock = 'Fill'
$form.Controls.Add($box)
$spare = New-Object System.Windows.Forms.TextBox
$spare.Multiline = $true
$spare.Dock = 'Bottom'
$spare.Text = 'Untouched'
$form.Controls.Add($spare)
$oldField = $env:SCRIBBLE_TEST_FIELD
$other = New-Object System.Windows.Forms.Form
$editor = New-Object System.Windows.Forms.TextBox
$editor.Multiline = $true
$editor.Dock = 'Fill'
$editor.Text = '[]'
$other.Controls.Add($editor)
$oldOther = $env:SCRIBBLE_TEST_OTHER
$previous = $env:SCRIBBLE_TEST_HWND
try {
    $env:SCRIBBLE_TEST_HWND = $form.Handle.ToInt64().ToString()
    $form.Text = "Scribble typing test $env:SCRIBBLE_TEST_HWND"
    $env:SCRIBBLE_TEST_OTHER = $other.Handle.ToInt64().ToString()
    $other.Text = "Scribble background test $env:SCRIBBLE_TEST_OTHER"
    $other.Show()
    $editor.Select(1, 0)
    $form.Show()
    $form.Activate()
    $env:SCRIBBLE_TEST_FIELD = $box.Handle.ToInt64().ToString()
    [void]$box.Focus()
    [System.Windows.Forms.Application]::DoEvents()
    $log = New-TemporaryFile
    $outlog = New-TemporaryFile
    $worker = Start-Process -FilePath $artifacts.executable -ArgumentList '--ignored','windows_textbox_smoke' -RedirectStandardOutput $outlog.FullName -RedirectStandardError $log.FullName -WindowStyle Hidden -PassThru
    $limit = [DateTime]::UtcNow.AddSeconds(15)
    while (!$worker.HasExited -and [DateTime]::UtcNow -lt $limit) {
        [System.Windows.Forms.Application]::DoEvents()
        Start-Sleep -Milliseconds 10
    }
    [System.Windows.Forms.Application]::DoEvents()
    $expected = "Scribble 42!`r`nCaf$([char]233) $([char]::ConvertFromUtf32(0x1f980))"
    if (!$worker.HasExited -or $worker.ExitCode -ne 0 -or $box.Text -cne $expected) {
        Get-Content $log.FullName,$outlog.FullName
        throw "Typing test failed. Exit $($worker.ExitCode), received $($box.Text.Length) of $($expected.Length) UTF-16 units."
    }
    if ($spare.Text -cne 'Untouched') { throw 'An unrelated field changed.' }
    if ($editor.Text -cne "[Background`r`n$([char]::ConvertFromUtf32(0x1f980))`tOK]") {
        throw 'Background insertion mismatch.'
    }
    Write-Output 'PASS: background cursor insertion, focus retention and stale cursor rejection.'
    Write-Output 'PASS: target check, multiline Unicode input and backspace.'
} finally {
    $env:SCRIBBLE_TEST_FIELD = $oldField
    $other.Dispose()
    $env:SCRIBBLE_TEST_OTHER = $oldOther
    $form.Dispose()
    if ($outlog) { Remove-Item -LiteralPath $outlog.FullName }
    if ($log) { Remove-Item -LiteralPath $log.FullName }
    $env:SCRIBBLE_TEST_HWND = $previous
}
