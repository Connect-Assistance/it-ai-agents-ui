import { useEffect, useState } from 'react'
import { getMetrics, getElevenLabsUsage } from '../lib/api'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'

const AGENT_ID = 'cf3a5fbe-dce8-41d4-92d8-3137ec08cff1'

function today() { return new Date().toISOString().slice(0, 10) }

function fmtDuration(secs) {
  if (secs == null) return '—'
  const m = Math.floor(secs / 60)
  const s = Math.round(secs % 60)
  return m > 0 ? `${m}m ${s}s` : `${s}s`
}

function pct(n, total) {
  if (!total) return 0
  return Math.round((n / total) * 100)
}

// ── Sub-componentes ───────────────────────────────────────────────────────────

function KPICard({ label, value, sub, valueColor }) {
  return (
    <div style={{ background: 'var(--surface-1)', borderRadius: 'var(--radius)', padding: '12px 14px' }}>
      <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 5 }}>{label}</p>
      <p style={{ fontSize: 24, fontWeight: 500, color: valueColor || 'var(--text-primary)', lineHeight: 1 }}>{value ?? '—'}</p>
      {sub && <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{sub}</p>}
    </div>
  )
}

function FunnelRow({ label, value, total, color }) {
  const p = pct(value, total)
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', borderBottom: '0.5px solid var(--border)' }}>
      <span style={{ fontSize: 12, color: 'var(--text-secondary)', width: 120, flexShrink: 0 }}>{label}</span>
      <div style={{ flex: 1, background: 'var(--surface-1)', borderRadius: 3, height: 6, overflow: 'hidden' }}>
        <div style={{ width: `${p}%`, height: 6, background: color, borderRadius: 3, minWidth: value > 0 ? 3 : 0 }} />
      </div>
      <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-primary)', width: 24, textAlign: 'right', flexShrink: 0 }}>{value}</span>
      <span style={{ fontSize: 11, color: 'var(--text-muted)', width: 32, textAlign: 'right', flexShrink: 0 }}>{p}%</span>
    </div>
  )
}

function OutcomeRow({ label, value, total, color }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 7 }}>
      <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0 }} />
      <span style={{ fontSize: 12, color: 'var(--text-secondary)', flex: 1 }}>{label}</span>
      <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-primary)' }}>{value}</span>
      <span style={{ fontSize: 11, color: 'var(--text-muted)', width: 32, textAlign: 'right' }}>{pct(value, total)}%</span>
    </div>
  )
}

