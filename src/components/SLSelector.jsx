import { SL_OPTIONS, useSL, setSL } from '../lib/sl.js'

const fmt = s => s < 60 ? `${s}s` : `${s/60}m`

export default function SLSelector() {
  const sl = useSL()
  return (
    <div style={{ display:'flex', alignItems:'center', gap:4 }}>
      <span style={{ fontSize:10, fontWeight:600, color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'0.05em', whiteSpace:'nowrap' }}>SL</span>
      <select value={sl} onChange={e => setSL(Number(e.target.value))}
        title="Umbral de Service Level — % de POs creados en menos de este tiempo"
        style={{ fontSize:12, fontWeight:500, height:28, padding:'0 20px 0 8px', border:'0.5px solid var(--border)', borderRadius:6, background:'var(--surface-2)', color:'var(--text-primary)', cursor:'pointer', appearance:'auto' }}>
        {SL_OPTIONS.map(s => <option key={s} value={s}>{fmt(s)}</option>)}
      </select>
    </div>
  )
}
