import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Lightbulb, Sparkles, CheckCircle2, CircleDashed, XCircle, Clock, ChevronDown, ChevronUp, AlertTriangle, Wrench, MessageSquareText, Gauge, Activity } from 'lucide-react'
import { useAgent } from '../hooks/useAgent'
import { useAuth } from '../hooks/useAuth'
import { listInsights, updateInsight, runInsightsNow } from '../lib/api'
import { PageLoader } from '../components/Spinner'
import SectionLoader from '../components/SectionLoader'
import Spinner from '../components/Spinner'

// ─────────────────────────────────────────────────────────────────────────────
// Insights de IA — acumulado de hallazgos y recomendaciones sobre la experiencia
// del usuario y las métricas del agente. Cada insight se puede marcar como
// "en acción", "resuelto" o "descartado", con una nota.
// ─────────────────────────────────────────────────────────────────────────────

const STATUS = {
  nuevo:      { label: 'Nuevo',      color: '#2563eb', icon: CircleDashed },
  en_accion:  { label: 'En acción',  color: '#d97706', icon: Clock },
  resuelto:   { label: 'Resuelto',   color: '#16a34a', icon: CheckCircle2 },
  descartado: { label: 'Descartado', color: '#9ca3af', icon: XCircle },
}
const SEVERITY = { alta: '#dc2626', media: '#d97706', baja: '#6b7280' }
const CATEGORY = {
  experiencia:  { label: 'Experiencia',  icon: MessageSquareText },
  prompt:       { label: 'Prompt',       icon: Sparkles },
  herramientas: { label: 'Herramientas', icon: Wrench },
  operacion:    { label: 'Operación',    icon: Activity },
  metricas:     { label: 'Métricas',     icon: Gauge },
}
const B = '0.5px solid var(--border)'
const cardShadow = '0 1px 4px rgba(0,0,0,0.07), 0 0 0 0.5px rgba(0,0,0,0.06)'

const fmtDate = (iso) => iso ? new Date(iso).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'
const relTime = (iso) => {
  if (!iso) return '—'
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (m < 60) return `hace ${m} min`
  const h = Math.round(m / 60); if (h < 48) return `hace ${h} h`
  return `hace ${Math.round(h / 24)} días`
}

function Chip({ active, color, children, onClick }) {
  return (
    <button onClick={onClick} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 500, padding: '4px 10px', borderRadius: 999, border: B,
      background: active ? (color || 'var(--text-primary)') : 'var(--surface-2)', color: active ? '#fff' : 'var(--text-secondary)', cursor: 'pointer' }}>
      {children}
    </button>
  )
}

