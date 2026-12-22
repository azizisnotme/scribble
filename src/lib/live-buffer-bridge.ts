import { typingSessionSnapshot } from '@/lib/typing-session'
import { queueLiveDraft, setLiveDraft } from '@/lib/live-draft'

export function pushTextToLiveBuffer(text: string, afterPush?: () => void): void {
  const draft = text.replace(/\r\n/g, '\n')
  if (!draft.trim()) return
  if (typingSessionSnapshot().running) queueLiveDraft(draft)
  else setLiveDraft(draft)
  afterPush?.()
}
