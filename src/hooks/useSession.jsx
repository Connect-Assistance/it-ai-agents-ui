import { createContext, useContext, useEffect, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from '../lib/firebase'

const AUTH_API = 'https://connect-it-auth-api-cjd8hqduekeagnc0.eastus2-01.azurewebsites.net/api'
const APP_ID   = 'a50057f1-0da8-4927-ad96-1ad8d69e1511'

const SessionContext = createContext(null)

export function canAccessPage(session, page) {
  if (!session?.permissions) return false
  const pagePerms = session.permissions[page]
  if (!pagePerms) return false
  return Object.values(pagePerms).some(Boolean)
}

export function SessionProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(null)

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setSession(null)
        setError(null)
        setLoading(false)
        return
      }
      try {
        const idToken = await fbUser.getIdToken()
        const res = await fetch(`${AUTH_API}/auth/session`, {
          headers: {
            'Authorization': `Bearer ${idToken}`,
            'X-App-ID': APP_ID,
          },
        })
        if (!res.ok) {
          const body = await res.json().catch(() => ({}))
          setError(body?.error?.code || `HTTP_${res.status}`)
          setSession(null)
        } else {
          const data = await res.json()
          setSession(data)
          setError(null)
        }
      } catch {
        setError('INTERNAL')
        setSession(null)
      } finally {
        setLoading(false)
      }
    })
    return unsub
  }, [])

  return (
    <SessionContext.Provider value={{ session, loading, error }}>
      {children}
    </SessionContext.Provider>
  )
}

export function useSession() {
  return useContext(SessionContext)
}
