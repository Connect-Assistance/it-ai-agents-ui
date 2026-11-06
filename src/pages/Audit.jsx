import { useState, useCallback, useRef, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ClipboardCheck, Plus, X, Search, Filter, ChevronDown,
  ChevronUp, AlertTriangle, CheckCircle2, XCircle, Minus,
  Star, BarChart2, TrendingUp, TrendingDown, Award, User,
  Calendar, Clock, PhoneCall, MessageSquare, Send, Bot,
  Edit2, Trash2, RotateCcw, Download, Eye, ChevronRight,
} from 'lucide-react'
import { useAgent } from '../hooks/useAgent'
import { useAuth } from '../hooks/useAuth'
import { getConversations, getAudits, createAudit, updateAudit, deleteAudit, queryAuditsAI } from '../lib/api'
import { PageLoader } from '../components/Spinner'
import Spinner from '../components/Spinner'
import { todayIn, addDays } from '../lib/tz'

// ─────────────────────────────────────────────────────────────────────────────
// RÚBRICA OFICIAL — Auditoría de Calidad Agente Conversacional de Voz v1.0
// Departamento de Adiestramiento y Calidad
// ─────────────────────────────────────────────────────────────────────────────

const BASE_URL = import.meta.env.VITE_API_BASE_URL || ''
const B = '0.5px solid var(--border)'
const shadow = '0 1px 4px rgba(0,0,0,0.07), 0 0 0 0.5px rgba(0,0,0,0.06)'

// Pesos de cada categoría (suman 100%)
const CATEGORY_WEIGHTS = {
  asr: 0.20,  // Reconocimiento de Voz
  nlu: 0.20,  // Comprensión NLU/LLM
  ux:  0.25,  // Experiencia de Usuario
  tts: 0.10,  // Síntesis de Voz
  res: 0.25,  // Resolución y Cierre
}

// Categorías con sus dimensiones (escala 1-5 continua)
const CATEGORIES = [
  {
    key: 'asr',
    label: 'Reconocimiento de Voz (ASR)',
    weight: 0.20,
    color: '#6366f1',
    dimensions: [
      { key: 'asr_ruido',    label: 'Tolerancia al Ruido',             desc: 'Transcribe correctamente aun con ruido de fondo o señal baja.' },
      { key: 'asr_endpoint', label: 'Detección de Fin de Habla',        desc: 'Detecta el fin de habla sin cortar ni demorar.' },
      { key: 'asr_bargein',  label: 'Manejo de Interrupciones (Barge-in)', desc: 'El bot calla de inmediato cuando el cliente habla.' },
      { key: 'asr_wer',      label: 'Precisión de Transcripción (WER)', desc: 'Transcripción prácticamente exacta, incluidas las palabras clave.' },
    ],
  },
  {
    key: 'nlu',
    label: 'Comprensión (NLU/LLM)',
    weight: 0.20,
    color: '#8b5cf6',
    dimensions: [
      { key: 'nlu_intencion', label: 'Detección de Intención',   desc: 'Identifica la intención correcta incluso con frases ambiguas.' },
      { key: 'nlu_entidades', label: 'Extracción de Entidades',   desc: 'Captura todos los datos (nombres, fechas, números) sin errores.' },
      { key: 'nlu_recovery',  label: 'Recuperación de Errores',   desc: 'Ante una duda, reconduce con amabilidad y claridad.' },
      { key: 'nlu_contexto',  label: 'Contexto Conversacional',   desc: 'Recuerda lo dicho antes y nunca repite preguntas.' },
    ],
  },
  {
    key: 'ux',
    label: 'Experiencia de Usuario (UX)',
    weight: 0.25,
    color: '#10b981',
    dimensions: [
      { key: 'ux_cognitiva',    label: 'Carga Cognitiva',          desc: 'Frases cortas y claras; una pregunta a la vez.' },
      { key: 'ux_frustracion',  label: 'Señales de Frustración',   desc: 'Detecta dudas o tono irritado y responde con empatía.' },
      { key: 'ux_pacing',       label: 'Pacing / Ritmo',           desc: 'Cadencia natural, sin latencias ni atropellos.' },
      { key: 'ux_callejones',   label: 'Callejones sin Salida',    desc: 'Nunca entra en bucles; siempre existe una ruta de salida.' },
    ],
  },
  {
    key: 'tts',
    label: 'Síntesis de Voz (TTS)',
    weight: 0.10,
    color: '#f59e0b',
    dimensions: [
      { key: 'tts_prosodia',    label: 'Prosodia y Tono',          desc: 'Voz cálida, expresiva y acorde con la marca.' },
      { key: 'tts_pausas',      label: 'Pausas Naturales',         desc: 'Pausas y respiraciones que facilitan la comprensión.' },
      { key: 'tts_pronunciacion',label: 'Pronunciación',           desc: 'Siglas, términos técnicos y cifras bien pronunciados.' },
    ],
  },
]

// Resolución y Cierre — Sí / No / N/A (Sí=5, No=1, N/A excluido)
const RESOLUTION_DIMS = [
  { key: 'res_contencion',  label: 'Contención Exitosa',          desc: '¿El agente resolvió completamente la consulta sin intervención humana?' },
  { key: 'res_transferencia',label: 'Transferencia Justificada',  desc: 'Si se transfirió, ¿obedeció a una regla o complejidad válida? (N/A si no hubo transferencia)' },
  { key: 'res_contexto_cti',label: 'Contexto Transferido (CTI)',  desc: '¿Se traspasó el historial al asesor para evitar re-preguntas? (N/A si no hubo transferencia)' },
  { key: 'res_backend',     label: 'Ejecución Real en Backend',   desc: '¿Se ejecutaron efectivamente las gestiones en los sistemas core?' },
]

