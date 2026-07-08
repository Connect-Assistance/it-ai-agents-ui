import { useEffect, useState } from 'react'
import { getMetrics, getElevenLabsUsage } from '../lib/api'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'

const AGENT_ID = 'cf3a5fbe-dce8-41d4-92d8-3137ec08cff1'

function today() { return new Date().toISOString().slice(0, 10) }
function fmtDuration(secs) {
  if (secs == null) return '—'
  const m = Math.floor(secs / 60), s = Math.round(secs % 60)
  return m > 0 ? `${m}m ${s}s` : `${s}s`
}
function pct(n, total) { return total ? Math.round((n / total) * 100) : 0 }
function fmt1(n) { return n == null ? '—' : Number.isInteger(n) ? String(n) : n.toFixed(1) }

// ── Design tokens ─────────────────────────────────────────────────────────────
const B  = '0.5px solid var(--border)'
const R  = 12

// ── Sub-components ────────────────────────────────────────────────────────────

// Card con header interno
function Panel({ label, children, style }) {
  return (
    <div style={{ background:'var(--surface-2)', border:B, borderRadius:R, overflow:'hidden', ...style }}>
      {label && (
        <div style={{ padding:'9px 16px', borderBottom:B, background:'var(--surface-1)' }}>
          <span style={{ fontSize:10, fontWeight:600, textTransform:'uppercase', letterSpacing:'0.07em', color:'var(--text-muted)' }}>
            {label}
          </span>
        </div>
      )}
      {children}
    </div>
  )
}

// KPI grande — para fila principal
function KPI({ label, value, sub, color }) {
  return (
    <div style={{ padding:'16px 18px' }}>
      <p style={{ fontSize:11, color:'var(--text-muted)', marginBottom:6 }}>{label}</p>
      <p style={{ fontSize:26, fontWeight:500, lineHeight:1, color: color || 'var(--text-primary)' }}>{value ?? '—'}</p>
      {sub && <p style={{ fontSize:11, color:'var(--text-muted)', marginTop:5 }}>{sub}</p>}
    </div>
  )
}

// KPI pequeño — para fila de calidad
function KPIs({ label, value, sub, color }) {
  return (
    <div style={{ padding:'12px 18px' }}>
      <p style={{ fontSize:10, color:'var(--text-muted)', marginBottom:4 }}>{label}</p>
      <p style={{ fontSize:19, fontWeight:500, lineHeight:1, color: color || 'var(--text-primary)' }}>{value ?? '—'}</p>
      {sub && <p style={{ fontSize:10, color:'var(--text-muted)', marginTop:4 }}>{sub}</p>}
    </div>
  )
}

// Divider vertical entre KPIs
const VDiv = () => <div style={{ width:'0.5px', background:'var(--border)', alignSelf:'stretch' }} />

function FRow({ label, value, total, color, last }) {
  const p = pct(value, total)
  return (
    <div style={{ display:'flex', alignItems:'center', gap:10, padding:'7px 0', borderBottom: last?'none':B }}>
      <span style={{ fontSize:12, color:'var(--text-secondary)', width:130, flexShrink:0 }}>{label}</span>
      <div style={{ flex:1, background:'var(--surface-1)', borderRadius:3, height:5, overflow:'hidden' }}>
        <div style={{ width:`${p}%`, height:5, background:color, borderRadius:3, minWidth: value>0?3:0 }} />
      </div>
      <span style={{ fontSize:12, fontWeight:500, color:'var(--text-primary)', width:22, textAlign:'right', flexShrink:0 }}>{value}</span>
      <span style={{ fontSize:11, color:'var(--text-muted)', width:34, textAlign:'right', flexShrink:0 }}>{p}%</span>
    </div>
  )
}

