import { useAgent } from '../hooks/useAgent'
import { useEffect, useState } from 'react'
import { getMetrics } from '../lib/api'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, Legend } from 'recharts'


// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtDuration(secs) {
  if (secs == null) return '—'
  const m = Math.floor(secs / 60)
  const s = Math.round(secs % 60)
  return m > 0 ? `${m}m ${s}s` : `${s}s`
}

function defaultFrom(period) {
  const d = new Date()
  if (period === 'monthly') { d.setMonth(d.getMonth() - 6); return d.toISOString().slice(0, 7) }
  d.setDate(d.getDate() - 6) // últimos 7 días incluyendo hoy
  return d.toISOString().slice(0, 10)
}

// Presets rápidos para daily
const PRESETS = [
  { label: 'Hoy',       days: 0  },
  { label: '7 días',    days: 6  },
  { label: '30 días',   days: 29 },
]

function defaultTo(period) {
  const d = new Date()
  return period === 'monthly' ? d.toISOString().slice(0, 7) : d.toISOString().slice(0, 10)
}

// ── Grupos de métricas ─────────────────────────────────────────────────────────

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
      { key: 'voicemail',   label: 'Buzón de voz',    color: '#9ca3af' },
      { key: 'no_answer',   label: 'Sin respuesta',   color: '#6b7280' },
      { key: 'no_response', label: 'Sin interacción', color: '#d1d5db' },
    ],
  },
  {
    label: 'Otros',
    metrics: [
      { key: 'transferred',              label: 'Transferidas',      color: '#2563eb' },
      { key: 'wrong_number',             label: 'N° equivocado',     color: '#7c3aed' },
      { key: 'hung_up',                  label: 'Colgaron',          color: '#f59e0b' },
      { key: 'failed',                   label: 'Fallidas',          color: '#ef4444' },
      { key: 'third_party_msg_delivered',label: 'Msg. entregado',    color: '#059669' },
      { key: 'third_party_msg_declined', label: 'Msg. declinado',    color: '#6b7280' },
    ],
  },
]

// ── Componentes ───────────────────────────────────────────────────────────────

function KPICard({ label, value }) {
  return (
    <div className="bg-white rounded-lg border border-gray-100 px-4 py-3">
      <p className="text-xs text-gray-400 mb-1">{label}</p>
      <p className="text-xl font-semibold text-gray-900">{value ?? '—'}</p>
    </div>
  )
}

function DateInput({ label, value, onChange, type = 'date' }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-gray-400">{label}</label>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        className="text-sm border border-gray-200 rounded-md px-2 py-1.5 text-gray-700 focus:outline-none focus:ring-1 focus:ring-gray-300"
      />
    </div>
  )
}

// ── Metrics ───────────────────────────────────────────────────────────────────

