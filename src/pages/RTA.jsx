import { useEffect, useRef, useState } from 'react'
import { getRTA } from '../lib/api'

const POLL_INTERVAL = 5000

function elapsed(unixSecs) {
  if (!unixSecs) return '—'
  const secs = Math.max(0, Math.floor(Date.now() / 1000) - unixSecs)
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

// Merge activas: nunca sobreescribir dynamic_variables con null
function mergeActive(prev, next) {
  return next.map(n => {
    const p = prev.find(p => p.conversation_id === n.conversation_id)
    if (!p) return n
    return {
      ...n,
      dynamic_variables: n.dynamic_variables || p.dynamic_variables,
      transcript: (n.transcript && n.transcript.length > 0) ? n.transcript : p.transcript,
    }
  })
}

function StatusBadge({ category }) {
  const cfg = {
    active:     { color: '#16a34a', label: 'En curso',    pulse: true  },
    ringing:    { color: '#d97706', label: 'Iniciando',   pulse: true  },
    processing: { color: '#2563eb', label: 'Procesando',  pulse: false },
    done:       { color: '#9ca3af', label: 'Finalizada',  pulse: false },
    failed:     { color: '#dc2626', label: 'Fallida',     pulse: false },
  }[category] || { color: '#9ca3af', label: category, pulse: false }

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
      <span style={{
        width: 7, height: 7, borderRadius: '50%', background: cfg.color, flexShrink: 0,
        animation: cfg.pulse ? 'rtapulse 1.4s ease-in-out infinite' : 'none'
      }} />
      <span style={{ fontSize: 12, fontWeight: 500, color: cfg.color }}>{cfg.label}</span>
    </span>
  )
}

function Bubble({ turn }) {
  const isAgent = turn.role === 'agent'
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
      <div style={{
        width: 20, height: 20, borderRadius: '50%', flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 9, fontWeight: 500, marginTop: 2,
        background: isAgent ? '#f3f4f6' : '#111827',
        color: isAgent ? '#6b7280' : '#fff',
        border: isAgent ? '0.5px solid var(--border)' : 'none',
      }}>
        {isAgent ? 'A' : 'C'}
      </div>
      <div style={{ flex: 1 }}>
        <p style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 2 }}>
          {isAgent ? 'Antonio' : 'Cliente'}
        </p>
        <p style={{ fontSize: 12, color: 'var(--text-primary)', lineHeight: 1.55 }}>
          {turn.message}
        </p>
      </div>
    </div>
  )
}

function ActiveCard({ conv, tick }) {
  const hasData = dv(conv, 'customerName')
  return (
    <div style={{
      background: 'var(--surface-2)',
      border: '0.5px solid var(--border)',
      borderRadius: 12,
      overflow: 'hidden',
    }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
        padding: '12px 16px', borderBottom: '0.5px solid var(--border)',
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
            <StatusBadge category={conv.category} />
          </div>
          <p style={{ fontSize: 15, fontWeight: 500, color: 'var(--text-primary)', marginTop: 4 }}>
            {hasData ? dv(conv, 'customerName') : 'Cargando datos...'}
          </p>
          {hasData && dv(conv, 'serviceType') && (
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 1 }}>
              {dv(conv, 'serviceType')} · #{dv(conv, 'serviceNumber')}
            </p>
          )}
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: 12 }}>
          <p style={{ fontSize: 22, fontWeight: 500, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>
            {elapsed(conv.started_at)}
          </p>
          <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
            desde {fmtTime(conv.started_at)}
          </p>
        </div>
      </div>

      {/* Meta row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', borderBottom: '0.5px solid var(--border)' }}>
        {[
          { label: 'Técnico', value: dv(conv, 'technicianName') },
          { label: 'Visita', value: dv(conv, 'visitDateText') },
          { label: 'Hora', value: dv(conv, 'visitTime') },
        ].map((item, i) => (
          <div key={i} style={{
            padding: '9px 16px',
            borderRight: i < 2 ? '0.5px solid var(--border)' : 'none',
          }}>
            <p style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 3 }}>
              {item.label}
            </p>
            <p style={{ fontSize: 12, fontWeight: 500, color: item.value ? 'var(--text-primary)' : 'var(--text-muted)' }}>
              {item.value || '—'}
            </p>
          </div>
        ))}
      </div>

      {/* Transcript */}
      <div style={{ padding: '12px 16px', minHeight: 80 }}>
        <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', fontWeight: 500, marginBottom: 10 }}>
          Transcript
        </p>
        {conv.transcript && conv.transcript.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 180, overflowY: 'auto' }}>
            {conv.transcript.map((t, i) => t.message && <Bubble key={i} turn={t} />)}
          </div>
        ) : (
          <p style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic' }}>
            Sin transcript disponible aún...
          </p>
        )}
      </div>

      {/* Footer */}
      <div style={{
        padding: '7px 16px',
        background: 'var(--surface-1)',
        borderTop: '0.5px solid var(--border)',
        fontFamily: 'var(--font-mono)',
        fontSize: 10,
        color: 'var(--text-muted)',
      }}>
        {conv.conversation_id}
      </div>
    </div>
  )
}

