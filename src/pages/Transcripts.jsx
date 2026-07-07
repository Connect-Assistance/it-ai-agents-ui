import { useEffect, useState } from 'react'
import { getConversations, getConversationDetail } from '../lib/api'
import OutcomeBadge from '../components/OutcomeBadge'

const AGENT_ID = 'cf3a5fbe-dce8-41d4-92d8-3137ec08cff1'

function fmtDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('es-CR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function fmtSecs(secs) {
  if (secs == null) return null
  const m = Math.floor(secs / 60)
  const s = Math.round(secs % 60)
  return m > 0 ? `${m}:${String(s).padStart(2,'0')}` : `${s}s`
}

function dv(conv, key) {
  return conv?.dynamic_variables?.[key] || null
}

// ── Bubble ────────────────────────────────────────────────────────────────────
function Bubble({ turn }) {
  const isAgent = turn.role === 'agent'
  return (
    <div className={`flex gap-2 ${isAgent ? '' : 'flex-row-reverse'}`}>
      <div className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold mt-0.5 ${
        isAgent ? 'bg-gray-200 text-gray-600' : 'bg-gray-900 text-white'
      }`}>
        {isAgent ? 'A' : 'C'}
      </div>
      <div className="max-w-sm">
        <p className={`text-[10px] mb-1 ${isAgent ? 'text-gray-400' : 'text-right text-gray-400'}`}>
          {isAgent ? 'Antonio' : 'Cliente'}
          {turn.time_in_call_secs != null && (
            <span className="ml-1.5 text-gray-300">{fmtSecs(turn.time_in_call_secs)}</span>
          )}
        </p>
        <div className={`px-3.5 py-2.5 rounded-xl text-sm leading-relaxed ${
          isAgent
            ? 'bg-gray-100 text-gray-800 rounded-tl-none'
            : 'bg-gray-900 text-white rounded-tr-none'
        }`}>
          {turn.message}
        </div>
      </div>
    </div>
  )
}

// ── Tool call pill ────────────────────────────────────────────────────────────
function ToolCallPill({ call }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex justify-center my-1">
      <button
        onClick={() => setOpen(o => !o)}
        className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
          call.is_error
            ? 'bg-red-50 border-red-200 text-red-600'
            : 'bg-blue-50 border-blue-200 text-blue-700'
        }`}
      >
        ⚙ {call.tool_name} {call.is_error ? '✗' : '✓'}
      </button>
      {open && (
        <div className="absolute mt-7 z-10 bg-white border border-gray-200 rounded-lg shadow-lg p-3 text-xs max-w-xs">
          {call.params && (
            <div className="mb-2">
              <p className="font-medium text-gray-500 mb-1">Params</p>
              <pre className="text-gray-700 whitespace-pre-wrap">{JSON.stringify(call.params, null, 2)}</pre>
            </div>
          )}
          {call.result && (
            <div>
              <p className="font-medium text-gray-500 mb-1">Result</p>
              <pre className="text-gray-700 whitespace-pre-wrap">{JSON.stringify(call.result, null, 2)}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Transcripts page ──────────────────────────────────────────────────────────
export default function Transcripts() {
  const [conversations, setConversations] = useState([])
  const [selected,      setSelected]      = useState(null)
  const [detail,        setDetail]        = useState(null)
  const [loadingList,   setLoadingList]   = useState(true)
  const [loadingDetail, setLoadingDetail] = useState(false)

  useEffect(() => {
    getConversations({ agent_id: AGENT_ID, limit: 50 })
      .then(res => setConversations(res.conversations || []))
      .catch(console.error)
      .finally(() => setLoadingList(false))
  }, [])

  async function handleSelect(conv) {
    setSelected(conv)
    setDetail(null)
    setLoadingDetail(true)
    try {
      const res = await getConversationDetail(conv.conversation_id)
      setDetail(res)
    } catch (e) {
      console.error(e)
    } finally {
      setLoadingDetail(false)
    }
  }

  const transcript = detail?.transcript || []
  const toolCalls  = detail?.tool_calls || []
  const conv       = detail?.conversation || selected

  // Merge transcript + tool calls en orden cronológico para mostrar intercalados
  const timeline = [
    ...transcript.map(t => ({ type: 'turn', ...t, _key: `t-${t.time_in_call_secs}-${t.role}` })),
    ...toolCalls.map(tc => ({ type: 'tool', ...tc, _key: `tc-${tc.created_at}` })),
  ].sort((a, b) => {
    const aTime = a.type === 'turn' ? (a.time_in_call_secs ?? 999999) : 999998
    const bTime = b.type === 'turn' ? (b.time_in_call_secs ?? 999999) : 999998
    return aTime - bTime
  })

  return (
    <div className="flex h-full">
      {/* Lista */}
      <div className="w-72 border-r border-gray-100 overflow-y-auto flex-shrink-0">
        <div className="px-4 py-3 border-b border-gray-100">
          <p className="text-sm font-medium text-gray-900">Transcripciones</p>
        </div>
        {loadingList && <p className="px-4 py-4 text-sm text-gray-400">Cargando...</p>}
        {conversations.map(c => (
          <button
            key={c.id}
            onClick={() => handleSelect(c)}
            className={`w-full text-left px-4 py-3 border-b border-gray-50 hover:bg-gray-50 transition-colors ${selected?.id === c.id ? 'bg-gray-50' : ''}`}
          >
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-sm text-gray-900 truncate">
                {dv(c, 'customerName') || <span className="text-gray-400">Sin nombre</span>}
              </span>
              <OutcomeBadge outcome={c.outcome} />
            </div>
            <p className="text-xs text-gray-400">{fmtDate(c.started_at || c.created_at)}</p>
            {dv(c, 'serviceType') && (
              <p className="text-xs text-gray-300 mt-0.5 truncate">{dv(c, 'serviceType')}</p>
            )}
          </button>
        ))}
      </div>

      {/* Visor */}
      <div className="flex-1 overflow-y-auto">
        {!selected ? (
          <div className="flex items-center justify-center h-full text-sm text-gray-400">
            Selecciona una conversación
          </div>
        ) : (
          <>
            {/* Header del detalle */}
            <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-3 z-10">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-semibold text-gray-900">
                    {dv(conv, 'customerName') || 'Sin nombre'}
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {[dv(conv, 'serviceType'), dv(conv, 'visitDateText'), dv(conv, 'visitTime')].filter(Boolean).join(' · ') || fmtDate(selected.started_at || selected.created_at)}
                  </p>
                </div>
                <div className="text-right text-xs text-gray-400 space-y-0.5">
                  {conv?.duration_secs != null && (
                    <p>Duración: {fmtSecs(conv.duration_secs)}</p>
                  )}
                  {conv?.message_count != null && (
                    <p>{conv.message_count} mensajes</p>
                  )}
                  <p className="font-mono text-[10px] text-gray-300">{selected.conversation_id?.slice(-16)}</p>
                </div>
              </div>
            </div>

            {/* Info adicional si no hay dynamic_variables */}
            {!dv(conv, 'customerName') && (
              <div className="mx-6 mt-4 px-3 py-2.5 bg-amber-50 border border-amber-100 rounded-lg text-xs text-amber-700">
                Esta llamada fue iniciada sin variables dinámicas (prueba directa en ElevenLabs). Los datos de cliente y servicio no están disponibles.
              </div>
            )}

            {/* Tool calls summary */}
            {toolCalls.length > 0 && (
              <div className="mx-6 mt-4 flex gap-2 flex-wrap">
                {toolCalls.map((tc, i) => (
                  <span key={i} className={`text-xs px-2 py-1 rounded-full border ${
                    tc.is_error ? 'bg-red-50 border-red-200 text-red-600' : 'bg-green-50 border-green-200 text-green-700'
                  }`}>
                    ⚙ {tc.tool_name} {tc.is_error ? '✗' : '✓'}
                  </span>
                ))}
              </div>
            )}

            {/* Transcript */}
            <div className="px-6 py-4">
              {loadingDetail ? (
                <div className="space-y-3">
                  {[1,2,3].map(i => (
                    <div key={i} className={`flex gap-2 ${i % 2 === 0 ? 'flex-row-reverse' : ''}`}>
                      <div className="w-6 h-6 rounded-full bg-gray-100 animate-pulse flex-shrink-0" />
                      <div className={`h-10 rounded-xl animate-pulse bg-gray-100 ${i % 2 === 0 ? 'w-48' : 'w-64'}`} />
                    </div>
                  ))}
                </div>
              ) : transcript.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-8">Sin transcript disponible para esta conversación.</p>
              ) : (
                <div className="space-y-3 max-w-xl relative">
                  {timeline.map(item =>
                    item.type === 'turn'
                      ? <Bubble key={item._key} turn={item} />
                      : <ToolCallPill key={item._key} call={item} />
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
