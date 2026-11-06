/**
 * Auditoría de Agentes — evaluación automática por LLM
 *
 * Flujo:
 *  1. El panel sincroniza conversaciones desde ElevenLabs (ya existente)
 *  2. El backend evalúa cada transcript con un LLM usando la rúbrica QA v1.0
 *  3. Este panel solo visualiza los resultados + permite al analista corregir si necesario
 *
 * El humano NO llena formularios. El sistema evalúa automáticamente.
 */
import { useState, useRef, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ClipboardCheck, AlertTriangle, CheckCircle2, Clock, Minus,
  BarChart2, TrendingUp, TrendingDown, Bot, User,
  Send, RefreshCw, Zap, Eye, ChevronDown, ChevronUp,
  Search, Calendar, Filter, MessageSquare, PhoneCall,
  Sparkles, Info, Edit2, X,
} from 'lucide-react'
import { useAgent, AGENTS } from '../hooks/useAgent'
import { getConversations, getAudits, updateAudit, queryAuditsAI } from '../lib/api'
import { todayIn, addDays } from '../lib/tz'

// ─── Constantes de rúbrica ────────────────────────────────────────────────────
const CATEGORIES = [
  { key: 'asr', label: 'ASR',          fullLabel: 'Reconocimiento de Voz', color: '#6366f1', weight: 0.20 },
  { key: 'nlu', label: 'NLU/LLM',      fullLabel: 'Comprensión',           color: '#8b5cf6', weight: 0.20 },
  { key: 'ux',  label: 'UX',           fullLabel: 'Experiencia de Usuario', color: '#10b981', weight: 0.25 },
  { key: 'tts', label: 'TTS',          fullLabel: 'Síntesis de Voz',        color: '#f59e0b', weight: 0.10 },
  { key: 'res', label: 'Resolución',   fullLabel: 'Resolución y Cierre',    color: '#ef4444', weight: 0.25 },
]

const UMBRAL_APROBADA = 3.8
const B = '0.5px solid var(--border)'
const shadow = '0 1px 4px rgba(0,0,0,0.07), 0 0 0 0.5px rgba(0,0,0,0.06)'

// ─── Helpers ──────────────────────────────────────────────────────────────────
const scoreColor = v => {
  if (v == null) return 'var(--text-muted)'
  if (v >= 4.5) return '#16a34a'
  if (v >= 3.8) return '#22c55e'
  if (v >= 3.0) return '#d97706'
  if (v >= 2.0) return '#ef4444'
  return '#dc2626'
}

const diagStyle = d => {
  if (d === 'Aprobada')          return { bg: '#dcfce7', color: '#16a34a', icon: CheckCircle2 }
  if (d === 'Crítica')           return { bg: '#fee2e2', color: '#dc2626', icon: AlertTriangle }
  if (d === 'Requiere Revisión') return { bg: '#fef3c7', color: '#d97706', icon: Clock }
  if (d === 'Pendiente')         return { bg: 'var(--bg-secondary)', color: 'var(--text-muted)', icon: Clock }
  return                                { bg: 'var(--bg-secondary)', color: 'var(--text-muted)', icon: Minus }
}

const fmtDate = iso => iso
  ? new Date(iso).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  : '—'

const fmtDur = s => {
  if (!s) return '—'
  const m = Math.floor(s / 60), sec = s % 60
  return m ? `${m}m ${sec}s` : `${sec}s`
}

// ─── ScoreBar ─────────────────────────────────────────────────────────────────
function ScoreBar({ value, color, maxVal = 5 }) {
  const pct = value != null ? (value / maxVal) * 100 : 0
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ flex: 1, height: 5, background: 'var(--bg-secondary)', borderRadius: 99 }}>
        <div style={{ width: `${pct}%`, height: '100%', borderRadius: 99, background: color || scoreColor(value), transition: 'width .4s' }} />
      </div>
      <span style={{ fontSize: 11, fontWeight: 700, color: color || scoreColor(value), minWidth: 24 }}>
        {value != null ? value.toFixed(1) : '—'}
      </span>
    </div>
  )
}

// ─── DiagBadge ────────────────────────────────────────────────────────────────
function DiagBadge({ diag, small }) {
  if (!diag) return <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>Sin evaluar</span>
  const ds = diagStyle(diag)
  const Icon = ds.icon
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: ds.bg, color: ds.color, borderRadius: 20, padding: small ? '2px 7px' : '3px 9px', fontSize: small ? 10 : 11, fontWeight: 600 }}>
      <Icon size={small ? 9 : 11} /> {diag}
    </div>
  )
}