// Umbrales
const UMBRAL_APROBADA = 3.8
const UMBRAL_BAJA     = 2.0
const NUM_BAJAS_CRITICA = 2
const NUM_NO_CRITICA    = 2
const P_SI = 5, P_NO = 1

// ── Helpers de cálculo ───────────────────────────────────────────────────────
function calcScore(scores) {
  // scores: objeto con todas las dimensiones + resolución
  let totalWeight = 0
  let weightedSum = 0

  for (const cat of CATEGORIES) {
    const vals = cat.dimensions.map(d => scores[d.key]).filter(v => v != null)
    if (!vals.length) continue
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length
    weightedSum += avg * cat.weight
    totalWeight += cat.weight
  }

  // Resolución y Cierre
  const resVals = RESOLUTION_DIMS
    .map(d => scores[d.key])
    .filter(v => v === 'Si' || v === 'No')
  if (resVals.length) {
    const resAvg = resVals.reduce((a, v) => a + (v === 'Si' ? P_SI : P_NO), 0) / resVals.length
    weightedSum += resAvg * CATEGORY_WEIGHTS.res
    totalWeight += CATEGORY_WEIGHTS.res
  }

  if (!totalWeight) return null
  return Math.round(weightedSum / totalWeight * 100) / 100
}

function calcCategoryAvg(scores, catKey) {
  const cat = CATEGORIES.find(c => c.key === catKey)
  if (!cat) return null
  const vals = cat.dimensions.map(d => scores[d.key]).filter(v => v != null)
  if (!vals.length) return null
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length * 100) / 100
}

function calcResAvg(scores) {
  const vals = RESOLUTION_DIMS.map(d => scores[d.key]).filter(v => v === 'Si' || v === 'No')
  if (!vals.length) return null
  return Math.round(vals.reduce((a, v) => a + (v === 'Si' ? P_SI : P_NO), 0) / vals.length * 100) / 100
}

function getDiagnostico(scores) {
  const score = calcScore(scores)
  if (!score) return 'Pendiente'

  const bajas = CATEGORIES.flatMap(c => c.dimensions)
    .filter(d => scores[d.key] != null && scores[d.key] <= UMBRAL_BAJA).length
  const noCount = RESOLUTION_DIMS.filter(d => scores[d.key] === 'No').length

  if (bajas >= NUM_BAJAS_CRITICA || noCount >= NUM_NO_CRITICA) return 'Crítica'
  if (score >= UMBRAL_APROBADA) return 'Aprobada'
  return 'Requiere Revisión'
}

// ── Formato visual ────────────────────────────────────────────────────────────
const fmtDate = iso => iso
  ? new Date(iso).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  : '—'

const fmtDur = s => {
  if (!s) return '—'
  const m = Math.floor(s / 60), sec = s % 60
  return m ? `${m}m ${sec}s` : `${sec}s`
}

function scoreColor(v) {
  if (v == null) return 'var(--text-muted)'
  if (v >= 4.5) return '#16a34a'
  if (v >= 3.8) return '#22c55e'
  if (v >= 3.0) return '#d97706'
  if (v >= 2.0) return '#ef4444'
  return '#dc2626'
}

function diagStyle(d) {
  if (d === 'Aprobada') return { bg: '#dcfce7', color: '#16a34a', icon: CheckCircle2 }
  if (d === 'Crítica')  return { bg: '#fee2e2', color: '#dc2626', icon: AlertTriangle }
  if (d === 'Requiere Revisión') return { bg: '#fef3c7', color: '#d97706', icon: Clock }
  return { bg: 'var(--bg-secondary)', color: 'var(--text-muted)', icon: Minus }
}

