import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './hooks/useAuth'
import { SessionProvider, useSession, canAccessPage } from './hooks/useSession'
import { ThemeProvider } from './hooks/useTheme'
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

// Mapa: ruta → clave de permiso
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

function AccessDenied() {
  return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', height:'100%', gap:8 }}>
      <p style={{ fontSize:14, fontWeight:600, color:'var(--text-primary)' }}>Acceso denegado</p>
      <p style={{ fontSize:12, color:'var(--text-muted)' }}>No tienes permisos para ver esta página.</p>
    </div>
  )
}

function ErrorScreen({ code }) {
  const messages = {
    USER_NOT_FOUND:    'Tu cuenta no tiene acceso a esta plataforma.',
    APP_ACCESS_DENIED: 'Tu perfil no tiene acceso a esta aplicación.',
    DOMAIN_NOT_ALLOWED:'Solo se permiten cuentas @connect.inc.',
    INVALID_TOKEN:     'Sesión inválida. Por favor inicia sesión nuevamente.',
    REVOKED_TOKEN:     'Tu sesión fue revocada. Por favor inicia sesión nuevamente.',
    INTERNAL:          'Error interno. Por favor intenta de nuevo.',
  }
  return (
    <div style={{
      display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center',
      height:'100vh', gap:12, background:'var(--surface-0)', padding:24, textAlign:'center'
    }}>
      <div style={{
        width:48, height:48, borderRadius:12, background:'var(--surface-2)',
        display:'flex', alignItems:'center', justifyContent:'center', fontSize:24, marginBottom:4
      }}>🔒</div>
      <p style={{ fontSize:15, fontWeight:600, color:'var(--text-primary)' }}>Sin acceso</p>
      <p style={{ fontSize:13, color:'var(--text-secondary)', maxWidth:320, lineHeight:1.6 }}>
        {messages[code] || `No pudimos validar tu acceso (${code}).`}
      </p>
      <p style={{ fontSize:12, color:'var(--text-muted)', maxWidth:300, lineHeight:1.6, marginTop:4 }}>
        Para solicitar acceso, contacta al administrador del sistema a través de{' '}
        <strong style={{ color:'var(--text-primary)' }}>KAI</strong> en Google Chat.
      </p>
    </div>
  )
}

function ProtectedRoute({ children, path }) {
  const { user, loading: authLoading } = useAuth()
  const { session, loading: sessionLoading, error } = useSession()

  const loading = authLoading || sessionLoading

  if (loading) return (
    <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100vh', fontSize:12, color:'var(--text-muted)' }}>
      Cargando...
    </div>
  )

  // No autenticado con Firebase → ir al login
  if (!user) return <Navigate to="/login" replace />

  // Error del Auth API → mostrar pantalla de error
  if (error) return <ErrorScreen code={error} />

  // Usuario Firebase pero sin session del Auth API → bloquear
  // Esto ocurre cuando el email no está registrado en Supabase
  if (!session) return <ErrorScreen code="USER_NOT_FOUND" />

  // Verificar acceso a la página específica
  const pageKey = PAGE_PERMISSIONS[path]
  if (pageKey && !canAccessPage(session, pageKey)) {
    return <Layout><AccessDenied /></Layout>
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
      <Route path="/transcripts"   element={<ProtectedRoute path="/transcripts"><Transcripts /></ProtectedRoute>} />
      <Route path="/agents"        element={<ProtectedRoute path="/agents"><Agents /></ProtectedRoute>} />
      <Route path="/outbound"      element={<ProtectedRoute path="/outbound"><Outbound /></ProtectedRoute>} />
      <Route path="/rta"           element={<ProtectedRoute path="/rta"><RTA /></ProtectedRoute>} />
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