function InsightCard({ item, onChange, saving }) {
  const [open, setOpen] = useState(item.status === 'nuevo')
  const [note, setNote] = useState(item.action_note || '')
  const st = STATUS[item.status] || STATUS.nuevo
  const cat = CATEGORY[item.category] || CATEGORY.operacion
  const CatIcon = cat.icon
  const StIcon = st.icon
  const sev = SEVERITY[item.severity] || SEVERITY.media
  const act = (status) => onChange(item.id, { status, action_note: note })

  return (
    <div style={{ background: 'var(--surface-2)', borderRadius: 10, boxShadow: cardShadow, position: 'relative', overflow: 'hidden', opacity: item.status === 'descartado' ? 0.65 : 1 }}>
      <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, background: sev }} title={`Severidad ${item.severity}`} />
      <div style={{ padding: '12px 14px 12px 18px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
                <CatIcon size={12} /> {cat.label}
              </span>
              <span style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: sev }}>{item.severity}</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 600, color: st.color }}><StIcon size={12} /> {st.label}</span>
              {item.times_seen > 1 && <span style={{ fontSize: 10, color: 'var(--text-muted)' }} title="Veces que el análisis volvió a detectar este tema">· visto {item.times_seen} veces</span>}
            </div>
            <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', margin: 0, lineHeight: 1.3 }}>{item.title}</h3>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6, lineHeight: 1.5 }}>{item.finding}</p>
          </div>
          <button onClick={() => setOpen(o => !o)} aria-label={open ? 'Contraer' : 'Expandir'}
            style={{ border: B, borderRadius: 8, background: 'var(--surface-1)', color: 'var(--text-secondary)', width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
            {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>

        {open && (
          <div style={{ marginTop: 10, display: 'grid', gap: 10 }}>
            <div style={{ background: 'var(--surface-1)', borderRadius: 8, padding: '10px 12px' }}>
              <p style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 4 }}>Recomendación</p>
              <p style={{ fontSize: 12.5, color: 'var(--text-primary)', lineHeight: 1.5 }}>{item.recommendation}</p>
            </div>
            {Array.isArray(item.evidence) && item.evidence.length > 0 && (
              <div>
                <p style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 4 }}>Evidencia</p>
                <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {item.evidence.map((e, i) => <li key={i}>{String(e)}</li>)}
                </ul>
              </div>
            )}
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 11, color: 'var(--text-muted)' }}>
              <span>Detectado {fmtDate(item.first_seen_at)}</span>
              <span>Última vez {relTime(item.last_seen_at)}</span>
              {item.confidence != null && <span>Confianza {Math.round(Number(item.confidence) * 100)}%</span>}
              {item.evidence_conversation_ids?.length > 0 && <span>{item.evidence_conversation_ids.length} llamada{item.evidence_conversation_ids.length === 1 ? '' : 's'} de soporte</span>}
            </div>

            <div style={{ borderTop: B, paddingTop: 10 }}>
              <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} placeholder="Nota de la acción tomada (opcional)"
                style={{ width: '100%', fontSize: 12, padding: '8px 10px', border: B, borderRadius: 8, background: 'var(--surface-1)', color: 'var(--text-primary)', resize: 'vertical', boxSizing: 'border-box' }} />
              {item.acted_by && <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>Último cambio: {item.acted_by} · {fmtDate(item.acted_at)}</p>}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                {item.status !== 'en_accion' && <ActionBtn color={STATUS.en_accion.color} onClick={() => act('en_accion')} disabled={saving}>Marcar en acción</ActionBtn>}
                {item.status !== 'resuelto' && <ActionBtn color={STATUS.resuelto.color} onClick={() => act('resuelto')} disabled={saving}>Resuelto</ActionBtn>}
                {item.status !== 'descartado' && <ActionBtn color={STATUS.descartado.color} onClick={() => act('descartado')} disabled={saving}>Descartar</ActionBtn>}
                {item.status !== 'nuevo' && <ActionBtn onClick={() => act('nuevo')} disabled={saving}>Reabrir</ActionBtn>}
                {note !== (item.action_note || '') && <ActionBtn onClick={() => onChange(item.id, { action_note: note })} disabled={saving}>Guardar nota</ActionBtn>}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function ActionBtn({ color, children, ...rest }) {
  return (
    <button {...rest} style={{ fontSize: 11, fontWeight: 500, padding: '6px 10px', borderRadius: 7, border: B, cursor: rest.disabled ? 'default' : 'pointer',
      background: color ? color : 'var(--surface-1)', color: color ? '#fff' : 'var(--text-primary)', opacity: rest.disabled ? 0.6 : 1 }}>{children}</button>
  )
}

