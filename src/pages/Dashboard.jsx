import { useEffect, useState } from 'react'
import { getMetrics } from '../lib/api'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts'

const AGENT_ID = 'cf3a5fbe-dce8-41d4-92d8-3137ec08cff1'

const OUTCOME_COLORS = {
  confirm:     '#16a34a',
  cancel:      '#dc2626',
  reschedule:  '#d97706',
  voicemail:   '#9ca3af',
  no_answer:   '#d1d5db',
  no_response: '#d1d5db',
  wrong_number:'#7c3aed',
  transferred: '#2563eb',
  hung_up:     '#f59e0b',
  failed:      '#ef4444',
}

function KPICard({ label, value, sub, accent }) {
  return (
    <div className="bg-white rounded-lg border border-gray-100 px-5 py-4">
      <p className="text-xs text-gray-400 mb-1">{label}</p>
      <p className={`text-2xl font-semibold ${accent || 'text-gray-900'}`}>{value ?? '—'}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  )
}

export default function Dashboard() {
  const [metrics, setMetrics] = useState([])
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getMetrics({ agent_id: AGENT_ID, period: 'daily' })
      .then(res => {
        setMetrics(res.metrics || [])
        setSummary(res.summary)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  const chartData = [...metrics]
    .sort((a, b) => a.date > b.date ? 1 : -1)
    .slice(-30)
    .map(m => ({ date: m.date?.slice(5), calls: m.total_calls }))

  const donutData = summary ? [
    { name: 'Confirmadas',   value: summary.confirmed,   color: OUTCOME_COLORS.confirm },
    { name: 'Canceladas',    value: summary.cancelled,   color: OUTCOME_COLORS.cancel },
    { name: 'Reagendadas',   value: summary.rescheduled, color: OUTCOME_COLORS.reschedule },
    { name: 'Buzón',         value: summary.voicemail,   color: OUTCOME_COLORS.voicemail },
    { name: 'Sin respuesta', value: summary.no_answer + summary.no_response, color: '#e5e7eb' },
    { name: 'Otros',         value: summary.wrong_number + summary.transferred + summary.hung_up + summary.failed, color: '#f3f4f6' },
  ].filter(d => d.value > 0) : []

  if (loading) {
    return (
      <div className="p-8 text-sm text-gray-400">Cargando métricas...</div>
    )
  }

  return (
    <div className="p-6 max-w-6xl">
      <div className="mb-6">
        <h1 className="text-lg font-semibold text-gray-900">Dashboard</h1>
        <p className="text-sm text-gray-400 mt-0.5">Antonio — MMM Home Services, Puerto Rico</p>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
        <KPICard label="Total llamadas"    value={summary?.total_calls} />
        <KPICard label="Tasa de respuesta" value={summary ? `${summary.answer_rate_pct}%` : null} />
        <KPICard label="Confirmadas"       value={summary?.confirmed}   accent="text-green-700" />
        <KPICard label="Canceladas"        value={summary?.cancelled}   accent="text-red-600" />
        <KPICard label="Resueltas por IA"  value={summary ? `${summary.resolved_by_ai_pct}%` : null} accent="text-blue-700" />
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

        {/* Donut */}
        <div className="bg-white rounded-lg border border-gray-100 p-4">
          <p className="text-xs font-medium text-gray-500 mb-3">Distribución de outcomes</p>
          {donutData.length === 0 ? (
            <p className="text-sm text-gray-400 py-8 text-center">Sin datos aún</p>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={140}>
                <PieChart>
                  <Pie data={donutData} cx="50%" cy="50%" innerRadius={45} outerRadius={65} dataKey="value" strokeWidth={0}>
                    {donutData.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <ul className="mt-2 space-y-1">
                {donutData.map((d, i) => (
                  <li key={i} className="flex items-center justify-between text-xs text-gray-600">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full inline-block" style={{ background: d.color }} />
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
    </div>
  )
}
