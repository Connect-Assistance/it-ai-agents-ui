import { useState } from 'react'
import { triggerCall } from '../lib/api'
import { Phone, CheckCircle, AlertCircle } from 'lucide-react'

const INITIAL = {
  serviceNumber: '', phone: '', customerName: '',
  visitDate: '', visitDateText: '', visitTime: '',
  technicianName: '', serviceType: '', address: '',
}

export default function Outbound() {
  const [form,    setForm]    = useState(INITIAL)
  const [status,  setStatus]  = useState(null) // null | 'loading' | 'success' | 'error'
  const [message, setMessage] = useState('')
  const [history, setHistory] = useState([])

  function handleChange(e) {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setStatus('loading')
    setMessage('')
    try {
      const res = await triggerCall(form)
      setStatus('success')
      setMessage(`Llamada iniciada — conversation_id: ${res.elevenlabs?.conversation_id}`)
      setHistory(prev => [{ ...form, conversation_id: res.elevenlabs?.conversation_id, at: new Date().toISOString() }, ...prev])
      setForm(INITIAL)
    } catch (err) {
      setStatus('error')
      setMessage(err.message)
    }
  }

  const Field = ({ name, label, type = 'text', placeholder }) => (
    <div>
      <label className="block text-xs font-medium text-gray-500 mb-1">{label}</label>
      <input
        type={type}
        name={name}
        value={form[name]}
        onChange={handleChange}
        placeholder={placeholder}
        required
        className="w-full text-sm border border-gray-200 rounded-md px-3 py-2 focus:outline-none focus:ring-1 focus:ring-gray-300 placeholder-gray-300"
      />
    </div>
  )

  return (
    <div className="p-6 max-w-2xl">
      <h1 className="text-lg font-semibold text-gray-900 mb-1">Llamada saliente</h1>
      <p className="text-sm text-gray-400 mb-6">Dispara una llamada de confirmación de visita con Antonio</p>

      <form onSubmit={handleSubmit} className="bg-white border border-gray-100 rounded-lg p-5 space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Field name="serviceNumber" label="Número de servicio" placeholder="99999" />
          <Field name="phone"         label="Teléfono" placeholder="+50688888888" />
        </div>
        <Field name="customerName"  label="Nombre del cliente" placeholder="María Alvarado" />
        <div className="grid grid-cols-2 gap-4">
          <Field name="visitDate"     label="Fecha (YYYY-MM-DD)" placeholder="2026-07-07" />
          <Field name="visitDateText" label="Fecha en texto"     placeholder="martes 7 de julio" />
        </div>
        <Field name="visitTime"       label="Hora" placeholder="10:00 AM" />
        <div className="grid grid-cols-2 gap-4">
          <Field name="technicianName" label="Técnico" placeholder="Pedro Ruiz" />
          <Field name="serviceType"    label="Tipo de servicio" placeholder="Plomería" />
        </div>
        <Field name="address" label="Dirección" placeholder="San José, Costa Rica" />

        {status === 'success' && (
          <div className="flex items-start gap-2 px-3 py-2.5 bg-green-50 border border-green-100 rounded-md text-sm text-green-700">
            <CheckCircle size={14} className="mt-0.5 flex-shrink-0" />
            {message}
          </div>
        )}
        {status === 'error' && (
          <div className="flex items-start gap-2 px-3 py-2.5 bg-red-50 border border-red-100 rounded-md text-sm text-red-600">
            <AlertCircle size={14} className="mt-0.5 flex-shrink-0" />
            {message}
          </div>
        )}

        <button
          type="submit"
          disabled={status === 'loading'}
          className="flex items-center gap-2 px-4 py-2 bg-gray-900 text-white text-sm font-medium rounded-md hover:bg-gray-700 transition-colors disabled:opacity-50"
        >
          <Phone size={14} />
          {status === 'loading' ? 'Iniciando llamada...' : 'Iniciar llamada'}
        </button>
      </form>

      {history.length > 0 && (
        <div className="mt-6">
          <p className="text-xs font-medium text-gray-400 mb-2">Llamadas de esta sesión</p>
          <div className="bg-white border border-gray-100 rounded-lg overflow-hidden">
            {history.map((h, i) => (
              <div key={i} className="px-4 py-2.5 border-b border-gray-50 last:border-0 flex items-center justify-between text-sm">
                <span className="text-gray-700">{h.customerName} — {h.phone}</span>
                <span className="text-xs text-gray-400 font-mono">{h.conversation_id?.slice(-8)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
