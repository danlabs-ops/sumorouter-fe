import { useSyncExternalStore } from 'react'

/** What is actually drawn. */
export type Mode = 'light' | 'dark'
/** What the user picked: a fixed mode, or "system", which follows the device and changes with it. */
export type ThemePref = Mode | 'system'

const KEY = 'sumorouter.mode'
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const media = window.matchMedia('(prefers-color-scheme: dark)')

// Nothing stored (or anything unrecognised) means "system", which is what the first paint always did.
const readPref = (): ThemePref => {
  const v = localStorage.getItem(KEY)
  return v === 'light' || v === 'dark' || v === 'system' ? v : 'system'
}

let pref: ThemePref = readPref()
const resolve = (): Mode => (pref === 'system' ? (media.matches ? 'dark' : 'light') : pref)
let mode: Mode = resolve()

// Kumo switches themes via the `data-mode` attribute on <html>.
const apply = () => document.documentElement.setAttribute('data-mode', mode)
apply()

// While following the system, a change of the device's own setting (night mode, say) lands straight away.
media.addEventListener('change', () => {
  if (pref !== 'system') return
  mode = resolve()
  apply()
  emit()
})

function setPref(next: ThemePref) {
  pref = next
  localStorage.setItem(KEY, next)
  mode = resolve()
  apply()
  emit()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/**
 * Shared colour mode so the toggles and charts stay in sync.
 * `mode` is what is drawn; `pref` is what was picked (light, dark or system).
 * `toggle` flips the drawn mode and so turns "system" into a fixed choice.
 */
export function useColorMode() {
  const current = useSyncExternalStore(subscribe, () => mode)
  const picked = useSyncExternalStore(subscribe, () => pref)
  return {
    mode: current,
    pref: picked,
    setPref,
    isDark: current === 'dark',
    toggle: () => setPref(current === 'dark' ? 'light' : 'dark'),
  }
}
