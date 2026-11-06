import { useState, useCallback, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ClipboardCheck, ChevronDown, ChevronUp, CheckCircle2,
  CircleDashed, XCircle, Clock, Star, AlertTriangle, X,
  Filter, ChevronLeft, ChevronRight, User, Calendar,
  PhoneCall, MessageSquare, TrendingUp, Award, BarChart2,
} from 'lucide-react'
import { useAgent } from '../hooks/useAgent'
import { useAuth } from '../hooks/useAuth'
import { getConversations, authHeaders } from '../lib/api'
import { PageLoader } from '../components/Spinner'
import Spinner from '../components/Spinner'
import { todayIn, addDays } from '../lib/tz'

// ─────────────────────────────────────────────────────────────────────────────
// Auditoría de Agentes — evaluación manual QA de conversaciones del agente.
// Permite calificar conversaciones en criterios estándar, agregar notas y
// visualizar el scorecard de calidad acumulado del agente.
// ─────────────────────────────────────────────────────────────────────────────

const BASE_URL = import.meta.env.VITE_API_BASE_URL || ''
const B = '0.5px solid var(--border)'
const cardShadow = '0 1px 4px rgba(0,0,0,0.07), 0 0 0 0.5px rgba(0,0,0,0.06)'

const PAGE_SIZE = 20

const PRESETS = [
  { label: 'Hoy',     days: 0  },
  { label: '7 días',  days: 6  },
  { label: '30 días', days: 29 },
]

// ── Criterios de evaluación QA ───────────────────────────────────────────────
const CRITERIA = [
  { key: 'flujo',       label: 'Seguimiento de flujo', desc: 'El agente respetó el flujo definido y los pasos del libreto.' },
  { key: 'resolucion',  label: 'Resolución',           desc: 'El caso o solicitud del usuario fue resuelto correctamente.' },
  { key: 'claridad',    label: 'Claridad',             desc: 'El agente se expresó de forma clara y comprensible.' },
  { key: 'empatia',     label: 'Empatía',              desc: 'El agente mostró un trato respetuoso y empático.' },
  { key: 'precision',   label: 'Precisión de datos',   desc: 'La información manejada (póliza, cobertura, etc.) fue correcta.' },
  { key: 'escalamiento',label: 'Escalamiento correcto',desc: 'Si escaló, lo hizo en el momento y motivo adecuados.' },
]

// Calificación: null = sin evaluar, 1 = ✓ Cumple, 0 = ✗ No cumple, 0.5 = ~ Parcial
const SCORES = [
  { value: 1,   label: 'Cumple',   color: '#16a34a', icon: CheckCircle2 },
  { value: 0.5, label: 'Parcial',  color: '#d97706', icon: Clock        },
  { value: 0,   label: 'No cumple',color: '#dc2626', icon: XCircle      },
]
const SCORE_BY_VALUE = Object.fromEntries(SCORES.map(s => [String(s.value), s]))

// ── Helpers ──────────────────────────────────────────────────────────────────
const fmtDate = (iso) => iso
  ? new Date(iso).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  : '—'

const fmtDur = (s) => {
  if (!s) return '—'
  const m = Math.floor(s / 60), sec = s % 60
  return m ? `${m}m ${sec}s` : `${sec}s`
}

function avg(arr) {
  const valid = arr.filter(n => n != null)
  return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null
}

function ScorePill({ value }) {
  const s = SCORE_BY_VALUE[String(value)]
  if (!s) return <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>—</span>
  const Icon = s.icon
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 500, color: s.color }}>
      <Icon size={12} /> {s.label}
    </span>
  )
}

function ScoreBadge({ score }) {
  if (score == null) return <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>—</span>
  const pct = Math.round(score * 100)
  const color = pct >= 80 ? '#16a34a' : pct >= 50 ? '#d97706' : '#dc2626'
  return (
    <span style={{ fontSize: 13, fontWeight: 600, color }}>{pct}%</span>
  )
}

