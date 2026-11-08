import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabaseQuery } from '../lib/supabase'
import { useAgent } from '../hooks/useAgent'
import { useAuth } from '../hooks/useAuth'

const APP_ID = 'af46c3bb-517f-4315-9f34-604491fe4b75'

const DIAGNOSTICO_COLORS = {
  'Aprobada': 'bg-green-100 text-green-800',
  'Requiere Revisión': 'bg-yellow-100 text-yellow-800',
  'Crítica': 'bg-red-100 text-red-800',
  'Pendiente': 'bg-gray-100 text-gray-800',
  'Evaluación Incompleta': 'bg-blue-100 text-blue-800',
}

function ScoreBadge({ score }) {
  const n = parseFloat(score)
  const color = n >= 4.5 ? 'text-green-600' : n >= 3.8 ? 'text-blue-600' : n >= 3.0 ? 'text-yellow-600' : 'text-red-600'
  return <span className={`font-bold ${color}`}>{n.toFixed(2)}</span>
}

function AuditRow({ audit, onClick, selected }) {
  const diagColor = DIAGNOSTICO_COLORS[audit.diagnostico] || 'bg-gray-100 text-gray-700'
  return (
    <tr
      className={`cursor-pointer hover:bg-gray-50 transition-colors ${selected ? 'bg-blue-50' : ''}`}
      onClick={() => onClick(audit)}
    >
      <td className="px-4 py-3 text-sm font-mono text-gray-500 truncate max-w-xs">
        {audit.conversation_id}
      </td>
      <td className="px-4 py-3 text-sm text-gray-600">
        {audit.evaluated_at ? new Date(audit.evaluated_at).toLocaleDateString('es-MX', {
          day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
        }) : '—'}
      </td>
      <td className="px-4 py-3 text-center">
        <ScoreBadge score={audit.score_asr} />
      </td>
      <td className="px-4 py-3 text-center">
        <ScoreBadge score={audit.score_nlu} />
      </td>
      <td className="px-4 py-3 text-center">
        <ScoreBadge score={audit.score_ux} />
      </td>
      <td className="px-4 py-3 text-center">
        <ScoreBadge score={audit.score_tts} />
      </td>
      <td className="px-4 py-3 text-center">
        <ScoreBadge score={audit.score_resolucion} />
      </td>
      <td className="px-4 py-3 text-center text-lg font-bold">
        <ScoreBadge score={audit.score_global} />
      </td>
      <td className="px-4 py-3">
        <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${diagColor}`}>
          {audit.diagnostico}
        </span>
      </td>
      <td className="px-4 py-3 text-center text-sm text-gray-500">
        {audit.dims_bajas ?? 0}
      </td>
    </tr>
  )
}

function AuditDetail({ audit, onClose }) {
  if (!audit) return null

  const dims = [
    { label: 'ASR Ruido', val: audit.asr_ruido },
    { label: 'ASR Endpoint', val: audit.asr_endpoint },
    { label: 'ASR Barge-in', val: audit.asr_bargein },
    { label: 'ASR WER', val: audit.asr_wer },
    { label: 'NLU Intención', val: audit.nlu_intencion },
    { label: 'NLU Entidades', val: audit.nlu_entidades },
    { label: 'NLU Recovery', val: audit.nlu_recovery },
    { label: 'NLU Contexto', val: audit.nlu_contexto },
    { label: 'UX Cognitiva', val: audit.ux_cognitiva },
    { label: 'UX Frustración', val: audit.ux_frustracion },
    { label: 'UX Pacing', val: audit.ux_pacing },
    { label: 'UX Callejones', val: audit.ux_callejones },
    { label: 'TTS Prosodia', val: audit.tts_prosodia },
    { label: 'TTS Pausas', val: audit.tts_pausas },
    { label: 'TTS Pronunciación', val: audit.tts_pronunciacion },
  ]

  const resFields = [
    { label: 'Contención', val: audit.res_contencion },
    { label: 'Transferencia', val: audit.res_transferencia },
    { label: 'Contexto CTI', val: audit.res_contexto_cti },
    { label: 'Backend', val: audit.res_backend },
  ]

  const diagColor = DIAGNOSTICO_COLORS[audit.diagnostico] || 'bg-gray-100 text-gray-700'

  return (
    <div className="fixed inset-0 bg-black bg-opacity-40 z-50 flex items-start justify-end" onClick={onClose}>
      <div
        className="bg-white h-full w-full max-w-2xl overflow-y-auto shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white border-b px-6 py-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-500 font-mono">{audit.conversation_id}</p>
            <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-xs font-medium ${diagColor}`}>
              {audit.diagnostico}
            </span>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">&times;</button>
        </div>

        <div className="p-6 space-y-6">
          {/* Scores globales */}
          <div>
            <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">Scores por categoría</h3>
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: 'ASR', val: audit.score_asr, weight: '20%' },
                { label: 'NLU', val: audit.score_nlu, weight: '20%' },
                { label: 'UX', val: audit.score_ux, weight: '25%' },
                { label: 'TTS', val: audit.score_tts, weight: '10%' },
                { label: 'Resolución', val: audit.score_resolucion, weight: '25%' },
                { label: 'GLOBAL', val: audit.score_global, weight: '' },
              ].map(({ label, val, weight }) => (
                <div key={label} className={`rounded-lg border p-3 text-center ${label === 'GLOBAL' ? 'bg-gray-50 border-gray-300' : ''}`}>
                  <div className="text-xs text-gray-400">{label} {weight && <span className="text-gray-300">{weight}</span>}</div>
                  <div className="text-2xl font-bold mt-1">
                    <ScoreBadge score={val} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Dimensiones */}
          <div>
            <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">Dimensiones (1–5)</h3>
            <div className="grid grid-cols-2 gap-2">
              {dims.map(({ label, val }) => (
                <div key={label} className="flex items-center justify-between bg-gray-50 rounded px-3 py-2">
                  <span className="text-sm text-gray-600">{label}</span>
                  <span className="font-bold text-sm">
                    {val != null ? <ScoreBadge score={val} /> : '—'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Resolución y Cierre */}
          <div>
            <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">Resolución y Cierre</h3>
            <div className="grid grid-cols-2 gap-2">
              {resFields.map(({ label, val }) => {
                const color = val === 'Si' ? 'text-green-600' : val === 'No' ? 'text-red-600' : 'text-gray-400'
                return (
                  <div key={label} className="flex items-center justify-between bg-gray-50 rounded px-3 py-2">
                    <span className="text-sm text-gray-600">{label}</span>
                    <span className={`font-bold text-sm ${color}`}>{val ?? '—'}</span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Problemas y Mejoras */}
          {audit.problemas && (
            <div>
              <h3 className="text-sm font-semibold text-red-500 uppercase tracking-wide mb-2">Problemas detectados</h3>
              <p className="text-sm text-gray-700 bg-red-50 rounded p-3">{audit.problemas}</p>
            </div>
          )}
          {audit.mejoras && (
            <div>
              <h3 className="text-sm font-semibold text-blue-500 uppercase tracking-wide mb-2">Mejoras sugeridas</h3>
              <p className="text-sm text-gray-700 bg-blue-50 rounded p-3">{audit.mejoras}</p>
            </div>
          )}

          {/* Razonamiento LLM */}
          {audit.llm_reasoning && (
            <div>
              <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-2">Razonamiento del evaluador</h3>
              <p className="text-sm text-gray-600 bg-gray-50 rounded p-3 leading-relaxed">{audit.llm_reasoning}</p>
            </div>
          )}

          <div className="text-xs text-gray-400 pt-2 border-t">
            Evaluado por: {audit.evaluated_by} · {audit.evaluated_at ? new Date(audit.evaluated_at).toLocaleString('es-MX') : '—'}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function Audit() {
  const { selectedAgent } = useAgent()
  const agentId = selectedAgent?.id || null
  const [search, setSearch] = useState('')
  const [diagnosticoFilter, setDiagnosticoFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [selectedAudit, setSelectedAudit] = useState(null)
  const [page, setPage] = useState(1)
  const pageSize = 20

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['audits', agentId, APP_ID],
    queryFn: () => supabaseQuery('audits', {
      filters: { app_id: APP_ID, agent_id: agentId },
      order: 'evaluated_at.desc',
    }),
    enabled: !!agentId,
    staleTime: 60_000,
  })

  const audits = Array.isArray(data) ? data : []

  // Client-side filtering
  const filtered = audits.filter(a => {
    if (diagnosticoFilter && a.diagnostico !== diagnosticoFilter) return false
    if (search) {
      const q = search.toLowerCase()
      if (!a.conversation_id?.toLowerCase().includes(q) &&
          !a.diagnostico?.toLowerCase().includes(q) &&
          !a.problemas?.toLowerCase().includes(q)) return false
    }
    if (dateFrom && a.evaluated_at && new Date(a.evaluated_at) < new Date(dateFrom)) return false
    if (dateTo && a.evaluated_at && new Date(a.evaluated_at) > new Date(dateTo + 'T23:59:59')) return false
    return true
  })

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize)

  // Summary stats
  const total = filtered.length
  const aprobadas = filtered.filter(a => a.diagnostico === 'Aprobada').length
  const criticas = filtered.filter(a => a.diagnostico === 'Crítica').length
  const avgGlobal = total > 0
    ? (filtered.reduce((s, a) => s + parseFloat(a.score_global || 0), 0) / total).toFixed(2)
    : '—'

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Auditoría de Conversaciones</h1>
        <p className="text-gray-500 text-sm mt-1">Resultados automáticos — evaluados por LLM contra Rúbrica QA v1.0</p>
      </div>

      {/* Stats summary */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Total evaluadas', value: total, color: 'text-gray-800' },
          { label: 'Aprobadas', value: aprobadas, color: 'text-green-600' },
          { label: 'Críticas', value: criticas, color: 'text-red-600' },
          { label: 'Score promedio', value: avgGlobal, color: parseFloat(avgGlobal) >= 3.8 ? 'text-green-600' : 'text-yellow-600' },
        ].map(({ label, value, color }) => (
          <div key={label} className="bg-white rounded-xl border p-4 text-center shadow-sm">
            <div className={`text-3xl font-bold ${color}`}>{value}</div>
            <div className="text-xs text-gray-400 mt-1">{label}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border p-4 mb-4 flex flex-wrap gap-3 items-end shadow-sm">
        <div>
          <label className="block text-xs text-gray-500 mb-1">Buscar</label>
          <input
            type="text"
            placeholder="ID conversación, problemas..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
            className="border rounded-lg px-3 py-2 text-sm w-56 focus:outline-none focus:ring-2 focus:ring-blue-200"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Diagnóstico</label>
          <select
            value={diagnosticoFilter}
            onChange={e => { setDiagnosticoFilter(e.target.value); setPage(1) }}
            className="border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
          >
            <option value="">Todos</option>
            <option value="Aprobada">Aprobada</option>
            <option value="Requiere Revisión">Requiere Revisión</option>
            <option value="Crítica">Crítica</option>
            <option value="Pendiente">Pendiente</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Desde</label>
          <input
            type="date"
            value={dateFrom}
            onChange={e => { setDateFrom(e.target.value); setPage(1) }}
            className="border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Hasta</label>
          <input
            type="date"
            value={dateTo}
            onChange={e => { setDateTo(e.target.value); setPage(1) }}
            className="border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
          />
        </div>
        {(search || diagnosticoFilter || dateFrom || dateTo) && (
          <button
            onClick={() => { setSearch(''); setDiagnosticoFilter(''); setDateFrom(''); setDateTo(''); setPage(1) }}
            className="text-sm text-gray-400 hover:text-gray-600 underline self-end pb-2"
          >
            Limpiar filtros
          </button>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-20 text-gray-400">
            <svg className="animate-spin h-6 w-6 mr-3" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"/>
            </svg>
            Cargando auditorías...
          </div>
        ) : isError ? (
          <div className="flex items-center justify-center py-20 text-red-500">
            Error al cargar datos: {error?.message}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-gray-400">
            <svg className="h-12 w-12 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            <p>No se encontraron auditorías</p>
            {(search || diagnosticoFilter) && <p className="text-sm mt-1">Prueba con otros filtros</p>}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b text-xs text-gray-500 uppercase tracking-wide">
                    <th className="px-4 py-3 text-left">Conversación</th>
                    <th className="px-4 py-3 text-left">Evaluado</th>
                    <th className="px-4 py-3 text-center">ASR</th>
                    <th className="px-4 py-3 text-center">NLU</th>
                    <th className="px-4 py-3 text-center">UX</th>
                    <th className="px-4 py-3 text-center">TTS</th>
                    <th className="px-4 py-3 text-center">Resolución</th>
                    <th className="px-4 py-3 text-center">Global</th>
                    <th className="px-4 py-3 text-left">Diagnóstico</th>
                    <th className="px-4 py-3 text-center">Dims bajas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {paginated.map(audit => (
                    <AuditRow
                      key={audit.id}
                      audit={audit}
                      onClick={setSelectedAudit}
                      selected={selectedAudit?.id === audit.id}
                    />
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t text-sm text-gray-500">
                <span>Mostrando {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} de {filtered.length}</span>
                <div className="flex gap-1">
                  <button
                    disabled={page === 1}
                    onClick={() => setPage(p => p - 1)}
                    className="px-3 py-1 rounded border disabled:opacity-40 hover:bg-gray-50"
                  >
                    ‹
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                    <button
                      key={p}
                      onClick={() => setPage(p)}
                      className={`px-3 py-1 rounded border ${p === page ? 'bg-blue-500 text-white border-blue-500' : 'hover:bg-gray-50'}`}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    disabled={page === totalPages}
                    onClick={() => setPage(p => p + 1)}
                    className="px-3 py-1 rounded border disabled:opacity-40 hover:bg-gray-50"
                  >
                    ›
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <p className="text-xs text-gray-400 mt-3">
        Haz clic en cualquier fila para ver el detalle completo de la evaluación.
      </p>

      {selectedAudit && (
        <AuditDetail audit={selectedAudit} onClose={() => setSelectedAudit(null)} />
      )}
    </div>
  )
}
