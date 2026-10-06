import { STC_OPTIONS, useSTC, setSTC } from '../lib/stc.js'

/**
 * Selector compacto de umbral STC (Short Time Call).
 * Ocupa el mismo espacio que un <select> estándar.
 */
export default function STCSelector() {
  const stc = useSTC()
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
      <span style={{
        fontSize: 10, fontWeight: 600, color: 'var(--text-muted)',
        textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap',
      }}>
        STC
      </span>
      <select
        value={stc}
        onChange={e => setSTC(Number(e.target.value))}
        title="Short Time Call — excluye llamadas más cortas que este umbral"
        style={{
          fontSize: 12, fontWeight: 500, height: 28, padding: '0 20px 0 8px',
          border: '0.5px solid var(--border, #e5e7eb)',
          borderRadius: 6, background: 'var(--surface-2, #fff)',
          color: 'var(--text-primary)', cursor: 'pointer', appearance: 'auto',
        }}
      >
        {STC_OPTIONS.map(s => (
          <option key={s} value={s}>{s}s</option>
        ))}
      </select>
    </div>
  )
}
