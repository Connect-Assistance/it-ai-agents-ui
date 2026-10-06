/**
 * STC — Short Time Call
 * Umbral global de duración mínima en segundos. Las llamadas con duración
 * menor a este valor se excluyen de Conversaciones, Métricas, Dashboard
 * e Inbound en todos los agentes.
 *
 * Por defecto: 10 segundos. El usuario puede cambiarlo desde Configuración.
 * Se persiste en localStorage para que sobreviva recargas.
 */
import { useSyncExternalStore } from 'react'

export const STC_OPTIONS = [0, 5, 10, 15, 20, 25, 30]
export const STC_DEFAULT = 10

const KEY = 'connect_stc_secs'

function readStorage() {
  const v = parseInt(localStorage.getItem(KEY) ?? '', 10)
  return STC_OPTIONS.includes(v) ? v : STC_DEFAULT
}

let current = readStorage()
const subs = new Set()
const emit = () => subs.forEach(f => f())

export function getSTC() { return current }

export function setSTC(secs) {
  if (!STC_OPTIONS.includes(secs)) return
  current = secs
  localStorage.setItem(KEY, String(secs))
  emit()
}

export function useSTC() {
  return useSyncExternalStore(
    cb => { subs.add(cb); return () => subs.delete(cb) },
    getSTC,
    () => STC_DEFAULT,
  )
}