// ─────────────────────────────────────────────────────────────────────────────
// Componente: ScoreSelector — slider de 1 a 5 (enteros o medios)
// ─────────────────────────────────────────────────────────────────────────────
function ScoreSelector({ value, onChange }) {
  const pts = [1, 2, 3, 4, 5]
  return (
    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
      {pts.map(p => (
        <button key={p} onClick={() => onChange(p === value ? null : p)}
          style={{
            width: 32, height: 32, borderRadius: 6, border: B, cursor: 'pointer',
            fontWeight: 600, fontSize: 13,
            background: value === p ? (p >= 4 ? '#dcfce7' : p === 3 ? '#fef3c7' : '#fee2e2') : 'var(--bg-secondary)',
            color: value === p ? scoreColor(p) : 'var(--text-muted)',
            transition: 'all .15s',
          }}>
          {p}
        </button>
      ))}
      {value != null && (
        <button onClick={() => onChange(null)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 2 }}>
          <X size={12} />
        </button>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Componente: ResSelector — Sí / No / N/A
// ─────────────────────────────────────────────────────────────────────────────
function ResSelector({ value, onChange }) {
  const opts = [
    { v: 'Si',  label: 'Sí',  bg: '#dcfce7', color: '#16a34a' },
    { v: 'No',  label: 'No',  bg: '#fee2e2', color: '#dc2626' },
    { v: 'NA',  label: 'N/A', bg: 'var(--bg-secondary)', color: 'var(--text-muted)' },
  ]
  return (
    <div style={{ display: 'flex', gap: 4 }}>
      {opts.map(o => (
        <button key={o.v} onClick={() => onChange(o.v === value ? null : o.v)}
          style={{
            padding: '3px 10px', borderRadius: 6, border: B, cursor: 'pointer',
            fontSize: 12, fontWeight: 500,
            background: value === o.v ? o.bg : 'var(--bg-secondary)',
            color: value === o.v ? o.color : 'var(--text-muted)',
          }}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Componente: ScoreBar — barra horizontal de puntaje
// ─────────────────────────────────────────────────────────────────────────────
function ScoreBar({ value, maxVal = 5, color }) {
  const pct = value != null ? (value / maxVal) * 100 : 0
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ flex: 1, height: 6, background: 'var(--bg-secondary)', borderRadius: 99 }}>
        <div style={{ width: `${pct}%`, height: '100%', borderRadius: 99, background: color || scoreColor(value), transition: 'width .3s' }} />
      </div>
      <span style={{ fontSize: 12, fontWeight: 700, color: color || scoreColor(value), minWidth: 24, textAlign: 'right' }}>
        {value != null ? value.toFixed(1) : '—'}
      </span>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Componente: AuditModal — formulario completo de evaluación
// ─────────────────────────────────────────────────────────────────────────────
function AuditModal({ conversation, agentId, agentName, existing, onClose, onSaved }) {
  const initScores = () => {
    const all = {}
    CATEGORIES.forEach(c => c.dimensions.forEach(d => { all[d.key] = null }))
    RESOLUTION_DIMS.forEach(d => { all[d.key] = null })
    return existing ? { ...all, ...existing.scores } : all
  }

  const [scores, setScores]   = useState(initScores)
  const [meta, setMeta]       = useState({
    analista:  existing?.analista  || '',
    servicio:  existing?.servicio  || agentName || '',
    version:   existing?.version   || '',
    dispositivo: existing?.dispositivo || '',
    intencion: existing?.intencion || '',
    problemas: existing?.problemas || '',
    mejoras:   existing?.mejoras   || '',
  })
  const [saving, setSaving]   = useState(false)

  const setScore  = (key, val) => setScores(s => ({ ...s, [key]: val }))
  const setField  = (k, v)    => setMeta(m => ({ ...m, [k]: v }))

  const score     = calcScore(scores)
  const diag      = getDiagnostico(scores)
  const ds        = diagStyle(diag)
  const DiagIcon  = ds.icon

  const allDims   = CATEGORIES.flatMap(c => c.dimensions)
  const bajas     = allDims.filter(d => scores[d.key] != null && scores[d.key] <= UMBRAL_BAJA).length
  const noCierre  = RESOLUTION_DIMS.filter(d => scores[d.key] === 'No').length

  async function handleSave() {
    setSaving(true)
    try {
      const payload = {
        agent_id:        agentId,
        conversation_id: conversation?.conversation_id || null,
        conversation_at: conversation?.created_at     || null,
        scores,
        score_global: score,
        diagnostico:  diag,
        ...meta,
      }
      if (existing?.id) {
        await updateAudit(existing.id, payload)
      } else {
        await createAudit(payload)
      }
      onSaved?.()
      onClose()
    } catch (e) {
      alert('Error al guardar: ' + e.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 1000,
      background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(3px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
    }} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} style={{
        background: 'var(--bg)', borderRadius: 14, width: '100%', maxWidth: 760,
        maxHeight: '92vh', overflow: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
        display: 'flex', flexDirection: 'column',
      }}>

        {/* Header */}
        <div style={{ padding: '18px 24px', borderBottom: B, display: 'flex', alignItems: 'center', gap: 12, position: 'sticky', top: 0, background: 'var(--bg)', zIndex: 1 }}>
          <ClipboardCheck size={18} color="#6366f1" />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>Auditoría de Calidad — {agentName}</div>
            {conversation && (
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>
                {conversation.conversation_id} · {fmtDate(conversation.created_at)}
              </div>
            )}
          </div>
          {/* Score badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 24, fontWeight: 800, color: scoreColor(score), lineHeight: 1 }}>
                {score != null ? score.toFixed(2) : '—'}
              </div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>/ 5.00</div>
            </div>
            <div style={{ background: ds.bg, color: ds.color, borderRadius: 8, padding: '4px 10px', fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
              <DiagIcon size={12} /> {diag}
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 4 }}>
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 24 }}>

          {/* Metadatos */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            {[
              { k: 'analista', label: 'Analista / Auditor', placeholder: 'Nombre del analista' },
              { k: 'servicio', label: 'Servicio / Campaña',  placeholder: agentName },
              { k: 'version',  label: 'Versión del Bot',     placeholder: 'ej. v2.3.1' },
              { k: 'intencion', label: 'Intención Esperada',  placeholder: 'ej. Solicitar fumigación' },
              { k: 'dispositivo', label: 'Dispositivo / Entorno', placeholder: 'ej. Móvil, calle' },
            ].map(f => (
              <div key={f.k}>
                <label style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{f.label}</label>
                <input value={meta[f.k]} onChange={e => setField(f.k, e.target.value)} placeholder={f.placeholder}
                  style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: B, background: 'var(--bg-secondary)', color: 'var(--text)', fontSize: 12, marginTop: 3 }} />
              </div>
            ))}
          </div>

          {/* Alerta dimensiones bajas */}
          {(bajas >= NUM_BAJAS_CRITICA || noCierre >= NUM_NO_CRITICA) && (
            <div style={{ background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: 8, padding: '10px 14px', display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, color: '#dc2626' }}>
              <AlertTriangle size={14} />
              <span>Diagnóstico <strong>Crítica</strong> — {bajas >= NUM_BAJAS_CRITICA ? `${bajas} dimensiones ≤ ${UMBRAL_BAJA}` : ''}{bajas >= NUM_BAJAS_CRITICA && noCierre >= NUM_NO_CRITICA ? ' · ' : ''}{noCierre >= NUM_NO_CRITICA ? `${noCierre} cierres "No"` : ''}. Documenta evidencia en Observaciones.</span>
            </div>
          )}

          {/* Resumen por categoría */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
            {CATEGORIES.map(cat => {
              const avg = calcCategoryAvg(scores, cat.key)
              return (
                <div key={cat.key} style={{ background: 'var(--bg-secondary)', borderRadius: 8, padding: '10px 12px', border: B }}>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>{cat.label.split(' ')[0]}</div>
                  <ScoreBar value={avg} color={cat.color} />
                </div>
              )
            })}
            <div style={{ background: 'var(--bg-secondary)', borderRadius: 8, padding: '10px 12px', border: B }}>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>Resolución</div>
              <ScoreBar value={calcResAvg(scores)} color="#f59e0b" />
            </div>
          </div>

          {/* Categorías 1-5 */}
          {CATEGORIES.map(cat => (
            <div key={cat.key} style={{ border: B, borderLeft: `3px solid ${cat.color}`, borderRadius: 8, overflow: 'hidden' }}>
              <div style={{ padding: '10px 14px', background: 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <span style={{ fontSize: 12, fontWeight: 600, color: cat.color }}>{cat.label}</span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 8 }}>Peso: {(cat.weight * 100).toFixed(0)}%</span>
                </div>
                <div style={{ fontSize: 13, fontWeight: 700, color: scoreColor(calcCategoryAvg(scores, cat.key)) }}>
                  {calcCategoryAvg(scores, cat.key) != null ? calcCategoryAvg(scores, cat.key).toFixed(1) : '—'} / 5
                </div>
              </div>
              <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {cat.dimensions.map(dim => (
                  <div key={dim.key} style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 12, fontWeight: 500, color: scores[dim.key] != null && scores[dim.key] <= UMBRAL_BAJA ? '#dc2626' : 'var(--text)' }}>
                        {dim.label}
                        {scores[dim.key] != null && scores[dim.key] <= UMBRAL_BAJA && (
                          <span style={{ marginLeft: 5, fontSize: 10, color: '#dc2626' }}>⚠ Baja</span>
                        )}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{dim.desc}</div>
                    </div>
                    <ScoreSelector value={scores[dim.key]} onChange={v => setScore(dim.key, v)} />
                  </div>
                ))}
              </div>
            </div>
          ))}

          {/* Resolución y Cierre */}
          <div style={{ border: B, borderLeft: '3px solid #f59e0b', borderRadius: 8, overflow: 'hidden' }}>
            <div style={{ padding: '10px 14px', background: 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <span style={{ fontSize: 12, fontWeight: 600, color: '#d97706' }}>Resolución y Cierre</span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 8 }}>Peso: 25% · Sí=5 / No=1 / N/A excluido</span>
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: scoreColor(calcResAvg(scores)) }}>
                {calcResAvg(scores) != null ? calcResAvg(scores).toFixed(1) : '—'} / 5
              </div>
            </div>
            <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {RESOLUTION_DIMS.map(dim => (
                <div key={dim.key} style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 12, fontWeight: 500 }}>{dim.label}</div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{dim.desc}</div>
                  </div>
                  <ResSelector value={scores[dim.key]} onChange={v => setScore(dim.key, v)} />
                </div>
              ))}
            </div>
          </div>

          {/* Notas finales */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {[
              { k: 'problemas', label: 'Problemas Críticos Identificados', placeholder: 'Incidencias graves, fallos técnicos, alucinaciones...' },
              { k: 'mejoras',   label: 'Mejoras Sugeridas para el Diseño', placeholder: 'Propuestas para prompts, diseño de diálogo, ajustes acústicos...' },
            ].map(f => (
              <div key={f.k}>
                <label style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{f.label}</label>
                <textarea value={meta[f.k]} onChange={e => setField(f.k, e.target.value)} placeholder={f.placeholder} rows={3}
                  style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: diag === 'Crítica' && !meta[f.k] && f.k === 'problemas' ? '1px solid #fca5a5' : B, background: 'var(--bg-secondary)', color: 'var(--text)', fontSize: 12, resize: 'vertical', marginTop: 3, fontFamily: 'inherit' }} />
              </div>
            ))}
          </div>

          {/* Footer */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 4, borderTop: B }}>
            <button onClick={onClose} style={{ padding: '8px 18px', borderRadius: 7, border: B, background: 'none', cursor: 'pointer', fontSize: 13, color: 'var(--text)' }}>Cancelar</button>
            <button onClick={handleSave} disabled={saving} style={{
              padding: '8px 20px', borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600,
              background: '#6366f1', color: '#fff', display: 'flex', alignItems: 'center', gap: 6,
              opacity: saving ? 0.7 : 1,
            }}>
              {saving && <Spinner size={12} />}
              {existing ? 'Actualizar auditoría' : 'Guardar auditoría'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Componente: QueryChat — consultas en lenguaje natural
// ─────────────────────────────────────────────────────────────────────────────
function QueryChat({ agentId, audits }) {
  const [messages, setMessages] = useState([
    { role: 'assistant', text: '¡Hola! Puedo analizar las auditorías de este agente. Pregúntame cualquier cosa, por ejemplo: "¿Cuál es la categoría con peor puntaje?", "¿Cuántas llamadas fueron críticas este mes?", "¿Qué mejoras se han sugerido?"' },
  ])
  const [input, setInput]   = useState('')
  const [loading, setLoading] = useState(false)
  const bottomRef = useRef(null)

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  async function sendMessage() {
    if (!input.trim() || loading) return
    const q = input.trim()
    setInput('')
    setMessages(m => [...m, { role: 'user', text: q }])
    setLoading(true)
    try {
      // Si hay backend: const res = await queryAuditsAI(agentId, q)
      // Sin backend: análisis local basado en los audits disponibles
      const ans = analyzeLocally(q, audits)
      setMessages(m => [...m, { role: 'assistant', text: ans }])
    } catch (e) {
      setMessages(m => [...m, { role: 'assistant', text: 'Error al procesar la consulta: ' + e.message }])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 320 }}>
      <div style={{ flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 12, padding: '14px 16px' }}>
        {messages.map((m, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', flexDirection: m.role === 'user' ? 'row-reverse' : 'row' }}>
            <div style={{ width: 28, height: 28, borderRadius: '50%', background: m.role === 'user' ? '#6366f1' : 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              {m.role === 'user' ? <User size={13} color="#fff" /> : <Bot size={13} color="#6366f1" />}
            </div>
            <div style={{
              maxWidth: '80%', background: m.role === 'user' ? '#6366f1' : 'var(--bg-secondary)',
              color: m.role === 'user' ? '#fff' : 'var(--text)', padding: '9px 13px', borderRadius: m.role === 'user' ? '12px 2px 12px 12px' : '2px 12px 12px 12px',
              fontSize: 13, lineHeight: 1.5, whiteSpace: 'pre-wrap',
            }}>
              {m.text}
            </div>
          </div>
        ))}
        {loading && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Bot size={13} color="#6366f1" />
            </div>
            <div style={{ background: 'var(--bg-secondary)', padding: '9px 13px', borderRadius: '2px 12px 12px 12px', fontSize: 13 }}>
              <Spinner size={14} />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>
      <div style={{ padding: '10px 16px', borderTop: B, display: 'flex', gap: 8 }}>
        <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && sendMessage()}
          placeholder="Escribe tu consulta sobre las auditorías..."
          style={{ flex: 1, padding: '8px 12px', borderRadius: 8, border: B, background: 'var(--bg-secondary)', color: 'var(--text)', fontSize: 13 }} />
        <button onClick={sendMessage} disabled={loading || !input.trim()}
          style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: '#6366f1', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, opacity: loading || !input.trim() ? 0.5 : 1 }}>
          <Send size={14} />
        </button>
      </div>
    </div>
  )
}

// Análisis local sin backend (funciona con datos ya cargados)
function analyzeLocally(prompt, audits) {
  if (!audits?.length) return 'No hay auditorías registradas para este agente todavía.'
  const q = prompt.toLowerCase()

  // Score global
  if (q.includes('promedio') || q.includes('score') || q.includes('puntaje') || q.includes('calificaci')) {
    const vals = audits.filter(a => a.score_global != null).map(a => a.score_global)
    const avg  = vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2) : '—'
    const max  = vals.length ? Math.max(...vals).toFixed(2) : '—'
    const min  = vals.length ? Math.min(...vals).toFixed(2) : '—'
    return `📊 Puntajes globales (${vals.length} auditorías):\n• Promedio: ${avg} / 5.00\n• Máximo: ${max}\n• Mínimo: ${min}\n• Umbral de aprobación: ${UMBRAL_APROBADA}`
  }

  // Diagnósticos
  if (q.includes('crítica') || q.includes('critica') || q.includes('aprobada') || q.includes('diagnos')) {
    const counts = audits.reduce((acc, a) => { acc[a.diagnostico] = (acc[a.diagnostico] || 0) + 1; return acc }, {})
    return `📋 Diagnósticos:\n${Object.entries(counts).map(([d, c]) => `• ${d}: ${c} llamada(s) (${((c/audits.length)*100).toFixed(0)}%)`).join('\n')}`
  }

  // Categoría más baja
  if (q.includes('peor') || q.includes('débil') || q.includes('bajo') || q.includes('problema')) {
    const catAvgs = CATEGORIES.map(cat => {
      const vals = audits.flatMap(a => cat.dimensions.map(d => a.scores?.[d.key]).filter(v => v != null))
      return { label: cat.label, avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null }
    }).filter(c => c.avg != null).sort((a, b) => a.avg - b.avg)
    if (!catAvgs.length) return 'No hay suficientes datos para calcular el promedio por categoría.'
    return `⚠️ Categorías ordenadas de peor a mejor:\n${catAvgs.map((c, i) => `${i+1}. ${c.label}: ${c.avg.toFixed(2)} / 5`).join('\n')}`
  }

  // Categoría mejor
  if (q.includes('mejor') || q.includes('fuerte') || q.includes('alto')) {
    const catAvgs = CATEGORIES.map(cat => {
      const vals = audits.flatMap(a => cat.dimensions.map(d => a.scores?.[d.key]).filter(v => v != null))
      return { label: cat.label, avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null }
    }).filter(c => c.avg != null).sort((a, b) => b.avg - a.avg)
    if (!catAvgs.length) return 'No hay suficientes datos.'
    return `✅ Categorías ordenadas de mejor a peor:\n${catAvgs.map((c, i) => `${i+1}. ${c.label}: ${c.avg.toFixed(2)} / 5`).join('\n')}`
  }

  // Mejoras sugeridas
  if (q.includes('mejora') || q.includes('suger') || q.includes('recomend')) {
    const mejoras = audits.filter(a => a.mejoras).map(a => `• ${a.mejoras}`)
    if (!mejoras.length) return 'No hay mejoras sugeridas registradas en las auditorías.'
    return `💡 Mejoras sugeridas:\n${mejoras.join('\n')}`
  }

  // Problemas críticos
  if (q.includes('problema') || q.includes('fallo') || q.includes('error') || q.includes('alucinac')) {
    const problemas = audits.filter(a => a.problemas).map(a => `• ${a.problemas}`)
    if (!problemas.length) return 'No hay problemas críticos registrados en las auditorías.'
    return `🚨 Problemas críticos identificados:\n${problemas.join('\n')}`
  }

  // Contención / transferencias
  if (q.includes('contenci') || q.includes('transfer') || q.includes('resolvi') || q.includes('resoluci')) {
    const total = audits.filter(a => a.scores?.res_contencion != null).length
    const exito = audits.filter(a => a.scores?.res_contencion === 'Si').length
    const noExito = audits.filter(a => a.scores?.res_contencion === 'No').length
    if (!total) return 'No hay datos de contención registrados.'
    return `📞 Contención exitosa:\n• Resuelto por el bot: ${exito} (${((exito/total)*100).toFixed(0)}%)\n• Requirió transferencia: ${noExito} (${((noExito/total)*100).toFixed(0)}%)\n• Total evaluadas: ${total}`
  }

  // Total auditorías
  if (q.includes('cuántas') || q.includes('total') || q.includes('cuantas') || q.includes('número')) {
    return `📂 Total de auditorías registradas: ${audits.length}\n• Con diagnóstico completo: ${audits.filter(a => a.diagnostico && a.diagnostico !== 'Pendiente').length}\n• Período: ${audits.length ? fmtDate(audits[audits.length-1]?.created_at) + ' → ' + fmtDate(audits[0]?.created_at) : 'N/A'}`
  }

  return `Encontré ${audits.length} auditoría(s) para este agente. Puedes preguntarme sobre:\n• Puntajes promedio por categoría\n• Diagnósticos (Aprobadas, Críticas, etc.)\n• Categoría con peor o mejor desempeño\n• Problemas críticos o mejoras sugeridas\n• Tasa de contención / resolución`
}