function Insight({ icon, text, type }) {
  const color = type === 'warn' ? 'var(--text-warning)' : type === 'ok' ? 'var(--text-success)' : 'var(--text-accent)'
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '7px 0', borderBottom: '0.5px solid var(--border)' }}>
      <i className={`ti ti-${icon}`} style={{ fontSize: 13, color, flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
      <p style={{ fontSize: 12, color: 'var(--text-primary)', lineHeight: 1.5 }} dangerouslySetInnerHTML={{ __html: text }} />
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
    const todayStr = today()
    // Datos de hoy
    getMetrics({ agent_id: AGENT_ID, period: 'daily', from: todayStr, to: todayStr })
      .then(res => {
        setSummary(res.summary)
        setExtended(res.extended_summary || null)
        setAgent(res.agent)
        setLastRefresh(new Date())
      })
      .catch(console.error)
      .finally(() => setLoading(false))

    // Últimos 7 días para gráfico
    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6)
    getMetrics({ agent_id: AGENT_ID, period: 'daily', from: sevenDaysAgo.toISOString().slice(0, 10), to: todayStr })
      .then(res => setWeekMetrics(res.metrics || []))
      .catch(console.error)

    // ElevenLabs usage
    getElevenLabsUsage()
      .then(setUsage)
      .catch(console.error)
  }

  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, 10000)
    return () => clearInterval(interval)
  }, [])

  const s  = summary  || {}
  const ex = extended || {}
  const total = s.total_calls || 0

  // Insights dinámicos
  const insights = []
  if (total > 0) {
    const noInterPct = pct(s.no_response || 0, total)
    if (noInterPct >= 50) {
      insights.push({ icon: 'alert-triangle', type: 'warn', text: `<strong>${noInterPct}% sin interacción</strong> — el agente contacta pero no obtiene respuesta. Revisar prompt o validar serviceNumbers.` })
    }
    const answerRate = s.answer_rate_pct || 0
    if (answerRate === 100) {
      insights.push({ icon: 'phone-check', type: 'ok', text: `<strong>Tasa de contacto 100%</strong> — todos los números están activos.` })
    } else if (answerRate < 50) {
      insights.push({ icon: 'alert-triangle', type: 'warn', text: `<strong>Contacto bajo (${answerRate}%)</strong> — más de la mitad no contesta. Revisar horario de marcación.` })
    }
    const resolvedPct = s.resolved_by_ai_pct || 0
    if (resolvedPct === 0 && total > 0) {
      insights.push({ icon: 'robot', type: 'warn', text: `<strong>0% resueltas por IA</strong> — ninguna llamada resultó en confirm o cancel. Posible problema de prompt.` })
    } else if (resolvedPct >= 70) {
      insights.push({ icon: 'check', type: 'ok', text: `<strong>Resolución IA ${resolvedPct}%</strong> — agente funcionando bien.` })
    }
    if (s.avg_duration_secs != null) {
      const durLabel = fmtDuration(s.avg_duration_secs)
      insights.push({ icon: 'clock', type: 'info', text: `<strong>Duración promedio ${durLabel}</strong> — ${s.avg_duration_secs < 120 ? 'llamadas cortas, consistente con flujo rápido.' : 'llamadas largas, puede indicar confusión del cliente.'}` })
    }
  } else {
    insights.push({ icon: 'info-circle', type: 'info', text: 'Sin llamadas registradas hoy. Inicia una desde <strong>Llamadas</strong>.' })
  }

  // Chart últimos 7 días
  const days = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const key = d.toISOString().slice(0, 10)
    const row = weekMetrics.find(m => m.date === key)
    days.push({ date: ['Do','Lu','Ma','Mi','Ju','Vi','Sa'][d.getDay()], calls: row?.total_calls || 0, isToday: i === 0 })
  }

  // ElevenLabs
  const el = usage?.subscription
  const elPct = el?.usage_percent || 0
  const elColor = elPct >= 90 ? 'var(--fill-danger)' : elPct >= 70 ? '#d97706' : 'var(--fill-success)'
  const elStatus = elPct >= 90 ? 'Crítico' : elPct >= 70 ? 'Moderado' : 'Normal'
  const elTextColor = elPct >= 90 ? 'var(--text-danger)' : elPct >= 70 ? '#b45309' : 'var(--text-success)'

  if (loading) return <div style={{ padding: '2rem', fontSize: 13, color: 'var(--text-muted)' }}>Cargando...</div>

  return (
    <div style={{ padding: '1.5rem', maxWidth: 960 }}>

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem' }}>
        <div>
          <h1 style={{ fontSize: 15, fontWeight: 500, color: 'var(--text-primary)' }}>Dashboard</h1>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
            {agent ? `${agent.name} — ${agent.client}, ${agent.country}` : '—'} · Hoy {today()}
          </p>
        </div>
        {lastRefresh && (
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Actualizado {lastRefresh.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </span>
        )}
      </div>

      {/* KPIs — 4 principales */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10, marginBottom: 12 }}>
        <KPICard label="Total llamadas hoy" value={total || '—'} />
        <KPICard
          label="Tasa de contacto"
          value={total > 0 ? `${s.answer_rate_pct ?? 0}%` : '—'}
          sub={total > 0 ? `${s.answered || 0} de ${total} atendidas` : undefined}
          valueColor={total > 0 ? (s.answer_rate_pct >= 80 ? 'var(--text-success)' : 'var(--text-danger)') : undefined}
        />
        <KPICard
          label="Resueltas por IA"
          value={total > 0 ? `${s.resolved_by_ai_pct ?? 0}%` : '—'}
          sub={total > 0 ? `${(s.confirmed||0)+(s.cancelled||0)} confirm + cancel` : undefined}
          valueColor={total > 0 ? (s.resolved_by_ai_pct >= 50 ? 'var(--text-success)' : 'var(--text-danger)') : undefined}
        />
        <KPICard
          label="Duración promedio"
          value={fmtDuration(s.avg_duration_secs)}
          sub="objetivo < 2m"
        />
      </div>

      {/* Métricas de calidad */}
      {total > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 10, marginBottom: 12 }}>
          <div style={{ background: 'var(--surface-1)', borderRadius: 'var(--radius)', padding: '10px 14px' }}>
            <p style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>Tasa de confirmación</p>
            <p style={{ fontSize: 18, fontWeight: 500, color: s.confirmation_rate >= 50 ? 'var(--text-success)' : 'var(--text-danger)' }}>
              {s.confirmation_rate != null ? `${s.confirmation_rate}%` : '—'}
            </p>
            <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3 }}>confirm / contactados</p>
          </div>
          <div style={{ background: 'var(--surface-1)', borderRadius: 'var(--radius)', padding: '10px 14px' }}>
            <p style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>Contención IA</p>
            <p style={{ fontSize: 18, fontWeight: 500, color: s.containment_rate >= 60 ? 'var(--text-success)' : 'var(--text-danger)' }}>
              {s.containment_rate != null ? `${s.containment_rate}%` : '—'}
            </p>
            <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3 }}>sin intervención humana</p>
          </div>
          <div style={{ background: 'var(--surface-1)', borderRadius: 'var(--radius)', padding: '10px 14px' }}>
            <p style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>Ejecución del tool</p>
            <p style={{ fontSize: 18, fontWeight: 500, color: ex.tool_execution_rate >= 80 ? 'var(--text-success)' : ex.tool_execution_rate != null ? 'var(--text-danger)' : 'var(--text-muted)' }}>
              {ex.tool_execution_rate != null ? `${ex.tool_execution_rate}%` : '—'}
            </p>
            <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3 }}>
              {ex.tool_execution_rate != null ? `${ex.tool_executed_count}/${ex.tool_execution_rate_base} calls` : 'helios callback'}
            </p>
          </div>
          <div style={{ background: 'var(--surface-1)', borderRadius: 'var(--radius)', padding: '10px 14px' }}>
            <p style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>Turnos hasta cierre</p>
            <p style={{ fontSize: 18, fontWeight: 500, color: 'var(--text-primary)' }}>
              {ex.avg_turns_to_resolution != null ? ex.avg_turns_to_resolution : '—'}
            </p>
            <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3 }}>promedio en confirm/cancel</p>
          </div>
          <div style={{ background: 'var(--surface-1)', borderRadius: 'var(--radius)', padding: '10px 14px' }}>
            <p style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>N° equivocado</p>
            <p style={{ fontSize: 18, fontWeight: 500, color: s.wrong_number_rate > 10 ? 'var(--text-danger)' : 'var(--text-primary)' }}>
              {s.wrong_number_rate != null ? `${s.wrong_number_rate}%` : '—'}
            </p>
            <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3 }}>calidad padrón Helios</p>
          </div>
        </div>
      )}

      {/* Fila principal: Embudo + Distribución + Insights */}
      <div style={{ display: 'grid', gridTemplateColumns: '5fr 3fr 4fr', gap: 10, marginBottom: 10 }}>

        {/* Embudo */}
        <div style={{ background: 'var(--surface-2)', border: '0.5px solid var(--border)', borderRadius: 12, padding: '14px 16px' }}>
          <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', fontWeight: 500, marginBottom: 8 }}>Embudo de outcomes — hoy</p>
          <FunnelRow label="Llamadas realizadas" value={total} total={total} color="var(--border-strong)" />
          <FunnelRow label="Contacto efectivo" value={s.answered || 0} total={total} color="#378ADD" />
          <FunnelRow label="Confirmadas" value={s.confirmed || 0} total={total} color="#16a34a" />
          <FunnelRow label="Canceladas" value={s.cancelled || 0} total={total} color="#dc2626" />
          <FunnelRow label="Reagendadas" value={s.rescheduled || 0} total={total} color="#d97706" />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0' }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', width: 120, flexShrink: 0 }}>Sin interacción</span>
            <div style={{ flex: 1, background: 'var(--surface-1)', borderRadius: 3, height: 6, overflow: 'hidden' }}>
              <div style={{ width: `${pct(s.no_response||0, total)}%`, height: 6, background: 'var(--border-strong)', borderRadius: 3, minWidth: (s.no_response||0) > 0 ? 3 : 0 }} />
            </div>
            <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-primary)', width: 24, textAlign: 'right', flexShrink: 0 }}>{s.no_response || 0}</span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', width: 32, textAlign: 'right', flexShrink: 0 }}>{pct(s.no_response||0, total)}%</span>
          </div>
        </div>

        {/* Distribución */}
        <div style={{ background: 'var(--surface-2)', border: '0.5px solid var(--border)', borderRadius: 12, padding: '14px 16px' }}>
          <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', fontWeight: 500, marginBottom: 12 }}>Distribución</p>
          <OutcomeRow label="Confirmadas"      value={s.confirmed||0}   total={total} color="#16a34a" />
          <OutcomeRow label="Canceladas"       value={s.cancelled||0}   total={total} color="#dc2626" />
          <OutcomeRow label="Reagendadas"      value={s.rescheduled||0} total={total} color="#d97706" />
          <OutcomeRow label="Transferidas"     value={s.transferred||0} total={total} color="#2563eb" />
          <OutcomeRow label="Sin interacción"  value={s.no_response||0} total={total} color="var(--border-stronger)" />
          <OutcomeRow label="Buzón / sin resp" value={(s.voicemail||0)+(s.no_answer||0)} total={total} color="var(--border-strong)" />
          <OutcomeRow label="N° equivocado"    value={s.wrong_number||0} total={total} color="#7c3aed" />
          <div style={{ borderTop: '0.5px solid var(--border)', paddingTop: 8, marginTop: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Resueltas IA</span>
            <span style={{ fontSize: 14, fontWeight: 500, color: (s.resolved_by_ai_pct||0) >= 50 ? 'var(--text-success)' : total > 0 ? 'var(--text-danger)' : 'var(--text-muted)' }}>
              {total > 0 ? `${s.resolved_by_ai_pct ?? 0}%` : '—'}
            </span>
          </div>
        </div>

        {/* Insights */}
        <div style={{ background: 'var(--surface-2)', border: '0.5px solid var(--border)', borderRadius: 12, padding: '14px 16px' }}>
          <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', fontWeight: 500, marginBottom: 4 }}>Alertas e insights</p>
          {insights.map((ins, i) => <Insight key={i} {...ins} />)}
        </div>
      </div>

      {/* Fila inferior: Gráfico + ElevenLabs */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>

        {/* Gráfico 7 días */}
        <div style={{ background: 'var(--surface-2)', border: '0.5px solid var(--border)', borderRadius: 12, padding: '14px 16px' }}>
          <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', fontWeight: 500, marginBottom: 10 }}>Volumen — últimos 7 días</p>
          {days.every(d => d.calls === 0) ? (
            <p style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: '2rem 0' }}>Sin datos aún</p>
          ) : (
            <ResponsiveContainer width="100%" height={120}>
              <BarChart data={days} barSize={20}>
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickLine={false} axisLine={false} width={20} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ fontSize: 11, border: '0.5px solid var(--border)', borderRadius: 6, background: 'var(--surface-2)' }}
                  cursor={{ fill: 'var(--surface-1)' }}
                  formatter={(v) => [v, 'Llamadas']}
                />
                <Bar dataKey="calls" radius={[3,3,0,0]}
                  fill="var(--text-muted)"
                  label={false}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* ElevenLabs */}
        <div style={{ background: 'var(--surface-2)', border: '0.5px solid var(--border)', borderRadius: 12, padding: '14px 16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', fontWeight: 500 }}>ElevenLabs · {el?.tier || '—'}</p>
            {el && <span style={{ fontSize: 11, fontWeight: 500, color: elTextColor }}>{elStatus}</span>}
          </div>
          {el ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                <div>
                  <span style={{ fontSize: 22, fontWeight: 500, color: 'var(--text-primary)' }}>
                    {el.character_count >= 1000 ? `${Math.round(el.character_count/1000)}K` : el.character_count}
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 4 }}>
                    / {el.character_limit >= 1000 ? `${Math.round(el.character_limit/1000)}K` : el.character_limit} créditos
                  </span>
                </div>
                <span style={{ fontSize: 13, fontWeight: 500, color: elTextColor }}>{elPct}%</span>
              </div>
              <div style={{ background: 'var(--surface-1)', borderRadius: 4, height: 8, overflow: 'hidden', marginBottom: 8 }}>
                <div style={{ width: `${Math.min(elPct,100)}%`, height: 8, background: elColor, borderRadius: 4, transition: 'width .5s' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Reset {el.days_until_reset != null ? `en ${el.days_until_reset}d` : ''}
                </span>
                {elPct >= 80 && (
                  <span style={{ fontSize: 11, color: 'var(--text-danger)', fontWeight: 500 }}>
                    ⚠ Considera upgrade
                  </span>
                )}
              </div>
              {usage?.usage_by_product?.breakdown && (
                <div style={{ marginTop: 10, borderTop: '0.5px solid var(--border)', paddingTop: 8 }}>
                  {Object.entries(usage.usage_by_product.breakdown)
                    .map(([k,v]) => ({ k, total: (v||[]).reduce((a,n) => a+(n||0),0) }))
                    .filter(x => x.total > 0)
                    .sort((a,b) => b.total-a.total)
                    .slice(0,3)
                    .map(({k,total}) => (
                      <div key={k} style={{ display:'flex', justifyContent:'space-between', fontSize: 11, color:'var(--text-muted)', marginBottom:3 }}>
                        <span>{{ conversational_ai:'Conversational AI', text_to_speech:'TTS', speech_to_text:'STT' }[k]||k}</span>
                        <span style={{fontWeight:500,color:'var(--text-secondary)'}}>{total>=1000?`${Math.round(total/1000)}K`:total}</span>
                      </div>
                    ))
                  }
                </div>
              )}
            </>
          ) : (
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>Cargando uso...</p>
          )}
        </div>
      </div>
    </div>
  )
}
