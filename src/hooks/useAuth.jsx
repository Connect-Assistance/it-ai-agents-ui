import { createContext, useContext, useEffect, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from '../lib/firebase'
import { fetchAccess, RBAC_ENFORCE } from '../lib/rbac'

const AuthContext = createContext(null)

// access:
//   undefined → cargando
//   null      → sin rol activo en la app
//   { role, perms, agentIds }
// accessError: no se pudo consultar el RBAC (red / configuración)
export function AuthProvider({ children }) {
  const [user,        setUser]        = useState(undefined) // undefined = loading
  const [loading,     setLoading]     = useState(true)
  const [access,      setAccess]      = useState(undefined)
  const [accessError, setAccessError] = useState(null)

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u)
      setAccess(undefined)
      setAccessError(null)
      if (!u) { setLoading(false); return }

      try {
        const a = await fetchAccess(u.email)
        setAccess(a)
        console.info(
          `[RBAC${RBAC_ENFORCE ? '' : ' · observación'}] ${u.email} →`,
          a ? `${a.role}, agentes: ${a.agentIds ? a.agentIds.join(', ') || '(ninguno)' : 'todos'}` : 'SIN ROL (sería bloqueado)'
        )
      } catch (err) {
        console.warn('[RBAC] No se pudo validar el acceso:', err.message)
        setAccess(null)
        setAccessError(err.message)
      } finally {
        setLoading(false)
      }
    })
    return unsub
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, access, accessError }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