// ─────────────────────────────────────────────────────────────────────────────
// Componente principal: Audit
// ─────────────────────────────────────────────────────────────────────────────
const PAGE_SIZE = 15
const PRESETS   = [
  { label: 'Hoy',     days: 0  },
  { label: '7 días',  days: 6  },
  { label: '30 días', days: 29 },
  { label: 'Todo',    days: 365 },
]

export default function Audit() {
  const { selectedAgent } = useAgent()
  const { access }         = useAuth()

  const agentId   = selectedAgent?.id
  const agentName = selectedAgent?.name || 'Agente'

  // ── Filtros ────────────────────────────────────────────────────────────────
  const [preset,    setPreset]    = useState(1) // 7 días
  const [diagFilt,  setDiagFilt]  = useState('Todos')
  const [search,    setSearch]    = useState('')
  const [page,      setPage]      = useState(1)
  const [modal,     setModal]     = useState(null) // { conversation?, existing? }
  const [tab,       setTab]       = useState('lista') // lista | chat
  const [expanding, setExpanding] = useState(null)

  const qc = useQueryClient()

  // Fechas
  const today = todayIn(selectedAgent?.tz)
  const from  = addDays(today, -PRESETS[preset].days)

  // Cargar conversaciones del agente para hacer nuevas auditorías
  const { data: convsData, isLoading: loadingConvs } = useQuery({
    queryKey: ['conversations', agentId, from, today],
    queryFn:  () => getConversations({ agent_id: agentId, from, to: today, limit: 200 }),
    enabled:  !!agentId,
  })

  // Cargar auditorías
  const { data: auditsData, isLoading: loadingAudits, refetch: refetchAudits } = useQuery({
    queryKey: ['audits', agentId, from, today],
    queryFn:  () => getAudits(agentId, { from, to: today }),
    enabled:  !!agentId,
    // Si el backend no existe aún, retorna lista vacía
    retry: false,
    onError: () => {},
  })

  const audits = Array.isArray(auditsData) ? auditsData : (auditsData?.audits || [])
  const convs  = Array.isArray(convsData)  ? convsData  : (convsData?.conversations || [])

  // IDs ya auditadas
  const auditedIds = new Set(audits.map(a => a.conversation_id).filter(Boolean))

  // Merge conversaciones + auditorías
  const rows = convs.map(c => ({
    ...c,
    audit: audits.find(a => a.conversation_id === c.conversation_id) || null,
  }))

  // Filtros
  const filtered = rows.filter(r => {
    if (diagFilt !== 'Todos' && r.audit?.diagnostico !== diagFilt) return false
    if (search) {
      const s = search.toLowerCase()
      if (!r.conversation_id?.toLowerCase().includes(s) && !r.audit?.analista?.toLowerCase().includes(s)) return false
    }
    return true
  })

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const pageRows   = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  // Métricas del scorecard
  const auditedOnly  = audits.filter(a => a.score_global != null)
  const avgScore     = auditedOnly.length ? auditedOnly.reduce((a, b) => a + b.score_global, 0) / auditedOnly.length : null

  const catAvgs = CATEGORIES.map(cat => {
    const vals = audits.flatMap(a => cat.dimensions.map(d => a.scores?.[d.key]).filter(v => v != null))
    return { ...cat, avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null }
  })

  const worstCat = catAvgs.filter(c => c.avg != null).sort((a, b) => a.avg - b.avg)[0]
  const bestCat  = catAvgs.filter(c => c.avg != null).sort((a, b) => b.avg - a.avg)[0]

  const diagCounts = audits.reduce((acc, a) => {
    if (a.diagnostico) acc[a.diagnostico] = (acc[a.diagnostico] || 0) + 1
    return acc
  }, {})

  if (!agentId) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh', flexDirection: 'column', gap: 12, color: 'var(--text-muted)' }}>
        <ClipboardCheck size={40} strokeWidth={1.3} />
        <p>Selecciona un agente para ver su auditoría de calidad.</p>
      </div>
    )
  }

  return (
    <div style={{ padding: '24px 28px', maxWidth: 1100, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* ── Header ── */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <ClipboardCheck size={18} color="#6366f1" /> Auditoría de Agentes
          </h2>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '3px 0 0' }}>
            Evaluación de calidad · Rúbrica ASR / NLU / UX / TTS / Resolución
          </p>
        </div>
        <button onClick={() => setModal({ conversation: null })}
          style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 8, border: 'none', background: '#6366f1', color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
          <Plus size={15} /> Nueva auditoría
        </button>
      </div>

      {/* ── Scorecard ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
        {[
          { label: 'Auditadas', value: audits.length, sub: `de ${convs.length} convs`, icon: ClipboardCheck, color: '#6366f1' },
          { label: 'Score Global', value: avgScore != null ? avgScore.toFixed(2) : '—', sub: `/ ${(5).toFixed(2)} · umbral ${UMBRAL_APROBADA}`, icon: Star, color: avgScore != null ? scoreColor(avgScore) : 'var(--text-muted)' },
          { label: 'Punto Débil', value: worstCat?.avg != null ? worstCat.avg.toFixed(1) : '—', sub: worstCat?.label?.split(' ')[0] || '—', icon: TrendingDown, color: '#ef4444' },
          { label: 'Punto Fuerte', value: bestCat?.avg != null ? bestCat.avg.toFixed(1) : '—', sub: bestCat?.label?.split(' ')[0] || '—', icon: TrendingUp, color: '#16a34a' },
        ].map(c => {
          const Icon = c.icon
          return (
            <div key={c.label} style={{ background: 'var(--bg)', border: B, borderRadius: 10, padding: '14px 16px', boxShadow: shadow }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 8 }}>
                <Icon size={14} color={c.color} />
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{c.label}</span>
              </div>
              <div style={{ fontSize: 24, fontWeight: 800, color: c.color, lineHeight: 1 }}>{c.value}</div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3 }}>{c.sub}</div>
            </div>
          )
        })}
      </div>

      {/* ── Matriz de calidad (si hay datos) ── */}
      {audits.length > 0 && (
        <div style={{ background: 'var(--bg)', border: B, borderRadius: 10, padding: 18, boxShadow: shadow }}>
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 14, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>Matriz de Calidad por Categoría</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[...catAvgs, { key: 'res', label: 'Resolución y Cierre', color: '#f59e0b', weight: 0.25, avg: (() => { const vals = audits.flatMap(a => RESOLUTION_DIMS.map(d => a.scores?.[d.key]).filter(v => v === 'Si' || v === 'No')); return vals.length ? vals.reduce((a, v) => a + (v === 'Si' ? P_SI : P_NO), 0) / vals.length : null })() }].map(cat => (
              <div key={cat.key} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 180, fontSize: 11, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {cat.label.replace('Reconocimiento de Voz (ASR)', 'ASR').replace('Comprensión (NLU/LLM)', 'NLU/LLM').replace('Experiencia de Usuario (UX)', 'UX').replace('Síntesis de Voz (TTS)', 'TTS')}
                </div>
                <div style={{ flex: 1 }}>
                  <ScoreBar value={cat.avg} color={cat.color} />
                </div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', width: 30 }}>{(cat.weight * 100).toFixed(0)}%</div>
              </div>
            ))}
          </div>
          {/* Diagnósticos */}
          <div style={{ display: 'flex', gap: 10, marginTop: 16, paddingTop: 14, borderTop: B, flexWrap: 'wrap' }}>
            {Object.entries(diagCounts).map(([d, c]) => {
              const ds = diagStyle(d)
              const DsIcon = ds.icon
              return (
                <div key={d} style={{ display: 'flex', alignItems: 'center', gap: 5, background: ds.bg, borderRadius: 20, padding: '4px 12px' }}>
                  <DsIcon size={11} color={ds.color} />
                  <span style={{ fontSize: 11, fontWeight: 600, color: ds.color }}>{d}: {c}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Tabs: Lista | Consultas ── */}
      <div style={{ background: 'var(--bg)', border: B, borderRadius: 10, boxShadow: shadow, overflow: 'hidden' }}>
        <div style={{ display: 'flex', borderBottom: B }}>
          {[
            { k: 'lista', label: 'Conversaciones', icon: PhoneCall },
            { k: 'chat',  label: 'Consultas por prompt', icon: MessageSquare },
          ].map(t => {
            const Icon = t.icon
            return (
              <button key={t.k} onClick={() => setTab(t.k)} style={{
                display: 'flex', alignItems: 'center', gap: 6, padding: '11px 18px',
                border: 'none', background: 'none', cursor: 'pointer', fontSize: 13,
                fontWeight: tab === t.k ? 600 : 400,
                color: tab === t.k ? '#6366f1' : 'var(--text-muted)',
                borderBottom: tab === t.k ? '2px solid #6366f1' : '2px solid transparent',
                marginBottom: -1,
              }}>
                <Icon size={13} /> {t.label}
              </button>
            )
          })}

          {/* Filtros en la misma barra */}
          {tab === 'lista' && (
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center', padding: '0 14px' }}>
              <div style={{ display: 'flex', gap: 4 }}>
                {PRESETS.map((p, i) => (
                  <button key={i} onClick={() => { setPreset(i); setPage(1) }}
                    style={{ padding: '4px 10px', borderRadius: 6, border: B, background: preset === i ? '#6366f1' : 'none', color: preset === i ? '#fff' : 'var(--text)', cursor: 'pointer', fontSize: 11, fontWeight: preset === i ? 600 : 400 }}>
                    {p.label}
                  </button>
                ))}
              </div>
              <select value={diagFilt} onChange={e => { setDiagFilt(e.target.value); setPage(1) }}
                style={{ padding: '4px 8px', borderRadius: 6, border: B, background: 'var(--bg-secondary)', color: 'var(--text)', fontSize: 11, cursor: 'pointer' }}>
                <option>Todos</option>
                {['Aprobada', 'Requiere Revisión', 'Crítica', 'Pendiente'].map(d => <option key={d}>{d}</option>)}
              </select>
              <div style={{ position: 'relative' }}>
                <Search size={12} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} placeholder="Buscar..."
                  style={{ paddingLeft: 26, paddingRight: 10, paddingTop: 4, paddingBottom: 4, borderRadius: 6, border: B, background: 'var(--bg-secondary)', color: 'var(--text)', fontSize: 11 }} />
              </div>
            </div>
          )}
        </div>

        {/* Tab: Lista */}
        {tab === 'lista' && (
          loadingConvs ? <div style={{ padding: 40, textAlign: 'center' }}><PageLoader /></div> : (
            <>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: B, background: 'var(--bg-secondary)' }}>
                    {['Conversación', 'Fecha', 'Duración', 'ASR', 'NLU', 'UX', 'TTS', 'Resolución', 'Score', 'Diagnóstico', ''].map(h => (
                      <th key={h} style={{ padding: '9px 12px', textAlign: 'left', fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pageRows.length === 0 && (
                    <tr><td colSpan={11} style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
                      No hay conversaciones en este período
                    </td></tr>
                  )}
                  {pageRows.map(row => {
                    const a = row.audit
                    const ds = a ? diagStyle(a.diagnostico || 'Pendiente') : null
                    const DsIcon = ds?.icon
                    return (
                      <tr key={row.conversation_id} style={{ borderBottom: B, transition: 'background .1s' }}
                        onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-secondary)'}
                        onMouseLeave={e => e.currentTarget.style.background = ''}>
                        <td style={{ padding: '9px 12px', fontFamily: 'monospace', fontSize: 11, color: 'var(--text-muted)' }}>
                          {row.conversation_id?.slice(0, 12)}…
                        </td>
                        <td style={{ padding: '9px 12px', whiteSpace: 'nowrap' }}>{fmtDate(row.created_at)}</td>
                        <td style={{ padding: '9px 12px' }}>{fmtDur(row.call_duration_secs)}</td>
                        {['asr', 'nlu', 'ux', 'tts'].map(cat => {
                          const val = a ? calcCategoryAvg(a.scores || {}, cat) : null
                          return (
                            <td key={cat} style={{ padding: '9px 12px' }}>
                              <span style={{ fontSize: 11, fontWeight: 600, color: val != null ? scoreColor(val) : 'var(--text-muted)' }}>
                                {val != null ? val.toFixed(1) : '—'}
                              </span>
                            </td>
                          )
                        })}
                        <td style={{ padding: '9px 12px' }}>
                          <span style={{ fontSize: 11, fontWeight: 600, color: a?.scores ? scoreColor(calcResAvg(a.scores)) : 'var(--text-muted)' }}>
                            {a?.scores ? (calcResAvg(a.scores) != null ? calcResAvg(a.scores).toFixed(1) : '—') : '—'}
                          </span>
                        </td>
                        <td style={{ padding: '9px 12px' }}>
                          <span style={{ fontSize: 13, fontWeight: 800, color: a?.score_global != null ? scoreColor(a.score_global) : 'var(--text-muted)' }}>
                            {a?.score_global != null ? a.score_global.toFixed(2) : '—'}
                          </span>
                        </td>
                        <td style={{ padding: '9px 12px' }}>
                          {a ? (
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: ds.bg, color: ds.color, borderRadius: 20, padding: '2px 8px', fontSize: 10, fontWeight: 600 }}>
                              <DsIcon size={9} /> {a.diagnostico || 'Pendiente'}
                            </div>
                          ) : (
                            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>Sin auditar</span>
                          )}
                        </td>
                        <td style={{ padding: '9px 10px' }}>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button onClick={() => setModal({ conversation: row, existing: a })}
                              style={{ padding: '4px 8px', borderRadius: 5, border: B, background: a ? 'none' : '#ede9fe', color: a ? 'var(--text-muted)' : '#6366f1', cursor: 'pointer', fontSize: 10, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 3 }}>
                              {a ? <><Edit2 size={10} /> Editar</> : <><Plus size={10} /> Auditar</>}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>

              {/* Paginación */}
              {totalPages > 1 && (
                <div style={{ padding: '10px 16px', borderTop: B, display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
                  <span style={{ color: 'var(--text-muted)' }}>{filtered.length} conversaciones · Página {page} de {totalPages}</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button disabled={page === 1} onClick={() => setPage(p => p - 1)}
                      style={{ padding: '4px 10px', borderRadius: 6, border: B, background: 'none', cursor: page === 1 ? 'default' : 'pointer', opacity: page === 1 ? 0.4 : 1 }}>←</button>
                    <button disabled={page === totalPages} onClick={() => setPage(p => p + 1)}
                      style={{ padding: '4px 10px', borderRadius: 6, border: B, background: 'none', cursor: page === totalPages ? 'default' : 'pointer', opacity: page === totalPages ? 0.4 : 1 }}>→</button>
                  </div>
                </div>
              )}
            </>
          )
        )}

        {/* Tab: Consultas */}
        {tab === 'chat' && (
          <QueryChat agentId={agentId} audits={audits} />
        )}
      </div>

      {/* ── Modal de auditoría ── */}
      {modal && (
        <AuditModal
          conversation={modal.conversation}
          agentId={agentId}
          agentName={agentName}
          existing={modal.existing}
          onClose={() => setModal(null)}
          onSaved={() => { qc.invalidateQueries(['audits']); refetchAudits() }}
        />
      )}
    </div>
  )
}
