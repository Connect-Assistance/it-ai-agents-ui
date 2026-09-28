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
import RTA          from './pages/RTA'

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="flex items-center justify-center h-screen text-sm text-gray-400">Cargando...</div>
  if (!user)   return <Navigate to="/login" replace />
  return <Layout>{children}</Layout>
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/"              element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
      <Route path="/conversations" element={<ProtectedRoute><Conversations /></ProtectedRoute>} />
      <Route path="/metrics"       element={<ProtectedRoute><Metrics /></ProtectedRoute>} />
      <Route path="/transcripts"   element={<ProtectedRoute><Transcripts /></ProtectedRoute>} />
      <Route path="/agents"        element={<ProtectedRoute><Agents /></ProtectedRoute>} />
      <Route path="/outbound"      element={<ProtectedRoute><Outbound /></ProtectedRoute>} />
      <Route path="/rta"           element={<ProtectedRoute><RTA /></ProtectedRoute>} />
      <Route path="/settings"      element={<ProtectedRoute><Settings /></ProtectedRoute>} />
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