export default function Metrics() {
  const [rows,          setRows]          = useState([])
  const { selectedAgent } = useAgent()
  const AGENT_ID = selectedAgent.id
  const [summary,       setSummary]       = useState(null)
  const [uniqueSummary, setUniqueSummary] = useState(null)
  const [uniqueTotal,   setUniqueTotal]   = useState(null)
  const [uniqueOnly,    setUniqueOnly]    = useState(false)
  const [config,        setConfig]        = useState(null)
  const [agent,         setAgent]         = useState(null)
  const [period,        setPeriod]        = useState('daily')
  const [from,          setFrom]          = useState(() => defaultFrom('daily'))
  const [to,            setTo]            = useState(() => defaultTo('daily'))
  const [loading,       setLoading]       = useState(true)

  // Reset fechas al cambiar período
  function handlePeriodChange(p) {
    setPeriod(p)
    setFrom(defaultFrom(p))
    setTo(defaultTo(p))
  }

  const fetchData = () => {
    setLoading(true)
    getMetrics({ agent_id: AGENT_ID, period, from, to })
      .then(res => {
        setRows(res.metrics || [])
        setSummary(res.summary)
        setUniqueSummary(res.unique_summary || null)
        setUniqueTotal(res.unique_total || null)
        setConfig(res.metrics_config)
        setAgent(res.agent)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }

  useEffect(() => { fetchData() }, [period, from, to])

  const groups       = config?.groups || DEFAULT_GROUPS
  const activeSummary = (uniqueOnly && uniqueSummary) ? uniqueSummary : summary
  const total        = uniqueOnly && uniqueTotal ? uniqueTotal : (activeSummary?.total_calls || 1)
  const dateKey = period === 'daily' ? 'date' : 'year_month'

  // Chart data — ordenado cronológico
  const chartRows = [...rows].sort((a, b) => a[dateKey] > b[dateKey] ? 1 : -1)

  // Colores para el line chart
  const chartLines = [
    { key: 'confirmed',   label: 'Confirmadas', color: '#16a34a' },
    { key: 'cancelled',   label: 'Canceladas',  color: '#dc2626' },
    { key: 'rescheduled', label: 'Reagendadas', color: '#d97706' },
    { key: 'voicemail',   label: 'Buzón',       color: '#9ca3af' },
    { key: 'no_answer',   label: 'Sin resp.',   color: '#6b7280' },
  ]

  return (
    <div className="p-6 max-w-5xl">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">Métricas</h1>
          {agent && <p className="text-sm text-gray-400 mt-0.5">{agent.name} — {agent.client}</p>}
        </div>

        {/* Controles */}
        <div className="flex flex-wrap items-end gap-3">
          {/* Checkbox únicos */}
          <label className="flex items-center gap-1.5 cursor-pointer select-none mb-1"
            title="Muestra solo la última llamada por número de teléfono único">
            <input
              type="checkbox"
              checked={uniqueOnly}
              onChange={e => setUniqueOnly(e.target.checked)}
              className="w-3.5 h-3.5 cursor-pointer accent-blue-600"
            />
            <span className={`text-xs font-medium ${uniqueOnly ? 'text-blue-600' : 'text-gray-400'}`}>
              Números únicos
            </span>
            {uniqueOnly && uniqueTotal != null && (
              <span className="text-xs text-gray-400">({uniqueTotal})</span>
            )}
          </label>
          {/* Presets rápidos — solo en daily */}
          {period === 'daily' && (
            <div className="flex items-center gap-1 mr-2">
              {PRESETS.map(p => {
                const pFrom = (() => { const d = new Date(); d.setDate(d.getDate() - p.days); return d.toISOString().slice(0,10) })()
                const pTo   = new Date().toISOString().slice(0,10)
                const active = from === pFrom && to === pTo
                return (
                  <button
                    key={p.label}
                    onClick={() => { setFrom(pFrom); setTo(pTo) }}
                    className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${active ? 'bg-gray-900 text-white border-gray-900' : 'text-gray-500 border-gray-200 hover:border-gray-400'}`}
                  >
                    {p.label}
                  </button>
                )
              })}
            </div>
          )}

          {/* Period toggle */}
          <div className="flex rounded-md border border-gray-200 overflow-hidden">
            {['daily', 'monthly'].map(p => (
              <button
                key={p}
                onClick={() => handlePeriodChange(p)}
                className={`px-3 py-1.5 text-xs font-medium transition-colors ${period === p ? 'bg-gray-900 text-white' : 'text-gray-500 hover:bg-gray-50'}`}
              >
                {p === 'daily' ? 'Diario' : 'Mensual'}
              </button>
            ))}
          </div>

          {/* Date filters */}
          <DateInput
            label="Desde"
            value={from}
            onChange={setFrom}
            type={period === 'monthly' ? 'month' : 'date'}
          />
          <DateInput
            label="Hasta"
            value={to}
            onChange={setTo}
            type={period === 'monthly' ? 'month' : 'date'}
          />

          <button
            onClick={fetchData}
            className="px-3 py-1.5 text-xs font-medium bg-gray-900 text-white rounded-md hover:bg-gray-700 transition-colors"
          >
            Aplicar
          </button>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-gray-400">Cargando métricas...</p>
      ) : !summary ? (
        <p className="text-sm text-gray-400">Sin datos para el período seleccionado.</p>
      ) : (
        <>
          {/* KPIs resumen del período */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-6">
            <KPICard label={uniqueOnly ? 'Números únicos' : 'Total llamadas'} value={total} />
            <KPICard label="Tasa de contacto"  value={`${activeSummary?.answer_rate_pct ?? 0}%`} />
            <KPICard label="Resueltas por IA"  value={`${activeSummary?.resolved_by_ai_pct ?? 0}%`} />
            <KPICard label="Duración promedio" value={fmtDuration(activeSummary?.avg_duration_secs)} />
          </div>

          {/* Line chart — evolución outcomes */}
          {chartRows.length > 1 && (
            <div className="bg-white rounded-lg border border-gray-100 p-4 mb-4">
              <p className="text-xs font-medium text-gray-500 mb-3">Evolución de outcomes</p>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={chartRows}>
                  <XAxis dataKey={dateKey} tick={{ fontSize: 10, fill: '#9ca3af' }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#9ca3af' }} tickLine={false} axisLine={false} width={24} />
                  <Tooltip contentStyle={{ fontSize: 11, border: '1px solid #e5e7eb', borderRadius: 6, boxShadow: 'none' }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {chartLines.map(l => (
                    <Line key={l.key} type="monotone" dataKey={l.key} name={l.label} stroke={l.color} strokeWidth={1.5} dot={false} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Volumen total */}
          {chartRows.length > 0 && (
            <div className="bg-white rounded-lg border border-gray-100 p-4 mb-4">
              <p className="text-xs font-medium text-gray-500 mb-3">Volumen total de llamadas</p>
              <ResponsiveContainer width="100%" height={140}>
                <BarChart data={chartRows} barSize={10}>
                  <XAxis dataKey={dateKey} tick={{ fontSize: 10, fill: '#9ca3af' }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#9ca3af' }} tickLine={false} axisLine={false} width={24} />
                  <Tooltip contentStyle={{ fontSize: 11, border: '1px solid #e5e7eb', borderRadius: 6, boxShadow: 'none' }} cursor={{ fill: '#f9fafb' }} />
                  <Bar dataKey="total_calls" name="Llamadas" fill="#111827" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Grupos de outcomes */}
          {groups.map(group => (
            <div key={group.label} className="bg-white border border-gray-100 rounded-lg p-4 mb-3">
              <p className="text-xs font-medium text-gray-400 mb-3 uppercase tracking-wide">{group.label}</p>
              <div className="space-y-2.5">
                {group.metrics.map(({ key, label, color }) => {
                  const val = activeSummary?.[key] || 0
                  const pct = Math.round((val / total) * 100)
                  const pctKey = `${key}_pct`
                  const pctVal = activeSummary?.[pctKey] != null ? activeSummary[pctKey] : pct
                  return (
                    <div key={key} className="flex items-center gap-3">
                      <span className="w-36 text-sm text-gray-700 truncate">{label}</span>
                      <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(pctVal, 100)}%`, background: color }} />
                      </div>
                      <span className="w-8 text-right text-sm font-medium text-gray-900">{val}</span>
                      <span className="w-10 text-right text-xs text-gray-400">{pctVal}%</span>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}

          {/* Tabla de detalle */}
          <div className="bg-white border border-gray-100 rounded-lg overflow-hidden mt-4">
            <div className="px-4 py-3 border-b border-gray-100">
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Detalle por {period === 'daily' ? 'día' : 'mes'}</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="text-left px-4 py-2.5 text-gray-400 font-medium">{period === 'daily' ? 'Fecha' : 'Mes'}</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Total</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Confirm.</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Cancel.</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Reagend.</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Transfer.</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Buzón</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Sin resp.</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Sin inter.</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">N° eq.</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Colg.</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Fallid.</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Msg ✓</th>
                    <th className="text-right px-3 py-2.5 text-gray-400 font-medium">Msg ✗</th>
                  </tr>
                </thead>
                <tbody>
                  {[...rows]
                    .sort((a, b) => a[dateKey] < b[dateKey] ? 1 : -1)
                    .map((row, i) => (
                    <tr key={i} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-2.5 text-gray-700 font-medium">{row[dateKey]}</td>
                      <td className="px-3 py-2.5 text-right text-gray-900 font-medium">{row.total_calls}</td>
                      <td className="px-3 py-2.5 text-right text-green-700">{row.confirmed || 0}</td>
                      <td className="px-3 py-2.5 text-right text-red-600">{row.cancelled || 0}</td>
                      <td className="px-3 py-2.5 text-right text-amber-600">{row.rescheduled || 0}</td>
                      <td className="px-3 py-2.5 text-right text-blue-600">{row.transferred || 0}</td>
                      <td className="px-3 py-2.5 text-right text-gray-500">{row.voicemail || 0}</td>
                      <td className="px-3 py-2.5 text-right text-gray-500">{row.no_answer || 0}</td>
                      <td className="px-3 py-2.5 text-right text-gray-400">{row.no_response || 0}</td>
                      <td className="px-3 py-2.5 text-right text-purple-600">{row.wrong_number || 0}</td>
                      <td className="px-3 py-2.5 text-right text-gray-500">{row.hung_up || 0}</td>
                      <td className="px-3 py-2.5 text-right text-red-500">{row.failed || 0}</td>
                      <td className="px-3 py-2.5 text-right text-emerald-600">{row.third_party_msg_delivered || 0}</td>
                      <td className="px-3 py-2.5 text-right text-gray-400">{row.third_party_msg_declined || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
