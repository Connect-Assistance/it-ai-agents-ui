/**
 * Spinner de marca: dos órbitas (azul y tinta) que giran en sentidos opuestos, como las dos
 * formas del logo. Usa las variables del tema, así que se ve bien en claro y oscuro.
 */
export default function Spinner({ size = 28, label = 'Cargando', style, className = '' }) {
  return (
    <svg className={`spinner ${className}`} viewBox="0 0 50 50" width={size} height={size} role="status" aria-label={label} style={style}>
      <circle cx="25" cy="25" r="20" fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="3.5" />
      <circle className="spinner__outer" cx="25" cy="25" r="20" fill="none" stroke="#3168d1" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="62 200" />
      <circle className="spinner__inner" cx="25" cy="25" r="12.5" fill="none" stroke="var(--text-primary)" strokeOpacity="0.8" strokeWidth="3" strokeLinecap="round" strokeDasharray="26 120" />
    </svg>
  )
}

/** Carga de una sección o página completa: spinner centrado con una etiqueta discreta. */
export function PageLoader({ label = 'Cargando…', padding = '3.5rem 1rem' }) {
  return (
    <div className="page-loader" role="status" aria-live="polite" style={{ padding }}>
      <Spinner size={38} label={label} />
      <p>{label}</p>
    </div>
  )
}
