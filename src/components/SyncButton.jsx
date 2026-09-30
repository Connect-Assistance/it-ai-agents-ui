import { useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { syncConversations } from '../lib/api'
import { trackActivity } from '../lib/activity'

/**
 * Botón "actualizar": trae desde ElevenLabs las llamadas que el panel no tenga y luego
 * refresca la pantalla (onDone). Repite mientras el servidor informe trabajo pendiente.
 * Los errores se muestran de forma discreta y breve, sin alarmas.
 *
 * Props: agentId · onDone({loaded}) · compact (solo icono, p. ej. barra móvil) · trailing (texto junto al icono)
 */
const MSG_MS = 5000

/**
 * Lógica del botón, separada de la interfaz para poder probarla. Repite la actualización
 * mientras el servidor informe trabajo pendiente y devuelve el mensaje a mostrar.
 * Los errores se traducen a mensajes discretos; nunca lanza.
 */
export async function runSync(agentId, { onProgress, sync = syncConversations, maxRounds = 40 } = {}) {
  let loaded = 0, failed = 0
  try {
    for (let round = 0; round < maxRounds; round++) {                     // tope de seguridad
      const r = await sync(agentId)
      loaded += r.loaded || 0
      failed = (r.failed || []).length
      if (loaded > 0) onProgress?.(loaded)
      if (!r.remaining || !(r.loaded > 0)) break                          // nada pendiente, o sin avance → no insistir
    }
    const message = loaded > 0 ? `${loaded} ${loaded === 1 ? 'llamada recuperada' : 'llamadas recuperadas'}`
      : failed > 0 ? `${failed} sin poder recuperar` : 'Todo al día'
    return { loaded, message }
  } catch (e) {
    if (e.status === 429) return { loaded, message: 'Todo al día' }       // acaba de actualizarse
    if (e.status === 409) return { loaded, message: 'Ya se está actualizando…' }
    return { loaded, message: 'No se pudo actualizar. Intenta de nuevo.' }
  }
}

export default function SyncButton({ agentId, onDone, compact = false, trailing = '', style }) {
  const [running, setRunning] = useState(false)
  const [msg, setMsg] = useState('')
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const flash = (text) => { setMsg(text); clearTimeout(timer.current); timer.current = setTimeout(() => setMsg(''), MSG_MS) }

  async function run() {
    if (running) return
    setRunning(true); setMsg('')
    const text = await trackActivity(runSync(agentId, { onProgress: (n) => setMsg(`Recuperando… ${n}`) }))
    flash(text.message)
    setRunning(false)
    onDone?.({ loaded: text.loaded })                                     // siempre refresca lo que se ve
  }

  const label = 'Actualizar y traer las llamadas que falten'
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, ...style }}>
      <style>{`@keyframes sync-spin{to{transform:rotate(360deg)}}`}</style>
      <button onClick={run} disabled={running} aria-label={label} title={label}
        style={compact
          ? { width: 38, height: 38, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '0.5px solid var(--border)', borderRadius: 8, background: 'var(--surface-2)', color: 'var(--text-secondary)', cursor: running ? 'default' : 'pointer' }
          : { display: 'inline-flex', alignItems: 'center', gap: 5, background: 'var(--surface-2)', border: '0.5px solid var(--border)', borderRadius: 6, padding: '5px 10px', fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', cursor: running ? 'default' : 'pointer' }}>
        <RefreshCw size={compact ? 16 : 13} style={{ animation: running ? 'sync-spin .8s linear infinite' : 'none' }} />
        {!compact && (trailing || 'Actualizar')}
      </button>
      {msg && <span role="status" style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{msg}</span>}
    </span>
  )
}
