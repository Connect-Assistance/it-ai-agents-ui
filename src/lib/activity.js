import { useSyncExternalStore } from 'react'

// Contador global de "trabajo en curso" iniciado por el usuario (cargar una lista, actualizar…).
// Lo consume la barra de progreso superior. Las recargas automáticas en segundo plano (RTA cada
// 5 s, dashboard cada 30 s) NO pasan por aquí, para que la barra no parpadee sola.
let count = 0
const subs = new Set()
const emit = () => subs.forEach(f => f())

export function beginActivity() { count += 1; emit() }
export function endActivity() { count = Math.max(0, count - 1); emit() }

/** Envuelve una promesa: cuenta como actividad mientras está pendiente. */
export function trackActivity(promise) {
  beginActivity()
  return Promise.resolve(promise).finally(endActivity)
}

export function useActivity() {
  return useSyncExternalStore(
    (cb) => { subs.add(cb); return () => subs.delete(cb) },
    () => count,
    () => 0,
  )
}
