import { useEffect, useState } from 'react'
import { getMetrics } from '../lib/api'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import ElevenLabsUsageCard from '../components/ElevenLabsUsageCard'

const AGENT_ID = 'cf3a5fbe-dce8-41d4-92d8-3137ec08cff1'

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtDuration(secs) {
  if (secs == null) return '—'
  const m = Math.floor(secs / 60)
  const s = Math.round(secs % 60)
  return m > 0 ? `${m}m ${s}s` : `${s}s`
}

function today() {
  return new Date().toISOString().slice(0, 10)
}

// ── KPI Card ──────────────────────────────────────────────────────────────────

function KPICard({ label, value, color }) {
  const textColor =
    color === 'green' ? 'text-green-700' :
    color === 'red'   ? 'text-red-600'   :
    color === 'blue'  ? 'text-blue-700'  :
    color === 'amber' ? 'text-amber-600' :
    'text-gray-900'
  return (
    <div className="bg-white rounded-lg border border-gray-100 px-4 py-3">
      <p className="text-xs text-gray-400 mb-1 leading-snug">{label}</p>
      <p className={`text-lg font-semibold ${textColor}`}>{value ?? '—'}</p>
    </div>
  )
}

// ── Donut colors ──────────────────────────────────────────────────────────────

const DEFAULT_DONUT_COLORS = [
  '#16a34a','#dc2626','#d97706','#9ca3af','#d1d5db','#e5e7eb',
  '#2563eb','#7c3aed','#f59e0b','#ef4444',
]

// ── Dashboard ─────────────────────────────────────────────────────────────────

export default function Dashboard() {
  const [metrics,  setMetrics]  = useState([])
  const [summary,  setSummary]  = useState(null)
  const [config,   setConfig]   = useState(null)
  const [agent,    setAgent]    = useState(null)
  const [loading,  setLoading]  = useState(true)
  const [lastRefresh, setLastRefresh] = useState(null)

  const fetchData = () => {
    const todayStr = today()
    getMetrics({ agent_id: AGENT_ID, period: 'daily', from: todayStr, to: todayStr })
      .then(res => {
        setMetrics(res.metrics || [])
        setSummary(res.summary)
        setConfig(res.metrics_config)
        setAgent(res.agent)
        setLastRefresh(new Date())
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, 10000) // 10s real-time
    return () => clearInterval(interval)
  }, [])

  // KPI strip — todos los campos relevantes para tiempo real
  const kpis = [
    { label: 'Total llamadas',    key: 'total_calls',            color: null    },
    { label: 'Tasa de contacto',  key: 'answer_rate_pct',        color: 'blue', pct: true },
    { label: 'Confirmadas',       key: 'confirmed',              color: 'green' },
    { label: 'Canceladas',        key: 'cancelled',              color: 'red'   },
    { label: 'Reagendadas',       key: 'rescheduled',            color: 'amber' },
    { label: 'Transferidas',      key: 'transferred',            color: 'blue'  },
    { label: 'Buzón de voz',      key: 'voicemail',              color: null    },
    { label: 'Sin respuesta',     key: 'no_answer',              color: null    },
    { label: 'Sin interacción',   key: 'no_response',            color: null    },
    { label: 'N° equivocado',     key: 'wrong_number',           color: null    },
    { label: 'Colgaron',          key: 'hung_up',                color: null    },
    { label: 'Msg. entregado',    key: 'third_party_msg_delivered', color: 'green' },
    { label: 'Msg. declinado',    key: 'third_party_msg_declined',  color: null    },
    { label: 'Resueltas IA',      key: 'resolved_by_ai_pct',    color: 'blue', pct: true },
    { label: 'Duración prom.',    key: 'avg_duration_secs',      color: null, dur: true },
  ]

  function kpiValue(kpi) {
    if (!summary) return '—'
    const v = summary[kpi.key]
    if (v == null) return '—'
    if (kpi.dur) return fmtDuration(v)
    if (kpi.pct) return `${v}%`
    return v
  }

  // Donut
  const donutKeys = config?.donut || ['confirmed','cancelled','rescheduled','no_response','voicemail','no_answer']
  const allMetrics = config?.groups?.flatMap(g => g.metrics) || []
  const donutData = summary
    ? donutKeys
        .map((key, i) => ({
          name:  allMetrics.find(m => m.key === key)?.label || key,
          value: summary[key] || 0,
          color: allMetrics.find(m => m.key === key)?.color || DEFAULT_DONUT_COLORS[i],
        }))
        .filter(d => d.value > 0)
    : []

  // Chart — últimas 30 entradas históricas para contexto
  const chartData = [...metrics]
    .sort((a, b) => a.date > b.date ? 1 : -1)
    .slice(-30)
    .map(m => ({ date: m.date?.slice(5), calls: m.total_calls }))

  if (loading) return <div className="p-8 text-sm text-gray-400">Cargando...</div>

  return (
    <div className="p-6 max-w-6xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            {agent ? `${agent.name} — ${agent.client}, ${agent.country}` : '—'}
            {' · '}
            <span className="text-xs">Hoy {today()}</span>
          </p>
        </div>
        {lastRefresh && (
          <p className="text-xs text-gray-300">
            Actualizado {lastRefresh.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </p>
        )}
      </div>

      {/* KPI grid — 5 columnas */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 mb-6">
        {kpis.map(kpi => (
          <KPICard key={kpi.key} label={kpi.label} value={kpiValue(kpi)} color={kpi.color} />
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
        <div className="md:col-span-2 bg-white rounded-lg border border-gray-100 p-4">
          <p className="text-xs font-medium text-gray-500 mb-3">Volumen diario (últimos 30 días)</p>
          {chartData.length === 0 ? (
            <p className="text-sm text-gray-400 py-8 text-center">Sin datos aún</p>
          ) : (
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={chartData} barSize={12}>
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#9ca3af' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} tickLine={false} axisLine={false} width={24} />
                <Tooltip contentStyle={{ fontSize: 12, border: '1px solid #e5e7eb', borderRadius: 6, boxShadow: 'none' }} cursor={{ fill: '#f9fafb' }} />
                <Bar dataKey="calls" fill="#111827" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="bg-white rounded-lg border border-gray-100 p-4">
          <p className="text-xs font-medium text-gray-500 mb-3">Distribución de outcomes — hoy</p>
          {donutData.length === 0 ? (
            <p className="text-sm text-gray-400 py-8 text-center">Sin datos aún</p>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={140}>
                <PieChart>
                  <Pie data={donutData} cx="50%" cy="50%" innerRadius={45} outerRadius={65} dataKey="value" strokeWidth={0}>
                    {donutData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <ul className="mt-2 space-y-1">
                {donutData.map((d, i) => (
                  <li key={i} className="flex items-center justify-between text-xs text-gray-600">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full" style={{ background: d.color }} />
                      {d.name}
                    </span>
                    <span className="font-medium text-gray-900">{d.value}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>

      {/* ElevenLabs usage */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <ElevenLabsUsageCard />
      </div>
    </div>
  )
}