function RecentRow({ conv }) {
  const statusColor = { done: '#9ca3af', failed: '#dc2626', processing: '#2563eb' }[conv.category] || '#9ca3af'
  const statusLabel = { done: 'Finalizada', failed: 'Fallida', processing: 'Procesando' }[conv.category] || conv.category
  return (
    <tr style={{ borderBottom: '0.5px solid var(--border)' }}>
      <td style={{ padding: '9px 14px', fontSize: 12, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{fmtTime(conv.started_at)}</td>
      <td style={{ padding: '9px 14px', fontSize: 12, color: 'var(--text-primary)' }}>{dv(conv, 'customerName') || '—'}</td>
      <td style={{ padding: '9px 14px', fontSize: 12, color: 'var(--text-secondary)' }}>{dv(conv, 'serviceType') || '—'}</td>
      <td style={{ padding: '9px 14px' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: statusColor }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: statusColor }} />
          {statusLabel}
        </span>
      </td>
      <td style={{ padding: '9px 14px', fontSize: 12, color: 'var(--text-secondary)' }}>
        {conv.duration_secs != null ? `${Math.floor(conv.duration_secs / 60)}:${String(conv.duration_secs % 60).padStart(2, '0')}` : '—'}
      </td>
      <td style={{ padding: '9px 14px', fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)' }}>
        {conv.conversation_id?.slice(-12)}
      </td>
    </tr>
  )
}

export default function RTA() {
  const [data,    setData]    = useState(null)
  const [active,  setActive]  = useState([])
  const [recent,  setRecent]  = useState([])
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(null)
  const [tick,    setTick]    = useState(0)
  const activeRef = useRef([])

  const fetchData = async () => {
    try {
      const res = await getRTA()
      // Merge: nunca perder dynamic_variables que ya teníamos
      const merged = mergeActive(activeRef.current, res.active || [])
      activeRef.current = merged
      setActive(merged)
      setRecent(res.recent || [])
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
    const poll = setInterval(fetchData, POLL_INTERVAL)
    const tick = setInterval(() => setTick(t => t + 1), 1000)
    return () => { clearInterval(poll); clearInterval(tick) }
  }, [])

  const lastRefresh = data?.fetched_at ? new Date(data.fetched_at) : null

  return (
    <div style={{ padding: '1.5rem', maxWidth: 900 }}>
      <style>{`
        @keyframes rtapulse { 0%,100%{opacity:1} 50%{opacity:.4} }
      `}</style>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        <div>
          <h1 style={{ fontSize: 15, fontWeight: 500, color: 'var(--text-primary)' }}>Monitor en tiempo real</h1>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>Antonio — MMM Home Services · polling cada 5s</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {active.length > 0 && (
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              background: 'var(--surface-2)', border: '0.5px solid var(--border)',
              borderRadius: 20, padding: '4px 10px',
              fontSize: 12, fontWeight: 500, color: 'var(--text-primary)',
            }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#16a34a', animation: 'rtapulse 1.4s ease-in-out infinite' }} />
              {active.length} llamada{active.length > 1 ? 's' : ''} activa{active.length > 1 ? 's' : ''}
            </span>
          )}
          {lastRefresh && (
            <span style={{ fontSize: 12, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
              {lastRefresh.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          )}
        </div>
      </div>

      {loading && !data && (
        <div style={{ textAlign: 'center', padding: '3rem', fontSize: 13, color: 'var(--text-muted)' }}>Conectando...</div>
      )}

      {error && (
        <div style={{ background: 'var(--bg-danger)', border: '0.5px solid var(--border-danger)', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: 'var(--text-danger)', marginBottom: '1rem' }}>
          Error: {error}
        </div>
      )}

      {/* Activas */}
      {active.length === 0 && !loading ? (
        <div style={{
          background: 'var(--surface-2)', border: '0.5px solid var(--border)',
          borderRadius: 12, padding: '3rem', textAlign: 'center',
        }}>
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--border-strong)', margin: '0 auto 12px' }} />
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>Sin llamadas activas</p>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>Actualizando cada 5 segundos</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 12, marginBottom: '1.5rem' }}>
          {active.map(conv => <ActiveCard key={conv.conversation_id} conv={conv} tick={tick} />)}
        </div>
      )}

      {/* Recientes */}
      {recent.length > 0 && (
        <div>
          <p style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', fontWeight: 500, marginBottom: 10 }}>
            Recientes (últimas 2h)
          </p>
          <div style={{ background: 'var(--surface-2)', border: '0.5px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '0.5px solid var(--border)' }}>
                  {['Hora','Cliente','Servicio','Estado','Duración','ID'].map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '9px 14px', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)', fontWeight: 500 }}>{h}</th>
                  ))}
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
