// Transcripts.jsx
import { useEffect, useState } from 'react'
import { getConversations } from '../lib/api'
import OutcomeBadge from '../components/OutcomeBadge'

const AGENT_ID = 'cf3a5fbe-dce8-41d4-92d8-3137ec08cff1'

function fmtDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('es-CR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export default function Transcripts() {
  const [conversations, setConversations] = useState([])
  const [selected,      setSelected]      = useState(null)
  const [loading,       setLoading]       = useState(true)

  useEffect(() => {
    getConversations({ agent_id: AGENT_ID, limit: 50 })
      .then(res => setConversations(res.conversations || []))
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  const transcript = selected?.raw_payload?.transcript || []

  return (
    <div className="flex h-full">
      {/* List */}
      <div className="w-72 border-r border-gray-100 overflow-y-auto">
        <div className="px-4 py-3 border-b border-gray-100">
          <p className="text-sm font-medium text-gray-900">Transcripciones</p>
        </div>
        {loading && <p className="px-4 py-4 text-sm text-gray-400">Cargando...</p>}
        {conversations.map(conv => (
          <button
            key={conv.id}
            onClick={() => setSelected(conv)}
            className={`w-full text-left px-4 py-3 border-b border-gray-50 hover:bg-gray-50 transition-colors ${selected?.id === conv.id ? 'bg-gray-50' : ''}`}
          >
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-sm text-gray-900 truncate">{conv.dynamic_variables?.customerName || '—'}</span>
              <OutcomeBadge outcome={conv.outcome} />
            </div>
            <p className="text-xs text-gray-400">{fmtDate(conv.started_at || conv.created_at)}</p>
          </button>
        ))}
      </div>

      {/* Transcript viewer */}
      <div className="flex-1 overflow-y-auto p-6">
        {!selected ? (
          <div className="flex items-center justify-center h-full text-sm text-gray-400">
            Selecciona una conversación
          </div>
        ) : (
          <>
            <div className="mb-4">
              <p className="text-sm font-medium text-gray-900">{selected.dynamic_variables?.customerName}</p>
              <p className="text-xs text-gray-400 mt-0.5">{selected.dynamic_variables?.serviceType} — {selected.dynamic_variables?.visitDateText} {selected.dynamic_variables?.visitTime}</p>
            </div>
            <div className="space-y-3 max-w-xl">
              {transcript.filter(t => t.message).map((turn, i) => (
                <div key={i} className={`flex ${turn.role === 'agent' ? 'justify-start' : 'justify-end'}`}>
                  <div className={`max-w-sm px-3.5 py-2.5 rounded-xl text-sm ${
                    turn.role === 'agent'
                      ? 'bg-gray-100 text-gray-800 rounded-tl-sm'
                      : 'bg-gray-900 text-white rounded-tr-sm'
                  }`}>
                    {turn.message}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
