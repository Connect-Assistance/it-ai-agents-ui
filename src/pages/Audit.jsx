import { useState, useMemo, useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAgent } from '../hooks/useAgent'
import { todayIn, addDays } from '../lib/tz'

const PANEL_TZ = 'America/Puerto_Rico'
// VITE_SUPABASE_URL es la URL del proyecto Supabase (pública). Si no está definida, usa el valor por defecto.
const QA_BASE  = `${import.meta.env.VITE_SUPABASE_URL ?? 'https://ejttvjupvwtrrdnppdnd.supabase.co'}/functions/v1/qa-audit`
const PANEL_KEY = import.meta.env.VITE_PANEL_API_KEY || ''

function qaHeaders() {
  return { 'Content-Type': 'application/json', ...(PANEL_KEY ? { 'x-panel-key': PANEL_KEY } : {}) }
}
const today = () => todayIn(PANEL_TZ)

// ── Colores y helpers ─────────────────────────────────────────────────────────
const DIAG_COLOR = {
  'Aprobada':              { bg: '#dcfce7', text: '#15803d', dot: '#16a34a' },
  'Requiere Revisión':     { bg: '#fef9c3', text: '#854d0e', dot: '#ca8a04' },
  'Crítica':               { bg: '#fee2e2', text: '#991b1b', dot: '#dc2626' },
  'Pendiente':             { bg: '#f3f4f6', text: '#374151', dot: '#9ca3af' },
  'Evaluación Incompleta': { bg: '#ede9fe', text: '#5b21b6', dot: '#7c3aed' },
}
const SCORE_COLOR = (n) => {
  const v = parseFloat(n)
  if (v >= 4.5) return '#16a34a'
  if (v >= 3.8) return '#2563eb'
  if (v >= 3.0) return '#d97706'
  return '#dc2626'
}
const fmt = (n, dec = 2) => n == null ? '—' : parseFloat(n).toFixed(dec)
const fmtDate = (s) => {
  if (!s) return '—'
  return new Date(s).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' })
}

function ScorePill({ value, size = 'md' }) {
  if (value == null) return <span style={{ color: 'var(--text-muted)' }}>—</span>
  const color = SCORE_COLOR(value)
  const fontSize = size === 'lg' ? 22 : size === 'sm' ? 11 : 14
  return (
    <span style={{ fontWeight: 700, fontSize, color, fontVariantNumeric: 'tabular-nums' }}>
      {fmt(value)}
    </span>
  )
}

function DiagBadge({ value }) {
  if (!value) return null
  const c = DIAG_COLOR[value] || { bg: '#f3f4f6', text: '#374151', dot: '#9ca3af' }
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      background: c.bg, color: c.text,
      fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20,
      whiteSpace: 'nowrap',
    }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: c.dot, flexShrink: 0 }} />
      {value}
    </span>
  )
}

// ── Mini bar chart SVG ────────────────────────────────────────────────────────
function MiniBarChart({ data, valueKey, colorFn, height = 60 }) {
  if (!data?.length) return null
  const values = data.map(d => parseFloat(d[valueKey] || 0))
  const max = Math.max(...values, 0.01)
  const w = 100 / data.length
  return (
    <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" style={{ width: '100%', height }}>
      {data.map((d, i) => {
        const v = parseFloat(d[valueKey] || 0)
        const barH = (v / max) * (height - 8)
        const color = colorFn ? colorFn(v) : '#6366f1'
        return (
          <g key={i}>
            <rect
              x={i * w + w * 0.1}
              y={height - barH - 4}
              width={w * 0.8}
              height={barH}
              rx={2}
              fill={color}
              opacity={0.85}
            />
          </g>
        )
      })}
    </svg>
  )
}

// ── Tooltip ───────────────────────────────────────────────────────────────────
function Tooltip({ text, children }) {
  const [show, setShow] = useState(false)
  return (
    <div
      style={{ position: 'relative', display: 'inline-flex' }}
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
    >
      {children}
      {show && (
        <div style={{
          position: 'absolute', bottom: 'calc(100% + 6px)', left: '50%',
          transform: 'translateX(-50%)',
          background: 'rgba(17,24,39,0.92)', color: '#f9fafb',
          fontSize: 11, lineHeight: 1.5, borderRadius: 7,
          padding: '6px 10px', whiteSpace: 'pre-wrap',
          maxWidth: 220, textAlign: 'center',
          boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
          zIndex: 100, pointerEvents: 'none',
        }}>
          {text}
          <div style={{
            position: 'absolute', top: '100%', left: '50%',
            transform: 'translateX(-50%)',
            border: '5px solid transparent',
            borderTopColor: 'rgba(17,24,39,0.92)',
          }} />
        </div>
      )}
    </div>
  )
}