function RatingBar({ label, value }) {
  const pct = value != null ? value * 100 : null
  const color = pct == null ? '#e5e7eb' : pct >= 80 ? '#16a34a' : pct >= 50 ? '#d97706' : '#dc2626'
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
      <span style={{ width: 140, color: 'var(--text-secondary)', flexShrink: 0, textAlign: 'right' }}>{label}</span>
      <div style={{ flex: 1, height: 6, background: 'var(--surface-1)', borderRadius: 99, overflow: 'hidden' }}>
        {pct != null && <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 99, transition: 'width .3s' }} />}
      </div>
      <span style={{ width: 32, color: 'var(--text-muted)', textAlign: 'right' }}>{pct != null ? `${Math.round(pct)}%` : '—'}</span>
    </div>
  )
}

// ── API helpers (audits guardados en Supabase/API backend) ───────────────────
async function fetchAudits(agentId, params = {}) {
  const qs = new URLSearchParams(
    Object.fromEntries(Object.entries({ agent_id: agentId, ...params }).filter(([, v]) => v != null))
  ).toString()
  const res = await fetch(`${BASE_URL}/audits${qs ? '?' + qs : ''}`, { headers: await authHeaders() })
  if (!res.ok) return { audits: [], total: 0 }
  return res.json()
}