// ─── EvalBadge — indica si fue evaluado por LLM, humano o sin evaluar ─────────
function EvalBadge({ evaluatedBy }) {
  if (!evaluatedBy) return null
  if (evaluatedBy === 'llm') return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3, background: '#ede9fe', color: '#6366f1', borderRadius: 20, padding: '2px 7px', fontSize: 10, fontWeight: 500 }}>
      <Sparkles size={9} /> IA
    </div>
  )
  if (evaluatedBy === 'human') return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3, background: '#e0f2fe', color: '#0369a1', borderRadius: 20, padding: '2px 7px', fontSize: 10, fontWeight: 500 }}>
      <User size={9} /> Analista
    </div>
  )
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3, background: '#f0fdf4', color: '#16a34a', borderRadius: 20, padding: '2px 7px', fontSize: 10, fontWeight: 500 }}>
      <User size={9} /> Híbrido
    </div>
  )
}

// ─── AuditDetail — panel lateral con resultado completo ───────────────────────
function AuditDetail({ audit, conversation, onClose, onRefreshRequested }) {
  const [expanded, setExpanded] = useState(false)
  const qc = useQueryClient()

  if (!audit) return null

  const scores = {
    asr: audit.score_asr,
    nlu: audit.score_nlu,
    ux:  audit.score_ux,
    tts: audit.score_tts,
    res: audit.score_resolucion,
  }

  const dims = [
    { label: 'Tolerancia al Ruido',       val: audit.asr_ruido,        cat: '#6366f1' },
    { label: 'Endpointing',               val: audit.asr_endpoint,     cat: '#6366f1' },
    { label: 'Barge-in',                  val: audit.asr_bargein,      cat: '#6366f1' },
    { label: 'Precisión (WER)',           val: audit.asr_wer,          cat: '#6366f1' },
    { label: 'Detección de Intención',    val: audit.nlu_intencion,    cat: '#8b5cf6' },
    { label: 'Extracción de Entidades',   val: audit.nlu_entidades,    cat: '#8b5cf6' },
    { label: 'Recuperación de Errores',   val: audit.nlu_recovery,     cat: '#8b5cf6' },
    { label: 'Contexto Conversacional',   val: audit.nlu_contexto,     cat: '#8b5cf6' },
    { label: 'Carga Cognitiva',           val: audit.ux_cognitiva,     cat: '#10b981' },
    { label: 'Señales de Frustración',    val: audit.ux_frustracion,   cat: '#10b981' },
    { label: 'Pacing / Ritmo',            val: audit.ux_pacing,        cat: '#10b981' },
    { label: 'Callejones sin Salida',     val: audit.ux_callejones,    cat: '#10b981' },
    { label: 'Prosodia y Tono',           val: audit.tts_prosodia,     cat: '#f59e0b' },
    { label: 'Pausas Naturales',          val: audit.tts_pausas,       cat: '#f59e0b' },
    { label: 'Pronunciación',             val: audit.tts_pronunciacion, cat: '#f59e0b' },
  ]

  const resolucion = [
    { label: 'Contención Exitosa',         val: audit.res_contencion },
    { label: 'Transferencia Justificada',  val: audit.res_transferencia },
    { label: 'Contexto Transferido (CTI)', val: audit.res_contexto_cti },
    { label: 'Ejecución en Backend',       val: audit.res_backend },
  ]

  const resColor = v => v === 'Si' ? '#16a34a' : v === 'No' ? '#dc2626' : 'var(--text-muted)'
  const resBg    = v => v === 'Si' ? '#dcfce7' : v === 'No' ? '#fee2e2' : 'var(--bg-secondary)'

  return (
    <div style={{ width: 340, borderLeft: B, display: 'flex', flexDirection: 'column', background: 'var(--bg)', overflowY: 'auto', flexShrink: 0 }}>
      {/* Header */}
      <div style={{ padding: '14px 16px', borderBottom: B, display: 'flex', alignItems: 'center', gap: 8, position: 'sticky', top: 0, background: 'var(--bg)', zIndex: 1 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 12, fontWeight: 600 }}>Resultado de auditoría</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 1 }}>
            {conversation?.conversation_id?.slice(0, 16)}…
          </div>
        </div>
        <EvalBadge evaluatedBy={audit.evaluated_by} />
        <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 2 }}>
          <X size={16} />
        </button>
      </div>

      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Score global */}
        <div style={{ textAlign: 'center', padding: '16px 0', borderBottom: B }}>
          <div style={{ fontSize: 48, fontWeight: 900, color: scoreColor(audit.score_global), lineHeight: 1 }}>
            {audit.score_global != null ? audit.score_global.toFixed(2) : '—'}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>Puntuación Global / 5.00</div>
          <div style={{ marginTop: 10 }}><DiagBadge diag={audit.diagnostico} /></div>
          {audit.dims_bajas > 0 && (
            <div style={{ marginTop: 6, fontSize: 10, color: '#d97706' }}>
              ⚠ {audit.dims_bajas} dimensión{audit.dims_bajas > 1 ? 'es' : ''} ≤ 2.0
            </div>
          )}
        </div>

        {/* Scores por categoría */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>Por Categoría</div>
          {CATEGORIES.map(cat => (
            <div key={cat.key} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 72, fontSize: 10, color: cat.color, fontWeight: 600 }}>{cat.label}</div>
              <div style={{ flex: 1 }}><ScoreBar value={scores[cat.key]} color={cat.color} /></div>
            </div>
          ))}
        </div>

        {/* Resolución y Cierre */}
        <div>
          <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>Resolución y Cierre</div>
          {resolucion.map(r => (
            <div key={r.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '5px 0', borderBottom: '0.5px solid var(--border)' }}>
              <span style={{ fontSize: 11 }}>{r.label}</span>
              {r.val ? (
                <span style={{ fontSize: 10, fontWeight: 700, background: resBg(r.val), color: resColor(r.val), padding: '2px 8px', borderRadius: 20 }}>{r.val === 'NA' ? 'N/A' : r.val}</span>
              ) : (
                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>—</span>
              )}
            </div>
          ))}
        </div>

        {/* Detalles por dimensión (expandible) */}
        <div>
          <button onClick={() => setExpanded(!expanded)}
            style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', cursor: 'pointer', fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, padding: 0 }}>
            {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            {expanded ? 'Ocultar' : 'Ver'} dimensiones individuales
          </button>
          {expanded && (
            <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 5 }}>
              {dims.map(d => (
                <div key={d.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ flex: 1, fontSize: 10, color: d.val != null && d.val <= 2 ? '#dc2626' : 'var(--text)' }}>{d.label}</div>
                  <span style={{ fontSize: 11, fontWeight: 700, color: scoreColor(d.val), minWidth: 24, textAlign: 'right' }}>
                    {d.val != null ? d.val.toFixed(1) : '—'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Problemas y mejoras */}
        {(audit.problemas || audit.mejoras) && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {audit.problemas && (
              <div style={{ background: '#fee2e2', borderRadius: 8, padding: '10px 12px' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#dc2626', marginBottom: 4 }}>⚠ Problemas identificados</div>
                <div style={{ fontSize: 11, color: '#7f1d1d', lineHeight: 1.5 }}>{audit.problemas}</div>
              </div>
            )}
            {audit.mejoras && (
              <div style={{ background: '#eff6ff', borderRadius: 8, padding: '10px 12px' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: '#1d4ed8', marginBottom: 4 }}>💡 Mejoras sugeridas</div>
                <div style={{ fontSize: 11, color: '#1e3a8a', lineHeight: 1.5 }}>{audit.mejoras}</div>
              </div>
            )}
          </div>
        )}

        {/* Razonamiento del LLM */}
        {audit.llm_reasoning && (
          <div>
            <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>Razonamiento del análisis</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.6, background: 'var(--bg-secondary)', borderRadius: 7, padding: '10px 12px' }}>
              {audit.llm_reasoning}
            </div>
          </div>
        )}

        {/* Info de evaluación */}
        <div style={{ fontSize: 10, color: 'var(--text-muted)', borderTop: B, paddingTop: 10 }}>
          Evaluado: {fmtDate(audit.evaluated_at)} · {audit.evaluated_by === 'llm' ? 'Sistema IA' : audit.analista || 'Analista'}
        </div>
      </div>
    </div>
  )
}

