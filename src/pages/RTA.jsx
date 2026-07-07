import { useEffect, useRef, useState } from 'react'
import { getRTA } from '../lib/api'

const POLL_INTERVAL = 5000

// ── Helpers ───────────────────────────────────────────────────────────────────

function elapsed(unixSecs) {
  if (!unixSecs) return '—'
  const secs = Math.floor(Date.now() / 1000) - unixSecs
  const m = Math.floor(secs / 60)
  const s = secs % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

function fmtTime(unixSecs) {
  if (!unixSecs) return '—'
  return new Date(unixSecs * 1000).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function dv(conv, key) {
  return conv?.dynamic_variables?.[key] || null
}

// ── Status badge ──────────────────────────────────────────────────────────────

function StatusBadge({ category }) {
  const cfg = {
    active:     { dot: 'bg-green-500 animate-pulse', text: 'text-green-700', label: 'En curso'     },
    ringing:    { dot: 'bg-yellow-400 animate-pulse', text: 'text-yellow-700', label: 'Iniciando'  },
    processing: { dot: 'bg-blue-400',  text: 'text-blue-700',  label: 'Procesando'  },
    done:       { dot: 'bg-gray-300',  text: 'text-gray-500',  label: 'Finalizada'  },
    failed:     { dot: 'bg-red-400',   text: 'text-red-600',   label: 'Fallida'     },
  }[category] || { dot: 'bg-gray-200', text: 'text-gray-400', label: category }

  return (
    <span className="flex items-center gap-1.5">
      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${cfg.dot}`} />
      <span className={`text-xs font-medium ${cfg.text}`}>{cfg.label}</span>
    </span>
  )
}

// ── Transcript bubble ─────────────────────────────────────────────────────────

function Bubble({ turn }) {
  const isAgent = turn.role === 'agent'
  return (
    <div className={`flex ${isAgent ? 'justify-start' : 'justify-end'}`}>
      <div className={`max-w-xs px-3 py-2 rounded-xl text-xs leading-relaxed ${
        isAgent
          ? 'bg-gray-100 text-gray-800 rounded-tl-none'
          : 'bg-gray-900 text-white rounded-tr-none'
      }`}>
        <span className={`block text-[10px] mb-1 font-medium ${isAgent ? 'text-gray-400' : 'text-gray-300'}`}>
          {isAgent ? 'Antonio' : 'Cliente'}
        </span>
        {turn.message}
      </div>
    </div>
  )
}

// ── Active call card ──────────────────────────────────────────────────────────

function ActiveCard({ conv, tick }) {
  return (
    <div className="bg-white rounded-xl border-2 border-green-200 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-green-50 border-b border-green-100">
        <div className="flex items-center gap-3">
          <StatusBadge category={conv.category} />
          <span className="text-sm font-semibold text-gray-900">
            {dv(conv, 'customerName') || 'Cliente desconocido'}
          </span>
          {dv(conv, 'serviceType') && (
            <span className="text-xs text-gray-400">· {dv(conv, 'serviceType')}</span>
          )}
        </div>
        <div className="text-right">
          <p className="text-lg font-mono font-semibold text-green-700">{elapsed(conv.started_at)}</p>
          <p className="text-[10px] text-gray-400">desde {fmtTime(conv.started_at)}</p>
        </div>
      </div>

      {/* Info row */}
      <div className="grid grid-cols-3 gap-3 px-4 py-2.5 border-b border-gray-50 text-xs">
        <div>
          <p className="text-gray-400 mb-0.5">N° servicio</p>
          <p className="text-gray-800 font-medium">{dv(conv, 'serviceNumber') || '—'}</p>
        </div>
        <div>
          <p className="text-gray-400 mb-0.5">Técnico</p>
          <p className="text-gray-800 font-medium">{dv(conv, 'technicianName') || '—'}</p>
        </div>
        <div>
          <p className="text-gray-400 mb-0.5">Visita</p>
          <p className="text-gray-800 font-medium">{dv(conv, 'visitDateText') || '—'} {dv(conv, 'visitTime') || ''}</p>
        </div>
      </div>

      {/* Transcript */}
      <div className="px-4 py-3">
        <p className="text-[10px] text-gray-400 uppercase tracking-wide font-medium mb-2">
          Transcript (últimos turnos)
        </p>
        {conv.transcript && conv.transcript.length > 0 ? (
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {conv.transcript.map((turn, i) => (
              <Bubble key={i} turn={turn} />
            ))}
          </div>
        ) : (
          <p className="text-xs text-gray-400 italic">Sin transcript disponible aún...</p>
        )}
      </div>

      {/* Footer */}
      <div className="px-4 py-2 bg-gray-50 border-t border-gray-100">
        <p className="text-[10px] text-gray-400 font-mono truncate">{conv.conversation_id}</p>
      </div>
    </div>
  )
}

// ── Recent row ────────────────────────────────────────────────────────────────

function RecentRow({ conv }) {
  return (
    <tr className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
      <td className="px-4 py-2.5 text-xs text-gray-500 whitespace-nowrap">{fmtTime(conv.started_at)}</td>
      <td className="px-4 py-2.5 text-sm text-gray-900">{dv(conv, 'customerName') || '—'}</td>
      <td className="px-4 py-2.5 text-xs text-gray-500">{dv(conv, 'serviceType') || '—'}</td>
      <td className="px-4 py-2.5"><StatusBadge category={conv.category} /></td>
      <td className="px-4 py-2.5 text-xs text-gray-500 font-mono">
        {conv.duration_secs != null
          ? `${Math.floor(conv.duration_secs / 60)}:${String(conv.duration_secs % 60).padStart(2, '0')}`
          : '—'}
      </td>
      <td className="px-4 py-2.5 text-xs text-gray-400 font-mono truncate max-w-xs">{conv.conversation_id?.slice(-12)}</td>
    </tr>
  )
}

// ── RTA page ──────────────────────────────────────────────────────────────────

export default function RTA() {
  const [data,    setData]    = useState(null)
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(null)
  const [tick,    setTick]    = useState(0) // para actualizar elapsed() en tiempo real
  const intervalRef = useRef(null)
  const tickRef     = useRef(null)

  const fetchData = async () => {
    try {
      const res = await getRTA()
      setData(res)
      setError(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
    intervalRef.current = setInterval(fetchData, POLL_INTERVAL)
    tickRef.current     = setInterval(() => setTick(t => t + 1), 1000) // reloj local
    return () => {
      clearInterval(intervalRef.current)
      clearInterval(tickRef.current)
    }
  }, [])

  const active = data?.active  || []
  const recent = data?.recent  || []
  const lastRefresh = data?.fetched_at ? new Date(data.fetched_at) : null

  return (
    <div className="p-6 max-w-5xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">Monitor en tiempo real</h1>
          <p className="text-sm text-gray-400 mt-0.5">Antonio — MMM Home Services · Polling cada 5s</p>
        </div>
        <div className="flex items-center gap-3">
          {active.length > 0 && (
            <span className="flex items-center gap-1.5 px-2.5 py-1 bg-green-50 border border-green-200 rounded-full text-xs font-medium text-green-700">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
              {active.length} llamada{active.length > 1 ? 's' : ''} activa{active.length > 1 ? 's' : ''}
            </span>
          )}
          {lastRefresh && (
            <p className="text-xs text-gray-300">
              {lastRefresh.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </p>
          )}
        </div>
      </div>

      {loading && !data && (
        <div className="text-sm text-gray-400 py-12 text-center">Conectando...</div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-100 rounded-lg px-4 py-3 text-sm text-red-600 mb-4">
          Error: {error}
        </div>
      )}

      {/* Llamadas activas */}
      <div className="mb-6">
        {active.length === 0 && !loading && (
          <div className="bg-white rounded-xl border border-gray-100 px-6 py-12 text-center">
            <div className="w-3 h-3 rounded-full bg-gray-200 mx-auto mb-3" />
            <p className="text-sm text-gray-400">Sin llamadas activas en este momento</p>
            <p className="text-xs text-gray-300 mt-1">Actualizando cada 5 segundos</p>
          </div>
        )}
        <div className="space-y-4">
          {active.map(conv => (
            <ActiveCard key={conv.conversation_id} conv={conv} tick={tick} />
          ))}
        </div>
      </div>

      {/* Recientes */}
      {recent.length > 0 && (
        <div>
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-3">
            Recientes (últimas 2h)
          </p>
          <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Hora</th>
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Cliente</th>
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Servicio</th>
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Estado</th>
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Duración</th>
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">ID</th>
                </tr>
              </thead>
              <tbody>
                {recent.map(conv => <RecentRow key={conv.conversation_id} conv={conv} />)}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
