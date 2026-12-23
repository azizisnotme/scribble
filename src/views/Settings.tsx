import { useEffect, useRef, useState } from 'react'
import { ControlsPanel } from '@/components/Preferences'
import { Database, Download, Info, RotateCcw, Upload } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { openReleasePage, useAvailableVersion } from '@/lib/release-info'
import { installAvailableUpdate } from '@/lib/auto-update'
import { useAuth } from '@/contexts/auth'
import { useAppPolicy } from '@/lib/app-policy'
import { ThemePicker } from '@/components/ThemePicker'
import { inTauri } from '@/lib/ipc'
import { refreshLiveDraft } from '@/lib/live-draft'
import { createBackup, restoreBackup } from '@/lib/storage'
import { resetOnboarding } from '@/lib/onboarding'

interface AppInfo {
  name: string
  version: string
  rust_version: string
  target_triple: string
}

export function Settings() {
  const { isAdmin } = useAuth()
  const policy = useAppPolicy()
  const backupsAllowed = isAdmin || policy.backupOn
  const [info, setInfo] = useState<AppInfo | null>(null)
  const availableVersion = useAvailableVersion()
  const [updateBusy, setUpdateBusy] = useState(false)
  const [updateNote, setUpdateNote] = useState<string | null>(null)
  const [dataNote, setDataNote] = useState<string | null>(null)
  const backupInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!inTauri) return
    let alive = true
    import('@tauri-apps/api/core').then(({ invoke }) => {
      invoke('app_info').then((data) => {
        if (alive) setInfo(data as AppInfo)
      })
    })
    return () => {
      alive = false
    }
  }, [])

  const exportBackup = () => {
    const blob = new Blob([JSON.stringify(createBackup(), null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `scribble-backup-${new Date().toISOString().slice(0, 10)}.json`
    anchor.click()
    URL.revokeObjectURL(url)
    setDataNote('Backup exported.')
  }

  const importBackup = async (file: File) => {
    try {
      const count = restoreBackup(JSON.parse(await file.text()))
      refreshLiveDraft()
      setDataNote(`Restored ${count} local items. Restart Scribble to refresh every view.`)
    } catch (error) {
      setDataNote(error instanceof Error ? error.message : 'Could not import this backup.')
    }
  }

  return (
    <div className="h-full min-h-0 overflow-auto px-6 pb-6">
      <div className="mx-auto flex max-w-3xl flex-col gap-5 py-4">
        <ControlsPanel />
        <Card className="overflow-hidden border-border/60">
          <div className="flex items-start gap-3 border-b border-border/55 px-6 py-5">
            <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
              <Info className="h-4 w-4" strokeWidth={2} />
            </span>
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight text-foreground">About this build</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                Typing, document imports and image recognition run locally. The optional writing model downloads on first use.
              </p>
              {info && (
                <p className="mt-3 font-mono text-[11px] text-muted-foreground">
                  {info.name} v{info.version} · rust ≥ {info.rust_version} · {info.target_triple}
                </p>
              )}
            </div>
          </div>
        </Card>

        <Card className="overflow-hidden border-border/60">
          <div className="border-b border-border/55 px-6 py-4">
            <h2 className="text-[15px] font-semibold text-foreground">Personalization</h2>
            <p className="mt-1 text-[13px] text-muted-foreground">Theme presets, stored locally.</p>
          </div>
          <ThemePicker locked={Boolean(policy.lockTheme)} />
        </Card>

        <Card className="overflow-hidden border-border/60">
          <div className="flex items-start gap-3 border-b border-border/55 px-6 py-5">
            <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
              <Database className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[15px] font-semibold text-foreground">Local data and onboarding</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                Back up or restore drafts, scribbles, templates, OCR history, analytics, and preferences.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="secondary" className="rounded-xl" disabled={!backupsAllowed} onClick={exportBackup}>
                  <Download />
                  Export backup
                </Button>
                <Button type="button" size="sm" variant="outline" className="rounded-xl" disabled={!backupsAllowed} onClick={() => backupInput.current?.click()}>
                  <Upload />
                  Import backup
                </Button>
                <Button type="button" size="sm" variant="ghost" className="rounded-xl" onClick={resetOnboarding}>
                  <RotateCcw />
                  Show onboarding
                </Button>
                <input
                  ref={backupInput}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0]
                    if (file) void importBackup(file)
                    event.currentTarget.value = ''
                  }}
                />
              </div>
              {dataNote && <p className="mt-3 text-[12px] text-muted-foreground">{dataNote}</p>}
            </div>
          </div>
        </Card>

        {inTauri && (
          <Card className="overflow-hidden border-border/60">
            <div className="flex items-start gap-3 border-b border-border/55 px-6 py-5">
              <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
                <Download className="h-4 w-4" strokeWidth={2} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-[15px] font-semibold tracking-tight text-foreground">Updates</h2>
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                  {availableVersion ? 'Scribble v' + availableVersion + ' is available on GitHub.' : 'Scribble checks GitHub at startup and every four hours. Only signed updates install automatically.'}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={updateBusy}
                    className="rounded-xl"
                    onClick={() => {
                      setUpdateNote(null)
                      setUpdateBusy(true)
                      void installAvailableUpdate()
                        .then((r) =>
                          setUpdateNote(
                            r === 'unavailable'
                              ? 'Could not check for updates. Try the release page.'
                              : r === 'manual'
                                ? 'Use the Windows installer on the release page.'
                                : r === 'no_update'
                                  ? 'You are up to date.'
                                  : 'Installing… Scribble will restart.',
                          ),
                        )
                        .catch((e: unknown) =>
                          setUpdateNote(e instanceof Error ? e.message : 'Update check failed — see console.'),
                        )
                        .finally(() => setUpdateBusy(false))
                    }}
                  >
                    {updateBusy ? 'Checking…' : 'Check for updates'}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => void openReleasePage()}>Open GitHub releases</Button>
                  {updateNote && (
                    <p className="text-[12px] text-muted-foreground">{updateNote}</p>
                  )}
                </div>
              </div>
            </div>
          </Card>
        )}

      </div>
    </div>
  )
}


