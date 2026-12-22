# Static helper for Windows PowerShell 5.1. Input is JSON data only.
$ErrorActionPreference = 'Stop'
$utf8 = [Text.UTF8Encoding]::new($false)
$reader = [IO.StreamReader]::new([Console]::OpenStandardInput(), $utf8)
$writer = [IO.StreamWriter]::new([Console]::OpenStandardOutput(), $utf8)
$writer.AutoFlush = $true
function Send-Reply($value) {
    $writer.WriteLine((ConvertTo-Json -InputObject $value -Compress -Depth 5))
}
try {
    $word = [Runtime.InteropServices.Marshal]::GetActiveObject('Word.Application')
} catch {
    Send-Reply @{error='Open a document in desktop Word and switch back to Scribble, then refresh.'}
    return
}
try {
    while ($null -ne ($line = $reader.ReadLine())) {
        $msg = ConvertFrom-Json -InputObject $line
        if ($msg.op -eq 'list') {
            $windows = @(foreach ($item in $word.Windows) {
                if ($item.Visible -and !$item.Document.ReadOnly) {
                    @{hwnd=[long]$item.Hwnd; name=[string]$item.Document.Name}
                }
            })
            Send-Reply @{ok=$true; windows=$windows}
            return
        }
        if ($msg.op -eq 'attach') {
            $win = $null
            foreach ($item in $word.Windows) {
                if ($item.Hwnd -eq $msg.hwnd -and $item.Document.Name -ceq $msg.name) { $win = $item; break }
            }
            if (!$win -or $win.Document.ReadOnly -or !$win.Visible) {
                Send-Reply @{error='This Word window is no longer available for editing.'}
                return
            }
            $identity = $win.Document.FullName
            $handle = $win.Hwnd
            $range = $win.Selection.Range.Duplicate
            if ($range.Start -ne $range.End -or $range.StoryType -ne 1) {
                Send-Reply @{error='Place the Word cursor in the document body with no text selected.'}
                return
            }
            $position = $range.Start
        } elseif ($msg.op -eq 'insert' -and $null -ne $range) {
            if ($win.Hwnd -ne $handle -or $win.Document.FullName -cne $identity -or
                $win.Document.ReadOnly -or $range.Start -ne $position -or $range.End -ne $position) {
                Send-Reply @{error='The Word destination changed. Check the document and choose it again.'}
                return
            }
            $range.InsertAfter(([string]$msg.text).Replace([char]10,[char]13))
            $range.Collapse(0)
            if ($range.End -le $position) { throw 'Edit not confirmed' }
            $position = $range.End
        } else { throw 'Invalid request' }
        Send-Reply @{ok=$true}
    }
} catch {
    Send-Reply @{error='Word could not complete the request. Check the document and close any dialogs before resuming.'}
}
