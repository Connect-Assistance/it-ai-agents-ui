import { useEffect, useState, useCallback } from 'react'
import { getConversations } from '../lib/api'
import OutcomeBadge from '../components/OutcomeBadge'
import { X, Download } from 'lucide-react'

const AGENT_ID = 'cf3a5fbe-dce8-41d4-92d8-3137ec08cff1'

const OUTCOMES = [
  { value: 'confirm',      label: 'Confirmada'       },
  { value: 'cancel',       label: 'Cancelada'        },
  { value: 'reschedule',   label: 'Reagendada'       },
  { value: 'voicemail',    label: 'Buzón de voz'     },
  { value: 'no_answer',    label: 'Sin respuesta'    },
  { value: 'no_response',  label: 'Sin interacción'  },
  { value: 'wrong_number', label: 'N° equivocado'    },
  { value: 'transferred',  label: 'Transferida'      },
  { value: 'hung_up',      label: 'Colgó'            },
  { value: 'failed',       label: 'Fallida'          },
]

const OUTCOME_LABELS = Object.fromEntries(OUTCOMES.map(o => [o.value, o.label]))

function fmtDuration(secs) {
  if (!secs) return ''
  const m = Math.floor(secs / 60), s = secs % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

function fmtDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('es-CR', { month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' })
}

function fmtDateCSV(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleString('es-CR', { year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit' })
}

function dv(row, key) { return row?.dynamic_variables?.[key] || null }

// ── CSV export ────────────────────────────────────────────────────────────────
function exportCSV(rows) {
  const headers = [
    'Fecha', 'Cliente', 'Teléfono', 'N° Servicio', 'Tipo Servicio',
    'Técnico', 'Visita', 'Hora Visita', 'Dirección',
    'Outcome', 'Duración (mm:ss)', 'Mensajes', 'Razón Cancelación',
    'Llamada Exitosa', 'Conversation ID'
  ]

  // Ordenar más reciente primero
  const sorted = [...rows].sort((a, b) => {
    const da = new Date(a.started_at || a.created_at || 0)
    const db = new Date(b.started_at || b.created_at || 0)
    return db - da
  })

  const csvRows = sorted.map(r => [
    fmtDateCSV(r.started_at || r.created_at),
    dv(r, 'customerName')    || '',
    r.caller_id              || dv(r, 'phone') || '',
    dv(r, 'serviceNumber')   || '',
    dv(r, 'serviceType')     || '',
    dv(r, 'technicianName')  || '',
    dv(r, 'visitDateText')   || '',
    dv(r, 'visitTime')       || '',
    dv(r, 'address')         || '',
    OUTCOME_LABELS[r.outcome] || r.outcome || '',
    fmtDuration(r.duration_secs),
    r.message_count          ?? '',
    r.cancellation_reason    || '',
    r.call_successful === true ? 'Sí' : r.call_successful === false ? 'No' : '',
    r.conversation_id        || '',
  ])

  const escape = v => `"${String(v).replace(/"/g, '""')}"`
  const csv = [headers, ...csvRows].map(row => row.map(escape).join(',')).join('\n')
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href     = url
  a.download = `conversaciones_${new Date().toISOString().slice(0,10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export default function Conversations() {
  const [rows,     setRows]     = useState([])
  const [cursor,   setCursor]   = useState(null)
  const [hasMore,  setHasMore]  = useState(false)
  const [loading,  setLoading]  = useState(true)
  const [outcome,  setOutcome]  = useState('')
  const [selected, setSelected] = useState(null)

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
      // Sort defensivo: más reciente primero usando started_at o created_at
      const sorted = convs.sort((a, b) => {
        const da = new Date(a.started_at || a.created_at || 0)
        const db = new Date(b.started_at || b.created_at || 0)
        return db - da
      })
      setRows(prev => reset ? sorted : [...prev, ...sorted])
      setCursor(res.next_cursor)
      setHasMore(!!res.next_cursor)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [outcome, cursor])

  useEffect(() => { load(true) }, [outcome])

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
                <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Fecha</th>
                <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Cliente</th>
                <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Teléfono</th>
                <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Servicio</th>
                <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Outcome</th>
                <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Duración</th>
                <th className="text-left px-4 py-2.5 text-xs font-medium text-gray-400">Mensajes</th>
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-gray-400">Cargando...</td></tr>
              )}
              {!loading && rows.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-gray-400">Sin conversaciones</td></tr>
              )}
              {rows.map(row => (
                <tr
                  key={row.id}
                  onClick={() => setSelected(row)}
                  className={`border-b border-gray-50 hover:bg-gray-50 cursor-pointer transition-colors ${selected?.id === row.id ? 'bg-gray-50' : ''}`}
                >
                  <td className="px-4 py-2.5 text-gray-500 text-xs whitespace-nowrap">{fmtDate(row.started_at || row.created_at)}</td>
                  <td className="px-4 py-2.5 text-gray-900">{dv(row, 'customerName') || '—'}</td>
                  <td className="px-4 py-2.5 text-gray-500 font-mono text-xs">{row.caller_id || dv(row, 'phone') || '—'}</td>
                  <td className="px-4 py-2.5 text-gray-500 text-xs">{dv(row, 'serviceType') ? `${dv(row, 'serviceNumber')} · ${dv(row, 'serviceType')}` : '—'}</td>
                  <td className="px-4 py-2.5"><OutcomeBadge outcome={row.outcome} /></td>
                  <td className="px-4 py-2.5 text-gray-500">{fmtDuration(row.duration_secs)}</td>
                  <td className="px-4 py-2.5 text-gray-500">{row.message_count ?? '—'}</td>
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
            <div>
              <dt className="text-xs text-gray-400 mb-0.5">Conversation ID</dt>
              <dd className="font-mono text-xs text-gray-600 break-all">{selected.conversation_id}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400 mb-0.5">Outcome</dt>
              <dd><OutcomeBadge outcome={selected.outcome} /></dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400 mb-0.5">Fecha</dt>
              <dd className="text-gray-800">{fmtDate(selected.started_at || selected.created_at)}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400 mb-0.5">Cliente</dt>
              <dd className="text-gray-800">{dv(selected, 'customerName') || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400 mb-0.5">Teléfono</dt>
              <dd className="text-gray-800 font-mono text-xs">{selected.caller_id || dv(selected, 'phone') || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400 mb-0.5">N° de servicio</dt>
              <dd className="text-gray-800">{dv(selected, 'serviceNumber') || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400 mb-0.5">Tipo de servicio</dt>
              <dd className="text-gray-800">{dv(selected, 'serviceType') || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400 mb-0.5">Técnico</dt>
              <dd className="text-gray-800">{dv(selected, 'technicianName') || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400 mb-0.5">Visita</dt>
              <dd className="text-gray-800">{dv(selected, 'visitDateText') || '—'} {dv(selected, 'visitTime') || ''}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400 mb-0.5">Dirección</dt>
              <dd className="text-gray-800 text-xs">{dv(selected, 'address') || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400 mb-0.5">Duración</dt>
              <dd className="text-gray-800">{fmtDuration(selected.duration_secs)}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-400 mb-0.5">Mensajes</dt>
              <dd className="text-gray-800">{selected.message_count ?? '—'}</dd>
            </div>
            {selected.cancellation_reason && (
              <div>
                <dt className="text-xs text-gray-400 mb-0.5">Razón cancelación</dt>
                <dd className="text-gray-800">{selected.cancellation_reason}</dd>
              </div>
            )}
            {selected.call_successful !== null && (
              <div>
                <dt className="text-xs text-gray-400 mb-0.5">Llamada exitosa</dt>
                <dd className={selected.call_successful ? 'text-green-700' : 'text-red-600'}>
                  {selected.call_successful ? 'Sí' : 'No'}
                </dd>
              </div>
            )}
          </dl>
        </aside>
      )}
    </div>
  )
}
