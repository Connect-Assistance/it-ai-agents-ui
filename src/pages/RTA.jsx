import { useEffect, useRef, useState, useCallback } from 'react'
import { getRTA } from '../lib/api'
import { useAgent } from '../hooks/useAgent'
import AnaRTA from './AnaRTA'
import { PageLoader } from '../components/Spinner'

const POLL_INTERVAL = 5000

function elapsed(unixSecs) {
  if (!unixSecs) return '0:00'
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

// ── Modal detalle ─────────────────────────────────────────────────────────────
function CallModal({ conv, onClose, tick }) {
  if (!conv) return null
  const isActive = conv.category === 'active' || conv.category === 'ringing'
  const statusColor = isActive ? '#16a34a' : '#9ca3af'
  const statusLabel = { active: 'En curso', ringing: 'Iniciando', processing: 'Procesando', done: 'Finalizada', failed: 'Fallida' }[conv.category] || conv.category

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: 'var(--surface-2)', border: '0.5px solid var(--border)',
          borderRadius: 14, width: 380, maxWidth: 'calc(100vw - 24px)', maxHeight: '80vh', overflow: 'hidden',
          display: 'flex', flexDirection: 'column',
        }}
      >
        {/* Header */}
        <div style={{ padding: '14px 16px', borderBottom: '0.5px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: statusColor, display: 'inline-block', animation: isActive ? 'rtapulse 1.3s ease-in-out infinite' : 'none' }} />
              <span style={{ fontSize: 11, color: statusColor, fontWeight: 500 }}>{statusLabel}</span>
              {isActive && <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>{elapsed(conv.started_at)}</span>}
            </div>
            <p style={{ fontSize: 15, fontWeight: 500, color: 'var(--text-primary)' }}>{dv(conv, 'customerName') || 'Sin nombre'}</p>
            {dv(conv, 'serviceType') && <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 1 }}>{dv(conv, 'serviceType')} · #{dv(conv, 'serviceNumber')}</p>}
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 20, color: 'var(--text-muted)', cursor: 'pointer', lineHeight: 1, padding: '2px 4px' }}>×</button>
        </div>

        {/* Info */}
        <div style={{ padding: '10px 16px', borderBottom: '0.5px solid var(--border)' }}>
          {[
            ['Técnico', dv(conv, 'technicianName')],
            ['Visita', dv(conv, 'visitDateText')],
            ['Hora', dv(conv, 'visitTime')],
            ['Teléfono', dv(conv, 'customerName') ? null : conv.caller_id],
            ['Inicio', fmtTime(conv.started_at)],
            ['Duración', conv.duration_secs != null ? `${Math.floor(conv.duration_secs/60)}:${String(conv.duration_secs%60).padStart(2,'0')}` : null],
          ].filter(([,v]) => v).map(([label, value]) => (
            <div key={label} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '0.5px solid var(--border)', fontSize: 12 }}>
              <span style={{ color: 'var(--text-muted)' }}>{label}</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{value}</span>
            </div>
          ))}
        </div>

        {/* Transcript */}
        <div style={{ padding: '10px 16px', flex: 1, overflow: 'auto' }}>
          <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', fontWeight: 500, marginBottom: 8 }}>Transcript</p>
          {conv.transcript && conv.transcript.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {conv.transcript.filter(t => t.message).map((t, i) => (
                <div key={i} style={{ display: 'flex', gap: 7, alignItems: 'flex-start' }}>
                  <div style={{
                    width: 20, height: 20, borderRadius: '50%', flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 9, fontWeight: 500, marginTop: 1,
                    background: t.role === 'agent' ? 'var(--surface-1)' : 'var(--text-primary)',
                    color: t.role === 'agent' ? 'var(--text-secondary)' : 'var(--surface-2)',
                    border: t.role === 'agent' ? '0.5px solid var(--border)' : 'none',
                  }}>
                    {t.role === 'agent' ? 'A' : 'C'}
                  </div>
                  <p style={{ fontSize: 12, color: 'var(--text-primary)', lineHeight: 1.5 }}>{t.message}</p>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic' }}>Sin transcript disponible aún...</p>
          )}
        </div>

        {/* Conv ID */}
        <div style={{ padding: '7px 16px', background: 'var(--surface-1)', borderTop: '0.5px solid var(--border)', fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)' }}>
          {conv.conversation_id}
        </div>
      </div>
    </div>
  )
}

// ── Call tile ─────────────────────────────────────────────────────────────────
function CallTile({ conv, onClick, tick }) {
  const isActive = conv.category === 'active'
  const isRinging = conv.category === 'ringing'
  const color = isActive ? '#16a34a' : isRinging ? '#d97706' : '#9ca3af'
  const label = isActive ? 'En curso' : isRinging ? 'Iniciando' : conv.category
  const hasData = !!dv(conv, 'customerName')
  const msgCount = conv.transcript?.filter(t => t.message).length || 0

  return (
    <div
      onClick={onClick}
      style={{
        background: 'var(--surface-2)',
        border: `0.5px solid var(--border)`,
        borderLeft: `3px solid ${color}`,
        borderRadius: 10,
        padding: '10px 12px 10px 10px',
        cursor: 'pointer',
        transition: 'border-color .15s',
      }}
      onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--border-strong)'}
      onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}
    >
      {/* Top row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 500, color }}>
          <span style={{ width: 5, height: 5, borderRadius: '50%', background: color, animation: (isActive || isRinging) ? 'rtapulse 1.3s ease-in-out infinite' : 'none' }} />
          {label}
        </span>
        <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
          {elapsed(conv.started_at)}
        </span>
      </div>

      {/* Name */}
      <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 2 }}>
        {hasData ? dv(conv, 'customerName') : 'Cargando...'}
      </p>

      {/* Service */}
      <p style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 7 }}>
        {hasData ? `${dv(conv, 'serviceType')} · #${dv(conv, 'serviceNumber')}` : '—'}
      </p>

      {/* Footer */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 10, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 110 }}>
          {dv(conv, 'technicianName') || '—'}
        </span>
        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
          {msgCount > 0 ? `${msgCount} msg` : ''}
        </span>
      </div>
    </div>
  )
}