// ── Stat card ─────────────────────────────────────────────────────────────────
function StatCard({ label, value, sub, valueColor, chart, chartData, chartKey, tooltip, onClick, active }) {
  const [hovered, setHovered] = useState(false)
  const isClickable = !!onClick

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => isClickable && setHovered(true)}
      onMouseLeave={() => isClickable && setHovered(false)}
      style={{
        background: active ? '#eff6ff' : 'var(--surface-2)',
        borderRadius: 12,
        padding: '14px 16px',
        boxShadow: active
          ? '0 0 0 2px #bfdbfe'
          : hovered
            ? '0 0 0 2px #dbeafe'
            : '0 1px 4px rgba(0,0,0,0.07), 0 0 0 0.5px rgba(0,0,0,0.06)',
        display: 'flex', flexDirection: 'column', gap: 2,
        cursor: isClickable ? 'pointer' : 'default',
        transition: 'box-shadow 0.15s, background 0.15s',
        outline: 'none',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 4 }}>
        <p style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', margin: 0 }}>
          {label}
        </p>
        {tooltip && (
          <Tooltip text={tooltip}>
            <span style={{
              width: 14, height: 14, borderRadius: '50%',
              background: 'var(--border)', color: 'var(--text-muted)',
              fontSize: 9, fontWeight: 700, display: 'inline-flex',
              alignItems: 'center', justifyContent: 'center',
              cursor: 'default', flexShrink: 0,
            }}>?</span>
          </Tooltip>
        )}
      </div>
      <p style={{ fontSize: 26, fontWeight: 500, lineHeight: 1, color: valueColor || 'var(--text-primary)' }}>
        {value ?? '—'}
      </p>
      {sub && <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{sub}</p>}
      {isClickable && (
        <p style={{ fontSize: 10, color: active ? 'var(--text-accent)' : 'var(--text-muted)', marginTop: 3, opacity: hovered || active ? 1 : 0, transition: 'opacity 0.15s' }}>
          {active ? '✕ Quitar filtro' : 'Clic para filtrar'}
        </p>
      )}
      {chart && chartData?.length > 1 && (
        <div style={{ marginTop: 8 }}>
          <MiniBarChart data={chartData} valueKey={chartKey} colorFn={SCORE_COLOR} />
        </div>
      )}
    </div>
  )
}

// ── Score breakdown row ───────────────────────────────────────────────────────
function ScoreRow({ label, weight, value }) {
  const color = SCORE_COLOR(value)
  const pct = value != null ? ((parseFloat(value) / 5) * 100).toFixed(0) : 0
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0' }}>
      <span style={{ fontSize: 12, color: 'var(--text-secondary)', width: 110, flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: 10, color: 'var(--text-muted)', width: 32, flexShrink: 0 }}>{weight}</span>
      <div style={{ flex: 1, background: 'var(--border)', borderRadius: 4, height: 6, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, background: color, height: '100%', borderRadius: 4, transition: 'width 0.4s' }} />
      </div>
      <span style={{ fontSize: 13, fontWeight: 700, color, width: 36, textAlign: 'right' }}>{fmt(value)}</span>
    </div>
  )
}

