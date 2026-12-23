/** Persisted UI palette — mirrors Python ``THEME_PRESETS`` ids where possible. */

export type UiThemeId =
  | 'studio'
  | 'cobalt'
  | 'bloodlust'
  | 'toxic'
  | 'hearth'
  | 'tide'
  | 'noir'
  | 'sketch'
  | 'classic_light'
  | 'frost'
  | 'parchment'
  | 'classic_dark'

const THEME_IDS: UiThemeId[] = [
  'studio',
  'cobalt',
  'bloodlust',
  'toxic',
  'hearth',
  'tide',
  'noir',
  'sketch',
  'classic_light',
  'frost',
  'parchment',
  'classic_dark',
]

const STORAGE_KEY = 'scribble_ui_theme'

function readTheme(): UiThemeId {
  const saved = localStorage.getItem(STORAGE_KEY)
  return THEME_IDS.includes(saved as UiThemeId) ? (saved as UiThemeId) : 'studio'
}

export function initUiTheme(): void {
  applyUiThemeToDom(readTheme())
}

export function getUiTheme(): UiThemeId {
  return readTheme()
}

export function setUiTheme(id: UiThemeId): void {
  localStorage.setItem(STORAGE_KEY, id)
  applyUiThemeToDom(id)
  if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
    void import('@tauri-apps/api/event').then(({ emit }) => emit('ui://theme', id))
  }
}

function applyUiThemeToDom(id: UiThemeId): void {
  const root = document.documentElement
  root.style.colorScheme = ['classic_light','frost','parchment'].includes(id) ? 'light' : 'dark'
  const hue = localStorage.getItem('scribble_accent')
  const light = root.style.colorScheme === 'light'
  for (const prop of ['--primary', '--ring', '--primary-foreground']) root.style.removeProperty(prop)
  if (hue && /^\d{1,3}$/.test(hue)) {
    const accent = hue + (light ? ' 74% 32%' : ' 86% 73%')
    root.style.setProperty('--primary', accent)
    root.style.setProperty('--ring', accent)
    root.style.setProperty('--primary-foreground', light ? '0 0% 100%' : '222 42% 8%')
  }
  if (id === 'cobalt') delete root.dataset.uiTheme
  else root.dataset.uiTheme = id
}