// ── Recent row ────────────────────────────────────────────────────────────────
function RecentRow({ conv }) {
  const pills = {
    done:       { bg: 'var(--surface-1)',   color: 'var(--text-muted)',    label: 'Finalizada',    dot: '#9ca3af' },
    confirm:    { bg: 'var(--bg-success)',  color: 'var(--text-success)',  label: 'Confirmada',    dot: 'var(--fill-success)' },
    cancel:     { bg: 'var(--bg-danger)',   color: 'var(--text-danger)',   label: 'Cancelada',     dot: 'var(--fill-danger)' },
    failed:     { bg: 'var(--bg-danger)',   color: 'var(--text-danger)',   label: 'Fallida',       dot: 'var(--fill-danger)' },
    processing: { bg: 'var(--bg-accent)',   color: 'var(--text-accent)',   label: 'Procesando',    dot: 'var(--fill-accent)' },
  }
  const pill = pills[conv.category] || pills.done

  return (
    <tr style={{ borderBottom: '0.5px solid var(--border)' }}>
      <td style={{ padding: '8px 14px', fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{fmtTime(conv.started_at)}</td>
      <td style={{ padding: '8px 14px', fontSize: 12, color: 'var(--text-primary)', fontWeight: 500 }}>{dv(conv, 'customerName') || '—'}</td>
      <td style={{ padding: '8px 14px', fontSize: 12, color: 'var(--text-secondary)' }}>{dv(conv, 'serviceType') || '—'}</td>
      <td style={{ padding: '8px 14px' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 500, padding: '2px 8px', borderRadius: 20, background: pill.bg, color: pill.color }}>
          <span style={{ width: 5, height: 5, borderRadius: '50%', background: pill.dot }} />
          {pill.label}
        </span>
      </td>
      <td style={{ padding: '8px 14px', fontSize: 12, color: 'var(--text-secondary)' }}>
        {conv.duration_secs != null ? `${Math.floor(conv.duration_secs/60)}:${String(conv.duration_secs%60).padStart(2,'0')}` : '—'}
      </td>
      <td style={{ padding: '8px 14px', fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)' }}>
        {conv.conversation_id?.slice(-10)}
      </td>
    </tr>
  )
}

// ── RTA Page ──────────────────────────────────────────────────────────────────
function LegacyRTA() {
  const [data,        setData]        = useState(null)
  const [active,      setActive]      = useState([])
  const [recent,      setRecent]      = useState([])
  const [loading,     setLoading]     = useState(true)
  const [error,       setError]       = useState(null)
  const [tick,        setTick]        = useState(0)
  const [selected,    setSelected]    = useState(null)
  const [showRecent,  setShowRecent]  = useState(false)
  const activeRef = useRef([])

  const fetchData = useCallback(async () => {
    try {
      const res = await getRTA()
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
  }, [])

  useEffect(() => {
    fetchData()
    const poll = setInterval(fetchData, POLL_INTERVAL)
    const t    = setInterval(() => setTick(n => n + 1), 1000)
    return () => { clearInterval(poll); clearInterval(t) }
  }, [fetchData])

  const lastRefresh = data?.fetched_at ? new Date(data.fetched_at) : null
  const ringing = active.filter(c => c.category === 'ringing').length
  const inCall  = active.filter(c => c.category === 'active').length

  return (
    <div className="page-pad" style={{ padding: '1.5rem', maxWidth: 960 }}>
      <style>{`@keyframes rtapulse{0%,100%{opacity:1}50%{opacity:.35}}`}</style>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
        <div>
          <h1 style={{ fontSize: 15, fontWeight: 500, color: 'var(--text-primary)' }}>Monitor en tiempo real</h1>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>Antonio — MMM Home Services · polling cada 5s</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {active.length > 0 && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 500, padding: '3px 10px', borderRadius: 20, background: 'var(--bg-success)', color: 'var(--text-success)', border: '0.5px solid var(--border-success)' }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--fill-success)', animation: 'rtapulse 1.3s ease-in-out infinite' }} />
              {active.length} activa{active.length > 1 ? 's' : ''}
            </span>
          )}
          {lastRefresh && (
            <span style={{ fontSize: 11, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
              {lastRefresh.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="rta-kpis" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: '1.25rem' }}>
        {[
          { label: 'En curso', value: inCall, color: inCall > 0 ? 'var(--text-success)' : 'var(--text-primary)' },
          { label: 'Iniciando', value: ringing, color: ringing > 0 ? 'var(--text-warning)' : 'var(--text-primary)' },
          { label: 'Recientes (2h)', value: recent.length, color: 'var(--text-primary)' },
          { label: 'Total activas', value: active.length, color: 'var(--text-primary)' },
        ].map(k => (
          <div key={k.label} style={{ background: 'var(--surface-1)', borderRadius: 'var(--radius)', padding: '10px 14px' }}>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>{k.label}</p>
            <p style={{ fontSize: 22, fontWeight: 500, color: k.color }}>{loading ? '—' : k.value}</p>
          </div>
        ))}
      </div>

      {error && (
        <div style={{ background: 'var(--bg-danger)', border: '0.5px solid var(--border-danger)', borderRadius: 8, padding: '9px 14px', fontSize: 12, color: 'var(--text-danger)', marginBottom: '1rem' }}>
          Error: {error}
        </div>
      )}

      {/* Grid activas */}
      {loading && <PageLoader label="Conectando con el monitor…" padding="2.5rem 1rem" />}

      {!loading && active.length === 0 ? (
        <div style={{ background: 'var(--surface-2)', border: '0.5px solid var(--border)', borderRadius: 12, padding: '3rem', textAlign: 'center', marginBottom: '1rem' }}>
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--border-strong)', margin: '0 auto 10px' }} />
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>Sin llamadas activas</p>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>Actualizando cada 5 segundos</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 8, marginBottom: '1.25rem' }}>
          {active.map(conv => (
            <CallTile
              key={conv.conversation_id}
              conv={conv}
              tick={tick}
              onClick={() => setSelected(conv)}
            />
          ))}
        </div>
      )}

      {/* Toggle recientes */}
      {recent.length > 0 && (
        <>
          <button
            onClick={() => setShowRecent(v => !v)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)', background: 'var(--surface-1)', border: '0.5px solid var(--border)', borderRadius: 'var(--radius)', padding: '5px 12px', cursor: 'pointer', marginBottom: showRecent ? 10 : 0 }}
          >
            <i className="ti ti-history" style={{ fontSize: 14 }} aria-hidden="true" />
            Recientes (últimas 2h) — {recent.length}
            <i className={`ti ti-chevron-${showRecent ? 'up' : 'down'}`} style={{ fontSize: 12 }} aria-hidden="true" />
          </button>

          {showRecent && (
            <div className="table-scroll" style={{ background: 'var(--surface-2)', border: '0.5px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
              <table className="rta-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '0.5px solid var(--border)' }}>
                    {['Hora','Cliente','Servicio','Estado','Duración','ID'].map(h => (
                      <th key={h} style={{ textAlign: 'left', padding: '8px 14px', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)', fontWeight: 500 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {recent.map(conv => <RecentRow key={conv.conversation_id} conv={conv} />)}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Modal */}
      {selected && (
        <CallModal
          conv={selected}
          tick={tick}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  )
}

// Antonio conserva el monitor original (llamadas salientes). Los agentes de llamadas entrantes
// (Ana, Karla — flag `inbound`) usan el suyo: su propio agente y workspace de ElevenLabs, sin "marcando".
export default function RTA() {
  const { selectedAgent } = useAgent()
  return selectedAgent?.inbound ? <AnaRTA /> : <LegacyRTA />
}
