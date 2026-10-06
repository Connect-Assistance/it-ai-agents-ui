import { useState } from 'react'
import { Copy, Check } from 'lucide-react'
import { STC_OPTIONS, STC_DEFAULT, useSTC, setSTC } from '../lib/stc'

const WEBHOOK_URL = import.meta.env.VITE_API_BASE_URL ? `${import.meta.env.VITE_API_BASE_URL}/webhook/elevenlabs` : '(configurar VITE_API_BASE_URL)'

export default function Settings() {
  const [copied, setCopied] = useState(false)
  const stc = useSTC()

  function copy() {
    navigator.clipboard.writeText(WEBHOOK_URL)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="p-6 max-w-2xl">
      <h1 className="text-lg font-semibold text-gray-900 mb-6">Configuración</h1>

      <div className="space-y-4">
        <div className="bg-white border border-gray-100 rounded-lg p-4">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-3">Webhook</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-xs bg-gray-50 border border-gray-100 rounded px-3 py-2 text-gray-700 truncate font-mono">
              {WEBHOOK_URL}
            </code>
            <button
              onClick={copy}
              className="p-2 text-gray-400 hover:text-gray-700 border border-gray-200 rounded-md transition-colors"
            >
              {copied ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
            </button>
          </div>
        </div>

        <div className="bg-white border border-gray-100 rounded-lg p-4">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-3">Integraciones</p>
          <div className="space-y-2">
            {[
              { label: 'Azure Functions API', url: import.meta.env.VITE_API_BASE_URL?.replace('/api','') || '(no configurada)', status: 'connected' },
              { label: 'Supabase',             url: 'https://ejttvjupvwtrrdnppdnd.supabase.co',                status: 'connected' },
              { label: 'ElevenLabs',           url: 'https://elevenlabs.io',                                   status: 'connected' },
            ].map(item => (
              <div key={item.label} className="flex items-center justify-between py-1.5">
                <span className="text-sm text-gray-700">{item.label}</span>
                <span className="flex items-center gap-1.5 text-xs text-green-600">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                  Conectado
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="bg-white border border-gray-100 rounded-lg p-4">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-1">Short Time Call (STC)</p>
          <p className="text-xs text-gray-500 mb-3">
            Excluye llamadas con duración menor al umbral seleccionado en Conversaciones, Métricas, Dashboard e Inbound.
          </p>
          <div className="flex flex-wrap gap-2">
            {STC_OPTIONS.map(s => (
              <button
                key={s}
                onClick={() => setSTC(s)}
                className={[
                  'px-3 py-1.5 rounded-full text-sm font-medium border transition-colors',
                  stc === s
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-white border-gray-200 text-gray-600 hover:border-gray-400',
                ].join(' ')}
              >
                {s}s
              </button>
            ))}
          </div>
          <p className="text-xs text-gray-400 mt-2">Valor actual: <strong>{stc}s</strong> (por defecto {STC_DEFAULT}s)</p>
        </div>

      </div>
    </div>
  )
}
