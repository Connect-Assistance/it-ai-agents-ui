import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import {
  PhoneIncoming, FileCheck2, UserRoundCog, PhoneOff, TrendingUp, TrendingDown,
  AlertTriangle, Info, Clock, Repeat2, ExternalLink, Bug, Zap, Truck,
} from 'lucide-react'
import { useAgent, termsOf } from '../hooks/useAgent'
import { getInboundDashboard } from '../lib/api'
import { useSTC } from '../lib/stc.js'
import { useSL, fmtSL } from '../lib/sl.js'
import SLSelector from '../components/SLSelector'
import SyncButton from '../components/SyncButton'
import STCSelector from '../components/STCSelector'
import { PageLoader } from '../components/Spinner'
import SectionLoader from '../components/SectionLoader'
import { todayIn, addDays } from '../lib/tz'
import { toolLabel } from '../lib/toolLabels'

// ─────────────────────────────────────────────────────────────────────────────
// Dashboard de Ana — llamadas ENTRANTES de solicitudes de asistencia de
// fumigación (MMM Home Services, Puerto Rico). Todo en hora de Puerto Rico.
// ─────────────────────────────────────────────────────────────────────────────

const C = {
  success: '#16a34a', escalated: '#d97706', incomplete: '#9ca3af',
  blue: '#2563eb', blueSoft: 'rgba(37,99,235,0.10)',
}
const groupsFor = (terms) => [
  { key: 'success',    label: terms.success, color: C.success },
  { key: 'escalated',  label: 'Escalada a humano', color: C.escalated },
  { key: 'incomplete', label: 'Incompleta / sin clasificar', color: C.incomplete },
]
const GROUPS = groupsFor(termsOf(null))   // colores por grupo (no dependen del agente)
const DAY_LABELS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
// Las etiquetas viven en src/lib/toolLabels.js (compartidas con Métricas).

const OUTCOME_COLORS = { green: C.success, amber: C.escalated, red: '#dc2626', muted: C.incomplete, blue: C.blue }

const fmtInt = (n) => (n == null ? '—' : Number(n).toLocaleString('es'))
const fmtPct = (n) => (n == null ? '—' : `${Number(n).toLocaleString('es', { maximumFractionDigits: 1 })}%`)
function fmtDur(s) {
  if (s == null) return '—'
  const m = Math.floor(s / 60), ss = Math.round(s % 60)
  return m > 0 ? `${m}m ${String(ss).padStart(2, '0')}s` : `${ss}s`
}
function shortReason(label = '') {            // "Pidió hablar con persona (E-01)" → "E-01 · Pidió hablar con persona"
  const m = /^(.*?)\s*\((E-\d+)\)$/.exec(label)
  return m ? `${m[2]} · ${m[1]}` : label
}
function fmtDay(d) {                           // 2026-09-29 → 29 sept
  return new Date(`${d}T12:00:00Z`).toLocaleDateString('es', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

// ── Primitivas ───────────────────────────────────────────────────────────────
const cardShadow = '0 1px 4px rgba(0,0,0,0.07), 0 0 0 0.5px rgba(0,0,0,0.06)'

function Card({ children, style }) {
  return <div style={{ background: 'var(--surface-2)', borderRadius: 10, padding: '14px 16px', boxShadow: cardShadow, ...style }}>{children}</div>
}
function CardTitle({ children, right }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
      <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>{children}</p>
      {right && <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{right}</span>}
    </div>
  )
}
function Empty({ children }) {
  return <p style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', padding: '1.5rem 0' }}>{children}</p>
}

// Variación vs periodo anterior. kind: 'count' (variación %) | 'pct' (diferencia en puntos)
function Delta({ cur, prev, kind = 'count', good = 'up', prevReceived }) {
  if (cur == null || prev == null || !prevReceived) return null
  let diff, text
  if (kind === 'pct') { diff = Number((cur - prev).toFixed(1)); text = `${diff > 0 ? '+' : ''}${diff.toLocaleString('es')} pp` }
  else {
    if (prev === 0) return null
    diff = Math.round(((cur - prev) / prev) * 100); text = `${diff > 0 ? '+' : ''}${diff}%`
  }
  if (diff === 0) return <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>sin cambio</span>
  const positive = (diff > 0) === (good === 'up')
  const color = good === 'neutral' ? 'var(--text-muted)' : positive ? 'var(--text-success, #15803d)' : 'var(--text-danger, #dc2626)'
  const Icon = diff > 0 ? TrendingUp : TrendingDown
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, fontWeight: 500, color }}>
      <Icon size={11} />{text}
    </span>
  )
}

