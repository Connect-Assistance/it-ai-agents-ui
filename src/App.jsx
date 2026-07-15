import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './hooks/useAuth'
import { SessionProvider, useSession, canAccessPage } from './hooks/useSession'
import { ThemeProvider } from './hooks/useTheme'
import Layout from './components/Layout'
import Login         from './pages/Login'
import Dashboard     from './pages/Dashboard'
import Conversations from './pages/Conversations'
import Metrics       from './pages/Metrics'
import Transcripts   from './pages/Transcripts'
import Agents        from './pages/Agents'
import Outbound      from './pages/Outbound'
import Settings      from './pages/Settings'
import RTA           from './pages/RTA'

const PAGE_PERMISSIONS = {
  '/':              'dashboard',
  '/rta':           'rta',
  '/conversations': 'conversations',
  '/metrics':       'metrics',
  '/transcripts':   'transcripts',
  '/agents':        'agents',
  '/outbound':      'calls',
  '/settings':      'settings',
}

function NoAccess() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', height: '100vh', gap: 16,
      background: 'var(--surface-0)', padding: 32, textAlign: 'center',
    }}>
      <div style={{
        width: 52, height: 52, borderRadius: 14,
        background: 'var(--surface-2)', display: 'flex',
        alignItems: 'center', justifyContent: 'center', fontSize: 26,
      }}>🔒</div>
      <p style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
        Acceso no disponible
      </p>
      <p style={{ fontSize: 13, color: 'var(--text-secondary)', maxWidth: 320, lineHeight: 1.6, margin: 0 }}>
        Tu cuenta no tiene acceso a esta plataforma. Para solicitarlo, comunícate con el administrador a través de <strong>KAI</strong> en Google Chat.
      </p>
    </div>
  )
}

function PageDenied() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', height: '100%', gap: 10,
    }}>
      <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
        No tienes acceso a esta sección
      </p>
      <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
        Comunícate con el administrador si necesitas acceso.
      </p>
    </div>
  )
}

function ProtectedRoute({ children, path }) {
  const { user, loading: authLoading } = useAuth()
  const { session, loading: sessionLoading, error } = useSession()

  if (authLoading || sessionLoading) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        height: '100vh', fontSize: 12, color: 'var(--text-muted)',
      }}>
        Cargando...
      </div>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  // Usuario Firebase válido pero sin acceso en el sistema
  if (error || !session) return <NoAccess />

  // Verificar permiso de la página específica
  const pageKey = PAGE_PERMISSIONS[path]
  if (pageKey && !canAccessPage(session, pageKey)) {
    return <Layout session={session}><PageDenied /></Layout>
  }

  return <Layout session={session}>{children}</Layout>
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/"              element={<ProtectedRoute path="/"><Dashboard /></ProtectedRoute>} />
      <Route path="/rta"           element={<ProtectedRoute path="/rta"><RTA /></ProtectedRoute>} />
      <Route path="/conversations" element={<ProtectedRoute path="/conversations"><Conversations /></ProtectedRoute>} />
      <Route path="/metrics"       element={<ProtectedRoute path="/metrics"><Metrics /></ProtectedRoute>} />
      <Route path="/transcripts"   element={<ProtectedRoute path="/transcripts"><Transcripts /></ProtectedRoute>} />
      <Route path="/agents"        element={<ProtectedRoute path="/agents"><Agents /></ProtectedRoute>} />
      <Route path="/outbound"      element={<ProtectedRoute path="/outbound"><Outbound /></ProtectedRoute>} />
      <Route path="/settings"      element={<ProtectedRoute path="/settings"><Settings /></ProtectedRoute>} />
      <Route path="*"              element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <SessionProvider>
            <AppRoutes />
          </SessionProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  )
}
