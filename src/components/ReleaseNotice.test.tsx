import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { open } from '@tauri-apps/plugin-shell'
import { installAvailableUpdate } from '@/lib/auto-update'
import { newerRelease, releasePage } from '@/lib/release-info'
import { version } from '../../package.json'
import { ReleaseNotice } from './ReleaseNotice'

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

it('only notifies for a newer stable release', () => {
  expect(newerRelease({ tag_name: 'v0.10.0' }, '0.6.0')).toBe('0.10.0')
  expect(newerRelease({ tag_name: 'v0.6.0' }, '0.6.0')).toBeNull()
  expect(newerRelease({ tag_name: 'v0.5.0' }, '0.6.0')).toBeNull()
  expect(newerRelease({ tag_name: 'v0.7.0', prerelease: true }, '0.6.0')).toBeNull()
  expect(newerRelease({ tag_name: 'v0.7.0', draft: true }, '0.6.0')).toBeNull()
  expect(() => newerRelease({ tag_name: 'v0.7.0/path' })).toThrow()
})

it('recovers from an offline check and opens only the project page for a manual update', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const fetchRelease = vi.fn().mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ ok: true, json: async () => ({ tag_name: 'v99.0.0', html_url: 'https://example.org/' }) })
  vi.stubGlobal('fetch', fetchRelease)
  const host = document.createElement('div')
  const root = createRoot(host)
  const mount = () => act(async () => root.render(<ReleaseNotice />))
  const dismiss = () => act(async () => host.querySelector<HTMLButtonElement>('button[aria-label]')!.click())
  try {
    await mount()
    expect(host.textContent).toContain('Welcome to Scribble v' + version)
    await dismiss()
    await act(async () => root.render(null))
    await mount()
    expect(host.textContent).toBe('')
    expect(await installAvailableUpdate()).toBe('unavailable')
    await act(async () => {
      const request = installAvailableUpdate()
      expect(installAvailableUpdate()).toBe(request)
      expect(await request).toBe('manual')
    })
    expect(host.textContent).toContain('Scribble v99.0.0 is available')
    host.querySelector('button')!.click()
    expect(open).toHaveBeenCalledWith(releasePage)
    await dismiss()
    expect(host.textContent).toBe('')
    await act(async () => root.render(null))
    await mount()
    expect(host.textContent).toContain('Get update')
  } finally {
    await act(async () => root.unmount())
  }
})