function KPI({ icon: Icon, label, value, sub, delta, accent, title }) {
  return (
    <div title={title} style={{ background: 'var(--surface-2)', borderRadius: 10, padding: '13px 14px', boxShadow: cardShadow, position: 'relative', overflow: 'hidden', cursor: title ? 'help' : undefined, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', minHeight: 90 }}>
      {accent && <span style={{ position: 'absolute', left: 0, top: 12, bottom: 12, width: 3, borderRadius: '0 3px 3px 0', background: accent }} />}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
        {Icon && <Icon size={12} style={{ color: 'var(--text-muted)' }} />}
        <p style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>{label}</p>
      </div>
      <p style={{ fontSize: 24, fontWeight: 500, lineHeight: 1, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>{value}</p>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 6, minHeight: 14 }}>
        {sub && <p style={{ fontSize: 10, color: 'var(--text-muted)' }}>{sub}</p>}
        {delta}
      </div>
    </div>
  )
}

// ── Embudo ───────────────────────────────────────────────────────────────────
function Funnel({ steps }) {
  const top = steps[0]?.count || 0
  if (!top) return <Empty>Sin llamadas en el periodo</Empty>
  return (
    <div>
      {steps.map((s, i) => {
        const last = i === steps.length - 1
        const lost = i > 0 ? steps[i - 1].count - s.count : 0
        return (
          <div key={s.key}>
            {i > 0 && (
              <p style={{ fontSize: 9, color: lost > 0 ? 'var(--text-muted)' : 'transparent', margin: '3px 0 3px 2px', lineHeight: 1 }}>
                ↓ {lost > 0 ? `${lost} no continúan (${fmtPct(100 - s.pct_of_previous)})` : '·'}
              </p>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', alignItems: 'center', gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.label}</p>
                <div style={{ height: 8, borderRadius: 4, background: 'var(--surface-1)', overflow: 'hidden' }}>
                  <div style={{
                    width: `${Math.max(s.pct_of_received, s.count > 0 ? 2 : 0)}%`, height: '100%', borderRadius: 4,
                    background: last ? C.success : `linear-gradient(90deg, ${C.blue}, #60a5fa)`, transition: 'width .4s ease',
                  }} />
                </div>
              </div>
              <p style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-primary)', textAlign: 'right', whiteSpace: 'nowrap' }}>
                {fmtInt(s.count)} <span style={{ fontSize: 10, fontWeight: 400, color: 'var(--text-muted)' }}>· {fmtPct(s.pct_of_received)}</span>
              </p>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ── Motivos de escalamiento ──────────────────────────────────────────────────
function Reasons({ items }) {
  if (!items.length) return <Empty>Sin escalamientos en el periodo</Empty>
  const max = items[0].count
  const shown = items.slice(0, 7), rest = items.slice(7)
  const restCount = rest.reduce((s, r) => s + r.count, 0)
  return (
    <div>
      {shown.map((r, i) => (
        <div key={r.key} style={{ padding: '6px 0', borderBottom: i === shown.length - 1 && !restCount ? 'none' : '0.5px solid var(--border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
            <span style={{ fontSize: 11, color: 'var(--text-secondary)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.label}>{shortReason(r.label)}</span>
            <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
              {r.count} <span style={{ fontSize: 10, fontWeight: 400, color: 'var(--text-muted)' }}>· {fmtPct(r.pct_of_escalated)}</span>
            </span>
          </div>
          <div style={{ height: 4, borderRadius: 3, background: 'var(--surface-1)', overflow: 'hidden' }}>
            <div style={{ width: `${(r.count / max) * 100}%`, height: '100%', background: C.escalated, borderRadius: 3 }} />
          </div>
        </div>
      ))}
      {restCount > 0 && <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 8 }}>+ {rest.length} motivos más ({restCount} llamadas)</p>}
    </div>
  )
}

// ── Tendencia 30 días ────────────────────────────────────────────────────────
function Trend({ daily, from, to, terms }) {
  const groups = groupsFor(terms)
  const data = daily.map(d => ({ ...d, day: String(Number(d.date.slice(8))), inRange: d.date >= from && d.date <= to }))
  if (data.every(d => d.total === 0)) return <Empty>Sin llamadas en los últimos 30 días</Empty>
  return (
    <>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={data} barSize={9} margin={{ top: 4, right: 4, bottom: 0, left: -12 }}>
          <XAxis dataKey="day" tick={{ fontSize: 9, fill: 'var(--text-muted)' }} tickLine={false} axisLine={false} interval={2} />
          <YAxis tick={{ fontSize: 9, fill: 'var(--text-muted)' }} tickLine={false} axisLine={false} width={28} allowDecimals={false} />
          <Tooltip
            cursor={{ fill: 'rgba(37,99,235,0.08)' }}
            contentStyle={{ fontSize: 11, border: 'none', borderRadius: 8, background: 'rgba(12,26,60,0.92)', color: '#fff', boxShadow: '0 4px 16px rgba(0,0,0,0.18)', padding: '8px 12px' }}
            itemStyle={{ color: '#fff', fontSize: 10, padding: '1px 0' }}
            labelStyle={{ color: 'rgba(255,255,255,0.7)', fontSize: 10, marginBottom: 4, fontWeight: 600 }}
            labelFormatter={(_, p) => (p?.[0]?.payload?.date ? fmtDay(p[0].payload.date) : '')}
          />
          {groups.map((g, i) => (
            <Bar key={g.key} dataKey={g.key} name={g.label} stackId="a" fill={g.color} radius={i === groups.length - 1 ? [2, 2, 0, 0] : 0} />
          ))}
        </BarChart>
      </ResponsiveContainer>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center', marginTop: 6 }}>
        {groups.map(g => (
          <span key={g.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10, color: 'var(--text-secondary)' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: g.color }} />{g.label}
          </span>
        ))}
      </div>
    </>
  )
}

// ── Demanda por horario ──────────────────────────────────────────────────────
function DemandHeatmap({ hourly }) {
  const [hover, setHover] = useState(null)
  const max = Math.max(1, ...hourly.flat())
  const total = hourly.flat().reduce((a, b) => a + b, 0)
  if (!total) return <Empty>Sin llamadas en el periodo</Empty>
  const cell = (n) => (n === 0 ? 'rgba(0,0,0,0.03)' : `rgba(37,99,235,${(0.14 + 0.84 * (n / max)).toFixed(2)})`)
  const hourLabel = (h) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? ' a. m.' : ' p. m.'}`
  return (
    <div className="dash-heatmap-scroll" style={{ position: 'relative' }}>
      <div className="dash-heatmap-grid" style={{ display: 'grid', gridTemplateColumns: '26px repeat(24,1fr)', gap: 1 }}>
        <div />
        {Array.from({ length: 24 }, (_, h) => (
          <div key={h} style={{ fontSize: 7, color: 'var(--text-muted)', textAlign: 'center', lineHeight: 1 }}>{h % 3 === 0 ? h : ''}</div>
        ))}
      </div>
      <div className="dash-heatmap-grid" style={{ display: 'grid', gridTemplateColumns: '26px repeat(24,1fr)', gap: 2, marginTop: 3 }}>
        {DAY_LABELS.map((day, di) => (
          <div key={day} style={{ display: 'contents' }}>
            <span style={{ fontSize: 8, color: 'var(--text-muted)', display: 'flex', alignItems: 'center' }}>{day}</span>
            {hourly[di].map((n, h) => (
              <div key={h}
                onMouseEnter={() => setHover({ di, h, n })} onMouseLeave={() => setHover(null)}
                style={{ height: 22, borderRadius: 3, background: cell(n), outline: hover?.di === di && hover?.h === h && n > 0 ? `1.5px solid ${C.blue}` : 'none' }} />
            ))}
          </div>
        ))}
      </div>
      {hover && hover.n > 0 && (
        <div style={{ position: 'absolute', top: -6, left: '50%', transform: 'translate(-50%,-100%)', background: 'rgba(12,26,60,0.92)', color: '#fff', fontSize: 10, lineHeight: 1.5, padding: '5px 9px', borderRadius: 6, whiteSpace: 'nowrap', zIndex: 20, pointerEvents: 'none' }}>
          <strong>{DAY_LABELS[hover.di]} · {hourLabel(hover.h)}</strong><br />{hover.n} {hover.n === 1 ? 'llamada' : 'llamadas'}
        </div>
      )}
      <div style={{ display: 'flex', gap: 6, marginTop: 8, justifyContent: 'center', alignItems: 'center' }}>
        <span style={{ fontSize: 8, color: 'var(--text-muted)' }}>Menos</span>
        {[0.14, 0.35, 0.55, 0.78, 0.98].map((a, i) => <div key={i} style={{ width: 14, height: 8, borderRadius: 2, background: `rgba(37,99,235,${a})` }} />)}
        <span style={{ fontSize: 8, color: 'var(--text-muted)' }}>Más llamadas</span>
      </div>
    </div>
  )
}

// ── Insights ─────────────────────────────────────────────────────────────────
function buildInsights(d, terms) {
  const out = []
  const t = d.totals, p = d.previous
  if (!t.received) return [{ icon: Info, type: 'info', text: 'Aún no hay llamadas en este periodo.' }]

  if (p.received > 0) {
    const diff = Number((t.conversion_pct - p.conversion_pct).toFixed(1))
    if (diff !== 0) out.push({
      icon: diff > 0 ? TrendingUp : TrendingDown, type: diff > 0 ? 'ok' : 'warn',
      text: `<strong>Conversión ${fmtPct(t.conversion_pct)}</strong> — ${diff > 0 ? '+' : ''}${diff.toLocaleString('es')} pp vs periodo anterior (${fmtPct(p.conversion_pct)}).`,
    })
  } else {
    out.push({ icon: Info, type: 'info', text: `<strong>${t.po_created} de ${t.received}</strong> llamadas terminaron en ${terms.successWithArticle} (${fmtPct(t.conversion_pct)}).` })
  }
  const top = d.escalation_reasons[0]
  if (top) out.push({ icon: UserRoundCog, type: 'info', text: `Principal motivo de escalamiento: <strong>${shortReason(top.label)}</strong> (${top.count} de ${t.escalated}).` })

  let worst = null
  d.funnel.slice(1, -1).forEach((s, i) => {                       // caída entre pasos del flujo (sin contar el resultado final)
    const prev = d.funnel[i], lost = prev.count - s.count
    if (lost > 0 && (!worst || lost > worst.lost)) worst = { lost, from: prev.label, to: s.label, pct: 100 - s.pct_of_previous }
  })
  if (worst && worst.lost >= 2) out.push({ icon: AlertTriangle, type: 'warn', text: `Mayor caída: entre <strong>${worst.from.toLowerCase()}</strong> y <strong>${worst.to.toLowerCase()}</strong> (${worst.lost} llamadas, ${fmtPct(worst.pct)}).` })

  // Fallo de herramienta: la tasa por EJECUCIÓN incluye los reintentos, así que
  // sobreestima el impacto real (p. ej. 15 de 62 ejecuciones = 24%, pero solo 5
  // de 51 llamadas se quedaron sin poder crear el caso = 10%). Lo que le importa
  // a operaciones es la llamada, no el intento: si el backend manda el dato por
  // conversación se usa ese, y si no, se dice explícitamente que son ejecuciones
  // para que nadie lo lea como "1 de cada 4 llamadas falla".
  d.tool_reliability.filter(x => x.attempts >= 3 && x.failure_pct >= 10).forEach(x => {
    const label = toolLabel(x.tool)
    const porLlamada = Number.isFinite(x.conversations) && Number.isFinite(x.conversations_failed) && x.conversations > 0
    out.push({
      icon: AlertTriangle, type: 'warn',
      text: porLlamada
        ? `<strong>${label}</strong> no se completó en ${x.conversations_failed} de ${x.conversations} llamadas (${fmtPct(x.conversations_failed / x.conversations * 100)}).`
        : `<strong>${label}</strong> falló en ${x.failures} de ${x.attempts} ejecuciones (${fmtPct(x.failure_pct)}, reintentos incluidos).`,
    })
  })

  if (t.repeat_callers > 0) out.push({ icon: Repeat2, type: 'info', text: `<strong>${t.repeat_callers}</strong> ${t.repeat_callers === 1 ? 'número llamó' : 'números llamaron'} más de una vez en el periodo.` })

  let peak = { n: 0 }
  d.hourly.forEach((row, di) => row.forEach((n, h) => { if (n > peak.n) peak = { n, di, h } }))
  if (peak.n >= 2) out.push({ icon: Clock, type: 'info', text: `Hora pico: <strong>${DAY_LABELS[peak.di]} ${peak.h % 12 === 0 ? 12 : peak.h % 12}${peak.h < 12 ? ' a. m.' : ' p. m.'}</strong> (${peak.n} llamadas).` })
  return out
}
function Insight({ icon: Icon, text, type, last }) {
  const color = type === 'warn' ? 'var(--text-warning, #b45309)' : type === 'ok' ? 'var(--text-success, #15803d)' : 'var(--text-accent)'
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '6px 0', borderBottom: last ? 'none' : '0.5px solid var(--border)' }}>
      <Icon size={13} style={{ color, flexShrink: 0, marginTop: 2 }} />
      <p style={{ fontSize: 11, color: 'var(--text-primary)', lineHeight: 1.55 }} dangerouslySetInnerHTML={{ __html: text }} />
    </div>
  )
}

// ── Composición solicitudes de fumigación ────────────────────────────────────
const BREAKDOWN_ITEMS = [
  { key: 'po_created',              label: 'PO creada',               color: '#16a34a', desc: 'El agente completó la solicitud sin intervención humana' },
  { key: 'escalated_persona',       label: 'Pidió hablar con persona', color: '#d97706', desc: 'E-01: el cliente solicitó atención humana' },
  { key: 'escalated_sin_cobertura', label: 'Sin cobertura',           color: '#b45309', desc: 'E-04: servicio complejo o sin cobertura' },
  { key: 'escalated_helios',        label: 'Helios no respondió',     color: '#dc2626', desc: 'E-05: fallo del sistema de agendamiento' },
  { key: 'escalated_no_elegible',   label: 'Propiedad no elegible',   color: '#7c3aed', desc: 'E-10/E-11: patio sin grama o interior de 5+ cuartos' },
  { key: 'escalated_otros',         label: 'Otros escalamientos',     color: '#0891b2', desc: 'E-02, E-08, E-09, E-13, E-14 y otros — clic para ver detalle' },
  { key: 'sin_outcome',             label: 'Sin clasificar (en flujo)', color: '#9ca3af', desc: 'Sin outcome pero ejecutaron verificación de miembro' },
]
// Labels legibles para los outcomes que caen en "escalated_otros"
const OTROS_KEY_LABELS = {
  e02_complicacion:        'E-02 · Complicación no prevista',
  e08_servicio_combinado:  'E-08 · Pidió interior y exterior',
  e09_direccion_no_coincide: 'E-09 · Dirección no coincide',
  e13_sin_member_id:       'E-13 · No conoce su Member ID',
  e14_plaga_no_cubierta:   'E-14 · Plaga no cubierta',
}
function FumigationBreakdown({ breakdown, total }) {
  const [showOtros, setShowOtros] = useState(false)
  if (!breakdown || !total) return <p style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', padding: '1rem 0' }}>Sin datos de composición</p>
  const items = BREAKDOWN_ITEMS.map(it => ({ ...it, count: breakdown[it.key] || 0 })).filter(it => it.count > 0)
  const otrosDetail = breakdown.escalated_otros_detail && Object.keys(breakdown.escalated_otros_detail).length > 0
    ? Object.entries(breakdown.escalated_otros_detail).sort((a, b) => b[1] - a[1])
    : null
  return (
    <div>
      {items.map((it, i) => {
        const pct = total ? Math.round((it.count / total) * 100) : 0
        const isOtros = it.key === 'escalated_otros' && otrosDetail
        return (
          <div key={it.key} style={{ position: 'relative' }}>
            <div title={isOtros ? undefined : it.desc}
              onClick={isOtros ? () => setShowOtros(v => !v) : undefined}
              style={{ cursor: isOtros ? 'pointer' : 'help', padding: '5px 0', borderBottom: i === items.length - 1 ? 'none' : '0.5px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-secondary)', minWidth: 0, overflow: 'hidden' }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: it.color, flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.label}</span>
                  {isOtros && <span style={{ fontSize: 9, color: '#0891b2', fontWeight: 600, letterSpacing: '0.03em' }}>VER ↗</span>}
                </span>
                <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-primary)', whiteSpace: 'nowrap', marginLeft: 8 }}>
                  {it.count} <span style={{ fontSize: 10, fontWeight: 400, color: 'var(--text-muted)' }}>· {pct}%</span>
                </span>
              </div>
              <div style={{ height: 4, borderRadius: 3, background: 'var(--surface-1)', overflow: 'hidden' }}>
                <div style={{ width: `${pct}%`, height: '100%', background: it.color, borderRadius: 3, opacity: 0.75 }} />
              </div>
            </div>
            {isOtros && showOtros && (
              <div onClick={() => setShowOtros(false)}
                style={{ position: 'absolute', bottom: 'calc(100% + 6px)', left: 0, right: 0, zIndex: 10,
                  background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 9,
                  boxShadow: '0 4px 16px rgba(0,0,0,0.13)', padding: '10px 12px' }}>
                <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 8 }}>Detalle · Otros escalamientos</p>
                {otrosDetail.map(([key, count]) => (
                  <div key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', borderBottom: '0.5px solid var(--border)' }}>
                    <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{OTROS_KEY_LABELS[key] || key}</span>
                    <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-primary)' }}>{count}</span>
                  </div>
                ))}
                <p style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 8, textAlign: 'right' }}>clic para cerrar</p>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

// ── Herramientas ─────────────────────────────────────────────────────────────
function Tools({ items }) {
  if (!items.length) return <Empty>Sin ejecuciones de herramientas en el periodo</Empty>
  return (
    <div>
      {items.map((t, i) => {
        const tone = t.failure_pct >= 10 ? ['#fef2f2', '#dc2626'] : t.failure_pct > 0 ? ['#fffbeb', '#b45309'] : ['#f0fdf4', '#15803d']
        return (
          <div key={t.tool} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', borderBottom: i === items.length - 1 ? 'none' : '0.5px solid var(--border)' }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 11, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={t.tool}>{toolLabel(t.tool)}</span>
            <span style={{ fontSize: 10, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}
                  title={`${t.attempts} ejecuciones en el periodo, reintentos incluidos`}>
              {t.attempts} {t.attempts === 1 ? 'uso' : 'usos'}
            </span>
            {/* Usos y fallos se cuentan por ejecución: una misma llamada puede
                reintentar la herramienta varias veces. El tooltip lo aclara para
                que el número no se lea como "llamadas afectadas". */}
            <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 7px', borderRadius: 10, background: tone[0], color: tone[1], minWidth: 44, textAlign: 'center' }}
                  title={t.failures === 0
                    ? 'Ninguna ejecución falló en el periodo'
                    : `${t.failures} de ${t.attempts} ejecuciones fallaron (${fmtPct(t.failure_pct)}). Cuenta ejecuciones, no llamadas: una llamada puede reintentar.`}>
              {t.failures === 0 ? 'sin fallos' : `${t.failures} ${t.failures === 1 ? 'fallo' : 'fallos'}`}
            </span>
          </div>
        )
      })}
    </div>
  )
}

// ── Últimas llamadas ─────────────────────────────────────────────────────────
function Recent({ items, tz }) {
  if (!items.length) return <Empty>Sin llamadas en el periodo</Empty>
  return (
    <div>
      {items.map((r, i) => {
        const color = OUTCOME_COLORS[r.outcome?.color] || GROUPS.find(g => g.key === r.group)?.color || C.incomplete
        return (
          <div key={r.id} style={{ display: 'grid', gridTemplateColumns: '78px minmax(0,1fr) auto', gap: 10, alignItems: 'center', padding: '8px 0', borderBottom: i === items.length - 1 ? 'none' : '0.5px solid var(--border)' }}>
            <div>
              <p style={{ fontSize: 11, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                {new Date(r.started_at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', timeZone: tz })}
              </p>
              <p style={{ fontSize: 9, color: 'var(--text-muted)' }}>{new Date(r.started_at).toLocaleDateString('es', { day: 'numeric', month: 'short', timeZone: tz })}</p>
            </div>
            <div style={{ minWidth: 0 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%', fontSize: 11, color: 'var(--text-secondary)' }}>
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: color, flexShrink: 0 }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.outcome ? shortReason(r.outcome.label) : 'Sin clasificar'}</span>
              </span>
              <p style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 1, fontFamily: 'var(--font-mono)' }}>{r.caller || '—'}</p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'flex-end' }}>
              {r.po_number && (
                <a href={`https://helios.connectasistencia.com/service/${r.po_number}`} target="_blank" rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 500, color: 'var(--text-accent)', textDecoration: 'none', padding: '2px 7px', borderRadius: 6, background: C.blueSoft }}>
                  PO {r.po_number}<ExternalLink size={9} />
                </a>
              )}
              {!r.po_number && r.case_number && (
                <span style={{ fontSize: 10, fontWeight: 500, color: 'var(--text-accent)', padding: '2px 7px', borderRadius: 6, background: C.blueSoft }}>
                  Caso {r.case_number}
                </span>
              )}
              <span style={{ fontSize: 11, color: 'var(--text-muted)', minWidth: 42, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmtDur(r.duration_secs)}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ── Página ───────────────────────────────────────────────────────────────────
const PRESETS = [{ key: 'today', label: 'Hoy', days: 1 }, { key: '7', label: '7 días', days: 7 }, { key: '30', label: '30 días', days: 30 }]

// ── Métricas de contact center (fila adicional del dashboard) ────────────────
const fmtMMSS = secs => {
  const n = Number(secs) || 0
  const m = Math.floor(n / 60), s = Math.round(n % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}
function CCMetrics({ t, terms }) {
  if (!t || typeof t !== 'object' || !('abandoned' in t)) return null   // backend sin los campos → no se muestra
  const threshold = Number(t.sl_threshold) || 300
  const slPct = t.sl_pct == null ? null : Number(t.sl_pct)
  const slAccent = slPct == null ? undefined : slPct >= 80 ? C.success : slPct >= 60 ? C.escalated : '#dc2626'
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '4px 0 6px', paddingLeft: 2 }}>
        <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Contact center</span>
        <span style={{ flex: 1, height: '0.5px', background: 'var(--border)' }} />
      </div>
      <div className="dash-row-4" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 9, marginBottom: 9 }}>
        <KPI label={`SL ≤ ${fmtSL(threshold)}`} accent={slAccent} value={slPct == null ? '—' : `${slPct}%`}
             sub={`de las llamadas, con ${terms.successLower} en ese tiempo`}
             title={`Nivel de servicio: porcentaje del total de llamadas que terminó con ${terms.successLower} `
                  + `en menos de ${fmtSL(threshold)}. El denominador son todas las llamadas, no solo las que `
                  + `lograron ${terms.successLower}, así que una llamada escalada cuenta en contra. `
                  + `El umbral se cambia en la barra superior.`} />
        <KPI label="SL atención" accent={C.success} value="100%" sub="sin espera en cola (bot)"
             title="Fijo en 100%: el bot contesta al instante, no hay cola de espera. No se calcula sobre datos." />
        {/* NO es abandono. El backend lo calcula como "el bot no ejecutó end_call",
            y el bot no lo ejecuta cuando transfiere: la llamada sigue con un humano.
            Medido sobre Karla (6-12 oct): de 141 así contadas, 131 se habían
            transferido a cabina y el abandono real eran 10. Mostrarlo como
            "Abandono · 75% de las llamadas" dice que 3 de cada 4 personas cuelgan
            sin ser atendidas, que es falso. Se renombra a lo que de verdad mide
            hasta que el API lo calcule bien. */}
        <KPI label="Sin cierre del bot" value={fmtInt(Number(t.abandoned) || 0)}
             sub={`${Number(t.abandoned_pct) || 0}% — incluye las transferidas`}
             title={'Llamadas donde el bot no ejecutó el cierre. La mayoría son transferencias a cabina: '
                  + 'cuando transfiere, la llamada sigue con una persona y el bot ya no la cierra. '
                  + 'NO es abandono — el abandono real es mucho menor.'} />
        <KPI label="AHT" value={Number(t.aht_secs) > 0 ? fmtMMSS(t.aht_secs) : '—'} sub={`duración media con ${terms.successLower}`}
             title={`Average Handle Time: duración media de las llamadas que terminaron con ${terms.successLower}. `
                  + `Es mayor que la «duración promedio» de abajo porque esa incluye todas las llamadas, `
                  + `cuelgues cortos incluidos.`} />
        <KPI label="MCW" value="0:00" sub="sin espera en cola (bot)"
             title="Mean Customer Wait: fijo en 0:00 porque el bot contesta al instante. No se calcula sobre datos." />
      </div>
    </>
  )
}

export default function AnaDashboard() {
  const stc = useSTC()
  const sl = useSL()
  const { selectedAgent } = useAgent()
  const tz = selectedAgent.tz || 'America/Puerto_Rico'
  // Arranca en 7 días, igual que Métricas: antes el Dashboard abría en "Hoy" y
  // Métricas en "Mensual", así que las dos secciones del mismo agente mostraban
  // cifras distintas de entrada y nadie notaba por qué. Siete días además da
  // volumen suficiente para que la comparación contra el periodo anterior
  // signifique algo (contra "ayer" el delta es puro ruido).
  const [mode, setMode] = useState('7')                        // today | 7 | 30 | custom
  const [custom, setCustom] = useState({ from: null, to: null })

  const todayStr = todayIn(tz)
  const range = useMemo(() => {
    if (mode === 'custom' && custom.from && custom.to) return custom
    const days = PRESETS.find(p => p.key === mode)?.days || 1
    return { from: addDays(todayStr, -(days - 1)), to: todayStr }
  }, [mode, custom, todayStr])

  const { data, error, isLoading, isFetching, refetch, dataUpdatedAt } = useQuery({
    queryKey: ['ana-inbound', selectedAgent.id, range.from, range.to, stc, sl],
    queryFn: () => getInboundDashboard({ agent_id: selectedAgent.id, from: range.from, to: range.to, tz, sl_threshold: sl }),
    refetchInterval: 30000,                                     // se mantiene al día sin recargar
    placeholderData: (prev) => prev,
  })

  const terms = termsOf(selectedAgent)
  const insights = useMemo(() => (data ? buildInsights(data, terms) : []), [data, selectedAgent?.id])

  const dateInput = (value, onChange, min, aria) => (
    <input type="date" value={value} min={min} max={todayStr} aria-label={aria} onChange={e => e.target.value && onChange(e.target.value)}
      style={{ background: 'var(--surface-1)', border: '0.5px solid var(--border)', borderRadius: 5, fontSize: 10, color: 'var(--text-primary)', padding: '3px 6px', outline: 'none', cursor: 'pointer' }} />
  )

  const t = data?.totals, p = data?.previous
  const stb = data?.service_type_breakdown  // { jump, tow, other } — solo Karla
  const periodLabel = range.from === range.to ? (range.from === todayStr ? 'hoy' : fmtDay(range.from)) : `${fmtDay(range.from)} – ${fmtDay(range.to)}`

  return (
    <div className="page-pad" style={{ padding: '1.5rem 1.75rem' }}>
      {/* Encabezado */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 17, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>Dashboard</h1>
          <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
            {selectedAgent.name} — {selectedAgent.client}, {selectedAgent.country} · {selectedAgent.description || 'Solicitudes de servicio'} · Llamadas entrantes
          </p>
        </div>
        <div className="page-header-actions" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 4 }}>
            {PRESETS.map(pr => {
              const active = mode === pr.key
              return (
                <button key={pr.key} onClick={() => setMode(pr.key)}
                  style={{ fontSize: 11, padding: '4px 10px', borderRadius: 6, border: '0.5px solid var(--border)', cursor: 'pointer', fontWeight: active ? 600 : 400, background: active ? 'var(--text-primary)' : 'var(--surface-2)', color: active ? 'var(--surface-2)' : 'var(--text-secondary)' }}>
                  {pr.label}
                </button>
              )
            })}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {dateInput(range.from, v => { setCustom({ from: v, to: v > range.to ? v : range.to }); setMode('custom') }, undefined, 'Desde')}
            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>→</span>
            {dateInput(range.to, v => { setCustom({ from: v < range.from ? v : range.from, to: v }); setMode('custom') }, range.from, 'Hasta')}
          </div>
          <SLSelector />
          <STCSelector />
          <SyncButton agentId={selectedAgent.id} onDone={() => refetch()}
            trailing={dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', timeZone: tz }) : 'Actualizar'} />
        </div>
      </div>

      {error && !data && (
        <Card style={{ textAlign: 'center', padding: '2rem' }}>
          <p style={{ fontSize: 12, color: 'var(--text-danger, #dc2626)', marginBottom: 8 }}>No se pudo cargar el dashboard.</p>
          <button onClick={() => refetch()} style={{ fontSize: 11, padding: '5px 12px', borderRadius: 6, border: '0.5px solid var(--border)', background: 'var(--surface-1)', cursor: 'pointer', color: 'var(--text-primary)' }}>Reintentar</button>
        </Card>
      )}
      {isLoading && !data && <PageLoader label="Cargando dashboard…" />}

      {data && (
        <div style={{ position:'relative' }}>
          {isFetching && data && <SectionLoader />}
          {/* Fila 1 — resultado del servicio */}
          <div className="dash-row-4" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 9, marginBottom: 9 }}>
            <KPI icon={PhoneIncoming} label="Llamadas recibidas" value={fmtInt(t.received)} sub={`${t.unique_callers} ${t.unique_callers === 1 ? 'número único' : 'números únicos'}`}
              title={'Llamadas que entraron en el periodo, descartando las más cortas que el STC. '
                   + 'Las tres tarjetas siguientes reparten este total: cada llamada cae en una sola.'}
              delta={<Delta cur={t.received} prev={p.received} prevReceived={p.received} good="neutral" />} />
            <KPI icon={FileCheck2} label={terms.successPlural} accent={C.success} value={fmtInt(t.po_created)} sub={`${fmtPct(t.conversion_pct)} de las llamadas`}
              title={`Llamadas que el agente resolvió solo, sin pasar a una persona. `
                   + `El porcentaje es sobre el total de llamadas recibidas.`}
              delta={<Delta cur={t.conversion_pct} prev={p.conversion_pct} kind="pct" good="up" prevReceived={p.received} />} />
            <KPI icon={UserRoundCog} label="Escaladas a humano" accent={C.escalated} value={fmtInt(t.escalated)} sub={`${fmtPct(t.escalated_pct)} de las llamadas`}
              title={'Llamadas que pasaron a una persona CON motivo identificado (E-01 a E-10). '
                   + 'Está por debajo del total real de transferencias: las que se transfieren sin que el '
                   + 'clasificador identifique el motivo caen hoy en «Incompletas». Corrección pendiente en el API.'}
              delta={<Delta cur={t.escalated_pct} prev={p.escalated_pct} kind="pct" good="down" prevReceived={p.received} />} />
            <KPI icon={PhoneOff} label="Incompletas" accent={C.incomplete} value={fmtInt(t.incomplete)} sub={`${fmtPct(t.incomplete_pct)} de las llamadas`}
              title={'Llamadas sin resultado ni motivo de escalamiento. Hoy incluye también transferencias '
                   + 'reales cuyo motivo no se pudo identificar, así que está inflada y «Escaladas» subestimada. '
                   + 'Corrección pendiente en el API.'}
              delta={<Delta cur={t.incomplete_pct} prev={p.incomplete_pct} kind="pct" good="down" prevReceived={p.received} />} />
            {/* Card 1 — solicitudes de fumigación (visible cuando el backend envía el campo) */}
            {t.fumigation_requests != null && (
              <KPI icon={Bug} label="Solicitudes de fumigación" accent={C.blue} value={fmtInt(t.fumigation_requests)}
                sub={`de ${fmtInt(t.received)} llamadas recibidas`}
                title={
                  'Llamadas en las que se infiere que el cliente llamó para solicitar el servicio de fumigación. '
                  + 'Se clasifica como solicitud cuando se cumple al menos una de estas condiciones:\n\n'
                  + 'A) El outcome del agente corresponde a una solicitud de fumigación: '
                  + 'PO creada, pidió hablar con persona, complicación no prevista, '
                  + 'servicio complejo o sin cobertura, Helios no responde, '
                  + 'dirección no coincide, patio sin grama/áreas verdes, '
                  + 'interior de 5+ cuartos, pidió interior y exterior, '
                  + 'no conoce su Member ID, o plaga no cubierta.\n\n'
                  + 'B) El agente no pudo clasificar la llamada (sin outcome), pero sí ejecutó la '
                  + 'verificación de miembro (member_lookup), lo que indica que el cliente '
                  + 'llegó al flujo de solicitud de servicio.\n\n'
                  + 'NO incluye: llamadas sin clasificar que no llegaron a verificar el miembro, '
                  + 'fallos de audio, frustración o lenguaje ofensivo, '
                  + 'ya tiene servicio activo, busca otro servicio HOME.'
                }
                delta={<Delta cur={t.fumigation_requests} prev={p.fumigation_requests} prevReceived={p.received} good="neutral" />} />
            )}
            {/* Card 2 — tasa de éxito en solicitudes de fumigación */}
            {t.fumigation_requests != null && (
              <KPI icon={FileCheck2} label="Éxito en fumigación" accent={C.success} value={fmtPct(t.fumigation_conversion_pct)}
                sub={`${fmtInt(t.po_created)} POs de ${fmtInt(t.fumigation_requests)} solicitudes`}
                title={
                  'Tasa de éxito = POs creadas ÷ solicitudes de fumigación.\n\n'
                  + 'El numerador son las llamadas donde el agente completó la '
                  + 'solicitud de servicio sin intervención humana (PO creada en Helios).\n\n'
                  + 'El denominador son todas las llamadas clasificadas como solicitud '
                  + 'de fumigación (condiciones A o B descritas en la tarjeta anterior).\n\n'
                  + 'Una tasa baja indica llamadas que sí eran solicitudes pero '
                  + 'no pudieron completarse: cliente sin cobertura, Helios caído, '
                  + 'patio no elegible, plaga no cubierta, etc.'
                }
                delta={<Delta cur={t.fumigation_conversion_pct} prev={p.fumigation_conversion_pct} kind="pct" good="up" prevReceived={p.fumigation_requests} />} />
            )}
          </div>

          {/* Fila 1b — casos por tipo de servicio (solo Karla) */}
          {stb != null && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 9, marginBottom: 9 }}>
              <KPI icon={Zap} label="JumpStart (JUMP)" accent="#f59e0b" value={fmtInt(stb.jump)}
                sub={t.po_created ? `${fmtPct(stb.jump / t.po_created * 100)} de los casos` : 'casos creados'}
                title={'Casos creados por Karla donde el tipo de servicio es JumpStart (paso de corriente). '
                     + 'Se toma del parámetro "servicio" del tool call crear_caso_v2.'} />
              <KPI icon={Truck} label="Grúa (TOW)" accent="#6366f1" value={fmtInt(stb.tow)}
                sub={t.po_created ? `${fmtPct(stb.tow / t.po_created * 100)} de los casos` : 'casos creados'}
                title={'Casos creados por Karla donde el tipo de servicio es Grúa (TOW). '
                     + 'Se toma del parámetro "servicio" del tool call crear_caso_v2.'} />
            </div>
          )}

          {/* Fila 2 — calidad de la conversación + composición de solicitudes */}
          <div style={{ display: 'grid', gridTemplateColumns: t.fumigation_breakdown ? '1fr 1fr 1fr 1fr 1.4fr' : 'repeat(4, 1fr)', gap: 9, marginBottom: 9 }}>
            <KPI label="Duración promedio" value={fmtDur(t.avg_duration_secs)} sub="por llamada"
                 title="Media de TODAS las llamadas del periodo, cuelgues cortos incluidos. Por eso es menor que el AHT." />
            <KPI label="Sentimiento" value={t.avg_sentiment == null ? '—' : t.avg_sentiment.toLocaleString('es', { minimumFractionDigits: 2 })} sub="promedio, escala −1 a 1"
                 title="Evaluación del modelo sobre el tono del cliente: −1 muy negativo, 0 neutro, 1 muy positivo. Es una estimación, no una encuesta." />
            <KPI label="Frustración" value={t.avg_frustration == null ? '—' : t.avg_frustration.toLocaleString('es', { minimumFractionDigits: 2 })} sub="promedio, escala 0 a 1"
                 title="Evaluación del modelo sobre señales de molestia del cliente: 0 ninguna, 1 mucha. Es una estimación, no una encuesta." />
            <KPI label="Volvieron a llamar" value={fmtInt(t.repeat_callers)} sub={t.unique_callers ? `de ${t.unique_callers} números` : 'sin llamadas'}
                 title="Números que llamaron más de una vez dentro del periodo. Al cambiar el rango cambia el conteo: un rango corto esconde reincidencias." />
            {t.fumigation_breakdown && (
              <Card style={{ padding: '13px 14px' }}>
                <CardTitle right={`${fmtInt(t.fumigation_requests)} solicitudes`}>¿Cómo se componen?</CardTitle>
                <FumigationBreakdown breakdown={t.fumigation_breakdown} total={t.fumigation_requests} />
              </Card>
            )}
          </div>
          <CCMetrics t={t} terms={terms} />

          {/* Fila 3 — embudo | escalamientos | lectura rápida */}
          <div className="dash-analysis" style={{ display: 'grid', gridTemplateColumns: '5fr 4fr 4fr', gap: 9, marginBottom: 9 }}>
            <Card>
              <CardTitle right={periodLabel}>{terms.funnel}</CardTitle>
              <Funnel steps={data.funnel} />
            </Card>
            <Card>
              <CardTitle right={periodLabel}>Motivos de escalamiento</CardTitle>
              <Reasons items={data.escalation_reasons} />
            </Card>
            <Card>
              <CardTitle>Lectura rápida</CardTitle>
              {insights.map((ins, i) => <Insight key={i} {...ins} last={i === insights.length - 1} />)}
            </Card>
          </div>

          {/* Fila 4 — tendencia | demanda por horario */}
          <div className="dash-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9, marginBottom: 9 }}>
            <Card>
              <CardTitle right={`30 días hasta ${fmtDay(range.to)}`}>Resultados por día</CardTitle>
              <Trend daily={data.daily} from={range.from} to={range.to} terms={terms} />
            </Card>
            <Card>
              <CardTitle right={`hora de Puerto Rico · ${periodLabel}`}>Demanda por horario</CardTitle>
              <DemandHeatmap hourly={data.hourly} />
            </Card>
          </div>

          {/* Fila 5 — herramientas | últimas llamadas */}
          <div className="dash-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9 }}>
            <Card>
              <CardTitle right={periodLabel}>Herramientas del agente</CardTitle>
              <Tools items={data.tool_reliability} />
            </Card>
            <Card>
              <CardTitle right={<Link to="/conversations" style={{ color: 'var(--text-accent)', textDecoration: 'none' }}>Ver todas →</Link>}>Últimas llamadas</CardTitle>
              <Recent items={data.recent} tz={tz} />
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}
