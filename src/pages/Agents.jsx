export default function Agents() {
  const agents = [
    {
      name:    'Antonio',
      client:  'MMM Home Services',
      country: 'Puerto Rico',
      lang:    'Español',
      active:  true,
      agentId: 'agent_7201kv8av27qffpsgwhg2va43pmz',
    },
  ]

  return (
    <div className="p-6 max-w-3xl">
      <h1 className="text-lg font-semibold text-gray-900 mb-6">Agentes</h1>
      <div className="space-y-3">
        {agents.map(agent => (
          <div key={agent.agentId} className="bg-white border border-gray-100 rounded-lg px-5 py-4 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <p className="text-sm font-medium text-gray-900">{agent.name}</p>
                <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${agent.active ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${agent.active ? 'bg-green-500' : 'bg-gray-400'}`} />
                  {agent.active ? 'Activo' : 'Inactivo'}
                </span>
              </div>
              <p className="text-sm text-gray-500">{agent.client} — {agent.country}</p>
              <p className="text-xs text-gray-400 font-mono mt-1">{agent.agentId}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-400">{agent.lang}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
