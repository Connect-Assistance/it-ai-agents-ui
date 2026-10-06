import { STC_OPTIONS, useSTC, setSTC } from '../lib/stc.js'

/**
 * Selector de umbral STC (Short Time Call) — aparece inline en cada pantalla.
 * Las llamadas con duración menor al valor elegido se excluyen automáticamente
 * de todos los datos de esa pantalla.
 */
export default function STCSelector() {
  const stc = useSTC()
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
        STC
      </span>
      <div style={{ display: 'flex', gap: 3 }}>
        {STC_OPTIONS.map(s => (
          <button
            key={s}
            onClick={() => setSTC(s)}
            title={`Short Time Call: excluir llamadas menores a ${s}s`}
            style={{
              padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: 500,
              cursor: 'pointer', border: '1px solid',
              background:    stc === s ? 'var(--text-accent, #2563eb)' : 'transparent',
              color:         stc === s ? '#fff'                         : 'var(--text-muted)',
              borderColor:   stc === s ? 'var(--text-accent, #2563eb)' : 'var(--border, #e5e7eb)',
              transition: 'all 120ms',
            }}
          >
            {s}s
          </button>
        ))}
      </div>
    </div>
  )
}