async function saveAudit(body) {
  const res = await fetch(`${BASE_URL}/audits`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

// ── Componente: Formulario de auditoría de una conversación ──────────────────
function AuditForm({ conv, agentId, existing, onSave, onClose, saving }) {
  const [scores, setScores] = useState(() => {
    const base = {}
    CRITERIA.forEach(c => { base[c.key] = null })
    if (existing?.scores) Object.assign(base, existing.scores)
    return base
  })
  const [note, setNote] = useState(existing?.note || '')

  const totalScore = avg(CRITERIA.map(c => scores[c.key]))

  function setScore(key, value) {
    setScores(prev => ({ ...prev, [key]: prev[key] === value ? null : value }))
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: 'var(--surface-2)', border: B, borderRadius: 12, width: '100%', maxWidth: 560, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}>
        {/* Header */}
        <div style={{ padding: '16px 20px', borderBottom: B, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div>
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Auditoría de conversación</p>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '2px 0 0' }}>{fmtDate(conv.start_time)} · {fmtDur(conv.duration_seconds)}</p>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 2 }}><X size={16} /></button>
        </div>

        {/* Score total */}
        <div style={{ padding: '12px 20px', borderBottom: B, display: 'flex', alignItems: 'center', gap: 10 }}>
          <Star size={15} style={{ color: totalScore != null ? '#d97706' : 'var(--text-muted)' }} />
          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Puntuación total:</span>
          <ScoreBadge score={totalScore} />
          {totalScore != null && (
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              ({CRITERIA.filter(c => scores[c.key] != null).length}/{CRITERIA.length} criterios evaluados)
            </span>
          )}
        </div>

        {/* Criterios */}
        <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {CRITERIA.map(c => (
            <div key={c.key}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                <div>
                  <p style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-primary)', margin: 0 }}>{c.label}</p>
                  <p style={{ fontSize: 10, color: 'var(--text-muted)', margin: '1px 0 0' }}>{c.desc}</p>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                {SCORES.map(s => {
                  const Icon = s.icon
                  const active = scores[c.key] === s.value
                  return (
                    <button
                      key={s.value}
                      onClick={() => setScore(c.key, s.value)}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 500,
                        padding: '5px 10px', borderRadius: 6, border: B, cursor: 'pointer',
                        background: active ? s.color : 'var(--surface-1)',
                        color: active ? '#fff' : 'var(--text-secondary)',
                        transition: 'all .1s',
                      }}
                    >
                      <Icon size={12} /> {s.label}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Nota */}
        <div style={{ padding: '0 20px 16px' }}>
          <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>
            Nota del auditor (opcional)
          </label>
          <textarea
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder="Observaciones, contexto o recomendaciones…"
            rows={3}
            style={{
              width: '100%', boxSizing: 'border-box', fontSize: 12, padding: '8px 10px',
              border: B, borderRadius: 8, background: 'var(--surface-1)', color: 'var(--text-primary)',
              resize: 'vertical', outline: 'none', fontFamily: 'inherit',
            }}
          />
        </div>

        {/* Footer */}
        <div style={{ padding: '12px 20px', borderTop: B, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button onClick={onClose} style={{ fontSize: 12, padding: '7px 14px', borderRadius: 8, border: B, background: 'var(--surface-1)', color: 'var(--text-secondary)', cursor: 'pointer' }}>
            Cancelar
          </button>
          <button
            onClick={() => onSave({ conversation_id: conv.id, agent_id: agentId, scores, note })}
            disabled={saving || CRITERIA.every(c => scores[c.key] == null)}
            style={{
              fontSize: 12, padding: '7px 14px', borderRadius: 8, border: 'none',
              background: 'var(--text-primary)', color: 'var(--surface-2)',
              cursor: saving ? 'default' : 'pointer', fontWeight: 500,
              opacity: saving || CRITERIA.every(c => scores[c.key] == null) ? 0.6 : 1,
              display: 'inline-flex', alignItems: 'center', gap: 6,
            }}
          >
            {saving ? <Spinner size={12} label="Guardando" /> : <CheckCircle2 size={13} />}
            {saving ? 'Guardando…' : existing ? 'Actualizar' : 'Guardar auditoría'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Componente principal ─────────────────────────────────────────────────────
export default function Audit() {
  const { selectedAgent } = useAgent()
  const { user } = useAuth()
  const qc = useQueryClient()

  const [preset, setPreset] = useState(1)
  const [page, setPage]     = useState(0)
  const [modal, setModal]   = useState(null)   // { conv, existing? }

  // Rango de fechas
  const tz = selectedAgent.tz || 'America/Puerto_Rico'
  const today = todayIn(tz)
  const from  = addDays(today, -PRESETS[preset].days)
  const to    = today

  // Conversaciones del agente en el rango
  const convKey = ['conversations-audit', selectedAgent.id, from, to, page]
  const { data: convData, isLoading: convLoading } = useQuery({
    queryKey: convKey,
    queryFn: () => getConversations({ agent_id: selectedAgent.id, from, to, page, page_size: PAGE_SIZE }),
    placeholderData: prev => prev,
  })

  // Auditorías guardadas del agente
  const auditKey = ['audits', selectedAgent.id, from, to]
  const { data: auditData, isLoading: auditLoading } = useQuery({
    queryKey: auditKey,
    queryFn: () => fetchAudits(selectedAgent.id, { from, to }),
    placeholderData: prev => prev,
  })

  const save = useMutation({
    mutationFn: (body) => saveAudit({ ...body, audited_by: user?.email || user?.displayName || 'panel' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['audits', selectedAgent.id] })
      setModal(null)
    },
  })

  // Mapa rápido: conversation_id → audit
  const auditMap = useMemo(() => {
    const m = {}
    ;(auditData?.audits || []).forEach(a => { m[a.conversation_id] = a })
    return m
  }, [auditData])

  const conversations = convData?.conversations || convData || []
  const totalConvs    = convData?.total || conversations.length
  const totalPages    = Math.ceil(totalConvs / PAGE_SIZE)

  // ── Scorecard agregado ────────────────────────────────────────────────────
  const audits = auditData?.audits || []
  const auditedCount = audits.length
  const scorePerCriterion = useMemo(() => {
    return CRITERIA.map(c => {
      const vals = audits.map(a => a.scores?.[c.key]).filter(v => v != null)
      return { ...c, avg: vals.length ? avg(vals) : null, n: vals.length }
    })
  }, [audits])
  const overallScore = useMemo(() => {
    const vals = audits.map(a => {
      const v = avg(CRITERIA.map(c => a.scores?.[c.key]).filter(v => v != null))
      return v
    }).filter(v => v != null)
    return vals.length ? avg(vals) : null
  }, [audits])

  const loading = convLoading || auditLoading

  return (
    <div style={{ padding: '1.5rem 1.75rem' }}>
      {/* ── Header ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 17, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-0.01em', display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
            <ClipboardCheck size={18} /> Auditoría de agentes
          </h1>
          <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
            {selectedAgent.name} · {selectedAgent.country} — evaluación manual de calidad por conversación
          </p>
        </div>

        {/* Presets de fecha */}
        <div style={{ display: 'flex', gap: 4 }}>
          {PRESETS.map((p, i) => (
            <button
              key={i}
              onClick={() => { setPreset(i); setPage(0) }}
              style={{
                fontSize: 11, fontWeight: 500, padding: '5px 12px', borderRadius: 6, cursor: 'pointer',
                border: B, background: preset === i ? 'var(--text-primary)' : 'var(--surface-2)',
                color: preset === i ? 'var(--surface-2)' : 'var(--text-secondary)',
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Scorecard ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10, marginBottom: 20 }}>
        {/* Total auditadas */}
        <div style={{ background: 'var(--surface-2)', border: B, borderRadius: 10, padding: '14px 18px', boxShadow: cardShadow }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <ClipboardCheck size={13} style={{ color: 'var(--text-muted)' }} />
            <span style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Auditadas</span>
          </div>
          <p style={{ fontSize: 24, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>{auditedCount}</p>
          <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>de {totalConvs} conversaciones</p>
        </div>

        {/* Score global */}
        <div style={{ background: 'var(--surface-2)', border: B, borderRadius: 10, padding: '14px 18px', boxShadow: cardShadow }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <Award size={13} style={{ color: 'var(--text-muted)' }} />
            <span style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Score global</span>
          </div>
          <p style={{ fontSize: 24, fontWeight: 700, margin: 0, color: overallScore != null ? (overallScore >= 0.8 ? '#16a34a' : overallScore >= 0.5 ? '#d97706' : '#dc2626') : 'var(--text-muted)' }}>
            {overallScore != null ? `${Math.round(overallScore * 100)}%` : '—'}
          </p>
          <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>promedio de criterios</p>
        </div>

        {/* Criterio más débil */}
        <div style={{ background: 'var(--surface-2)', border: B, borderRadius: 10, padding: '14px 18px', boxShadow: cardShadow }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <AlertTriangle size={13} style={{ color: 'var(--text-muted)' }} />
            <span style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Punto débil</span>
          </div>
          {(() => {
            const withData = scorePerCriterion.filter(c => c.avg != null)
            if (!withData.length) return <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>—</p>
            const worst = withData.reduce((a, b) => a.avg < b.avg ? a : b)
            return (
              <>
                <p style={{ fontSize: 13, fontWeight: 600, color: '#dc2626', margin: 0 }}>{worst.label}</p>
                <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{Math.round(worst.avg * 100)}% de cumplimiento</p>
              </>
            )
          })()}
        </div>

        {/* Criterio más fuerte */}
        <div style={{ background: 'var(--surface-2)', border: B, borderRadius: 10, padding: '14px 18px', boxShadow: cardShadow }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <TrendingUp size={13} style={{ color: 'var(--text-muted)' }} />
            <span style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Punto fuerte</span>
          </div>
          {(() => {
            const withData = scorePerCriterion.filter(c => c.avg != null)
            if (!withData.length) return <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>—</p>
            const best = withData.reduce((a, b) => a.avg > b.avg ? a : b)
            return (
              <>
                <p style={{ fontSize: 13, fontWeight: 600, color: '#16a34a', margin: 0 }}>{best.label}</p>
                <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{Math.round(best.avg * 100)}% de cumplimiento</p>
              </>
            )
          })()}
        </div>
      </div>

      {/* ── Matriz de criterios ── */}
      {auditedCount > 0 && (
        <div style={{ background: 'var(--surface-2)', border: B, borderRadius: 10, padding: '16px 20px', marginBottom: 20, boxShadow: cardShadow }}>
          <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
            <BarChart2 size={14} /> Matriz de calidad por criterio
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {scorePerCriterion.map(c => (
              <RatingBar key={c.key} label={c.label} value={c.avg} />
            ))}
          </div>
        </div>
      )}

      {/* ── Tabla de conversaciones ── */}
      <div style={{ background: 'var(--surface-2)', border: B, borderRadius: 10, boxShadow: cardShadow, overflow: 'hidden' }}>
        <div style={{ padding: '12px 16px', borderBottom: B, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
            Conversaciones — {from} al {to}
          </p>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{totalConvs} en total</span>
        </div>

        {loading && !conversations.length && <PageLoader label="Cargando conversaciones…" />}

        {!loading && conversations.length === 0 && (
          <div style={{ padding: '2.5rem 1rem', textAlign: 'center' }}>
            <PhoneCall size={22} style={{ color: 'var(--text-muted)' }} />
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 8 }}>No hay conversaciones en este período.</p>
          </div>
        )}

        {conversations.length > 0 && (
          <>
            {/* Header de tabla */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px 80px 110px 1fr 100px', gap: 0, borderBottom: B, padding: '8px 16px', background: 'var(--surface-1)' }}>
              {['Fecha', 'Duración', 'Resultado', 'Caller', 'Criterios evaluados', 'Acción'].map(h => (
                <span key={h} style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{h}</span>
              ))}
            </div>

            {conversations.map((conv, i) => {
              const audit   = auditMap[conv.id]
              const audited = !!audit
              const score   = audited ? avg(CRITERIA.map(c => audit.scores?.[c.key]).filter(v => v != null)) : null

              return (
                <div
                  key={conv.id}
                  style={{
                    display: 'grid', gridTemplateColumns: '1fr 80px 80px 110px 1fr 100px',
                    gap: 0, padding: '10px 16px', alignItems: 'center',
                    borderBottom: i < conversations.length - 1 ? B : 'none',
                    background: audited ? 'transparent' : 'transparent',
                  }}
                >
                  {/* Fecha */}
                  <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{fmtDate(conv.start_time)}</span>

                  {/* Duración */}
                  <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{fmtDur(conv.duration_seconds)}</span>

                  {/* Resultado */}
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {conv.outcome?.label || conv.outcome || '—'}
                  </span>

                  {/* Caller */}
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {conv.caller_number || conv.phone_number || '—'}
                  </span>

                  {/* Score / criterios */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {audited ? (
                      <>
                        <ScoreBadge score={score} />
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          {CRITERIA.slice(0, 3).map(c => {
                            const v = audit.scores?.[c.key]
                            const s = SCORE_BY_VALUE[String(v)]
                            if (!s) return null
                            const Icon = s.icon
                            return (
                              <span key={c.key} title={c.label} style={{ color: s.color }}>
                                <Icon size={12} />
                              </span>
                            )
                          })}
                          {CRITERIA.filter(c => audit.scores?.[c.key] != null).length > 3 && (
                            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>+{CRITERIA.filter(c => audit.scores?.[c.key] != null).length - 3}</span>
                          )}
                        </div>
                      </>
                    ) : (
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Sin auditar</span>
                    )}
                  </div>

                  {/* Acción */}
                  <button
                    onClick={() => setModal({ conv, existing: audit })}
                    style={{
                      fontSize: 11, fontWeight: 500, padding: '5px 10px', borderRadius: 6,
                      border: B, cursor: 'pointer',
                      background: audited ? 'var(--surface-1)' : 'var(--text-primary)',
                      color: audited ? 'var(--text-secondary)' : 'var(--surface-2)',
                    }}
                  >
                    {audited ? 'Ver / editar' : 'Auditar'}
                  </button>
                </div>
              )
            })}

            {/* Paginación */}
            {totalPages > 1 && (
              <div style={{ padding: '10px 16px', borderTop: B, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Página {page + 1} de {totalPages}
                </span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    onClick={() => setPage(p => Math.max(0, p - 1))}
                    disabled={page === 0}
                    style={{ padding: '5px 8px', border: B, borderRadius: 6, background: 'var(--surface-1)', cursor: page === 0 ? 'default' : 'pointer', opacity: page === 0 ? 0.4 : 1 }}
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <button
                    onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                    disabled={page >= totalPages - 1}
                    style={{ padding: '5px 8px', border: B, borderRadius: 6, background: 'var(--surface-1)', cursor: page >= totalPages - 1 ? 'default' : 'pointer', opacity: page >= totalPages - 1 ? 0.4 : 1 }}
                  >
                    <ChevronRight size={13} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Modal de auditoría ── */}
      {modal && (
        <AuditForm
          conv={modal.conv}
          agentId={selectedAgent.id}
          existing={modal.existing}
          saving={save.isPending}
          onSave={body => save.mutate(body)}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  )
}
