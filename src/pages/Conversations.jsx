import { useAgent } from '../hooks/useAgent'
import { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { getConversations, fetchConversationAudioBlobUrl, getHeliosServiceStatus, setTestCall } from '../lib/api'
import OutcomeBadge from '../components/OutcomeBadge'
import SyncButton from '../components/SyncButton'
import STCSelector from '../components/STCSelector'
import { useSTC } from '../lib/stc.js'
import Spinner from '../components/Spinner'
import { beginActivity, endActivity } from '../lib/activity'
import { todayIn, addDays } from '../lib/tz'
import { X, FlaskConical, Download, ChevronUp, ChevronDown, ChevronsUpDown, Search, ChevronLeft, ChevronRight, SlidersHorizontal, PhoneOff, PhoneForwarded, PhoneMissed, Clock, AlertTriangle, Voicemail, HelpCircle } from 'lucide-react'

const PAGE_SIZE = 25

const PRESETS = [
  { label: 'Hoy',     days: 0  },
  { label: '7 días',  days: 6  },
  { label: '30 días', days: 29 },
]

const OUTCOME_GROUPS = [
  {
    label: 'Citas',
    color: '#16a34a',
    outcomes: ['confirm', 'cancel', 'reschedule'],
    labels: { confirm: 'Confirmadas', cancel: 'Canceladas', reschedule: 'Reagendadas' },
    colors: { confirm: '#16a34a', cancel: '#dc2626', reschedule: '#d97706' },
  },
  {
    label: 'Sin contestar',
    color: '#9ca3af',
    outcomes: ['voicemail', 'no_answer', 'no_response'],
    labels: { voicemail: 'Buzón', no_answer: 'Sin resp.', no_response: 'Sin interact.' },
    colors: { voicemail: '#9ca3af', no_answer: '#d1d5db', no_response: '#e5e7eb' },
  },
  {
    label: 'Otros',
    color: '#6366f1',
    outcomes: ['transferred', 'wrong_number', 'hung_up', 'failed'],
    labels: { transferred: 'Transfer.', wrong_number: 'N° equiv.', hung_up: 'Colgó', failed: 'Fallida' },
    colors: { transferred: '#2563eb', wrong_number: '#7c3aed', hung_up: '#f59e0b', failed: '#ef4444' },
  },
]

const OUTCOMES = [
  { value: 'confirm',      label: 'Confirmada'      },
  { value: 'cancel',       label: 'Cancelada'       },
  { value: 'reschedule',   label: 'Reagendada'      },
  { value: 'voicemail',    label: 'Buzón de voz'    },
  { value: 'no_answer',    label: 'Sin respuesta'   },
  { value: 'no_response',  label: 'Sin interacción' },
  { value: 'wrong_number', label: 'N° equivocado'   },
  { value: 'transferred',  label: 'Transferida'     },
  { value: 'hung_up',      label: 'Colgó'           },
  { value: 'failed',       label: 'Fallida'         },
]
const OUTCOME_LABELS = Object.fromEntries(OUTCOMES.map(o => [o.value, o.label]))

// ── Ana: el resultado real vive en outcome_type (agent_outcome_types), no en
// conversations.outcome (taxonomía de Antonio; para Ana casi siempre cae en
// 'no_response' aunque la llamada dure minutos). Todo esto aplica SOLO a Ana.
const ANA_COLORS = { green:'#16a34a', amber:'#d97706', red:'#dc2626', muted:'#9ca3af', blue:'#2563eb' }
function anaColor(c) { return ANA_COLORS[c] || c || '#9ca3af' }
function anaOutcome(row) {
  const t = row.outcome_type
  if (t) return { key: t.key, label: t.label, color: anaColor(t.color), success: !!t.is_success }
  return { key: 'sin_clasificar', label: 'Sin clasificar', color: '#9ca3af', success: false }
}
function anaShortLabel(label) {           // "Pidió hablar con persona (E-01)" → "E-01 · Pidió hablar con persona"
  const m = /^(.*?)\s*\((E-\d+)\)$/.exec(label || '')
  return m ? `${m[2]} · ${m[1]}` : label
}
function anaGroup(o) {
  if (o.success) return 'Exitosas'
  if (/^e\d+_/.test(o.key)) return 'Escaladas'
  return 'Incompletas / sin clasificar'
}
const ANA_GROUPS = [
  { label: 'Exitosas',                    color: '#16a34a' },
  { label: 'Escaladas',                   color: '#d97706' },
  { label: 'Incompletas / sin clasificar', color: '#9ca3af' },
]
function TestBadge() {
  return (
    <span title="Llamada de prueba: no cuenta en ninguna métrica" style={{ display:'inline-flex', alignItems:'center', gap:3, marginLeft:6, padding:'1px 6px', borderRadius:999, border:'0.5px dashed var(--border)', fontSize:10, color:'var(--text-muted)', whiteSpace:'nowrap', verticalAlign:'middle' }}>
      <FlaskConical size={10} /> Prueba
    </span>
  )
}

function AnaBadge({ row, short }) {
  const o = anaOutcome(row)
  return (
    <span style={{ display:'inline-flex', alignItems:'center', gap:5, maxWidth:'100%', padding:'2px 8px', borderRadius:6, fontSize:11, fontWeight:500, color:'var(--text-secondary)', border:`0.5px solid ${o.color}`, background:`${o.color}14` }}>
      <span style={{ width:6, height:6, borderRadius:'50%', background:o.color, flexShrink:0 }} />
      <span style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{short ? anaShortLabel(o.label) : o.label}</span>
    </span>
  )
}
function useIsMobile() {
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)')
    const on = () => setM(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return m
}

function today() { return new Date().toISOString().slice(0, 10) }

function fmtDT(iso, tz) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('es-CR', { month:'short', day:'numeric', hour:'2-digit', minute:'2-digit', second:'2-digit', ...(tz ? { timeZone: tz } : {}) })
}
function fmtDTcsv(iso, tz) {
  if (!iso) return ''
  return new Date(iso).toLocaleString('es-CR', { year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit', ...(tz ? { timeZone: tz } : {}) })
}
function fmtDuration(secs) {
  if (!secs) return '—'
  return `${Math.floor(secs/60)}:${String(secs%60).padStart(2,'0')}`
}
function dv(row, key) { return row?.dynamic_variables?.[key] || null }
// N° de servicio de Helios. Antonio lo trae en la variable serviceNumber; Ana y Karla todavía no tienen
// esa asignación en sus tools, así que el número se recupera del historial de la conversación, del resultado
// de la herramienta que creó el servicio. Cada agente usa una herramienta distinta y un campo distinto:
//   Ana   → create_service_request, campo "eventId"
//   Karla → crear_caso,             campo "service_number" (dentro de "data")
// Es el mismo correlativo de Helios en los dos casos, por eso el enlace a Helios sirve igual para ambos.
function serviceNumber(row) {
  const direct = dv(row, 'serviceNumber') || dv(row, 'service_number')
  if (direct) return String(direct)
  const hist = dv(row, 'system__conversation_history')
  if (typeof hist !== 'string') return null
  if (hist.includes('create_service_request')) {
    const m = /create_service_request[\s\S]{0,6000}?eventId\\*"\s*:\s*(\d+)/.exec(hist)
    if (m) return m[1]
  }
  if (hist.includes('crear_caso')) {
    const m = /crear_caso[\s\S]{0,6000}?service_number\\*"\s*:\s*(\d+)/.exec(hist)
    if (m) return m[1]
  }
  return null
}
const HELIOS_URL = 'https://helios.connectasistencia.com/service/'

// Motivo de fin de la llamada (metadata.termination_reason de ElevenLabs) resumido en un icono + una palabra.
// El texto completo queda en el tooltip y en el panel de detalle. Orden de las reglas = prioridad.
const TERMINATION_KINDS = [
  { key: 'agent',    label: 'Agent',     icon: PhoneOff,      color: '#16a34a', re: /end_call|agent ended|ended by agent|agente/i },
  { key: 'transfer', label: 'Transfer.', icon: PhoneForwarded,color: '#2563eb', re: /transfer/i },
  { key: 'client',   label: 'User',      icon: PhoneMissed,   color: '#d97706', re: /remote party|client disconnect|user disconnect|hung|hang|user ended|disconnected|colg/i },
  { key: 'voicemail',label: 'Buzón',     icon: Voicemail,     color: '#9ca3af', re: /voicemail|answering machine|buz[oó]n/i },
  { key: 'timeout',  label: 'Tiempo',    icon: Clock,         color: '#7c3aed', re: /max.*duration|duration.*reached|timeout|time out|silence|inactiv|idle/i },
  { key: 'error',    label: 'Error',     icon: AlertTriangle, color: '#dc2626', re: /error|fail|exception|unavailable|rejected/i },
]
function terminationKind(reason) {
  if (!reason) return null
  return TERMINATION_KINDS.find(k => k.re.test(reason)) || { key: 'other', label: 'Otro', icon: HelpCircle, color: '#9ca3af' }
}
function TerminationBadge({ reason }) {
  const k = terminationKind(reason)
  if (!k) return <span style={{ color:'var(--text-muted)' }}>—</span>
  const Icon = k.icon
  return (
    <span className="conv-term" title={reason} aria-label={`Fin de llamada: ${k.label}. ${reason}`}
      style={{ display:'inline-flex', alignItems:'center', gap:5, fontSize:11, color:'var(--text-secondary)', whiteSpace:'nowrap' }}>
      <Icon size={13} style={{ color:k.color, flexShrink:0 }} />
      <span className="conv-term-label">{k.label}</span>
    </span>
  )
}
// Nombre del cliente. Antonio lo trae como customerName; Ana (afiliado encontrado) como customer_full_name
// o nombre + apellido. Si no hay nombre devuelve null — NUNCA se rellena con el título ni el resultado.
function clientName(row) {
  return dv(row, 'customerName')
    || dv(row, 'customer_full_name')
    || [dv(row, 'customer_first_name'), dv(row, 'customer_last_name')].filter(Boolean).join(' ')
    || null
}
function getStarted(row) { return row.started_at || row.created_at || null }
function getEnded(row) {
  if (row.ended_at) return row.ended_at
  if (row.started_at && row.duration_secs)
    return new Date(new Date(row.started_at).getTime() + row.duration_secs * 1000).toISOString()
  return null
}

// ── CSV export ────────────────────────────────────────────────────────────────
function exportCSV(rows, isInbound, tz) {
  const headers = ['Inicio','Fin','Cliente','Teléfono','N° Servicio','Tipo Servicio',
    'Técnico','Visita','Hora Visita','Dirección','Título EL',
    'Outcome','Fin de llamada','Duración','Mensajes','Razón Cancelación','Llamada Exitosa','Conversation ID',
    'Resumen','HeliosPO','Llamada de prueba']
  const data = [...rows]
    .sort((a,b) => new Date(getStarted(b)||0) - new Date(getStarted(a)||0))
    .map(r => [
      fmtDTcsv(getStarted(r), tz), fmtDTcsv(getEnded(r), tz),
      clientName(r)||'', r.caller_id||dv(r,'phone')||'',
      serviceNumber(r)||'', dv(r,'serviceType')||'',
      dv(r,'technicianName')||'', dv(r,'visitDateText')||'',
      dv(r,'visitTime')||'', dv(r,'address')||'',
      r.call_summary_title||'',
      isInbound ? anaOutcome(r).label : (OUTCOME_LABELS[r.outcome]||r.outcome||''),
      r.termination_reason||'',
      fmtDuration(r.duration_secs), r.message_count??'',
      r.cancellation_reason||'',
      isInbound ? (r.outcome_type ? (r.outcome_type.is_success?'Sí':'No') : '') : (r.call_successful===true?'Sí':r.call_successful===false?'No':''),
      r.conversation_id||'',
      r.transcript_summary||'',
      serviceNumber(r) ? HELIOS_URL+serviceNumber(r) : '',
      r.is_test ? 'Sí' : '',
    ])
  const esc = v => `"${String(v).replace(/"/g,'""')}"`
  const csv = [headers,...data].map(r=>r.map(esc).join(',')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'}))
  a.download = `conversaciones_${tz ? todayIn(tz) : new Date().toISOString().slice(0,10)}.csv`
  a.click()
}

// ── Sort header ───────────────────────────────────────────────────────────────
function SortTh({ label, field, sort, onSort, className }) {
  const active = sort.field === field
  const Icon = active ? (sort.asc ? ChevronUp : ChevronDown) : ChevronsUpDown
  return (
    <th className={`text-left px-3 py-2.5 text-xs font-medium text-gray-400 cursor-pointer select-none hover:text-gray-700 whitespace-nowrap ${className||''}`}
      onClick={() => onSort(field)}>
      <span className="inline-flex items-center gap-1">
        {label}<Icon size={11} className={active?'text-gray-600':'text-gray-300'} />
      </span>
    </th>
  )
}

// ── Input util ────────────────────────────────────────────────────────────────
function FilterInput({ icon: Icon, value, onChange, placeholder, type='text', className }) {
  return (
    <div className={`relative ${className||''}`}>
      {Icon && <Icon size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />}
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full border border-gray-200 rounded-md text-sm text-gray-700 focus:outline-none focus:ring-1 focus:ring-gray-300 py-1.5 ${Icon?'pl-8 pr-3':'px-3'}`}
      />
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
// Reproductor de grabación. key={conversation_id} fuerza un <audio> nuevo al
// cambiar de conversación; onError muestra el fallo en vez de dejar el
// reproductor muerto (antes un 404/500 del endpoint no se veía).
function AudioPlayer({ conversationId }) {
  const [src, setSrc] = useState(null)
  const [state, setState] = useState('loading')   // loading | ready | failed
  useEffect(() => {
    const ctrl = new AbortController()
    let url = null
    setState('loading'); setSrc(null)
    fetchConversationAudioBlobUrl(conversationId, ctrl.signal)
      .then(u => { url = u; setSrc(u); setState('ready') })
      .catch(e => { if (e.name !== 'AbortError') setState('failed') })
    return () => { ctrl.abort(); if (url) URL.revokeObjectURL(url) }
  }, [conversationId])
  return (
    <div>
      {state === 'loading' && (
        <div style={{ display:'flex', alignItems:'center', gap:8, fontSize:11, color:'var(--text-muted)', height:36 }}>
          <Spinner size={16} label="Cargando grabación" /> Cargando grabación…
        </div>
      )}
      {state === 'ready' && (
        <audio controls preload="metadata" src={src} style={{ width:'100%', height:36, borderRadius:6 }} onError={() => setState('failed')}>
          Tu navegador no soporta audio.
        </audio>
      )}
      {state === 'failed' && (
        <p style={{ fontSize:11, color:'var(--danger, #dc2626)', marginTop:6 }}>No se pudo cargar la grabación.</p>
      )}
    </div>
  )
}


export default function Conversations() {
  const stc = useSTC()                  // re-render + recarga cuando cambia el umbral
  const { selectedAgent } = useAgent()
  const AGENT_ID = selectedAgent.id
  const isInbound = !!selectedAgent.inbound   // agentes de llamadas entrantes con resultados de negocio (Ana, Karla)
  const tz = isInbound ? (selectedAgent.tz || null) : null   // Ana: días en hora de Puerto Rico; Antonio: sin cambios
  const nowDay = () => tz ? todayIn(tz) : today()
  const presetFrom = (days) => { if (tz) return addDays(nowDay(), -days); const d = new Date(); d.setDate(d.getDate() - days); return d.toISOString().slice(0,10) }
  const isMobile = useIsMobile()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [anaType, setAnaType] = useState('')   // filtro por resultado (solo Ana, local)
  const [allRows,  setAllRows]  = useState([])
  const [loading,  setLoading]  = useState(true)
  const [selected,     setSelected]     = useState(null)
  const [heliosStatus, setHeliosStatus] = useState(null)
  const [heliosLoading,setHeliosLoading]= useState(false)
  const [sort,     setSort]     = useState({ field: 'started_at', asc: false })
  const [page,     setPage]     = useState(1)

  // Filtros
  const [search,    setSearch]    = useState('')
  const [outcome,   setOutcome]   = useState('')
  const [dateFrom,  setDateFrom]  = useState(nowDay())
  const [dateTo,    setDateTo]    = useState(nowDay())

  const searchRef = useRef(null)

  // Si se cambia de agente (Ana ↔ Antonio) el "hoy" cambia de zona: se reinicia el rango.
  const firstTz = useRef(true)
  useEffect(() => {
    if (firstTz.current) { firstTz.current = false; return }
    setDateFrom(nowDay()); setDateTo(nowDay())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tz])

  // Fetch Helios status when a conversation is selected
  useEffect(() => {
    if (!selected) { setHeliosStatus(null); return }
    const svcNum = dv(selected, 'serviceNumber')
    if (!svcNum) { setHeliosStatus(null); return }
    setHeliosStatus(null)
    setHeliosLoading(true)
    getHeliosServiceStatus(svcNum)
      .then(d => setHeliosStatus(d.helios_status || null))
      .catch(() => setHeliosStatus(null))
      .finally(() => setHeliosLoading(false))
  }, [selected])

  // Cargar todos los datos del rango de fechas
  const load = useCallback(async () => {
    setLoading(true)
    beginActivity()
    setPage(1)
    setSelected(null)
    try {
      let all = [], cursor = undefined, pages = 0
      do {
        const res = await getConversations({
          agent_id: AGENT_ID,
          outcome:  isInbound ? undefined : (outcome || undefined),
          from:     dateFrom,
          to:       dateTo,
          limit:    100,
          // Paginación por desplazamiento (el cursor por created_at
          // saltaba/duplicaba filas).
          paginate: 'offset',
          tz:       tz || undefined,
          cursor,
        })
        all = [...all, ...(res.conversations || [])]
        cursor = res.next_cursor
      } while (cursor && ++pages < 100)

      // Si entra una llamada nueva mientras se pagina, el desplazamiento puede
      // repetir una fila en el borde: se deduplica por id.
      all = [...new Map(all.map(r => [r.id, r])).values()]

      setAllRows(all)
    } catch(e) { console.error(e) }
    finally { setLoading(false); endActivity() }
  }, [outcome, dateFrom, dateTo, AGENT_ID, isInbound, tz, stc])

  useEffect(() => { load() }, [load])

  // Filtro de búsqueda local
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const base = isInbound && anaType ? allRows.filter(r => anaOutcome(r).key === anaType) : allRows
    if (!q) return base
    return base.filter(r => {
      const name    = (clientName(r) || '').toLowerCase()
      const phone   = (r.caller_id || dv(r,'phone') || '').toLowerCase()
      const service = (dv(r,'serviceType') || '').toLowerCase()
      const svcNum  = String(serviceNumber(r) || '').toLowerCase()
      const title   = (r.call_summary_title || '').toLowerCase()
      const convId  = (r.conversation_id || '').toLowerCase()
      return name.includes(q) || phone.includes(q) || service.includes(q) ||
             svcNum.includes(q) || title.includes(q) || convId.includes(q)
    })
  }, [allRows, search, isInbound, anaType])

  // ── Llamadas de prueba ── se ven en la lista pero no cuentan en métricas
  const realRows  = useMemo(() => allRows.filter(r => !r.is_test), [allRows])
  const testCount = allRows.length - realRows.length
  const [testSaving, setTestSaving] = useState({})
  const [testError,  setTestError]  = useState(null)

  async function toggleTest(row, isTest) {
    if (!row?.id || testSaving[row.id]) return
    const patch = (r) => r.id === row.id ? { ...r, is_test: isTest } : r
    setTestError(null)
    setTestSaving(m => ({ ...m, [row.id]: true }))
    setAllRows(rows => rows.map(patch))                       // optimista
    setSelected(sel => sel?.id === row.id ? patch(sel) : sel)
    try {
      const saved = await setTestCall(row.id, isTest)
      const merge = (r) => r.id === row.id ? { ...r, ...saved } : r
      setAllRows(rows => rows.map(merge))
      setSelected(sel => sel?.id === row.id ? merge(sel) : sel)
    } catch (e) {
      const undo = (r) => r.id === row.id ? { ...r, is_test: !isTest } : r
      setAllRows(rows => rows.map(undo))
      setSelected(sel => sel?.id === row.id ? undo(sel) : sel)
      setTestError(e?.message || 'No se pudo marcar la llamada de prueba')
    } finally {
      setTestSaving(m => { const n = { ...m }; delete n[row.id]; return n })
    }
  }

  const anaTypeOptions = useMemo(() => {
    if (!isInbound) return []
    const m = new Map()
    for (const r of allRows) { const o = anaOutcome(r); m.set(o.key, o.label) }
    return [...m].map(([value, label]) => ({ value, label }))
  }, [allRows, isInbound])

  // Sort local
  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      let va, vb
      if (sort.field === 'started_at') {
        va = new Date(getStarted(a)||0).getTime()
        vb = new Date(getStarted(b)||0).getTime()
      } else if (sort.field === 'ended_at') {
        va = new Date(getEnded(a)||0).getTime()
        vb = new Date(getEnded(b)||0).getTime()
      } else {
        va = a[sort.field] ?? ''
        vb = b[sort.field] ?? ''
      }
      return sort.asc ? (va > vb ? 1 : -1) : (va < vb ? 1 : -1)
    })
  }, [filtered, sort])

  // Paginación
  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE))
  const pageRows   = sorted.slice((page-1)*PAGE_SIZE, page*PAGE_SIZE)

  function handleSort(field) {
    setSort(prev => prev.field === field ? { field, asc: !prev.asc } : { field, asc: false })
    setPage(1)
  }

  function handleSearchChange(v) { setSearch(v); setPage(1) }

  function resetFilters() {
    setSearch(''); setOutcome(''); setAnaType(''); setDateFrom(nowDay()); setDateTo(nowDay()); setPage(1)
  }

  const hasFilters = search || outcome || anaType || dateFrom !== nowDay() || dateTo !== nowDay()

  const B = '0.5px solid var(--border)'

  return (
    <div className="flex h-full" style={{ background:'#f5f5f3' }}>
      <div className="flex-1 flex flex-col overflow-hidden">

        {/* ── Barra compacta (solo Ana, móvil): título + búsqueda + filtros plegables ── */}
        {isInbound && isMobile && (
          <div style={{ background:'var(--surface-2)', borderBottom: B, padding:'8px 12px', flexShrink:0 }}>
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
              <div style={{ position:'relative', flex:1, minWidth:0 }}>
                <Search size={14} style={{ position:'absolute', left:10, top:'50%', transform:'translateY(-50%)', color:'var(--text-muted)' }} />
                <input value={search} onChange={e => handleSearchChange(e.target.value)} placeholder="Buscar…"
                  style={{ width:'100%', paddingLeft:30, paddingRight:search?30:10, height:38, border: B, borderRadius:8, background:'var(--surface-2)', color:'var(--text-primary)', outline:'none' }} />
                {search && (
                  <button onClick={() => handleSearchChange('')} style={{ position:'absolute', right:8, top:'50%', transform:'translateY(-50%)', background:'none', border:'none', color:'var(--text-muted)', padding:0 }}><X size={14} /></button>
                )}
              </div>
              <button onClick={() => setFiltersOpen(o => !o)} aria-label="Filtros"
                style={{ position:'relative', width:38, height:38, display:'flex', alignItems:'center', justifyContent:'center', border: B, borderRadius:8, background: filtersOpen?'var(--text-primary)':'var(--surface-2)', color: filtersOpen?'var(--surface-2)':'var(--text-secondary)' }}>
                <SlidersHorizontal size={16} />
                {hasFilters && !filtersOpen && <span style={{ position:'absolute', top:6, right:6, width:7, height:7, borderRadius:'50%', background:'#dc2626' }} />}
              </button>
              <SyncButton agentId={AGENT_ID} onDone={load} compact />
              <button onClick={() => exportCSV(sorted, isInbound, tz)} disabled={sorted.length===0} aria-label="Exportar CSV"
                style={{ width:38, height:38, display:'flex', alignItems:'center', justifyContent:'center', border: B, borderRadius:8, background:'var(--surface-2)', color:'var(--text-secondary)', opacity:sorted.length===0?0.4:1 }}>
                <Download size={16} />
              </button>
            </div>

            {filtersOpen && (
              <div style={{ display:'flex', flexDirection:'column', gap:8, marginTop:8 }}>
                <select value={anaType} onChange={e => { setAnaType(e.target.value); setPage(1) }}
                  style={{ height:38, padding:'0 10px', border: B, borderRadius:8, background:'var(--surface-2)', color:'var(--text-secondary)' }}>
                  <option value="">Todos los resultados</option>
                  {anaTypeOptions.map(o => <option key={o.value} value={o.value}>{anaShortLabel(o.label)}</option>)}
                </select>
                <div style={{ display:'flex', gap:6 }}>
                  {PRESETS.map(p => {
                    const pFrom = presetFrom(p.days), pTo = nowDay()
                    const active = dateFrom === pFrom && dateTo === pTo
                    return (
                      <button key={p.label} onClick={() => { setDateFrom(pFrom); setDateTo(pTo); setPage(1) }}
                        style={{ flex:1, height:36, borderRadius:8, border: B, fontSize:13, fontWeight: active?600:400, background: active?'var(--text-primary)':'var(--surface-2)', color: active?'var(--surface-2)':'var(--text-secondary)' }}>
                        {p.label}
                      </button>
                    )
                  })}
                </div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                  <input type="date" value={dateFrom} aria-label="Desde" onChange={e => { setDateFrom(e.target.value); setPage(1) }}
                    style={{ height:38, padding:'0 8px', border: B, borderRadius:8, background:'var(--surface-2)', color:'var(--text-secondary)', minWidth:0 }} />
                  <input type="date" value={dateTo} aria-label="Hasta" onChange={e => { setDateTo(e.target.value); setPage(1) }}
                    style={{ height:38, padding:'0 8px', border: B, borderRadius:8, background:'var(--surface-2)', color:'var(--text-secondary)', minWidth:0 }} />
                </div>
                {hasFilters && (
                  <button onClick={resetFilters} style={{ alignSelf:'flex-start', fontSize:12, color:'var(--text-muted)', background:'none', border:'none', textDecoration:'underline', padding:0 }}>Limpiar filtros</button>
                )}
              </div>
            )}

            <div style={{ marginTop:6, fontSize:11, color:'var(--text-muted)' }}>
              {loading ? 'Cargando...' : `${sorted.length} resultado${sorted.length!==1?'s':''}${totalPages>1?` · Pág. ${page}/${totalPages}`:''}`}
            </div>
          </div>
        )}

        {/* ── Barra de filtros ─────────────────────────────────────────────── */}
        {!(isInbound && isMobile) && (
        <div className="conv-filterbar" style={{ background:'var(--surface-2)', borderBottom: B, padding:'12px 20px', flexShrink:0 }}>
          <div className="page-header" style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:10 }}>
            <h1 style={{ fontSize:15, fontWeight:600, color:'var(--text-primary)' }}>Conversaciones</h1>
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
              {hasFilters && (
                <button onClick={resetFilters}
                  style={{ fontSize:11, color:'var(--text-muted)', background:'none', border:'none', cursor:'pointer', textDecoration:'underline' }}>
                  Limpiar filtros
                </button>
              )}
              <STCSelector />
              {isInbound && <SyncButton agentId={AGENT_ID} onDone={load} />}
              <button onClick={() => exportCSV(sorted, isInbound, tz)} disabled={sorted.length===0}
                style={{ display:'flex', alignItems:'center', gap:5, fontSize:12, fontWeight:500, padding:'5px 12px', border: B, borderRadius:6, background:'var(--surface-2)', color:'var(--text-secondary)', cursor:'pointer', opacity:sorted.length===0?0.4:1 }}>
                <Download size={13} /> CSV
              </button>
            </div>
          </div>

          <div className="conv-filters" style={{ display:'grid', gridTemplateColumns:'1fr auto auto auto auto auto', gap:8, alignItems:'center' }}>
            {/* Búsqueda texto */}
            <div style={{ position:'relative' }}>
              <Search size={13} style={{ position:'absolute', left:10, top:'50%', transform:'translateY(-50%)', color:'var(--text-muted)' }} />
              <input
                ref={searchRef}
                value={search}
                onChange={e => handleSearchChange(e.target.value)}
                placeholder="Buscar por nombre, teléfono, servicio, título..."
                style={{ width:'100%', paddingLeft:30, paddingRight:search?30:10, paddingTop:6, paddingBottom:6, fontSize:12, border: B, borderRadius:6, background:'var(--surface-2)', color:'var(--text-primary)', outline:'none' }}
              />
              {search && (
                <button onClick={() => handleSearchChange('')}
                  style={{ position:'absolute', right:8, top:'50%', transform:'translateY(-50%)', background:'none', border:'none', cursor:'pointer', color:'var(--text-muted)', padding:0 }}>
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Outcome */}
            <select value={isInbound ? anaType : outcome}
              onChange={e => { isInbound ? setAnaType(e.target.value) : setOutcome(e.target.value); setPage(1) }}
              style={{ fontSize:12, padding:'6px 10px', border: B, borderRadius:6, background:'var(--surface-2)', color:'var(--text-secondary)', outline:'none', cursor:'pointer' }}>
              <option value="">{isInbound ? 'Todos los resultados' : 'Todos los outcomes'}</option>
              {(isInbound ? anaTypeOptions : OUTCOMES).map(o => <option key={o.value} value={o.value}>{isInbound ? anaShortLabel(o.label) : o.label}</option>)}
            </select>

          {/* Presets rápidos */}
            <div style={{ display:'flex', alignItems:'center', gap:4 }}>
              {PRESETS.map(p => {
                const pFrom = presetFrom(p.days)
                const pTo   = nowDay()
                const active = dateFrom === pFrom && dateTo === pTo
                return (
                  <button key={p.label}
                    onClick={() => { setDateFrom(pFrom); setDateTo(pTo); setPage(1) }}
                    style={{ fontSize:11, padding:'5px 10px', borderRadius:6, border: B, cursor:'pointer', fontWeight: active?600:400, background: active?'var(--text-primary)':'var(--surface-2)', color: active?'var(--surface-2)':'var(--text-secondary)', transition:'all 0.1s' }}>
                    {p.label}
                  </button>
                )
              })}
            </div>

            {/* Desde */}
            <div style={{ display:'flex', alignItems:'center', gap:4 }}>
              <span style={{ fontSize:11, color:'var(--text-muted)', whiteSpace:'nowrap' }}>Desde</span>
              <input type="date" value={dateFrom} onChange={e => { setDateFrom(e.target.value); setPage(1) }}
                style={{ fontSize:12, padding:'6px 8px', border: B, borderRadius:6, background:'var(--surface-2)', color:'var(--text-secondary)', outline:'none', cursor:'pointer' }} />
            </div>

            {/* Hasta */}
            <div style={{ display:'flex', alignItems:'center', gap:4 }}>
              <span style={{ fontSize:11, color:'var(--text-muted)', whiteSpace:'nowrap' }}>Hasta</span>
              <input type="date" value={dateTo} onChange={e => { setDateTo(e.target.value); setPage(1) }}
                style={{ fontSize:12, padding:'6px 8px', border: B, borderRadius:6, background:'var(--surface-2)', color:'var(--text-secondary)', outline:'none', cursor:'pointer' }} />
            </div>

            {/* Botón aplicar */}
            <button onClick={load}
              style={{ fontSize:12, fontWeight:500, padding:'6px 14px', borderRadius:6, background:'var(--text-primary)', color:'var(--surface-2)', border:'none', cursor:'pointer', whiteSpace:'nowrap' }}>
              Buscar
            </button>
          </div>

          {/* Resumen de resultados */}
          <div style={{ marginTop:8, fontSize:11, color:'var(--text-muted)' }}>
            {loading ? 'Cargando...' : `${sorted.length} resultado${sorted.length!==1?'s':''} · Página ${page} de ${totalPages}`}
          </div>

        </div>
        )}

        {/* ── Tabla ────────────────────────────────────────────────────────── */}
        <div className="flex-1 overflow-auto" style={{ overflowX: 'auto' }}>

          {testError && (
            <div role="alert" style={{ margin:'8px 20px', padding:'8px 12px', borderRadius:8, fontSize:12, background:'var(--surface-danger, #fef2f2)', color:'var(--text-danger, #b91c1c)', display:'flex', justifyContent:'space-between', gap:12 }}>
              <span>No se pudo marcar la llamada de prueba: {testError}</span>
              <button onClick={() => setTestError(null)} aria-label="Cerrar" style={{ background:'none', border:'none', cursor:'pointer', color:'inherit' }}><X size={13} /></button>
            </div>
          )}
          {/* Distribución de outcomes — sticky dentro del scroll container */}
          {!loading && allRows.length > 0 && isInbound && (
            <div style={{ position: isMobile ? 'static' : 'sticky', top:0, zIndex:15, background:'var(--surface-2)', borderBottom: B, padding: isMobile ? '6px 12px' : '8px 20px', display:'flex', gap:6, overflowX:'auto', WebkitOverflowScrolling:'touch' }}>
              {ANA_GROUPS.map(g => {
                const n = realRows.filter(r => anaGroup(anaOutcome(r)) === g.label).length
                const pct = realRows.length ? Math.round((n / realRows.length) * 100) : 0
                return (
                  <span key={g.label} style={{ flexShrink:0, display:'inline-flex', alignItems:'center', gap:6, padding:'4px 10px', border: B, borderRadius:999, background:'var(--surface-1)', fontSize:12, color:'var(--text-secondary)', whiteSpace:'nowrap' }}>
                    <span style={{ width:7, height:7, borderRadius:'50%', background:g.color }} />
                    {g.label} <strong style={{ color:'var(--text-primary)' }}>{n}</strong>
                    <span style={{ color:'var(--text-muted)' }}>({pct}%)</span>
                  </span>
                )
              })}
              {testCount > 0 && (
                <span title="Llamadas marcadas como prueba: no cuentan en ninguna métrica" style={{ flexShrink:0, display:'inline-flex', alignItems:'center', gap:6, padding:'4px 10px', border:'0.5px dashed var(--border)', borderRadius:999, fontSize:12, color:'var(--text-muted)', whiteSpace:'nowrap' }}>
                  <FlaskConical size={12} /> Pruebas <strong style={{ color:'var(--text-secondary)' }}>{testCount}</strong>
                  <span>(fuera de métricas)</span>
                </span>
              )}
            </div>
          )}
          {!loading && allRows.length > 0 && !isInbound && (
            <div style={{ position:'sticky', top:0, zIndex:15, background:'var(--surface-2)', borderBottom: B, padding:'8px 20px', display:'flex', gap:8, flexWrap:'wrap' }}>
              {OUTCOME_GROUPS.map(group => {
                const groupTotal = group.outcomes.reduce((acc, o) => acc + allRows.filter(r => r.outcome === o).length, 0)
                const groupPct = allRows.length ? Math.round((groupTotal / allRows.length) * 100) : 0
                return (
                  <div key={group.label} style={{ background:'var(--surface-1)', border: B, borderRadius:8, padding:'8px 12px', minWidth:160, flex:1 }}>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:6 }}>
                      <span style={{ fontSize:10, fontWeight:600, textTransform:'uppercase', letterSpacing:'0.05em', color:'var(--text-muted)' }}>{group.label}</span>
                      <span style={{ fontSize:12, fontWeight:600, color:'var(--text-primary)' }}>{groupPct}%</span>
                    </div>
                    <div style={{ display:'flex', gap:3, marginBottom:6, height:4, borderRadius:3, overflow:'hidden', background:'var(--border)' }}>
                      {group.outcomes.map(o => {
                        const cnt = allRows.filter(r => r.outcome === o).length
                        const w = allRows.length ? (cnt / allRows.length) * 100 : 0
                        return w > 0 ? <div key={o} style={{ width:`${w}%`, background:group.colors[o], height:'100%' }} title={`${group.labels[o]}: ${cnt}`} /> : null
                      })}
                    </div>
                    <div style={{ display:'flex', flexWrap:'wrap', gap:'4px 8px' }}>
                      {group.outcomes.map(o => {
                        const cnt = allRows.filter(r => r.outcome === o).length
                        if (cnt === 0) return null
                        const pct = allRows.length ? Math.round((cnt / allRows.length) * 100) : 0
                        return (
                          <span key={o} style={{ fontSize:10, color:'var(--text-secondary)', display:'flex', alignItems:'center', gap:3 }}>
                            <span style={{ width:6, height:6, borderRadius:'50%', background:group.colors[o], flexShrink:0, display:'inline-block' }} />
                            {group.labels[o]} <strong style={{ color:'var(--text-primary)' }}>{cnt}</strong>
                            <span style={{ color:'var(--text-muted)' }}>({pct}%)</span>
                          </span>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          <table className="conv-table" style={{ width:'100%', borderCollapse:'collapse', fontSize:12 }}>
            <thead style={{ position:'sticky', top:0, background:'var(--surface-2)', zIndex:14, boxShadow:'0 1px 0 var(--border)' }}>
              <tr style={{ borderBottom: B }}>
                <SortTh label="Inicio"    field="started_at" sort={sort} onSort={handleSort} className="pl-5" />
                <SortTh label="Fin"       field="ended_at"   sort={sort} onSort={handleSort} className="conv-col-fin" />
                <th className="text-left px-3 py-2.5 text-xs font-medium text-gray-400 whitespace-nowrap">Cliente</th>
                <th className="text-left px-3 py-2.5 text-xs font-medium text-gray-400 whitespace-nowrap">Título</th>
                <th className="text-left px-3 py-2.5 text-xs font-medium text-gray-400 whitespace-nowrap">Teléfono</th>
                <th className="text-left px-3 py-2.5 text-xs font-medium text-gray-400 whitespace-nowrap">Servicio</th>
                <th className="text-left px-3 py-2.5 text-xs font-medium text-gray-400 whitespace-nowrap">Outcome</th>
                <th className="text-left px-3 py-2.5 text-xs font-medium text-gray-400 whitespace-nowrap" title="Cómo terminó la llamada">Cierre</th>
                <SortTh label="Duración"  field="duration_secs" sort={sort} onSort={handleSort} />
                <th className="text-left px-3 py-2.5 text-xs font-medium text-gray-400 whitespace-nowrap">Msgs</th>
                {isInbound && <th className="text-center px-3 py-2.5 text-xs font-medium text-gray-400 whitespace-nowrap" title="Marca la llamada como prueba: deja de contar en todas las métricas">Prueba</th>}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={isInbound ? 10 : 9} style={{ textAlign:'center', padding:'3.5rem 1rem', color:'var(--text-muted)', fontSize:12 }}>
                  <span style={{ display:'inline-flex', flexDirection:'column', alignItems:'center', gap:12 }}><Spinner size={34} label="Cargando" />{allRows.length > 0 ? 'Actualizando…' : 'Cargando conversaciones…'}</span>
                </td></tr>
              )}
              {!loading && pageRows.length === 0 && (
                <tr><td colSpan={isInbound ? 10 : 9} style={{ textAlign:'center', padding:'3rem', color:'var(--text-muted)', fontSize:13 }}>Sin resultados para los filtros seleccionados</td></tr>
              )}
              {pageRows.map((row,i) => (
                <tr key={row.id||i}
                  onClick={() => setSelected(selected?.id===row.id?null:row)}
                  style={{ borderBottom: B, cursor:'pointer', background: selected?.id===row.id?'var(--surface-1)':'transparent', opacity: row.is_test ? 0.55 : 1 }}
                  onMouseEnter={e => { if(selected?.id!==row.id) e.currentTarget.style.background='var(--surface-1)' }}
                  onMouseLeave={e => { if(selected?.id!==row.id) e.currentTarget.style.background='transparent' }}>
                  <td style={{ padding:'8px 12px 8px 20px', color:'var(--text-muted)', whiteSpace:'nowrap' }}>{fmtDT(getStarted(row), tz)}</td>
                  <td className="conv-col-fin" style={{ padding:'8px 12px', color:'var(--text-muted)', whiteSpace:'nowrap' }}>{fmtDT(getEnded(row), tz)}</td>
                  <td style={{ padding:'8px 12px', color:'var(--text-primary)', fontWeight:500, whiteSpace:'nowrap' }}>
                    {clientName(row)||'—'}
                    {isInbound && <span className="conv-cell-phone">{row.caller_id||dv(row,'phone')||''}</span>}
                  </td>
                  <td style={{ padding:'8px 12px', color:'var(--text-muted)', maxWidth:160, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }} title={row.call_summary_title||''}>{row.call_summary_title||'—'}</td>
                  <td style={{ padding:'8px 12px', fontFamily:'var(--font-mono)', color:'var(--text-muted)' }}>{row.caller_id||dv(row,'phone')||'—'}</td>
                  <td style={{ padding:'8px 12px', color:'var(--text-secondary)' }}>{isInbound
                    ? (serviceNumber(row)
                        ? <a href={HELIOS_URL+serviceNumber(row)} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} title="Abrir el servicio en Helios"
                            style={{ color:'var(--text-accent)', fontWeight:500, textDecoration:'none', fontVariantNumeric:'tabular-nums' }}>{serviceNumber(row)}</a>
                        : '—')
                    : (dv(row,'serviceType') ? `${dv(row,'serviceNumber')} · ${dv(row,'serviceType')}` : '—')}</td>
                  <td style={{ padding:'8px 12px' }}>{isInbound ? <AnaBadge row={row} short /> : <OutcomeBadge outcome={row.outcome} />}{row.is_test && <TestBadge />}</td>
                  <td style={{ padding:'8px 12px' }}><TerminationBadge reason={row.termination_reason} /></td>
                  <td style={{ padding:'8px 12px', color:'var(--text-secondary)' }}>{fmtDuration(row.duration_secs)}</td>
                  <td style={{ padding:'8px 12px', color:'var(--text-secondary)' }}>{row.message_count??'—'}</td>
                  {isInbound && (
                    <td style={{ padding:'8px 12px', textAlign:'center' }} onClick={e => e.stopPropagation()}>
                      <input type="checkbox" checked={!!row.is_test} disabled={!!testSaving[row.id]}
                        onChange={e => toggleTest(row, e.target.checked)}
                        aria-label="Llamada de prueba" title={row.is_test ? `Prueba${row.test_marked_by ? ' · marcada por ' + row.test_marked_by : ''}` : 'Marcar como llamada de prueba'}
                        style={{ cursor: testSaving[row.id] ? 'wait' : 'pointer', width:14, height:14, accentColor:'var(--text-accent)' }} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* ── Paginación ───────────────────────────────────────────────────── */}
        {!loading && totalPages > 1 && (
          <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:6, padding:'12px 20px', borderTop: B, background:'var(--surface-2)', flexShrink:0 }}>
            <button onClick={() => setPage(1)} disabled={page===1}
              style={{ padding:'4px 8px', fontSize:12, border: B, borderRadius:5, background:'var(--surface-2)', color:page===1?'var(--text-muted)':'var(--text-secondary)', cursor:page===1?'not-allowed':'pointer', opacity:page===1?0.4:1 }}>
              «
            </button>
            <button onClick={() => setPage(p=>Math.max(1,p-1))} disabled={page===1}
              style={{ padding:'4px 8px', fontSize:12, border: B, borderRadius:5, background:'var(--surface-2)', color:page===1?'var(--text-muted)':'var(--text-secondary)', cursor:page===1?'not-allowed':'pointer', opacity:page===1?0.4:1 }}>
              <ChevronLeft size={13} />
            </button>
            {Array.from({length:totalPages}, (_,i)=>i+1)
              .filter(p => p===1 || p===totalPages || Math.abs(p-page)<=2)
              .reduce((acc,p,idx,arr) => {
                if(idx>0 && p-arr[idx-1]>1) acc.push('...')
                acc.push(p); return acc
              }, [])
              .map((p,i) => p==='...'
                ? <span key={`e${i}`} style={{ fontSize:12, color:'var(--text-muted)', padding:'0 4px' }}>…</span>
                : <button key={p} onClick={() => setPage(p)}
                    style={{ padding:'4px 9px', fontSize:12, border: B, borderRadius:5, cursor:'pointer', fontWeight:p===page?600:400, background:p===page?'var(--text-primary)':'var(--surface-2)', color:p===page?'var(--surface-2)':'var(--text-secondary)' }}>
                    {p}
                  </button>
              )
            }
            <button onClick={() => setPage(p=>Math.min(totalPages,p+1))} disabled={page===totalPages}
              style={{ padding:'4px 8px', fontSize:12, border: B, borderRadius:5, background:'var(--surface-2)', color:page===totalPages?'var(--text-muted)':'var(--text-secondary)', cursor:page===totalPages?'not-allowed':'pointer', opacity:page===totalPages?0.4:1 }}>
              <ChevronRight size={13} />
            </button>
            <button onClick={() => setPage(totalPages)} disabled={page===totalPages}
              style={{ padding:'4px 8px', fontSize:12, border: B, borderRadius:5, background:'var(--surface-2)', color:page===totalPages?'var(--text-muted)':'var(--text-secondary)', cursor:page===totalPages?'not-allowed':'pointer', opacity:page===totalPages?0.4:1 }}>
              »
            </button>
          </div>
        )}
      </div>

      {/* ── Panel de detalle ─────────────────────────────────────────────────── */}
      {selected && (
        <aside className="conv-detail" style={{ width:300, borderLeft: B, overflowY:'auto', background:'var(--surface-2)', flexShrink:0 }}>
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'12px 14px', borderBottom: B, position:'sticky', top:0, background:'var(--surface-2)', zIndex:10 }}>
            <p style={{ fontSize:13, fontWeight:600, color:'var(--text-primary)' }}>Detalle</p>
            <div style={{ display:'flex', alignItems:'center', gap:6 }}>
              {serviceNumber(selected) && (
                <a
                  href={`${HELIOS_URL}${serviceNumber(selected)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display:'inline-flex', alignItems:'center', gap:5,
                    fontSize:11, fontWeight:500, padding:'4px 8px',
                    background:'var(--surface-1)', border:'0.5px solid var(--border)',
                    borderRadius:6, color:'var(--text-accent)', textDecoration:'none',
                  }}
                >
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                    <polyline points="15 3 21 3 21 9"/>
                    <line x1="10" y1="14" x2="21" y2="3"/>
                  </svg>
                  Servicio Helios
                </a>
              )}
              <button onClick={() => setSelected(null)} style={{ background:'none', border:'none', cursor:'pointer', color:'var(--text-muted)', padding:2 }}>
                <X size={14} />
              </button>
            </div>
          </div>
          <div style={{ padding:'12px 14px' }}>

            {/* Sección — Llamada */}
            {[
              ['Conversation ID', <span style={{ fontFamily:'var(--font-mono)', fontSize:10, wordBreak:'break-all', color:'var(--text-secondary)' }}>{selected.conversation_id}</span>],
              ['Outcome',         isInbound ? <AnaBadge row={selected} /> : <OutcomeBadge outcome={selected.outcome} />],
              ...(isInbound ? [['Llamada de prueba', (
                <label style={{ display:'inline-flex', alignItems:'center', gap:8, cursor: testSaving[selected.id] ? 'wait' : 'pointer' }}>
                  <input type="checkbox" checked={!!selected.is_test} disabled={!!testSaving[selected.id]}
                    onChange={e => toggleTest(selected, e.target.checked)} style={{ width:14, height:14, accentColor:'var(--text-accent)' }} />
                  <span style={{ fontSize:12, color: selected.is_test ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                    {selected.is_test ? 'Sí — no cuenta en las métricas' : 'No'}
                  </span>
                </label>
              )]] : []),
              ...(isInbound && selected.is_test && selected.test_marked_by ? [['Marcada por', <span style={{ fontSize:11, color:'var(--text-secondary)' }}>{selected.test_marked_by}{selected.test_marked_at ? ` · ${fmtDT(selected.test_marked_at, tz)}` : ''}</span>]] : []),
              ['Inicio',          fmtDT(getStarted(selected), tz)],
              ['Fin',             fmtDT(getEnded(selected), tz)],
              ['Duración',        fmtDuration(selected.duration_secs)],
              ['Mensajes',        selected.message_count??'—'],
            ].map(([label, val]) => (
              <div key={label} style={{ marginBottom:10 }}>
                <p style={{ fontSize:10, color:'var(--text-muted)', marginBottom:2, textTransform:'uppercase', letterSpacing:'0.05em', fontWeight:500 }}>{label}</p>
                <div style={{ fontSize:12, color:'var(--text-primary)' }}>{val}</div>
              </div>
            ))}

            {/* Separador */}
            <div style={{ borderTop:'0.5px solid var(--border)', margin:'12px 0' }} />

            {/* Sección — Cliente */}
            {[
              ['Cliente',         clientName(selected)||'—'],
              ['Teléfono',        <span style={{ fontFamily:'var(--font-mono)', fontSize:11 }}>{selected.caller_id||dv(selected,'phone')||'—'}</span>],
            ].map(([label, val]) => (
              <div key={label} style={{ marginBottom:10 }}>
                <p style={{ fontSize:10, color:'var(--text-muted)', marginBottom:2, textTransform:'uppercase', letterSpacing:'0.05em', fontWeight:500 }}>{label}</p>
                <div style={{ fontSize:12, color:'var(--text-primary)' }}>{val}</div>
              </div>
            ))}

            {/* Separador */}
            <div style={{ borderTop:'0.5px solid var(--border)', margin:'12px 0' }} />

            {/* Sección — Visita */}
            {[
              ['N° de servicio',  serviceNumber(selected)||'—'],
              ['Tipo de servicio',dv(selected,'serviceType')||'—'],
              ['Técnico',         dv(selected,'technicianName')||'—'],
              ['Visita',          [dv(selected,'visitDateText'), dv(selected,'visitTime')].filter(Boolean).join(' ') || '—'],
              ['Dirección',       dv(selected,'address')||'—'],
            ].map(([label, val]) => (
              <div key={label} style={{ marginBottom:10 }}>
                <p style={{ fontSize:10, color:'var(--text-muted)', marginBottom:2, textTransform:'uppercase', letterSpacing:'0.05em', fontWeight:500 }}>{label}</p>
                <div style={{ fontSize:12, color:'var(--text-primary)' }}>{val}</div>
              </div>
            ))}

            {/* Separador */}
            <div style={{ borderTop:'0.5px solid var(--border)', margin:'12px 0' }} />

            {/* Sección — Resultado */}
            {[
              ...(selected.call_summary_title ? [['Clasificación EL', selected.call_summary_title]] : []),
              ...(selected.cancellation_reason ? [['Razón cancelación', selected.cancellation_reason]] : []),
              ...(isInbound && selected.outcome_type ? [['Resultado exitoso', <span style={{ color: selected.outcome_type.is_success?'var(--text-success)':'var(--text-muted)', fontWeight:500 }}>{selected.outcome_type.is_success?'Sí':'No'}</span>]] : []),
              ...(selected.termination_reason ? [['Fin de llamada', <span style={{ display:'inline-flex', gap:8, alignItems:'center' }}><TerminationBadge reason={selected.termination_reason} /><span style={{ fontSize:11, color:'var(--text-muted)' }}>{selected.termination_reason}</span></span>]] : []),
              ...(!isInbound && selected.call_successful !== null && selected.call_successful !== undefined ? [['Llamada exitosa', <span style={{ color: selected.call_successful?'var(--text-success)':'var(--text-danger)', fontWeight:500 }}>{selected.call_successful?'Sí':'No'}</span>]] : []),
              ...(selected.transcript_summary ? [['Resumen', <span style={{ fontSize:11, lineHeight:1.6, color:'var(--text-secondary)', display:'block' }}>{selected.transcript_summary}</span>]] : []),
            ].map(([label, val]) => (
              <div key={label} style={{ marginBottom:10 }}>
                <p style={{ fontSize:10, color:'var(--text-muted)', marginBottom:2, textTransform:'uppercase', letterSpacing:'0.05em', fontWeight:500 }}>{label}</p>
                <div style={{ fontSize:12, color:'var(--text-primary)' }}>{val}</div>
              </div>
            ))}

            {/* Status Helios */}
            <div style={{ marginBottom:10 }}>
              <p style={{ fontSize:10, color:'var(--text-muted)', marginBottom:2, textTransform:'uppercase', letterSpacing:'0.05em', fontWeight:500 }}>Status Helios</p>
              <div style={{ fontSize:12, color:'var(--text-primary)' }}>
                {heliosLoading ? (
                  <span style={{ color:'var(--text-muted)', fontStyle:'italic' }}>Consultando...</span>
                ) : heliosStatus ? (
                  <span style={{
                    display:'inline-block', padding:'2px 8px', borderRadius:4, fontSize:11, fontWeight:500,
                    background: heliosStatus === 'Active' ? '#dcfce7' : heliosStatus === 'Closed' ? '#f3f4f6' : '#fef9c3',
                    color:      heliosStatus === 'Active' ? '#15803d' : heliosStatus === 'Closed' ? '#6b7280' : '#92400e',
                  }}>
                    {heliosStatus}
                  </span>
                ) : (
                  <span style={{ color:'var(--text-muted)' }}>—</span>
                )}
              </div>
            </div>

            {/* Reproductor de audio */}
            {selected.conversation_id && selected.duration_secs > 0 && (
              <div style={{ marginTop:8 }}>
                <p style={{ fontSize:10, color:'var(--text-muted)', marginBottom:6, textTransform:'uppercase', letterSpacing:'0.05em', fontWeight:500 }}>Grabación</p>
                <AudioPlayer key={selected.conversation_id} conversationId={selected.conversation_id} />
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  )
}