function ORow({ label, value, total, color, last }) {
  return (
    <div style={{ display:'flex', alignItems:'center', gap:8, padding:'6px 0', borderBottom: last?'none':B }}>
      <span style={{ width:7, height:7, borderRadius:'50%', background:color, flexShrink:0 }} />
      <span style={{ fontSize:12, color:'var(--text-secondary)', flex:1 }}>{label}</span>
      <span style={{ fontSize:12, fontWeight:500, color:'var(--text-primary)' }}>{value}</span>
      <span style={{ fontSize:11, color:'var(--text-muted)', width:32, textAlign:'right' }}>{pct(value,total)}%</span>
    </div>
  )
}

function Insight({ icon, text, type, last }) {
  const c = type==='warn'?'var(--text-warning)':type==='ok'?'var(--text-success)':'var(--text-accent)'
  return (
    <div style={{ display:'flex', alignItems:'flex-start', gap:8, padding:'7px 0', borderBottom:last?'none':B }}>
      <i className={`ti ti-${icon}`} style={{ fontSize:13, color:c, flexShrink:0, marginTop:2 }} />
      <p style={{ fontSize:12, color:'var(--text-primary)', lineHeight:1.55 }}
         dangerouslySetInnerHTML={{ __html: text }} />
    </div>
  )
}

