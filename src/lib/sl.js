import { useSyncExternalStore } from 'react'

// SL — Service Level (umbral en segundos). % de llamadas con PO creado en ≤ umbral.
export const SL_OPTIONS = [30, 60, 120, 180, 240, 300, 360, 420, 480]
export const SL_DEFAULT = 300

const KEY = 'connect_sl_secs'
function readStorage() {
  try { const v = parseInt(localStorage.getItem(KEY) ?? '', 10); return SL_OPTIONS.includes(v) ? v : SL_DEFAULT }
  catch { return SL_DEFAULT }
}
let current = readStorage()
const subs = new Set()
const emit = () => subs.forEach(f => f())

export function getSL() { return current }
export function setSL(secs) {
  if (!SL_OPTIONS.includes(secs)) return
  current = secs
  try { localStorage.setItem(KEY, String(secs)) } catch { /* modo privado */ }
  emit()
}
export function useSL() {
  return useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb) }, getSL, () => SL_DEFAULT)
}
export const fmtSL = s => (s < 60 ? `${s}s` : `${s / 60}m`)
