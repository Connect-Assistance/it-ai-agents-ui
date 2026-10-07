import { SL_OPTIONS, useSL, setSL, fmtSL } from '../lib/sl.js'

export default function SLSelector() {
  const sl = useSL()
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
      <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>SL</span>
      <select value={sl} onChange={e => setSL(Number(e.target.value))}
        title="Service Level — % de solicitudes creadas en menos de este tiempo"
        style={{ fontSize: 12, fontWeight: 500, height: 28, padding: '0 20px 0 8px', border: '0.5px solid var(--border, #e5e7eb)', borderRadius: 6, background: 'var(--surface-2, #fff)', color: 'var(--text-primary)', cursor: 'pointer', appearance: 'auto' }}>
        {SL_OPTIONS.map(s => <option key={s} value={s}>{fmtSL(s)}</option>)}
      </select>
    </div>
  )
}
