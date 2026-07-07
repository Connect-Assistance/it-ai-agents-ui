import { useEffect, useState } from 'react'
import { getMetrics } from '../lib/api'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import ElevenLabsUsageCard from '../components/ElevenLabsUsageCard'

const AGENT_ID = 'cf3a5fbe-dce8-41d4-92d8-3137ec08cff1'

const COLOR_MAP = {
  green: '#16a34a',
  red:   '#dc2626',
  blue:  '#2563eb',
  amber: '#d97706',
  gray:  '#9ca3af',
}

const DEFAULT_DONUT_COLORS = [
  '#16a34a','#dc2626','#d97706','#9ca3af','#d1d5db','#e5e7eb',
  '#2563eb','#7c3aed','#f59e0b','#ef4444',
]

function KPICard({ label, value, color }) {
  const textColor = color === 'green'
    ? 'text-green-700'
    : color === 'red'
    ? 'text-red-600'
    : color === 'blue'
    ? 'text-blue-700'
    : 'text-gray-900'

  return (
    <div className="bg-white rounded-lg border border-gray-100 px-5 py-4">
      <p className="text-xs text-gray-400 mb-1">{label}</p>
      <p className={`text-2xl font-semibold ${textColor}`}>{value ?? '—'}</p>
    </div>
  )
}

export default function Dashboard() {
  const [metrics,  setMetrics]  = useState([])
  const [summary,  setSummary]  = useState(null)
  const [config,   setConfig]   = useState(null)
  const [agent,    setAgent]    = useState(null)
  const [loading,  setLoading]  = useState(true)

  const fetchData = () => {
    getMetrics({ agent_id: AGENT_ID, period: 'daily' })
      .then(res => {
        setMetrics(res.metrics || [])
        setSummary(res.summary)
        setConfig(res.metrics_config)
        setAgent(res.agent)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, 30000)
    return () => clearInterval(interval)
  }, [])

  // Build chart data
  const chartData = [...metrics]
    .sort((a, b) => a.date > b.date ? 1 : -1)
    .slice(-30)
    .map(m => ({ date: m.date?.slice(5), calls: m.total_calls }))

  // Build donut data from config or fallback
  const donutKeys = config?.donut || ['confirmed', 'cancelled', 'no_response', 'voicemail', 'no_answer']
  const donutData = summary
    ? donutKeys
        .map((key, i) => ({
          name:  config?.groups?.flatMap(g => g.metrics).find(m => m.key === key)?.label || key,
          value: summary[key] || 0,
          color: config?.groups?.flatMap(g => g.metrics).find(m => m.key === key)?.color || DEFAULT_DONUT_COLORS[i],
        }))
        .filter(d => d.value > 0)
    : []

  // Build KPI strip from config or fallback
  const kpis = config?.kpis || [
    { key: 'total_calls',        label: 'Total llamadas' },
    { key: 'answer_rate_pct',    label: 'Tasa de respuesta', color: 'blue' },
    { key: 'confirmed',          label: 'Confirmadas',       color: 'green' },
    { key: 'cancelled',          label: 'Canceladas',        color: 'red' },
    { key: 'resolved_by_ai_pct', label: 'Resueltas por IA',  color: 'blue' },
  ]

  function getKPIValue(key) {
    if (!summary) return null
    const v = summary[key]
    if (v == null) return null
    if (key.endsWith('_pct')) return `${v}%`
    return v
  }

  if (loading) return <div className="p-8 text-sm text-gray-400">Cargando métricas...</div>

  return (
    <div className="p-6 max-w-6xl">
      <div className="mb-6">
        <h1 className="text-lg font-semibold text-gray-900">Dashboard</h1>
        <p className="text-sm text-gray-400 mt-0.5">
          {agent ? `${agent.name} — ${agent.client}, ${agent.country}` : 'Cargando agente...'}
        </p>
      </div>

      {/* KPI strip — driven by metrics_config */}
      <div className={`grid gap-3 mb-6`} style={{ gridTemplateColumns: `repeat(${kpis.length}, 1fr)` }}>
        {kpis.map(kpi => (
          <KPICard
            key={kpi.key}
            label={kpi.label}
            value={getKPIValue(kpi.key)}
            color={kpi.color}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Volume chart */}
        <div className="md:col-span-2 bg-white rounded-lg border border-gray-100 p-4">
          <p className="text-xs font-medium text-gray-500 mb-3">Volumen diario (últimos 30 días)</p>
          {chartData.length === 0 ? (
            <p className="text-sm text-gray-400 py-8 text-center">Sin datos aún</p>
          ) : (
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={chartData} barSize={12}>
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#9ca3af' }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} tickLine={false} axisLine={false} width={24} />
                <Tooltip
                  contentStyle={{ fontSize: 12, border: '1px solid #e5e7eb', borderRadius: 6, boxShadow: 'none' }}
                  cursor={{ fill: '#f9fafb' }}
                />
                <Bar dataKey="calls" fill="#111827" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Donut — driven by metrics_config */}
        <div className="bg-white rounded-lg border border-gray-100 p-4">
          <p className="text-xs font-medium text-gray-500 mb-3">Distribución de outcomes</p>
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
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
        <ElevenLabsUsageCard />
      </div>
    </div>
  )
}
