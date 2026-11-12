import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { DollarSign, Cpu, AudioLines, Receipt } from 'lucide-react'
import { getCosts } from '../lib/api'

// ─────────────────────────────────────────────────────────────────────────────
// Costos del agente seleccionado.
//
// De dónde sale el dato: ElevenLabs envía el costo real de cada llamada dentro
// de raw_payload.metadata del webhook, y ya está guardado en Supabase. No es
// una estimación por minuto — es lo que ElevenLabs factura:
//   metadata.cost_fiat                    → USD de la llamada
//   metadata.charging.llm_price           → parte de LLM
//   metadata.charging.platform_price      → parte de voz/plataforma
//   metadata.cost                         → créditos
//
// El backend agrega esto en /metrics/costs. Mientras ese endpoint no exista,
// la sección se oculta sola en vez de romper el dashboard: es el mismo criterio
// de CCMetrics en AnaDashboard.
// ─────────────────────────────────────────────────────────────────────────────

const C = {
  llm: '#7c3aed',      // morado — el LLM es la parte que hoy domina el costo
  voice: '#2563eb',    // azul — voz y plataforma
  muted: '#9ca3af',
}

const BUCKETS = [
  { key: 'week',  label: 'Semana' },
  { key: 'month', label: 'Mes' },
  { key: 'year',  label: 'Año' },
]

const usd = (n, dec = 2) =>
  n == null ? '—' : `$${Number(n).toLocaleString('es', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`
const int = (n) => (n == null ? '—' : Number(n).toLocaleString('es'))
const pct = (n) => (n == null ? '—' : `${Number(n).toLocaleString('es', { maximumFractionDigits: 1 })}%`)

function KPI({ icon: Icon, label, value, sub, accent, title }) {
  return (
    <div title={title} style={{ background: 'var(--surface-1)', borderRadius: 8, padding: '10px 12px', border: '0.5px solid var(--border)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
        <Icon size={12} color={accent || 'var(--text-muted)'} />
        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{label}</span>
      </div>
      <p style={{ fontSize: 19, fontWeight: 600, color: accent || 'var(--text-primary)', letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>{value}</p>
      {sub && <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{sub}</p>}
    </div>
  )
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const row = payload[0]?.payload || {}
  return (
    <div style={{ background: 'var(--surface-2)', border: '0.5px solid var(--border)', borderRadius: 8, padding: '8px 10px', boxShadow: '0 4px 14px rgba(0,0,0,0.10)' }}>
      <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 5 }}>{row.label || label}</p>
      <p style={{ fontSize: 10, color: C.llm }}>LLM {usd(row.usd_llm)}</p>
      <p style={{ fontSize: 10, color: C.voice }}>Voz {usd(row.usd_voice)}</p>
      <p style={{ fontSize: 10, color: 'var(--text-primary)', marginTop: 4, paddingTop: 4, borderTop: '0.5px solid var(--border)' }}>
        Total {usd(row.usd_total)} · {int(row.calls)} llamadas · {usd(row.usd_per_call)} c/u
      </p>
    </div>
  )
}

export default function CostsSection({ agentId, agentName }) {
  const [bucket, setBucket] = useState('month')

  const { data, isLoading, error } = useQuery({
    queryKey: ['costs', agentId, bucket],
    queryFn: () => getCosts({ agent_id: agentId, bucket, limit: bucket === 'year' ? 5 : 12 }),
    enabled: !!agentId,
    retry: false,
    staleTime: 5 * 60 * 1000,
  })

  // Backend sin el endpoint todavía → no se muestra nada, igual que CCMetrics.
  if (error || (!isLoading && !data?.series?.length)) return null

  const series = data?.series || []
  const t = data?.totals || {}
  const ultimo = series[series.length - 1] || {}

  return (
    <div style={{ background: 'var(--surface-2)', borderRadius: 10, padding: '14px 16px', boxShadow: '0 1px 2px rgba(0,0,0,0.04)', marginBottom: 9 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>Costos</h3>
          <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
            {agentName ? `${agentName} · ` : ''}costo facturado por ElevenLabs, no estimado
          </p>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          {BUCKETS.map(b => {
            const active = bucket === b.key
            return (
              <button key={b.key} onClick={() => setBucket(b.key)}
                style={{ fontSize: 11, padding: '4px 10px', borderRadius: 6, border: '0.5px solid var(--border)', cursor: 'pointer',
                         fontWeight: active ? 600 : 400,
                         background: active ? 'var(--text-primary)' : 'var(--surface-1)',
                         color: active ? 'var(--surface-2)' : 'var(--text-secondary)' }}>
                {b.label}
              </button>
            )
          })}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 9, marginBottom: 12 }}>
        <KPI icon={DollarSign} label={bucket === 'year' ? 'Año en curso' : bucket === 'month' ? 'Mes en curso' : 'Semana en curso'}
          value={usd(ultimo.usd_total)} sub={`${int(ultimo.calls)} llamadas · ${int(ultimo.minutes)} min`}
          title="Suma de metadata.cost_fiat de todas las llamadas del periodo. Es lo que ElevenLabs cobra, no un cálculo por minuto." />
        <KPI icon={Receipt} label="Costo por llamada" value={usd(ultimo.usd_per_call, 2)}
          sub={series.length > 1 ? `antes ${usd(series[series.length - 2]?.usd_per_call, 2)}` : null}
          title="Costo del periodo dividido entre las llamadas del periodo." />
        <KPI icon={Cpu} label="LLM" value={usd(ultimo.usd_llm)} accent={C.llm} sub={pct(ultimo.llm_pct) + ' del total'}
          title="charging.llm_price: los tokens que el modelo procesa en cada turno. El prompt del agente se reenvía completo en cada turno, así que esta cifra crece con el tamaño del prompt, no con la duración de la llamada." />
        <KPI icon={AudioLines} label="Voz y plataforma" value={usd(ultimo.usd_voice)} accent={C.voice}
          sub={ultimo.usd_total ? pct(100 - (ultimo.llm_pct || 0)) + ' del total' : null}
          title="charging.platform_price: transcripción, síntesis de voz y minutos de plataforma." />
      </div>

      <div style={{ height: 150 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={series} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
            <XAxis dataKey="label" tick={{ fontSize: 9, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
            <YAxis tick={{ fontSize: 9, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} tickFormatter={v => `$${v >= 1000 ? (v / 1000) + 'k' : v}`} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(0,0,0,0.03)' }} />
            <Bar dataKey="usd_llm"   stackId="c" fill={C.llm}   radius={[0, 0, 0, 0]} />
            <Bar dataKey="usd_voice" stackId="c" fill={C.voice} radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 8, flexWrap: 'wrap' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10, color: 'var(--text-muted)' }}>
          <span style={{ width: 8, height: 8, borderRadius: 2, background: C.llm }} /> LLM
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10, color: 'var(--text-muted)' }}>
          <span style={{ width: 8, height: 8, borderRadius: 2, background: C.voice }} /> Voz y plataforma
        </span>
        <span style={{ flex: 1 }} />
        {t.usd_total != null && (
          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
            Acumulado del periodo mostrado: <strong style={{ color: 'var(--text-primary)' }}>{usd(t.usd_total)}</strong>
            {t.credits != null && ` · ${int(t.credits)} créditos`}
          </span>
        )}
      </div>
    </div>
  )
}
