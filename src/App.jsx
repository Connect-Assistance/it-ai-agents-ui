import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './hooks/useAuth'
import { ThemeProvider } from './hooks/useTheme'
import { AgentProvider } from './hooks/useAgent'
import Layout from './components/Layout'
import Login        from './pages/Login'
import Dashboard    from './pages/Dashboard'
import Conversations from './pages/Conversations'
import Metrics      from './pages/Metrics'
import Transcripts  from './pages/Transcripts'
import Agents       from './pages/Agents'
import Outbound     from './pages/Outbound'
import Settings     from './pages/Settings'
import Insights     from './pages/Insights'
import RTA          from './pages/RTA'
import CreateAgent  from './pages/CreateAgent'
import Audit        from './pages/Audit'
import AccessDenied from './components/AccessDenied'
import { useAgent } from './hooks/useAgent'
import { RBAC_ENFORCE, ROUTE_PAGE, canAccess } from './lib/rbac'

const loadingScreen = <div className="flex items-center justify-center h-screen text-sm text-gray-400">Cargando...</div>

function ProtectedRoute({ path, children }) {
  const { user, loading, access, accessError } = useAuth()
  const { agents } = useAgent()
  if (loading) return loadingScreen
  if (!user)   return <Navigate to="/login" replace />

  if (RBAC_ENFORCE) {
    if (accessError)       return <AccessDenied email={user.email} reason="error" />
    if (!access)           return <AccessDenied email={user.email} reason="no_role" />
    if (!agents.length)    return <AccessDenied email={user.email} reason="no_agents" />
    if (!canAccess(access, ROUTE_PAGE[path])) {
      const first = Object.keys(ROUTE_PAGE).find(r => canAccess(access, ROUTE_PAGE[r]) && r !== path)
      return first ? <Navigate to={first} replace /> : <AccessDenied email={user.email} reason="no_role" />
    }
  }
  return <Layout>{children}</Layout>
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/"              element={<ProtectedRoute path="/"><Dashboard /></ProtectedRoute>} />
      <Route path="/conversations" element={<ProtectedRoute path="/conversations"><Conversations /></ProtectedRoute>} />
      <Route path="/metrics"       element={<ProtectedRoute path="/metrics"><Metrics /></ProtectedRoute>} />
      <Route path="/insights"      element={<ProtectedRoute path="/insights"><Insights /></ProtectedRoute>} />
      <Route path="/transcripts"   element={<ProtectedRoute path="/transcripts"><Transcripts /></ProtectedRoute>} />
      <Route path="/agents"        element={<ProtectedRoute path="/agents"><Agents /></ProtectedRoute>} />
      <Route path="/outbound"      element={<ProtectedRoute path="/outbound"><Outbound /></ProtectedRoute>} />
      <Route path="/rta"           element={<ProtectedRoute path="/rta"><RTA /></ProtectedRoute>} />
      <Route path="/settings"      element={<ProtectedRoute path="/settings"><Settings /></ProtectedRoute>} />
      <Route path="/create-agent"  element={<ProtectedRoute path="/create-agent"><CreateAgent /></ProtectedRoute>} />
      <Route path="/audit"         element={<ProtectedRoute path="/audit"><Audit /></ProtectedRoute>} />
      <Route path="*"              element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <AgentProvider>
            <AppRoutes />
          </AgentProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  )
}
