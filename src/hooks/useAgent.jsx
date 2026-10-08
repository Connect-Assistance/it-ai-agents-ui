import { createContext, useContext, useState, useEffect, useMemo } from 'react'
import { useAuth } from './useAuth'
import { RBAC_ENFORCE } from '../lib/rbac'

const AGENTS = [
  {
    id:      'cf3a5fbe-dce8-41d4-92d8-3137ec08cff1',
    elevenlabs_agent_id: 'agent_7201kv8av27qffpsgwhg2va43pmz',
    name:    'Antonio',
    label:   'MMM Confirmación de citas',
    client:  'MMM Home Services',
    country: 'Puerto Rico',
  },
  {
    id:      'e52996a1-83a4-43af-857e-a5b192db1cbc',
    elevenlabs_agent_id: 'agent_3401m1z78dpgfnavmvqcdn5kxxj0',
    name:    'Ana',
    label:   'MMM Solicitudes de asistencia',
    client:  'MMM Home Services',
    country: 'Puerto Rico',
    tz:      'America/Puerto_Rico',   // los días/filtros de Ana se calculan en hora de Puerto Rico
    inbound: true,                    // llamadas ENTRANTES con resultados de negocio → dashboard/RTA/métricas/conversaciones "inbound"
    description: 'Solicitudes de fumigación',
    insights: true,                   // sección Insights de IA (solo Ana por ahora)
  },
  {
    id:      '7b6ca6a8-4618-4f85-a3c5-58c85e4b73f7',
    elevenlabs_agent_id: 'agent_3501m3sqfkphej6rn6g71ehnzg5y',
    name:    'Karla',
    label:   'SODA Asistencia en carretera',
    client:  'SODA',
    country: 'Puerto Rico',
    tz:      'America/Puerto_Rico',
    inbound: true,
    description: 'Solicitudes de asistencia en carretera',
    terms: {                          // Karla crea CASOS (crear_caso), no solicitudes/PO de Helios
      success: 'Caso creado', successPlural: 'Casos creados', successLower: 'caso creado',
      successPluralLower: 'casos creados', successWithArticle: 'un caso creado', funnel: 'Embudo del caso',
    },
  },
]

// Términos del resultado exitoso en el dashboard inbound. Por defecto, los de Ana (solicitudes).
const DEFAULT_TERMS = {
  success: 'Solicitud creada', successPlural: 'Solicitudes creadas', successLower: 'solicitud creada',
  successPluralLower: 'solicitudes creadas', successWithArticle: 'una solicitud creada', funnel: 'Embudo de la solicitud',
}
export function termsOf(agent) {
  return { ...DEFAULT_TERMS, ...(agent?.terms || {}) }
}

const AgentContext = createContext(null)

export function AgentProvider({ children }) {
  const { access } = useAuth()

  // Con RBAC activo, cada usuario ve solo sus agentes asignados (admin: todos).
  const agents = useMemo(() => {
    if (!RBAC_ENFORCE || !access || access.agentIds === null) return AGENTS
    return AGENTS.filter(a => access.agentIds.includes(a.id))
  }, [access])

  const [selectedId, setSelectedId] = useState(() => localStorage.getItem('selected_agent_id'))
  const selectedAgent = agents.find(a => a.id === selectedId) || agents[0] || null
  const setSelectedAgent = (agent) => setSelectedId(agent?.id || null)

  useEffect(() => {
    if (selectedAgent?.id) localStorage.setItem('selected_agent_id', selectedAgent.id)
  }, [selectedAgent])

  return (
    <AgentContext.Provider value={{ selectedAgent, setSelectedAgent, agents }}>
      {children}
    </AgentContext.Provider>
  )
}

export function useAgent() {
  const ctx = useContext(AgentContext)
  if (!ctx) throw new Error('useAgent must be used within AgentProvider')
  return ctx
}

export { AGENTS }