// ── Panel de detalle ──────────────────────────────────────────────────────────
function AuditDetail({ audit, onClose }) {
  if (!audit) return null
  const diagC = DIAG_COLOR[audit.diagnostico] || { bg: '#f3f4f6', text: '#374151', dot: '#9ca3af' }

  const dims = [
    ['ASR Ruido', audit.asr_ruido], ['ASR Endpoint', audit.asr_endpoint],
    ['ASR Barge-in', audit.asr_bargein], ['ASR WER', audit.asr_wer],
    ['NLU Intención', audit.nlu_intencion], ['NLU Entidades', audit.nlu_entidades],
    ['NLU Recovery', audit.nlu_recovery], ['NLU Contexto', audit.nlu_contexto],
    ['UX Cognitiva', audit.ux_cognitiva], ['UX Frustración', audit.ux_frustracion],
    ['UX Pacing', audit.ux_pacing], ['UX Callejones', audit.ux_callejones],
    ['TTS Prosodia', audit.tts_prosodia], ['TTS Pausas', audit.tts_pausas],
    ['TTS Pronunciación', audit.tts_pronunciacion],
  ]
  const resFields = [
    ['Contención', audit.res_contencion], ['Transferencia', audit.res_transferencia],
    ['Contexto CTI', audit.res_contexto_cti], ['Backend', audit.res_backend],
  ]

  const style = {
    overlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 50, display: 'flex', justifyContent: 'flex-end' },
    panel: { background: 'var(--surface-1)', width: '100%', maxWidth: 600, height: '100vh', overflowY: 'auto', display: 'flex', flexDirection: 'column' },
    header: { position: 'sticky', top: 0, zIndex: 10, background: 'var(--surface-1)', borderBottom: '1px solid var(--border)', padding: '16px 20px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
    section: { padding: '0 20px 16px' },
    sectionTitle: { fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)', margin: '20px 0 10px' },
  }

  return (
    <div style={style.overlay} onClick={onClose}>
      <div style={style.panel} onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div style={style.header}>
          <div>
            <p style={{ fontSize: 11, fontFamily: 'monospace', color: 'var(--text-muted)', marginBottom: 6 }}>{audit.conversation_id}</p>
            <DiagBadge value={audit.diagnostico} />
            <div style={{ display: 'flex', gap: 16, marginTop: 10 }}>
              <div style={{ textAlign: 'center' }}>
                <ScorePill value={audit.score_global} size="lg" />
                <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>Global</p>
              </div>
              {[['ASR', audit.score_asr], ['NLU', audit.score_nlu], ['UX', audit.score_ux], ['TTS', audit.score_tts], ['Res.', audit.score_resolucion]].map(([l, v]) => (
                <div key={l} style={{ textAlign: 'center' }}>
                  <ScorePill value={v} size="sm" />
                  <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{l}</p>
                </div>
              ))}
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: 'var(--text-muted)', padding: 0, lineHeight: 1 }}>×</button>
        </div>

        <div style={{ flex: 1, padding: '0 20px 32px' }}>
          {/* Meta */}
          <div style={{ display: 'flex', gap: 20, marginTop: 16, fontSize: 12, color: 'var(--text-muted)' }}>
            {audit.intencion && <span>🎯 {audit.intencion}</span>}
            {audit.duracion_secs && <span>⏱ {Math.floor(audit.duracion_secs / 60)}m {audit.duracion_secs % 60}s</span>}
            {(audit.conversation_at || audit.evaluated_at) && <span>📅 {fmtDate(audit.conversation_at || audit.evaluated_at)}</span>}
            {audit.evaluated_by && <span>🤖 {audit.evaluated_by}</span>}
          </div>

          {/* Scores detalle */}
          <p style={style.sectionTitle}>Categorías (peso)</p>
          <ScoreRow label="Reconocimiento (ASR)" weight="20%" value={audit.score_asr} />
          <ScoreRow label="Comprensión (NLU)" weight="20%" value={audit.score_nlu} />
          <ScoreRow label="Experiencia (UX)" weight="25%" value={audit.score_ux} />
          <ScoreRow label="Síntesis (TTS)" weight="10%" value={audit.score_tts} />
          <ScoreRow label="Resolución" weight="25%" value={audit.score_resolucion} />

          {/* 15 dimensiones */}
          <p style={style.sectionTitle}>Dimensiones (1–5)</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {dims.map(([label, val]) => (
              <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--surface-2)', borderRadius: 8, padding: '6px 10px' }}>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{label}</span>
                <ScorePill value={val} size="sm" />
              </div>
            ))}
          </div>

          {/* Resolución y Cierre */}
          <p style={style.sectionTitle}>Resolución y Cierre</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {resFields.map(([label, val]) => {
              const color = val === 'Si' ? '#16a34a' : val === 'No' ? '#dc2626' : 'var(--text-muted)'
              return (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--surface-2)', borderRadius: 8, padding: '6px 10px' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{label}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color }}>{val ?? '—'}</span>
                </div>
              )
            })}
          </div>

          {/* Problemas */}
          {audit.problemas && (
            <>
              <p style={style.sectionTitle}>Problemas detectados</p>
              <div style={{ background: '#fff1f2', border: '1px solid #fecdd3', borderRadius: 10, padding: '12px 14px', fontSize: 13, color: '#7f1d1d', lineHeight: 1.6 }}>
                {audit.problemas}
              </div>
            </>
          )}

          {/* Mejoras */}
          {audit.mejoras && (
            <>
              <p style={style.sectionTitle}>Mejoras sugeridas</p>
              <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '12px 14px', fontSize: 13, color: '#1e3a8a', lineHeight: 1.6 }}>
                {audit.mejoras}
              </div>
            </>
          )}

          {/* Razonamiento */}
          {audit.llm_reasoning && (
            <>
              <p style={style.sectionTitle}>Razonamiento del evaluador</p>
              <div style={{ background: 'var(--surface-2)', borderRadius: 10, padding: '12px 14px', fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
                {audit.llm_reasoning}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Componente principal ──────────────────────────────────────────────────────
export default function Audit() {
  const { selectedAgent } = useAgent()
  const agentId = selectedAgent?.id || null

  // Período (igual que Dashboard)
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo]     = useState('')
  const [preset, setPreset]     = useState('30d')   // 'today' | '7d' | '30d' | 'custom'

  // Filtros de tabla
  const [diagFilter, setDiagFilter]       = useState('')
  const [intencionFilter, setIntencionFilter] = useState('')
  const [search, setSearch]               = useState('')
  const [page, setPage]                   = useState(1)
  const [selectedAudit, setSelectedAudit] = useState(null)
  const pageSize = 25

  // Rango efectivo según preset
  const { from, to } = useMemo(() => {
    const t = today()
    if (preset === 'today')  return { from: t, to: t }
    if (preset === '7d')     return { from: addDays(t, -6), to: t }
    if (preset === '30d')    return { from: addDays(t, -29), to: t }
    return { from: dateFrom || '', to: dateTo || t }
  }, [preset, dateFrom, dateTo])

  // Estado para disparar auditoría manual
  const queryClient = useQueryClient()
  const [triggering, setTriggering] = useState(false)
  const [triggerMsg, setTriggerMsg]  = useState('')

  const triggerAudit = useCallback(async () => {
    if (!agentId || triggering) return
    setTriggering(true)
    setTriggerMsg('')
    try {
      const res = await fetch(`${QA_BASE}/${agentId}/run`, {
        method: 'POST',
        headers: qaHeaders(),
        body: JSON.stringify({ hours: 24 }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`)
      setTriggerMsg('✅ Auditoría iniciada — los resultados aparecerán en unos minutos.')
      setTimeout(() => queryClient.invalidateQueries({ queryKey: ['qa-audits', agentId] }), 5000)
    } catch (e) {
      setTriggerMsg(`⚠️ ${e.message}`)
    } finally {
      setTriggering(false)
    }
  }, [agentId, triggering, queryClient])

  // Query a Edge Function qa-audit
  const { data: qaData, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['qa-audits', agentId, from, to, diagFilter, page],
    queryFn: async () => {
      if (!agentId) return { audits: [], total: 0, stats: null, running: false }
      const params = new URLSearchParams({ limit: pageSize, page })
      if (from)       params.set('from', from)
      if (to)         params.set('to', to)
      if (diagFilter) params.set('diagnostico', diagFilter)
      const res = await fetch(`${QA_BASE}/${agentId}/qa-audits?${params}`, {
        headers: qaHeaders(),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || `HTTP ${res.status}`)
      }
      return res.json()
    },
    enabled: !!agentId,
    staleTime: 60_000,
  })

  const audits   = qaData?.audits  ?? []
  const srvStats = qaData?.stats   ?? null
  const running  = qaData?.running ?? false
  const totalRows = qaData?.total  ?? 0

  // Filtros locales (search + intencion solo se pueden filtrar client-side)
  const filtered = useMemo(() => audits.filter(a => {
    if (intencionFilter && a.intencion !== intencionFilter) return false
    if (search) {
      const q = search.toLowerCase()
      if (!a.conversation_id?.toLowerCase().includes(q) &&
          !a.problemas?.toLowerCase().includes(q) &&
          !a.intencion?.toLowerCase().includes(q)) return false
    }
    return true
  }), [audits, intencionFilter, search])

  const paginated  = filtered
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize))

  // Métricas: usar stats del servidor si disponibles, si no calcular local
  const stats = useMemo(() => {
    if (srvStats) {
      const avgDur = srvStats.avg_duration_secs ?? 0
      const mins = Math.floor(avgDur / 60), secs = Math.round(avgDur % 60)
      // Calcular promedios de dimensión desde los audits cargados
      const dimAvg = key => {
        const vals = audits.map(a => parseFloat(a[key])).filter(v => !isNaN(v) && v > 0)
        return vals.length ? Math.round(vals.reduce((s, v) => s + v, 0) / vals.length * 100) / 100 : 0
      }
      return {
        total:        srvStats.count ?? 0,
        avgGlobal:    srvStats.avg_score ?? 0,
        aprobadas:    srvStats.aprobadas ?? 0,
        revision:     srvStats.requiere_revision ?? 0,
        criticas:     srvStats.criticas ?? 0,
        avgDurLabel:  mins > 0 ? `${mins}m ${secs}s` : `${secs}s`,
        pctAprobada:  srvStats.count ? Math.round(((srvStats.aprobadas ?? 0) / srvStats.count) * 100) : 0,
        avgAsr: dimAvg('score_asr'),
        avgNlu: dimAvg('score_nlu'),
        avgUx:  dimAvg('score_ux'),
        avgTts: dimAvg('score_tts'),
        avgRes: dimAvg('score_resolucion'),
      }
    }
    const n = filtered.length
    if (!n) return null
    const avg = key => filtered.reduce((s, a) => s + parseFloat(a[key] || 0), 0) / n
    const count = diag => filtered.filter(a => a.diagnostico === diag).length
    const avgDur = filtered.reduce((s, a) => s + (a.duration_secs || 0), 0) / n
    const mins = Math.floor(avgDur / 60), secs = Math.round(avgDur % 60)
    return {
      total: n,
      avgGlobal: avg('score_global'),
      avgAsr: avg('score_asr'),
      avgNlu: avg('score_nlu'),
      avgUx: avg('score_ux'),
      avgTts: avg('score_tts'),
      avgRes: avg('score_resolucion'),
      aprobadas: count('Aprobada'),
      revision: count('Requiere Revisión'),
      criticas: count('Crítica'),
      avgDurLabel: mins > 0 ? `${mins}m ${secs}s` : `${secs}s`,
      pctAprobada: n ? Math.round((count('Aprobada') / n) * 100) : 0,
    }
  }, [filtered, srvStats])

  // Serie diaria para mini-charts
  const dailySeries = useMemo(() => {
    const byDay = {}
    filtered.forEach(a => {
      const d = (a.conversation_at || a.evaluated_at)?.slice(0, 10)
      if (!d) return
      if (!byDay[d]) byDay[d] = { date: d, scores: [], count: 0 }
      byDay[d].scores.push(parseFloat(a.score_global || 0))
      byDay[d].count++
    })
    return Object.values(byDay)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(d => ({ date: d.date, avg: d.scores.reduce((s, v) => s + v, 0) / d.scores.length, count: d.count }))
  }, [filtered])

  // Intenciones únicas para filtro
  const intenciones = useMemo(() =>
    [...new Set(audits.map(a => a.intencion).filter(Boolean))].sort()
  , [audits])

  const clearFilters = () => { setDiagFilter(''); setIntencionFilter(''); setSearch(''); setPage(1) }
  const hasFilters = diagFilter || intencionFilter || search

  // Toggle rápido desde stat card: si ya está activo lo quita, si no lo activa
  const toggleDiag = (diag) => {
    setDiagFilter(prev => prev === diag ? '' : diag)
    setPage(1)
  }

  const style = {
    page: { padding: '20px 24px', maxWidth: 1200, margin: '0 auto' },
    h1: { fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', margin: 0 },
    sub: { fontSize: 12, color: 'var(--text-muted)', marginTop: 3 },
    periodBar: { display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
    periodBtn: (active) => ({
      fontSize: 11, padding: '4px 10px', borderRadius: 6, cursor: 'pointer',
      border: '0.5px solid var(--border)',
      fontWeight: active ? 600 : 400,
      background: active ? 'var(--text-primary)' : 'var(--surface-2)',
      color: active ? 'var(--surface-2)' : 'var(--text-secondary)',
      outline: 'none', transition: 'all 120ms',
    }),
    dateInput: {
      boxSizing: 'border-box',
      height: 28, border: '0.5px solid var(--border)', borderRadius: 6,
      padding: '0 8px', fontSize: 11,
      color: 'var(--text-primary)', background: 'var(--surface-2)',
      outline: 'none',
    },
    statsGrid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, margin: '0 0 16px' },
    scoreGrid: { display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10, margin: '0 0 16px' },
    filterRow: {
      display: 'flex', alignItems: 'flex-end', gap: 10, flexWrap: 'wrap',
      background: 'var(--surface-2)',
      borderRadius: 10, padding: '12px 14px', margin: '0 0 12px',
      boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
    },
    label: { display: 'block', fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: 4 },
    input: {
      border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px',
      fontSize: 12, color: 'var(--text-primary)', background: 'var(--surface-1)',
      outline: 'none', width: 200,
    },
    select: {
      border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px',
      fontSize: 12, color: 'var(--text-primary)', background: 'var(--surface-1)',
      outline: 'none',
    },
    table: { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
    th: { padding: '10px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', background: 'var(--surface-2)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' },
    td: { padding: '10px 12px', borderBottom: '1px solid var(--border)', color: 'var(--text-primary)', verticalAlign: 'middle' },
    tableWrap: { background: 'var(--surface-1)', borderRadius: 12, border: '1px solid var(--border)', overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' },
  }

  if (!agentId) {
    return (
      <div style={{ ...style.page, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 300 }}>
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Selecciona un agente para ver las auditorías.</p>
      </div>
    )
  }

  return (
    <div style={style.page}>
      {/* Header — título + controles en una sola fila, igual que Dashboard */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={style.h1}>Auditoría — {selectedAgent?.name}</h1>
          <p style={style.sub}>
            {selectedAgent?.label} · Panel de calidad automático · Rúbrica QA v1.0
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {/* Pills de período */}
          <div style={style.periodBar}>
            {[['today', 'Hoy'], ['7d', '7 días'], ['30d', '30 días'], ['custom', 'Personalizado']].map(([k, l]) => (
              <button key={k} style={style.periodBtn(preset === k)} onClick={() => setPreset(k)}>{l}</button>
            ))}
          </div>
          {/* Date inputs — siempre visibles como en Dashboard */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <input type="date" value={dateFrom} max={dateTo || today()} onChange={e => { setDateFrom(e.target.value); setPreset('custom') }} style={style.dateInput} />
            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>→</span>
            <input type="date" value={dateTo} min={dateFrom} max={today()} onChange={e => { setDateTo(e.target.value); setPreset('custom') }} style={style.dateInput} />
          </div>
          {/* Botones de acción */}
          <button
            onClick={triggerAudit}
            disabled={triggering || running}
            style={{
              background: (triggering || running) ? 'var(--surface-2)' : 'var(--text-accent)',
              border: 'none', borderRadius: 8, padding: '5px 14px', fontSize: 12,
              fontWeight: 600, cursor: (triggering || running) ? 'not-allowed' : 'pointer',
              color: (triggering || running) ? 'var(--text-muted)' : '#fff',
              transition: 'all 0.15s',
            }}
          >
            {running ? '⏳ En proceso…' : triggering ? 'Iniciando…' : '▶ Auditar ahora'}
          </button>
          <button
            onClick={() => refetch()}
            style={{ background: 'none', border: '1px solid var(--border)', borderRadius: 8, padding: '5px 12px', fontSize: 12, cursor: 'pointer', color: 'var(--text-secondary)' }}
          >
            ↺ Actualizar
          </button>
        </div>
        {triggerMsg && (
          <span style={{ width: '100%', fontSize: 11, color: triggerMsg.startsWith('✅') ? '#16a34a' : '#dc2626', textAlign: 'right' }}>
            {triggerMsg}
          </span>
        )}
      </div>

      {isLoading ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 60, color: 'var(--text-muted)' }}>
          <span style={{ fontSize: 14 }}>Cargando auditorías...</span>
        </div>
      ) : isError ? (
        <div style={{ padding: 24, background: '#fee2e2', borderRadius: 10, color: '#991b1b', fontSize: 13 }}>
          Error al cargar datos: {error?.message}
        </div>
      ) : (
        <>
          {/* Stats principales */}
          {stats ? (
            <>
              <div style={style.statsGrid}>
                <StatCard
                  label="Score promedio"
                  value={fmt(stats.avgGlobal)}
                  valueColor={SCORE_COLOR(stats.avgGlobal)}
                  sub={`${stats.total} conversaciones evaluadas`}
                  chart
                  chartData={dailySeries}
                  chartKey="avg"
                  tooltip={"Score global ponderado (0–5) calculado por el evaluador LLM sobre las 5 categorías de la Rúbrica QA v1.0.\n≥4.5 excelente · ≥3.8 bueno · ≥3.0 aceptable · <3.0 crítico"}
                />
                <StatCard
                  label="Aprobadas"
                  value={`${stats.aprobadas} / ${stats.total}`}
                  valueColor="#16a34a"
                  sub={`${stats.pctAprobada}% tasa de aprobación`}
                  tooltip={"Conversaciones con diagnóstico 'Aprobada' en el período seleccionado.\nUna conversación es aprobada cuando supera el umbral de calidad en todas las categorías."}
                  onClick={() => toggleDiag('Aprobada')}
                  active={diagFilter === 'Aprobada'}
                />
                <StatCard
                  label="Requiere revisión"
                  value={stats.revision}
                  valueColor={stats.revision > 0 ? '#d97706' : 'var(--text-primary)'}
                  sub={stats.criticas > 0 ? `+ ${stats.criticas} críticas` : 'Sin críticas'}
                  tooltip={"Conversaciones que necesitan atención humana ('Requiere Revisión') o escalamiento urgente ('Crítica').\nAmbas categorías indican áreas de mejora en el agente."}
                  onClick={() => toggleDiag('Requiere Revisión')}
                  active={diagFilter === 'Requiere Revisión'}
                />
                <StatCard
                  label="Duración promedio"
                  value={stats.avgDurLabel}
                  sub="por conversación"
                  tooltip={"Tiempo promedio de cada conversación de voz, desde el primer turno hasta el cierre.\nConversaciones más largas pueden indicar fricción en el flujo del agente."}
                />
              </div>

              {/* Scores por categoría */}
              <div style={style.scoreGrid}>
                {[
                  ['ASR (20%)', stats.avgAsr, 'Reconocimiento automático de voz.\nEvalúa ruido, corte de frases (endpoint), solapamiento (barge-in) y tasa de error de palabra (WER).\nPeso: 20% del score global.'],
                  ['NLU (20%)', stats.avgNlu, 'Comprensión del lenguaje natural.\nMide precisión en detección de intención, extracción de entidades, recuperación de errores y manejo de contexto.\nPeso: 20% del score global.'],
                  ['UX (25%)', stats.avgUx, 'Experiencia del usuario durante la conversación.\nEvalúa carga cognitiva, señales de frustración, ritmo de la interacción y callejones sin salida.\nPeso: 25% del score global.'],
                  ['TTS (10%)', stats.avgTts, 'Síntesis de voz (Text-to-Speech).\nRevisa prosodia, pausas naturales y pronunciación correcta de términos clave.\nPeso: 10% del score global.'],
                  ['Resolución (25%)', stats.avgRes, 'Resolución y cierre de la conversación.\nVerifica si el agente contuvo la llamada, transfirió correctamente, envió contexto CTI y consultó el backend sin errores.\nPeso: 25% del score global.'],
                ].map(([label, val, tip]) => (
                  <div key={label} style={{
                    background: 'var(--surface-2)', borderRadius: 10, padding: '10px 12px',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 6 }}>
                      <p style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', margin: 0 }}>{label}</p>
                      <Tooltip text={tip}>
                        <span style={{
                          width: 13, height: 13, borderRadius: '50%',
                          background: 'var(--border)', color: 'var(--text-muted)',
                          fontSize: 8, fontWeight: 700, display: 'inline-flex',
                          alignItems: 'center', justifyContent: 'center',
                          cursor: 'default', flexShrink: 0,
                        }}>?</span>
                      </Tooltip>
                    </div>
                    <ScorePill value={val} size="lg" />
                    <div style={{ marginTop: 6, background: 'var(--border)', borderRadius: 4, height: 4, overflow: 'hidden' }}>
                      <div style={{ width: `${(parseFloat(val) / 5) * 100}%`, background: SCORE_COLOR(val), height: '100%', borderRadius: 4 }} />
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div style={{ padding: '32px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
              No hay auditorías en el período seleccionado.
            </div>
          )}

          {/* Filtros de tabla */}
          <div style={style.filterRow}>
            <div>
              <label style={style.label}>Buscar</label>
              <input
                type="text"
                placeholder="ID, problema, intención..."
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(1) }}
                style={style.input}
              />
            </div>
            <div>
              <label style={style.label}>Diagnóstico</label>
              <select value={diagFilter} onChange={e => { setDiagFilter(e.target.value); setPage(1) }} style={style.select}>
                <option value="">Todos</option>
                <option value="Aprobada">Aprobada</option>
                <option value="Requiere Revisión">Requiere Revisión</option>
                <option value="Crítica">Crítica</option>
                <option value="Pendiente">Pendiente</option>
                <option value="Evaluación Incompleta">Evaluación Incompleta</option>
              </select>
            </div>
            {intenciones.length > 0 && (
              <div>
                <label style={style.label}>Intención</label>
                <select value={intencionFilter} onChange={e => { setIntencionFilter(e.target.value); setPage(1) }} style={style.select}>
                  <option value="">Todas</option>
                  {intenciones.map(i => <option key={i} value={i}>{i}</option>)}
                </select>
              </div>
            )}
            {hasFilters && (
              <button onClick={clearFilters} style={{ background: 'none', border: 'none', fontSize: 12, color: 'var(--text-muted)', cursor: 'pointer', textDecoration: 'underline', paddingBottom: 2 }}>
                Limpiar filtros
              </button>
            )}
            <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-muted)' }}>
              {filtered.length} resultado{filtered.length !== 1 ? 's' : ''}
            </span>
          </div>

          {/* Tabla */}
          {filtered.length > 0 ? (
            <div style={style.tableWrap}>
              <div style={{ overflowX: 'auto' }}>
                <table style={style.table}>
                  <thead>
                    <tr>
                      <th style={style.th}>Conversación</th>
                      <th style={style.th}>Fecha</th>
                      <th style={style.th}>Intención</th>
                      <th style={{ ...style.th, textAlign: 'center' }}>ASR</th>
                      <th style={{ ...style.th, textAlign: 'center' }}>NLU</th>
                      <th style={{ ...style.th, textAlign: 'center' }}>UX</th>
                      <th style={{ ...style.th, textAlign: 'center' }}>TTS</th>
                      <th style={{ ...style.th, textAlign: 'center' }}>Res.</th>
                      <th style={{ ...style.th, textAlign: 'center' }}>Global</th>
                      <th style={style.th}>Diagnóstico</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginated.map(audit => (
                      <tr
                        key={audit.id}
                        onClick={() => setSelectedAudit(audit)}
                        style={{ cursor: 'pointer', transition: 'background 0.1s', background: selectedAudit?.id === audit.id ? 'var(--surface-2)' : 'transparent' }}
                        onMouseEnter={e => e.currentTarget.style.background = 'var(--surface-2)'}
                        onMouseLeave={e => e.currentTarget.style.background = selectedAudit?.id === audit.id ? 'var(--surface-2)' : 'transparent'}
                      >
                        <td style={style.td}>
                          <span style={{ fontFamily: 'monospace', fontSize: 11, color: 'var(--text-muted)' }}>{audit.conversation_id}</span>
                        </td>
                        <td style={{ ...style.td, whiteSpace: 'nowrap', fontSize: 12 }}>{fmtDate(audit.conversation_at || audit.evaluated_at)}</td>
                        <td style={style.td}>
                          {audit.intencion && (
                            <span style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 20, padding: '2px 8px', fontSize: 11, fontWeight: 500, color: 'var(--text-secondary)' }}>
                              {audit.intencion}
                            </span>
                          )}
                        </td>
                        <td style={{ ...style.td, textAlign: 'center' }}><ScorePill value={audit.score_asr} size="sm" /></td>
                        <td style={{ ...style.td, textAlign: 'center' }}><ScorePill value={audit.score_nlu} size="sm" /></td>
                        <td style={{ ...style.td, textAlign: 'center' }}><ScorePill value={audit.score_ux} size="sm" /></td>
                        <td style={{ ...style.td, textAlign: 'center' }}><ScorePill value={audit.score_tts} size="sm" /></td>
                        <td style={{ ...style.td, textAlign: 'center' }}><ScorePill value={audit.score_resolucion} size="sm" /></td>
                        <td style={{ ...style.td, textAlign: 'center' }}><ScorePill value={audit.score_global} /></td>
                        <td style={style.td}><DiagBadge value={audit.diagnostico} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Paginación */}
              {totalPages > 1 && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderTop: '1px solid var(--border)', fontSize: 12, color: 'var(--text-muted)' }}>
                  <span>Mostrando {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} de {filtered.length}</span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button disabled={page === 1} onClick={() => setPage(p => p - 1)} style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', cursor: page === 1 ? 'default' : 'pointer', opacity: page === 1 ? 0.4 : 1 }}>‹</button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                      <button key={p} onClick={() => setPage(p)} style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)', cursor: 'pointer', background: p === page ? 'var(--text-accent)' : 'none', color: p === page ? '#fff' : 'inherit', fontWeight: p === page ? 700 : 400 }}>{p}</button>
                    ))}
                    <button disabled={page === totalPages} onClick={() => setPage(p => p + 1)} style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', cursor: page === totalPages ? 'default' : 'pointer', opacity: page === totalPages ? 0.4 : 1 }}>›</button>
                  </div>
                </div>
              )}
            </div>
          ) : stats ? (
            <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-muted)', fontSize: 13 }}>
              No hay resultados con los filtros actuales.{hasFilters && <button onClick={clearFilters} style={{ marginLeft: 8, color: 'var(--text-accent)', background: 'none', border: 'none', cursor: 'pointer', fontSize: 13, textDecoration: 'underline' }}>Limpiar</button>}
            </div>
          ) : null}

          <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 10 }}>
            Haz clic en una fila para ver el análisis completo · Evaluación automática por LLM
          </p>
        </>
      )}

      {selectedAudit && <AuditDetail audit={selectedAudit} onClose={() => setSelectedAudit(null)} />}
    </div>
  )
}
