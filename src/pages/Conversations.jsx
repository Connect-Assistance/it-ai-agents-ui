import { useEffect, useState, useCallback, useMemo } from 'react'
import { getConversations } from '../lib/api'
import OutcomeBadge from '../components/OutcomeBadge'
import { X, Download, ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react'

const AGENT_ID = 'cf3a5fbe-dce8-41d4-92d8-3137ec08cff1'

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

function fmtDT(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('es-CR', {
    month:'short', day:'numeric', hour:'2-digit', minute:'2-digit', second:'2-digit'
  })
}
function fmtDTcsv(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleString('es-CR', {
    year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', second:'2-digit'
  })
}
function fmtDuration(secs) {
  if (!secs) return '—'
  return `${Math.floor(secs/60)}:${String(secs%60).padStart(2,'0')}`
}
function dv(row, key) { return row?.dynamic_variables?.[key] || null }

function getStarted(row) { return row.started_at || row.created_at || null }
function getEnded(row) {
  if (row.ended_at) return row.ended_at
  if (row.started_at && row.duration_secs)
    return new Date(new Date(row.started_at).getTime() + row.duration_secs * 1000).toISOString()
  return null
}

// ── CSV ───────────────────────────────────────────────────────────────────────
function exportCSV(rows) {
  const headers = [
    'Inicio','Fin','Cliente','Teléfono','N° Servicio','Tipo Servicio',
    'Técnico','Visita','Hora Visita','Dirección',
    'Outcome','Duración','Mensajes','Razón Cancelación','Llamada Exitosa','Conversation ID'
  ]
  const data = [...rows]
    .sort((a,b) => new Date(getStarted(b)||0) - new Date(getStarted(a)||0))
    .map(r => [
      fmtDTcsv(getStarted(r)), fmtDTcsv(getEnded(r)),
      dv(r,'customerName')||'', r.caller_id||dv(r,'phone')||'',
      dv(r,'serviceNumber')||'', dv(r,'serviceType')||'',
      dv(r,'technicianName')||'', dv(r,'visitDateText')||'',
      dv(r,'visitTime')||'', dv(r,'address')||'',
      OUTCOME_LABELS[r.outcome]||r.outcome||'',
      fmtDuration(r.duration_secs), r.message_count??'',
      r.cancellation_reason||'',
      r.call_successful===true?'Sí':r.call_successful===false?'No':'',
      r.conversation_id||'',
    ])
  const esc = v => `"${String(v).replace(/"/g,'""')}"`
  const csv = [headers,...data].map(r=>r.map(esc).join(',')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'}))
  a.download = `conversaciones_${new Date().toISOString().slice(0,10)}.csv`
  a.click()
}

// ── Sort header ───────────────────────────────────────────────────────────────
function SortTh({ label, field, sort, onSort }) {
  const active = sort.field === field
  const Icon = active ? (sort.asc ? ChevronUp : ChevronDown) : ChevronsUpDown
  return (
    <th
      className="text-left px-4 py-2.5 text-xs font-medium text-gray-400 cursor-pointer select-none hover:text-gray-700 whitespace-nowrap"
      onClick={() => onSort(field)}
    >
      <span className="inline-flex items-center gap-1">
        {label}
        <Icon size={11} className={active ? 'text-gray-600' : 'text-gray-300'} />
      </span>
    </th>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function Conversations() {
  const [rows,     setRows]     = useState([])
  const [cursor,   setCursor]   = useState(null)
  const [hasMore,  setHasMore]  = useState(false)
  const [loading,  setLoading]  = useState(true)
  const [outcome,  setOutcome]  = useState('')
  const [selected, setSelected] = useState(null)
  const [sort,     setSort]     = useState({ field: 'started_at', asc: false })

  const load = useCallback(async (reset = true) => {
    setLoading(true)
    try {
      const res = await getConversations({
        agent_id: AGENT_ID,
        outcome:  outcome || undefined,
        limit:    50,
        cursor:   reset ? undefined : cursor,
      })
      const convs = res.conversations || []
      setRows(prev => reset ? convs : [...prev, ...convs])
      setCursor(res.next_cursor)
      setHasMore(!!res.next_cursor)
    } catch (err) { console.error(err) }
    finally { setLoading(false) }
  }, [outcome, cursor])

  useEffect(() => { load(true) }, [outcome])

  // Sort local
  const sorted = useMemo(() => {
    return [...rows].sort((a, b) => {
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
  }, [rows, sort])

  function handleSort(field) {
    setSort(prev => prev.field === field ? { field, asc: !prev.asc } : { field, asc: false })
  }

  return (
    <div className="flex h-full">
      {/* Table */}
      <div className="flex-1 p-6 overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-lg font-semibold text-gray-900">Conversaciones</h1>
          <div className="flex items-center gap-2">
            <select
              value={outcome}
              onChange={e => setOutcome(e.target.value)}
              className="text-sm border border-gray-200 rounded-md px-2 py-1.5 text-gray-700 focus:outline-none focus:ring-1 focus:ring-gray-300"
            >
              <option value="">Todos los outcomes</option>
              {OUTCOMES.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {outcome && (
              <button onClick={() => setOutcome('')} className="text-gray-400 hover:text-gray-600">
                <X size={14} />
              </button>
            )}
            <button
              onClick={() => exportCSV(rows)}
              disabled={rows.length === 0}
              title="Descargar CSV"
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-gray-200 rounded-md text-gray-600 hover:border-gray-400 hover:text-gray-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <Download size={13} />
              CSV
            </button>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100">
                <SortTh label="Inicio"    field="started_at" sort={sort} onSort={handleSort} />
                <SortTh label="Fin"       field="ended_at"   sort={sort} onSort={handleSort} />
                <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Cliente</th>
                <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Título</th>
                <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Teléfono</th>
                <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Servicio</th>
                <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Outcome</th>
                <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Duración</th>
                <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Msgs</th>
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 && (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-sm text-gray-400">Cargando...</td></tr>
              )}
              {!loading && rows.length === 0 && (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-sm text-gray-400">Sin conversaciones</td></tr>
              )}
              {sorted.map(row => (
                <tr
                  key={row.id}
                  onClick={() => setSelected(row)}
                  className={`border-b border-gray-50 hover:bg-gray-50 cursor-pointer transition-colors ${selected?.id===row.id?'bg-gray-50':''}`}
                >
                  <td className="px-4 py-2.5 text-gray-500 text-xs whitespace-nowrap">{fmtDT(getStarted(row))}</td>
                  <td className="px-4 py-2.5 text-gray-400 text-xs whitespace-nowrap">{fmtDT(getEnded(row))}</td>
                  <td className="px-4 py-2.5 text-gray-900 whitespace-nowrap">{dv(row,'customerName')||'—'}</td>
                  <td className="px-4 py-2.5 text-gray-400 text-xs max-w-[160px] truncate" title={row.call_summary_title||''}>{row.call_summary_title||'—'}</td>
                  <td className="px-4 py-2.5 text-gray-500 font-mono text-xs">{row.caller_id||dv(row,'phone')||'—'}</td>
                  <td className="px-4 py-2.5 text-gray-500 text-xs">{dv(row,'serviceType')?`${dv(row,'serviceNumber')} · ${dv(row,'serviceType')}`:'—'}</td>
                  <td className="px-4 py-2.5"><OutcomeBadge outcome={row.outcome} /></td>
                  <td className="px-4 py-2.5 text-gray-500">{fmtDuration(row.duration_secs)}</td>
                  <td className="px-4 py-2.5 text-gray-500">{row.message_count??'—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {hasMore && (
          <button
            onClick={() => load(false)}
            disabled={loading}
            className="mt-3 text-sm text-gray-500 hover:text-gray-900 disabled:opacity-50"
          >
            Cargar más
          </button>
        )}
      </div>

      {/* Detail panel */}
      {selected && (
        <aside className="w-80 border-l border-gray-100 p-4 overflow-y-auto bg-white flex-shrink-0">
          <div className="flex items-center justify-between mb-4">
            <p className="text-sm font-medium text-gray-900">Detalle</p>
            <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600">
              <X size={14} />
            </button>
          </div>
          <dl className="space-y-3 text-sm">
            {[
              ['Conversation ID', <span className="font-mono text-xs text-gray-600 break-all">{selected.conversation_id}</span>],
              ['Outcome',         <OutcomeBadge outcome={selected.outcome} />],
              ['Inicio',          fmtDT(getStarted(selected))],
              ['Fin',             fmtDT(getEnded(selected))],
              ['Cliente',         dv(selected,'customerName')||'—'],
              ['Teléfono',        <span className="font-mono text-xs">{selected.caller_id||dv(selected,'phone')||'—'}</span>],
              ...(selected.call_summary_title ? [['Clasificación EL', selected.call_summary_title]] : []),
              ['N° de servicio',  dv(selected,'serviceNumber')||'—'],
              ['Tipo de servicio',dv(selected,'serviceType')||'—'],
              ['Técnico',         dv(selected,'technicianName')||'—'],
              ['Visita',          `${dv(selected,'visitDateText')||'—'} ${dv(selected,'visitTime')||''}`],
              ['Dirección',       dv(selected,'address')||'—'],
              ['Duración',        fmtDuration(selected.duration_secs)],
              ['Mensajes',        selected.message_count??'—'],
              ...(selected.cancellation_reason ? [['Razón cancelación', selected.cancellation_reason]] : []),
              ...(selected.call_successful !== null ? [['Llamada exitosa', <span className={selected.call_successful?'text-green-700':'text-red-600'}>{selected.call_successful?'Sí':'No'}</span>]] : []),
              ...(selected.transcript_summary ? [['Resumen', <span className="text-xs leading-relaxed">{selected.transcript_summary}</span>]] : []),
            ].map(([label, val]) => (
              <div key={label}>
                <dt className="text-xs text-gray-400 mb-0.5">{label}</dt>
                <dd className="text-gray-800">{val}</dd>
              </div>
            ))}
          </dl>
        </aside>
      )}
    </div>
  )
}
