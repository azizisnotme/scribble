import { invoke } from '@tauri-apps/api/core'
import { useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { useAuth } from '@/contexts/auth'
import { docsToken, parseDocsLink, tabChoices, useDocsConnected, type DocsFile, type DocsChoice } from '@/lib/google-docs'
import type { WordWindow } from '@/lib/typing-engine'
import type { Destination } from '@/lib/typing-session'

interface Props {
  destination: Extract<Destination, { mode: 'word' | 'docs' }>
  choose: (next: Destination) => void
  running: boolean
  inputStyle: string
}

const action = 'flex items-center gap-1.5 text-xs font-semibold text-primary disabled:opacity-50'

export function DocumentTarget({ destination, choose, running, inputStyle }: Props) {
  const { signInWithGoogle, actionLoading, waitingForBrowser, error: authError } = useAuth()
  const connected = useDocsConnected()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [windows, setWindows] = useState<WordWindow[]>([])
  const [choices, setChoices] = useState<DocsChoice[]>([])
  const [link, setLink] = useState('')
  const generation = useRef(0)
  const invalidate = () => { generation.current += 1 }
  const word = destination.mode === 'word' ? destination.window : undefined
  const doc = destination.mode === 'docs' ? destination.choice : undefined

  async function refreshWord() {
    const request = ++generation.current
    setBusy(true)
    setError('')
    try {
      const rows = await invoke<WordWindow[]>('list_word_windows')
      if (request !== generation.current) return
      setWindows(rows)
      if (!rows.length) setError('Open an editable document in desktop Word and refresh.')
    } catch (cause) {
      if (request === generation.current) { setError(String(cause)); setWindows([]) }
    } finally {
      if (request === generation.current) setBusy(false)
    }
  }

  useEffect(() => {
    if (destination.mode === 'word') void refreshWord()
    return invalidate
  }, [destination.mode])

  async function lookup() {
    const request = ++generation.current
    setBusy(true)
    setError('')
    choose({ mode: 'docs' })
    setChoices([])
    try {
      const { id, tab } = parseDocsLink(link)
      const result = await invoke<DocsFile>('google_document', { id, token: docsToken() })
      if (request !== generation.current) return
      const rows = tabChoices(id, result)
      setChoices(rows)
      const choice = tab ? rows.find(row => row.tab === tab) : rows.length === 1 ? rows[0] : undefined
      if (choice) choose({ mode: 'docs', choice })
      else if (tab) setError('The linked tab is missing. Choose a tab below.')
    } catch (cause) {
      if (request === generation.current) setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      if (request === generation.current) setBusy(false)
    }
  }

  const found = windows.find(item => item.hwnd === word?.hwnd && item.pid === word.pid && item.name === word.name)
  return (
    <div className="space-y-2.5 text-xs leading-relaxed text-muted-foreground">
      {destination.mode === 'word' ? <>
        <div className="flex items-center gap-2">
          <select aria-label="Open Word document" className={inputStyle} disabled={running || busy} value={found?.hwnd ?? 0}
            onChange={e => choose({ mode: 'word', window: windows.find(item => item.hwnd === Number(e.target.value)) })}>
            <option value={0}>{busy ? 'Finding documents…' : word ? 'Choose the document again' : 'Choose an open document…'}</option>
            {windows.map(item => <option key={item.hwnd} value={item.hwnd}>{item.name}{windows.filter(other => other.name === item.name).length > 1 ? ' · ' + item.hwnd : ''}</option>)}
          </select>
          <button type="button" className={action} disabled={running || busy} onClick={() => void refreshWord()} aria-label="Refresh Word documents">
            <RefreshCw className={'size-4 ' + (busy ? 'animate-spin' : '')} />
          </button>
        </div>
        <p>Place your cursor in the body of an open Word document. Scribble writes there while you use another window.</p>
      </> : <>
        <div className="flex items-center justify-between gap-2">
          <span>{connected ? 'Google Docs connected' : 'Use your Scribble account'}</span>
          <button type="button" className={action} disabled={running || busy || actionLoading}
            onClick={() => { choose({ mode: 'docs' }); setChoices([]); setError(''); void signInWithGoogle(true) }}>
            {connected ? 'Reconnect' : 'Connect Google Docs'}
          </button>
        </div>
        {connected ? <>
          <div className="flex items-center gap-2">
            <input type="url" aria-label="Existing Google Docs link" className={inputStyle} disabled={running || busy}
              placeholder="Paste a Google Docs link" value={link} onChange={e => {
                setLink(e.target.value)
                setChoices([])
                setError('')
                choose({ mode: 'docs' })
              }} />
            <button type="button" className={action} disabled={running || busy || !link.trim()} onClick={() => void lookup()}>
              {busy ? 'Checking…' : 'Find tabs'}
            </button>
          </div>
          {(doc || choices.length > 0) && <>
            <p className="break-words font-semibold text-foreground">{doc?.title ?? choices[0]?.title}</p>
            <select aria-label="Google Docs tab" className={inputStyle} value={doc?.tab ?? ''} disabled={running || busy}
              onChange={e => { setError(''); choose({ mode: 'docs', choice: choices.find(item => item.tab === e.target.value) }) }}>
              <option value="" disabled>Choose a document tab…</option>
              {(choices.length ? choices : doc ? [doc] : []).map(item => <option key={item.tab} value={item.tab}>{item.label}</option>)}
            </select>
          </>}
          <p>Appends to the end of this tab in small batches, even with the browser in the background. Other edits can stop the run.</p>
        </> : <p>{waitingForBrowser ? 'Finish granting access in your browser.' : 'Google will ask for access to read and edit your Google Docs. Scribble uses the document link you choose.'}</p>}
        {authError && <p role="alert" className="text-destructive">{authError}</p>}
      </>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </div>
  )
}
