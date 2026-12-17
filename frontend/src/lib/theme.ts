import { useSyncExternalStore } from 'react'

export type ThemeChoice = 'light' | 'dark' | 'system'

// public/theme.js reads the same key before the app loads.
const STORAGE_KEY = 'lanework.theme'
const EVENT = 'lanework:theme-changed'
const systemDark = window.matchMedia('(prefers-color-scheme: dark)')

function readChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved === 'light' || saved === 'dark' ? saved : 'system'
  } catch {
    return 'system'
  }
}

function readIsDark(): boolean {
  const choice = readChoice()
  return choice === 'dark' || (choice === 'system' && systemDark.matches)
}

function apply() {
  document.documentElement.dataset.theme = readIsDark() ? 'dark' : 'light'
  window.dispatchEvent(new Event(EVENT))
}

export function setTheme(choice: ThemeChoice) {
  try {
    if (choice === 'system') localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, choice)
  } catch {
    // Storage is blocked, so the choice can't be remembered.
  }
  apply()
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange)
  return () => window.removeEventListener(EVENT, onChange)
}

/** The saved choice, and whether the page is dark right now. */
export function useTheme(): { choice: ThemeChoice; isDark: boolean } {
  const choice = useSyncExternalStore(subscribe, readChoice)
  const isDark = useSyncExternalStore(subscribe, readIsDark)
  return { choice, isDark }
}

// Follow the system when it flips, and other tabs when the choice changes there.
systemDark.addEventListener('change', apply)
window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEY || e.key === null) apply()
})
