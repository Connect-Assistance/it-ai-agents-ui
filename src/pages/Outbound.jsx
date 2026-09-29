import { useState } from 'react'
import { triggerCall } from '../lib/api'
import { Phone, CheckCircle, AlertCircle } from 'lucide-react'

// ── Fecha dinámica: siempre hoy + 2 horas ────────────────────────────────────
function buildVisitDateTime() {
  const visit = new Date(Date.now() + 2 * 60 * 60 * 1000)
  const pad = n => String(n).padStart(2, '0')
  const visitDate = `${visit.getFullYear()}-${pad(visit.getMonth()+1)}-${pad(visit.getDate())}`
  let h = visit.getHours()
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  const visitTime = `${h}:${pad(visit.getMinutes())} ${ampm}`
  const dias  = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado']
  const meses = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre']
  const visitDateText = `${dias[visit.getDay()]} ${visit.getDate()} de ${meses[visit.getMonth()]}`
  return { visitDate, visitTime, visitDateText }
}

// ── Perfiles de prueba ────────────────────────────────────────────────────────

function buildProfiles() {
  const { visitDate, visitTime, visitDateText } = buildVisitDateTime()
  return {
    George: {
      serviceNumber: '2020202',
      phone: '+50670757659',
      customerName: 'George Marín',
      visitDate, visitDateText, visitTime,
      technicianName: 'Carlos Méndez',
      serviceType: 'Electricidad',
      address: 'San José, Costa Rica',
    },
    Jaider: {
      serviceNumber: '3030303',
      phone: '+573123367970',
      customerName: 'Jaider Pérez',
      visitDate, visitDateText, visitTime,
      technicianName: 'Luis Torres',
      serviceType: 'Aire acondicionado',
      address: 'Bogotá, Colombia',
    },
    Daya: {
      serviceNumber: '4040404',
      phone: '+50687645278',
      customerName: 'Dayana Alvarado',
      visitDate, visitDateText, visitTime,
      technicianName: 'Mario Soto',
      serviceType: 'Plomería',
      address: 'Heredia, Costa Rica',
    },
    Angel: {
      serviceNumber: '1010101',
      phone: '+17873448646',
      customerName: 'Angel Ortiz',
      visitDate, visitDateText, visitTime,
      technicianName: 'Pedro Ruiz',
      serviceType: 'Plomería',
      address: 'San José, Costa Rica',
    },
  }
}

const INITIAL = {
  serviceNumber: '', phone: '', customerName: '',
  visitDate: '', visitDateText: '', visitTime: '',
  technicianName: '', serviceType: '', address: '',
}

// ── Field fuera del componente para evitar remount en cada keystroke ──────────
function Field({ name, label, value, onChange, placeholder }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-500 mb-1">{label}</label>
      <input
        type="text"
        name={name}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete="off"
        className="w-full text-sm border border-gray-200 rounded-md px-3 py-2 focus:outline-none focus:ring-1 focus:ring-gray-300 placeholder-gray-300"
      />
    </div>
  )
}

