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
$previous = $env:SCRIBBLE_TEST_HWND
try {
    $env:SCRIBBLE_TEST_HWND = $form.Handle.ToInt64().ToString()
    $form.Text = "Scribble typing test $env:SCRIBBLE_TEST_HWND"
    $form.Show()
    $form.Activate()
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
    Write-Output 'PASS: target check, multiline Unicode input and backspace.'
} finally {
    $form.Dispose()
    if ($outlog) { Remove-Item -LiteralPath $outlog.FullName }
    if ($log) { Remove-Item -LiteralPath $log.FullName }
    $env:SCRIBBLE_TEST_HWND = $previous
}
