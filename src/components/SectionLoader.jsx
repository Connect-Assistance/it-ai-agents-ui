import Spinner from './Spinner'

/**
 * Superposición de carga sobre una sección ya renderizada.
 * El contenedor padre debe tener position:relative (se añade inline si no).
 * Uso:  <div style={{ position:'relative' }}>
 *         {isFetching && <SectionLoader />}
 *         …contenido…
 *       </div>
 */
export default function SectionLoader({ label = 'Actualizando…', minHeight = 80 }) {
  return (
    <div role="status" aria-label={label} style={{
      position: 'absolute', inset: 0, zIndex: 10,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      minHeight,
      background: 'rgba(var(--surface-0-rgb, 255,255,255), 0.72)',
      backdropFilter: 'blur(2px)',
      borderRadius: 'inherit',
      pointerEvents: 'none',
    }}>
      <Spinner size={32} label={label} />
    </div>
  )
}