export default function Insights() {
  const { selectedAgent } = useAgent()
  const { user } = useAuth()
  const qc = useQueryClient()
  const [statusFilter, setStatusFilter] = useState('abiertos')   // abiertos | nuevo | en_accion | resuelto | descartado | todos
  const [category, setCategory] = useState('')
  const [runMsg, setRunMsg] = useState(null)

  const enabled = !!selectedAgent?.insights

  const statusParam = statusFilter === 'abiertos' ? 'nuevo,en_accion' : statusFilter === 'todos' ? '' : statusFilter
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['insights', selectedAgent.id, statusParam, category],
    queryFn: () => listInsights(selectedAgent.id, { status: statusParam, category }),
    placeholderData: (prev) => prev,
    enabled,
  })

  const update = useMutation({
    mutationFn: ({ id, body }) => updateInsight(id, { ...body, acted_by: user?.email || user?.displayName || 'panel' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['insights', selectedAgent.id] }),
  })
  const run = useMutation({
    mutationFn: () => runInsightsNow(selectedAgent.id, 12),
    onSuccess: (r) => { setRunMsg(r.status === 'skipped' ? 'Sin llamadas en las últimas 12 horas.' : `Análisis listo: ${r.insights_new} nuevo${r.insights_new === 1 ? '' : 's'}, ${r.insights_seen} ya conocido${r.insights_seen === 1 ? '' : 's'} (${r.calls} llamadas).`); qc.invalidateQueries({ queryKey: ['insights', selectedAgent.id] }) },
    onError: (e) => setRunMsg(`No se pudo analizar: ${e.message}`),
  })

  if (!enabled) return <Navigate to="/" replace />

  const lastRun = data?.runs?.[0]
  const counts = data?.counts || {}
  const items = data?.insights || []
  const grouped = items

  return (
    <div className="page-pad" style={{ padding: '1.5rem 1.75rem' }}>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 17, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-0.01em', display: 'flex', alignItems: 'center', gap: 8 }}><Lightbulb size={18} /> Insights de IA</h1>
          <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
            {selectedAgent.name} — hallazgos y recomendaciones generados automáticamente sobre la experiencia del usuario y las métricas. Análisis a las 7:00 y 19:00 (hora de Puerto Rico), sin datos personales.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {lastRun && (
            <span style={{ fontSize: 11, color: lastRun.status === 'error' ? 'var(--text-danger, #dc2626)' : 'var(--text-muted)' }} title={lastRun.error || ''}>
              Último análisis {relTime(lastRun.finished_at || lastRun.started_at)}{lastRun.status === 'ok' ? ` · ${lastRun.calls_analyzed} llamadas` : lastRun.status === 'error' ? ' · falló' : lastRun.status === 'skipped' ? ' · sin llamadas' : ' · en curso'}
            </span>
          )}
          <button onClick={() => { setRunMsg(null); run.mutate() }} disabled={run.isPending}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 500, padding: '7px 12px', borderRadius: 8, border: B, background: 'var(--text-primary)', color: 'var(--surface-2)', cursor: run.isPending ? 'default' : 'pointer', opacity: run.isPending ? 0.7 : 1 }}>
            {run.isPending ? <Spinner size={14} label="Analizando" /> : <Sparkles size={14} />} {run.isPending ? 'Analizando…' : 'Analizar ahora'}
          </button>
        </div>
      </div>
      {runMsg && <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10 }}>{runMsg}</p>}

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
        <Chip active={statusFilter === 'abiertos'} onClick={() => setStatusFilter('abiertos')}>Abiertos {(counts.nuevo || 0) + (counts.en_accion || 0)}</Chip>
        {Object.entries(STATUS).map(([k, v]) => <Chip key={k} active={statusFilter === k} color={v.color} onClick={() => setStatusFilter(k)}>{v.label} {counts[k] || 0}</Chip>)}
        <Chip active={statusFilter === 'todos'} onClick={() => setStatusFilter('todos')}>Todos</Chip>
        <span style={{ width: 1, height: 18, background: 'var(--border)', margin: '0 4px' }} />
        <select value={category} onChange={e => setCategory(e.target.value)} style={{ fontSize: 11, height: 28, padding: '0 8px', border: B, borderRadius: 999, background: 'var(--surface-2)', color: 'var(--text-secondary)' }}>
          <option value="">Todas las categorías</option>
          {Object.entries(CATEGORY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>

      {isLoading && !data && <PageLoader label="Cargando insights…" />}
      {error && !data && (
        <div style={{ background: 'var(--surface-2)', borderRadius: 10, padding: '2rem', textAlign: 'center', boxShadow: cardShadow }}>
          <p style={{ fontSize: 12, color: 'var(--text-danger, #dc2626)', marginBottom: 8 }}>No se pudieron cargar los insights.</p>
          <button onClick={() => refetch()} style={{ fontSize: 11, padding: '5px 12px', borderRadius: 6, border: B, background: 'var(--surface-1)', cursor: 'pointer', color: 'var(--text-primary)' }}>Reintentar</button>
        </div>
      )}
      {data && (
        <div style={{ position: 'relative' }}>
          {isFetching && <SectionLoader />}
          {data.enabled === false && (
            <p style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10 }}><AlertTriangle size={14} /> Los insights no están habilitados para este agente en la base de datos (agents.insights_enabled).</p>
          )}
          {grouped.length === 0 ? (
            <div style={{ background: 'var(--surface-2)', borderRadius: 10, padding: '2.5rem 1rem', textAlign: 'center', boxShadow: cardShadow }}>
              <Lightbulb size={22} style={{ color: 'var(--text-muted)' }} />
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 8 }}>No hay insights {statusFilter === 'abiertos' ? 'abiertos' : 'en este filtro'}.</p>
              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>El análisis corre dos veces al día; también puedes lanzarlo ahora.</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {grouped.map(it => <InsightCard key={it.id} item={it} saving={update.isPending} onChange={(id, body) => update.mutate({ id, body })} />)}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
