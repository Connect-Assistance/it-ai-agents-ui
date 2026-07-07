import { useEffect, useState } from 'react'
import { getMetrics } from '../lib/api'

const AGENT_ID = 'cf3a5fbe-dce8-41d4-92d8-3137ec08cff1'

const DEFAULT_GROUPS = [
  {
    label: 'Citas',
    metrics: [
      { key: 'confirmed',   label: 'Confirmadas',    color: '#16a34a' },
      { key: 'cancelled',   label: 'Canceladas',     color: '#dc2626' },
      { key: 'rescheduled', label: 'Reagendadas',    color: '#d97706' },
    ],
  },
  {
    label: 'Sin contestar',
    metrics: [
      { key: 'voicemail',   label: 'Buzón de voz',   color: '#9ca3af' },
      { key: 'no_answer',   label: 'Sin respuesta',  color: '#d1d5db' },
      { key: 'no_response', label: 'Sin interacción',color: '#e5e7eb' },
    ],
  },
  {
    label: 'Otros',
    metrics: [
      { key: 'transferred',  label: 'Transferidas',  color: '#2563eb' },
      { key: 'wrong_number', label: 'N° equivocado', color: '#7c3aed' },
      { key: 'hung_up',      label: 'Colgaron',      color: '#f59e0b' },
      { key: 'failed',       label: 'Fallidas',      color: '#ef4444' },
    ],
  },
]

export default function Metrics() {
  const [summary, setSummary] = useState(null)
  const [config,  setConfig]  = useState(null)
  const [agent,   setAgent]   = useState(null)
  const [period,  setPeriod]  = useState('daily')
  const [loading, setLoading] = useState(true)

  const fetchData = () => {
    getMetrics({ agent_id: AGENT_ID, period })
      .then(res => {
        setSummary(res.summary)
        setConfig(res.metrics_config)
        setAgent(res.agent)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    setLoading(true)
    fetchData()
    const interval = setInterval(fetchData, 30000)
    return () => clearInterval(interval)
  }, [period])

  const groups  = config?.groups  || DEFAULT_GROUPS
  const total   = summary?.total_calls || 1

  // Top KPIs — use config kpis or fallback to 3 defaults
  const topKPIs = config?.kpis
    ? config.kpis.slice(0, 3).map(k => ({
        label: k.label,
        value: summary
          ? k.key.endsWith('_pct')
            ? `${summary[k.key] ?? 0}%`
            : summary[k.key] ?? 0
          : '—',
      }))
    : [
        { label: 'Total llamadas',   value: summary?.total_calls ?? '—' },
        { label: 'Resueltas por IA', value: summary ? `${summary.resolved_by_ai_pct ?? 0}%` : '—' },
        { label: 'Duración promedio',value: summary?.avg_duration_secs ? `${Math.round(summary.avg_duration_secs)}s` : '—' },
      ]

  return (
    <div className="p-6 max-w-4xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">Métricas</h1>
          {agent && <p className="text-sm text-gray-400 mt-0.5">{agent.name} — {agent.client}</p>}
        </div>
        <div className="flex rounded-md border border-gray-200 overflow-hidden">
          {['daily', 'monthly'].map(p => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`px-3 py-1.5 text-xs font-medium transition-colors ${period === p ? 'bg-gray-900 text-white' : 'text-gray-500 hover:bg-gray-50'}`}
            >
              {p === 'daily' ? 'Diario' : 'Mensual'}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-gray-400">Cargando métricas...</p>
      ) : !summary ? (
        <p className="text-sm text-gray-400">Sin datos disponibles</p>
      ) : (
        <>
          {/* Top KPIs — from config */}
          <div className="grid gap-3 mb-6" style={{ gridTemplateColumns: `repeat(${topKPIs.length}, 1fr)` }}>
            {topKPIs.map((kpi, i) => (
              <div key={i} className="bg-white border border-gray-100 rounded-lg px-5 py-4">
                <p className="text-xs text-gray-400">{kpi.label}</p>
                <p className="text-2xl font-semibold text-gray-900 mt-1">{kpi.value}</p>
              </div>
            ))}
          </div>

          {/* Metric groups — from config */}
          {groups.map(group => (
            <div key={group.label} className="bg-white border border-gray-100 rounded-lg p-4 mb-3">
              <p className="text-xs font-medium text-gray-400 mb-3 uppercase tracking-wide">{group.label}</p>
              <div className="space-y-2.5">
                {group.metrics.map(({ key, label, color }) => {
                  const val = summary[key] || 0
                  const pct = Math.round((val / total) * 100)
                  return (
                    <div key={key} className="flex items-center gap-3">
                      <span className="w-32 text-sm text-gray-700 truncate">{label}</span>
                      <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
                      </div>
                      <span className="w-8 text-right text-sm font-medium text-gray-900">{val}</span>
                      <span className="w-8 text-right text-xs text-gray-400">{pct}%</span>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
