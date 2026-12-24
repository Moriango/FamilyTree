export const THEMES = [
  { id: 'paper', name: 'Paper' },
  { id: 'grove', name: 'Grove' },
  { id: 'forest', name: 'Forest' },
  { id: 'autumn', name: 'Autumn' },
  { id: 'orchard', name: 'Orchard' },
  { id: 'harbor', name: 'Harbor' },
  { id: 'sand', name: 'Sand' },
  { id: 'dusk', name: 'Dusk' },
  { id: 'night', name: 'Night' },
  { id: 'space', name: 'Outer space' },
] as const

export type ThemeId = (typeof THEMES)[number]['id']

const STORAGE_KEY = 'kin-theme'

export function isTheme(value: string | null): value is ThemeId {
  return THEMES.some((theme) => theme.id === value)
}

export function loadTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return isTheme(saved) ? saved : 'paper'
  } catch {
    return 'paper'
  }
}

export function applyTheme(id: ThemeId) {
  document.documentElement.dataset.theme = id
  try {
    localStorage.setItem(STORAGE_KEY, id)
  } catch {
    // The theme still applies for this visit if storage is blocked.
  }
}