export default function Outbound() {
  const [form,          setForm]          = useState(INITIAL)
  const [activeProfile, setActiveProfile] = useState(null)
  const [status,        setStatus]        = useState(null)
  const [message,       setMessage]       = useState('')
  const [history,       setHistory]       = useState([])

  function handleChange(e) {
    const { name, value } = e.target
    setActiveProfile(null) // deselect profile if user edits manually
    setForm(prev => ({ ...prev, [name]: value }))
  }

  function loadProfile(name) {
    const PROFILES = buildProfiles()
    setActiveProfile(name)
    setForm(PROFILES[name])
    setStatus(null)
    setMessage('')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setStatus('loading')
    setMessage('')
    try {
      const res = await triggerCall(form)
      setStatus('success')
      setMessage(`Llamada iniciada — conversation_id: ${res.elevenlabs?.conversation_id}`)
      setHistory(prev => [{
        ...form,
        profile: activeProfile,
        conversation_id: res.elevenlabs?.conversation_id,
        at: new Date().toISOString()
      }, ...prev])
      setActiveProfile(null)
      setForm(INITIAL)
    } catch (err) {
      setStatus('error')
      setMessage(err.message)
    }
  }

  return (
    <div className="p-6 max-w-2xl">
      <h1 className="text-lg font-semibold text-gray-900 mb-1">Llamada saliente</h1>
      <p className="text-sm text-gray-400 mb-5">Dispara una llamada de confirmación de visita con Antonio</p>

      {/* Perfiles */}
      <div className="mb-5">
        <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2">Perfiles de prueba</p>
        <div className="flex gap-2 flex-wrap">
          {Object.keys(buildProfiles()).map(name => (
            <button
              key={name}
              type="button"
              onClick={() => loadProfile(name)}
              className={`px-3 py-1.5 text-sm rounded-md border transition-colors ${
                activeProfile === name
                  ? 'bg-gray-900 text-white border-gray-900'
                  : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400 hover:text-gray-900'
              }`}
            >
              {name}
            </button>
          ))}
          {(activeProfile || Object.values(form).some(v => v)) && (
            <button
              type="button"
              onClick={() => { setForm(INITIAL); setActiveProfile(null) }}
              className="px-3 py-1.5 text-sm rounded-md border border-gray-200 text-gray-400 hover:text-gray-600 transition-colors"
            >
              Limpiar
            </button>
          )}
        </div>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="bg-white border border-gray-100 rounded-lg p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field name="serviceNumber" label="Número de servicio" value={form.serviceNumber} onChange={handleChange} placeholder="99999" />
          <Field name="phone"         label="Teléfono"           value={form.phone}         onChange={handleChange} placeholder="+17871234567" />
        </div>
        <Field name="customerName"  label="Nombre del cliente" value={form.customerName}  onChange={handleChange} placeholder="María Alvarado" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field name="visitDate"     label="Fecha (YYYY-MM-DD)" value={form.visitDate}     onChange={handleChange} placeholder="2026-08-08" />
          <Field name="visitDateText" label="Fecha en texto"     value={form.visitDateText} onChange={handleChange} placeholder="lunes 8 de agosto" />
        </div>
        <Field name="visitTime"      label="Hora"               value={form.visitTime}     onChange={handleChange} placeholder="10:00 AM" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field name="technicianName" label="Técnico"          value={form.technicianName} onChange={handleChange} placeholder="Pedro Ruiz" />
          <Field name="serviceType"    label="Tipo de servicio" value={form.serviceType}    onChange={handleChange} placeholder="Plomería" />
        </div>
        <Field name="address" label="Dirección" value={form.address} onChange={handleChange} placeholder="San José, Costa Rica" />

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
          disabled={status === 'loading' || !form.phone || !form.customerName}
          className="flex items-center gap-2 px-4 py-2 bg-gray-900 text-white text-sm font-medium rounded-md hover:bg-gray-700 transition-colors disabled:opacity-40"
        >
          <Phone size={14} />
          {status === 'loading' ? 'Iniciando llamada...' : 'Iniciar llamada'}
        </button>
      </form>

      {/* Historial de sesión */}
      {history.length > 0 && (
        <div className="mt-6">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2">Llamadas de esta sesión</p>
          <div className="bg-white border border-gray-100 rounded-lg overflow-hidden">
            {history.map((h, i) => (
              <div key={i} className="px-4 py-2.5 border-b border-gray-50 last:border-0 flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  {h.profile && (
                    <span className="text-xs px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">{h.profile}</span>
                  )}
                  <span className="text-gray-700">{h.customerName}</span>
                  <span className="text-gray-400 text-xs">{h.phone}</span>
                </div>
                <span className="text-xs text-gray-400 font-mono">{h.conversation_id?.slice(-8)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
