import { useEffect, useRef, useState } from 'react'
import { useIsFetching } from '@tanstack/react-query'
import { useActivity } from '../lib/activity'

/**
 * Barra de progreso fina en el borde superior de TODO el sitio. Aparece cuando hay trabajo que el
 * usuario espera: una consulta que aún no tiene datos (primera carga o cambio de filtros en las
 * pantallas con react-query) o una acción registrada con trackActivity (lista de Conversaciones,
 * botón de actualizar). Las recargas en segundo plano no la muestran.
 *
 * Evita el parpadeo: solo se muestra si la espera pasa de SHOW_AFTER_MS y, una vez visible, se queda
 * al menos MIN_VISIBLE_MS.
 */
const SHOW_AFTER_MS = 250
const MIN_VISIBLE_MS = 500

export default function TopProgress() {
  const manual = useActivity()
  const initialLoads = useIsFetching({ predicate: (q) => q.state.data === undefined })
  const busy = manual > 0 || initialLoads > 0

  const [visible, setVisible] = useState(false)
  const shownAt = useRef(0)

  useEffect(() => {
    let t
    if (busy && !visible) {
      t = setTimeout(() => { shownAt.current = Date.now(); setVisible(true) }, SHOW_AFTER_MS)
    } else if (!busy && visible) {
      t = setTimeout(() => setVisible(false), Math.max(0, MIN_VISIBLE_MS - (Date.now() - shownAt.current)))
    }
    return () => clearTimeout(t)
  }, [busy, visible])

  return (
    <div className={`top-progress ${visible ? 'top-progress--on' : ''}`} role="progressbar" aria-hidden={!visible} aria-busy={visible} data-busy={busy}>
      <div className="top-progress__bar" />
    </div>
  )
}