// ─── QueryChat — consultas en lenguaje natural ────────────────────────────────
function QueryChat({ agentId, audits }) {
  const [messages, setMessages] = useState([
    { role: 'assistant', text: 'Puedo analizar las auditorías de este agente. Pregúntame: "¿Cuál es la categoría más débil?", "¿Cuántas llamadas son críticas?", "¿Cuál es la tasa de contención?", "¿Qué mejoras se detectaron?"' },
  ])
  const [input, setInput]     = useState('')
  const [loading, setLoading] = useState(false)
  const bottomRef = useRef(null)

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  async function send() {
    if (!input.trim() || loading) return
    const q = input.trim(); setInput('')
    setMessages(m => [...m, { role: 'user', text: q }])
    setLoading(true)
    try {
      // Intenta backend; si no existe, análisis local
      let ans
      try {
        const r = await queryAuditsAI(agentId, q)
        ans = r?.answer || r?.response || JSON.stringify(r)
      } catch {
        ans = analyzeLocally(q, audits)
      }
      setMessages(m => [...m, { role: 'assistant', text: ans }])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 380 }}>
      <div style={{ flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 10, padding: '12px 16px' }}>
        {messages.map((m, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', flexDirection: m.role === 'user' ? 'row-reverse' : 'row' }}>
            <div style={{ width: 26, height: 26, borderRadius: '50%', background: m.role === 'user' ? '#6366f1' : 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              {m.role === 'user' ? <User size={12} color="#fff" /> : <Bot size={12} color="#6366f1" />}
            </div>
            <div style={{ maxWidth: '78%', background: m.role === 'user' ? '#6366f1' : 'var(--bg-secondary)', color: m.role === 'user' ? '#fff' : 'var(--text)', padding: '8px 12px', borderRadius: m.role === 'user' ? '10px 2px 10px 10px' : '2px 10px 10px 10px', fontSize: 12, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
              {m.text}
            </div>
          </div>
        ))}
        {loading && (
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ width: 26, height: 26, borderRadius: '50%', background: 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Bot size={12} color="#6366f1" /></div>
            <div style={{ background: 'var(--bg-secondary)', padding: '8px 12px', borderRadius: '2px 10px 10px 10px', fontSize: 12, color: 'var(--text-muted)' }}>Analizando…</div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>
      <div style={{ padding: '10px 16px', borderTop: B, display: 'flex', gap: 8 }}>
        <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()}
          placeholder="Pregunta sobre las auditorías…"
          style={{ flex: 1, padding: '7px 11px', borderRadius: 7, border: B, background: 'var(--bg-secondary)', color: 'var(--text)', fontSize: 12 }} />
        <button onClick={send} disabled={loading || !input.trim()}
          style={{ padding: '7px 12px', borderRadius: 7, border: 'none', background: '#6366f1', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', opacity: loading || !input.trim() ? 0.5 : 1 }}>
          <Send size={13} />
        </button>
      </div>
    </div>
  )
}

function analyzeLocally(prompt, audits) {
  if (!audits?.length) return 'No hay auditorías evaluadas para este agente todavía.'
  const q = prompt.toLowerCase()
  const evaluated = audits.filter(a => a.score_global != null)

  if (q.includes('promedio') || q.includes('score') || q.includes('puntaje')) {
    const avg = evaluated.length ? (evaluated.reduce((a, b) => a + b.score_global, 0) / evaluated.length).toFixed(2) : '—'
    const max = evaluated.length ? Math.max(...evaluated.map(a => a.score_global)).toFixed(2) : '—'
    const min = evaluated.length ? Math.min(...evaluated.map(a => a.score_global)).toFixed(2) : '—'
    return `📊 Puntajes globales (${evaluated.length} evaluadas):\n• Promedio: ${avg} / 5.00\n• Máximo: ${max} · Mínimo: ${min}\n• Umbral de aprobación: ${UMBRAL_APROBADA}`
  }
  if (q.includes('crítica') || q.includes('aprobada') || q.includes('diagnos')) {
    const counts = audits.reduce((acc, a) => { if (a.diagnostico) acc[a.diagnostico] = (acc[a.diagnostico] || 0) + 1; return acc }, {})
    return `📋 Diagnósticos:\n${Object.entries(counts).map(([d, c]) => `• ${d}: ${c} (${((c/audits.length)*100).toFixed(0)}%)`).join('\n')}`
  }
  if (q.includes('débil') || q.includes('peor') || q.includes('bajo')) {
    const catAvgs = CATEGORIES.map(cat => ({ label: cat.fullLabel, avg: evaluated.length ? evaluated.reduce((a, b) => a + (b[`score_${cat.key}`] || 0), 0) / evaluated.length : null })).filter(c => c.avg).sort((a, b) => a.avg - b.avg)
    return `⚠️ Categorías de peor a mejor:\n${catAvgs.map((c, i) => `${i+1}. ${c.label}: ${c.avg.toFixed(2)}`).join('\n')}`
  }
  if (q.includes('contenci') || q.includes('transfer') || q.includes('resolvi')) {
    const withRes = audits.filter(a => a.res_contencion)
    const exito = withRes.filter(a => a.res_contencion === 'Si').length
    return `📞 Contención (${withRes.length} eval.):\n• Resuelto: ${exito} (${withRes.length ? ((exito/withRes.length)*100).toFixed(0) : 0}%)\n• No resuelto: ${withRes.length - exito}`
  }
  if (q.includes('mejora') || q.includes('suger')) {
    const mejoras = audits.filter(a => a.mejoras).map(a => `• ${a.mejoras}`)
    return mejoras.length ? `💡 Mejoras detectadas:\n${mejoras.join('\n')}` : 'No hay mejoras registradas.'
  }
  if (q.includes('problema') || q.includes('error') || q.includes('fallo')) {
    const problemas = audits.filter(a => a.problemas).map(a => `• ${a.problemas}`)
    return problemas.length ? `🚨 Problemas:\n${problemas.join('\n')}` : 'No hay problemas críticos registrados.'
  }
  return `Tengo ${audits.length} auditoría(s), ${evaluated.length} evaluadas. Pregunta sobre: scores, diagnósticos, categoría débil, contención, problemas o mejoras.`
}

// ─── Componente principal ─────────────────────────────────────────────────────
const PAGE_SIZE = 20
const PRESETS   = ['Hoy', '7 días', '30 días', 'Todo']
const PRESET_DAYS = [0, 6, 29, 365]

export default function Audit() {
  const { selectedAgent } = useAgent()
  const agentId   = selectedAgent?.id
  const agentName = selectedAgent?.name || 'Agente'

  const [preset,    setPreset]    = useState(1)
  const [diagFilt,  setDiagFilt]  = useState('Todos')
  const [search,    setSearch]    = useState('')
  const [page,      setPage]      = useState(1)
  const [selected,  setSelected]  = useState(null)  // { conversation, audit }
  const [tab,       setTab]       = useState('lista')
  const [evaluating, setEvaluating] = useState(new Set())

  const qc = useQueryClient()

  const today = todayIn(selectedAgent?.tz)
  const from  = addDays(today, -PRESET_DAYS[preset])

  // Conversaciones del agente
  const { data: convsRaw, isLoading: loadingConvs } = useQuery({
    queryKey: ['conversations', agentId, from, today],
    queryFn:  () => getConversations({ agent_id: agentId, from, to: today, limit: 500 }),
    enabled:  !!agentId,
  })

  // Auditorías (resultados del LLM)
  const { data: auditsRaw, isLoading: loadingAudits, refetch: refetchAudits } = useQuery({
    queryKey: ['audits', agentId, from, today],
    queryFn:  () => getAudits(agentId, { from, to: today }),
    enabled:  !!agentId,
    retry: false,
  })

  const convs  = Array.isArray(convsRaw)  ? convsRaw  : (convsRaw?.conversations  || [])
  const audits = Array.isArray(auditsRaw) ? auditsRaw : (auditsRaw?.audits || [])

  // Map auditorías por conversation_id para acceso O(1)
  const auditMap = Object.fromEntries(audits.map(a => [a.conversation_id, a]))

  // Enriquecer conversaciones con su auditoría
  const rows = convs.map(c => ({ ...c, audit: auditMap[c.conversation_id] || null }))

  // Filtros
  const filtered = rows.filter(r => {
    if (diagFilt === 'Sin evaluar' && r.audit) return false
    if (diagFilt !== 'Todos' && diagFilt !== 'Sin evaluar' && r.audit?.diagnostico !== diagFilt) return false
    if (search) {
      const s = search.toLowerCase()
      if (!r.conversation_id?.toLowerCase().includes(s) && !r.audit?.analista?.toLowerCase().includes(s)) return false
    }
    return true
  })

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const pageRows   = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  // Métricas
  const evaluated  = audits.filter(a => a.score_global != null)
  const avgScore   = evaluated.length ? evaluated.reduce((s, a) => s + a.score_global, 0) / evaluated.length : null
  const nEvaluated = evaluated.length
  const nTotal     = convs.length
  const pctAprobadas = nEvaluated ? Math.round(evaluated.filter(a => a.diagnostico === 'Aprobada').length / nEvaluated * 100) : null
  const pctCriticas  = nEvaluated ? Math.round(evaluated.filter(a => a.diagnostico === 'Crítica').length  / nEvaluated * 100) : null
  const worstCat = CATEGORIES.map(c => ({ ...c, avg: evaluated.length ? evaluated.reduce((s, a) => s + (a[`score_${c.key}`] || 0), 0) / evaluated.length : null })).filter(c => c.avg).sort((a, b) => a.avg - b.avg)[0]
  const diagCounts = audits.reduce((acc, a) => { if (a.diagnostico) acc[a.diagnostico] = (acc[a.diagnostico] || 0) + 1; return acc }, {})

  // Disparar evaluación de una conversación individual
  async function handleEvaluate(conv) {
    setEvaluating(s => new Set(s).add(conv.conversation_id))
    try {
      await fetch(`${import.meta.env.VITE_API_BASE_URL || ''}/audits/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversation_id: conv.conversation_id, agent_id: agentId }),
      })
      await refetchAudits()
    } catch (e) {
      console.error('evaluate error', e)
    } finally {
      setEvaluating(s => { const n = new Set(s); n.delete(conv.conversation_id); return n })
    }
  }

  // Evaluar todas las pendientes
  async function handleEvaluateAll() {
    const pending = rows.filter(r => !r.audit)
    for (const conv of pending.slice(0, 50)) { // máx 50 a la vez
      handleEvaluate(conv)
    }
  }

  if (!agentId) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh', flexDirection: 'column', gap: 12, color: 'var(--text-muted)' }}>
      <ClipboardCheck size={40} strokeWidth={1.3} />
      <p style={{ fontSize: 14 }}>Selecciona un agente para ver su auditoría de calidad.</p>
    </div>
  )

  return (
    <div style={{ display: 'flex', height: '100%', overflow: 'hidden' }}>
      {/* Panel principal */}
      <div style={{ flex: 1, overflow: 'auto', padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* ── Header ── */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <ClipboardCheck size={18} color="#6366f1" /> Auditoría de Agentes
            </h2>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '3px 0 0', display: 'flex', alignItems: 'center', gap: 5 }}>
              <Sparkles size={11} color="#6366f1" />
              Evaluación automática por IA · Rúbrica QA v1.0 — ASR / NLU / UX / TTS / Resolución
            </p>
          </div>

          {/* Evaluar todas las pendientes */}
          {rows.filter(r => !r.audit).length > 0 && (
            <button onClick={handleEvaluateAll}
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 8, border: 'none', background: '#6366f1', color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
              <Zap size={14} /> Evaluar {rows.filter(r => !r.audit).length} pendientes
            </button>
          )}
        </div>

        {/* ── Scorecard ── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10 }}>
          {[
            { label: 'Conversaciones', value: nTotal,              sub: `${nEvaluated} evaluadas`, color: '#6366f1', icon: PhoneCall },
            { label: 'Score Global',   value: avgScore != null ? avgScore.toFixed(2) : '—', sub: `/ 5.00 · umbral ${UMBRAL_APROBADA}`, color: avgScore != null ? scoreColor(avgScore) : 'var(--text-muted)', icon: BarChart2 },
            { label: 'Aprobadas',      value: pctAprobadas != null ? `${pctAprobadas}%` : '—', sub: `${evaluated.filter(a => a.diagnostico === 'Aprobada').length} llamadas`, color: '#16a34a', icon: CheckCircle2 },
            { label: 'Críticas',       value: pctCriticas  != null ? `${pctCriticas}%`  : '—', sub: `${evaluated.filter(a => a.diagnostico === 'Crítica').length} llamadas`,  color: '#dc2626', icon: AlertTriangle },
            { label: 'Punto Débil',    value: worstCat?.avg != null ? worstCat.avg.toFixed(1) : '—', sub: worstCat?.label || '—', color: '#d97706', icon: TrendingDown },
          ].map(c => {
            const Icon = c.icon
            return (
              <div key={c.label} style={{ background: 'var(--bg)', border: B, borderRadius: 10, padding: '14px 16px', boxShadow: shadow }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                  <Icon size={13} color={c.color} />
                  <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{c.label}</span>
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, color: c.color, lineHeight: 1 }}>{c.value}</div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3 }}>{c.sub}</div>
              </div>
            )
          })}
        </div>

        {/* ── Matriz de calidad ── */}
        {evaluated.length > 0 && (
          <div style={{ background: 'var(--bg)', border: B, borderRadius: 10, padding: '16px 20px', boxShadow: shadow }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12 }}>Desempeño por Categoría</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {CATEGORIES.map(cat => {
                const avg = evaluated.length ? evaluated.reduce((s, a) => s + (a[`score_${cat.key}`] || 0), 0) / evaluated.length : null
                return (
                  <div key={cat.key} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{ width: 100, fontSize: 11, fontWeight: 500, color: cat.color }}>{cat.fullLabel}</div>
                    <div style={{ flex: 1 }}><ScoreBar value={avg} color={cat.color} /></div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', width: 28 }}>{(cat.weight * 100).toFixed(0)}%</div>
                  </div>
                )
              })}
            </div>
            {/* Diagnósticos */}
            {Object.keys(diagCounts).length > 0 && (
              <div style={{ display: 'flex', gap: 8, marginTop: 14, paddingTop: 12, borderTop: B, flexWrap: 'wrap' }}>
                {Object.entries(diagCounts).map(([d, c]) => <DiagBadge key={d} diag={d} small />)}
                <span style={{ fontSize: 10, color: 'var(--text-muted)', alignSelf: 'center' }}>
                  {Object.entries(diagCounts).map(([d, c]) => `${d}: ${c}`).join(' · ')}
                </span>
              </div>
            )}
          </div>
        )}

        {/* ── Tabs ── */}
        <div style={{ background: 'var(--bg)', border: B, borderRadius: 10, boxShadow: shadow, overflow: 'hidden' }}>
          <div style={{ display: 'flex', borderBottom: B, alignItems: 'center' }}>
            {[
              { k: 'lista', label: 'Conversaciones evaluadas', icon: PhoneCall },
              { k: 'chat',  label: 'Consultas por prompt',      icon: MessageSquare },
            ].map(t => {
              const Icon = t.icon
              return (
                <button key={t.k} onClick={() => setTab(t.k)} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '10px 16px', border: 'none', background: 'none', cursor: 'pointer', fontSize: 12, fontWeight: tab === t.k ? 600 : 400, color: tab === t.k ? '#6366f1' : 'var(--text-muted)', borderBottom: tab === t.k ? '2px solid #6366f1' : '2px solid transparent', marginBottom: -1 }}>
                  <Icon size={12} /> {t.label}
                </button>
              )
            })}

            {/* Filtros */}
            {tab === 'lista' && (
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 7, alignItems: 'center', padding: '0 12px' }}>
                <div style={{ display: 'flex', gap: 3 }}>
                  {PRESETS.map((p, i) => (
                    <button key={i} onClick={() => { setPreset(i); setPage(1) }}
                      style={{ padding: '3px 9px', borderRadius: 5, border: B, background: preset === i ? '#6366f1' : 'none', color: preset === i ? '#fff' : 'var(--text)', cursor: 'pointer', fontSize: 11, fontWeight: preset === i ? 600 : 400 }}>
                      {p}
                    </button>
                  ))}
                </div>
                <select value={diagFilt} onChange={e => { setDiagFilt(e.target.value); setPage(1) }}
                  style={{ padding: '3px 7px', borderRadius: 5, border: B, background: 'var(--bg-secondary)', color: 'var(--text)', fontSize: 11, cursor: 'pointer' }}>
                  {['Todos', 'Sin evaluar', 'Aprobada', 'Requiere Revisión', 'Crítica'].map(d => <option key={d}>{d}</option>)}
                </select>
                <div style={{ position: 'relative' }}>
                  <Search size={11} style={{ position: 'absolute', left: 7, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} placeholder="Buscar…"
                    style={{ paddingLeft: 24, paddingRight: 8, paddingTop: 3, paddingBottom: 3, borderRadius: 5, border: B, background: 'var(--bg-secondary)', color: 'var(--text)', fontSize: 11, width: 130 }} />
                </div>
              </div>
            )}
          </div>

          {/* Tabla de conversaciones */}
          {tab === 'lista' && (
            loadingConvs ? (
              <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>Cargando conversaciones…</div>
            ) : (
              <>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ borderBottom: B, background: 'var(--bg-secondary)' }}>
                      {['Conversación', 'Fecha', 'Duración', 'ASR', 'NLU', 'UX', 'TTS', 'Resolución', 'Score', 'Diagnóstico', 'Origen', ''].map(h => (
                        <th key={h} style={{ padding: '8px 12px', textAlign: 'left', fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.length === 0 && (
                      <tr><td colSpan={12} style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
                        {loadingConvs ? 'Cargando…' : 'No hay conversaciones en este período'}
                      </td></tr>
                    )}
                    {pageRows.map(row => {
                      const a   = row.audit
                      const isEv = evaluating.has(row.conversation_id)
                      const isSelected = selected?.conversation?.conversation_id === row.conversation_id
                      return (
                        <tr key={row.conversation_id}
                          onClick={() => setSelected({ conversation: row, audit: a })}
                          style={{ borderBottom: B, cursor: 'pointer', background: isSelected ? '#ede9fe' : '', transition: 'background .1s' }}
                          onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = 'var(--bg-secondary)' }}
                          onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = '' }}>
                          <td style={{ padding: '8px 12px', fontFamily: 'monospace', fontSize: 10, color: 'var(--text-muted)' }}>
                            {row.conversation_id?.slice(0, 14)}…
                          </td>
                          <td style={{ padding: '8px 12px', whiteSpace: 'nowrap', fontSize: 11 }}>{fmtDate(row.created_at)}</td>
                          <td style={{ padding: '8px 12px', fontSize: 11 }}>{fmtDur(row.call_duration_secs || row.duration_secs)}</td>
                          {['asr', 'nlu', 'ux', 'tts'].map(cat => (
                            <td key={cat} style={{ padding: '8px 12px' }}>
                              <span style={{ fontSize: 11, fontWeight: 600, color: a ? scoreColor(a[`score_${cat}`]) : 'var(--text-muted)' }}>
                                {a?.[`score_${cat}`] != null ? a[`score_${cat}`].toFixed(1) : '—'}
                              </span>
                            </td>
                          ))}
                          <td style={{ padding: '8px 12px' }}>
                            <span style={{ fontSize: 11, fontWeight: 600, color: a?.score_resolucion != null ? scoreColor(a.score_resolucion) : 'var(--text-muted)' }}>
                              {a?.score_resolucion != null ? a.score_resolucion.toFixed(1) : '—'}
                            </span>
                          </td>
                          <td style={{ padding: '8px 12px' }}>
                            <span style={{ fontSize: 13, fontWeight: 800, color: a?.score_global != null ? scoreColor(a.score_global) : 'var(--text-muted)' }}>
                              {a?.score_global != null ? a.score_global.toFixed(2) : '—'}
                            </span>
                          </td>
                          <td style={{ padding: '8px 12px' }}><DiagBadge diag={a?.diagnostico} small /></td>
                          <td style={{ padding: '8px 12px' }}><EvalBadge evaluatedBy={a?.evaluated_by} /></td>
                          <td style={{ padding: '8px 10px' }} onClick={e => e.stopPropagation()}>
                            {!a ? (
                              <button onClick={() => handleEvaluate(row)} disabled={isEv}
                                style={{ padding: '4px 9px', borderRadius: 5, border: 'none', background: isEv ? '#e0e7ff' : '#6366f1', color: '#fff', cursor: isEv ? 'default' : 'pointer', fontSize: 10, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 3, opacity: isEv ? 0.7 : 1 }}>
                                {isEv ? <RefreshCw size={9} style={{ animation: 'spin 1s linear infinite' }} /> : <Zap size={9} />}
                                {isEv ? 'Evaluando…' : 'Evaluar'}
                              </button>
                            ) : (
                              <button onClick={() => setSelected({ conversation: row, audit: a })}
                                style={{ padding: '4px 9px', borderRadius: 5, border: B, background: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 10, display: 'flex', alignItems: 'center', gap: 3 }}>
                                <Eye size={9} /> Ver
                              </button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>

                {totalPages > 1 && (
                  <div style={{ padding: '10px 16px', borderTop: B, display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11 }}>
                    <span style={{ color: 'var(--text-muted)' }}>{filtered.length} conversaciones · Página {page} / {totalPages}</span>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button disabled={page === 1} onClick={() => setPage(p => p - 1)} style={{ padding: '3px 9px', borderRadius: 5, border: B, background: 'none', cursor: page === 1 ? 'default' : 'pointer', opacity: page === 1 ? 0.4 : 1 }}>←</button>
                      <button disabled={page === totalPages} onClick={() => setPage(p => p + 1)} style={{ padding: '3px 9px', borderRadius: 5, border: B, background: 'none', cursor: page === totalPages ? 'default' : 'pointer', opacity: page === totalPages ? 0.4 : 1 }}>→</button>
                    </div>
                  </div>
                )}
              </>
            )
          )}

          {/* Consultas */}
          {tab === 'chat' && <QueryChat agentId={agentId} audits={audits} />}
        </div>

        {/* Nota informativa */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, background: '#eff6ff', border: '0.5px solid #bfdbfe', borderRadius: 8, padding: '10px 14px', fontSize: 11, color: '#1e3a8a' }}>
          <Info size={14} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>Evaluación automática:</strong> el sistema analiza el transcript de cada llamada y aplica la rúbrica QA v1.0 (ASR · NLU · UX · TTS · Resolución) usando un LLM. No se requiere intervención manual. Los resultados se generan en segundos por conversación y el analista puede revisarlos en el panel lateral.
          </div>
        </div>
      </div>

      {/* Panel lateral de detalle */}
      {selected && (
        <AuditDetail
          audit={selected.audit}
          conversation={selected.conversation}
          onClose={() => setSelected(null)}
          onRefreshRequested={refetchAudits}
        />
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }`}</style>
    </div>
  )
}
