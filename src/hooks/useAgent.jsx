import { createContext, useContext, useState, useEffect } from 'react'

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
  },
]

const AgentContext = createContext(null)

export function AgentProvider({ children }) {
  const [selectedAgent, setSelectedAgent] = useState(() => {
    const saved = localStorage.getItem('selected_agent_id')
    return AGENTS.find(a => a.id === saved) || AGENTS[0]
  })

  useEffect(() => {
    if (selectedAgent?.id) localStorage.setItem('selected_agent_id', selectedAgent.id)
  }, [selectedAgent])

  return (
    <AgentContext.Provider value={{ selectedAgent, setSelectedAgent, agents: AGENTS }}>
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
