import { useEffect } from 'react'
import { useAuth } from '@/contexts/auth'
import { applyControls, toast } from '@/lib/preferences'
import { policySnapshot, useAppPolicy } from '@/lib/app-policy'
import { useTypingEvents } from '@/lib/typing-engine'
import {
  handleTypingCountdown,
  handleTypingDone,
  handleTypingError,
  handleTypingPauseChange,
  handleTypingProgress,
  startSavedTypingSession,
  stopTypingSession,
  toggleTypingSessionPause,
  typingSessionSnapshot,
} from '@/lib/typing-session'

/** Always mounted — global F9/F10/F11 and typing events even when Live is not on screen. */
export function TypingHost() {
  const { isAdmin, gate } = useAuth()
  const { hotkeysOn } = useAppPolicy()
  useEffect(() => {
    void applyControls(hotkeysOn).catch(e => toast(String(e)))
    return () => { void applyControls(false).catch(() => {}) }
  }, [hotkeysOn])
  useTypingEvents({
    onCountdown: ({ remainingMs }) => handleTypingCountdown(remainingMs),
    onProgress: handleTypingProgress,
    onDone: handleTypingDone,
    onError: handleTypingError,
    onPauseChange: handleTypingPauseChange,
    onHotkeyStart: () => {
      const rules = policySnapshot()
      if (!rules.hotkeysOn || (!isAdmin && gate.maintenanceOn)) return
      if (!typingSessionSnapshot().running) {
        void startSavedTypingSession(rules, isAdmin).catch((error) =>
          handleTypingError(error instanceof Error ? error.message : String(error)),
        )
      }
    },
    onHotkeyCancel: () => void stopTypingSession(),
    onHotkeyPause: () => void toggleTypingSessionPause(),
  })

  return null
}
