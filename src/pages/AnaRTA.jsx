import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, PhoneIncoming, ChevronDown, ChevronUp } from 'lucide-react'
import { useAgent } from '../hooks/useAgent'
import { getInboundRTA } from '../lib/api'

// ─────────────────────────────────────────────────────────────────────────────
// Monitor en tiempo real de Ana — llamadas ENTRANTES (solicitudes de fumigación).
// Usa el agente y el workspace de ElevenLabs de Ana; no existe "marcando": la
// llamada entra ya en curso. Horas en la zona horaria de Puerto Rico.
// ─────────────────────────────────────────────────────────────────────────────

const POLL_MS = 5000
const OUTCOME_COLORS = { green: '#16a34a', amber: '#d97706', red: '#dc2626', muted: '#9ca3af', blue: '#2563eb' }
const GROUP_COLORS = { success: '#16a34a', escalated: '#d97706', incomplete: '#9ca3af' }

function elapsed(unixSecs) {
  if (!unixSecs) return '0:00'
  const secs = Math.max(0, Math.floor(Date.now() / 1000) - unixSecs)
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`
}
const fmtDur = (s) => (s == null ? '—' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)
function shortLabel(label = '') {
  const m = /^(.*?)\s*\((E-\d+)\)$/.exec(label)
  return m ? `${m[2]} · ${m[1]}` : label
}

// ── Detalle de una llamada activa ────────────────────────────────────────────
function CallModal({ conv, tz, onClose }) {
  if (!conv) return null
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
      <div onClick={e => e.stopPropagation()}
        style={{ background: 'var(--surface-2)', border: '0.5px solid var(--border)', borderRadius: 14, width: 400, maxWidth: 'calc(100vw - 24px)', maxHeight: '80vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '14px 16px', borderBottom: '0.5px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#16a34a', animation: 'rtapulse 1.3s ease-in-out infinite' }} />
              <span style={{ fontSize: 11, color: '#16a34a', fontWeight: 500 }}>En curso</span>
              <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>{elapsed(conv.started_at)}</span>
            </div>
            <p style={{ fontSize: 15, fontWeight: 500, color: 'var(--text-primary)' }}>{conv.customer_name || 'Llamada entrante'}</p>
            {conv.caller && <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1, fontFamily: 'var(--font-mono)' }}>{conv.caller}</p>}
          </div>
          <button onClick={onClose} aria-label="Cerrar" style={{ background: 'none', border: 'none', fontSize: 20, color: 'var(--text-muted)', cursor: 'pointer', lineHeight: 1, padding: '2px 4px' }}>×</button>
        </div>

        <div style={{ padding: '10px 16px', borderBottom: '0.5px solid var(--border)' }}>
          {[
            ['Paso actual', conv.step],
            ['Inicio', new Date(conv.started_at * 1000).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: tz })],
            ['Mensajes', conv.turns || null],
          ].filter(([, v]) => v).map(([label, value]) => (
            <div key={label} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: 12 }}>
              <span style={{ color: 'var(--text-muted)' }}>{label}</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{value}</span>
            </div>
          ))}
        </div>

        <div style={{ padding: '10px 16px', flex: 1, overflow: 'auto' }}>
          <p style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', fontWeight: 500, marginBottom: 8 }}>Transcript en vivo</p>
          {conv.transcript?.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {conv.transcript.map((t, i) => (
                <div key={i} style={{ display: 'flex', gap: 7, alignItems: 'flex-start' }}>
                  <div style={{ width: 20, height: 20, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, fontWeight: 500, marginTop: 1,
                    background: t.role === 'agent' ? 'var(--surface-1)' : 'var(--text-primary)', color: t.role === 'agent' ? 'var(--text-secondary)' : 'var(--surface-2)', border: t.role === 'agent' ? '0.5px solid var(--border)' : 'none' }}>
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
        <div style={{ padding: '7px 16px', background: 'var(--surface-1)', borderTop: '0.5px solid var(--border)', fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)' }}>{conv.conversation_id}</div>
      </div>
    </div>
  )
}

// ── Tarjeta de llamada activa ────────────────────────────────────────────────
function CallTile({ conv, onClick }) {
  const starting = conv.category === 'starting'
  const color = starting ? '#d97706' : '#16a34a'
  return (
    <div onClick={onClick}
      style={{ background: 'var(--surface-2)', border: '0.5px solid var(--border)', borderLeft: `3px solid ${color}`, borderRadius: 10, padding: '10px 12px 10px 10px', cursor: 'pointer', transition: 'border-color .15s' }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--border-strong)'; e.currentTarget.style.borderLeftColor = color }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.borderLeftColor = color }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 500, color }}>
          <span style={{ width: 5, height: 5, borderRadius: '50%', background: color, animation: 'rtapulse 1.3s ease-in-out infinite' }} />
          {starting ? 'Conectando' : 'En curso'}
        </span>
        <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>{elapsed(conv.started_at)}</span>
      </div>
      <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 2 }}>
        {conv.customer_name || 'Llamada entrante'}
      </p>
      <p style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginBottom: 8 }}>{conv.caller || '—'}</p>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
        <span style={{ fontSize: 10, fontWeight: 500, padding: '2px 8px', borderRadius: 10, background: 'rgba(37,99,235,0.10)', color: 'var(--text-accent)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {conv.step || (starting ? 'Conectando…' : 'Saludo inicial')}
        </span>
        <span style={{ fontSize: 10, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{conv.turns > 0 ? `${conv.turns} msg` : ''}</span>
      </div>
    </div>
  )
}

// ── Fila de recientes ────────────────────────────────────────────────────────
function ResultPill({ conv }) {
  let label, color, bg
  if (conv.state === 'saved' && conv.outcome) { label = shortLabel(conv.outcome.label); color = OUTCOME_COLORS[conv.outcome.color] || GROUP_COLORS[conv.group] || '#9ca3af'; bg = `${color}1a` }
  else if (conv.state === 'saved') { label = 'Sin clasificar'; color = '#9ca3af'; bg = 'rgba(156,163,175,0.15)' }
  else if (conv.state === 'processing') { label = 'Procesando'; color = '#2563eb'; bg = 'rgba(37,99,235,0.10)' }
  else if (conv.state === 'failed') { label = 'Fallida'; color = '#dc2626'; bg = 'rgba(220,38,38,0.10)' }
  else { label = 'No llegó al panel'; color = '#b45309'; bg = 'rgba(217,119,6,0.14)' }
  return (
    <span title={conv.state === 'missing' ? 'ElevenLabs registró la llamada pero el panel no la recibió (posible falla del webhook)' : undefined}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, maxWidth: 260, fontSize: 11, fontWeight: 500, padding: '2px 8px', borderRadius: 20, background: bg, color: 'var(--text-primary)' }}>
      <span style={{ width: 5, height: 5, borderRadius: '50%', background: color, flexShrink: 0 }} />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
    </span>
  )
}

// ── Página ───────────────────────────────────────────────────────────────────
export default function AnaRTA() {
  const { selectedAgent } = useAgent()
  const tz = selectedAgent.tz || 'America/Puerto_Rico'
  const [selectedId, setSelectedId] = useState(null)
  const [showRecent, setShowRecent] = useState(true)
  const [, setTick] = useState(0)

  const { data, error, isLoading, dataUpdatedAt } = useQuery({
    queryKey: ['ana-rta', selectedAgent.id],
    queryFn: () => getInboundRTA({ agent_id: selectedAgent.id }),
    refetchInterval: POLL_MS,
    placeholderData: (prev) => prev,
  })

  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 1000); return () => clearInterval(t) }, [])

  const active = data?.active || []
  const recent = data?.recent || []
  const today = data?.today
  const selected = selectedId ? active.find(c => c.conversation_id === selectedId) : null   // se actualiza en vivo
  const missing = data?.missing_in_panel || 0

  const kpis = [
    { label: 'En curso ahora', value: active.length, color: active.length > 0 ? 'var(--text-success)' : 'var(--text-primary)' },
    { label: 'Recibidas hoy', value: today?.received },
    { label: 'Solicitudes creadas hoy', value: today?.success, color: today?.success > 0 ? 'var(--text-success)' : undefined },
    { label: 'Escaladas hoy', value: today?.escalated },
  ]

  return (
    <div className="page-pad" style={{ padding: '1.5rem', maxWidth: 960 }}>
      <style>{`@keyframes rtapulse{0%,100%{opacity:1}50%{opacity:.35}}`}</style>

      <div className="page-header" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '1.25rem', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 15, fontWeight: 500, color: 'var(--text-primary)' }}>Monitor en tiempo real</h1>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
            {selectedAgent.name} — {selectedAgent.client} · llamadas entrantes · actualiza cada 5 s
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {active.length > 0 && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 500, padding: '3px 10px', borderRadius: 20, background: 'var(--bg-success)', color: 'var(--text-success)', border: '0.5px solid var(--border-success)' }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--fill-success)', animation: 'rtapulse 1.3s ease-in-out infinite' }} />
              {active.length} activa{active.length > 1 ? 's' : ''}
            </span>
          )}
          {dataUpdatedAt > 0 && (
            <span style={{ fontSize: 11, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
              {new Date(dataUpdatedAt).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: tz })}
            </span>
          )}
        </div>
      </div>

      <div className="rta-kpis" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: '1.25rem' }}>
        {kpis.map(k => (
          <div key={k.label} style={{ background: 'var(--surface-1)', borderRadius: 'var(--radius)', padding: '10px 14px' }}>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>{k.label}</p>
            <p style={{ fontSize: 22, fontWeight: 500, color: k.color || 'var(--text-primary)' }}>{isLoading || k.value == null ? '—' : k.value}</p>
          </div>
        ))}
      </div>

      {missing > 0 && (
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', background: 'rgba(217,119,6,0.10)', border: '0.5px solid rgba(217,119,6,0.45)', borderRadius: 8, padding: '10px 14px', marginBottom: '1rem' }}>
          <AlertTriangle size={15} style={{ color: '#b45309', flexShrink: 0, marginTop: 1 }} />
          <p style={{ fontSize: 12, color: 'var(--text-primary)', lineHeight: 1.5 }}>
            <strong>{missing} {missing === 1 ? 'llamada terminó' : 'llamadas terminaron'} en ElevenLabs y no {missing === 1 ? 'llegó' : 'llegaron'} al panel</strong> en las últimas 2 h. Suele indicar que el webhook está fallando: revisa las entregas en ElevenLabs.
          </p>
        </div>
      )}

      {error && !data && (
        <div style={{ background: 'var(--bg-danger)', border: '0.5px solid var(--border-danger)', borderRadius: 8, padding: '9px 14px', fontSize: 12, color: 'var(--text-danger)', marginBottom: '1rem' }}>
          No se pudo consultar el monitor: {error.message}
        </div>
      )}

      {!isLoading && active.length === 0 ? (
        <div style={{ background: 'var(--surface-2)', border: '0.5px solid var(--border)', borderRadius: 12, padding: '3rem 1rem', textAlign: 'center', marginBottom: '1rem' }}>
          <PhoneIncoming size={20} style={{ color: 'var(--border-strong)', margin: '0 auto 10px', display: 'block' }} />
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>Sin llamadas en curso</p>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>Esperando llamadas entrantes</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 8, marginBottom: '1.25rem' }}>
          {active.map(conv => <CallTile key={conv.conversation_id} conv={conv} onClick={() => setSelectedId(conv.conversation_id)} />)}
        </div>
      )}

      {recent.length > 0 && (
        <>
          <button onClick={() => setShowRecent(v => !v)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)', background: 'var(--surface-1)', border: '0.5px solid var(--border)', borderRadius: 'var(--radius)', padding: '5px 12px', cursor: 'pointer', marginBottom: showRecent ? 10 : 0 }}>
            Recientes (últimas 2 h) — {recent.length}
            {showRecent ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
          {showRecent && (
            <div className="table-scroll" style={{ background: 'var(--surface-2)', border: '0.5px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '0.5px solid var(--border)' }}>
                    {['Hora', 'Llamante', 'Resultado', 'Duración', 'ID'].map(h => (
                      <th key={h} style={{ textAlign: 'left', padding: '8px 14px', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)', fontWeight: 500, whiteSpace: 'nowrap' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {recent.map(c => (
                    <tr key={c.conversation_id} style={{ borderBottom: '0.5px solid var(--border)' }}>
                      <td style={{ padding: '8px 14px', fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        {new Date(c.started_at * 1000).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: tz })}
                      </td>
                      <td style={{ padding: '8px 14px', fontSize: 12, color: 'var(--text-primary)' }}>
                        <span style={{ fontWeight: 500 }}>{c.customer_name || '—'}</span>
                        {c.caller && <span style={{ display: 'block', fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{c.caller}</span>}
                      </td>
                      <td style={{ padding: '8px 14px' }}><ResultPill conv={c} /></td>
                      <td style={{ padding: '8px 14px', fontSize: 12, color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>{fmtDur(c.duration_secs)}</td>
                      <td style={{ padding: '8px 14px', fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-muted)' }}>{c.conversation_id?.slice(-10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {selected && <CallModal conv={selected} tz={tz} onClose={() => setSelectedId(null)} />}
    </div>
  )
}
