// Control de acceso (RBAC) — mismo modelo que Connect Panel Agents.
// Proyecto Supabase RBAC compartido; esta app es `aiagents`.
//   user_roles         → rol del usuario en la app
//   role_permissions   → páginas/funciones permitidas por rol
//   user_agent_access  → agentes que puede ver (admin ve todos)
//
// VITE_RBAC_ENFORCE:
//   'true'  → bloquea a quien no tenga rol, oculta páginas y filtra agentes
//   otro    → modo observación: consulta y registra en consola, pero no cambia nada

const RBAC_URL = import.meta.env.VITE_RBAC_URL
const RBAC_KEY = import.meta.env.VITE_RBAC_ANON_KEY
export const APP_ID = 'af46c3bb-517f-4315-9f34-604491fe4b75'
export const RBAC_ENFORCE = import.meta.env.VITE_RBAC_ENFORCE === 'true'

// Ruta del panel → página en role_permissions
export const ROUTE_PAGE = {
  '/':               'dashboard',
  '/rta':            'rta',
  '/conversations':  'conversations',
  '/metrics':        'metrics',
  '/insights':       'insights',
  '/transcripts':    'transcripts',
  '/agents':         'agents',
  '/outbound':       'outbound',
  '/settings':       'config',
  '/create-agent':   'create_agent',
  '/audit':          'audit',
}

async function rest(path) {
  const res = await fetch(`${RBAC_URL}/rest/v1/${path}`, {
    headers: { apikey: RBAC_KEY, Authorization: `Bearer ${RBAC_KEY}` },
    signal: AbortSignal.timeout(8000),   // si el RBAC no responde, no dejar el panel colgado en "Cargando"
  })
  if (!res.ok) throw new Error(`RBAC HTTP ${res.status}`)
  return res.json()
}

// Devuelve { role, perms: Set('page:feature'), agentIds: string[] | null (null = todos) }
// o null si el usuario no tiene rol activo. Lanza error si no se pudo consultar.
export async function fetchAccess(email) {
  if (!RBAC_URL || !RBAC_KEY) throw new Error('RBAC no configurado (VITE_RBAC_URL / VITE_RBAC_ANON_KEY)')
  const e = encodeURIComponent(String(email || '').toLowerCase())

  const userRoles = await rest(
    `user_roles?select=role_id&app_id=eq.${APP_ID}&user_email=eq.${e}&active=eq.true&limit=1`
  )
  if (!userRoles.length) return null

  const roles = await rest(`roles?select=role_name&id=eq.${userRoles[0].role_id}&limit=1`)
  const role = roles[0]?.role_name
  if (!role) return null

  const [perms, agents] = await Promise.all([
    rest(`role_permissions?select=page,feature&app_id=eq.${APP_ID}&role=eq.${encodeURIComponent(role)}&allowed=eq.true`),
    role === 'admin'
      ? Promise.resolve(null)
      : rest(`user_agent_access?select=agent_id&app_id=eq.${APP_ID}&user_email=eq.${e}&active=eq.true`),
  ])

  return {
    role,
    perms: new Set(perms.map(p => `${p.page}:${p.feature}`)),
    agentIds: agents ? agents.map(a => a.agent_id) : null,
  }
}

export function canAccess(access, page, feature = 'view') {
  if (!RBAC_ENFORCE) return true
  return !!access?.perms?.has(`${page}:${feature}`)
}
