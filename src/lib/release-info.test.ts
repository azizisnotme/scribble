import { afterEach, expect, it, vi } from 'vitest'
import { open } from '@tauri-apps/plugin-shell'
import { installAvailableUpdate } from '@/lib/auto-update'
import { newerRelease, openReleasePage, releasePage } from '@/lib/release-info'

vi.mock('@/lib/ipc', () => ({ inTauri: true }))
vi.mock('@/lib/typing-session', () => ({ useTypingRunning: () => false }))
vi.mock('@tauri-apps/plugin-updater', () => ({
  check: async () => { throw new Error('No signed manifest') },
}))
vi.mock('@tauri-apps/plugin-shell', () => ({ open: vi.fn() }))

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

it('only reports a newer stable release', () => {
  expect(newerRelease({ tag_name: 'v0.10.0' }, '0.6.0')).toBe('0.10.0')
  expect(newerRelease({ tag_name: 'v0.6.0' }, '0.6.0')).toBeNull()
  expect(newerRelease({ tag_name: 'v0.5.0' }, '0.6.0')).toBeNull()
  expect(newerRelease({ tag_name: 'v0.7.0', prerelease: true }, '0.6.0')).toBeNull()
  expect(newerRelease({ tag_name: 'v0.7.0', draft: true }, '0.6.0')).toBeNull()
  expect(() => newerRelease({ tag_name: 'v0.7.0/path' })).toThrow()
})

it('recovers from an offline check and opens only the project page for a manual update', async () => {
  const fetchRelease = vi.fn().mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ ok: true, json: async () => ({ tag_name: 'v99.0.0', html_url: 'https://example.org/' }) })
  vi.stubGlobal('fetch', fetchRelease)
  expect(await installAvailableUpdate()).toBe('unavailable')
  const request = installAvailableUpdate()
  expect(installAvailableUpdate()).toBe(request)
  expect(await request).toBe('manual')
  expect(open).not.toHaveBeenCalled()
  await openReleasePage()
  expect(open).toHaveBeenCalledWith(releasePage)
})
