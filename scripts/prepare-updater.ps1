# Stage metadata for a local Windows build without publishing it.
param(
    [switch]$Sign,
    [string]$KeyPath = (Join-Path $HOME '.tauri/scribble.key')
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$config = Get-Content -LiteralPath (Join-Path $root 'src-tauri/tauri.conf.json') -Raw | ConvertFrom-Json
$version = $config.version
$dir = Join-Path $root 'src-tauri/target/release/bundle/nsis'
$name = "Scribble_${version}_x64-setup.exe"
$installer = Get-Item -LiteralPath (Join-Path $dir $name)
if ($Sign) {
    $public = (Get-Content -LiteralPath ($KeyPath + '.pub') -Raw).Trim()
    if ($public -cne $config.plugins.updater.pubkey) {
        throw 'This key does not match the updater public key configured in Scribble.'
    }
    $cli = Join-Path $root 'node_modules/.bin/tauri.cmd'
    $original = $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD
    try {
        if (!$original) {
            $secret = Read-Host 'Scribble updater key password' -AsSecureString
            $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password
        }
        & $cli signer sign --private-key-path $KeyPath $installer.FullName
        if ($LASTEXITCODE -ne 0) { throw 'Signing failed. No new metadata generated.' }
    } finally {
        $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = $original
        if ($secret) { $secret.Dispose() }
    }
}
if (!(Test-Path -LiteralPath ($installer.FullName + '.sig'))) {
    throw 'No updater signature. Run ./scripts/prepare-updater.ps1 -Sign from your local terminal.'
}
$sig = Get-Item -LiteralPath ($installer.FullName + '.sig')
if ($sig.Length -eq 0 -or $sig.LastWriteTimeUtc -lt $installer.LastWriteTimeUtc) {
    throw 'Build again with the matching Tauri signing key. Signature missing or stale.'
}
$stage = Join-Path $dir "v$version"
New-Item -ItemType Directory -Path $stage -Force | Out-Null
$manifest = [ordered]@{
    version = $version
    pub_date = $installer.LastWriteTimeUtc.ToString('yyyy-MM-ddTHH:mm:ssZ')
    notes = "Scribble $version for Windows x64"
    platforms = @{
        'windows-x86_64' = @{
            url = "https://github.com/azizisnotme/scribble/releases/download/v$version/$name"
            signature = (Get-Content -LiteralPath $sig.FullName -Raw).Trim()
        }
    }
}
$path = Join-Path $stage 'latest.json'
[IO.File]::WriteAllText($path, ($manifest | ConvertTo-Json -Depth 5), [Text.UTF8Encoding]::new($false))
Write-Output "Staged $path"
Get-FileHash -LiteralPath $installer.FullName | Select-Object Algorithm, Hash