// ── Dashboard ─────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const [summary,     setSummary]     = useState(null)
  const [extended,    setExtended]    = useState(null)
  const [weekMetrics, setWeekMetrics] = useState([])
  const [agent,       setAgent]       = useState(null)
  const [usage,       setUsage]       = useState(null)
  const [loading,     setLoading]     = useState(true)
  const [lastRefresh, setLastRefresh] = useState(null)

  const fetchData = () => {
    const t = today()
    getMetrics({ agent_id:AGENT_ID, period:'daily', from:t, to:t })
      .then(res => {
        setSummary(res.summary); setExtended(res.extended_summary||null)
        setAgent(res.agent); setLastRefresh(new Date())
      }).catch(console.error).finally(() => setLoading(false))

    const d7 = new Date(); d7.setDate(d7.getDate()-6)
    getMetrics({ agent_id:AGENT_ID, period:'daily', from:d7.toISOString().slice(0,10), to:t })
      .then(res => setWeekMetrics(res.metrics||[])).catch(console.error)

    getElevenLabsUsage().then(setUsage).catch(console.error)
  }

  useEffect(() => { fetchData(); const i=setInterval(fetchData,10000); return ()=>clearInterval(i) }, [])

  const s  = summary  || {}
  const ex = extended || {}
  const total = s.total_calls || 0

  // Insights
  const insights = []
  if (total > 0) {
    const np = pct(s.no_response||0, total)
    if (np >= 50) insights.push({ icon:'alert-triangle', type:'warn', text:`<strong>${np}% sin interacción</strong> — el agente contacta pero no obtiene respuesta. Revisar prompt.` })
    if ((s.answer_rate_pct||0) === 100) insights.push({ icon:'phone-check', type:'ok', text:`<strong>Tasa de contacto 100%</strong> — todos los números están activos.` })
    else if ((s.answer_rate_pct||0) < 50) insights.push({ icon:'alert-triangle', type:'warn', text:`<strong>Contacto bajo (${s.answer_rate_pct}%)</strong> — revisar horario de marcación.` })
    if ((s.resolved_by_ai_pct||0) === 0) insights.push({ icon:'robot', type:'warn', text:`<strong>0% resueltas por IA</strong> — ninguna llamada en confirm o cancel.` })
    else if ((s.resolved_by_ai_pct||0) >= 70) insights.push({ icon:'check', type:'ok', text:`<strong>Resolución IA ${s.resolved_by_ai_pct}%</strong> — agente funcionando bien.` })
    if (ex.avg_turns_to_resolution > 8) insights.push({ icon:'alert-triangle', type:'warn', text:`<strong>${ex.avg_turns_to_resolution} turnos promedio</strong> — alto para confirm/cancel. Objetivo ≤ 8.` })
    if (s.avg_duration_secs != null) insights.push({ icon:'clock', type:'info', text:`<strong>Duración ${fmtDuration(s.avg_duration_secs)}</strong> — ${s.avg_duration_secs<120?'llamadas cortas, flujo eficiente.':'llamadas largas, posible confusión.'}` })
  } else {
    insights.push({ icon:'info-circle', type:'info', text:'Sin llamadas hoy. Inicia una desde <strong>Llamadas</strong>.' })
  }

  // Chart data
  const days = []
  for (let i=6; i>=0; i--) {
    const d=new Date(); d.setDate(d.getDate()-i)
    const row = weekMetrics.find(m=>m.date===d.toISOString().slice(0,10))
    days.push({ date:['Do','Lu','Ma','Mi','Ju','Vi','Sa'][d.getDay()], calls:row?.total_calls||0 })
  }

  // ElevenLabs
  const el = usage?.subscription
  const elPct = el?.usage_percent || 0
  const elColor = elPct>=90?'var(--fill-danger)':elPct>=70?'#d97706':'var(--fill-success)'
  const elTC    = elPct>=90?'var(--text-danger)':elPct>=70?'#b45309':'var(--text-success)'
  const elLabel = elPct>=90?'Crítico':elPct>=70?'Moderado':'Normal'

  if (loading) return <div style={{ padding:'2rem', fontSize:13, color:'var(--text-muted)' }}>Cargando...</div>

  return (
    <div style={{ padding:'1.5rem 1.75rem', maxWidth:980 }}>

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20, paddingBottom:16, borderBottom:B }}>
        <div>
          <h1 style={{ fontSize:15, fontWeight:500, color:'var(--text-primary)' }}>Dashboard</h1>
          <p style={{ fontSize:12, color:'var(--text-muted)', marginTop:2 }}>
            {agent?`${agent.name} — ${agent.client}, ${agent.country}`:'—'} · Hoy {today()}
          </p>
        </div>
        {lastRefresh && (
          <span style={{ fontSize:11, color:'var(--text-muted)' }}>
            Actualizado {lastRefresh.toLocaleTimeString('es',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}
          </span>
        )}
      </div>

      {/* ── Panel 1: KPIs operacionales + calidad ──────────────────────────── */}
      <Panel style={{ marginBottom:12 }}>
        {/* Fila 1 — Operación */}
        <div style={{ borderBottom:B, background:'var(--surface-1)', padding:'7px 18px' }}>
          <span style={{ fontSize:10, fontWeight:600, textTransform:'uppercase', letterSpacing:'0.07em', color:'var(--text-muted)' }}>Operación de hoy</span>
        </div>
        <div style={{ display:'flex', alignItems:'stretch' }}>
          <KPI label="Total llamadas" value={total||'—'} />
          <VDiv />
          <KPI
            label="Tasa de contacto"
            value={total>0?`${s.answer_rate_pct??0}%`:'—'}
            sub={total>0?`${s.answered||0} de ${total} atendidas`:undefined}
            color={total>0?(s.answer_rate_pct>=80?'var(--text-success)':'var(--text-danger)'):undefined}
          />
          <VDiv />
          <KPI
            label="Resueltas por IA"
            value={total>0?`${s.resolved_by_ai_pct??0}%`:'—'}
            sub={total>0?`${(s.confirmed||0)+(s.cancelled||0)} confirm + cancel`:undefined}
            color={total>0?(s.resolved_by_ai_pct>=50?'var(--text-success)':'var(--text-danger)'):undefined}
          />
          <VDiv />
          <KPI label="Duración promedio" value={fmtDuration(s.avg_duration_secs)} sub="objetivo < 2m" />
        </div>

        {/* Fila 2 — Calidad (solo si hay datos) */}
        {total > 0 && (
          <>
            <div style={{ borderTop:B, borderBottom:B, background:'var(--surface-1)', padding:'7px 18px' }}>
              <span style={{ fontSize:10, fontWeight:600, textTransform:'uppercase', letterSpacing:'0.07em', color:'var(--text-muted)' }}>Calidad del agente</span>
            </div>
            <div style={{ display:'flex', alignItems:'stretch' }}>
              <KPIs label="Tasa de confirmación" value={`${s.confirmation_rate??0}%`} sub="confirm / contactados" color={(s.confirmation_rate||0)>=50?'var(--text-success)':'var(--text-danger)'} />
              <VDiv />
              <KPIs label="Contención IA" value={`${s.containment_rate??0}%`} sub="sin intervención humana" color={(s.containment_rate||0)>=60?'var(--text-success)':'var(--text-danger)'} />
              <VDiv />
              <KPIs label="Ejecución del tool" value={ex.tool_execution_rate!=null?`${ex.tool_execution_rate}%`:'—'} sub={ex.tool_execution_rate!=null?`${ex.tool_executed_count}/${ex.tool_execution_rate_base} calls`:'helios callback'} color={ex.tool_execution_rate>=80?'var(--text-success)':ex.tool_execution_rate!=null?'var(--text-danger)':undefined} />
              <VDiv />
              <KPIs label="Turnos hasta cierre" value={fmt1(ex.avg_turns_to_resolution)} sub="promedio confirm/cancel" />
              <VDiv />
              <KPIs label="N° equivocado" value={`${s.wrong_number_rate??0}%`} sub="calidad padrón Helios" color={(s.wrong_number_rate||0)>10?'var(--text-danger)':'var(--text-primary)'} />
            </div>
          </>
        )}
      </Panel>

      {/* ── Panel 2: Análisis ──────────────────────────────────────────────── */}
      <div style={{ display:'grid', gridTemplateColumns:'5fr 3fr 4fr', gap:10, marginBottom:12 }}>

        <Panel label="Embudo de outcomes — hoy">
          <div style={{ padding:'12px 16px' }}>
            <FRow label="Llamadas realizadas" value={total}           total={total} color="var(--border-stronger)" />
            <FRow label="Contacto efectivo"   value={s.answered||0}  total={total} color="#378ADD" />
            <FRow label="Confirmadas"          value={s.confirmed||0} total={total} color="#16a34a" />
            <FRow label="Canceladas"           value={s.cancelled||0} total={total} color="#dc2626" />
            <FRow label="Reagendadas"          value={s.rescheduled||0} total={total} color="#d97706" />
            <FRow label="Sin interacción"      value={s.no_response||0} total={total} color="var(--border-strong)" last />
          </div>
        </Panel>

        <Panel label="Distribución">
          <div style={{ padding:'12px 16px' }}>
            <ORow label="Confirmadas"      value={s.confirmed||0}   total={total} color="#16a34a" />
            <ORow label="Canceladas"       value={s.cancelled||0}   total={total} color="#dc2626" />
            <ORow label="Reagendadas"      value={s.rescheduled||0} total={total} color="#d97706" />
            <ORow label="Transferidas"     value={s.transferred||0} total={total} color="#2563eb" />
            <ORow label="Sin interacción"  value={s.no_response||0} total={total} color="var(--border-stronger)" />
            <ORow label="Buzón / sin resp" value={(s.voicemail||0)+(s.no_answer||0)} total={total} color="var(--border-strong)" />
            <ORow label="N° equivocado"    value={s.wrong_number||0} total={total} color="#7c3aed" last />
            <div style={{ borderTop:B, marginTop:8, paddingTop:8, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <span style={{ fontSize:11, color:'var(--text-muted)' }}>Resueltas IA</span>
              <span style={{ fontSize:14, fontWeight:500, color:(s.resolved_by_ai_pct||0)>=50?'var(--text-success)':total>0?'var(--text-danger)':'var(--text-muted)' }}>
                {total>0?`${s.resolved_by_ai_pct??0}%`:'—'}
              </span>
            </div>
          </div>
        </Panel>

        <Panel label="Alertas e insights">
          <div style={{ padding:'12px 16px' }}>
            {insights.map((ins,i) => <Insight key={i} {...ins} last={i===insights.length-1} />)}
          </div>
        </Panel>
      </div>

      {/* ── Panel 3: Volumen + ElevenLabs ─────────────────────────────────── */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>

        <Panel label="Volumen — últimos 7 días">
          <div style={{ padding:'12px 16px' }}>
            {days.every(d=>d.calls===0) ? (
              <p style={{ fontSize:12, color:'var(--text-muted)', textAlign:'center', padding:'1.5rem 0' }}>Sin datos aún</p>
            ) : (
              <ResponsiveContainer width="100%" height={110}>
                <BarChart data={days} barSize={22}>
                  <XAxis dataKey="date" tick={{ fontSize:11, fill:'var(--text-muted)' }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize:11, fill:'var(--text-muted)' }} tickLine={false} axisLine={false} width={20} allowDecimals={false} />
                  <Tooltip contentStyle={{ fontSize:11, border:B, borderRadius:6, background:'var(--surface-2)', boxShadow:'none' }} cursor={{ fill:'var(--surface-1)' }} formatter={v=>[v,'Llamadas']} />
                  <Bar dataKey="calls" radius={[3,3,0,0]} fill="var(--text-muted)" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>

        <Panel label={`ElevenLabs · ${el?.tier||'—'}`}>
          <div style={{ padding:'12px 16px' }}>
            {el ? (
              <>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', marginBottom:10 }}>
                  <div>
                    <span style={{ fontSize:22, fontWeight:500, color:'var(--text-primary)' }}>
                      {el.character_count>=1000?`${Math.round(el.character_count/1000)}K`:el.character_count}
                    </span>
                    <span style={{ fontSize:12, color:'var(--text-muted)', marginLeft:4 }}>
                      / {el.character_limit>=1000?`${Math.round(el.character_limit/1000)}K`:el.character_limit} créditos
                    </span>
                  </div>
                  <span style={{ fontSize:12, fontWeight:500, color:elTC }}>{elLabel} · {elPct}%</span>
                </div>
                <div style={{ background:'var(--surface-1)', borderRadius:4, height:6, overflow:'hidden', marginBottom:10 }}>
                  <div style={{ width:`${Math.min(elPct,100)}%`, height:6, background:elColor, borderRadius:4 }} />
                </div>
                <div style={{ display:'flex', justifyContent:'space-between', fontSize:11, marginBottom: usage?.usage_by_product?10:0 }}>
                  <span style={{ color:'var(--text-muted)' }}>Reset {el.days_until_reset!=null?`en ${el.days_until_reset}d`:''}</span>
                  {elPct>=80 && <span style={{ color:'var(--text-danger)', fontWeight:500 }}>⚠ Considera upgrade</span>}
                </div>
                {usage?.usage_by_product?.breakdown && (
                  <div style={{ borderTop:B, paddingTop:10 }}>
                    {Object.entries(usage.usage_by_product.breakdown)
                      .map(([k,v])=>({ k, t:(v||[]).reduce((a,n)=>a+(n||0),0) }))
                      .filter(x=>x.t>0).sort((a,b)=>b.t-a.t).slice(0,3)
                      .map(({k,t})=>(
                        <div key={k} style={{ display:'flex', justifyContent:'space-between', fontSize:11, color:'var(--text-muted)', marginBottom:4 }}>
                          <span>{{ conversational_ai:'Conversational AI', text_to_speech:'TTS', speech_to_text:'STT'}[k]||k}</span>
                          <span style={{ fontWeight:500, color:'var(--text-secondary)' }}>{t>=1000?`${Math.round(t/1000)}K`:t}</span>
                        </div>
                      ))
                    }
                  </div>
                )}
              </>
            ) : <p style={{ fontSize:12, color:'var(--text-muted)' }}>Cargando...</p>}
          </div>
        </Panel>
      </div>
    </div>
  )
}
