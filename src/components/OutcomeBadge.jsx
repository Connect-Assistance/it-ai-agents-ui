const LABELS = {
  confirm:      { label: 'Confirmada',   color: 'bg-green-50 text-green-700 ring-green-200' },
  cancel:       { label: 'Cancelada',    color: 'bg-red-50 text-red-700 ring-red-200' },
  reschedule:   { label: 'Reagendada',   color: 'bg-amber-50 text-amber-700 ring-amber-200' },
  voicemail:    { label: 'Buzón',        color: 'bg-gray-100 text-gray-600 ring-gray-200' },
  no_answer:    { label: 'Sin resp.',    color: 'bg-gray-100 text-gray-500 ring-gray-200' },
  no_response:  { label: 'Sin respuesta',color: 'bg-gray-100 text-gray-500 ring-gray-200' },
  wrong_number: { label: 'N° equivocado',color: 'bg-purple-50 text-purple-700 ring-purple-200' },
  transferred:  { label: 'Transferida', color: 'bg-blue-50 text-blue-700 ring-blue-200' },
  hung_up:      { label: 'Colgó',        color: 'bg-orange-50 text-orange-700 ring-orange-200' },
  failed:       { label: 'Fallida',      color: 'bg-red-50 text-red-600 ring-red-200' },
}

export default function OutcomeBadge({ outcome }) {
  const { label, color } = LABELS[outcome] || { label: outcome, color: 'bg-gray-100 text-gray-500 ring-gray-200' }
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${color}`}>
      {label}
    </span>
  )
}
