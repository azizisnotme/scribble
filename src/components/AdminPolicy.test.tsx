import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { policySnapshot, startAppPolicy } from '@/lib/app-policy'
import { Dashboard } from '@/views/Dashboard'
import { AdminPolicy } from './AdminPolicy'
import { NOTICE_CHANGED_EVENT, NoticeBanner } from './NoticeBanner'

const read = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase', () => ({
  supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: read }) }) }) },
}))

const controls = {
  dashboard_kicker: '123', dashboard_headline: '123', welcome_title: '123', welcome_body: '123',
  status_line: '123', lock_theme: 'tide', allowed_domain: 'example.org', signups_open: false,
  maintenance_on: true, min_version: '0.7.0', max_wpm: 75,
}

let root: Root
let host: HTMLDivElement
const save = vi.fn()
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  save.mockClear()
  read.mockReset()
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  localStorage.clear()
  vi.unstubAllGlobals()
})

function button(name: string) {
  return Array.from(host.querySelectorAll('button')).find(b => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === name)!
}
const click = (name: string) => act(async () => button(name).click())
const renderPolicy = (busy = false, disabled = false) =>
  act(async () => root.render(<AdminPolicy controls={controls} busy={busy} disabled={disabled} onSave={save} />))
const refresh = () => act(async () => { window.dispatchEvent(new Event(NOTICE_CHANGED_EVENT)) })

it('resets one field and lets the admin discard it before saving', async () => {
  await renderPolicy()
  const headline = host.querySelector<HTMLInputElement>('#dashboardHeadline')!
  await click('Reset Dashboard headline')
  expect(headline.value).toBe('')
  expect(host.querySelector<HTMLInputElement>('#dashboardKicker')!.value).toBe('123')
  await click('Discard changes')
  expect(headline.value).toBe('123')
  expect(button('Save all policy').disabled).toBe(true)
  expect(save).not.toHaveBeenCalled()
  await click('Reset Dashboard headline')
  await click('Save all policy')
  expect(save).toHaveBeenCalledWith({ dashboard_headline: '', lock_theme: 'tide' })
})

it('clears the five dashboard overrides on save and restores the live dashboard defaults', async () => {
  await renderPolicy()
  await click('Reset all text')
  expect(button('Reset all text').disabled).toBe(true)
  expect(host.querySelector('select')!.value).toBe('tide')
  expect(save).not.toHaveBeenCalled()
  await click('Save all policy')
  expect(save).toHaveBeenCalledWith({
    dashboard_kicker: '', dashboard_headline: '', welcome_title: '', welcome_body: '', status_line: '', lock_theme: 'tide',
  })
  read.mockResolvedValueOnce({ data: controls })
  let stop = () => {}
  try {
    await act(async () => {
      stop = startAppPolicy()
      root.render(<Dashboard onNavigate={vi.fn()} onSendToLive={vi.fn()} />)
    })
    expect(host.textContent).toContain('123 123')
    read.mockResolvedValueOnce({ data: { ...controls, ...save.mock.calls[0][0] } })
    await refresh()
    expect(host.textContent).not.toContain('123 123')
    expect(host.textContent).toContain('Your writing desk')
    expect(host.querySelector('.eyebrow')?.textContent).toBe(
      new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }),
    )
    expect(policySnapshot()).toMatchObject({
      statusLine: '', lockTheme: 'tide', signupsOpen: false, maintenanceOn: true, maxWpm: 75,
    })
  } finally {
    stop()
  }
})

it('keeps other pending edits when resetting text and accepts a fresh custom headline', async () => {
  await renderPolicy()
  const signup = host.querySelector<HTMLInputElement>('input[type=checkbox]')!
  await act(async () => signup.click())
  await click('Reset all text')
  const headline = host.querySelector<HTMLInputElement>('#dashboardHeadline')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(headline, 'hiii')
    headline.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(headline.value).toBe('hiii')
  await click('Reset Dashboard headline')
  await click('Save all policy')
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ dashboard_headline: '', signups_open: true }))
})

it('blocks resets while busy or unavailable', async () => {
  for (const busy of [true, false]) {
    await renderPolicy(busy, !busy)
    await click('Reset all text')
    await click('Reset Welcome message')
    expect(host.querySelector<HTMLTextAreaElement>('#welcomeBody')!.value).toBe('123')
    await click(busy ? 'Saving…' : 'Save all policy')
  }
  expect(save).not.toHaveBeenCalled()
})

it('suppresses release announcements and remembers dismissal until a notice is republished', async () => {
  const notice = { title: 'Service hours', body: 'Back soon', active: true, updated_at: '2026-01-01' }
  read.mockResolvedValueOnce({ data: { ...notice, title: 'Scribble v99.0.0 is available' } })
  await act(async () => root.render(<NoticeBanner />))
  expect(host.textContent).toBe('')
  read.mockResolvedValue({ data: notice })
  await refresh()
  expect(host.textContent).toContain('Back soon')
  await click('Dismiss announcement')
  await act(async () => root.render(null))
  await act(async () => root.render(<NoticeBanner />))
  expect(host.textContent).toBe('')
  read.mockResolvedValueOnce({ data: { ...notice, updated_at: '2026-01-02' } })
  await refresh()
  expect(host.textContent).toContain('Back soon')
  read.mockResolvedValueOnce({ data: { ...notice, active: false } })
  await refresh()
  expect(host.textContent).toBe('')
})
